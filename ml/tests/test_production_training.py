"""Nhãn, split, đánh giá và train end-to-end của weighted_hybrid (LightFM-WARP + Popularity)."""

import copy
import gzip
import json
from pathlib import Path
from types import SimpleNamespace

import joblib
import numpy as np
import pandas as pd
import pytest
from scipy.sparse import csr_matrix

from furniture_recommendation.production.training import (
    ProductionModel, choose_cutoff, evaluate, label_pairs, ranking_metrics, train_and_evaluate,
)

DAY_US = 86_400 * 10**6
BASE = pd.Timestamp("2026-01-01T00:00:00Z")


def events_frame(rows):
    """rows: (user, product, event_type, value, ngày lệch so với BASE)."""
    return pd.DataFrame([
        {"event_id": f"e{i}", "user_id": user, "product_id": product, "event_type": kind,
         "value": float(value), "occurred_at": BASE + pd.Timedelta(days=day)}
        for i, (user, product, kind, value, day) in enumerate(rows)
    ])


def with_ts(frame):
    frame = frame.copy()
    frame["occurred_at"] = pd.to_datetime(frame.occurred_at, utc=True).dt.as_unit("ns")
    frame["ts"] = frame.occurred_at.astype("int64") // 1000
    return frame


def cutoff_at(day):
    return (BASE + pd.Timedelta(days=day)).value // 1000


def make_events(users=60, items=16, seed=0):
    """Hai nhóm sở thích; mỗi user có sản phẩm thích (purchase/review cao, đôi khi review lặp)
    và vài sản phẩm không thích (review thấp), rải trong 100 ngày."""
    rng = np.random.default_rng(seed)
    rows = []
    for user in range(users):
        liked = [item for item in range(items) if item % 2 == user % 2]
        disliked = [item for item in range(items) if item % 2 != user % 2]
        for item in rng.choice(liked, size=6, replace=False):
            day = float(rng.integers(0, 95)) + float(rng.integers(0, 24)) / 24
            if rng.random() < 0.4:
                rows.append((f"u{user}", f"p{item:02d}", "purchase", 1, day))
            else:
                rows.append((f"u{user}", f"p{item:02d}", "review", int(rng.integers(4, 6)), day))
                if rng.random() < 0.3:
                    rows.append((f"u{user}", f"p{item:02d}", "review", 5, day + 3))
        for item in rng.choice(disliked, size=2, replace=False):
            rows.append((f"u{user}", f"p{item:02d}", "review", int(rng.integers(1, 3)),
                         float(rng.integers(0, 99))))
    return events_frame(rows)


@pytest.fixture
def fixture_data():
    events = make_events()
    catalog = pd.DataFrame({"product_id": sorted(set(events.product_id)) + ["unused"]})
    config = {
        "seed": 7, "window_end": "2026-04-11T00:00:00Z",
        "window": {"days": 100, "max_rows": 10_000},
        "split": {"train_ratio": 0.8},
        "labels": {"half_life_days": 180, "shrinkage_lambda": 4},
        "model": {"name": "weighted_hybrid", "params": {
            "base": "lightfm_warp",
            "base_params": {"epochs": 10, "learning_rate": 0.05, "max_sampled": 10, "no_components": 8},
            "alpha_weights": {"High": 0.7, "Medium": 0.4, "Low": 0.1}, "unknown_alpha": 0.0}},
        "evaluation": {"top_k": 5, "min_user_history": 2, "min_item_users": 2, "max_users": None,
                       "min_candidate_coverage": 0, "min_ndcg": 0},
        "resources": {"max_users": 1000, "max_items": 1000, "max_nnz": 10_000},
        "serving": {"candidates_per_user": 5, "candidates_per_product": 3},
    }
    return catalog, events, config


# ---------- Nhãn ----------

