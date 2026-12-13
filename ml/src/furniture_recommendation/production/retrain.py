"""Điều phối retrain; S3 giữ request bất biến và khóa scope có điều kiện."""

from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlsplit


TERMINAL = {"Completed", "Failed", "Stopped"}
# AWS từ chối hẳn (job không được tạo) nên có thể ghi marker và nhả claim.
# ResourceLimitExceeded: quota instance của tài khoản không đủ (mặc định có thể là 0).
CREATE_REJECTIONS = {"ValidationException", "AccessDeniedException", "ResourceLimitExceeded",
                     "PARAM_VALIDATION_FAILED"}


class RetrainError(RuntimeError):
    def __init__(self, message: str, *, step: str | None = None, code: str | None = None):
        super().__init__(message)
        self.step = step
        self.code = code


def _code(error: Exception) -> str:
    return getattr(error, "response", {}).get("Error", {}).get("Code", "")


def _safe_code(error: Exception) -> str | None:
    code = _code(error)
    return code if isinstance(code, str) and code.isidentifier() else None


def _json(value: Any) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()


def _s3(uri: str) -> tuple[str, str]:
    parsed = urlsplit(uri)
    if parsed.scheme != "s3" or not parsed.netloc or parsed.query or parsed.fragment:
        raise ValueError("URI phải có dạng s3://bucket/prefix")
    return parsed.netloc, parsed.path.strip("/")


def _iso(value: str | datetime) -> str:
    timestamp = datetime.fromisoformat(value.replace("Z", "+00:00")) if isinstance(value, str) else value
    if timestamp.tzinfo is None:
        raise ValueError("window_end phải có múi giờ")
    return timestamp.astimezone(timezone.utc).isoformat()


