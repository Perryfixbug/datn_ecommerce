"""CLI điều phối Processing Job; không provision tài nguyên AWS."""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from furniture_recommendation.production.retrain import RetrainError, RetrainService
# from ..src.furniture_recommendation.production.retrain import RetrainService

def load_config(path):
    import yaml

    with Path(path).open(encoding="utf-8") as stream:
        value = yaml.safe_load(stream)
    if not isinstance(value, dict):
        raise ValueError("Cấu hình phải là object")
    return value


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["start", "status", "stop", "dry-run", "recover"])
    parser.add_argument("--infra", required=True)
    parser.add_argument("--config")
    parser.add_argument("--request-id")
    parser.add_argument("--window-end")
    parser.add_argument("--job-name")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--wait", action="store_true")
    parser.add_argument("--poll-seconds", type=float, default=10)
    parser.add_argument("--controller-stopped", action="store_true",
                        help="Xác nhận controller cũ đã dừng trước khi recovery")
    args = parser.parse_args(argv)
    if not 0 < args.poll_seconds <= 15:
        parser.error("--poll-seconds phải lớn hơn 0 và không quá 15")
    if args.dry_run and args.command not in {"start", "dry-run"}:
        parser.error("--dry-run chỉ dùng với start")
    job = None
    try:
        service = RetrainService(load_config(args.infra))
        if args.command in {"start", "dry-run"}:
            if not all((args.config, args.request_id, args.window_end)):
                parser.error("Cần --config, --request-id và --window-end")
            config = load_config(args.config)
            request = service.prepare_request(args.request_id, config, args.window_end)
            job = request["job_name"]
            if args.command == "dry-run" or args.dry_run:
                print(json.dumps(service.build_payload(request), indent=2))
                return 0
            job = service.start_retrain(args.request_id, config, args.window_end)
            result = service.get_retrain_status(job)
        else:
            if not args.job_name:
                parser.error("Cần --job-name")
            job = args.job_name
            if args.command == "stop":
                result = service.stop_retrain(job)
            elif args.command == "recover":
                result = service.recover_retrain(job, controller_stopped=args.controller_stopped)
            else:
                result = service.get_retrain_status(job)
        while args.wait and result["status"] in {"REQUESTED", "RUNNING"}:
            if result.get("recovery_required"):
                print(json.dumps(result))
                return 1
            time.sleep(args.poll_seconds)
            result = service.get_retrain_status(job)
        print(json.dumps(result))
        return int(result["status"] in {"FAILED", "STOPPED"} or result.get("recovery_required", False))
    except Exception as error:
        # Chỉ xuất mã lỗi từ SDK; thông điệp gốc có thể chứa DSN hoặc secret.
        raw_code = getattr(error, "response", {}).get("Error", {}).get("Code")
        code = raw_code if isinstance(raw_code, str) and raw_code.isidentifier() else None
        # Lỗi cấu hình và lỗi điều phối có thông điệp cố định, không chứa secret;
        # in ra để biết sai ở đâu thay vì chỉ thấy "ValueError".
        message = str(error) if isinstance(error, (ValueError, RetrainError)) else None
        print(json.dumps({"job_name": job, "error_type": type(error).__name__,
                          "error_code": code or getattr(error, "code", None),
                          "step": getattr(error, "step", None), "message": message,
                          "hint": "Kiểm tra trạng thái job và request trên S3 trước khi recovery."}), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
