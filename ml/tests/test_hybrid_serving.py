"""Hybrid theo bucket lịch sử, bước batch ứng viên 0–1 và con trỏ latest.json."""

import copy
import gzip
import json

import numpy as np
import pytest

from furniture_recommendation.production.config import validate_model_spec
from furniture_recommendation.production.runner import (
    latest_pointer, publish_latest_pointer, validate_candidates,
)
from furniture_recommendation.production.training import (
    _fit, history_bucket, normalize_scores, train_and_evaluate,
)

from test_production_training import fixture_data  # noqa: F401  (fixture dùng chung)

HYBRID = {"name": "weighted_hybrid", "params": {
    "base": "item_cf", "alpha_weights": {"High": 0.7, "Medium": 0.4, "Low": 0.1}, "unknown_alpha": 0.0,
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


def test_hybrid_alpha_follows_bucket_and_scores_stay_in_unit_range(fixture_data):
    catalog, events, config = fixture_data
    events = events.assign(occurred_at=events.occurred_at)
    model = _fit(events, copy.deepcopy(HYBRID), config)
    assert model.name == "weighted_hybrid" and model.base_name == "item_cf"
    # Fixture: mỗi user có ≤ 3 positive → Very Low/Low; Very Low không có trong dict → unknown_alpha.
    assert model.alpha_for("u4") == 0.0
    assert model.alpha_for("u1") == 0.1
    for user in model.user_ids:
        scores = model.score_vector(user)
        assert scores.min() >= 0 and scores.max() <= 1
    # alpha = 0 → đúng thứ tự phổ biến.
    popular = normalize_scores(model.popularity)
    assert np.allclose(model.score_vector("u4"), popular)
    # User chưa có trong dữ liệu fit chỉ nhận điểm phổ biến.
    assert np.allclose(model.score_vector("nobody"), popular)


def test_hybrid_config_validation():
    validate_model_spec(copy.deepcopy(HYBRID))
    bad = copy.deepcopy(HYBRID)
    bad["params"]["alpha_weights"]["High"] = 1.5
    with pytest.raises(ValueError, match="High"):
        validate_model_spec(bad)
    bad = copy.deepcopy(HYBRID)
    bad["params"]["base"] = "popularity"
    with pytest.raises(ValueError, match="base"):
        validate_model_spec(bad)
    bad = copy.deepcopy(HYBRID)
    bad["params"]["alpha_weights"] = {"Huge": 0.5}
    with pytest.raises(ValueError, match="alpha_weights"):
        validate_model_spec(bad)
    bad = copy.deepcopy(HYBRID)
    bad["params"]["base_params"] = {"factors": 0}
    with pytest.raises(ValueError, match="base_params"):
        validate_model_spec(bad)


def test_eligible_run_writes_unit_range_candidates_from_full_window(fixture_data, tmp_path):
    catalog, events, config = fixture_data
    config["model"] = copy.deepcopy(HYBRID)
    config["serving"] = {"candidates_per_user": 3, "candidates_per_product": 2}
    report = train_and_evaluate(catalog, events, config, tmp_path)
    assert report["quality"] == "eligible"
    serving = report["serving"]
    assert serving["fit_rows"] == len(events)
    path = tmp_path / serving["candidates"]
    validate_candidates(path, set(catalog.product_id))
    data = json.loads(gzip.decompress(path.read_bytes()))
    assert data["model"] == "weighted_hybrid" and data["base_model"] == "item_cf"
    assert set(data["users"]) == {"u1", "u2", "u3", "u4", "cold"}
    # Không gợi ý lại sản phẩm user đã có trong lịch sử toàn cửa sổ.
    assert "c" not in [item for item, _ in data["users"]["u1"]]
    assert all(len(rows) <= 3 for rows in data["users"].values())
    assert all(len(rows) <= 2 for rows in data["products"].values())
    # Điểm giảm dần; sản phẩm đầu đạt 1, trừ khi mọi sản phẩm khác giống hệt nhau (vector hằng → 0).
    for rows in data["products"].values():
        scores = [score for _, score in rows]
        assert scores == sorted(scores, reverse=True) and scores[0] in (0.0, 1.0)
    assert data["products"]["b"][0][1] == 1.0
    # Cùng dữ liệu cho cùng file (gzip không ghi thời gian).
    again = tmp_path / "again"
    train_and_evaluate(catalog, events, config, again)
    assert (again / serving["candidates"]).read_bytes() == path.read_bytes()


def test_rejected_run_has_no_candidates(fixture_data, tmp_path):
    catalog, events, config = fixture_data
    config["model"] = copy.deepcopy(HYBRID)
    config["evaluation"]["min_ndcg"] = 1.0
    report = train_and_evaluate(catalog, events, config, tmp_path)
    assert report["quality"] == "rejected" and report["serving"] is None
    assert not (tmp_path / "candidates.json.gz").exists()


def test_validate_candidates_rejects_bad_scores(tmp_path):
    path = tmp_path / "c.json.gz"
    for payload in [
        {"users": {"u": [["a", 1.2]]}, "products": {}},
        {"users": {}, "products": {"a": [["a", 1.0]]}},
        {"users": {"u": [["a", 0.5], ["a", 0.4]]}, "products": {}},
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


def test_lightfm_warp_base_uses_predict_and_item_embeddings(fixture_data, monkeypatch):
    """Máy local không có LightFM: thay bằng lớp giả để kiểm tra đúng đường gọi của bản 1.17."""
    import sys
    import types

    calls = {}

    class FakeLightFM:
        def __init__(self, **kwargs):
            calls["init"] = kwargs

        def fit(self, matrix, epochs, num_threads, verbose):
            calls["epochs"] = epochs
            rng = np.random.default_rng(0)
            self.item_embeddings = rng.normal(size=(matrix.shape[1], 4))
            self.user_embeddings = rng.normal(size=(matrix.shape[0], 4))

        def predict(self, row, items, num_threads):
            return self.user_embeddings[row] @ self.item_embeddings[items].T

    monkeypatch.setitem(sys.modules, "lightfm", types.SimpleNamespace(LightFM=FakeLightFM))
    catalog, events, config = fixture_data
    spec = copy.deepcopy(HYBRID)
    spec["params"].update(base="lightfm_warp", base_params={
        "epochs": 40, "learning_rate": 0.01, "max_sampled": 20, "no_components": 64})
    model = _fit(events, spec, config)
    assert calls["init"] == {"learning_rate": 0.01, "max_sampled": 20, "no_components": 64,
                             "loss": "warp", "random_state": config["seed"]}
    assert calls["epochs"] == 40
    ranked = model.user_candidates("u1", 3)
    assert ranked and all(0 <= score <= 1 for _, score in ranked)
    similar = model.item_candidates(2)
    assert set(similar) == set(model.product_ids)
    assert all(item not in [other for other, _ in rows] for item, rows in similar.items())
