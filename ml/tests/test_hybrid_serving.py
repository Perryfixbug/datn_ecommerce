"""Điểm hybrid theo bucket lịch sử, LightFM-WARP thật, file ứng viên 0–1 và con trỏ latest.json."""

import copy
import gzip
import json
from types import SimpleNamespace

import numpy as np
import pandas as pd
import pytest
from scipy.sparse import csr_matrix

from furniture_recommendation.production.config import training_config, validate_model_spec
from furniture_recommendation.production.runner import (
    latest_pointer, publish_latest_pointer, validate_candidates,
)
from furniture_recommendation.production.training import (
    ProductionModel, _fit, history_bucket, normalize_scores, write_candidates,
)

HYBRID = {"name": "weighted_hybrid", "params": {
    "base": "lightfm_warp",
    "base_params": {"epochs": 40, "learning_rate": 0.01, "max_sampled": 20, "no_components": 64},
    "alpha_weights": {"High": 0.7, "Medium": 0.4, "Low": 0.1}, "unknown_alpha": 0.0,
}}


@pytest.mark.parametrize("count,bucket", [
    (0, "No Train"), (1, "Very Low"), (2, "Very Low"), (3, "Low"), (5, "Low"),
    (6, "Medium"), (10, "Medium"), (11, "High"),
])
def test_history_bucket_boundaries_match_notebook(count, bucket):
    assert history_bucket(count) == bucket


def test_normalize_constant_vector_is_zero():
    assert normalize_scores(np.array([3.0, 3.0])).tolist() == [0.0, 0.0]
    assert normalize_scores(np.array([1.0, 3.0, 2.0])).tolist() == [0.0, 1.0, 0.5]
    with pytest.raises(ValueError):
        normalize_scores(np.array([1.0, np.nan]))


def _model(positive_counts):
    """Model 4 sản phẩm với embedding cố định để kiểm tra công thức chấm điểm."""
    products = ["a", "b", "c", "d"]
    users = list(positive_counts)
    estimator = SimpleNamespace(
        item_embeddings=np.array([[1, 0], [0, 1], [1, 1], [0, 0]], dtype=np.float32),
        user_embeddings=np.array([[2, 0]] * len(users), dtype=np.float32),
        item_biases=np.array([0, 0, -1, 0], dtype=np.float32),
        user_biases=np.full(len(users), 5, dtype=np.float32),
    )
    return ProductionModel(
        "weighted_hybrid", HYBRID["params"], 0, products, users,
        {item: i for i, item in enumerate(products)}, {user: i for i, user in enumerate(users)},
        csr_matrix((len(users), 4)),
        histories={user: set() for user in users},
        positive_histories={user: {f"x{i}" for i in range(count)} for user, count in positive_counts.items()},
        popularity=np.array([1, 3, 2, 3], dtype=np.float64), estimator=estimator,
        alpha_weights=dict(HYBRID["params"]["alpha_weights"]), unknown_alpha=0.0,
    )


def test_hybrid_score_formula_alpha_and_tie_break():
    model = _model({"high": 11, "medium": 6, "low": 3, "very_low": 1})
    # LightFM: item_emb·user_emb + item_bias + user_bias = [7, 5, 6, 5] → min–max [1, 0, 0,5, 0].
    assert model.base_scores("high").tolist() == [7, 5, 6, 5]
    base = np.array([1, 0, 0.5, 0])
    popular = np.array([0, 1, 0.5, 1])
    for user, alpha in [("high", 0.7), ("medium", 0.4), ("low", 0.1), ("very_low", 0.0)]:
        assert model.alpha_for(user) == alpha
        assert np.allclose(model.score_vector(user), alpha * base + (1 - alpha) * popular, atol=1e-6)
    # User ngoài ma trận: điểm nền bằng 0, alpha = unknown → chỉ còn Popularity.
    assert model.base_scores("nobody").tolist() == [0, 0, 0, 0]
    assert np.allclose(model.score_vector("nobody"), popular)
    # Hòa điểm (b và d cùng phổ biến) → thứ tự candidate, không phá hòa bằng popularity.
    assert model.recommend("very_low", 4) == ["b", "d", "c", "a"]
    assert model.recommend("very_low", 4, history_items=["b"]) == ["d", "c", "a"]
    ranked = model.user_candidates("high", 4)
    # 0,7·[1, 0, 0,5, 0] + 0,3·[0, 1, 0,5, 1] = [0,7, 0,3, 0,5, 0,3].
    assert [item for item, _ in ranked] == ["a", "c", "b", "d"]
    assert all(0 <= score <= 1 for _, score in ranked)


