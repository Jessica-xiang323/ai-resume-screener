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
os.environ.setdefault("AUTH_SECRET", "test-only-auth-secret-do-not-use-in-production")
os.environ.setdefault("ADMIN_EMAIL", "")
os.environ.setdefault("ADMIN_PASSWORD", "")

TEST_EMAIL = "admin@example.com"
TEST_PASSWORD = "test-password-123"


def authenticated_client() -> Any:
    """Return a TestClient logged in as the test administrator."""
    from fastapi.testclient import TestClient

    from app.main import app

    client = TestClient(app)
    state = client.get("/api/auth/state").json()
    if state["setup_required"]:
        response = client.post(
            "/api/auth/setup", json={"email": TEST_EMAIL, "password": TEST_PASSWORD}
        )
        assert response.status_code == 200, response.text
    response = client.post(
        "/api/auth/login",
        data={"username": TEST_EMAIL, "password": TEST_PASSWORD},
    )
    assert response.status_code in (200, 204), response.text
    return client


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
