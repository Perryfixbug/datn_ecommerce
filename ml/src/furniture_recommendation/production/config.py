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


# Pipeline chỉ train một model: weighted_hybrid = alpha·LightFM-WARP + (1 − alpha)·Popularity,
# tham số mặc định theo notebook refactored-6 (MODEL_PARAMS["lightfm_warp"] và ALPHA_WEIGHTS).
MODEL_NAME = "weighted_hybrid"
HYBRID_BASE = "lightfm_warp"
HISTORY_BUCKETS = ("Very Low", "Low", "Medium", "High")
BASE_PARAM_DEFAULTS = {"epochs": 40, "learning_rate": 0.01, "max_sampled": 20, "no_components": 64}
ALPHA_DEFAULTS = {"High": 0.7, "Medium": 0.4, "Low": 0.1}
MODEL_DEFAULT = {"name": MODEL_NAME, "params": {
    "base": HYBRID_BASE, "base_params": dict(BASE_PARAM_DEFAULTS),
    "alpha_weights": dict(ALPHA_DEFAULTS), "unknown_alpha": 0.0,
}}

DEFAULTS = {
    "seed": 42,
    # Chỉ còn mode fixed: tham số cố định như notebook, không có vòng validation/search.
    "mode": "fixed",
    "window": {"days": 180, "max_rows": 5_000_000},
    "source": {
        "purchase_statuses": ["DaGiao", "DaNhan"],
        "cohort": "native",
        "batch_size": 50_000,
        "statement_timeout_ms": 120_000,
    },
    # Cutoff toàn cục gần phân vị train_ratio của first event mỗi cặp user–product.
    "split": {"train_ratio": 0.8},
    # Gán nhãn review: gộp review lặp bằng exponential decay, baseline người dùng có shrinkage.
    "labels": {"half_life_days": 180, "shrinkage_lambda": 4},
    "model": MODEL_DEFAULT,
    "evaluation": {
        "top_k": 10,
        "min_user_history": 3,
        "min_item_users": 5,
        "max_users": None,
        "min_candidate_coverage": 0.0,
        "min_ndcg": 0.0,
    },
    "resources": {"max_users": 1_000_000, "max_items": 200_000, "max_nnz": 5_000_000},
    # Bước batch sau khi model đạt ngưỡng: danh sách ứng viên kèm điểm 0–1 cho API.
    "serving": {"candidates_per_user": 50, "candidates_per_product": 50, "candidates_popular": 100,
                "publish_latest": True},
}
TRAINING_KEYS = ("seed", "mode", "window", "split", "labels", "model", "evaluation", "resources", "serving")


def _require(condition: bool, field: str) -> None:
    if not condition:
        raise ValueError(f"Cấu hình không hợp lệ: {field}")


def _integer(value, field: str, minimum: int = 1) -> None:
    _require(type(value) is int and value >= minimum, field)


def _ratio(value, field: str, *, positive: bool = False) -> None:
    _require(type(value) in (int, float) and math.isfinite(value)
             and (0 < value < 1 if positive else 0 <= value <= 1), field)


def _number(value, field: str, *, minimum: float = 0.0, strict: bool = False) -> None:
    _require(type(value) in (int, float) and math.isfinite(value)
             and (value > minimum if strict else value >= minimum), field)


