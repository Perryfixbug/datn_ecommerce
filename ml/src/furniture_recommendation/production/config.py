"""Cấu hình production dạng dict; không ép kiểu hoặc chấp nhận khóa lạ."""

from __future__ import annotations

import copy
import math
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import yaml


DEFAULTS = {
    "seed": 42,
    "mode": "fixed",
    "window": {"days": 180, "max_rows": 5_000_000},
    "source": {
        "purchase_statuses": ["DaGiao", "DaNhan"],
        "cohort": "native",
        "batch_size": 50_000,
        "statement_timeout_ms": 120_000,
    },
    "split": {"validation_ratio": 0.15, "test_ratio": 0.15},
    "model": {"name": "als", "params": {}},
    "search": [],
    "evaluation": {
        "ks": [10],
        "min_user_history": 5,
        "min_item_users": 5,
        "max_users": None,
        "min_candidate_coverage": 0.0,
        "positive_rating_min": 4,
        "min_ndcg": 0.0,
    },
    "resources": {"max_users": 1_000_000, "max_items": 200_000, "max_nnz": 5_000_000},
    # Bước batch sau khi model đạt ngưỡng: danh sách ứng viên kèm điểm 0–1 cho API.
    "serving": {"candidates_per_user": 50, "candidates_per_product": 50, "publish_latest": True},
}
MODEL_PARAMS = {
    "popularity": set(), "item_cf": set(),
    "als": {"factors", "regularization", "iterations", "alpha"},
    "bpr": {"factors", "regularization", "learning_rate", "iterations"},
    "lightfm_warp": {"no_components", "learning_rate", "epochs", "max_sampled", "item_alpha", "user_alpha"},
    "lightfm_bpr": {"no_components", "learning_rate", "epochs", "item_alpha", "user_alpha"},
    # Hybrid theo notebook: alpha·điểm model nền + (1 − alpha)·điểm phổ biến, alpha theo bucket lịch sử.
    "weighted_hybrid": {"base", "base_params", "alpha_weights", "unknown_alpha"},
}
HYBRID_BASES = {"item_cf", "als", "bpr", "lightfm_warp", "lightfm_bpr"}
HISTORY_BUCKETS = ("Very Low", "Low", "Medium", "High")


def _require(condition: bool, field: str) -> None:
    if not condition:
        raise ValueError(f"Cấu hình không hợp lệ: {field}")


def _integer(value, field: str, minimum: int = 1) -> None:
    _require(type(value) is int and value >= minimum, field)


def _ratio(value, field: str, *, positive: bool = False) -> None:
    _require(type(value) in (int, float) and math.isfinite(value)
             and (0 < value < 1 if positive else 0 <= value <= 1), field)


def _params(name: str, params, field: str) -> None:
    _require(type(params) is dict and all(type(key) is str for key in params), field)
    _require(set(params) <= MODEL_PARAMS[name], field)
    for key, param in params.items():
        _require(type(param) in (int, float) and math.isfinite(param) and param >= 0,
                 field + "." + key)
        if key in {"factors", "iterations", "no_components", "epochs", "max_sampled"}:
            _integer(param, field + "." + key)
        elif key in {"learning_rate", "alpha"}:
            _require(param > 0, field + "." + key)


def _hybrid(params, field: str) -> None:
    _require(type(params) is dict and set(params) <= MODEL_PARAMS["weighted_hybrid"]
             and {"base", "alpha_weights"} <= set(params), field)
    _require(params["base"] in HYBRID_BASES, field + ".base")
    _params(params["base"], params.get("base_params", {}), field + ".base_params")
    weights = params["alpha_weights"]
    _require(type(weights) is dict and bool(weights) and set(weights) <= set(HISTORY_BUCKETS),
             field + ".alpha_weights")
    for key, value in [*weights.items(), ("unknown_alpha", params.get("unknown_alpha", 0.0))]:
        _require(type(value) in (int, float) and math.isfinite(value) and 0 <= value <= 1,
                 field + "." + key)


def validate_model_spec(value, field: str = "model") -> None:
    """Kiểm tra {name, params}; dùng chung cho config YAML và lời gọi train trực tiếp."""
    _require(type(value) is dict and set(value) == {"name", "params"}, field)
    _require(type(value["name"]) is str and value["name"] in MODEL_PARAMS, field + ".name")
    if value["name"] == "weighted_hybrid":
        _hybrid(value["params"], field + ".params")
    else:
        _params(value["name"], value["params"], field + ".params")


_model = validate_model_spec


