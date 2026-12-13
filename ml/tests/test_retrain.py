"""Kiểm tra điều phối bằng client giả có conditional write và stream thực."""

import copy
import hashlib
import importlib.util
import io
import json

import pytest

from furniture_recommendation.production.retrain import RetrainError, RetrainService


END = "2026-12-06T00:00:00+00:00"


def test_cli_reports_safe_error_and_job_name(monkeypatch, capsys, tmp_path):
    import yaml
    from pathlib import Path

    script = Path(__file__).resolve().parents[1] / "sagemaker" / "submit_processing_job.py"
    spec = importlib.util.spec_from_file_location("submit_processing_job", script)
    submit_processing_job = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(submit_processing_job)

    infra = {"region": "ap-southeast-1", "bucket": "control", "prefix": "control", "scope": "test",
             "role_arn": "arn:aws:iam::123456789012:role/test", "image_uri": "example/image",
             "subnets": ["subnet-test"], "security_group_ids": ["sg-test"],
             "instance_type": "ml.m5.xlarge", "volume_size_gb": 50, "max_runtime_seconds": 600}
    config = {"source": {"secret_arn": "arn:aws:secretsmanager:ap-southeast-1:123456789012:secret:test-db",
                         "region": "ap-southeast-1", "timezone": "UTC", "sslrootcert": "/opt/ml/rds-ca.pem"},
              "output_uri": "s3://output/recommendation"}
    (tmp_path / "infra.yaml").write_text(yaml.safe_dump(infra), encoding="utf-8")
    (tmp_path / "config.yaml").write_text(yaml.safe_dump(config), encoding="utf-8")

    def fail(self, request_id, config, window_end):
        raise AwsError("AccessDenied", "private-value")

    monkeypatch.setattr(RetrainService, "start_retrain", fail)
    result = submit_processing_job.main([
        "start", "--infra", str(tmp_path / "infra.yaml"), "--config", str(tmp_path / "config.yaml"),
        "--request-id", "request", "--window-end", END,
    ])
    output = capsys.readouterr().err
    assert result == 1
    assert "AccessDenied" in output
    assert "private-value" not in output
    assert "job_name" in output


class AwsError(Exception):
    def __init__(self, code, message=""):
        self.response = {"Error": {"Code": code, "Message": message}}


class S3:
    def __init__(self):
        self.objects = {}
        self.before_delete = None
        self.after_put = None
        self.put_error = None

    def put_object(self, Bucket, Key, Body, IfNoneMatch=None, **kwargs):
        if self.put_error:
            raise self.put_error
        if IfNoneMatch == "*" and (Bucket, Key) in self.objects:
            raise AwsError("PreconditionFailed")
        self.objects[Bucket, Key] = bytes(Body)
        if self.after_put:
            callback, self.after_put = self.after_put, None
            callback()
        return {"ETag": self.etag(Bucket, Key)}

    def etag(self, bucket, key):
        return '"' + hashlib.sha256(self.objects[bucket, key]).hexdigest() + '"'

    def get_object(self, Bucket, Key):
        if (Bucket, Key) not in self.objects:
            raise AwsError("NoSuchKey")
        return {"Body": io.BytesIO(self.objects[Bucket, Key]), "ETag": self.etag(Bucket, Key)}

    def delete_object(self, Bucket, Key, IfMatch):
        if self.before_delete:
            callback, self.before_delete = self.before_delete, None
            callback()
        if self.etag(Bucket, Key) != IfMatch:
            raise AwsError("PreconditionFailed")
        del self.objects[Bucket, Key]


class SageMaker:
    def __init__(self):
        self.jobs = {}
        self.creates = []
        self.timeout = None
        self.describe_error = None
        self.create_error = None

    def create_processing_job(self, **payload):
        self.creates.append(payload)
        if self.create_error:
            raise self.create_error
        job = payload["ProcessingJobName"]
        if job in self.jobs:
            raise AwsError("ResourceInUse")
        if self.timeout != "before":
            self.jobs[job] = "InProgress"
        if self.timeout:
            raise TimeoutError("Thông tin nhạy cảm không được in")

    def describe_processing_job(self, ProcessingJobName):
        if self.describe_error:
            raise self.describe_error
        if ProcessingJobName not in self.jobs:
            raise AwsError("ValidationException", "Could not find processing job")
        return {"ProcessingJobStatus": self.jobs[ProcessingJobName]}

    def stop_processing_job(self, ProcessingJobName):
        self.jobs[ProcessingJobName] = "Stopping"


