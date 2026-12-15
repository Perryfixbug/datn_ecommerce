"""Điều phối một run độc lập, chỉ công bố manifest sau khi đủ artifact."""

from __future__ import annotations

import argparse
import hashlib
import importlib.metadata
import json
import logging
import os
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from .config import load_config, validate_config

LOG = logging.getLogger(__name__)


def write_json(path: Path, value: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False), encoding="utf-8")
    temporary.replace(path)


def checksum(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def parse_window_end(value: str) -> datetime:
    result = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if result.tzinfo is None:
        raise ValueError("window_end phải có múi giờ")
    return result.astimezone(timezone.utc)


def snapshot_signature(config: dict, window_end: datetime) -> str:
    # Khóa model không ảnh hưởng dữ liệu; retry train có thể thay model trên cùng snapshot.
    source = {"source": config["source"], "window": config["window"], "window_end": window_end.isoformat()}
    return hashlib.sha256(json.dumps(source, sort_keys=True).encode()).hexdigest()


def seal_snapshot(directory: Path, signature: str) -> None:
    files = [{"path": p.name, "size": p.stat().st_size, "sha256": checksum(p)}
             for p in sorted(directory.iterdir()) if p.is_file() and p.name != "snapshot-manifest.json"]
    write_json(directory / "snapshot-manifest.json", {"signature": signature, "files": files})


def reuse_snapshot(source: Path, destination: Path, signature: str) -> None:
    manifest = json.loads((source / "snapshot-manifest.json").read_text(encoding="utf-8"))
    if manifest.get("signature") != signature:
        raise ValueError("Snapshot không khớp cửa sổ hoặc cấu hình nguồn")
    names = set()
    for item in manifest["files"]:
        name = item["path"]
        if not isinstance(name, str) or Path(name).name != name or name in names:
            raise ValueError("Đường dẫn snapshot không hợp lệ")
        names.add(name)
        file = source / name
        if file.is_symlink() or file.stat().st_size != item["size"] or checksum(file) != item["sha256"]:
            raise ValueError("Snapshot không qua kiểm tra checksum")
    if not {"catalog.parquet", "interactions.parquet", "source-manifest.json"}.issubset(names):
        raise ValueError("Snapshot thiếu file bắt buộc")
    destination.mkdir(parents=True, exist_ok=False)
    for name in names | {"snapshot-manifest.json"}:
        shutil.copyfile(source / name, destination / name)


def publish(directory: Path, manifest: dict, output_uri: str, region: str, s3=None,
            publish_latest: bool = False) -> None:
    target = urlsplit(output_uri)
    if target.scheme != "s3" or not target.netloc or target.query or target.fragment:
        raise ValueError("output_uri phải là S3 URI")
    if s3 is None:
        import boto3
        from botocore.config import Config
        s3 = boto3.client("s3", region_name=region, config=Config(retries={"mode": "standard", "max_attempts": 4}))
    prefix = "/".join(filter(None, [target.path.strip("/"), "runs", manifest["run_id"]]))
    # Put có điều kiện ngăn tái sử dụng run-id ghi đè artifact đã công bố.
    claim_key = prefix + "/_publish-claim.json"
    s3.put_object(Bucket=target.netloc, Key=claim_key, Body=b"{}", IfNoneMatch="*")
    for item in manifest["files"]:
        s3.upload_file(str(directory / item["path"]), target.netloc, prefix + "/" + item["path"],
                       ExtraArgs={"Metadata": {"sha256": item["sha256"]}})
        remote = s3.head_object(Bucket=target.netloc, Key=prefix + "/" + item["path"])
        if remote["ContentLength"] != item["size"] or remote.get("Metadata", {}).get("sha256") != item["sha256"]:
            raise RuntimeError("Artifact S3 không khớp manifest")
    s3.put_object(Bucket=target.netloc, Key=prefix + "/manifest.json",
                  Body=json.dumps(manifest, ensure_ascii=False, allow_nan=False).encode(),
                  ContentType="application/json", IfNoneMatch="*")
    if publish_latest:
        publish_latest_pointer(s3, target.netloc, target.path.strip("/"), prefix, manifest)


def latest_pointer(prefix: str, manifest: dict) -> dict | None:
    """Con trỏ cố định để API nạp ứng viên; chỉ có khi model đạt ngưỡng và đã chạy batch."""
    serving = (manifest.get("result") or {}).get("serving")
    if manifest.get("quality") != "eligible" or not serving:
        return None
    path = "training/" + serving["candidates"]
    item = next((file for file in manifest["files"] if file["path"] == path), None)
    if item is None:
        raise RuntimeError("Manifest thiếu file ứng viên")
    return {"schema_version": 1, "run_id": manifest["run_id"], "window_end": manifest["window_end"],
            "candidates_key": prefix + "/" + path, "size": item["size"], "sha256": item["sha256"],
            "users": serving["users"], "products": serving["products"]}


def publish_latest_pointer(s3, bucket: str, base: str, prefix: str, manifest: dict) -> bool:
    pointer = latest_pointer(prefix, manifest)
    if pointer is None:
        return False
    key = "/".join(filter(None, [base, "latest.json"]))
    try:
        current = json.loads(s3.get_object(Bucket=bucket, Key=key)["Body"].read())
    except Exception as error:  # chưa có con trỏ thì tạo mới; lỗi khác dừng để không ghi đè mù
        if getattr(error, "response", {}).get("Error", {}).get("Code") not in {"NoSuchKey", "404"}:
            raise
        current = None
    # Không để run cũ chạy xong muộn hơn ghi đè kết quả mới hơn.
    if current and parse_window_end(current["window_end"]) > parse_window_end(pointer["window_end"]):
        LOG.info("Bỏ qua latest.json: đã có run mới hơn")
        return False
    s3.put_object(Bucket=bucket, Key=key, ContentType="application/json",
                  Body=json.dumps(pointer, ensure_ascii=False, allow_nan=False).encode())
    return True


def validate_artifact(path: Path) -> None:
    """Nạp artifact vừa tạo trong process sạch trước khi công bố lên S3."""
    code = """
import sys
import joblib
model = joblib.load(sys.argv[1])
if not model.user_ids or not model.product_ids:
    raise ValueError('Artifact thiếu mapping')
for user in model.user_ids[:3]:
    ranked = model.recommend(user, 10)
    if (len(ranked) != len(set(ranked)) or len(ranked) > 10
            or not set(ranked).issubset(model.product_ids)
            or set(ranked) & model.histories.get(user, set())):
        raise ValueError('Artifact trả recommendation không hợp lệ')
"""
    environment = os.environ.copy()
    environment["PYTHONPATH"] = str(Path(__file__).resolve().parents[2]) + os.pathsep + environment.get("PYTHONPATH", "")
    try:
        result = subprocess.run([sys.executable, "-c", code, str(path.resolve())],
                                env=environment, capture_output=True, timeout=120, check=False)
    except (OSError, subprocess.TimeoutExpired):
        raise RuntimeError("ARTIFACT_LOAD_FAILED") from None
    if result.returncode:
        raise RuntimeError("ARTIFACT_LOAD_FAILED")


def validate_candidates(path: Path, product_ids: set[str] | None = None) -> None:
    """Đọc lại file ứng viên: đúng schema, điểm thuộc [0, 1], không gợi ý chính nó."""
    import gzip

    with gzip.open(path, "rt", encoding="utf-8") as handle:
        data = json.load(handle)
    if data.get("schema_version") != 1 or data.get("score_range") != [0, 1]:
        raise RuntimeError("CANDIDATES_INVALID")
    for group in ("users", "products"):
        for key, rows in data[group].items():
            items = [row[0] for row in rows]
            if (len(items) != len(set(items)) or (group == "products" and key in items)
                    or any(not 0 <= row[1] <= 1 for row in rows)
                    or (product_ids is not None and not set(items) <= product_ids)):
                raise RuntimeError("CANDIDATES_INVALID")
    # Danh sách phổ biến là tùy chọn (file của run cũ chưa có).
    popular = data.get("popular", [])
    items = [row[0] for row in popular]
    if (len(items) != len(set(items)) or any(not 0 <= row[1] <= 1 for row in popular)
            or (product_ids is not None and not set(items) <= product_ids)):
        raise RuntimeError("CANDIDATES_INVALID")


def run(config: dict, run_id: str, window_end: datetime, output_root: Path,
        snapshot_dir: Path | None = None, local_only: bool = False) -> dict:
    import pandas as pd
    from .data import SnapshotError, extract_snapshot
    from .training import train_and_evaluate

    config = validate_config(config)
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9-]{0,62}", run_id):
        raise ValueError("run_id không hợp lệ")
    if window_end.tzinfo is None:
        raise ValueError("window_end phải có múi giờ")
    window_end = window_end.astimezone(timezone.utc)
    config["window_end"] = window_end.isoformat()
    directory = output_root / run_id
    directory.mkdir(parents=True, exist_ok=False)
    step = "prepare"
    try:
        write_json(directory / "run-config.json", config)
        write_json(directory / "status.json", {"status": "running", "step": step})
        LOG.info("run=%s step=%s", run_id, step)
        snapshot = directory / "snapshot"
        signature = snapshot_signature(config, window_end)
        if snapshot_dir is not None:
            reuse_snapshot(snapshot_dir, snapshot, signature)
        else:
            extract_snapshot(config, window_end, snapshot)
            seal_snapshot(snapshot, signature)
        step = "train-evaluate"
        write_json(directory / "status.json", {"status": "running", "step": step})
        LOG.info("run=%s step=%s", run_id, step)
        catalog = pd.read_parquet(snapshot / "catalog.parquet")
        interactions = pd.read_parquet(snapshot / "interactions.parquet")
        # run_id chỉ ghi vào file ứng viên; không đưa vào config vì validate_config từ chối khóa lạ.
        result = train_and_evaluate(catalog, interactions, {**config, "run_id": run_id}, directory / "training")
        if result.get("artifact"):
            step = "validate-artifact"
            LOG.info("run=%s step=%s", run_id, step)
            validate_artifact(directory / "training" / result["artifact"])
        if result.get("serving"):
            step = "validate-candidates"
            LOG.info("run=%s step=%s", run_id, step)
            validate_artifact(directory / "training" / result["serving"]["model"])
            validate_candidates(directory / "training" / result["serving"]["candidates"],
                                set(catalog.product_id.astype(str)))
        packages = {}
        for name in ("numpy", "pandas", "pyarrow", "scipy", "scikit-learn", "implicit", "lightfm", "psycopg", "boto3"):
            try:
                packages[name] = importlib.metadata.version(name)
            except importlib.metadata.PackageNotFoundError:
                pass
        files = [{"path": p.relative_to(directory).as_posix(), "size": p.stat().st_size, "sha256": checksum(p)}
                 for p in sorted(directory.rglob("*")) if p.is_file() and p.name not in {"status.json", "manifest.json"}]
        manifest = {"schema_version": 1, "run_id": run_id, "status": "complete", "window_end": window_end.isoformat(),
                    "quality": result["quality"], "result": result, "packages": packages, "files": files}
        step = "publish"
        if not local_only:
            LOG.info("run=%s step=%s", run_id, step)
            publish(directory, manifest, config["output_uri"], config["source"]["region"],
                    publish_latest=config["serving"]["publish_latest"])
        write_json(directory / "manifest.json", manifest)
        write_json(directory / "status.json", {"status": "complete", "published": not local_only})
        LOG.info("run=%s status=complete quality=%s", run_id, result["quality"])
        return manifest
    except Exception as error:
        # Không đưa thông báo driver/SQL hoặc traceback có secret vào log cloud.
        code = str(error) if isinstance(error, SnapshotError) else type(error).__name__
        write_json(directory / "status.json", {"status": "failed", "step": step, "error_type": type(error).__name__, "error_code": code})
        LOG.error("run=%s step=%s status=failed error_code=%s", run_id, step, code)
        raise


def main() -> int:
    parser = argparse.ArgumentParser(description="Pipeline RDS → train/test → S3")
    parser.add_argument("--config", required=True, type=Path)
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--window-end", required=True)
    parser.add_argument("--output-root", type=Path, default=Path("/opt/ml/processing/output"))
    parser.add_argument("--snapshot-dir", type=Path)
    parser.add_argument("--local-only", action="store_true")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    try:
        run(load_config(args.config), args.run_id, parse_window_end(args.window_end), args.output_root,
            args.snapshot_dir, args.local_only)
        return 0
    except Exception as error:
        LOG.error("Pipeline thất bại (%s); kiểm tra status.json và cấu hình nguồn", type(error).__name__)
        return 1


if __name__ == "__main__":
    sys.exit(main())
