"""Documentation integrity checks: required records, front matter, and links."""

from __future__ import annotations

import re
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
DOCS_DIR = REPO_ROOT / "docs"

REQUIRED_DOCS = [
    "docs/README.md",
    "docs/architecture/README.md",
    "docs/architecture/backend.md",
    "docs/architecture/auth-and-security.md",
    "docs/architecture/assistant-chat.md",
    "docs/architecture/frontend.md",
    "docs/design/README.md",
    "docs/design/visual-language.md",
    "docs/design/states.md",
    "docs/design/motion.md",
    "docs/design/accessibility.md",
    "docs/families/README.md",
    "docs/families/actions-and-inputs.md",
    "docs/families/assistant-and-profile.md",
    "docs/specs/README.md",
    "docs/specs/ADR-001-astryx-adoption.md",
    "docs/specs/ADR-002-auth-fastapi-users.md",
    "docs/specs/ADR-003-assistant-workspace.md",
    "docs/specs/ADR-004-profile-design.md",
    "docs/guides/development.md",
    "docs/guides/integrations.md",
    "docs/guides/prompts.md",
    "frontend/src/ui/README.md",
    "frontend/src/components/react-bits/README.md",
]

LINK_PATTERN = re.compile(r"\[[^\]]+\]\(([^)]+)\)")


def _strip_link(target: str) -> str:
    target = target.strip()
    if " " in target:
        target = target.split(" ", 1)[0]
    return target


def test_required_docs_exist_and_have_front_matter() -> None:
    for relative in REQUIRED_DOCS:
        path = REPO_ROOT / relative
        assert path.exists(), f"missing doc: {relative}"
    for path in DOCS_DIR.rglob("*.md"):
        text = path.read_text(encoding="utf-8")
        assert text.startswith("---\n"), f"missing front matter: {path.relative_to(REPO_ROOT)}"
        front = text.split("---", 2)[1]
        assert "status: current" in front, f"doc is not current: {path.relative_to(REPO_ROOT)}"
        assert "verified_by:" in front, f"missing verified_by: {path.relative_to(REPO_ROOT)}"


def test_markdown_links_resolve() -> None:
    files = [REPO_ROOT / "README.md", REPO_ROOT / "AGENTS.md", REPO_ROOT / "CLAUDE.md"]
    files.extend(DOCS_DIR.rglob("*.md"))
    files.extend(
        [
            REPO_ROOT / "frontend/src/ui/README.md",
            REPO_ROOT / "frontend/src/components/react-bits/README.md",
        ]
    )
    broken: list[str] = []
    for path in files:
        text = path.read_text(encoding="utf-8")
        for raw in LINK_PATTERN.findall(text):
            target = _strip_link(raw)
            if not target or target.startswith(("http://", "https://", "mailto:", "#")):
                continue
            clean = target.split("#", 1)[0]
            if not clean:
                continue
            resolved = (path.parent / clean).resolve()
            if not resolved.exists():
                broken.append(f"{path.relative_to(REPO_ROOT)} -> {target}")
    assert not broken, "broken markdown links:\n" + "\n".join(broken)

    readme = (REPO_ROOT / "README.md").read_text(encoding="utf-8")
    assert "docs/assets/banner.svg" in readme
    assert (REPO_ROOT / "docs/assets/banner.svg").exists()


def test_ui_components_have_doc_modules() -> None:
    ui_dir = REPO_ROOT / "frontend/src/ui"
    components = sorted(path for path in ui_dir.glob("*.tsx") if path.name != "index.tsx")
    assert components, "no UI components found"
    for component in components:
        doc = component.with_suffix(".doc.mjs")
        assert doc.exists(), f"missing component doc: {doc.name}"
        assert "export const docs" in doc.read_text(encoding="utf-8")
    react_bits = REPO_ROOT / "frontend/src/components/react-bits"
    for name in ("PromptBar", "ContextMeter", "ThoughtLine"):
        assert (react_bits / f"{name}.jsx").exists()
        assert (react_bits / f"{name}.d.ts").exists()
