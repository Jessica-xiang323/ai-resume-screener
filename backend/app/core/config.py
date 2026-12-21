"""Application settings loaded from environment variables and ``.env`` files."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = REPO_ROOT / "backend"


class Settings(BaseSettings):
    """Runtime configuration for the backend.

    Secrets are only ever read from the environment (or the gitignored ``.env``
    file); they are never returned by API endpoints.
    """

    model_config = SettingsConfigDict(
        env_file=(str(REPO_ROOT / ".env"), str(BACKEND_ROOT / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "AI Resume Screener API"
    app_version: str = "0.1.0"
    database_url: str = f"sqlite:///{BACKEND_ROOT / 'data' / 'app.db'}"
    cors_origins: list[str] = ["http://localhost:3000"]

    # OpenAI-compatible LLM endpoint configuration (Phase 0 keeps the existing
    # Zhipu GLM defaults; Phase 2 moves provider/model choice into versioned DB config).
    llm_api_key: str | None = None
    zhipu_api_key: str | None = None
    openai_api_key: str | None = None
    llm_model: str = "glm-4-flash"
    llm_base_url: str = "https://open.bigmodel.cn/api/paas/v4/"
    llm_max_retries: int = 2
    llm_retry_interval: float = 2.0

    def resolve_llm_api_key(self) -> str | None:
        """Return the first configured API key from the supported env names."""
        for candidate in (self.llm_api_key, self.zhipu_api_key, self.openai_api_key):
            if candidate and candidate.strip():
                return candidate.strip()
        return None


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return a cached settings instance."""
    return Settings()


settings = get_settings()
