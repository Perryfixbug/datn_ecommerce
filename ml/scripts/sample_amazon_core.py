"""Lấy mẫu lõi Amazon Home & Kitchen để import: cỡ mẫu theo công thức, không thử nhiều mức N.

Luồng (một lượt đọc dữ liệu):
1. Đọc review 5-core (reviewerID, asin, overall, unixReviewTime) và metadata của các ASIN có review.
2. Lọc sản phẩm như importer: có tên, giá USD đọc được, thuộc phạm vi danh mục (furniture hoặc extended).
3. k-core trên đồ thị user–item: user ≥ min_user_items sản phẩm, item ≥ min_item_users user, lặp đến ổn định.
4. Gán nhãn và split bằng chính code pipeline (choose_cutoff, label_pairs) để số liệu khớp model.
5. Đo d_u, d_i, tỷ lệ user đủ điều kiện r; cỡ mẫu n = z²·p(1−p)/e².
6. Giải tỷ lệ lấy mẫu user f nhỏ nhất sao cho số user đủ điều kiện kỳ vọng sau lấy mẫu ≥ n
   (mô hình thinning nhị thức trên support của từng sản phẩm), rồi lấy mẫu phân tầng theo bucket.
7. Ghi asins.json, reviewers.json, titles-en.json, stats.json.

Nguồn đọc được là S3 URI (boto3) hoặc đường dẫn local (để chạy thử).
"""

from __future__ import annotations

import argparse
import gzip
import html
import io
import json
import math
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit

import numpy as np
import pandas as pd

from furniture_recommendation.production.training import (
    HISTORY_BUCKETS, choose_cutoff, history_bucket, label_pairs,
)

US_PER_SECOND = 1_000_000
EXTENDED_SEGMENTS = {"furniture", "home décor", "home decor", "bedding", "storage & organization"}
ASIN_PATTERN = re.compile(r'"asin"\s*:\s*"([A-Za-z0-9]{10})"')


def local_copy(source: str) -> str:
    """S3 URI → tải về ổ đĩa job (luồng S3 tự đóng ở EOF làm TextIOWrapper lỗi); local giữ nguyên."""
    if not source.startswith("s3://"):
        return source
    import os
    import tempfile

    import boto3

    parts = urlsplit(source)
    # SAMPLE_TMP trỏ vào volume của job (/opt/ml/processing/...), đủ chỗ cho ~19 GB.
    folder = Path(os.environ.get("SAMPLE_TMP", tempfile.gettempdir()))
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / Path(parts.path).name
    if not target.exists():
        print(f"[s3] tải {source}", flush=True)
        boto3.client("s3").download_file(parts.netloc, parts.path.lstrip("/"), str(target))
    return str(target)


def open_lines(source: str):
    """Đọc từng dòng UTF-8 từ file (S3 được tải về trước), tự giải nén .gz."""
    path = Path(local_copy(source))
    return gzip.open(path, "rt", encoding="utf-8") if path.suffix == ".gz" else path.open(encoding="utf-8")


def clean_text(value) -> str:
    """Bản Python của cleanText trong importer: bỏ HTML, giải mã entity, gộp khoảng trắng."""
    parts = value if isinstance(value, list) else [value]
    out = []
    for part in parts:
        if isinstance(part, list):
            out.append(clean_text(part))
            continue
        if not isinstance(part, (str, int, float)):
            continue
        text = re.sub(r"<(script|style)[\s\S]*?</\1>", " ", str(part), flags=re.I)
        text = re.sub(r"<[^>]*>", " ", text)
        text = re.sub(r"\s+", " ", html.unescape(text)).strip()
        if text:
            out.append(text)
    return " ".join(out).strip()


