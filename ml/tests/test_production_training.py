"""Fixture nhỏ kiểm tra temporal leakage, artifact và công bố run an toàn."""

import copy
import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import pytest

from furniture_recommendation.production.training import ranking_metrics, train_and_evaluate


@pytest.fixture
def fixture_data():
    catalog = pd.DataFrame({"product_id": ["a", "b", "c", "d", "future", "low"]})
    events = [
        ("u1", "a", 1), ("u2", "b", 1), ("u3", "c", 1),
        ("u3", "d", 2), ("u4", "b", 2), ("u4", "c", 2),
        ("u1", "b", 6), ("u2", "c", 6),
        ("u1", "c", 8), ("u2", "d", 8), ("cold", "future", 8),
    ]
    interactions = pd.DataFrame([
        {"event_id": str(i), "user_id": user, "product_id": item,
         "event_type": "purchase", "value": 1.0,
         "occurred_at": pd.Timestamp("2026-01-01T00:00:00Z") + pd.Timedelta(days=day)}
        for i, (user, item, day) in enumerate(events)
    ])
    config = {
        "seed": 7, "window_end": "2026-01-11T00:00:00Z",
        "window": {"days": 10, "max_rows": 100},
        "split": {"validation_ratio": 0.2, "test_ratio": 0.2},
        "model": {"name": "popularity", "params": {}},
        "evaluation": {"ks": [1, 2], "min_user_history": 1, "min_item_users": 1,
                       "min_candidate_coverage": 0, "min_ndcg": 0, "positive_rating_min": 4},
        "resources": {"max_users": 100, "max_items": 100, "max_nnz": 100},
    }
    return catalog, interactions, config


@pytest.mark.parametrize("name", ["popularity", "item_cf"])
def test_train_reload_and_deterministic_resume(fixture_data, tmp_path, name):
    catalog, events, config = fixture_data
    config["model"]["name"] = name
    original = copy.deepcopy(config)
    report = train_and_evaluate(catalog, events, config, tmp_path / "first")
    resumed = joblib.load(tmp_path / "first" / "model.joblib")
    assert report["quality"] == "eligible"
    assert report["selected_config"] == config["model"]
    assert config == original
    assert resumed.product_ids == ["a", "b", "c", "d"]
    assert resumed.histories["u1"] == {"a", "b"}
    recommendations = resumed.recommend("u1", 10)
    assert recommendations == ["c", "d"]
    assert len(recommendations) == len(set(recommendations))
    assert resumed.recommend("u1", 10, history_items=["c"]) == ["d"]
    if name == "item_cf":
        assert resumed.item_user.shape == (4, 4)
    second = train_and_evaluate(catalog, events.sample(frac=1, random_state=3), config, tmp_path / "second")
    assert second == report
    assert joblib.load(tmp_path / "second" / "model.joblib").recommend("u1", 10) == recommendations
    assert json.loads((tmp_path / "first" / "training-report.json").read_text(encoding="utf-8")) == report
    assert report["metrics"]["candidate_coverage"] == pytest.approx(2 / 3)
    assert report["metrics"]["all"]["users"] == 3
    assert report["metrics"]["warm"]["users"] == 2


@pytest.mark.parametrize("name", ["als", "bpr"])
def test_implicit_runtime_save_load_smoke(fixture_data, tmp_path, name):
    pytest.importorskip("implicit")
    catalog, events, config = fixture_data
    config["model"] = {"name": name, "params": {"factors": 4, "iterations": 2}}
    report = train_and_evaluate(catalog, events, config, tmp_path)
    model = joblib.load(tmp_path / "model.joblib")
    assert report["quality"] == "eligible"
    assert model.name == name
    assert set(model.product_ids) == {"a", "b", "c", "d"}
    assert np.isfinite(model.estimator.user_factors).all()
    assert np.isfinite(model.estimator.item_factors).all()
    for user in ["u1", "u2", "cold"]:
        recommendations = model.recommend(user, 10)
        assert recommendations
        assert len(recommendations) == len(set(recommendations))
        assert set(recommendations) <= set(model.product_ids)
        assert not set(recommendations) & model.histories.get(user, set())
    for evaluation in [report["validation"][0]["metrics"], report["metrics"]]:
        assert np.isfinite(evaluation["candidate_coverage"])
        for cohort in ["all", "warm"]:
            assert evaluation[cohort]["users"] > 0
            for metrics in evaluation[cohort]["metrics"].values():
                assert all(np.isfinite(value) and 0 <= value <= 1 for value in metrics.values())