def test_hybrid_config_validation():
    assert validate_model_spec(copy.deepcopy(HYBRID)) == HYBRID
    # Thiếu tham số → mặc định notebook.
    filled = validate_model_spec({"name": "weighted_hybrid", "params": {"base_params": {"epochs": 5}}})
    assert filled["params"]["base_params"] == {"epochs": 5, "learning_rate": 0.01, "max_sampled": 20,
                                               "no_components": 64}
    assert filled["params"]["alpha_weights"] == {"High": 0.7, "Medium": 0.4, "Low": 0.1}
    assert filled["params"]["unknown_alpha"] == 0.0
    bad_specs = [
        ({"name": "als", "params": {}}, "name"),
        ({"name": "popularity", "params": {}}, "name"),
        ({"name": "weighted_hybrid", "params": {"base": "als"}}, "base"),
        ({"name": "weighted_hybrid", "params": {"base": "lightfm_bpr"}}, "base"),
        ({"name": "weighted_hybrid", "params": {"base_params": {"item_alpha": 0.1}}}, "base_params"),
        ({"name": "weighted_hybrid", "params": {"base_params": {"epochs": 0}}}, "epochs"),
        ({"name": "weighted_hybrid", "params": {"base_params": {"learning_rate": 0}}}, "learning_rate"),
        ({"name": "weighted_hybrid", "params": {"alpha_weights": {"High": 1.5}}}, "High"),
        ({"name": "weighted_hybrid", "params": {"alpha_weights": {"Huge": 0.5}}}, "alpha_weights"),
        ({"name": "weighted_hybrid", "params": {"unknown_alpha": -0.1}}, "unknown_alpha"),
        ({"name": "weighted_hybrid", "params": {"factors": 8}}, "params"),
    ]
    for spec, field in bad_specs:
        with pytest.raises(ValueError, match=field):
            validate_model_spec(spec)


def test_lightfm_warp_fit_matches_notebook_and_writes_candidates(tmp_path):
    pytest.importorskip("lightfm")
    rows = [(f"u{u}", f"p{i}") for u in range(12) for i in range(6) if (u + i) % 3]
    pairs = pd.DataFrame(rows, columns=["user_id", "product_id"]).assign(
        split="train", positive=True, first_ts=0)
    pairs.loc[0, "positive"] = False  # cặp không positive vẫn là known item
    config = training_config({"seed": 3, "evaluation": {"min_item_users": 1}, "model": {
        "name": "weighted_hybrid", "params": {"base_params": {"epochs": 3, "no_components": 4}}}})
    model = _fit(pairs, config)
    estimator = model.estimator
    assert (estimator.loss, estimator.no_components, estimator.learning_rate, estimator.max_sampled) == \
        ("warp", 4, 0.01, 20)
    first_user, first_item = rows[0]
    assert first_item in model.histories[first_user]
    assert first_item not in model.positive_histories[first_user]
    assert model.user_item[model.user_to_row[first_user], model.item_to_col[first_item]] == 0
    assert model.popularity.tolist() == np.asarray(model.user_item.sum(axis=0)).ravel().tolist()
    # Cùng seed và fit_partial từng epoch, một luồng → kết quả tái lập.
    again = _fit(pairs, config)
    assert np.array_equal(again.estimator.item_embeddings, estimator.item_embeddings)
    path = tmp_path / "candidates.json.gz"
    counts = write_candidates(model, path, per_user=3, per_product=2, run_id="r", window_end="w", per_popular=2)
    validate_candidates(path, set(model.product_ids))
    data = json.loads(gzip.decompress(path.read_bytes()))
    assert counts == {"users": len(data["users"]), "products": len(data["products"]), "popular": 2}
    # Phổ biến: số người mua positive, min–max 0–1, giảm dần; hòa thì theo thứ tự candidate.
    expected = normalize_scores(model.popularity)
    order = sorted(range(len(model.product_ids)), key=lambda j: (-expected[j], j))[:2]
    assert data["popular"] == [[model.product_ids[j], round(float(expected[j]), 6)] for j in order]
    assert data["popular"][0][1] == 1.0
    assert data["model"] == "weighted_hybrid" and data["base_model"] == "lightfm_warp"
    for user, ranked in data["users"].items():
        assert [item for item, _ in ranked] == model.recommend(user, 3)
    for item, ranked in data["products"].items():
        scores = [score for _, score in ranked]
        assert len(ranked) == 2 and scores == sorted(scores, reverse=True) and scores[0] == 1.0