def test_repeated_reviews_merge_by_exponential_decay():
    # 5 sao ở ngày 0 và 1 sao ở ngày 180: trọng số 0,5 và 1 → (2,5 + 1)/1,5.
    frame = with_ts(events_frame([
        ("u", "p", "review", 5, 0), ("u", "p", "review", 1, 180), ("u", "p", "review", 5, 400),
    ]))
    pairs, mean = label_pairs(frame, cutoff_at(200), 180, 4)
    row = pairs.iloc[0]
    assert len(pairs) == 1 and row.split == "train"
    # Review sau cutoff không đi vào rating gộp; timestamp của cặp là review đầu tiên.
    assert row.label_rating == pytest.approx(3.5 / 1.5)
    assert row.first_ts == cutoff_at(0)
    assert mean == pytest.approx(3.5 / 1.5)
    # half-life ngắn hơn → review gần đây chiếm ưu thế.
    short, _ = label_pairs(frame, cutoff_at(200), 18, 4)
    assert short.iloc[0].label_rating < 1.01


def test_shrinkage_baseline_uses_prior_pairs_and_purchase_is_positive():
    frame = with_ts(events_frame([
        ("b", "q", "review", 1, 0),      # sự kiện đầu tiên: chưa có μ → không xác định, không positive
        ("a", "p1", "review", 5, 1),     # μ trước đó = 1, chưa có lịch sử → baseline 1 → positive
        ("a", "p2", "review", 5, 2),
        ("a", "p3", "review", 4, 3),     # baseline (10 + 4·11/3)/(2 + 4) ≈ 4,11 > 4 → không positive
        ("a", "p5", "purchase", 1, 4),   # purchase trước cutoff → positive
        ("f", "g", "purchase", 1, 5),    # cặp Train nhờ purchase; review sau cutoff bị bỏ qua
        ("a", "p4", "review", 4, 12),    # Test: baseline (14 + 4·3,75)/(3 + 4) ≈ 4,14 → không positive
        ("c", "r", "review", 4, 12),     # Test, user mới: baseline = μ = 3,75 → positive
        ("d", "s", "purchase", 1, 12),   # Test purchase → positive
        ("e", "t", "review", 5, 11), ("e", "t", "review", 1, 13),  # Test dùng rating đầu tiên
        ("f", "g", "review", 1, 12),
    ]))
    pairs, mean = label_pairs(frame, cutoff_at(10), 180, 4)
    pairs = pairs.set_index(["user_id", "product_id"])
    assert mean == pytest.approx(15 / 4)
    expected_split = {("b", "q"): "train", ("a", "p1"): "train", ("a", "p3"): "train",
                      ("f", "g"): "train", ("a", "p4"): "test", ("c", "r"): "test", ("e", "t"): "test"}
    for key, split in expected_split.items():
        assert pairs.loc[key, "split"] == split
    assert not pairs.loc[("b", "q"), "positive"] and np.isnan(pairs.loc[("b", "q"), "global_mean"])
    assert pairs.loc[("a", "p1"), "baseline"] == pytest.approx(1.0)
    assert pairs.loc[("a", "p1"), "positive"]
    assert pairs.loc[("a", "p3"), "global_mean"] == pytest.approx(11 / 3)
    assert pairs.loc[("a", "p3"), "baseline"] == pytest.approx((10 + 4 * 11 / 3) / 6)
    assert not pairs.loc[("a", "p3"), "positive"]
    assert pairs.loc[("a", "p5"), "positive"] and pairs.loc[("a", "p5"), "purchase"]
    assert pairs.loc[("f", "g"), "positive"] and np.isnan(pairs.loc[("f", "g"), "label_rating"])
    assert pairs.loc[("a", "p4"), "baseline"] == pytest.approx((14 + 4 * 3.75) / 7)
    assert not pairs.loc[("a", "p4"), "positive"]
    assert pairs.loc[("c", "r"), "baseline"] == pytest.approx(3.75)
    assert pairs.loc[("c", "r"), "positive"]
    assert pairs.loc[("d", "s"), "positive"]
    assert pairs.loc[("e", "t"), "label_rating"] == 5 and pairs.loc[("e", "t"), "positive"]
    # Lambda nhỏ hơn làm baseline gần lịch sử user hơn: 4 vẫn dưới trung bình 5 của user a.
    small, _ = label_pairs(frame, cutoff_at(10), 180, 0.5)
    assert not small.set_index(["user_id", "product_id"]).loc[("a", "p3"), "positive"]