def test_global_cutoffs_and_future_targets_do_not_change_fit(fixture_data, tmp_path):
    catalog, events, config = fixture_data
    base = train_and_evaluate(catalog, events, config, tmp_path / "base")
    altered = events.copy()
    altered.loc[altered.occurred_at >= pd.Timestamp("2026-01-09T00:00:00Z"), "product_id"] = "future"
    changed = train_and_evaluate(catalog, altered, config, tmp_path / "changed")
    assert changed["validation"] == base["validation"]
    assert changed["selected_config"] == base["selected_config"]
    assert changed["split"]["validation_start"] == "2026-01-07T00:00:00+00:00"
    assert changed["split"]["test_start"] == "2026-01-09T00:00:00+00:00"
    first = joblib.load(tmp_path / "base" / "model.joblib")
    second = joblib.load(tmp_path / "changed" / "model.joblib")
    assert first.product_ids == second.product_ids
    assert first.histories == second.histories
    assert (first.user_item != second.user_item).nnz == 0
    assert first.recommend("u1") == second.recommend("u1")
    config["window_end"] = "2026-02-11T00:00:00Z"
    assert train_and_evaluate(catalog, events, config, tmp_path / "stale")["quality"] == "insufficient_data"


def test_ndcg_uses_actual_rank_unique_targets_and_short_precision():
    result = ranking_metrics(["a", "b", "b"], {"b"}, 2)
    assert result["ndcg"] == pytest.approx(1 / np.log2(3))
    assert result["mrr"] == 0.5
    assert result["recall"] == 1
    assert result["hit_rate"] == 1
    assert ranking_metrics(["b", "b"], {"b", "c"}, 3)["precision"] == pytest.approx(1 / 3)
    with pytest.raises(ValueError):
        ranking_metrics([], set(), 2)


def test_no_novel_targets_returns_insufficient_not_zero(fixture_data, tmp_path):
    catalog, events, config = fixture_data
    events.loc[events.occurred_at >= pd.Timestamp("2026-01-09T00:00:00Z"), "event_type"] = "review"
    report = train_and_evaluate(catalog, events, config, tmp_path)
    assert report["quality"] == "insufficient_data"
    assert report["reason"] == "no_test_targets_or_warm_users"
    assert report["metrics"]["all"]["metrics"]["2"]["ndcg"] is None
    assert report["metrics"]["candidate_coverage"] is None


@pytest.mark.parametrize("name", ["popularity", "item_cf"])
def test_low_review_only_excludes_not_positive(fixture_data, tmp_path, name):
    catalog, events, config = fixture_data
    config["model"]["name"] = name
    low = events.iloc[[0]].copy()
    low["event_id"], low["product_id"], low["event_type"], low["value"] = "low", "low", "review", 1.0
    four = low.copy()
    four["event_id"], four["product_id"], four["value"] = "four", "d", 4.0
    events = pd.concat([events, low, four], ignore_index=True)
    train_and_evaluate(catalog, events, config, tmp_path / "four")
    model = joblib.load(tmp_path / "four" / "model.joblib")
    assert "low" not in model.product_ids
    assert {"low", "d"} <= model.histories["u1"]
    assert model.user_item[model.user_to_row["u1"], model.item_to_col["d"]] == 1
    assert "d" not in model.recommend("u1")
    config["evaluation"]["positive_rating_min"] = 5
    train_and_evaluate(catalog, events, config, tmp_path / "five")
    model = joblib.load(tmp_path / "five" / "model.joblib")
    assert model.user_item[model.user_to_row["u1"], model.item_to_col["d"]] == 0
    assert "d" not in model.recommend("u1")


def test_warm_history_counts_positives_before_candidate_filter(fixture_data):
    from furniture_recommendation.production.training import _evaluate, _fit

    _, events, config = fixture_data
    config["evaluation"].update(min_user_history=2, min_item_users=2)
    train = events[events.occurred_at < pd.Timestamp("2026-01-07T00:00:00Z")].copy()
    additions = []
    for index, (user, item, event_type, value) in enumerate([
        ("u1", "b", "purchase", 1),
        ("u2", "a", "review", 1),
        ("u2", "d", "review", 2),
        ("u2", "low", "review", 3),
        ("u2", "b", "purchase", 1),
    ]):
        additions.append({"event_id": f"history-{index}", "user_id": user,
                          "product_id": item, "event_type": event_type, "value": value,
                          "occurred_at": pd.Timestamp("2026-01-03T00:00:00Z")})
    model = _fit(pd.concat([train, pd.DataFrame(additions)], ignore_index=True), config["model"], config)
    assert model.product_ids == ["b", "c"]
    assert model.positive_histories["u1"] == {"a", "b"}
    assert model.positive_histories["u2"] == {"b"}
    assert model.histories["u2"] == {"a", "b", "d", "low"}
    targets = events[events.occurred_at.eq(pd.Timestamp("2026-01-07T00:00:00Z"))].copy()
    targets["product_id"] = "c"
    metrics = _evaluate(model, targets, config["evaluation"], config["seed"])
    assert metrics["all"]["users"] == 2
    assert metrics["warm"]["users"] == 1
    assert metrics["warm_user_rate"] == 0.5
    assert model.recommend("u2", 10) == ["c"]


