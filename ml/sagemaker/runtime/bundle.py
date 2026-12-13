"""Chạy pipeline production bằng image có sẵn, không cần build Docker.

1. build-wheel: Processing Job không VPC biên dịch wheel LightFM trên đúng image, lưu vào S3.
2. upload-code: đóng gói source `ml/src` + bootstrap.sh + wheel vào một prefix S3 theo hash nội dung,
   in `code_uri` để ghi vào sagemaker.yaml. retrain.py thấy `code_uri` sẽ gắn input này và chạy bootstrap.

Ví dụ (trong thư mục ml/):
    python sagemaker/runtime/bundle.py build-wheel --infra configs/sagemaker.yaml
    python sagemaker/runtime/bundle.py status --infra configs/sagemaker.yaml --job-name <tên>
    python sagemaker/runtime/bundle.py upload-code --infra configs/sagemaker.yaml
"""
import argparse
import hashlib
import sys
import time
import uuid
from pathlib import Path

import boto3
import yaml

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parents[1] / "src" / "furniture_recommendation"
WHEEL_VERSION = "lightfm-1.17"


def wheel_prefix(infra):
    return f"{infra['prefix'].strip('/')}/runtime/wheels/{WHEEL_VERSION}"


def build_wheel(infra, s3, sagemaker):
    # Tiền tố retrain- khớp quyền của IAM user gửi job.
    name = f"retrain-wheel-{time.strftime('%Y%m%d-%H%M')}-{uuid.uuid4().hex[:6]}"
    code_prefix = f"{infra['prefix'].strip('/')}/runtime/build/{name}"
    s3.upload_file(str(HERE / "build_wheel.sh"), infra["bucket"], f"{code_prefix}/build_wheel.sh")
    sagemaker.create_processing_job(
        ProcessingJobName=name,
        RoleArn=infra["role_arn"],
        AppSpecification={"ImageUri": infra["image_uri"],
                          "ContainerEntrypoint": ["sh", "/opt/ml/processing/input/code/build_wheel.sh"]},
        ProcessingInputs=[{"InputName": "code", "S3Input": {
            "S3Uri": f"s3://{infra['bucket']}/{code_prefix}/", "LocalPath": "/opt/ml/processing/input/code",
            "S3DataType": "S3Prefix", "S3InputMode": "File", "S3DataDistributionType": "FullyReplicated"}}],
        ProcessingOutputConfig={"Outputs": [{"OutputName": "wheels", "S3Output": {
            "S3Uri": f"s3://{infra['bucket']}/{wheel_prefix(infra)}/",
            "LocalPath": "/opt/ml/processing/output", "S3UploadMode": "EndOfJob"}}]},
        ProcessingResources={"ClusterConfig": {"InstanceCount": 1, "InstanceType": infra["instance_type"],
                                               "VolumeSizeInGB": 20}},
        StoppingCondition={"MaxRuntimeInSeconds": 1800},
        Environment={"PYTHONUNBUFFERED": "1"},
    )
    return name


def upload_code(infra, s3):
    bucket = infra["bucket"]
    wheels = [item["Key"] for item in s3.list_objects_v2(Bucket=bucket, Prefix=wheel_prefix(infra) + "/").get("Contents", [])
              if item["Key"].endswith(".whl")]
    if len(wheels) != 1:
        raise SystemExit(f"Cần đúng một wheel LightFM tại {wheel_prefix(infra)}; chạy build-wheel trước")
    files = sorted(p for p in SOURCE.rglob("*.py") if "__pycache__" not in p.parts)
    files.append(HERE / "bootstrap.sh")
    digest = hashlib.sha256()
    for path in files:
        digest.update(path.relative_to(HERE.parents[1]).as_posix().encode())
        digest.update(path.read_bytes())
    digest.update(wheels[0].encode())
    prefix = f"{infra['prefix'].strip('/')}/runtime/code/{digest.hexdigest()[:16]}"
    for path in files[:-1]:
        s3.upload_file(str(path), bucket, f"{prefix}/src/{path.relative_to(SOURCE.parent).as_posix()}")
    s3.upload_file(str(HERE / "bootstrap.sh"), bucket, f"{prefix}/bootstrap.sh")
    s3.copy_object(Bucket=bucket, Key=f"{prefix}/wheels/{wheels[0].rsplit('/', 1)[1]}",
                   CopySource={"Bucket": bucket, "Key": wheels[0]})
    return f"s3://{bucket}/{prefix}/"


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=("build-wheel", "status", "upload-code"))
    parser.add_argument("--infra", required=True)
    parser.add_argument("--job-name")
    args = parser.parse_args()
    infra = yaml.safe_load(Path(args.infra).read_text(encoding="utf-8"))
    s3 = boto3.client("s3", region_name=infra["region"])
    sagemaker = boto3.client("sagemaker", region_name=infra["region"])
    if args.command == "build-wheel":
        print(build_wheel(infra, s3, sagemaker))
    elif args.command == "status":
        job = sagemaker.describe_processing_job(ProcessingJobName=args.job_name)
        print(job["ProcessingJobStatus"], job.get("FailureReason", ""), job.get("ExitMessage", ""))
    else:
        print(upload_code(infra, s3))
    return 0


if __name__ == "__main__":
    sys.exit(main())
