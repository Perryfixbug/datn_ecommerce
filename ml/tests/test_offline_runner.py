"""Kiểm tra runner offline vẫn khớp notebook 01-aws (notebook đổi thì bản vá phải báo lỗi)."""

import importlib.util
import json
from pathlib import Path

import pandas as pd
import pytest

ML = Path(__file__).resolve().parents[1]
NOTEBOOK = ML / "notebooks" / "01-amazon-baseline-content-collaborative-aws.ipynb"


def load_runner(monkeypatch, **env):
    for key in ("RUN_MODE", "GRID_VALUES", "SKIP_SEARCH"):
        monkeypatch.delenv(key, raising=False)
    for key, value in env.items():
        monkeypatch.setenv(key, value)
    spec = importlib.util.spec_from_file_location("offline_runner", ML / "sagemaker" / "offline" / "run_notebook.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="module")
def cells():
    return ["".join(cell["source"]) for cell in json.loads(NOTEBOOK.read_text(encoding="utf-8"))["cells"]]


def test_skip_search_patches_apply_and_compile(monkeypatch, cells):
    runner = load_runner(monkeypatch, SKIP_SEARCH="1")
    for index in (runner.CELL_EVALUATE, runner.CELL_SEARCH, runner.CELL_FINAL, runner.CELL_PATHS):
        compile(runner.cell_source(index, cells[index]), f"cell-{index}", "exec")
    evaluate = runner.cell_source(runner.CELL_EVALUATE, cells[runner.CELL_EVALUATE])
    assert "'map'" in evaluate and "catalog_coverage" in evaluate
    final = runner.cell_source(runner.CELL_FINAL, cells[runner.CELL_FINAL])
    assert "gc.collect()" in final


def test_original_mode_keeps_notebook_cells(monkeypatch, cells):
    runner = load_runner(monkeypatch, RUN_MODE="original")
    for index in (runner.CELL_EVALUATE, runner.CELL_SEARCH, runner.CELL_FINAL, runner.CELL_SPLIT):
        assert runner.cell_source(index, cells[index]) == cells[index]


def test_furniture_mode_relaxes_time_order(monkeypatch, cells):
    runner = load_runner(monkeypatch, RUN_MODE="furniture")
    source = runner.cell_source(runner.CELL_SPLIT, cells[runner.CELL_SPLIT])
    assert all(line not in source for line in runner.STRICT_TIME_LINES)


def test_best_cell_builds_validation_table(monkeypatch, tmp_path):
    runner = load_runner(monkeypatch, SKIP_SEARCH="1")
    scope = {"pd": pd, "OUT": tmp_path, "display": lambda value: None}
    exec(runner.BEST_CELL, scope)
    best = scope["best_validation"]
    assert sorted(best["model"]) == ["als", "bpr", "item_cf", "lightfm_bpr", "lightfm_warp", "popularity"]
    assert set(best["min_user_history"]) == {10} and set(best["min_item_users"]) == {10}
    assert all(isinstance(json.loads(value), dict) for value in best["params"])
    assert (tmp_path / "best-validation-configs.csv").exists()


def test_patch_rejects_missing_snippet(monkeypatch):
    runner = load_runner(monkeypatch)
    with pytest.raises(RuntimeError):
        runner.patch("print(1)\n", [("không có", "x")], 0)