def test_thresholds_fixed_mode_and_validation_search(fixture_data, tmp_path):
    catalog, events, config = fixture_data
    config["search"] = [{"name": "als", "params": {}}]
    config["evaluation"]["min_ndcg"] = 1
    rejected = train_and_evaluate(catalog, events, config, tmp_path / "fixed")
    assert rejected["quality"] == "rejected"
    assert len(rejected["validation"]) == 1
    assert rejected["selected_config"]["name"] == "popularity"
    config["mode"] = "search"
    config["search"] = [{"name": name, "params": {}} for name in ["popularity", "item_cf"]]
    report = train_and_evaluate(catalog, events, config, tmp_path / "search")
    scores = [entry["metrics"]["all"]["metrics"]["2"]["ndcg"] for entry in report["validation"]]
    assert report["selected_config"] == config["search"][int(np.argmax(scores))]
    config["evaluation"]["min_candidate_coverage"] = 1
    report = train_and_evaluate(catalog, events, config, tmp_path / "coverage")
    assert report["quality"] == "insufficient_data"
    assert report["reason"] == "candidate_coverage_below_threshold"


@pytest.mark.parametrize("key", ["max_users", "max_items", "max_nnz"])
def test_resource_guards(fixture_data, tmp_path, key):
    catalog, events, config = fixture_data
    config["resources"][key] = 1
    with pytest.raises(ValueError, match="RESOURCE_LIMIT"):
        train_and_evaluate(catalog, events, config, tmp_path)


def test_row_cap_precedes_input_processing(fixture_data, tmp_path):
    catalog, events, config = fixture_data
    config["window"]["max_rows"] = 1
    with pytest.raises(ValueError, match="RESOURCE_LIMIT: max_rows"):
        train_and_evaluate(catalog, events.drop(columns="user_id"), config, tmp_path)


def test_candidate_support_uses_fit_only(fixture_data, tmp_path):
    catalog, events, config = fixture_data
    config["evaluation"]["min_item_users"] = 2
    report = train_and_evaluate(catalog, events, config, tmp_path)
    assert report["validation"][0]["metrics"]["candidate_coverage"] == 1
    model = joblib.load(tmp_path / "model.joblib")
    assert model.product_ids == ["b", "c"]
    assert "d" not in model.product_ids
    assert report["metrics"]["candidate_coverage"] == pytest.approx(1 / 3)


def test_seen_only_targets_are_insufficient(fixture_data, tmp_path):
    catalog, events, config = fixture_data
    events = events[events.user_id.ne("cold")].copy()
    mask = events.occurred_at >= pd.Timestamp("2026-01-09T00:00:00Z")
    events.loc[mask, "product_id"] = events.loc[mask, "user_id"].map({"u1": "a", "u2": "b"})
    result = train_and_evaluate(catalog, events, config, tmp_path)
    assert result["reason"] == "no_test_targets_or_warm_users"
    assert result["metrics"]["target_count"] == 0


def test_unknown_events_and_nonpositive_alpha_fail(fixture_data, tmp_path):
    catalog, events, config = fixture_data
    unknown = events.copy()
    unknown.loc[0, "event_type"] = "click"
    with pytest.raises(ValueError, match="event_type"):
        train_and_evaluate(catalog, unknown, config, tmp_path)
    config["model"] = {"name": "als", "params": {"alpha": 0}}
    with pytest.raises(ValueError, match="alpha"):
        train_and_evaluate(catalog, events, config, tmp_path)


@pytest.mark.parametrize("value", [float("nan"), float("inf"), -1])
def test_invalid_values_fail(fixture_data, tmp_path, value):
    catalog, events, config = fixture_data
    events.loc[0, "value"] = value
    with pytest.raises(ValueError):
        train_and_evaluate(catalog, events, config, tmp_path)


def test_runner_snapshot_replay_rejects_corruption_and_window(tmp_path):
    from furniture_recommendation.production.runner import reuse_snapshot, seal_snapshot, snapshot_signature, parse_window_end

    source = tmp_path / "source"
    source.mkdir()
    for name in ("catalog.parquet", "interactions.parquet", "source-manifest.json"):
        (source / name).write_bytes(b"fixture")
    config = {"source": {"cohort": "native"}, "window": {"days": 10}}
    signature = snapshot_signature(config, parse_window_end("2026-01-11T00:00:00Z"))
    seal_snapshot(source, signature)
    reuse_snapshot(source, tmp_path / "valid", signature)
    assert (tmp_path / "valid" / "catalog.parquet").read_bytes() == b"fixture"
    other = snapshot_signature(config, parse_window_end("2026-01-12T00:00:00Z"))
    with pytest.raises(ValueError, match="cửa sổ"):
        reuse_snapshot(source, tmp_path / "mismatched", other)
    (source / "interactions.parquet").write_bytes(b"corrupt")
    with pytest.raises(ValueError, match="checksum"):
        reuse_snapshot(source, tmp_path / "corrupt", signature)
    assert not (tmp_path / "corrupt").exists()


