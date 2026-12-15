"""Train/đánh giá weighted_hybrid (LightFM-WARP + Popularity) theo notebook refactored-6.

Luồng: gán nhãn theo cặp user–product → cutoff toàn cục theo first event → fit trên Train,
đánh giá một Top-K/user trên Test → (đạt ngưỡng) fit lại toàn cửa sổ và ghi ứng viên cho API.
"""

from __future__ import annotations

import gzip
import json
import math
from dataclasses import dataclass
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix

from .config import HISTORY_BUCKETS, training_config

# Timestamp nội bộ là micro giây UTC (độ chính xác của PostgreSQL, vẫn chính xác khi qua float64).
US_PER_DAY = 86_400 * 10**6
PAIR = ["user_id", "product_id"]
METRICS = ("precision", "recall", "hit_rate", "ndcg", "mrr")


def history_bucket(count: int) -> str:
    """Bucket theo số positive trong dữ liệu fit, giống notebook (Very Low ≤ 2 < Low ≤ 5 < Medium ≤ 10 < High)."""
    if count <= 0:
        return "No Train"
    if count <= 2:
        return "Very Low"
    if count <= 5:
        return "Low"
    if count <= 10:
        return "Medium"
    return "High"


def normalize_scores(scores: np.ndarray) -> np.ndarray:
    """Min–max về [0, 1] trên toàn bộ candidate (float32 như notebook); vector hằng thành 0."""
    scores = np.asarray(scores, dtype=np.float32).ravel()
    if not np.isfinite(scores).all():
        raise ValueError("Điểm dự đoán không hữu hạn")
    if not len(scores):
        return np.zeros(0, dtype=np.float32)
    low, high = float(scores.min()), float(scores.max())
    if high == low:
        return np.zeros(scores.shape, dtype=np.float32)
    return ((scores - low) / (high - low)).astype(np.float32)