def validate_config(config: dict) -> dict:
    """Trả bản sao đã điền mặc định; timezone/secret/CA/output bắt buộc khai báo."""
    _require(type(config) is dict, "root")
    _require(set(config) <= set(DEFAULTS) | {"output_uri", "window_end"}, "root.keys")
    result = copy.deepcopy(DEFAULTS)
    for key, value in config.items():
        if key in DEFAULTS and type(DEFAULTS[key]) is dict:
            _require(type(value) is dict, key)
            allowed = set(DEFAULTS[key])
            if key == "source":
                allowed |= {"secret_arn", "region", "timezone", "sslrootcert"}
            _require(set(value) <= allowed, key + ".keys")
            result[key].update(copy.deepcopy(value))
        else:
            result[key] = copy.deepcopy(value)

    _integer(result["seed"], "seed", 0)
    _require(result["seed"] < 2**32, "seed")
    _require(result["mode"] in ("fixed", "search"), "mode")
    for key in ("days", "max_rows"):
        _integer(result["window"][key], "window." + key)

    source = result["source"]
    for key in ("secret_arn", "region", "timezone", "sslrootcert"):
        value = source.get(key)
        _require(type(value) is str and bool(value.strip()) and value == value.strip()
                 and not any(ord(char) < 32 for char in value), "source." + key)
    arn = re.fullmatch(
        r"arn:(aws|aws-cn|aws-us-gov):secretsmanager:([a-z0-9-]+):[0-9]{12}:secret:[A-Za-z0-9/_+=.@-]+",
        source["secret_arn"],
    )
    _require(arn is not None and arn.group(2) == source["region"], "source.secret_arn")
    try:
        ZoneInfo(source["timezone"])
    except (ZoneInfoNotFoundError, ValueError):
        raise ValueError("Cấu hình không hợp lệ: source.timezone") from None
    _require(source["cohort"] in ("native", "amazon", "all"), "source.cohort")
    statuses = source["purchase_statuses"]
    _require(type(statuses) is list and bool(statuses)
             and all(type(status) is str and status in ("DaGiao", "DaNhan") for status in statuses),
             "source.purchase_statuses")
    _require(len(statuses) == len(set(statuses)), "source.purchase_statuses")
    for key in ("batch_size", "statement_timeout_ms"):
        _integer(source[key], "source." + key)
    _require(source["statement_timeout_ms"] <= 2**31 - 1, "source.statement_timeout_ms")

    split = result["split"]
    for key in split:
        _ratio(split[key], "split." + key, positive=True)
    _require(sum(split.values()) < 1, "split")
    _model(result["model"], "model")
    _require(type(result["search"]) is list, "search")
    for candidate in result["search"]:
        _model(candidate, "search.model")
    _require(result["mode"] != "search" or bool(result["search"]), "search")

    evaluation = result["evaluation"]
    ks = evaluation["ks"]
    _require(type(ks) is list and bool(ks), "evaluation.ks")
    for k in ks:
        _integer(k, "evaluation.ks")
    _require(len(ks) == len(set(ks)), "evaluation.ks")
    for key in ("min_user_history", "min_item_users"):
        _integer(evaluation[key], "evaluation." + key)
    if evaluation["max_users"] is not None:
        _integer(evaluation["max_users"], "evaluation.max_users")
    _ratio(evaluation["min_candidate_coverage"], "evaluation.min_candidate_coverage")
    _ratio(evaluation["min_ndcg"], "evaluation.min_ndcg")
    rating = evaluation["positive_rating_min"]
    _require(type(rating) in (int, float) and math.isfinite(rating) and 1 <= rating <= 5,
             "evaluation.positive_rating_min")
    for key, value in result["resources"].items():
        _integer(value, "resources." + key)
    serving = result["serving"]
    for key in ("candidates_per_user", "candidates_per_product"):
        _integer(serving[key], "serving." + key)
        _require(serving[key] <= 500, "serving." + key)
    _require(type(serving["publish_latest"]) is bool, "serving.publish_latest")

    output = result.get("output_uri")
    _require(type(output) is str and not any(char.isspace() for char in output), "output_uri")
    try:
        uri = urlsplit(output)
        valid = (uri.scheme == "s3" and bool(re.fullmatch(r"[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]", uri.netloc))
                 and bool(uri.path.strip("/")) and not uri.query and not uri.fragment)
    except ValueError:
        valid = False
    _require(valid, "output_uri")
    if "window_end" in result:
        _require(type(result["window_end"]) is str, "window_end")
        try:
            end = datetime.fromisoformat(result["window_end"])
            _require(end.utcoffset() is not None, "window_end")
            result["window_end"] = end.astimezone(timezone.utc).isoformat()
        except ValueError:
            raise ValueError("Cấu hình không hợp lệ: window_end") from None
    return result


def load_config(path: str | Path) -> dict:
    """Đọc YAML an toàn; lỗi không chứa nội dung cấu hình hoặc đường dẫn secret."""
    try:
        with Path(path).open(encoding="utf-8") as handle:
            config = yaml.safe_load(handle)
    except (OSError, UnicodeError, yaml.YAMLError):
        raise ValueError("Không đọc được cấu hình production") from None
    return validate_config(config)
