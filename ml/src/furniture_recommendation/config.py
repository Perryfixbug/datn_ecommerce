"""Đọc và chuẩn hóa cấu hình YAML của pipeline."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml


ML_ROOT = Path(__file__).resolve().parents[2]


def load_yaml(path: Path) -> dict[str, Any]:
    """Đọc một file YAML và bảo đảm phần tử gốc là object."""
    with path.open("r", encoding="utf-8") as file:
        value = yaml.safe_load(file) or {}
    if not isinstance(value, dict):
        raise ValueError(f"Cấu hình phải là object YAML: {path}")
    return value


def resolve_path(value: str, root: Path = ML_ROOT) -> Path:
    """Đổi path tương đối trong YAML thành path tuyệt đối dưới ml/."""
    path = Path(value)
    return path if path.is_absolute() else root / path


@dataclass(frozen=True)
class PathsConfig:
    amazon_reviews: Path
    amazon_metadata: Path
    ecommerce_behavior: Path
    amazon_qa: Path
    interim: Path
    processed: Path
    artifacts: Path
    catalog: Path
    interactions: Path
    behavior: Path
    product_mapping: Path


@dataclass(frozen=True)
class ExperimentConfig:
    seed: int
    amazon_category: str
    behavior_category: str
    split: dict[str, Any]
    recommendation: dict[str, Any]
    weights: dict[str, float]


def load_paths(path: Path | None = None) -> PathsConfig:
    config_path = path or ML_ROOT / "configs" / "paths.yaml"
    data = load_yaml(config_path)
    raw = data["raw"]
    domain = data["domain"]
    return PathsConfig(
        amazon_reviews=resolve_path(raw["amazon_reviews"]),
        amazon_metadata=resolve_path(raw["amazon_metadata"]),
        ecommerce_behavior=resolve_path(raw["ecommerce_behavior"]),
        amazon_qa=resolve_path(raw["amazon_qa"]),
        interim=resolve_path(data["interim"]),
        processed=resolve_path(data["processed"]),
        artifacts=resolve_path(data["artifacts"]),
        catalog=resolve_path(domain["catalog"]),
        interactions=resolve_path(domain["interactions"]),
        behavior=resolve_path(domain["behavior"]),
        product_mapping=resolve_path(domain["product_mapping"]),
    )


def load_experiment(path: Path | None = None) -> ExperimentConfig:
    config_path = path or ML_ROOT / "configs" / "experiment.yaml"
    data = load_yaml(config_path)
    categories = data["category_filter"]
    return ExperimentConfig(
        seed=int(data["seed"]),
        amazon_category=str(categories["amazon"]),
        behavior_category=str(categories["behavior"]),
        split=dict(data["split"]),
        recommendation=dict(data["recommendation"]),
        weights={key: float(value) for key, value in data["weights"].items()},
    )
