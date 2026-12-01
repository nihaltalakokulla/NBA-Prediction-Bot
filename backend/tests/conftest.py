"""Pytest fixtures: isolate API tests from the working SQLite database."""

from __future__ import annotations

import os
import shutil
import sqlite3
import tempfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SOURCE_DB = ROOT / "data" / "nba.db"
TEMP_DIR = Path(tempfile.mkdtemp(prefix="courtside-tests-"))
TEST_DB = TEMP_DIR / "nba-test.db"


def _copy_database() -> bool:
    if not SOURCE_DB.exists():
        return False
    source = sqlite3.connect(SOURCE_DB)
    target = sqlite3.connect(TEST_DB)
    try:
        source.backup(target)
    finally:
        target.close()
        source.close()
    return True


HAS_DATA = _copy_database()
# backend.config reads NBA_DB_PATH at import time, so set it before test modules
# import the FastAPI app.
os.environ["NBA_DB_PATH"] = str(TEST_DB)
os.environ["NBA_SEED_HISTORY"] = "0"


@pytest.fixture(scope="session")
def client():
    if not HAS_DATA:
        pytest.skip("Database not built. Run the data pipeline before API tests.")
    from fastapi.testclient import TestClient

    from backend.main import create_app

    app = create_app(bootstrap=False)
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="session")
def processed_dir() -> Path:
    path = ROOT / "data" / "processed"
    if not (path / "features.csv").exists():
        pytest.skip("Processed features missing. Run collect/clean/features first.")
    return path


def pytest_sessionfinish(session, exitstatus):  # noqa: ARG001
    shutil.rmtree(TEMP_DIR, ignore_errors=True)
