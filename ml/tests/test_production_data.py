"""Kiểm tra hợp đồng snapshot, giới hạn stream và cấu hình bằng dữ liệu giả."""

import copy
import json
import sys
import traceback
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

import pyarrow.parquet as pq
import pytest

from furniture_recommendation.production.config import load_config, validate_config
from furniture_recommendation.production import data
from furniture_recommendation.production.data import INTERACTIONS_SQL, extract_snapshot


@pytest.fixture
def config():
    return validate_config({
        "source": {
            "secret_arn": "arn:aws:secretsmanager:ap-southeast-1:123456789012:secret:test-db",
            "region": "ap-southeast-1",
            "timezone": "Asia/Ho_Chi_Minh",
            "sslrootcert": "/opt/ml/rds-ca.pem",
            "batch_size": 2,
        },
        "output_uri": "s3://example-bucket/recommendation/runs/",
    })


def test_config_defaults_copy_and_example(config):
    original = copy.deepcopy(config)
    result = validate_config(config)
    result["model"]["params"]["factors"] = 16
    assert config == original
    assert config["mode"] == "fixed"
    assert config["window"] == {"days": 180, "max_rows": 5_000_000}
    assert config["evaluation"]["min_ndcg"] == 0.0
    assert config["evaluation"]["positive_rating_min"] == 4
    example = Path(__file__).parents[1] / "configs/production.example.yaml"
    assert load_config(example)["source"]["cohort"] == "native"


@pytest.mark.parametrize("section,key,value", [
    (None, "seed", True),
    (None, "seed", -1),
    (None, "mode", "unknown"),
    (None, "output_uri", "https://example.com/output"),
    (None, "password", "must-not-echo"),
    ("window", "days", 0),
    ("window", "max_rows", None),
    ("window", "warmup_days", 1),
    ("source", "timezone", "Unknown/Timezone"),
    ("source", "sslrootcert", ""),
    ("source", "secret_arn", "must-not-echo"),
    ("source", "purchase_statuses", ["DaHuy"]),
    ("source", "batch_size", 2.5),
    ("source", "cohort", "mixed"),
    ("split", "validation_ratio", float("nan")),
    ("split", "test_ratio", 0.9),
    ("evaluation", "ks", [True]),
    ("evaluation", "ks", [10, 10]),
    ("evaluation", "max_users", 0),
    ("evaluation", "min_candidate_coverage", 1.1),
    ("resources", "max_nnz", 0),
    ("model", "name", "unknown"),
    ("model", "params", []),
    ("model", "params", {"alpha": float("inf")}),
    ("evaluation", "min_ndcg", -0.1),
    ("evaluation", "positive_rating_min", True),
    ("evaluation", "positive_rating_min", 0),
    ("evaluation", "positive_rating_min", 6),
    (None, "window_end", "2026-12-06T00:00:00"),
    (None, "quality", {"min_ndcg": 0.0}),
])
def test_config_rejects_invalid_values(config, section, key, value):
    (config if section is None else config[section])[key] = value
    with pytest.raises(ValueError) as error:
        validate_config(config)
    assert "must-not-echo" not in str(error.value)


def test_config_requires_source_timezone_and_search_candidates(config, tmp_path):
    del config["source"]["timezone"]
    with pytest.raises(ValueError):
        validate_config(config)
    config["source"]["timezone"] = "UTC"
    config["mode"] = "search"
    with pytest.raises(ValueError):
        validate_config(config)
    config["search"] = [{"name": "als", "params": {"factors": 16}}]
    assert validate_config(config)["mode"] == "search"
    bad = tmp_path / "bad.yaml"
    bad.write_text("source: [password: secret\n", encoding="utf-8")
    with pytest.raises(ValueError) as error:
        load_config(bad)
    assert "secret" not in "".join(traceback.format_exception(error.value))


@pytest.mark.parametrize("name,params", [
    ("popularity", {"factors": 16}),
    ("item_cf", {"unknown": 1}),
    ("als", {"factors": "16"}),
    ("als", {"factors": 16.5}),
    ("als", {"iterations": 0}),
    ("als", {"alpha": 0}),
    ("bpr", {"learning_rate": True}),
    ("bpr", {"regularization": -0.1}),
    ("lightfm_bpr", {"max_sampled": 10}),
    ("lightfm_warp", {"epochs": []}),
    ("lightfm_warp", {"item_alpha": float("nan")}),
])
def test_model_params_fail_before_external_access(config, monkeypatch, tmp_path, name, params):
    config["model"] = {"name": name, "params": params}

    def forbidden(*args):
        pytest.fail("Không được kết nối trước khi validate")

    monkeypatch.setattr(data, "_connect", forbidden)
    with pytest.raises(ValueError):
        extract_snapshot(config, END, tmp_path)
    config["model"] = {"name": "als", "params": {}}
    config["search"] = [{"name": name, "params": params}]
    with pytest.raises(ValueError):
        validate_config(config)


