"""Gửi Processing Job (không VPC) chạy ml/scripts/sample_amazon_core.py trên dữ liệu Amazon gốc ở S3.

Ví dụ (thư mục gốc repo):
    python ml/sagemaker/sampling_job.py start --infra ml/configs/sagemaker.yaml \
        --reviews s3://dataset-recommeder/amazon-recommender/raw/amazon-reviews/Home_and_Kitchen_5.json \
        --metadata s3://dataset-recommeder/amazon-recommender/raw/amazon-metadata/meta_Home_and_Kitchen.json
    python ml/sagemaker/sampling_job.py status --infra ml/configs/sagemaker.yaml --job-name <tên>
Kết quả: s3://<bucket>/recommendation/sampling/<tên job>/ (asins.json, reviewers.json, titles-en.json, stats.json).
"""

import argparse
import sys
import time
import uuid
from pathlib import Path

import boto3
import yaml

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "sample_amazon_core.py"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=("start", "status"))
    parser.add_argument("--infra", required=True)
    parser.add_argument("--job-name")
    parser.add_argument("--reviews")
    parser.add_argument("--metadata")
    parser.add_argument("--scope", default="furniture")
    parser.add_argument("--instance-type", default="ml.m5.2xlarge")
    parser.add_argument("--extra", default="", help="Tham số thêm cho script, ví dụ '--p 0.15 --e 0.02'")
    args = parser.parse_args()
    infra = yaml.safe_load(Path(args.infra).read_text(encoding="utf-8"))
    sagemaker = boto3.client("sagemaker", region_name=infra["region"])
    if args.command == "status":
        job = sagemaker.describe_processing_job(ProcessingJobName=args.job_name)
        print(job["ProcessingJobStatus"], job.get("FailureReason", ""))
        return 0
    name = f"retrain-sampling-{time.strftime('%Y%m%d-%H%M')}-{uuid.uuid4().hex[:6]}"
    code = f"{infra['prefix'].strip('/')}/sampling/{name}/code"
    boto3.client("s3", region_name=infra["region"]).upload_file(str(SCRIPT), infra["bucket"], f"{code}/sample_amazon_core.py")
    # Ghi dưới runs/ để user điều phối (chỉ có GetObject trên runs/*) tải được kết quả.
    output = f"s3://{infra['bucket']}/recommendation/runs/{name}/sample/"
    sagemaker.create_processing_job(
        ProcessingJobName=name,
        RoleArn=infra["role_arn"],
        AppSpecification={
            "ImageUri": infra["image_uri"],
            "ContainerEntrypoint": ["python", "/opt/ml/processing/input/code/sample_amazon_core.py"],
            "ContainerArguments": ["--reviews", args.reviews, "--metadata", args.metadata,
                                   "--output", "/opt/ml/processing/output", "--scope", args.scope,
                                   *args.extra.split()],
        },
        ProcessingInputs=[{"InputName": "code", "S3Input": {
            "S3Uri": f"s3://{infra['bucket']}/{code}/", "LocalPath": "/opt/ml/processing/input/code",
            "S3DataType": "S3Prefix", "S3InputMode": "File", "S3DataDistributionType": "FullyReplicated"}}],
        ProcessingOutputConfig={"Outputs": [{"OutputName": "sample", "S3Output": {
            "S3Uri": output, "LocalPath": "/opt/ml/processing/output", "S3UploadMode": "EndOfJob"}}]},
        ProcessingResources={"ClusterConfig": {"InstanceCount": 1, "InstanceType": args.instance_type,
                                               "VolumeSizeInGB": 60}},
        StoppingCondition={"MaxRuntimeInSeconds": 3 * 3600},
        # File gốc (~19 GB) được tải về ổ đĩa job trước khi đọc.
        Environment={"PYTHONUNBUFFERED": "1", "AWS_DEFAULT_REGION": infra["region"],
                      "SAMPLE_TMP": "/opt/ml/processing/tmp"},
    )
    print(name)
    print(output)
    return 0


if __name__ == "__main__":
    sys.exit(main())