@pytest.mark.parametrize("failure", [None, "upload", "checksum"])
def test_runner_publishes_manifest_last_only_on_success(tmp_path, failure):
    from furniture_recommendation.production.runner import checksum, publish

    files = []
    for name in ["model.joblib", "training-report.json"]:
        path = tmp_path / name
        path.write_bytes(b"fixture")
        files.append({"path": name, "sha256": checksum(path), "size": path.stat().st_size})
    manifest = {"run_id": "fixture-run", "files": files}

    class FakeS3:
        def __init__(self):
            self.calls = []
            self.objects = {}

        def put_object(self, **kwargs):
            self.calls.append(("put", kwargs["Key"]))
            assert kwargs["IfNoneMatch"] == "*"

        def upload_file(self, filename, bucket, key, ExtraArgs):
            self.calls.append(("upload", key))
            if failure == "upload":
                raise RuntimeError("upload failed")
            self.objects[key] = {"ContentLength": Path(filename).stat().st_size,
                                 "Metadata": ExtraArgs["Metadata"]}

        def head_object(self, **kwargs):
            self.calls.append(("head", kwargs["Key"]))
            if failure == "checksum":
                return {"ContentLength": 0, "Metadata": {}}
            return self.objects[kwargs["Key"]]

    s3 = FakeS3()
    if failure:
        with pytest.raises(RuntimeError):
            publish(tmp_path, manifest, "s3://example-bucket/recommendation", "ap-southeast-1", s3)
        assert not any(key.endswith("/manifest.json") for _, key in s3.calls)
    else:
        publish(tmp_path, manifest, "s3://example-bucket/recommendation", "ap-southeast-1", s3)
        assert s3.calls[-1] == ("put", "recommendation/runs/fixture-run/manifest.json")
        assert [kind for kind, _ in s3.calls] == ["put", "upload", "head", "upload", "head", "put"]


def test_runner_local_only_real_training_and_snapshot_resume(fixture_data, tmp_path, monkeypatch):
    from furniture_recommendation.production import data, runner

    catalog, events, config = fixture_data
    window_end = runner.parse_window_end(config.pop("window_end"))
    config["source"] = {
        "secret_arn": "arn:aws:secretsmanager:ap-southeast-1:123456789012:secret:fixture",
        "region": "ap-southeast-1", "timezone": "UTC", "sslrootcert": "/fixture/ca.pem",
    }
    config["output_uri"] = "s3://example-bucket/recommendation"

    def extract(config, window_end, directory):
        # Như extract_snapshot thật: config phải còn qua validate_config (hồi quy lỗi thêm run_id).
        from furniture_recommendation.production.config import validate_config
        validate_config(config)
        directory.mkdir(parents=True)
        catalog.to_parquet(directory / "catalog.parquet", index=False)
        events.to_parquet(directory / "interactions.parquet", index=False)
        runner.write_json(directory / "source-manifest.json", {"fixture": True})

    def forbidden(*args, **kwargs):
        pytest.fail("Không được gọi AWS/extract khi replay local")

    monkeypatch.setattr(data, "extract_snapshot", extract)
    monkeypatch.setattr(runner, "publish", forbidden)
    manifest = runner.run(config, "fixture-first", window_end, tmp_path, local_only=True)
    assert manifest["status"] == "complete"
    assert manifest["quality"] == "eligible"
    paths = {entry["path"] for entry in manifest["files"]}
    assert {"training/model.joblib", "training/training-report.json", "snapshot/snapshot-manifest.json", "run-config.json"} <= paths
    for entry in manifest["files"]:
        path = tmp_path / "fixture-first" / entry["path"]
        assert runner.checksum(path) == entry["sha256"]
        assert path.stat().st_size == entry["size"]
    assert json.loads((tmp_path / "fixture-first" / "manifest.json").read_text(encoding="utf-8")) == manifest
    monkeypatch.setattr(data, "extract_snapshot", forbidden)
    replay = runner.run(config, "fixture-replay", window_end, tmp_path,
                        snapshot_dir=tmp_path / "fixture-first" / "snapshot", local_only=True)
    assert replay["result"] == manifest["result"]
    model = joblib.load(tmp_path / "fixture-replay" / "training" / "model.joblib")
    assert model.recommend("u1", 2) == ["c", "d"]
