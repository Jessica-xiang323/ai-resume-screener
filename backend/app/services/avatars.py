"""Avatar upload normalization and storage under backend/data/avatars."""

from __future__ import annotations

import io
import os
import stat
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

BACKEND_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DIR = BACKEND_ROOT / "data" / "avatars"
AVATAR_SIZE = 256
ALLOWED_FORMATS = {"PNG", "JPEG", "WEBP"}


def _avatar_dir() -> Path:
    override = os.environ.get("AVATAR_DIR", "").strip()
    path = Path(override) if override else DEFAULT_DIR
    path.mkdir(parents=True, exist_ok=True)
    return path


def avatar_path(user_id: int) -> Path:
    return _avatar_dir() / f"user_{user_id}.png"


def save_avatar(user_id: int, data: bytes) -> Path:
    try:
        image = Image.open(io.BytesIO(data))
        if image.format not in ALLOWED_FORMATS:
            raise ValueError("头像仅支持 PNG / JPG / WEBP 图片")
        image.load()
    except (UnidentifiedImageError, OSError) as exc:
        raise ValueError("无法读取图片文件，请更换图片后重试") from exc
    normalized = ImageOps.fit(image.convert("RGB"), (AVATAR_SIZE, AVATAR_SIZE), Image.LANCZOS)
    target = avatar_path(user_id)
    tmp = target.with_suffix(".png.tmp")
    normalized.save(tmp, format="PNG")
    try:
        tmp.chmod(stat.S_IRUSR | stat.S_IWUSR)
    except OSError:
        pass
    tmp.replace(target)
    return target


def delete_avatar(user_id: int) -> None:
    path = avatar_path(user_id)
    if path.exists():
        try:
            path.unlink()
        except OSError:
            pass
