"""Huấn luyện và đánh giá theo cutoff toàn cục, không dùng target để fit."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix, diags


@dataclass
class ProductionModel:
    """Artifact chứa ánh xạ, history fit và ma trận đủ để nạp lại dự đoán."""

    name: str
    params: dict
    seed: int
    product_ids: list[str]
    user_ids: list[str]
    item_to_col: dict[str, int]
    user_to_row: dict[str, int]
    user_item: csr_matrix
    histories: dict[str, set[str]]
    positive_histories: dict[str, set[str]]
    popularity: np.ndarray
    item_user: csr_matrix | None = None
    estimator: object = None

    def recommend(self, user_id: str, k: int = 10, history_items=None) -> list[str]:
        """Xếp hạng riêng từng user; chỉ loại history đã biết trước cutoff."""
        if k <= 0:
            return []
        user_id = str(user_id)
        seen = self.histories.get(user_id, set()) | set(history_items or ())
        scores = self.popularity.copy()
        row = self.user_to_row.get(user_id)
        if self.name == "item_cf":
            positions = self.user_item[row].indices.tolist() if row is not None else []
            if positions:
                selector = csr_matrix(
                    (np.ones(len(positions)), (np.zeros(len(positions), dtype=int), positions)),
                    shape=(1, len(self.product_ids)),
                )
                # Chỉ tạo vector user/item, không tạo ma trận item × item.
                profile = selector @ self.item_user
                scores = (self.item_user @ profile.T).toarray().ravel()
        elif row is not None and self.name in {"als", "bpr"}:
            scores = self.estimator.user_factors[row] @ self.estimator.item_factors.T
        elif row is not None and self.name.startswith("lightfm_"):
            scores = self.estimator.predict(row, np.arange(len(self.product_ids)), num_threads=1)
        if not np.isfinite(scores).all():
            raise ValueError("Điểm dự đoán không hữu hạn")
        order = np.lexsort((np.arange(len(scores)), -self.popularity, -scores))
        return [self.product_ids[i] for i in order if self.product_ids[i] not in seen][:k]


def _limit(value: int, resources: dict, key: str, default: int) -> None:
    maximum = resources.get(key, default)
    if not isinstance(maximum, int) or isinstance(maximum, bool) or maximum <= 0:
        raise ValueError(f"resources.{key} phải là số nguyên dương")
    if value > maximum:
        raise ValueError(f"RESOURCE_LIMIT: {key}={value} vượt {maximum}")


def _fit(frame: pd.DataFrame, spec: dict, config: dict) -> ProductionModel | None:
    positive = _positives(frame, config["evaluation"])
    support = positive.groupby("product_id").user_id.nunique()
    products = sorted(support[support >= config["evaluation"]["min_item_users"]].index)
    if not products:
        return None
    users = sorted(positive[positive.product_id.isin(products)].user_id.unique())
    item_map = {item: i for i, item in enumerate(products)}
    user_map = {user: i for i, user in enumerate(users)}
    pairs = positive[positive.product_id.isin(products)][["user_id", "product_id"]].drop_duplicates()
    matrix = csr_matrix(
        (np.ones(len(pairs), dtype=np.float32),
         (pairs.user_id.map(user_map), pairs.product_id.map(item_map))),
        shape=(len(users), len(products)),
    )
    model = ProductionModel(
        spec["name"], dict(spec.get("params", {})), config["seed"], products, users,
        item_map, user_map, matrix,
        frame.groupby("user_id").product_id.agg(set).to_dict(),
        positive.groupby("user_id").product_id.agg(set).to_dict(),
        np.asarray(matrix.sum(axis=0)).ravel(),
    )
    params = dict(model.params)
    if model.name == "item_cf":
        item_user = matrix.T.tocsr()
        norms = np.sqrt(np.asarray(item_user.multiply(item_user).sum(axis=1)).ravel())
        model.item_user = (diags(1 / norms) @ item_user).tocsr()
    elif model.name in {"als", "bpr"}:
        if model.name == "als":
            from implicit.als import AlternatingLeastSquares

            constructor = AlternatingLeastSquares
        else:
            from implicit.bpr import BayesianPersonalizedRanking

            constructor = BayesianPersonalizedRanking
        model.estimator = constructor(**params, random_state=model.seed, use_gpu=False, num_threads=1)
        model.estimator.fit(matrix, show_progress=False)
    elif model.name.startswith("lightfm_"):
        from lightfm import LightFM

        epochs = params.pop("epochs", 20)
        model.estimator = LightFM(**params, loss=model.name.removeprefix("lightfm_"), random_state=model.seed)
        model.estimator.fit(matrix, epochs=epochs, num_threads=1, verbose=False)
    return model


def _positives(frame: pd.DataFrame, evaluation: dict) -> pd.DataFrame:
    return frame[frame.event_type.eq("purchase") | frame.value.ge(evaluation["positive_rating_min"])]


def ranking_metrics(recommendations: list[str], targets: set[str], k: int) -> dict:
    """Tính metric nhị phân theo vị trí thật và ID duy nhất; không nén hits."""
    if not targets or k <= 0:
        raise ValueError("Metric cần target và k dương")
    ranked = list(dict.fromkeys(recommendations))[:k]
    positions = [i + 1 for i, item in enumerate(ranked) if item in targets]
    ideal = sum(1 / np.log2(i + 2) for i in range(min(k, len(targets))))
    return {
        "hit_rate": float(bool(positions)),
        "recall": len(positions) / len(targets),
        "precision": len(positions) / k,
        "ndcg": float(sum(1 / np.log2(i + 1) for i in positions) / ideal),
        "mrr": 1 / positions[0] if positions else 0.0,
    }


def _evaluate(model: ProductionModel, targets: pd.DataFrame, evaluation: dict, seed: int) -> dict:
    groups = _positives(targets, evaluation).groupby("user_id").product_id.agg(set).to_dict()
    users = sorted(groups)
    maximum = evaluation.get("max_users")
    if maximum is not None and len(users) > maximum:
        users = sorted(np.random.default_rng(seed).choice(users, maximum, replace=False).tolist())
    candidates = set(model.product_ids)
    records = {"all": [], "warm": []}
    covered = total = 0
    for user in users:
        history = model.histories.get(user, set())
        relevant = groups[user] - history
        if not relevant:
            continue
        warm = (
            len(model.positive_histories.get(user, set())) >= evaluation["min_user_history"]
            and user in model.user_to_row
        )
        ranked = model.recommend(user, max(evaluation["ks"]))
        record = {str(k): ranking_metrics(ranked, relevant, k) for k in evaluation["ks"]}
        record["ranked"] = ranked
        records["all"].append(record)
        if warm:
            records["warm"].append(record)
        covered += len(relevant & candidates)
        total += len(relevant)
    result = {
        "status": "ok" if records["all"] and records["warm"] else "insufficient_data",
        "candidate_coverage": covered / total if total else None,
        "target_count": total,
        "sampled_users": len(users),
        "warm_user_rate": len(records["warm"]) / len(records["all"]) if records["all"] else None,
        "cold_start_rate": 1 - len(records["warm"]) / len(records["all"]) if records["all"] else None,
    }
    for cohort, rows in records.items():
        metrics = {}
        for k in evaluation["ks"]:
            metrics[str(k)] = {
                metric: float(np.mean([row[str(k)][metric] for row in rows])) if rows else None
                for metric in ("hit_rate", "recall", "precision", "ndcg", "mrr")
            }
            metrics[str(k)]["coverage"] = (
                len({item for row in rows for item in row["ranked"][:k]}) / len(candidates)
                if rows else None
            )
        result[cohort] = {"users": len(rows), "metrics": metrics}
    return result


def train_and_evaluate(
    catalog: pd.DataFrame, interactions: pd.DataFrame, config: dict, output_dir: Path
) -> dict:
    """Fit train, chọn bằng validation, refit rồi đánh giá test đúng một lần.

    Purchase và review đủ điểm được nhị phân hóa theo cặp như notebook AWS.
    Primary metric là all-user NDCG tại 10 nếu có, nếu không dùng K lớn nhất.
    Snapshot/checksum/manifest do runner quản lý; hàm ghi model và report.
    """
    config = json.loads(json.dumps(config, allow_nan=False))
    _limit(len(interactions), {"max_rows": config.get("window", {}).get("max_rows", 5_000_000)}, "max_rows", 5_000_000)
    config.setdefault("seed", 42)
    evaluation = config.setdefault("evaluation", {})
    for key, value in {"ks": [10], "min_user_history": 1, "min_item_users": 1,
                       "min_candidate_coverage": 0.0, "min_ndcg": 0.0,
                       "positive_rating_min": 4}.items():
        evaluation.setdefault(key, value)
    if not evaluation["ks"] or any(type(k) is not int or k <= 0 for k in evaluation["ks"]):
        raise ValueError("evaluation.ks phải chứa số nguyên dương")
    for key in ("min_user_history", "min_item_users"):
        if type(evaluation[key]) is not int or evaluation[key] < 1:
            raise ValueError(f"evaluation.{key} phải là số nguyên dương")
    if evaluation.get("max_users") is not None and (
        type(evaluation["max_users"]) is not int or evaluation["max_users"] < 1
    ):
        raise ValueError("evaluation.max_users phải là số nguyên dương hoặc null")
    for key in ("min_candidate_coverage", "min_ndcg"):
        if not 0 <= evaluation[key] <= 1:
            raise ValueError(f"evaluation.{key} phải thuộc [0, 1]")
    if isinstance(evaluation["positive_rating_min"], bool) or not 1 <= evaluation["positive_rating_min"] <= 5:
        raise ValueError("evaluation.positive_rating_min phải thuộc [1, 5]")
    if type(config["seed"]) is not int or not 0 <= config["seed"] < 2**32:
        raise ValueError("seed phải thuộc [0, 2**32)")
    mode = config.get("mode", "fixed")
    if mode not in {"fixed", "search"}:
        raise ValueError("mode phải là fixed hoặc search")
    specs = [config.get("model", {"name": "popularity", "params": {}})] if mode == "fixed" else config.get("search", [])
    if not specs:
        raise ValueError("search cần ít nhất một cấu hình")
    allowed = {
        "popularity": set(), "item_cf": set(),
        "als": {"factors", "regularization", "iterations", "alpha"},
        "bpr": {"factors", "regularization", "learning_rate", "iterations"},
        "lightfm_warp": {"no_components", "learning_rate", "epochs", "max_sampled", "item_alpha", "user_alpha"},
        "lightfm_bpr": {"no_components", "learning_rate", "epochs", "item_alpha", "user_alpha"},
    }
    for spec in specs:
        name, params = spec.get("name"), spec.setdefault("params", {})
        if name not in allowed or not isinstance(params, dict) or set(params) - allowed[name]:
            raise ValueError("Model hoặc params không được hỗ trợ")
        for key, value in params.items():
            if isinstance(value, bool) or not isinstance(value, (int, float)) or value < 0:
                raise ValueError(f"Model param không hợp lệ: {key}")
            if key in {"factors", "iterations", "no_components", "epochs", "max_sampled"} and (type(value) is not int or value < 1):
                raise ValueError(f"Model param cần số nguyên dương: {key}")
            if key in {"learning_rate", "alpha"} and value <= 0:
                raise ValueError(f"{key} phải dương")
    end = pd.Timestamp(config["window_end"])
    if pd.isna(end) or end.tzinfo is None:
        raise ValueError("window_end phải có múi giờ")
    end = end.tz_convert("UTC")
    days = config.get("window", {}).get("days", 180)
    if not isinstance(days, (int, float)) or isinstance(days, bool) or days <= 0:
        raise ValueError("window.days phải dương")
    duration = pd.Timedelta(days=days)
    start = end - duration
    split = config.get("split", {})
    validation_ratio, test_ratio = split.get("validation_ratio", 0.15), split.get("test_ratio", 0.15)
    if not (0 < validation_ratio < 1 and 0 < test_ratio < 1 and validation_ratio + test_ratio < 1):
        raise ValueError("Tỷ lệ validation/test không hợp lệ")
    test_start = end - duration * test_ratio
    validation_start = end - duration * (test_ratio + validation_ratio)
    required = {"event_id", "user_id", "product_id", "event_type", "value", "occurred_at"}
    if required - set(interactions.columns) or "product_id" not in catalog:
        raise ValueError("Thiếu cột catalog hoặc interactions")
    frame = interactions[list(sorted(required))].copy()
    for column in ("event_id", "user_id", "product_id", "event_type"):
        if frame[column].isna().any() or frame[column].astype(str).str.strip().eq("").any():
            raise ValueError(f"ID/loại sự kiện rỗng: {column}")
        frame[column] = frame[column].astype(str)
    frame["value"] = pd.to_numeric(frame["value"], errors="raise")
    if not np.isfinite(frame["value"]).all() or (frame["value"] <= 0).any():
        raise ValueError("value phải hữu hạn và dương")
    if not frame.event_type.isin(["purchase", "review"]).all():
        raise ValueError("event_type chỉ hỗ trợ purchase/review")
    if not frame.loc[frame.event_type.eq("review"), "value"].isin([1, 2, 3, 4, 5]).all():
        raise ValueError("Review phải có rating nguyên từ 1 đến 5")
    frame["occurred_at"] = pd.to_datetime(frame["occurred_at"], utc=True, errors="raise")
    if frame.occurred_at.isna().any():
        raise ValueError("occurred_at không được rỗng")
    frame = frame.drop_duplicates()
    if frame.event_id.duplicated().any():
        raise ValueError("event_id trùng nhưng nội dung khác nhau")
    products = set(catalog.product_id.dropna().astype(str))
    frame = frame[frame.product_id.isin(products) & frame.occurred_at.ge(start) & frame.occurred_at.lt(end)]
    frame = frame.sort_values(["occurred_at", "event_id"])
    resources = config.get("resources", {})
    _limit(frame.user_id.nunique(), resources, "max_users", 100_000)
    _limit(frame.product_id.nunique(), resources, "max_items", 100_000)
    _limit(len(frame[["user_id", "product_id"]].drop_duplicates()), resources, "max_nnz", 5_000_000)
    train = frame[frame.occurred_at.lt(validation_start)]
    validation = frame[frame.occurred_at.ge(validation_start) & frame.occurred_at.lt(test_start)]
    test = frame[frame.occurred_at.ge(test_start)]
    primary_k = 10 if 10 in evaluation["ks"] else max(evaluation["ks"])
    report = {
        "quality": "insufficient_data", "reason": None, "mode": mode,
        "selected_config": None, "primary_metric": f"ndcg_at_{primary_k}",
        "split": {"window_start": start.isoformat(), "validation_start": validation_start.isoformat(),
                  "test_start": test_start.isoformat(), "window_end": end.isoformat(),
                  "rows": {"train": len(train), "validation": len(validation), "test": len(test)}},
        "validation": [], "metrics": None, "artifact": None,
        "limitations": ["Catalog phản ánh trạng thái tại extraction, không phải lịch sử tại cutoff."],
    }
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    if (output_dir / "model.joblib").exists():
        raise FileExistsError("Thư mục đã có model.joblib; dùng output riêng cho mỗi run")

    def finish(reason):
        report["reason"] = reason
        (output_dir / "training-report.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False), encoding="utf-8"
        )
        return report

    if train.empty or validation.empty or test.empty:
        return finish("empty_temporal_split")
    selected, best_score = None, -1.0
    for spec in specs:
        model = _fit(train, spec, config)
        if model is None:
            return finish("no_training_candidates")
        metrics = _evaluate(model, validation, evaluation, config["seed"])
        report["validation"].append({"config": spec, "metrics": metrics})
        if metrics["status"] == "ok":
            score = metrics["all"]["metrics"][str(primary_k)]["ndcg"]
            if score > best_score:
                selected, best_score = spec, score
        del model
    if selected is None:
        return finish("no_validation_targets_or_warm_users")
    report["selected_config"] = selected
    model = _fit(frame[frame.occurred_at.lt(test_start)], selected, config)
    if model is None:
        return finish("no_final_candidates")
    metrics = _evaluate(model, test, evaluation, config["seed"])
    report["metrics"] = metrics
    joblib.dump(model, output_dir / "model.joblib")
    report["artifact"] = "model.joblib"
    if metrics["status"] != "ok":
        return finish("no_test_targets_or_warm_users")
    if metrics["candidate_coverage"] < evaluation["min_candidate_coverage"]:
        return finish("candidate_coverage_below_threshold")
    if metrics["all"]["metrics"][str(primary_k)]["ndcg"] < evaluation["min_ndcg"]:
        report["quality"] = "rejected"
        return finish("ndcg_below_threshold")
    report["quality"] = "eligible"
    return finish(None)