# ---------- Split ----------

def test_cutoff_keeps_equal_timestamps_on_test_side():
    pairs = pd.DataFrame({"user_id": list("abcde"), "product_id": list("vwxyz"),
                          "first_ts": [1, 2, 2, 2, 3]})
    chosen = choose_cutoff(pairs, 0.5)
    assert chosen == {"cutoff": 2, "target_position": 3}
    assert (pairs.first_ts < chosen["cutoff"]).sum() == 1
    assert choose_cutoff(pairs.iloc[:2], 0.99) == {"cutoff": 1, "target_position": 1}
    assert choose_cutoff(pairs.iloc[:1], 0.8) is None


def test_split_report_counts_pairs_not_repeated_reviews(fixture_data, tmp_path):
    pytest.importorskip("lightfm")
    catalog, events, config = fixture_data
    report = train_and_evaluate(catalog, events, config, tmp_path)
    split = report["split"]
    pairs = events.drop_duplicates(["user_id", "product_id"])
    assert split["events"]["total"] == len(pairs) < len(events)
    assert split["events"]["train"] + split["events"]["test"] == len(pairs)
    assert split["train_ratio"] == pytest.approx(split["events"]["train"] / len(pairs))
    first = events.groupby(["user_id", "product_id"]).occurred_at.min()
    cutoff = pd.Timestamp(split["cutoff"])
    assert (first < cutoff).sum() == split["events"]["train"]


# ---------- Đánh giá ----------

def _eval_model():
    products = ["a", "b", "c", "d"]
    estimator = SimpleNamespace(
        item_embeddings=np.zeros((4, 2), dtype=np.float32), user_embeddings=np.zeros((3, 2), dtype=np.float32),
        item_biases=np.array([4, 1, 3, 2], dtype=np.float32), user_biases=np.zeros(3, dtype=np.float32))
    return ProductionModel(
        "weighted_hybrid", {}, 0, products, ["u1", "u3", "w"],
        {item: i for i, item in enumerate(products)}, {"u1": 0, "u3": 1, "w": 2},
        csr_matrix(np.ones((3, 4))),
        histories={"u1": {"a", "x", "n"}, "u3": {"a", "b", "x2", "x3"}},
        positive_histories={"u1": {"a", "x"}, "u3": {"a", "b", "x2", "x3"}},
        popularity=np.array([1, 1, 1, 1], dtype=np.float64), estimator=estimator,
        alpha_weights={"Very Low": 1.0, "Low": 1.0}, unknown_alpha=0.0,
    )


def _eval_pairs():
    rows = [("u1", "a", "train", True, 1), ("u1", "x", "train", True, 1), ("u1", "n", "train", False, 1),
            ("u1", "b", "test", True, 5), ("u1", "z", "test", True, 5), ("u1", "c", "test", False, 5),
            ("u2", "c", "test", True, 5),
            ("u3", "c", "test", True, 6), ("u3", "d", "test", True, 7)]
    return pd.DataFrame(rows, columns=["user_id", "product_id", "split", "positive", "first_ts"])