@dataclass
class ProductionModel:
    """Artifact chứa ánh xạ, history fit, LightFM và popularity đủ để nạp lại dự đoán."""

    name: str
    params: dict
    seed: int
    product_ids: list[str]
    user_ids: list[str]
    item_to_col: dict[str, int]
    user_to_row: dict[str, int]
    user_item: csr_matrix
    # known items: mọi sản phẩm user đã tương tác trước cutoff (kể cả không positive/ngoài candidate).
    histories: dict[str, set[str]]
    # positive fit trên mọi sản phẩm, trước khi lọc candidate; quyết định bucket/alpha.
    positive_histories: dict[str, set[str]]
    popularity: np.ndarray
    estimator: object = None
    base_name: str = "lightfm_warp"
    alpha_weights: dict | None = None
    unknown_alpha: float = 0.0

    def base_scores(self, user_id: str) -> np.ndarray:
        """Điểm LightFM như notebook: item_emb·user_emb + item_bias + user_bias; user ngoài ma trận → 0."""
        row = self.user_to_row.get(str(user_id))
        if row is None:
            return np.zeros(len(self.product_ids), dtype=np.float32)
        model = self.estimator
        return np.asarray(model.item_embeddings @ model.user_embeddings[row]
                          + model.item_biases + model.user_biases[row], dtype=np.float32)

    def alpha_for(self, user_id: str) -> float:
        bucket = history_bucket(len(self.positive_histories.get(str(user_id), ())))
        alpha = float((self.alpha_weights or {}).get(bucket, self.unknown_alpha))
        if not 0.0 <= alpha <= 1.0:
            raise ValueError("Alpha không nằm trong [0, 1]")
        return alpha

    def score_vector(self, user_id: str) -> np.ndarray:
        """alpha·minmax(LightFM) + (1 − alpha)·minmax(Popularity), nằm trong [0, 1]."""
        alpha = self.alpha_for(user_id)
        scores = (alpha * normalize_scores(self.base_scores(user_id))
                  + (1.0 - alpha) * normalize_scores(self.popularity))
        scores = np.asarray(scores, dtype=np.float32).ravel()
        if not np.isfinite(scores).all():
            raise ValueError("Điểm dự đoán không hữu hạn")
        return scores

    def _ranked(self, user_id: str, k: int, history_items=None) -> list[tuple[str, float]]:
        if k <= 0:
            return []
        user_id = str(user_id)
        seen = self.histories.get(user_id, set()) | set(history_items or ())
        scores = self.score_vector(user_id)
        # Phá hòa theo thứ tự candidate như hybrid_rank của notebook.
        order = np.lexsort((np.arange(len(scores)), -scores))
        result = []
        for i in order:
            if self.product_ids[i] not in seen:
                result.append((self.product_ids[i], float(scores[i])))
                if len(result) == k:
                    break
        return result

    def recommend(self, user_id: str, k: int = 10, history_items=None) -> list[str]:
        """Top-K riêng từng user; loại known items trước cutoff."""
        return [item for item, _ in self._ranked(user_id, k, history_items)]

    def user_candidates(self, user_id: str, k: int) -> list[tuple[str, float]]:
        """Ứng viên cho một user kèm điểm hybrid 0–1 (min–max trên toàn bộ candidate trước khi lọc)."""
        return [(item, min(max(score, 0.0), 1.0)) for item, score in self._ranked(user_id, k)]

    def item_vectors(self) -> np.ndarray:
        return np.asarray(self.estimator.item_embeddings, dtype=np.float64)

    def item_candidates(self, k: int, batch_size: int = 1024) -> dict[str, list[tuple[str, float]]]:
        """Sản phẩm tương tự theo cosine của LightFM item embedding, điểm min–max 0–1 theo từng sản phẩm."""
        vectors = self.item_vectors()
        if k <= 0 or len(self.product_ids) < 2:
            return {}
        norms = np.linalg.norm(vectors, axis=1)
        norms[norms == 0] = 1.0
        result = {}
        count = len(self.product_ids)
        k = min(k, count - 1)
        for start in range(0, count, batch_size):
            stop = min(start + batch_size, count)
            block = (vectors[start:stop] @ vectors.T) / norms[start:stop, None] / norms[None, :]
            for offset, row in enumerate(block):
                index = start + offset
                row = row.astype(np.float64)
                row[index] = -np.inf
                others = row[np.isfinite(row)]
                low, high = float(others.min()), float(others.max())
                top = np.argpartition(-row, k - 1)[:k] if k < count - 1 else np.flatnonzero(np.isfinite(row))
                top = sorted(top.tolist(), key=lambda j: (-row[j], -self.popularity[j], j))
                result[self.product_ids[index]] = [
                    (self.product_ids[j], (row[j] - low) / (high - low) if high > low else 0.0) for j in top
                ]
        return result


def _limit(value: int, resources: dict, key: str, default: int) -> None:
    maximum = resources.get(key, default)
    if not isinstance(maximum, int) or isinstance(maximum, bool) or maximum <= 0:
        raise ValueError(f"resources.{key} phải là số nguyên dương")
    if value > maximum:
        raise ValueError(f"RESOURCE_LIMIT: {key}={value} vượt {maximum}")


def choose_cutoff(pairs: pd.DataFrame, train_ratio: float) -> dict | None:
    """Cutoff toàn cục như notebook: sắp (first_ts, product_id, user_id), lấy timestamp tại
    vị trí ceil(N·train_ratio) (kẹp trong [1, N−1]). Train là first_ts < cutoff nên các event
    cùng timestamp với cutoff đều thuộc Test, không bị chia cắt."""
    total = len(pairs)
    if total < 2:
        return None
    ordered = pairs.sort_values(["first_ts", "product_id", "user_id"], kind="mergesort")
    position = max(1, min(total - 1, math.ceil(total * train_ratio)))
    return {"cutoff": int(ordered.first_ts.iloc[position - 1]), "target_position": position}


