"""Chạy notebook 01-aws trong SageMaker Processing Job (không cần Studio JupyterLab).

Đọc notebook, chạy lần lượt các code cell trong một namespace và ghi kết quả vào
/opt/ml/processing/output (SageMaker upload lên S3). Biến môi trường do launch.py đặt:

- RUN_MODE: "original" chạy đúng logic notebook; "furniture" là chế độ thử nghiệm
  (chỉ giữ sản phẩm nội thất, nới điều kiện thời gian, lưới MIN_USER_HISTORY 1/2/3).
- GRID_VALUES: ví dụ "10" để chỉ dò một mức lọc (máy t3 chậm, dò đủ lưới mất nhiều giờ).
- SKIP_SEARCH=1: bỏ bước dò tham số trên validation, dùng cấu hình tốt nhất ở BEST_ROWS.
"""
import builtins
import json
import os
import sys
import time
from pathlib import Path

NOTEBOOK = Path("/opt/ml/processing/input/code/notebook.ipynb")
WORK = Path("/opt/ml/processing/work")
OUTPUT = Path("/opt/ml/processing/output")
# Chỉ số cell trong notebook 01-amazon-baseline-content-collaborative-aws.ipynb.
# 2: cài gói (setup.sh đã cài); còn lại là EDA/biểu đồ, không ảnh hưởng kết quả train.
SKIP = {2, 17, 18, 20, 22, 23, 24, 26, 27, 62, 63, 66, 68}
CELL_CONFIG, CELL_PATHS, CELL_CATALOG = 5, 7, 56
CELL_SPLIT, CELL_EVALUATE, CELL_SEARCH, CELL_FINAL, CELL_SAVE = 77, 87, 88, 90, 91

FURNITURE = os.environ.get("RUN_MODE", "original") == "furniture"
GRID_VALUES = [int(v) for v in os.environ.get("GRID_VALUES", "").split(",") if v.strip()]
SKIP_SEARCH = os.environ.get("SKIP_SEARCH", "") == "1"


def show(value):
    if hasattr(value, "head") and hasattr(value, "to_string"):
        print(value.head(40).to_string(), flush=True)
    else:
        print(value, flush=True)


builtins.display = show

# ---------------------------------------------------------------------------
# Chế độ furniture (thử nghiệm)
# ---------------------------------------------------------------------------
FURNITURE_GRID = (
    "MIN_USER_HISTORY_GRID = [1, 2, 3]\n"
    "print('MIN_USER_HISTORY_GRID =', MIN_USER_HISTORY_GRID, flush=True)\n"
)
# Bỏ yêu cầu 4 lượt cuối có thời điểm tăng dần: ngày review Amazon chỉ chính xác
# tới ngày nên nhiều user bị loại; thứ tự vẫn theo (timestamp, product_id).
STRICT_TIME_LINES = (
    "            AND MAX(CASE WHEN pos=n-3 THEN timestamp END) < MAX(CASE WHEN pos=n-2 THEN timestamp END)\n",
    "            AND MAX(CASE WHEN pos=n-2 THEN timestamp END) < MAX(CASE WHEN pos=n-1 THEN timestamp END)\n",
    "            AND MAX(CASE WHEN pos=n-1 THEN timestamp END) < MAX(CASE WHEN pos=n THEN timestamp END)\n",
)
FURNITURE_FILTER = r'''
def _is_furniture(category):
    return any(segment.strip().lower() == "furniture"
               for path in str(category or "").split(" || ")
               for segment in re.split(r"[>/|]", path))

_before = len(catalog)
catalog = catalog[catalog["category"].map(_is_furniture)].reset_index(drop=True)
with closing(sqlite3.connect(REVIEW_DB)) as db:
    db.execute("DROP TABLE IF EXISTS keep_items")
    db.execute("CREATE TABLE keep_items (product_id TEXT PRIMARY KEY)")
    db.executemany("INSERT INTO keep_items VALUES (?)", [(p,) for p in catalog["product_id"]])
    db.execute("DELETE FROM furniture_items WHERE product_id NOT IN (SELECT product_id FROM keep_items)")
    db.commit()
    _reviews = db.execute("SELECT COUNT(*) FROM reviews JOIN furniture_items USING(product_id)").fetchone()[0]
if catalog.empty:
    raise ValueError("Không còn sản phẩm nội thất sau khi lọc")
print("FURNITURE_FILTER:", _before, "->", len(catalog), "sản phẩm có review | review khớp:", _reviews, flush=True)
'''