def parse_usd_price(value) -> float | None:
    """Giống parseUsdPrice của importer: mức thấp nhất trong chuỗi giá, bỏ chuỗi rác dài."""
    raw = clean_text(value)
    if not raw or len(raw) > 40:
        return None
    matches = re.findall(r"\$\s*(\d{1,3}(?:,\d{3})*|\d+)(\.\d{1,2})?", raw)
    if not matches:
        matches = re.findall(r"^(\d+)(\.\d{1,2})?$", raw)
    amounts = [float(whole.replace(",", "") + (fraction or "")) for whole, fraction in matches]
    amounts = [amount for amount in amounts if math.isfinite(amount) and amount > 0]
    return min(amounts) if amounts else None


def category_segments(record: dict) -> list[str]:
    raw = record.get("category") or record.get("categories") or record.get("main_cat")
    flat: list = []

    def walk(item):
        if isinstance(item, list):
            for child in item:
                walk(child)
        elif isinstance(item, (str, int, float)):
            flat.append(item)

    walk(raw)
    return [segment.strip() for item in flat for segment in re.split(r"[>/|]", clean_text(item)) if segment.strip()]


def in_scope(segments: list[str], scope: str) -> bool:
    lowered = {segment.lower() for segment in segments}
    if scope == "furniture":
        return "furniture" in lowered
    return bool(lowered & EXTENDED_SEGMENTS)


def read_reviews(source: str) -> pd.DataFrame:
    rows = []
    with open_lines(source) as handle:
        for number, line in enumerate(handle, 1):
            if not line.strip():
                continue
            record = json.loads(line)
            asin, user = record.get("asin"), record.get("reviewerID")
            rating, ts = record.get("overall"), record.get("unixReviewTime")
            if not asin or not user or not isinstance(ts, int) or ts <= 0:
                continue
            try:
                rating = float(rating)
            except (TypeError, ValueError):
                continue
            if rating not in (1.0, 2.0, 3.0, 4.0, 5.0):
                continue
            rows.append((str(user), str(asin).upper(), rating, ts))
            if number % 1_000_000 == 0:
                print(f"[reviews] {number:,} dòng", flush=True)
    frame = pd.DataFrame(rows, columns=["user_id", "product_id", "value", "unix"])
    return frame.drop_duplicates()


def read_metadata(source: str, wanted: set[str]) -> pd.DataFrame:
    rows, seen = [], set()
    with open_lines(source) as handle:
        for number, line in enumerate(handle, 1):
            # Trường "asin" có thể nằm sau mô tả dài; tìm trên cả dòng (job đầu chỉ khớp 68k/189k).
            match = ASIN_PATTERN.search(line)
            if not match or match.group(1).upper() not in wanted or match.group(1).upper() in seen:
                continue
            record = json.loads(line)
            asin = str(record.get("asin", "")).upper()
            seen.add(asin)
            title = clean_text(record.get("title"))[:200]
            rows.append({"asin": asin, "title": title, "price": parse_usd_price(record.get("price")),
                         "segments": category_segments(record)})
            if number % 200_000 == 0:
                print(f"[metadata] {number:,} dòng, giữ {len(rows):,}", flush=True)
    return pd.DataFrame(rows)


def k_core(pairs: pd.DataFrame, min_user_items: int, min_item_users: int) -> pd.DataFrame:
    """Lặp bỏ user < min_user_items và item < min_item_users trên cặp user–item duy nhất."""
    core = pairs[["user_id", "product_id"]].drop_duplicates()
    while True:
        items = core.groupby("product_id").user_id.transform("nunique")
        users = core.groupby("user_id").product_id.transform("nunique")
        keep = items.ge(min_item_users) & users.ge(min_user_items)
        if keep.all():
            return core
        core = core[keep]


def eligibility(pairs: pd.DataFrame, min_item_users: int, min_user_history: int):
    """Candidate từ positive Train; user đủ điều kiện như evaluate() của pipeline."""
    train_pos = pairs[pairs.split.eq("train") & pairs.positive]
    support = train_pos.groupby("product_id").user_id.nunique()
    candidates = set(support[support.ge(min_item_users)].index)
    in_cand = train_pos[train_pos.product_id.isin(candidates)]
    train_items = in_cand.groupby("user_id").product_id.nunique()
    test_pos = pairs[pairs.split.eq("test") & pairs.positive & pairs.product_id.isin(candidates)]
    has_target = set(test_pos.user_id)
    eligible = {user for user, count in train_items.items() if count >= min_user_history and user in has_target}
    return candidates, support, eligible, train_pos