def label_pairs(frame: pd.DataFrame, cutoff: int, half_life_days: float, shrinkage_lambda: float) -> tuple[pd.DataFrame, float | None]:
    """Một dòng cho mỗi cặp user–product, nhãn theo notebook (cell 77–80) cộng tín hiệu purchase.

    - split: train nếu first event của cặp < cutoff, ngược lại test.
    - Review trước cutoff của một cặp gộp thành một rating bằng exponential decay half-life,
      trọng số 2^((t − t_mới_nhất)/half_life); Train dùng rating gộp, Test dùng first rating.
    - Baseline = (tổng rating cặp trước sự kiện + λ·μ)/(số cặp trước sự kiện + λ), trong đó
      "trước sự kiện" là timestamp < min(first review, cutoff), rating mỗi cặp là trung bình
      có trọng số tại thời điểm đó, μ là trung bình các cặp Train tại cùng thời điểm.
    - Positive review khi rating − baseline + μ > μ; thiếu μ thì không positive.
    - Purchase (chỉ có ở production): luôn positive; Train chỉ tính purchase trước cutoff.
    Trả (pairs, μ tại cutoff).
    """
    frame = frame.sort_values(["ts", "event_id"], kind="mergesort")
    pairs = frame.groupby(PAIR, sort=True).ts.min().rename("first_ts").reset_index()
    pairs["split"] = np.where(pairs.first_ts < cutoff, "train", "test")

    reviews = frame[frame.event_type.eq("review")]
    first = reviews.groupby(PAIR, sort=False).agg(first_rating=("value", "first"),
                                                  first_review_ts=("ts", "first"))
    past = reviews[reviews.ts < cutoff]
    per_time = past.groupby(PAIR + ["ts"], sort=True).value.agg(rating_sum="sum", n="size").reset_index()
    newest = per_time.groupby(PAIR, sort=False).ts.transform("max")
    weight = np.exp2((per_time.ts - newest).to_numpy(dtype=np.float64) / (half_life_days * US_PER_DAY))
    per_time["weighted_sum"] = per_time.rating_sum * weight
    per_time["weighted_n"] = per_time.n * weight
    # Trung bình có trọng số tích lũy theo thời gian; mỗi cặp chỉ được đếm một lần (count_delta).
    grouped = per_time.groupby(PAIR, sort=False)
    per_time["rating"] = grouped.weighted_sum.cumsum() / grouped.weighted_n.cumsum()
    per_time["count_delta"] = (grouped.cumcount() == 0).astype(np.int64)
    previous = per_time.groupby(PAIR, sort=False).rating.shift(1).fillna(0.0)
    per_time["rating_delta"] = per_time.rating - previous
    merged = per_time.groupby(PAIR, sort=False).rating.last().rename("merged_rating")

    deltas = ["rating_delta", "count_delta"]
    user_timeline = (per_time.groupby(["user_id", "ts"], sort=True)[deltas].sum()
                     .groupby(level="user_id").cumsum().reset_index()
                     .rename(columns={"rating_delta": "prior_sum", "count_delta": "prior_count"})
                     .sort_values("ts", kind="mergesort"))
    global_timeline = per_time.groupby("ts", sort=True)[deltas].sum().cumsum().reset_index()
    global_timeline["global_mean"] = global_timeline.rating_delta / global_timeline.count_delta
    global_timeline = global_timeline[["ts", "global_mean"]]

    pairs = pairs.merge(first.reset_index(), on=PAIR, how="left").merge(merged.reset_index(), on=PAIR, how="left")
    train = pairs.split.eq("train")
    pairs["label_rating"] = np.where(train, pairs.merged_rating, pairs.first_rating)
    pairs["baseline"] = np.nan
    pairs["global_mean"] = np.nan
    labelled = pairs[pairs.label_rating.notna()].copy()
    if len(labelled) and len(global_timeline):
        query = np.where(labelled.split.eq("train"), labelled.first_review_ts, cutoff)
        labelled["query_ts"] = np.minimum(query.astype(np.int64), cutoff)
        labelled = labelled.sort_values("query_ts", kind="mergesort")
        labelled = pd.merge_asof(labelled, user_timeline.rename(columns={"ts": "user_ts"}),
                                 left_on="query_ts", right_on="user_ts", by="user_id",
                                 allow_exact_matches=False, direction="backward")
        labelled = pd.merge_asof(labelled, global_timeline.rename(columns={"ts": "global_ts",
                                                                           "global_mean": "mu"}),
                                 left_on="query_ts", right_on="global_ts",
                                 allow_exact_matches=False, direction="backward")
        mu = labelled.mu
        baseline = ((labelled.prior_sum.fillna(0.0) + shrinkage_lambda * mu)
                    / (labelled.prior_count.fillna(0) + shrinkage_lambda))
        labelled["baseline"] = baseline
        labelled["global_mean"] = mu
        labelled = labelled.set_index(PAIR)
        index = pd.MultiIndex.from_frame(pairs[PAIR])
        pairs["baseline"] = labelled.baseline.reindex(index).to_numpy()
        pairs["global_mean"] = labelled.global_mean.reindex(index).to_numpy()
    normalized = pairs.label_rating - pairs.baseline + pairs.global_mean
    pairs["review_positive"] = (pairs.global_mean.notna() & (normalized > pairs.global_mean)).astype(bool)

    purchases = frame[frame.event_type.eq("purchase")]
    index = pd.MultiIndex.from_frame(pairs[PAIR])
    before = pd.MultiIndex.from_frame(purchases.loc[purchases.ts < cutoff, PAIR])
    any_purchase = pd.MultiIndex.from_frame(purchases[PAIR])
    pairs["purchase"] = np.where(train, index.isin(before), index.isin(any_purchase))
    pairs["positive"] = pairs.purchase | pairs.review_positive
    mean_at_cutoff = float(global_timeline.global_mean.iloc[-1]) if len(global_timeline) else None
    return pairs[PAIR + ["first_ts", "split", "purchase", "label_rating", "baseline",
                         "global_mean", "review_positive", "positive"]], mean_at_cutoff