@pytest.fixture
def setup():
    infra = {"region": "ap-southeast-1", "bucket": "control", "prefix": "control",
             "scope": "test", "role_arn": "arn:aws:iam::123456789012:role/test",
             "image_uri": "example/image@sha256:test", "subnets": ["subnet-test"],
             "security_group_ids": ["sg-test"], "instance_type": "ml.m5.xlarge",
             "volume_size_gb": 50, "max_runtime_seconds": 600}
    config = {"source": {"secret_arn": "arn:aws:secretsmanager:ap-southeast-1:123456789012:secret:test-db",
                         "region": "ap-southeast-1", "timezone": "UTC", "sslrootcert": "/opt/ml/rds-ca.pem"},
              "output_uri": "s3://output/recommendation"}
    s3, sm = S3(), SageMaker()
    service = RetrainService(infra, s3_client=s3, sagemaker_client=sm)
    return service, config, s3, sm


def test_idempotency_normalization_and_payload(setup):
    service, config, s3, sm = setup
    job = service.start_retrain("request", config, END)
    assert len(job) <= 63
    from furniture_recommendation.production.config import validate_config
    assert service.start_retrain("request", validate_config(config), "2026-12-06T00:00:00Z") == job
    assert len(sm.creates) == 1
    payload = sm.creates[0]
    assert payload["AppSpecification"]["ContainerEntrypoint"] == ["python", "/opt/program/ml/sagemaker/processing_entrypoint.py"]
    assert payload["AppSpecification"]["ContainerArguments"] == [
        "--config", "/opt/ml/processing/input/config/production.json", "--run-id", job, "--window-end", END]
    assert payload["NetworkConfig"]["EnableNetworkIsolation"] is False
    assert payload["ProcessingResources"]["ClusterConfig"]["InstanceCount"] == 1
    assert "ProcessingOutputConfig" not in payload
    assert payload["Environment"]["PYTHONPATH"] == "/opt/program/ml/src"
    key = f"control/requests/{job}/input/production.json"
    assert json.loads(s3.objects["control", key]) == validate_config(config)


def test_code_uri_runs_bootstrap_with_extra_input(setup):
    service, config, s3, sm = setup
    infra = dict(service.infra, code_uri="s3://control/control/runtime/code/abc123/")
    service = RetrainService(infra, s3_client=s3, sagemaker_client=sm)
    job = service.start_retrain("bundle", config, END)
    payload = sm.creates[-1]
    assert payload["AppSpecification"]["ContainerEntrypoint"] == ["sh", "/opt/ml/processing/input/code/bootstrap.sh"]
    assert payload["AppSpecification"]["ContainerArguments"][-3:] == [job, "--window-end", END]
    code = payload["ProcessingInputs"][-1]
    assert code["InputName"] == "code" and code["S3Input"]["S3Uri"] == infra["code_uri"]
    assert code["S3Input"]["LocalPath"] == "/opt/ml/processing/input/code"


@pytest.mark.parametrize("uri", ["s3://other/control/runtime/code/x/", "s3://control/control/requests/x/", "https://x"])
def test_code_uri_must_stay_in_runtime_prefix(setup, uri):
    service, _, s3, sm = setup
    with pytest.raises(ValueError):
        RetrainService(dict(service.infra, code_uri=uri), s3_client=s3, sagemaker_client=sm)


def test_request_write_failure_identifies_step_without_leaking_sdk_message(setup):
    service, config, s3, sm = setup
    s3.put_error = AwsError("AccessDenied", "private-value")
    with pytest.raises(RetrainError) as failure:
        service.start_retrain("request", config, END)
    assert failure.value.step == "s3.put_request"
    assert failure.value.code == "AccessDenied"
    assert "private-value" not in str(failure.value)
    assert not s3.objects
    assert not sm.creates