def test_evaluation_eligibility_coverage_and_metrics():
    model, pairs = _eval_model(), _eval_pairs()
    evaluation = {"top_k": 3, "min_user_history": 1, "max_users": None}
    result = evaluate(model, pairs, evaluation, 0)
    # u1: Top-3 c, d, b (loại known a) → hit ở hạng 3; u3: c, d → hai hit đầu.
    assert model.recommend("u1", 3) == ["c", "d", "b"]
    assert result["users"] == 2
    assert result["precision"] == pytest.approx((1 / 3 + 2 / 3) / 2)
    assert result["recall"] == pytest.approx(1.0)
    assert result["hit_rate"] == 1.0
    assert result["ndcg"] == pytest.approx((0.5 + 1.0) / 2)
    assert result["mrr"] == pytest.approx((1 / 3 + 1) / 2)
    assert result["coverage"] == {
        "positive_test_users": 3, "eligible_users": 2, "user_eligibility_coverage": 2 / 3,
        "positive_test_targets_total": 5, "positive_test_targets_ineligible_user": 1,
        "positive_test_targets_eligible_user": 4, "positive_test_targets_not_candidate": 1,
        "positive_test_targets_in_candidate": 3, "test_target_eligibility_coverage": 4 / 5,
        "candidate_coverage_eligible": 3 / 4, "candidate_coverage_overall": 3 / 5,
        "evaluation_users_before_sampling": 2, "evaluation_users": 2, "users_removed_by_sampling": 0,
        "evaluation_targets": 3,
    }
    buckets = result["history_buckets"]
    assert buckets["Very Low"]["users"] == 1 and buckets["Very Low"]["ndcg"] == pytest.approx(0.5)
    assert buckets["Low"]["users"] == 1 and buckets["Low"]["ndcg"] == pytest.approx(1.0)
    assert buckets["High"] == {"users": 0, "precision": None, "recall": None, "hit_rate": None,
                               "ndcg": None, "mrr": None}


def test_eligibility_counts_train_positives_inside_candidates_only():
    model, pairs = _eval_model(), _eval_pairs()
    # u1 có 2 positive Train nhưng chỉ "a" thuộc candidate → không đủ min_user_history = 2.
    result = evaluate(model, pairs, {"top_k": 3, "min_user_history": 2, "max_users": None}, 0)
    assert result["coverage"]["eligible_users"] == 1
    assert result["users"] == 1 and result["ndcg"] == pytest.approx(1.0)


def test_sampling_is_deterministic_and_counts_selected_targets_only():
    model, pairs = _eval_model(), _eval_pairs()
    first = evaluate(model, pairs, {"top_k": 3, "min_user_history": 1, "max_users": 1}, 5)
    again = evaluate(model, pairs, {"top_k": 3, "min_user_history": 1, "max_users": 1}, 5)
    assert first == again
    assert first["users"] == 1
    assert first["coverage"]["evaluation_users_before_sampling"] == 2
    assert first["coverage"]["users_removed_by_sampling"] == 1
    assert first["coverage"]["evaluation_targets"] in (1, 2)


def test_ndcg_uses_actual_rank_unique_targets_and_short_precision():
    result = ranking_metrics(["a", "b", "b"], {"b"}, 2)
    assert result["ndcg"] == pytest.approx(1 / np.log2(3))
    assert result["mrr"] == 0.5
    assert result["recall"] == 1
    assert result["hit_rate"] == 1
    assert ranking_metrics(["b", "b"], {"b", "c"}, 3)["precision"] == pytest.approx(1 / 3)
    with pytest.raises(ValueError):
        ranking_metrics([], set(), 2)


# ---------- Train end-to-end (LightFM thật) ----------