# ---------------------------------------------------------------------------
# SKIP_SEARCH: cấu hình tốt nhất trên validation của job dưới đây
# (HISTORY=10, MIN_ITEM_USERS=10); giữ nguyên số liệu validation để báo cáo.
# ---------------------------------------------------------------------------
BEST_SOURCE = "retrain-offline-20261206-2110-6e098b"
BEST_COLUMNS = ["model", "params", "hit_rate", "recall", "precision", "ndcg", "mrr",
                "all_precision", "all_ndcg", "all_mrr"]
BEST_ROWS = [
    ("als", '{"alpha": 20, "factors": 64, "iterations": 30, "regularization": 0.05}',
     0.035901, 0.018603, 0.003721, 0.013484, 0.017044, 0.00320, 0.011570, 0.014628),
    ("bpr", '{"factors": 16, "iterations": 20, "learning_rate": 0.01, "regularization": 0.001}',
     0.004569, 0.002285, 0.000457, 0.001903, 0.002611, 0.00040, 0.001651, 0.002250),
    ("item_cf", "{}", 0.022193, 0.011749, 0.002350, 0.008533, 0.010839, 0.00235, 0.008024, 0.009828),
    ("lightfm_bpr", '{"epochs": 40, "learning_rate": 0.01, "no_components": 64}',
     0.024151, 0.012076, 0.002415, 0.010470, 0.014772, 0.00230, 0.009276, 0.012646),
    ("lightfm_warp", '{"epochs": 40, "learning_rate": 0.01, "max_sampled": 20, "no_components": 64}',
     0.035901, 0.018930, 0.003786, 0.013242, 0.016430, 0.00320, 0.011354, 0.014227),
    ("popularity", "{}", 0.010444, 0.005222, 0.001044, 0.004134, 0.005559, 0.00095, 0.003759, 0.005050),
]
BEST_CELL = f'''
validation_results = pd.DataFrame({BEST_ROWS!r}, columns={BEST_COLUMNS!r})
validation_results.insert(1, "min_user_history", 10)
validation_results.insert(2, "min_item_users", 10)
validation_results["source_job"] = {BEST_SOURCE!r}
best_validation = validation_results.copy()
print("SKIP_SEARCH: dùng cấu hình tốt nhất từ", {BEST_SOURCE!r}, flush=True)
display(best_validation)
best_validation.to_csv(OUT / "best-validation-configs.csv", index=False)
'''

# Chỉ giữ model cần xuất gợi ý; model khác giải phóng ngay sau khi chấm test.
# Notebook gốc giữ mọi model kèm bảng train (~5,4 triệu dòng) nên hết RAM 8 GB của ml.t3.large.
KEEP_FINAL = ("item_cf", "als")

