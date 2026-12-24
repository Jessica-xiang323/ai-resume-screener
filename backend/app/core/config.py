"""Application settings loaded from environment variables and ``.env`` files."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core import credentials

REPO_ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = REPO_ROOT / "backend"

PROVIDER_ENV_KEYS: dict[str, tuple[str, ...]] = {
    "zhipu": ("zhipu_api_key",),
    "openai": ("openai_api_key",),
    "deepseek": ("deepseek_api_key",),
    "qwen": ("qwen_api_key", "dashscope_api_key"),
    "moonshot": ("moonshot_api_key",),
}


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
    public_base_url: str = "http://localhost:8000"
    database_url: str = f"sqlite:///{BACKEND_ROOT / 'data' / 'app.db'}"
    auth_secret: str | None = None
    auth_token_expire_minutes: int = 60 * 24 * 7
    auth_cookie_secure: bool = False
    admin_email: str | None = None
    admin_password: str | None = None
    cors_origins: list[str] = ["http://localhost:3000"]

    # OpenAI-compatible LLM endpoint configuration (Phase 0 keeps the existing
    # Zhipu GLM defaults; Phase 2 moves provider/model choice into versioned DB config).
    llm_api_key: str | None = None
    zhipu_api_key: str | None = None
    openai_api_key: str | None = None
    deepseek_api_key: str | None = None
    dashscope_api_key: str | None = None
    qwen_api_key: str | None = None
    moonshot_api_key: str | None = None
    llm_model: str = "glm-4-flash"
    llm_base_url: str = "https://open.bigmodel.cn/api/paas/v4/"
    llm_max_retries: int = 2
    llm_retry_interval: float = 2.0

    def resolve_llm_api_key(self, provider: str | None = None) -> str | None:
        """Return the configured API key for ``provider`` (or any provider)."""
        names: tuple[str, ...]
        if provider:
            stored = credentials.get_api_key(provider)
            if stored:
                return stored
            names = (*PROVIDER_ENV_KEYS.get(provider.strip().lower(), ()), "llm_api_key")
        else:
            for candidate_provider in PROVIDER_ENV_KEYS:
                stored = credentials.get_api_key(candidate_provider)
                if stored:
                    return stored
            names = (
                "llm_api_key",
                *(name for group in PROVIDER_ENV_KEYS.values() for name in group),
            )
        for name in names:
            candidate = getattr(self, name, None)
            if candidate and candidate.strip():
                return candidate.strip()
        return None

    def provider_api_key_status(self) -> dict[str, bool]:
        """Availability of an API key for each supported cloud provider."""
        return {
            provider: bool(self.resolve_llm_api_key(provider))
            for provider in PROVIDER_ENV_KEYS
        }


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return a cached settings instance."""
    return Settings()


settings = get_settings()