@pytest.mark.parametrize("name,params", [
    ("popularity", {}), ("item_cf", {}),
    ("als", {"factors": 16, "regularization": 0, "iterations": 20, "alpha": 10}),
    ("bpr", {"factors": 16, "regularization": 0.01, "iterations": 20, "learning_rate": 0.1}),
    ("lightfm_warp", {"no_components": 16, "learning_rate": 0.1, "epochs": 20,
                      "max_sampled": 10, "item_alpha": 0, "user_alpha": 0}),
    ("lightfm_bpr", {"no_components": 16, "learning_rate": 0.1, "epochs": 20}),
])
def test_supported_model_params_and_replay(config, name, params):
    config["model"] = {"name": name, "params": params}
    config["window_end"] = "2026-12-06T07:00:00+07:00"
    config["evaluation"]["max_users"] = None
    config["evaluation"]["positive_rating_min"] = 3.5
    result = validate_config(config)
    assert result["model"]["params"] == params
    assert result["window_end"] == "2026-12-06T00:00:00+00:00"
    assert result["evaluation"]["max_users"] is None


END = datetime(2026, 12, 6, tzinfo=timezone.utc)


def event(index, product="10", when=None):
    return (f"purchase:1:2:{index}", "7", product, "purchase", 1.0,
            when or END - timedelta(days=1))


class Cursor:
    def __init__(self, connection, name):
        self.connection = connection
        self.name = name
        self.closed = False
        self.position = 0

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.closed = True

    def execute(self, query, params):
        self.connection.queries.append((query, params))
        if self.name == "snapshot_interactions":
            self.rows = self.connection.rows
        else:
            self.rows = [(str(item), f"Sản phẩm {item}", "Nội thất")
                         for item in sorted(params["ids"])]

    def fetchmany(self, size):
        assert size <= self.connection.batch_size
        self.connection.fetch_sizes.append(size)
        if self.connection.fail and self.position:
            raise RuntimeError("password=must-not-echo")
        rows = self.rows[self.position:self.position + size]
        self.position += len(rows)
        return rows


class Connection:
    def __init__(self, rows, batch_size=2, fail=False):
        self.rows = rows
        self.batch_size = batch_size
        self.fail = fail
        self.queries = []
        self.cursors = []
        self.fetch_sizes = []
        self.closed = False

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.closed = True

    def execute(self, query, params=None):
        self.queries.append((query, params))

    def cursor(self, name):
        assert name
        cursor = Cursor(self, name)
        self.cursors.append(cursor)
        return cursor


def install_services(monkeypatch, rows, fail=False, database_key="dbname"):
    connection = Connection(rows, fail=fail)
    credentials = {"host": "db.example.invalid", "port": 5432, database_key: "shop",
                   "username": "readonly", "password": "must-not-echo"}
    calls = {}

    def client(service, region_name):
        assert service == "secretsmanager"
        calls["region"] = region_name

        def get_secret_value(**kwargs):
            calls["secret"] = kwargs
            return {"SecretString": json.dumps(credentials)}
        return SimpleNamespace(get_secret_value=get_secret_value)

    def connect(**kwargs):
        calls["connection"] = kwargs
        return connection

    monkeypatch.setitem(sys.modules, "boto3", SimpleNamespace(client=client))
    monkeypatch.setitem(sys.modules, "psycopg", SimpleNamespace(connect=connect))
    monkeypatch.setattr(data.shutil, "disk_usage", lambda path: SimpleNamespace(free=10**12))
    return connection, calls