@pytest.mark.parametrize("change", ["config", "window", "infra"])
def test_conflicting_request_is_immutable(setup, change):
    service, config, s3, sm = setup
    service.start_retrain("request", config, END)
    previous = copy.deepcopy(s3.objects)
    end = END
    if change == "config":
        config["output_uri"] += "-changed"
    elif change == "window":
        end = "2026-12-07T00:00:00Z"
    else:
        service.infra["volume_size_gb"] += 1
    with pytest.raises(RetrainError, match="request_id"):
        service.start_retrain("request", config, end)
    assert s3.objects == previous
    assert len(sm.creates) == 1


def test_competing_scope_and_manual_recovery(setup):
    service, config, s3, sm = setup
    first = service.start_retrain("first", config, END)
    with pytest.raises(RetrainError, match="Scope"):
        service.start_retrain("second", config, END)
    second = service.start_retrain("second", config, END)
    assert len(sm.creates) == 1
    assert service.get_retrain_status(second)["recovery_required"]
    sm.jobs[first] = "Stopped"
    assert service.recover_retrain(second, controller_stopped=True)["status"] == "RUNNING"
    assert json.loads(s3.objects["control", service.active_key])["job_name"] == second


def test_concurrent_duplicate_between_request_claim_and_create(setup):
    service, config, s3, sm = setup
    observed = []
    s3.after_put = lambda: observed.append(service.start_retrain("request", config, END))
    job = service.start_retrain("request", config, END)
    assert observed == [job]
    assert len(sm.creates) == 1


def test_invalid_config_or_window_never_writes_aws(setup):
    service, config, s3, sm = setup
    config["window_end"] = "2026-12-07T00:00:00Z"
    with pytest.raises(ValueError, match="window_end"):
        service.start_retrain("request", config, END)
    del config["window_end"]
    config["window"] = {"days": -1}
    with pytest.raises(ValueError):
        service.start_retrain("request", config, END)
    assert not s3.objects and not sm.creates


@pytest.mark.parametrize("timeout", ["before", "after"])
def test_create_timeout_preserves_claim_and_recovers(setup, timeout):
    service, config, s3, sm = setup
    sm.timeout = timeout
    if timeout == "before":
        with pytest.raises(RetrainError, match="Create"):
            service.start_retrain("request", config, END)
    else:
        service.start_retrain("request", config, END)
    job = service.start_retrain("request", config, END)
    assert ("control", service.active_key) in s3.objects
    assert len(sm.creates) == 1
    if timeout == "before":
        with pytest.raises(RetrainError, match="controller"):
            service.recover_retrain(job)
    sm.timeout = None
    assert service.recover_retrain(job, controller_stopped=True)["status"] == "RUNNING"
    assert {p["ProcessingJobName"] for p in sm.creates} == {job}


@pytest.mark.parametrize("code", ["ValidationException", "AccessDeniedException", "ResourceLimitExceeded"])
def test_definitive_create_rejection_releases_scope_without_resubmitting(setup, code):
    service, config, s3, sm = setup
    sm.create_error = AwsError(code, "Không lưu thông tin nhạy cảm từ AWS")
    job = service.start_retrain("rejected", config, END)
    marker = s3.objects["control", service._failure_key(job)]
    assert json.loads(marker) == {"job_name": job, "status": "FAILED", "error_code": code}
    assert ("control", service.active_key) not in s3.objects
    assert service.get_retrain_status(job) == {
        "job_name": job, "status": "FAILED", "aws_status": "MISSING",
        "reason": "CREATE_REJECTED", "error_code": code,
    }
    assert service.start_retrain("rejected", config, END) == job
    assert service.recover_retrain(job, controller_stopped=True)["status"] == "FAILED"
    assert len(sm.creates) == 1
    sm.create_error = None
    service.infra["image_uri"] = "example/fixed-image@sha256:test"
    next_job = service.start_retrain("fixed", config, END)
    assert next_job != job
    assert service.get_retrain_status(next_job)["status"] == "RUNNING"
    assert s3.objects["control", service._failure_key(job)] == marker
    assert service.get_retrain_status(job)["status"] == "FAILED"
    assert json.loads(s3.objects["control", service.active_key])["job_name"] == next_job