# Thêm MAP@10 (theo từng user, chuẩn hóa bởi min(số target, K)) và Catalog Coverage
# (số sản phẩm khác nhau xuất hiện trong top-K của các user được chấm / số candidate).
PATCH_EVALUATE = [
    ("        scores = []\n", "        scores = []\n        _recommended = {}\n"),
    ("                predictions = ranker(history, TOP_K, excluded, user_id=user)\n",
     "                predictions = ranker(history, TOP_K, excluded, user_id=user)\n"
     "                _recommended.setdefault(name, set()).update(predictions)\n"),
    ("'mrr': 1 / first_position if first_position else 0.0,",
     "'mrr': 1 / first_position if first_position else 0.0,\n"
     "                               'map': (sum((n + 1) / p for n, p in enumerate(sorted(positions))) / ideal_count"
     " if ideal_count else 0.0),"),
    ("metric_columns = ['hit_rate', 'recall', 'precision', 'ndcg', 'mrr']",
     "metric_columns = ['hit_rate', 'recall', 'precision', 'ndcg', 'mrr', 'map']"),
    ("    all_metrics = rows.groupby('model')[metric_columns].mean()\n",
     "    all_metrics = rows.groupby('model')[metric_columns].mean()\n"
     "    for _name, _items in _recommended.items():\n"
     "        _value = len(_items) / len(context['candidates'])\n"
     "        metrics.loc[_name, 'catalog_coverage'] = _value\n"
     "        all_metrics.loc[_name, 'catalog_coverage'] = _value\n"),
]
PATCH_FINAL = [
    ("'all_mrr': float(all_metrics.loc[model_name, 'mrr']),",
     "'all_mrr': float(all_metrics.loc[model_name, 'mrr']),\n"
     "                'all_map': float(all_metrics.loc[model_name, 'map']),"),
    ("    final_artifacts[model_name] = (final_context, artifacts)\n",
     f"    if model_name in {KEEP_FINAL!r}:\n"
     "        for _key in ('train_fit', 'user_item'): final_context.pop(_key, None)\n"
     "        final_artifacts[model_name] = (final_context, artifacts)\n"
     "    del rankers, artifacts, final_context\n"
     "    import gc; gc.collect()\n"),
    ("NDCG={row[\"ndcg\"]:.6f} | MRR={row[\"mrr\"]:.6f}'",
     "NDCG={row[\"ndcg\"]:.6f} | MRR={row[\"mrr\"]:.6f} | MAP={row[\"map\"]:.6f} | '\n"
     "          f'Coverage={row[\"catalog_coverage\"]:.4f}'"),
]

# Gợi ý theo sản phẩm cho web: top-10 ASIN tương tự của mỗi ASIN (item_cf và als),
# chạy sau cell lưu model.
SIMILAR_EXPORT = r'''
import numpy as _np
def _is_furniture_category(category):
    return any(segment.strip().lower() == "furniture"
               for path in str(category or "").split(" || ")
               for segment in re.split(r"[>/|]", path))
_furniture_ids = set(catalog.loc[catalog["category"].map(_is_furniture_category), "product_id"])

def _top_similar(item_ids, vectors, sparse, row_mask, col_mask):
    # row_mask: sản phẩm cần gợi ý; col_mask: sản phẩm được phép xuất hiện trong gợi ý.
    rows = []
    allowed = _np.flatnonzero(col_mask)
    if len(allowed) < 2:
        return rows
    targets = _np.flatnonzero(row_mask)
    pool = vectors[allowed]
    for start in range(0, len(targets), 200):
        batch = targets[start:start + 200]
        sims = vectors[batch] @ pool.T
        sims = sims.toarray() if sparse else _np.asarray(sims)
        for offset, index in enumerate(batch):
            row = sims[offset]
            row[allowed == index] = -_np.inf
            k = min(10, len(allowed) - 1)
            top = _np.argpartition(-row, k - 1)[:k]
            top = top[_np.argsort(-row[top])]
            rows.extend((item_ids[index], rank + 1, item_ids[allowed[j]], float(row[j]))
                        for rank, j in enumerate(top) if _np.isfinite(row[j]) and row[j] > 0)
    return rows

def _export_similar(model_name, item_ids, vectors, sparse):
    path = OUT / "similar-items"
    path.mkdir(parents=True, exist_ok=True)
    everything = _np.ones(len(item_ids), dtype=bool)
    furniture = _np.array([item in _furniture_ids for item in item_ids])
    columns = ["asin", "rank", "similar_asin", "score"]
    # Bản đầy đủ (mọi mặt hàng Home and Kitchen).
    frame = pd.DataFrame(_top_similar(item_ids, vectors, sparse, everything, everything), columns=columns)
    frame.to_csv(path / f"{model_name}.csv", index=False)
    # Bản cho web: sản phẩm nội thất, gợi ý chỉ chọn trong nhóm nội thất.
    furn = pd.DataFrame(_top_similar(item_ids, vectors, sparse, furniture, furniture), columns=columns)
    furn.to_csv(path / f"{model_name}-furniture.csv", index=False)
    print("SIMILAR_EXPORT", model_name, "all items:", frame["asin"].nunique(), "rows:", len(frame),
          "| furniture items:", furn["asin"].nunique(), "rows:", len(furn), flush=True)

for _name, (_context, _artifacts) in final_artifacts.items():
    if _name == "item_cf":
        _export_similar(_name, _context["candidates"], _artifacts["item_user"], True)
    elif _name == "als":
        _factors = _np.asarray(_artifacts["model"].item_factors)
        _factors = _factors / _np.maximum(_np.linalg.norm(_factors, axis=1, keepdims=True), 1e-12)
        _export_similar(_name, _context["candidates"], _factors, False)
'''


