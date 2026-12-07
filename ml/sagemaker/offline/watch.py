"""Theo dõi Processing Job: in trạng thái và log CloudWatch mỗi phút tới khi job kết thúc.

Ví dụ: python sagemaker/offline/watch.py --config configs/sagemaker.yaml retrain-offline-...
Mã thoát: 0 khi Completed, 1 khi Failed/Stopped.
"""
import argparse
import sys
import time
from pathlib import Path

import boto3
import yaml

LOG_GROUP = "/aws/sagemaker/ProcessingJobs"


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("job_name")
    parser.add_argument("--config", required=True)
    parser.add_argument("--interval", type=int, default=60)
    args = parser.parse_args()
    region = yaml.safe_load(Path(args.config).read_text(encoding="utf-8"))["region"]
    sagemaker = boto3.client("sagemaker", region_name=region)
    logs = boto3.client("logs", region_name=region)
    token, last = None, None
    while True:
        job = sagemaker.describe_processing_job(ProcessingJobName=args.job_name)
        status = job["ProcessingJobStatus"]
        if status != last:
            print("STATUS", time.strftime("%H:%M:%S"), status, job.get("FailureReason", ""), flush=True)
            last = status
        try:
            streams = logs.describe_log_streams(logGroupName=LOG_GROUP, logStreamNamePrefix=args.job_name)["logStreams"]
            if streams:
                request = {"logGroupName": LOG_GROUP, "logStreamName": streams[0]["logStreamName"], "startFromHead": True}
                if token:
                    request["nextToken"] = token
                result = logs.get_log_events(**request)
                for event in result["events"]:
                    print(event["message"][:300], flush=True)
                token = result["nextForwardToken"]
        except Exception as error:  # Log chưa có hoặc thiếu quyền đọc log: vẫn theo dõi trạng thái.
            print("logerr", type(error).__name__, flush=True)
        if status in ("Completed", "Failed", "Stopped"):
            return 0 if status == "Completed" else 1
        time.sleep(args.interval)


if __name__ == "__main__":
    sys.exit(main())