def expected_eligible(f: float, eligible: list[str], user_items: dict, support: pd.Series,
                      min_item_users: int, min_user_history: int) -> float:
    """Số user đủ điều kiện kỳ vọng khi giữ mỗi user với xác suất f (thinning nhị thức).

    Với một user đã được chọn, item i còn là candidate nếu ít nhất (min_item_users − 1) trong
    (s_i − 1) user positive khác cũng được chọn. User còn đủ điều kiện nếu ≥ min_user_history
    item của họ còn là candidate (xấp xỉ nhị thức với xác suất trung bình). Target Test giả định
    giữ nguyên (target thuộc item đã là candidate với xác suất tương tự, bỏ qua để ước lượng gọn).
    """
    from scipy.stats import binom

    need = min_item_users - 1
    survive = {item: float(binom.sf(need - 1, max(int(s) - 1, 0), f)) for item, s in support.items()}
    total = 0.0
    for user in eligible:
        items = user_items[user]
        probs = [survive.get(item, 0.0) for item in items]
        mean = float(np.mean(probs)) if probs else 0.0
        total += f * float(binom.sf(min_user_history - 1, len(items), mean))
    return total


def solve_fraction(target: int, *args) -> float:
    """f nhỏ nhất (giải tích bằng chia đôi trên hàm kỳ vọng đơn điệu) để kỳ vọng ≥ target."""
    if expected_eligible(1.0, *args) < target:
        return 1.0
    low, high = 0.0, 1.0
    for _ in range(30):
        middle = (low + high) / 2
        if expected_eligible(middle, *args) >= target:
            high = middle
        else:
            low = middle
    return high


def describe(core_pairs: pd.DataFrame) -> dict:
    users = core_pairs.groupby("user_id").product_id.nunique()
    items = core_pairs.groupby("product_id").user_id.nunique()
    return {"users": int(len(users)), "items": int(len(items)), "pairs": int(len(core_pairs)),
            "d_u_mean": float(users.mean()), "d_u_median": float(users.median()),
            "d_i_mean": float(items.mean()), "d_i_median": float(items.median())}