def _fit(pairs: pd.DataFrame, config: dict) -> ProductionModel | None:
    """Fit trên cặp split=train: candidate từ positive Train đạt min_item_users, ma trận nhị phân."""
    train = pairs[pairs.split.eq("train")]
    positive = train[train.positive]
    support = positive.groupby("product_id").user_id.nunique()
    products = sorted(support[support >= config["evaluation"]["min_item_users"]].index)
    if len(products) < 2:
        return None
    fit = positive[positive.product_id.isin(products)]
    users = sorted(fit.user_id.unique())
    item_map = {item: i for i, item in enumerate(products)}
    user_map = {user: i for i, user in enumerate(users)}
    matrix = csr_matrix(
        (np.ones(len(fit), dtype=np.float32), (fit.user_id.map(user_map), fit.product_id.map(item_map))),
        shape=(len(users), len(products)),
    )
    matrix.data[:] = 1
    matrix.sort_indices()
    spec = config["model"]
    params = spec["params"]
    model = ProductionModel(
        spec["name"], json.loads(json.dumps(params)), config["seed"], products, users,
        item_map, user_map, matrix,
        train.groupby("user_id").product_id.agg(set).to_dict(),
        positive.groupby("user_id").product_id.agg(set).to_dict(),
        np.asarray(matrix.sum(axis=0), dtype=np.float64).ravel(),
        base_name=params["base"], alpha_weights=dict(params["alpha_weights"]),
        unknown_alpha=float(params["unknown_alpha"]),
    )
    from lightfm import LightFM

    base = params["base_params"]
    model.estimator = LightFM(no_components=base["no_components"], learning_rate=base["learning_rate"],
                              max_sampled=base["max_sampled"], loss="warp", random_state=model.seed)
    # Như notebook: mỗi epoch một lần fit_partial, một luồng để kết quả tái lập.
    for _ in range(base["epochs"]):
        model.estimator.fit_partial(matrix, epochs=1, num_threads=1)
    return model


SERVING_DEFAULTS = {"candidates_per_user": 50, "candidates_per_product": 50, "candidates_popular": 100,
                    "publish_latest": True}
CANDIDATES_FILE = "candidates.json.gz"
SERVING_MODEL_FILE = "serving-model.joblib"


