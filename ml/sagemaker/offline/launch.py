"""Gửi Processing Job chạy notebook 01-aws từ file Amazon trên S3 (không VPC, không RDS).

Ví dụ (chạy trong thư mục ml/):
    python sagemaker/offline/launch.py --config configs/sagemaker.yaml --grid 10 --skip-search
In tên job; theo dõi bằng watch.py.
"""
import argparse
import time
import uuid
from pathlib import Path

import boto3
import yaml

HERE = Path(__file__).resolve().parent
DEFAULT_NOTEBOOK = HERE.parents[1] / "notebooks" / "01-amazon-baseline-content-collaborative-aws.ipynb"


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--config", required=True, help="File SageMaker config (region, bucket, role_arn, image_uri, instance_type)")
    parser.add_argument("--notebook", default=str(DEFAULT_NOTEBOOK))
    parser.add_argument("--mode", choices=("original", "furniture"), default="original")
    parser.add_argument("--grid", default="", help='Mức lọc dùng chung cho cả hai lưới, ví dụ "10" hoặc "5,10"; bỏ trống = lưới trong notebook')
    parser.add_argument("--skip-search", action="store_true", help="Bỏ dò tham số, dùng BEST_ROWS trong run_notebook.py")
    parser.add_argument("--max-hours", type=float, default=12)
    parser.add_argument("--volume-gb", type=int, default=80)
    return parser.parse_args()


def main():
    args = parse_args()
    infra = yaml.safe_load(Path(args.config).read_text(encoding="utf-8"))
    region, bucket = infra["region"], infra["bucket"]
    # Tiền tố retrain- khớp quyền của IAM user gửi job.
    name = f"retrain-offline-{time.strftime('%Y%m%d-%H%M')}-{uuid.uuid4().hex[:6]}"
    code_prefix = f"control/offline/{name}/code"
    s3 = boto3.client("s3", region_name=region)
    for local, key in [(args.notebook, "notebook.ipynb"), (HERE / "run_notebook.py", "run_notebook.py"),
                       (HERE / "setup.sh", "setup.sh")]:
        s3.upload_file(str(local), bucket, f"{code_prefix}/{key}")
    boto3.client("sagemaker", region_name=region).create_processing_job(
        ProcessingJobName=name,
        RoleArn=infra["role_arn"],
        AppSpecification={"ImageUri": infra["image_uri"],
                          "ContainerEntrypoint": ["sh", "/opt/ml/processing/input/code/setup.sh"]},
        ProcessingInputs=[{"InputName": "code", "S3Input": {
            "S3Uri": f"s3://{bucket}/{code_prefix}/", "LocalPath": "/opt/ml/processing/input/code",
            "S3DataType": "S3Prefix", "S3InputMode": "File", "S3DataDistributionType": "FullyReplicated"}}],
        # Continuous: file ghi tới đâu upload tới đó, job lỗi giữa chừng vẫn giữ được CSV đã có.
        ProcessingOutputConfig={"Outputs": [{"OutputName": "artifacts", "S3Output": {
            "S3Uri": f"s3://{bucket}/recommendation/offline/{name}/artifacts/",
            "LocalPath": "/opt/ml/processing/output", "S3UploadMode": "Continuous"}}]},
        ProcessingResources={"ClusterConfig": {"InstanceCount": 1, "InstanceType": infra["instance_type"],
                                               "VolumeSizeInGB": args.volume_gb}},
        StoppingCondition={"MaxRuntimeInSeconds": int(args.max_hours * 3600)},
        Environment={"PYTHONUNBUFFERED": "1", "RUN_MODE": args.mode, "GRID_VALUES": args.grid,
                     "SKIP_SEARCH": "1" if args.skip_search else ""},
    )
    print(name)


if __name__ == "__main__":
    main()