def test_validate_candidates_rejects_bad_scores(tmp_path):
    path = tmp_path / "c.json.gz"
    for payload in [
        {"users": {"u": [["a", 1.2]]}, "products": {}},
        {"users": {}, "products": {"a": [["a", 1.0]]}},
        {"users": {"u": [["a", 0.5], ["a", 0.4]]}, "products": {}},
        {"users": {}, "products": {}, "popular": [["a", 1.5]]},
        {"users": {}, "products": {}, "popular": [["a", 1.0], ["a", 0.5]]},
    ]:
        path.write_bytes(gzip.compress(json.dumps(
            {"schema_version": 1, "score_range": [0, 1], **payload}).encode()))
        with pytest.raises(RuntimeError, match="CANDIDATES_INVALID"):
            validate_candidates(path)


def _manifest(window_end="2026-12-10T00:00:00+00:00", quality="eligible"):
    return {
        "run_id": "run-2", "window_end": window_end, "quality": quality,
        "result": {"serving": {"candidates": "candidates.json.gz", "users": 4, "products": 5}},
        "files": [{"path": "training/candidates.json.gz", "size": 10, "sha256": "x"}],
    }


class FakeS3:
    def __init__(self, current=None):
        self.objects = {} if current is None else {"recommendation/latest.json": json.dumps(current).encode()}

    def get_object(self, Bucket, Key):
        if Key not in self.objects:
            error = RuntimeError("missing")
            error.response = {"Error": {"Code": "NoSuchKey"}}
            raise error

        class Body:
            def __init__(self, data):
                self.data = data

            def read(self):
                return self.data

        return {"Body": Body(self.objects[Key])}

    def put_object(self, Bucket, Key, Body, ContentType):
        self.objects[Key] = Body


def test_latest_pointer_only_for_eligible_runs():
    pointer = latest_pointer("recommendation/runs/run-2", _manifest())
    assert pointer["candidates_key"] == "recommendation/runs/run-2/training/candidates.json.gz"
    assert latest_pointer("p", _manifest(quality="rejected")) is None


def test_latest_pointer_is_not_overwritten_by_older_run():
    s3 = FakeS3()
    assert publish_latest_pointer(s3, "b", "recommendation", "recommendation/runs/run-2", _manifest())
    assert json.loads(s3.objects["recommendation/latest.json"])["run_id"] == "run-2"
    older = _manifest("2026-12-01T00:00:00+00:00")
    older["run_id"] = "run-1"
    assert not publish_latest_pointer(s3, "b", "recommendation", "recommendation/runs/run-1", older)
    assert json.loads(s3.objects["recommendation/latest.json"])["run_id"] == "run-2"


def test_write_candidates_adds_popular_list_without_lightfm(tmp_path):
    # Model giả đủ thuộc tính write_candidates cần; không phụ thuộc LightFM.
    class Stub:
        name, base_name = "weighted_hybrid", "lightfm_warp"
        product_ids = ["a", "b", "c", "d"]
        user_ids = ["u"]
        popularity = np.array([3.0, 7.0, 7.0, 1.0])

        def user_candidates(self, user, k):
            return [("c", 1.0)]

        def item_candidates(self, k):
            return {"a": [("b", 1.0)]}

    path = tmp_path / "c.json.gz"
    counts = write_candidates(Stub(), path, per_user=1, per_product=1, run_id="r", window_end="w", per_popular=3)
    validate_candidates(path, set(Stub.product_ids))
    data = json.loads(gzip.decompress(path.read_bytes()))
    # Min–max (7 → 1, 1 → 0); b và c hòa nên giữ thứ tự candidate.
    assert data["popular"] == [["b", 1.0], ["c", 1.0], ["a", round(2 / 6, 6)]]
    assert counts == {"users": 1, "products": 1, "popular": 3}
