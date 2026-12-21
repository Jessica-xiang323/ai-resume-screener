"""Shared pytest fixtures for backend tests."""

import json
import os
from pathlib import Path
from typing import Any

import pytest

TESTS_DIR = Path(__file__).resolve().parent
FIXTURES_DIR = TESTS_DIR / "fixtures"
GOLDEN_DIR = TESTS_DIR / "golden"
REPO_ROOT = TESTS_DIR.parents[1]

# Keep test runs isolated from the local development database and credentials.
os.environ.setdefault("DATABASE_URL", f"sqlite:///{TESTS_DIR / 'test_app.db'}")
os.environ.setdefault("LLM_CREDENTIALS_FILE", str(TESTS_DIR / "test_llm_credentials.json"))


def load_golden(name: str) -> dict[str, Any]:
    """Load a recorded golden LLM response by filename."""
    return json.loads((GOLDEN_DIR / name).read_text(encoding="utf-8"))


@pytest.fixture
def sample_resume_text() -> str:
    """"Return the synthetic sample resume text."""
    return (FIXTURES_DIR / "sample_resume.txt").read_text(encoding="utf-8")


@pytest.fixture
def sample_jd_text() -> str:
    """Return the synthetic sample JD text."""
    return (FIXTURES_DIR / "sample_jd.txt").read_text(encoding="utf-8")


@pytest.fixture
def sample_resume_pdf_path() -> Path:
    """Return the synthetic text-based sample resume PDF fixture."""
    return FIXTURES_DIR / "sample_resume.pdf"