def test_train_reload_candidates_and_deterministic_rerun(fixture_data, tmp_path):
    pytest.importorskip("lightfm")
    from furniture_recommendation.production.runner import validate_candidates

    catalog, events, config = fixture_data
    original = copy.deepcopy(config)
    report = train_and_evaluate(catalog, events, config, tmp_path / "first")
    assert config == original
    assert report["quality"] == "eligible" and report["reason"] is None
    assert report["primary_metric"] == "ndcg_at_5"
    metrics = report["metrics"]
    assert metrics["users"] == metrics["coverage"]["evaluation_users"] > 0
    assert all(0 <= metrics[name] <= 1 for name in ("precision", "recall", "hit_rate", "ndcg", "mrr"))
    model = joblib.load(tmp_path / "first" / "model.joblib")
    assert model.name == "weighted_hybrid" and model.base_name == "lightfm_warp"
    assert model.estimator.no_components == 8 and model.estimator.loss == "warp"
    assert "unused" not in model.product_ids
    for user in model.user_ids[:5]:
        ranked = model.recommend(user, 5)
        assert len(ranked) == len(set(ranked)) <= 5
        assert not set(ranked) & model.histories[user]
    serving = report["serving"]
    assert serving["fit_pairs"] == len(events.drop_duplicates(["user_id", "product_id"]))
    path = tmp_path / "first" / serving["candidates"]
    validate_candidates(path, set(catalog.product_id))
    data = json.loads(gzip.decompress(path.read_bytes()))
    assert data["schema_version"] == 1 and data["score_range"] == [0, 1]
    assert data["model"] == "weighted_hybrid" and data["base_model"] == "lightfm_warp"
    full = joblib.load(tmp_path / "first" / "serving-model.joblib")
    for user, rows in data["users"].items():
        scores = [score for _, score in rows]
        assert len(rows) <= 5 and scores == sorted(scores, reverse=True)
        # Ứng viên loại mọi sản phẩm user đã tương tác trong toàn cửa sổ.
        assert not {item for item, _ in rows} & full.histories[user]
    assert all(len(rows) <= 3 for rows in data["products"].values())
    second = train_and_evaluate(catalog, events.sample(frac=1, random_state=3), config, tmp_path / "second")
    assert second == report
    assert (tmp_path / "second" / serving["candidates"]).read_bytes() == path.read_bytes()
    assert json.loads((tmp_path / "first" / "training-report.json").read_text(encoding="utf-8")) == report


def test_events_after_cutoff_do_not_change_fit(fixture_data, tmp_path):
    pytest.importorskip("lightfm")
    catalog, events, config = fixture_data
    base = train_and_evaluate(catalog, events, config, tmp_path / "base")
    cutoff = pd.Timestamp(base["split"]["cutoff"])
    altered = events.copy()
    late = altered.occurred_at >= cutoff
    altered.loc[late & altered.event_type.eq("review"), "value"] = 1.0
    changed = train_and_evaluate(catalog, altered, config, tmp_path / "changed")
    assert changed["split"] == base["split"]
    first = joblib.load(tmp_path / "base" / "model.joblib")
    second = joblib.load(tmp_path / "changed" / "model.joblib")
    assert first.product_ids == second.product_ids
    assert first.histories == second.histories
    assert first.positive_histories == second.positive_histories
    assert (first.user_item != second.user_item).nnz == 0
    assert changed["metrics"]["coverage"]["positive_test_targets_total"] < \
        base["metrics"]["coverage"]["positive_test_targets_total"]


def test_thresholds_reject_without_candidates(fixture_data, tmp_path):
    pytest.importorskip("lightfm")
    catalog, events, config = fixture_data
    config["evaluation"]["min_ndcg"] = 1
    report = train_and_evaluate(catalog, events, config, tmp_path / "ndcg")
    assert report["quality"] == "rejected" and report["reason"] == "ndcg_below_threshold"
    assert report["serving"] is None and report["artifact"] == "model.joblib"
    assert not (tmp_path / "ndcg" / "candidates.json.gz").exists()
    # Sản phẩm mới chỉ xuất hiện sau cutoff → target ngoài candidate.
    rare = events_frame([(f"u{user}", "rare", "purchase", 1, 99.5) for user in range(3)])
    rare["event_id"] = "rare-" + rare.event_id
    events = pd.concat([events, rare], ignore_index=True)
    catalog = pd.concat([catalog, pd.DataFrame({"product_id": ["rare"]})], ignore_index=True)
    config["evaluation"].update(min_ndcg=0, min_candidate_coverage=1)
    report = train_and_evaluate(catalog, events, config, tmp_path / "coverage")
    assert report["metrics"]["coverage"]["positive_test_targets_not_candidate"] >= 1
    assert report["metrics"]["coverage"]["candidate_coverage_eligible"] < 1
    assert report["quality"] == "rejected" and report["reason"] == "candidate_coverage_below_threshold"