def patch(source, replacements, cell):
    """Thay từng đoạn mã; dừng nếu notebook đã đổi và đoạn cần sửa không còn khớp đúng một lần."""
    for old, new in replacements:
        if source.count(old) != 1:
            raise RuntimeError(f"Cell {cell}: không tìm thấy đúng 1 lần đoạn cần sửa: {old[:60]!r}")
        source = source.replace(old, new)
    return source


def cell_source(index, source):
    """Trả mã cell sau khi áp các thay đổi cho môi trường Processing Job."""
    if index == CELL_PATHS:
        source = source.replace("Path('/home/sagemaker-user/amazon-recommender')", f"Path('{WORK}')")
        source = source.replace("if not Path('/home/sagemaker-user').is_dir():", "if False:")
        source += f"\nOUT = Path('{OUTPUT}')\nOUT.mkdir(parents=True, exist_ok=True)\n"
    if index == CELL_SPLIT and FURNITURE:
        for line in STRICT_TIME_LINES:
            if line not in source:
                raise RuntimeError(f"Không tìm thấy điều kiện thời gian cần nới ở cell {CELL_SPLIT}")
            source = source.replace(line, "")
    if SKIP_SEARCH and index == CELL_EVALUATE:
        source = patch(source, PATCH_EVALUATE, index)
    if SKIP_SEARCH and index == CELL_SEARCH:
        source = BEST_CELL
    if SKIP_SEARCH and index == CELL_FINAL:
        source = patch(source, PATCH_FINAL, index)
    return source


def main():
    WORK.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    cells = json.loads(NOTEBOOK.read_text(encoding="utf-8"))["cells"]
    scope = {"__name__": "__main__"}
    for index, cell in enumerate(cells):
        if cell["cell_type"] != "code" or index in SKIP:
            continue
        source = cell_source(index, "".join(cell["source"]))
        started = time.time()
        print(f"=== CELL {index} start", flush=True)
        exec(compile(source, f"cell-{index}", "exec"), scope)
        if index == CELL_CATALOG and FURNITURE:
            exec(compile(FURNITURE_FILTER, "furniture-filter", "exec"), scope)
        if index == CELL_CONFIG and FURNITURE:
            exec(compile(FURNITURE_GRID, "furniture-grid", "exec"), scope)
        if index == CELL_CONFIG and GRID_VALUES:
            scope["MIN_USER_HISTORY_GRID"] = list(GRID_VALUES)
            scope["MIN_ITEM_USERS_GRID"] = list(GRID_VALUES)
            print("GRID_VALUES", GRID_VALUES, flush=True)
        if index == CELL_SAVE:
            exec(compile(SIMILAR_EXPORT, "similar-export", "exec"), scope)
        print(f"=== CELL {index} done in {time.time() - started:.0f}s", flush=True)
    print("NOTEBOOK_RUN_OK", flush=True)


if __name__ == "__main__":
    sys.exit(main())