def write_candidates(model: ProductionModel, path: Path, *, per_user: int, per_product: int,
                     run_id: str | None, window_end: str, per_popular: int = 100) -> dict:
    """Bước batch: ứng viên theo user, theo sản phẩm và danh sách phổ biến chung, điểm 0–1.

    Danh sách phổ biến là số người mua positive của từng sản phẩm (min–max 0–1), dùng
    cho khách chưa có ngữ cảnh; hòa điểm thì theo thứ tự candidate.

    Định dạng JSON nén gzip để API Node đọc bằng zlib; ID là chuỗi idNguoiMua/idSanPham.
    """
    users = {user: [[item, round(score, 6)] for item, score in model.user_candidates(user, per_user)]
             for user in model.user_ids}
    products = {item: [[other, round(score, 6)] for other, score in ranked]
                for item, ranked in model.item_candidates(per_product).items()}
    popularity = normalize_scores(model.popularity)
    order = sorted(range(len(model.product_ids)), key=lambda j: (-popularity[j], j))[:max(per_popular, 0)]
    popular = [[model.product_ids[j], round(float(popularity[j]), 6)] for j in order]
    payload = {
        "schema_version": 1, "run_id": run_id, "window_end": window_end,
        "model": model.name, "base_model": model.base_name,
        "score_range": [0, 1],
        "users": {user: rows for user, rows in users.items() if rows},
        "products": {item: rows for item, rows in products.items() if rows},
        "popular": popular,
    }
    data = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
    # mtime=0 để cùng dữ liệu cho cùng checksum.
    with gzip.GzipFile(filename="", mode="wb", fileobj=path.open("wb"), mtime=0) as handle:
        handle.write(data)
    return {"users": len(payload["users"]), "products": len(payload["products"]), "popular": len(popular)}


def ranking_metrics(recommendations: list[str], targets: set[str], k: int) -> dict:
    """Metric nhị phân như notebook: precision = hit/K, NDCG với IDCG trên min(K, |relevant|)."""
    if not targets or k <= 0:
        raise ValueError("Metric cần target và k dương")
    ranked = list(dict.fromkeys(recommendations))[:k]
    positions = [i + 1 for i, item in enumerate(ranked) if item in targets]
    ideal = sum(1 / np.log2(i + 2) for i in range(min(k, len(targets))))
    return {
        "precision": len(positions) / k,
        "recall": len(positions) / len(targets),
        "hit_rate": float(bool(positions)),
        "ndcg": float(sum(1 / np.log2(i + 1) for i in positions) / ideal),
        "mrr": 1 / positions[0] if positions else 0.0,
    }


def _mean(rows: list[dict]) -> dict:
    return {metric: float(np.mean([row[metric] for row in rows])) if rows else None for metric in METRICS}


def evaluate(model: ProductionModel, pairs: pd.DataFrame, evaluation: dict, seed: int) -> dict:
    """Một Top-K/user như notebook (cell 89, 92–93).

    User đủ điều kiện: ≥ min_user_history positive Train trong candidate và ≥ 1 positive Test.
    Relevant = positive Test thuộc candidate; known items (mọi cặp trước cutoff) bị loại khỏi gợi ý.
    """
    k, minimum = evaluation["top_k"], evaluation["min_user_history"]
    candidates = set(model.product_ids)
    targets = pairs[pairs.split.eq("test") & pairs.positive].sort_values(
        ["user_id", "first_ts", "product_id"], kind="mergesort")

    def train_items(user):
        return len(model.positive_histories.get(user, set()) & candidates)

    positive_users = targets.user_id.unique().tolist()
    eligible = {user for user in positive_users if train_items(user) >= minimum}
    groups: dict[str, list[str]] = {}
    total = ineligible = eligible_targets = outside = inside = 0
    for user, product in zip(targets.user_id, targets.product_id):
        total += 1
        if user not in eligible:
            ineligible += 1
            continue
        eligible_targets += 1
        if product not in candidates:
            outside += 1
            continue
        inside += 1
        groups.setdefault(user, []).append(product)
    rows = sorted(groups.items())
    before_sampling = len(rows)
    limit = evaluation.get("max_users")
    if limit is not None and len(rows) > limit:
        indices = sorted(np.random.default_rng(seed).choice(len(rows), size=limit, replace=False).tolist())
        rows = [rows[index] for index in indices]
    coverage = {
        "positive_test_users": len(positive_users),
        "eligible_users": len(eligible),
        "user_eligibility_coverage": len(eligible) / len(positive_users) if positive_users else 0.0,
        "positive_test_targets_total": total,
        "positive_test_targets_ineligible_user": ineligible,
        "positive_test_targets_eligible_user": eligible_targets,
        "positive_test_targets_not_candidate": outside,
        "positive_test_targets_in_candidate": inside,
        "test_target_eligibility_coverage": eligible_targets / total if total else 0.0,
        "candidate_coverage_eligible": inside / eligible_targets if eligible_targets else 0.0,
        "candidate_coverage_overall": inside / total if total else 0.0,
        "evaluation_users_before_sampling": before_sampling,
        "evaluation_users": len(rows),
        "users_removed_by_sampling": before_sampling - len(rows),
        "evaluation_targets": sum(len(items) for _, items in rows),
    }
    records, buckets = [], {bucket: [] for bucket in HISTORY_BUCKETS}
    recommended = set()
    for user, items in rows:
        relevant = set(items)
        known = model.histories.get(user, set())
        if relevant & known:
            raise AssertionError("Target Test trùng known items")
        ranked = model.recommend(user, k)
        if len(ranked) > k or len(set(ranked)) != len(ranked) or set(ranked) & known:
            raise AssertionError("Top-K không hợp lệ")
        recommended.update(ranked)
        record = ranking_metrics(ranked, relevant, k)
        records.append(record)
        bucket = history_bucket(len(model.positive_histories.get(user, set())))
        buckets.setdefault(bucket, []).append(record)
    return {
        "k": k,
        "users": len(records),
        **_mean(records),
        "catalog_coverage": len(recommended) / len(candidates) if records else None,
        "coverage": coverage,
        "history_buckets": {bucket: {"users": len(part), **_mean(part)} for bucket, part in buckets.items()},
    }