def test_snapshot_stream_contract_tls_and_manifest(config, tmp_path, monkeypatch):
    rows = [event(1), event(2, "11"), event(3, "12")]
    connection, calls = install_services(monkeypatch, rows)
    counts = extract_snapshot(config, END, tmp_path)
    assert counts == {"interactions": 3, "catalog": 3, "users": 1, "items": 3}
    table = pq.read_table(tmp_path / "interactions.parquet")
    assert table.column_names == ["event_id", "user_id", "product_id", "event_type", "value", "occurred_at"]
    assert table.schema.field("occurred_at").type.tz == "UTC"
    assert table["event_id"].to_pylist() == [row[0] for row in rows]
    assert pq.read_table(tmp_path / "catalog.parquet").column_names == ["product_id", "title", "category"]
    assert "REPEATABLE READ READ ONLY" in connection.queries[0][0]
    assert calls["connection"]["sslmode"] == "verify-full"
    assert calls["connection"]["sslrootcert"] == config["source"]["sslrootcert"]
    query, params = next(item for item in connection.queries if item[0] == INTERACTIONS_SQL)
    assert params["window_end"] == END
    assert params["window_start"] == END - timedelta(days=180)
    assert params["limit"] == config["window"]["max_rows"] + 1
    assert params["timezone"] == "Asia/Ho_Chi_Minh"
    assert params["source_start"] == (END - timedelta(days=181) + timedelta(hours=7)).replace(tzinfo=None)
    assert params["source_end"] == (END + timedelta(days=1, hours=7)).replace(tzinfo=None)
    catalog_queries = [(sql, values) for sql, values in connection.queries if values and "ids" in values]
    assert len(catalog_queries) == 2
    assert all("unnest" in sql and len(values["ids"]) <= 2 for sql, values in catalog_queries)
    assert connection.closed and all(cursor.closed for cursor in connection.cursors)
    manifest_text = (tmp_path / "source-manifest.json").read_text(encoding="utf-8")
    manifest = json.loads(manifest_text)
    assert manifest["counts"] == counts
    assert manifest["window_end"] == END.isoformat()
    assert manifest["source_timezone"] == "Asia/Ho_Chi_Minh"
    assert len(manifest["sha256"]["catalog.parquet"]) == 64
    assert "must-not-echo" not in manifest_text and "db.example.invalid" not in manifest_text


def test_sql_contract_has_composite_keys_halfopen_window_and_import_filters():
    assert 'd."idCuaHang" = c."idCuaHang"' in INTERACTIONS_SQL
    assert 'r."idBienThe"' in INTERACTIONS_SQL
    assert 'd."thoiGianGiao"' in INTERACTIONS_SQL
    assert 'd."thoiGianNhan"' in INTERACTIONS_SQL
    assert 'r."thoiGianDanhGia"' in INTERACTIONS_SQL
    assert 'u."amazonReviewerId" IS NULL' in INTERACTIONS_SQL
    assert 'r."amazonReviewKey" IS NULL' in INTERACTIONS_SQL
    assert 'r."amazonReviewKey" IS NOT NULL' in INTERACTIONS_SQL
    assert 'AT TIME ZONE %(timezone)s' in INTERACTIONS_SQL
    assert '>= %(window_start)s' in INTERACTIONS_SQL
    assert '< %(window_end)s' in INTERACTIONS_SQL
    assert 'ORDER BY occurred_at, event_id' in INTERACTIONS_SQL
    assert 'LIMIT %(limit)s' in INTERACTIONS_SQL
    assert 'thoiGianDat' not in INTERACTIONS_SQL
    assert '''d."trangThaiDon" = 'DaNhan' AND d."thoiGianNhan" >= %(source_start)s AND d."thoiGianNhan" < %(source_end)s''' in INTERACTIONS_SQL
    assert '''d."trangThaiDon" = 'DaGiao' AND d."thoiGianGiao" >= %(source_start)s AND d."thoiGianGiao" < %(source_end)s''' in INTERACTIONS_SQL
    assert 'r."thoiGianDanhGia" >= %(source_start)s AND r."thoiGianDanhGia" < %(source_end)s' in INTERACTIONS_SQL


@pytest.mark.parametrize("count,success", [(2, True), (3, False)])
def test_row_cap_fails_at_extra_row_without_truncation(config, tmp_path, monkeypatch, count, success):
    config["window"]["max_rows"] = 2
    connection, _ = install_services(monkeypatch, [event(i) for i in range(count)])
    if success:
        assert extract_snapshot(config, END, tmp_path)["interactions"] == 2
    else:
        with pytest.raises(RuntimeError, match="RESOURCE_LIMIT"):
            extract_snapshot(config, END, tmp_path)
        assert not list(tmp_path.glob("*.parquet"))
        assert not (tmp_path / "source-manifest.json").exists()
    assert 1 in connection.fetch_sizes
    assert connection.closed


def test_error_redaction_cleanup_and_no_partial_snapshot(config, tmp_path, monkeypatch):
    connection, _ = install_services(monkeypatch, [event(i) for i in range(4)], fail=True)
    with pytest.raises(RuntimeError, match="EXTRACTION_FAILED: ") as error:
        extract_snapshot(config, END, tmp_path)
    assert "must-not-echo" not in "".join(traceback.format_exception(error.value))
    assert not list(tmp_path.iterdir())
    assert connection.closed and all(cursor.closed for cursor in connection.cursors)