def analyse_scope(scope: str, reviews: pd.DataFrame, meta: pd.DataFrame, args) -> dict:
    allowed = meta[meta.title.ne("") & meta.price.notna() & meta.segments.map(lambda s: in_scope(s, scope))]
    scoped = reviews[reviews.product_id.isin(set(allowed.asin))]
    core = k_core(scoped, args.min_user_items, args.min_item_users)
    core_keys = pd.MultiIndex.from_frame(core)
    events = scoped[pd.MultiIndex.from_frame(scoped[["user_id", "product_id"]]).isin(core_keys)].copy()
    events["ts"] = events.unix.astype("int64") * US_PER_SECOND
    events["event_type"] = "review"
    events["event_id"] = np.arange(len(events)).astype(str)
    first = events.groupby(["user_id", "product_id"]).ts.min().rename("first_ts").reset_index()
    cut = choose_cutoff(first, args.train_ratio)
    if cut is None:
        raise SystemExit(f"Lõi phạm vi {scope} rỗng: {len(allowed)} sản phẩm hợp lệ, {len(scoped)} review")
    pairs, mu = label_pairs(events, cut["cutoff"], args.half_life_days, args.shrinkage_lambda)
    candidates, support, eligible, train_pos = eligibility(pairs, args.min_item_users, args.min_user_history)
    positive_test_users = pairs[pairs.split.eq("test") & pairs.positive].user_id.nunique()
    result = {
        "scope": scope,
        "products_with_title_price_in_scope": int(len(allowed)),
        "reviews_in_scope": int(len(scoped)),
        "core": describe(core),
        "core_reviews": int(len(events)),
        "cutoff_unix": int(cut["cutoff"] // US_PER_SECOND),
        "global_mean": mu,
        "positive_pairs": int(pairs.positive.sum()),
        "candidates": len(candidates),
        "positive_test_users": int(positive_test_users),
        "eligible_users": len(eligible),
        "r_eligible_over_core_users": len(eligible) / max(1, core.user_id.nunique()),
        "r_eligible_over_positive_test_users": len(eligible) / max(1, positive_test_users),
    }
    return {"stats": result, "core": core, "events": events, "pairs": pairs, "support": support,
            "eligible": eligible, "train_pos": train_pos, "candidates": candidates, "allowed": allowed}


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--reviews", required=True)
    parser.add_argument("--metadata", required=True)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--scope", choices=("furniture", "extended"), default="furniture")
    parser.add_argument("--p", type=float, default=0.15, help="Hit rate@10 dự kiến")
    parser.add_argument("--e", type=float, default=0.02, help="Sai số tuyệt đối chấp nhận")
    parser.add_argument("--z", type=float, default=1.96)
    parser.add_argument("--min-user-items", type=int, default=3)
    parser.add_argument("--min-item-users", type=int, default=5)
    parser.add_argument("--min-user-history", type=int, default=3)
    parser.add_argument("--train-ratio", type=float, default=0.8)
    parser.add_argument("--half-life-days", type=float, default=180)
    parser.add_argument("--shrinkage-lambda", type=float, default=4)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--safety", type=float, default=1.5,
                        help="Hệ số bù sai lệch của mô hình kỳ vọng (đo trên dữ liệu thật: thực tế ≈ 0,75 kỳ vọng)")
    parser.add_argument("--prune-min-item-users", type=int, default=5,
                        help="Bỏ sản phẩm có ít hơn số người này trong mẫu (0 = giữ hết)")
    args = parser.parse_args(argv)
    args.output.mkdir(parents=True, exist_ok=True)

    reviews = read_reviews(args.reviews)
    print(f"[reviews] {len(reviews):,} review, {reviews.user_id.nunique():,} user, {reviews.product_id.nunique():,} item", flush=True)
    meta = read_metadata(args.metadata, set(reviews.product_id))
    print(f"[metadata] {len(meta):,} sản phẩm có review", flush=True)

    stats = {"source": {"reviews": args.reviews, "metadata": args.metadata,
                        "review_rows": int(len(reviews)), "review_users": int(reviews.user_id.nunique()),
                        "review_items": int(reviews.product_id.nunique()), "metadata_matched": int(len(meta))},
             "parameters": {key: value for key, value in vars(args).items() if key not in {"output"}},
             "scopes": {}}
    stats["parameters"]["output"] = str(args.output)
    analyses = {}
    for scope in ("furniture", "extended"):
        analyses[scope] = analyse_scope(scope, reviews, meta, args)
        stats["scopes"][scope] = analyses[scope]["stats"]
        print(json.dumps(analyses[scope]["stats"], ensure_ascii=False), flush=True)

    chosen = analyses[args.scope]
    n_eval = math.ceil(args.z ** 2 * args.p * (1 - args.p) / args.e ** 2)
    eligible = sorted(chosen["eligible"])
    user_items = chosen["train_pos"][chosen["train_pos"].product_id.isin(chosen["candidates"])] \
        .groupby("user_id").product_id.agg(list).to_dict()
    solve_args = (eligible, user_items, chosen["support"], args.min_item_users, args.min_user_history)
    target = math.ceil(n_eval * args.safety)
    fraction = solve_fraction(target, *solve_args)
    expected = expected_eligible(fraction, *solve_args)

    # Lấy mẫu phân tầng theo bucket lịch sử positive Train (mọi user của lõi, không chỉ user đủ điều kiện).
    rng = np.random.default_rng(args.seed)
    core_users = chosen["core"].user_id.drop_duplicates().sort_values().to_numpy()
    positives = chosen["train_pos"].groupby("user_id").product_id.nunique()
    buckets = pd.Series([history_bucket(int(positives.get(user, 0))) for user in core_users], index=core_users)
    sampled = []
    for bucket, members in buckets.groupby(buckets):
        members = members.index.to_numpy()
        size = len(members) if fraction >= 1 else max(1, round(len(members) * fraction))
        sampled.extend(rng.choice(members, size=min(size, len(members)), replace=False).tolist())
    sampled = sorted(sampled)
    sample_events = chosen["events"][chosen["events"].user_id.isin(set(sampled))]
    items_before_prune = int(sample_events.product_id.nunique())
    if args.prune_min_item_users > 0:
        # Sản phẩm có ít hơn ngưỡng người trong mẫu không bao giờ thành candidate; bỏ để import ít hơn.
        degree = sample_events.groupby("product_id").user_id.transform("nunique")
        sample_events = sample_events[degree.ge(args.prune_min_item_users)]
    asins = sorted(sample_events.product_id.unique())

    # Kiểm tra một lần trên mẫu thật (không lặp): nhãn và eligibility tính lại trên dữ liệu mẫu.
    sample_first = sample_events.groupby(["user_id", "product_id"]).ts.min().rename("first_ts").reset_index()
    sample_cut = choose_cutoff(sample_first, args.train_ratio)
    sample_pairs, _ = label_pairs(sample_events, sample_cut["cutoff"], args.half_life_days, args.shrinkage_lambda)
    sample_candidates, _, sample_eligible, sample_train_pos = eligibility(
        sample_pairs, args.min_item_users, args.min_user_history)
    sample_positive = sample_train_pos.groupby("user_id").product_id.nunique()
    bucket_counts = {bucket: 0 for bucket in HISTORY_BUCKETS}
    for user in sample_eligible:
        bucket_counts[history_bucket(int(sample_positive.get(user, 0)))] = \
            bucket_counts.get(history_bucket(int(sample_positive.get(user, 0))), 0) + 1

    allowed = chosen["allowed"].set_index("asin")
    stats["sample"] = {
        "scope": args.scope,
        "formula": "n = z^2 * p * (1 - p) / e^2",
        "n_eval_required": n_eval,
        "target_with_safety": target,
        "fraction_users": fraction,
        "expected_eligible_after_sampling": expected,
        "sampled_users": len(sampled),
        "products_before_prune": items_before_prune,
        "products": len(asins),
        "reviews": int(len(sample_events)),
        "actual_candidates": len(sample_candidates),
        "actual_eligible_users": len(sample_eligible),
        "actual_eligible_by_bucket": bucket_counts,
        "products_x_reviews_check": describe(sample_events[["user_id", "product_id"]].drop_duplicates()),
        "estimated_import_minutes": round(len(sample_events) * 13.5 / 1000 / 60 + 4, 1),
        "estimated_db_mb": round(len(sample_events) * 3 / 1024, 1),
    }
    print(json.dumps(stats["sample"], ensure_ascii=False), flush=True)

    (args.output / "asins.json").write_text(json.dumps(asins), encoding="utf-8")
    (args.output / "reviewers.json").write_text(json.dumps(sampled), encoding="utf-8")
    titles = {asin: allowed.title.get(asin, "") for asin in asins}
    # Đường dẫn danh mục Amazon để dựng danh mục sàn cho mọi sản phẩm được import.
    categories = {asin: list(allowed.segments.get(asin, [])) for asin in asins}
    (args.output / "categories.json").write_text(json.dumps(categories, ensure_ascii=False), encoding="utf-8")
    (args.output / "titles-en.json").write_text(json.dumps(titles, ensure_ascii=False, indent=0), encoding="utf-8")
    (args.output / "stats.json").write_text(json.dumps(stats, ensure_ascii=False, indent=2, default=float),
                                            encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