class RetrainService:
    def __init__(self, infra: dict, *, s3_client=None, sagemaker_client=None):
        self.infra = json.loads(_json(infra))
        for key in ("region", "bucket", "prefix", "scope", "role_arn", "image_uri", "instance_type"):
            if not isinstance(infra.get(key), str) or not infra[key].strip():
                raise ValueError(f"Thiếu cấu hình {key}")
        for key in ("subnets", "security_group_ids"):
            if not isinstance(infra.get(key), list) or not infra[key] or not all(isinstance(x, str) and x for x in infra[key]):
                raise ValueError(f"Thiếu cấu hình {key}")
        if not re.fullmatch(r"ml\.(?:m|c|r|t)\d[a-z]*\.[a-z0-9]+", infra["instance_type"]):
            raise ValueError("Chỉ hỗ trợ instance CPU")
        for key in ("volume_size_gb", "max_runtime_seconds"):
            if type(infra.get(key)) is not int or infra[key] <= 0:
                raise ValueError(f"{key} phải là số nguyên dương")
        self.bucket = infra["bucket"]
        self.prefix = infra["prefix"].strip("/")
        # code_uri (tùy chọn): prefix S3 do sagemaker/runtime/bundle.py tạo, gồm source mới, wheel
        # LightFM và bootstrap.sh; cho phép chạy code mới trên image cũ mà không build Docker.
        if "code_uri" in infra:
            code_bucket, code_prefix = _s3(infra["code_uri"])
            if code_bucket != self.bucket or not code_prefix.startswith(self.prefix + "/runtime/code/"):
                raise ValueError("code_uri phải nằm trong <bucket>/<prefix>/runtime/code/")
        self.scope = hashlib.sha256(infra["scope"].encode()).hexdigest()
        self.active_key = f"{self.prefix}/scopes/{self.scope}/active.json"
        self._s3_client = s3_client
        self._sm_client = sagemaker_client

    def _client(self, service):
        attr = "_s3_client" if service == "s3" else "_sm_client"
        if getattr(self, attr) is None:
            import boto3
            from botocore.config import Config

            setattr(self, attr, boto3.client(service, region_name=self.infra["region"], config=Config(
                retries={"mode": "standard", "total_max_attempts": 3}, connect_timeout=10, read_timeout=60,
            )))
        return getattr(self, attr)

    def _get(self, bucket, key):
        try:
            response = self._client("s3").get_object(Bucket=bucket, Key=key)
        except Exception as error:
            if _code(error) in {"NoSuchKey", "404"}:
                return None
            raise RetrainError("Không đọc được S3; chưa thể xác định trạng thái", step="s3.get_object", code=_safe_code(error)) from None
        body = response["Body"]
        try:
            return json.loads(body.read()), response["ETag"]
        finally:
            body.close()

    def _put_once(self, key, value, *, step="s3.put_object"):
        try:
            self._client("s3").put_object(Bucket=self.bucket, Key=key, Body=_json(value),
                                          ContentType="application/json", IfNoneMatch="*")
            return True
        except Exception as error:
            if _code(error) in {"PreconditionFailed", "ConditionalRequestConflict", "412", "409"}:
                return False
            raise RetrainError("Chưa xác định kết quả ghi S3; giữ claim để recovery", step=step, code=_safe_code(error)) from None

    def _describe(self, job):
        try:
            return self._client("sagemaker").describe_processing_job(ProcessingJobName=job)
        except Exception as error:
            code = _code(error)
            message = getattr(error, "response", {}).get("Error", {}).get("Message", "").lower()
            if code == "ResourceNotFound" or (code == "ValidationException" and
                    ("could not find" in message or "does not exist" in message or "not found" in message)):
                return None
            raise RetrainError("Describe thất bại; giữ claim vì trạng thái chưa rõ", step="sagemaker.describe_processing_job", code=_safe_code(error)) from None

    def _release(self, job):
        active = self._get(self.bucket, self.active_key)
        if active is None or active[0]["job_name"] != job:
            return
        try:
            self._client("s3").delete_object(Bucket=self.bucket, Key=self.active_key, IfMatch=active[1])
        except Exception as error:
            if _code(error) not in {"PreconditionFailed", "ConditionalRequestConflict", "412", "409"}:
                raise RetrainError("Không giải phóng được claim", step="s3.delete_object", code=_safe_code(error)) from None

    def _claim(self, job):
        for _ in range(3):
            if self._put_once(self.active_key, {"job_name": job}, step="s3.claim"):
                return
            active = self._get(self.bucket, self.active_key)
            if active is None:
                continue
            if active[0]["job_name"] == job:
                return
            previous = self._describe(active[0]["job_name"])
            if (previous is None and self._create_failure(active[0]["job_name"]) is None
                    or previous is not None and previous["ProcessingJobStatus"] not in TERMINAL):
                raise RetrainError("Scope đang có job hoặc claim chưa xác định; cần recovery")
            self._release(active[0]["job_name"])
        raise RetrainError("Scope đang được claim đồng thời; thử lại")

    def _request_key(self, job):
        if not re.fullmatch(r"retrain-[0-9a-f]{55}", job):
            raise ValueError("Tên job không hợp lệ")
        return f"{self.prefix}/requests/{job}/request.json"

    def _failure_key(self, job):
        return self._request_key(job).removesuffix("request.json") + "create-failure.json"

    def _create_failure(self, job):
        stored = self._get(self.bucket, self._failure_key(job))
        if stored is None:
            return None
        failure = stored[0]
        if (not isinstance(failure, dict) or failure.get("job_name") != job
                or failure.get("status") != "FAILED" or failure.get("error_code") not in CREATE_REJECTIONS):
            raise RetrainError("Failure marker không hợp lệ; giữ claim")
        return failure

    def prepare_request(self, request_id, config, window_end):
        from furniture_recommendation.production.config import validate_config

        config = validate_config(config)
        if not isinstance(request_id, str) or not request_id.strip():
            raise ValueError("request_id không được rỗng")
        config = json.loads(_json(config))
        _s3(config["output_uri"])
        window_end = _iso(window_end)
        if "window_end" in config and config["window_end"] != window_end:
            raise ValueError("window_end trong config không khớp request")
        job = "retrain-" + hashlib.sha256(_json([self.infra["scope"], request_id])).hexdigest()[:55]
        return {"job_name": job, "request_id": request_id, "scope": self.infra["scope"],
                "config": config, "config_hash": hashlib.sha256(_json(config)).hexdigest(),
                "window_end": window_end, "infra": self.infra}

    def build_payload(self, request):
        infra, job = request["infra"], request["job_name"]
        arguments = ["--config", "/opt/ml/processing/input/config/production.json",
                     "--run-id", job, "--window-end", request["window_end"]]
        payload = {
            "ProcessingJobName": job, "RoleArn": infra["role_arn"],
            "AppSpecification": {"ImageUri": infra["image_uri"],
                "ContainerEntrypoint": ["python", "/opt/program/ml/sagemaker/processing_entrypoint.py"],
                "ContainerArguments": ["--config", "/opt/ml/processing/input/config/production.json",
                                       "--run-id", job, "--window-end", request["window_end"]]},
            "Environment": {"PYTHONPATH": "/opt/program/ml/src", "AWS_DEFAULT_REGION": infra["region"]},
            "ProcessingInputs": [{"InputName": "config", "S3Input": {
                "S3Uri": f"s3://{self.bucket}/{self.prefix}/requests/{job}/input/production.json",
                "LocalPath": "/opt/ml/processing/input/config", "S3DataType": "S3Prefix",
                "S3InputMode": "File", "S3DataDistributionType": "FullyReplicated"}}],
            "ProcessingResources": {"ClusterConfig": {"InstanceCount": 1,
                "InstanceType": infra["instance_type"], "VolumeSizeInGB": infra["volume_size_gb"]}},
            "StoppingCondition": {"MaxRuntimeInSeconds": infra["max_runtime_seconds"]},
            "NetworkConfig": {"EnableNetworkIsolation": False,
                "VpcConfig": {"Subnets": infra["subnets"], "SecurityGroupIds": infra["security_group_ids"]}},
        }
        if infra.get("code_uri"):
            payload["AppSpecification"]["ContainerEntrypoint"] = ["sh", "/opt/ml/processing/input/code/bootstrap.sh"]
            payload["AppSpecification"]["ContainerArguments"] = arguments
            payload["ProcessingInputs"].append({"InputName": "code", "S3Input": {
                "S3Uri": infra["code_uri"], "LocalPath": "/opt/ml/processing/input/code",
                "S3DataType": "S3Prefix", "S3InputMode": "File", "S3DataDistributionType": "FullyReplicated"}})
        return payload

    def start_retrain(self, request_id, config, window_end):
        request = self.prepare_request(request_id, config, window_end)
        job = request["job_name"]
        if not self._put_once(self._request_key(job), request, step="s3.put_request"):
            existing = self._get(self.bucket, self._request_key(job))
            if existing is None:
                raise RetrainError("Claim request đang cạnh tranh; thử lại")
            if existing[0] != request:
                raise RetrainError("request_id đã dùng với config, window_end hoặc infra khác")
            return job
        self._claim(job)
        self._submit(request)
        return job

    def _submit(self, request):
        job = request["job_name"]
        key = f"{self.prefix}/requests/{job}/input/production.json"
        if not self._put_once(key, request["config"], step="s3.put_input"):
            existing = self._get(self.bucket, key)
            if existing is None or existing[0] != request["config"]:
                raise RetrainError("Input config bất biến không khớp")
        try:
            self._client("sagemaker").create_processing_job(**self.build_payload(request))
        except Exception as error:
            rejection_code = _code(error)
            try:
                from botocore.exceptions import ParamValidationError
            except ImportError:
                pass
            else:
                if isinstance(error, ParamValidationError):
                    rejection_code = "PARAM_VALIDATION_FAILED"
            # Kể cả Describe chưa thấy job, Create vẫn có thể đã tới AWS.
            if self._describe(job) is None:
                if rejection_code in CREATE_REJECTIONS:
                    # Ghi marker trước khi unlock để request lỗi không thể được submit lại.
                    failure = {"job_name": job, "status": "FAILED", "error_code": rejection_code}
                    if not self._put_once(self._failure_key(job), failure):
                        if self._create_failure(job) is None:
                            raise RetrainError("Chưa xác nhận failure marker; giữ claim") from None
                    self._release(job)
                    return
                # Giữ mã lỗi AWS để người vận hành biết vì sao Create không thành công.
                raise RetrainError("Create chưa xác nhận; giữ claim, dùng recover với cùng job",
                                   step="sagemaker.create_processing_job",
                                   code=_safe_code(error) or rejection_code or None) from None

    def _request(self, job):
        stored = self._get(self.bucket, self._request_key(job))
        if stored is None or stored[0]["scope"] != self.infra["scope"]:
            raise RetrainError("Không tìm thấy request trong scope")
        return stored[0]

    def recover_retrain(self, job, *, controller_stopped=False):
        """Chỉ retry cùng tên job; không thu hồi khóa dựa trên thời gian."""
        request = self._request(job)
        if self._describe(job) is not None:
            return self.get_retrain_status(job)
        if self._create_failure(job) is not None:
            return self.get_retrain_status(job)
        if not controller_stopped:
            raise RetrainError("Phải dừng controller cũ trước khi recover job chưa tạo")
        if request["infra"] != self.infra:
            raise RetrainError("Recovery phải dùng infra gốc")
        self._claim(job)
        self._submit(request)
        return self.get_retrain_status(job)

    def _verify_output(self, request):
        bucket, base = _s3(request["config"]["output_uri"])
        prefix = "/".join(part for part in (base, "runs", request["job_name"]) if part)
        stored = self._get(bucket, f"{prefix}/manifest.json")
        if stored is None:
            raise ValueError("Thiếu manifest")
        manifest = stored[0]
        if (not isinstance(manifest, dict) or manifest.get("status") != "complete"
                or manifest.get("run_id") != request["job_name"]
                or manifest.get("quality") not in ("eligible", "rejected", "insufficient_data")
                or not isinstance(manifest.get("result"), dict)
                or not isinstance(manifest.get("files"), list) or not manifest["files"]):
            raise ValueError("Manifest không hợp lệ")
        paths = set()
        for item in manifest["files"]:
            path, checksum, size = item["path"], item["sha256"], item["size"]
            if (not isinstance(path, str) or "\\" in path or any(p in {"", ".", ".."} for p in path.split("/"))
                    or path in paths or path in {"manifest.json", "status.json"}
                    or not isinstance(checksum, str) or not re.fullmatch(r"[0-9a-f]{64}", checksum)
                    or type(size) is not int or size < 0):
                raise ValueError("Danh sách artifact không hợp lệ")
            paths.add(path)
            body = self._client("s3").get_object(Bucket=bucket, Key=f"{prefix}/{path}")["Body"]
            digest, count = hashlib.sha256(), 0
            try:
                while chunk := body.read(1024 * 1024):
                    digest.update(chunk)
                    count += len(chunk)
            finally:
                body.close()
            if count != size or digest.hexdigest() != checksum:
                raise ValueError("Checksum hoặc kích thước artifact không khớp")
        required = {"run-config.json", "snapshot/catalog.parquet", "snapshot/interactions.parquet",
                    "snapshot/source-manifest.json", "snapshot/snapshot-manifest.json",
                    "training/training-report.json"}
        result = manifest["result"]
        if result.get("quality") != manifest["quality"]:
            raise ValueError("Quality của result không khớp manifest")
        if result.get("artifact") not in (None, "model.joblib"):
            raise ValueError("Artifact của result không hợp lệ")
        if manifest["quality"] in {"eligible", "rejected"} or result.get("artifact"):
            required.add("training/model.joblib")
        if not required.issubset(paths):
            raise ValueError("Thiếu snapshot, report hoặc model bắt buộc")
        return manifest["quality"]

    def get_retrain_status(self, job):
        request = self._request(job)
        description = self._describe(job)
        if description is None:
            failure = self._create_failure(job)
            if failure is not None:
                self._release(job)
                return {"job_name": job, "status": "FAILED", "aws_status": "MISSING",
                        "reason": "CREATE_REJECTED", "error_code": failure["error_code"]}
            return {"job_name": job, "status": "REQUESTED", "aws_status": "MISSING", "recovery_required": True}
        state = description["ProcessingJobStatus"]
        result = {"job_name": job, "aws_status": state,
                  "status": {"Completed": "SUCCEEDED", "Failed": "FAILED", "Stopped": "STOPPED"}.get(state, "RUNNING")}
        if state == "Completed":
            try:
                result["quality"] = self._verify_output(request)
            except Exception:
                result.update(status="FAILED", reason="OUTPUT_INCOMPLETE_OR_INVALID")
        if state in TERMINAL:
            self._release(job)
        return result

    def stop_retrain(self, job):
        self._request(job)
        description = self._describe(job)
        if description is None:
            raise RetrainError("Job chưa thấy trên AWS; giữ claim và dùng recovery")
        if description["ProcessingJobStatus"] not in TERMINAL | {"Stopping"}:
            try:
                self._client("sagemaker").stop_processing_job(ProcessingJobName=job)
            except Exception:
                raise RetrainError("Stop chưa được xác nhận; giữ claim") from None
        return self.get_retrain_status(job)