def validate_model_spec(value, field: str = "model") -> dict:
    """Kiểm tra và trả bản chuẩn hóa của {name, params}; chỉ chấp nhận weighted_hybrid nền lightfm_warp.

    Thiếu base_params/alpha_weights/unknown_alpha thì dùng mặc định notebook; khóa lạ bị từ chối.
    """
    _require(type(value) is dict and set(value) <= {"name", "params"} and "name" in value, field)
    _require(value["name"] == MODEL_NAME, field + ".name")
    params = value.get("params", {})
    _require(type(params) is dict and set(params) <= {"base", "base_params", "alpha_weights", "unknown_alpha"},
             field + ".params")
    _require(params.get("base", HYBRID_BASE) == HYBRID_BASE, field + ".params.base")
    base_params = params.get("base_params", {})
    _require(type(base_params) is dict and set(base_params) <= set(BASE_PARAM_DEFAULTS),
             field + ".params.base_params")
    base_params = {**BASE_PARAM_DEFAULTS, **base_params}
    for key in ("epochs", "max_sampled", "no_components"):
        _integer(base_params[key], field + ".params.base_params." + key)
    _number(base_params["learning_rate"], field + ".params.base_params.learning_rate", strict=True)
    weights = params.get("alpha_weights", ALPHA_DEFAULTS)
    _require(type(weights) is dict and set(weights) <= set(HISTORY_BUCKETS), field + ".params.alpha_weights")
    unknown = params.get("unknown_alpha", 0.0)
    for key, alpha in [*weights.items(), ("unknown_alpha", unknown)]:
        _require(type(alpha) in (int, float) and math.isfinite(alpha) and 0 <= alpha <= 1,
                 field + ".params." + key)
    return {"name": MODEL_NAME, "params": {
        "base": HYBRID_BASE, "base_params": base_params,
        "alpha_weights": dict(weights), "unknown_alpha": unknown,
    }}


def _merge(config: dict, keys) -> dict:
    """Điền mặc định cho các mục trong keys; mục dạng dict chỉ nhận khóa đã biết."""
    result = copy.deepcopy(config)
    for key in keys:
        default = copy.deepcopy(DEFAULTS[key])
        if key not in config:
            result[key] = default
        elif type(default) is dict:
            _require(type(config[key]) is dict, key)
            allowed = set(default)
            if key == "source":
                allowed |= {"secret_arn", "region", "timezone", "sslrootcert"}
            if key == "model":
                result[key] = copy.deepcopy(config[key])
                continue
            _require(set(config[key]) <= allowed, key + ".keys")
            default.update(copy.deepcopy(config[key]))
            result[key] = default
    return result


def _validate_training(result: dict) -> None:
    """Kiểm tra các mục ảnh hưởng tới train/đánh giá/batch; sửa result tại chỗ (model chuẩn hóa)."""
    _integer(result["seed"], "seed", 0)
    _require(result["seed"] < 2**32, "seed")
    _require(result["mode"] == "fixed", "mode")
    for key in ("days", "max_rows"):
        _integer(result["window"][key], "window." + key)
    _ratio(result["split"]["train_ratio"], "split.train_ratio", positive=True)
    labels = result["labels"]
    _number(labels["half_life_days"], "labels.half_life_days", strict=True)
    _number(labels["shrinkage_lambda"], "labels.shrinkage_lambda", strict=True)
    result["model"] = validate_model_spec(result["model"], "model")
    evaluation = result["evaluation"]
    for key in ("top_k", "min_user_history", "min_item_users"):
        _integer(evaluation[key], "evaluation." + key)
    if evaluation["max_users"] is not None:
        _integer(evaluation["max_users"], "evaluation.max_users")
    _ratio(evaluation["min_candidate_coverage"], "evaluation.min_candidate_coverage")
    _ratio(evaluation["min_ndcg"], "evaluation.min_ndcg")
    for key, value in result["resources"].items():
        _integer(value, "resources." + key)
    serving = result["serving"]
    for key in ("candidates_per_user", "candidates_per_product", "candidates_popular"):
        _integer(serving[key], "serving." + key)
        _require(serving[key] <= 500, "serving." + key)
    _require(type(serving["publish_latest"]) is bool, "serving.publish_latest")


def training_config(config: dict) -> dict:
    """Điền mặc định và kiểm tra riêng phần train; dùng khi gọi train_and_evaluate trực tiếp.

    Không đòi source/output_uri; các khóa khác (window_end, run_id, source...) được giữ nguyên.
    """
    _require(type(config) is dict, "root")
    result = _merge(config, TRAINING_KEYS)
    _validate_training(result)
    return result


def validate_config(config: dict) -> dict:
    """Trả bản sao đã điền mặc định; timezone/secret/CA/output bắt buộc khai báo."""
    _require(type(config) is dict, "root")
    _require(set(config) <= set(DEFAULTS) | {"output_uri", "window_end"}, "root.keys")
    result = _merge(config, DEFAULTS)
    _validate_training(result)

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