@pytest.mark.parametrize("code", ["ValidationException", "AccessDeniedException", "InternalFailure", "ThrottlingException"])
def test_rejected_create_with_unknown_describe_retains_claim(setup, code):
    service, config, s3, sm = setup
    sm.create_error = AwsError(code)
    sm.describe_error = AwsError("AccessDeniedException")
    with pytest.raises(RetrainError, match="Describe"):
        service.start_retrain("request", config, END)
    job = service.start_retrain("request", config, END)
    assert ("control", service.active_key) in s3.objects
    assert ("control", service._failure_key(job)) not in s3.objects


@pytest.mark.parametrize("code", ["InternalFailure", "ThrottlingException"])
def test_ambiguous_create_error_and_missing_job_retains_claim(setup, code):
    service, config, s3, sm = setup
    sm.create_error = AwsError(code)
    with pytest.raises(RetrainError, match="Create"):
        service.start_retrain("request", config, END)
    job = service.start_retrain("request", config, END)
    assert service.get_retrain_status(job)["status"] == "REQUESTED"
    assert ("control", service.active_key) in s3.objects
    assert ("control", service._failure_key(job)) not in s3.objects


def test_failure_marker_persists_before_release_and_next_request_recovers_claim(setup):
    service, config, s3, sm = setup
    sm.create_error = AwsError("ValidationException")
    def interrupted():
        raise OSError("Controller dừng sau khi ghi marker")
    s3.before_delete = interrupted
    with pytest.raises(RetrainError, match="claim"):
        service.start_retrain("rejected", config, END)
    assert ("control", service.active_key) in s3.objects
    sm.create_error = None
    next_job = service.start_retrain("next", config, END)
    assert service.get_retrain_status(next_job)["status"] == "RUNNING"


def test_rejection_does_not_release_when_describe_finds_existing_job(setup):
    service, config, s3, sm = setup
    job = service.prepare_request("request", config, END)["job_name"]
    sm.jobs[job] = "InProgress"
    sm.create_error = AwsError("ValidationException")
    assert service.start_retrain("request", config, END) == job
    assert service.get_retrain_status(job)["status"] == "RUNNING"
    assert ("control", service.active_key) in s3.objects
    assert ("control", service._failure_key(job)) not in s3.objects


@pytest.mark.parametrize("description", ["missing", "unknown", "existing"])
def test_sdk_parameter_validation_failure_is_terminal_only_when_missing(setup, description):
    from botocore.exceptions import ParamValidationError

    service, config, s3, sm = setup
    service.infra["role_arn"] = "bad"
    sm.create_error = ParamValidationError(report="Invalid length for parameter RoleArn; private-value")
    job = service.prepare_request("invalid-role", config, END)["job_name"]
    if description == "unknown":
        sm.describe_error = AwsError("AccessDeniedException")
        with pytest.raises(RetrainError, match="Describe"):
            service.start_retrain("invalid-role", config, END)
        assert ("control", service.active_key) in s3.objects
        assert ("control", service._failure_key(job)) not in s3.objects
        return
    if description == "existing":
        sm.jobs[job] = "InProgress"
    assert service.start_retrain("invalid-role", config, END) == job
    if description == "existing":
        assert service.get_retrain_status(job)["status"] == "RUNNING"
        assert ("control", service.active_key) in s3.objects
        assert ("control", service._failure_key(job)) not in s3.objects
        return
    marker = s3.objects["control", service._failure_key(job)]
    assert json.loads(marker) == {
        "job_name": job, "status": "FAILED", "error_code": "PARAM_VALIDATION_FAILED",
    }
    assert b"private-value" not in marker
    assert ("control", service.active_key) not in s3.objects
    assert service.get_retrain_status(job)["error_code"] == "PARAM_VALIDATION_FAILED"
    assert service.start_retrain("invalid-role", config, END) == job
    assert service.recover_retrain(job, controller_stopped=True)["status"] == "FAILED"
    assert len(sm.creates) == 1
    service.infra["role_arn"] = "arn:aws:iam::123456789012:role/fixed"
    sm.create_error = None
    next_job = service.start_retrain("fixed-role", config, END)
    assert service.get_retrain_status(next_job)["status"] == "RUNNING"


