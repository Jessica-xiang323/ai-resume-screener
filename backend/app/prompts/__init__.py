"""Versioned prompt templates loaded from Markdown files in this directory."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

PROMPTS_DIR = Path(__file__).resolve().parent


@lru_cache(maxsize=32)
def _read(name: str, mtime: float) -> str:
    return (PROMPTS_DIR / f"{name}.md").read_text(encoding="utf-8").strip()


def load_prompt(name: str) -> str:
    """Load ``<name>.md``; cache key includes mtime so edits reload."""
    path = PROMPTS_DIR / f"{name}.md"
    if not path.exists():
        raise FileNotFoundError(f"Prompt 模板不存在: {path.name}")
    return _read(name, path.stat().st_mtime)


def render_prompt(name: str, **variables: str) -> str:
    """Replace ``{{KEY}}`` placeholders in a prompt template."""
    text = load_prompt(name)
    for key, value in variables.items():
        text = text.replace(f"{{{{{key}}}}}", value)
    return text
