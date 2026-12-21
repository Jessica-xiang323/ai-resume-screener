"""Tests for the FastAPI health endpoint."""

from fastapi.testclient import TestClient

from app.main import app


def test_health_returns_ok() -> None:
    """The API health endpoint reports liveness and version metadata."""
    client = TestClient(app)
    response = client.get("/api/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"]
    assert payload["version"] == "0.1.0"