@pytest.mark.parametrize("code", ["AccessDeniedException", "ThrottlingException", "ValidationException"])
def test_unknown_describe_never_means_missing_or_unlock(setup, code):
    service, config, s3, sm = setup
    job = service.start_retrain("request", config, END)
    sm.describe_error = AwsError(code, "Không được coi lỗi này là missing")
    with pytest.raises(RetrainError, match="Describe"):
        service.get_retrain_status(job)
    assert ("control", service.active_key) in s3.objects


def test_stop_and_conditional_release_protect_new_owner(setup):
    service, config, s3, sm = setup
    job = service.start_retrain("request", config, END)
    assert service.stop_retrain(job)["aws_status"] == "Stopping"
    assert ("control", service.active_key) in s3.objects
    sm.jobs[job] = "Stopped"
    def replace():
        s3.objects["control", service.active_key] = b'{"job_name":"new-owner"}'
    s3.before_delete = replace
    assert service.get_retrain_status(job)["status"] == "STOPPED"
    assert json.loads(s3.objects["control", service.active_key])["job_name"] == "new-owner"


def publish(s3, job, quality="eligible"):
    paths = ["run-config.json", "snapshot/catalog.parquet", "snapshot/interactions.parquet",
             "snapshot/source-manifest.json", "snapshot/snapshot-manifest.json", "training/training-report.json"]
    if quality != "insufficient_data":
        paths.append("training/model.joblib")
    files = []
    for path in paths:
        data = (b"artifact" * 160000) if path.endswith("joblib") else b"{}"
        s3.objects["output", f"recommendation/runs/{job}/{path}"] = data
        files.append({"path": path, "sha256": hashlib.sha256(data).hexdigest(), "size": len(data)})
    manifest = {"run_id": job, "status": "complete", "quality": quality, "files": files, "result": {"quality": quality}}
    key = ("output", f"recommendation/runs/{job}/manifest.json")
    s3.objects[key] = json.dumps(manifest).encode()
    return key, manifest


@pytest.mark.parametrize("quality", ["eligible", "rejected", "insufficient_data"])
def test_success_requires_verified_output_quality_is_separate(setup, quality):
    service, config, s3, sm = setup
    job = service.start_retrain("request", config, END)
    publish(s3, job, quality)
    assert service.get_retrain_status(job)["status"] == "RUNNING"
    sm.jobs[job] = "Completed"
    result = service.get_retrain_status(job)
    assert result["status"] == "SUCCEEDED"
    assert result["quality"] == quality
    assert ("control", service.active_key) not in s3.objects


@pytest.mark.parametrize("damage", ["missing", "artifact_missing", "json", "checksum", "size", "partial", "quality", "traversal", "duplicate", "run_id"])
def test_completed_but_invalid_output_fails(setup, damage):
    service, config, s3, sm = setup
    job = service.start_retrain("request", config, END)
    key, manifest = publish(s3, job)
    if damage == "missing":
        del s3.objects[key]
    elif damage == "artifact_missing":
        del s3.objects["output", f"recommendation/runs/{job}/training/model.joblib"]
    elif damage == "json":
        s3.objects[key] = b"{"
    else:
        if damage == "checksum":
            manifest["files"][0]["sha256"] = "0" * 64
        elif damage == "size":
            manifest["files"][0]["size"] += 1
        elif damage == "partial":
            manifest["files"] = manifest["files"][:1]
        elif damage == "quality":
            manifest["quality"] = "unknown"
        elif damage == "traversal":
            manifest["files"][0]["path"] = "../other"
        elif damage == "duplicate":
            manifest["files"].append(manifest["files"][0])
        else:
            manifest["run_id"] = "different-job"
        s3.objects[key] = json.dumps(manifest).encode()
    sm.jobs[job] = "Completed"
    assert service.get_retrain_status(job)["status"] == "FAILED"