def _prepare(catalog: pd.DataFrame, interactions: pd.DataFrame, start: pd.Timestamp, end: pd.Timestamp) -> pd.DataFrame:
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
    frame["occurred_at"] = frame.occurred_at.dt.as_unit("ns")
    frame = frame.drop_duplicates()
    if frame.event_id.duplicated().any():
        raise ValueError("event_id trùng nhưng nội dung khác nhau")
    products = set(catalog.product_id.dropna().astype(str))
    frame = frame[frame.product_id.isin(products) & frame.occurred_at.ge(start) & frame.occurred_at.lt(end)].copy()
    frame["ts"] = frame.occurred_at.astype("int64") // 1000
    return frame.sort_values(["ts", "event_id"], kind="mergesort")


def _micros(timestamp: pd.Timestamp) -> int:
    """Làm tròn lên để mọi event < timestamp vẫn có ts < giá trị trả về."""
    return -(-timestamp.value // 1000)


def _iso(micros: int) -> str:
    return pd.Timestamp(micros, unit="us", tz="UTC").isoformat()


def train_and_evaluate(
    catalog: pd.DataFrame, interactions: pd.DataFrame, config: dict, output_dir: Path
) -> dict:
    """Gán nhãn, split theo cutoff toàn cục, fit Train và đánh giá Test đúng một lần.

    Model cố định (không chọn bằng Test). Đạt ngưỡng thì fit lại toàn cửa sổ để ghi ứng viên.
    Snapshot/checksum/manifest do runner quản lý; hàm ghi model và report.
    """
    config = json.loads(json.dumps(config, allow_nan=False))
    _limit(len(interactions), {"max_rows": config.get("window", {}).get("max_rows", 5_000_000)}, "max_rows", 5_000_000)
    config = training_config(config)
    evaluation, labels = config["evaluation"], config["labels"]
    end = pd.Timestamp(config["window_end"])
    if pd.isna(end) or end.tzinfo is None:
        raise ValueError("window_end phải có múi giờ")
    end = end.tz_convert("UTC")
    start = end - pd.Timedelta(days=config["window"]["days"])
    frame = _prepare(catalog, interactions, start, end)
    resources = config["resources"]
    _limit(frame.user_id.nunique(), resources, "max_users", 100_000)
    _limit(frame.product_id.nunique(), resources, "max_items", 100_000)
    _limit(len(frame[PAIR].drop_duplicates()), resources, "max_nnz", 5_000_000)
    k = evaluation["top_k"]
    report = {
        "quality": "insufficient_data", "reason": None, "mode": "fixed",
        "model": config["model"], "primary_metric": f"ndcg_at_{k}",
        "split": {"window_start": start.isoformat(), "window_end": end.isoformat(),
                  "train_ratio_target": config["split"]["train_ratio"], "rows": len(frame)},
        "labels": None, "candidates": None, "metrics": None, "artifact": None, "serving": None,
        "limitations": [
            "Catalog phản ánh trạng thái tại extraction, không phải lịch sử tại cutoff.",
            "Purchase là tín hiệu riêng của production (notebook chỉ có review) và luôn được tính positive.",
        ],
    }
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    if (output_dir / "model.joblib").exists():
        raise FileExistsError("Thư mục đã có model.joblib; dùng output riêng cho mỗi run")

    def finish(reason, quality=None):
        report["reason"] = reason
        if quality:
            report["quality"] = quality
        (output_dir / "training-report.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False), encoding="utf-8"
        )
        return report

    first = frame.groupby(PAIR, sort=False).ts.min().rename("first_ts").reset_index()
    chosen = choose_cutoff(first, config["split"]["train_ratio"])
    if chosen is None:
        return finish("empty_temporal_split")
    cutoff = chosen["cutoff"]
    pairs, mean = label_pairs(frame, cutoff, labels["half_life_days"], labels["shrinkage_lambda"])
    train, test = pairs[pairs.split.eq("train")], pairs[pairs.split.eq("test")]
    report["split"].update({
        "cutoff": _iso(cutoff), "target_position": chosen["target_position"],
        "events": {"total": len(pairs), "train": len(train), "test": len(test)},
        "train_ratio": len(train) / len(pairs), "test_ratio": len(test) / len(pairs),
        "users": {"train": int(train.user_id.nunique()), "test": int(test.user_id.nunique())},
        "items": {"train": int(train.product_id.nunique()), "test": int(test.product_id.nunique())},
    })
    report["labels"] = {
        **labels, "global_mean": mean,
        "train_positive": int(train.positive.sum()), "train_review_positive": int(train.review_positive.sum()),
        "train_purchase_positive": int(train.purchase.sum()),
        "test_positive": int(test.positive.sum()), "test_review_positive": int(test.review_positive.sum()),
        "test_purchase_positive": int(test.purchase.sum()),
    }
    if train.empty or test.empty:
        return finish("empty_temporal_split")
    model = _fit(pairs, config)
    if model is None:
        return finish("no_training_candidates")
    report["candidates"] = {"items": len(model.product_ids), "users": len(model.user_ids),
                            "train_positive_pairs": int(train.positive.sum()),
                            "pairs_in_candidates": int(model.user_item.nnz)}
    metrics = evaluate(model, pairs, evaluation, config["seed"])
    report["metrics"] = metrics
    joblib.dump(model, output_dir / "model.joblib")
    report["artifact"] = "model.joblib"
    if not metrics["users"]:
        return finish("no_eligible_test_users")
    if metrics["coverage"]["candidate_coverage_eligible"] < evaluation["min_candidate_coverage"]:
        return finish("candidate_coverage_below_threshold", "rejected")
    if metrics["ndcg"] < evaluation["min_ndcg"]:
        return finish("ndcg_below_threshold", "rejected")
    report["quality"] = "eligible"
    # Model phục vụ: gán nhãn lại với cutoff = window_end (mọi cặp là Train) rồi fit cùng tham số.
    serving_pairs, _ = label_pairs(frame, _micros(end), labels["half_life_days"], labels["shrinkage_lambda"])
    serving = _fit(serving_pairs, config)
    if serving is None:
        return finish("no_serving_candidates", "insufficient_data")
    joblib.dump(serving, output_dir / SERVING_MODEL_FILE)
    serving_config = {**SERVING_DEFAULTS, **config["serving"]}
    counts = write_candidates(
        serving, output_dir / CANDIDATES_FILE,
        per_user=serving_config["candidates_per_user"], per_product=serving_config["candidates_per_product"],
        per_popular=serving_config["candidates_popular"],
        run_id=config.get("run_id"), window_end=end.isoformat(),
    )
    report["serving"] = {"model": SERVING_MODEL_FILE, "candidates": CANDIDATES_FILE,
                         "fit_rows": len(frame), "fit_pairs": len(serving_pairs),
                         "positive_pairs": int(serving_pairs.positive.sum()), **counts}
    return finish(None)
