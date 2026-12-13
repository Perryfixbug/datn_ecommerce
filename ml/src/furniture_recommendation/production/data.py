"""Stream snapshot RDS nhất quán; không xuất credentials hoặc lỗi driver ra ngoài."""

from __future__ import annotations

import hashlib
import json
import math
import re
import shutil
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from zoneinfo import ZoneInfo

from .config import validate_config


# Khóa ghép bảo toàn đơn nhiều shop/variant. Review import không sinh purchase thật.
INTERACTIONS_SQL = '''
WITH events AS (
    SELECT concat('purchase:', c."idDonHang", ':', c."idCuaHang", ':', c."idBienThe") AS event_id,
           o."idNguoiMua"::text AS user_id, p."idSanPham"::text AS product_id,
           'purchase'::text AS event_type, c."soLuong"::double precision AS value,
           (CASE WHEN d."trangThaiDon" = 'DaNhan' THEN d."thoiGianNhan"
                 ELSE d."thoiGianGiao" END) AT TIME ZONE %(timezone)s AS occurred_at
    FROM public."ChiTietDonHang" c
    JOIN public."DonHangRieng" d ON d."idDonHang" = c."idDonHang" AND d."idCuaHang" = c."idCuaHang"
    JOIN public."DonHang" o ON o."idDonHang" = d."idDonHang"
    JOIN public."NguoiMua" b ON b."idNguoiMua" = o."idNguoiMua"
    JOIN public."NguoiDung" u ON u."idNguoiDung" = b."idNguoiMua"
    JOIN public."BienThe" v ON v."idBienThe" = c."idBienThe"
    JOIN public."SanPham" p ON p."idSanPham" = v."idSanPham"
    WHERE d."trangThaiDon" = ANY(%(purchase_statuses)s::text[])
      AND ((d."trangThaiDon" = 'DaNhan' AND d."thoiGianNhan" >= %(source_start)s AND d."thoiGianNhan" < %(source_end)s)
           OR (d."trangThaiDon" = 'DaGiao' AND d."thoiGianGiao" >= %(source_start)s AND d."thoiGianGiao" < %(source_end)s))
      AND u."amazonReviewerId" IS NULL AND %(cohort)s <> 'amazon'
      AND NOT EXISTS (
          SELECT 1 FROM public."DanhGia" imported
          WHERE imported."idDonHang" = c."idDonHang"
            AND imported."idCuaHang" = c."idCuaHang"
            AND imported."idBienThe" = c."idBienThe"
            AND imported."amazonReviewKey" IS NOT NULL
      )
      AND p."trangThai" = 'Hien'
    UNION ALL
    SELECT concat('review:', r."idDonHang", ':', r."idCuaHang", ':', r."idBienThe"),
           o."idNguoiMua"::text, p."idSanPham"::text,
           'review'::text, r."soSao"::double precision,
           r."thoiGianDanhGia" AT TIME ZONE %(timezone)s
    FROM public."DanhGia" r
    JOIN public."ChiTietDonHang" c ON c."idDonHang" = r."idDonHang"
        AND c."idCuaHang" = r."idCuaHang" AND c."idBienThe" = r."idBienThe"
    JOIN public."DonHang" o ON o."idDonHang" = r."idDonHang"
    JOIN public."NguoiMua" b ON b."idNguoiMua" = o."idNguoiMua"
    JOIN public."NguoiDung" u ON u."idNguoiDung" = b."idNguoiMua"
    JOIN public."BienThe" v ON v."idBienThe" = r."idBienThe"
    JOIN public."SanPham" p ON p."idSanPham" = v."idSanPham"
    WHERE p."trangThai" = 'Hien'
      AND r."thoiGianDanhGia" >= %(source_start)s AND r."thoiGianDanhGia" < %(source_end)s
      AND (%(cohort)s = 'all'
           OR (%(cohort)s = 'native' AND u."amazonReviewerId" IS NULL AND r."amazonReviewKey" IS NULL)
           OR (%(cohort)s = 'amazon' AND u."amazonReviewerId" IS NOT NULL AND r."amazonReviewKey" IS NOT NULL))
)
SELECT event_id, user_id, product_id, event_type, value, occurred_at
FROM events
WHERE occurred_at >= %(window_start)s AND occurred_at < %(window_end)s
ORDER BY occurred_at, event_id
LIMIT %(limit)s
'''

CATALOG_SQL = '''
SELECT p."idSanPham"::text AS product_id, p."tenSanPham" AS title, d."tenDanhMuc" AS category
FROM unnest(%(ids)s::bigint[]) AS snapshot(product_id)
JOIN public."SanPham" p ON p."idSanPham" = snapshot.product_id
JOIN public."DanhMuc" d ON d."idDanhMuc" = p."idDanhMuc"
WHERE p."trangThai" = 'Hien'
ORDER BY p."idSanPham"
'''


class SnapshotError(RuntimeError):
    """Lỗi vận hành chỉ chứa mã an toàn, không chứa exception gốc của AWS/DB."""