def test_window_without_events_is_insufficient(fixture_data, tmp_path):
    catalog, events, config = fixture_data
    config["window_end"] = "2027-02-11T00:00:00Z"
    result = train_and_evaluate(catalog, events, config, tmp_path)
    assert result["quality"] == "insufficient_data" and result["reason"] == "empty_temporal_split"
    assert result["artifact"] is None


def test_all_test_targets_low_rated_gives_insufficient_data(tmp_path):
    pytest.importorskip("lightfm")
    rows = [(f"u{u}", f"p{i}", "purchase", 1, u % 5 + i * 0.1) for u in range(8) for i in range(4)]
    rows += [(f"u{u}", "late", "review", 1, 50) for u in range(8)]
    events = events_frame(rows)
    catalog = pd.DataFrame({"product_id": [f"p{i}" for i in range(4)] + ["late"]})
    # Cutoff rơi đúng vào review "late" (vị trí 33/40): Train là 32 purchase, Test là 8 review 1 sao.
    config = {"window_end": "2026-03-01T00:00:00Z", "window": {"days": 60}, "split": {"train_ratio": 0.81},
              "evaluation": {"top_k": 2, "min_user_history": 1, "min_item_users": 1},
              "model": {"name": "weighted_hybrid", "params": {"base_params": {"epochs": 2, "no_components": 4}}}}
    report = train_and_evaluate(catalog, events, config, tmp_path)
    assert report["split"]["events"]["test"] == 8
    assert report["labels"]["test_positive"] == 0
    assert report["quality"] == "insufficient_data" and report["reason"] == "no_eligible_test_users"
    assert report["metrics"]["ndcg"] is None and report["serving"] is None


# ---------- Kiểm tra đầu vào ----------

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


def test_unknown_events_and_other_models_fail(fixture_data, tmp_path):
    catalog, events, config = fixture_data
    unknown = events.copy()
    unknown.loc[0, "event_type"] = "click"
    with pytest.raises(ValueError, match="event_type"):
        train_and_evaluate(catalog, unknown, config, tmp_path)
    for model in [{"name": "als", "params": {}},
                  {"name": "weighted_hybrid", "params": {"base": "als"}}]:
        config["model"] = model
        with pytest.raises(ValueError, match="model"):
            train_and_evaluate(catalog, events, config, tmp_path)


@pytest.mark.parametrize("value", [float("nan"), float("inf"), -1])
def test_invalid_values_fail(fixture_data, tmp_path, value):
    catalog, events, config = fixture_data
    events.loc[0, "value"] = value
    with pytest.raises(ValueError):
        train_and_evaluate(catalog, events, config, tmp_path)


# ---------- Runner ----------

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
    pytest.importorskip("lightfm")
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
    assert {"training/model.joblib", "training/training-report.json", "training/serving-model.joblib",
            "training/candidates.json.gz", "snapshot/snapshot-manifest.json", "run-config.json"} <= paths
    for entry in manifest["files"]:
        path = tmp_path / "fixture-first" / entry["path"]
        assert runner.checksum(path) == entry["sha256"]
        assert path.stat().st_size == entry["size"]
    assert json.loads((tmp_path / "fixture-first" / "manifest.json").read_text(encoding="utf-8")) == manifest
    pointer = runner.latest_pointer("recommendation/runs/fixture-first", manifest)
    assert pointer["users"] == manifest["result"]["serving"]["users"] > 0
    monkeypatch.setattr(data, "extract_snapshot", forbidden)
    replay = runner.run(config, "fixture-replay", window_end, tmp_path,
                        snapshot_dir=tmp_path / "fixture-first" / "snapshot", local_only=True)
    assert replay["result"] == manifest["result"]