@pytest.mark.parametrize("when", [END, END - timedelta(days=180, seconds=1)])
def test_rejects_out_of_window_rows(config, tmp_path, monkeypatch, when):
    install_services(monkeypatch, [event(1, when=when)])
    with pytest.raises(RuntimeError, match="INVALID_DATA"):
        extract_snapshot(config, END, tmp_path)


def test_naive_timestamp_and_empty_snapshot_fail(config, tmp_path, monkeypatch):
    install_services(monkeypatch, [])
    with pytest.raises(ValueError):
        extract_snapshot(config, END.replace(tzinfo=None), tmp_path)
    with pytest.raises(RuntimeError, match="INSUFFICIENT_DATA"):
        extract_snapshot(config, END, tmp_path)
    assert not list(tmp_path.iterdir())


def test_window_start_is_inclusive_and_aware_offset_is_normalized(config, tmp_path, monkeypatch):
    install_services(monkeypatch, [event(1, when=END - timedelta(days=180))])
    local_end = END.astimezone(timezone(timedelta(hours=7)))
    assert extract_snapshot(config, local_end, tmp_path)["interactions"] == 1
    manifest = json.loads((tmp_path / "source-manifest.json").read_text(encoding="utf-8"))
    assert manifest["window_end"] == END.isoformat()


def test_resource_limits_and_existing_snapshot_are_not_overwritten(config, tmp_path, monkeypatch):
    install_services(monkeypatch, [event(1), event(2, "11")])
    config["resources"]["max_items"] = 1
    with pytest.raises(RuntimeError, match="RESOURCE_LIMIT"):
        extract_snapshot(config, END, tmp_path)
    existing = tmp_path / "catalog.parquet"
    existing.write_bytes(b"existing")
    with pytest.raises(RuntimeError, match="OUTPUT_EXISTS"):
        extract_snapshot(config, END, tmp_path)
    assert existing.read_bytes() == b"existing"


@pytest.mark.parametrize("database_key", ["dbname", "database"])
def test_secret_database_aliases_and_review_values(config, tmp_path, monkeypatch, database_key):
    rows = [("review:1:2:3", "7", "10", "review", 2.0, END - timedelta(days=1))]
    _, calls = install_services(monkeypatch, rows, database_key=database_key)
    extract_snapshot(config, END, tmp_path)
    assert calls["connection"]["dbname"] == "shop"
    table = pq.read_table(tmp_path / "interactions.parquet")
    assert table["event_type"].to_pylist() == ["review"]
    assert table["value"].to_pylist() == [2.0]


def test_insufficient_disk_fails_before_connect(config, tmp_path, monkeypatch):
    _, calls = install_services(monkeypatch, [event(1)])
    monkeypatch.setattr(data.shutil, "disk_usage", lambda path: SimpleNamespace(free=0))
    with pytest.raises(RuntimeError, match="RESOURCE_LIMIT: disk"):
        extract_snapshot(config, END, tmp_path)
    assert "connection" not in calls


@pytest.mark.parametrize("cohort", ["native", "amazon", "all"])
def test_cohort_is_bound_not_interpolated(config, tmp_path, monkeypatch, cohort):
    config["source"]["cohort"] = cohort
    connection, _ = install_services(monkeypatch, [event(1)])
    extract_snapshot(config, END, tmp_path)
    _, params = next(item for item in connection.queries if item[0] == INTERACTIONS_SQL)
    assert params["cohort"] == cohort


def test_utc_source_bounds_are_exact(config, tmp_path, monkeypatch):
    config["source"]["timezone"] = "UTC"
    connection, _ = install_services(monkeypatch, [event(1)])
    extract_snapshot(config, END, tmp_path)
    _, params = next(item for item in connection.queries if item[0] == INTERACTIONS_SQL)
    assert params["source_start"] == (END - timedelta(days=180)).replace(tzinfo=None)
    assert params["source_end"] == END.replace(tzinfo=None)


def test_error_category_uses_codes_not_messages():
    from furniture_recommendation.production.data import _error_category

    class AwsError(Exception):
        response = {"Error": {"Code": "AccessDeniedException", "Message": "must-not-echo"}}

    class DbError(Exception):
        sqlstate = "28P01"

    assert _error_category(AwsError("must-not-echo")) == "aws:AccessDeniedException"
    assert _error_category(DbError("must-not-echo")) == "db:28P01"
    assert _error_category(FileNotFoundError("must-not-echo")) == "py:FileNotFoundError"