def _connect(source: dict):
    """Secret JSON có host, port, username, password và dbname (hoặc database)."""
    # Không cần AWS/driver khi chỉ đọc cấu hình hoặc xử lý snapshot có sẵn.
    import boto3
    import psycopg

    response = boto3.client("secretsmanager", region_name=source["region"]).get_secret_value(
        SecretId=source["secret_arn"]
    )
    secret = json.loads(response["SecretString"])
    if not isinstance(secret, dict):
        raise SnapshotError("INVALID_SECRET")
    database = secret.get("dbname", secret.get("database"))
    required = [secret.get(key) for key in ("host", "username", "password")] + [database]
    if any(type(value) is not str or not value or "\x00" in value for value in required):
        raise SnapshotError("INVALID_SECRET")
    # Không nhận conninfo/URI ở dbname hoặc host nhiều máy làm đổi tùy chọn TLS.
    if ("=" in database or "://" in database
            or any(char in secret["host"] for char in "/, \t\r\n")):
        raise SnapshotError("INVALID_SECRET")
    port = secret.get("port", 5432)
    if type(port) is not int or not 1 <= port <= 65535:
        raise SnapshotError("INVALID_SECRET")
    return psycopg.connect(
        host=secret["host"], port=port, dbname=database,
        user=secret["username"], password=secret["password"],
        sslmode="verify-full", sslrootcert=source["sslrootcert"],
        connect_timeout=15, autocommit=False,
    )


def _sha256(path: Path) -> str:
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def extract_snapshot(config: dict, window_end: datetime, output_dir: Path) -> dict:
    """Ghi hai Parquet và manifest; trả counts {interactions, catalog, users, items}.

    Purchase.value là số lượng; review.value là số sao thô; nhãn positive do training.label_pairs gán.
    Timestamp nguồn không có timezone được PostgreSQL diễn giải bằng source.timezone.
    Catalog/status là hiện trạng khi extract, không phải lịch sử tại cutoff.
    """
    config = validate_config(config)
    if not isinstance(window_end, datetime) or window_end.utcoffset() is None:
        raise ValueError("window_end phải có timezone rõ ràng")
    end = window_end.astimezone(timezone.utc)
    try:
        start = end - timedelta(days=config["window"]["days"])
    except OverflowError:
        raise ValueError("Cửa sổ vượt phạm vi datetime") from None
    source = config["source"]
    limit = config["window"]["max_rows"]
    batch_size = source["batch_size"]
    output_dir = Path(output_dir)
    names = ("interactions.parquet", "catalog.parquet", "source-manifest.json")
    published = []

    try:
        import pyarrow as pa
        import pyarrow.parquet as pq

        output_dir.mkdir(parents=True, exist_ok=True)
        if any((output_dir / name).exists() for name in names):
            raise SnapshotError("OUTPUT_EXISTS")
        # Ước lượng bảo thủ; vẫn xử lý lỗi hết đĩa và không công bố snapshot dở.
        if shutil.disk_usage(output_dir).free < max(1024**3, limit * 256):
            raise SnapshotError("RESOURCE_LIMIT: disk")
        interaction_schema = pa.schema([
            ("event_id", pa.string()), ("user_id", pa.string()), ("product_id", pa.string()),
            ("event_type", pa.string()), ("value", pa.float64()),
            ("occurred_at", pa.timestamp("us", tz="UTC")),
        ])
        catalog_schema = pa.schema([
            ("product_id", pa.string()), ("title", pa.string()), ("category", pa.string()),
        ])
        params = {
            "window_start": start, "window_end": end, "limit": limit + 1,
            "timezone": source["timezone"], "cohort": source["cohort"],
            "purchase_statuses": source["purchase_statuses"],
        }
        # Lọc thô trên cột gốc để tận dụng index; lọc UTC ngoài CTE chốt biên chính xác.
        # Nới một ngày ở timezone khác UTC để không bỏ giờ lặp/nhảy khi chuyển DST.
        source_zone = ZoneInfo(source["timezone"])
        padding = timedelta(0) if source["timezone"] in ("UTC", "Etc/UTC") else timedelta(days=1)
        params["source_start"] = start.astimezone(source_zone).replace(tzinfo=None) - padding
        params["source_end"] = end.astimezone(source_zone).replace(tzinfo=None) + padding
        counts = {"interactions": 0, "catalog": 0, "users": 0, "items": 0}
        users, items = set(), set()
        first_time = last_time = None
        deadline = time.monotonic() + 1800

        def check_deadline():
            if time.monotonic() >= deadline:
                raise SnapshotError("EXTRACTION_TIMEOUT")

        with TemporaryDirectory(prefix=".snapshot-", dir=output_dir) as directory:
            staging = Path(directory)
            with _connect(source) as connection:
                connection.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
                connection.execute("SELECT set_config('statement_timeout', %s, true)",
                                   (str(source["statement_timeout_ms"]),))
                connection.execute("SET LOCAL TIME ZONE 'UTC'")
                with pq.ParquetWriter(staging / names[0], interaction_schema) as writer:
                    with connection.cursor(name="snapshot_interactions") as cursor:
                        cursor.execute(INTERACTIONS_SQL, params)
                        while True:
                            check_deadline()
                            rows = cursor.fetchmany(min(batch_size, limit + 1 - counts["interactions"]))
                            if not rows:
                                break
                            if counts["interactions"] + len(rows) > limit:
                                raise SnapshotError("RESOURCE_LIMIT: max_rows")
                            records = []
                            for event_id, user_id, product_id, event_type, value, occurred_at in rows:
                                if (not all(type(key) is str and key for key in (event_id, user_id, product_id))
                                        or event_type not in ("purchase", "review")
                                        or type(value) not in (int, float) or not math.isfinite(value) or value <= 0
                                        or (event_type == "review" and not 1 <= value <= 5)
                                        or not isinstance(occurred_at, datetime) or occurred_at.utcoffset() is None
                                        or not start <= occurred_at < end):
                                    raise SnapshotError("INVALID_DATA")
                                occurred_at = occurred_at.astimezone(timezone.utc)
                                users.add(user_id)
                                items.add(product_id)
                                if (len(users) > config["resources"]["max_users"]
                                        or len(items) > config["resources"]["max_items"]):
                                    raise SnapshotError("RESOURCE_LIMIT: cardinality")
                                first_time = occurred_at if first_time is None else min(first_time, occurred_at)
                                last_time = occurred_at if last_time is None else max(last_time, occurred_at)
                                records.append(dict(zip(interaction_schema.names,
                                                        (event_id, user_id, product_id, event_type, value, occurred_at))))
                            writer.write_table(pa.Table.from_pylist(records, schema=interaction_schema))
                            counts["interactions"] += len(rows)
                if not counts["interactions"]:
                    raise SnapshotError("INSUFFICIENT_DATA")
                product_ids = sorted(int(item) for item in items)
                with pq.ParquetWriter(staging / names[1], catalog_schema) as writer:
                    for offset in range(0, len(product_ids), batch_size):
                        check_deadline()
                        with connection.cursor(name="snapshot_catalog") as cursor:
                            cursor.execute(CATALOG_SQL, {"ids": product_ids[offset:offset + batch_size]})
                            while True:
                                check_deadline()
                                rows = cursor.fetchmany(batch_size)
                                if not rows:
                                    break
                                writer.write_table(pa.Table.from_pylist(
                                    [dict(zip(catalog_schema.names, row)) for row in rows], schema=catalog_schema,
                                ))
                                counts["catalog"] += len(rows)
                if counts["catalog"] != len(items):
                    raise SnapshotError("INVALID_DATA: catalog")
            # Đóng transaction trước checksum và công bố; manifest luôn ghi cuối.
            counts.update(users=len(users), items=len(items))
            manifest = {
                "schema_version": 1, "query_version": "prisma-purchase-review-v1",
                "window_start": start.isoformat(), "window_end": end.isoformat(),
                "source_timezone": source["timezone"], "cohort": source["cohort"],
                "purchase_statuses": source["purchase_statuses"], "max_rows": limit,
                "counts": counts, "min_occurred_at": first_time.isoformat(),
                "max_occurred_at": last_time.isoformat(),
                "sha256": {name: _sha256(staging / name) for name in names[:2]},
                "limitations": [
                    "Catalog/status/review là trạng thái quan sát khi extract, không phải lịch sử tại cutoff.",
                    "Catalog chỉ lọc trangThai=Hien; không khẳng định sản phẩm đã được duyệt để phục vụ online.",
                    "Loại mọi purchase của người dùng import Amazon; review giữ số sao gốc.",
                    "Timestamp nguồn dùng timezone đã khai báo; không đọc warm-up ngoài cửa sổ.",
                ],
            }
            (staging / names[2]).write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
            for name in names:
                (staging / name).replace(output_dir / name)
                published.append(output_dir / name)
        return counts
    except Exception as error:
        for path in published:
            try:
                path.unlink(missing_ok=True)
            except OSError:
                pass
        if isinstance(error, SnapshotError):
            raise
        raise SnapshotError(f"EXTRACTION_FAILED: {_error_category(error)}") from None


def _error_category(error: Exception) -> str:
    """Phân loại lỗi bằng mã cố định (mã AWS, SQLSTATE, tên lớp); không dùng thông điệp gốc."""
    aws_code = getattr(error, "response", {}).get("Error", {}).get("Code")
    if isinstance(aws_code, str) and aws_code.isidentifier():
        return f"aws:{aws_code}"
    sqlstate = getattr(error, "sqlstate", None)
    if isinstance(sqlstate, str) and re.fullmatch(r"[0-9A-Z]{5}", sqlstate):
        return f"db:{sqlstate}"
    module = type(error).__module__.split(".")[0]
    prefix = "db" if module == "psycopg" else "aws" if module in {"botocore", "boto3"} else "py"
    return f"{prefix}:{type(error).__name__}"
