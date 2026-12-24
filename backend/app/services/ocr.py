"""Local OCR for image resumes and scanned PDFs via the tesseract CLI."""

from __future__ import annotations

import io
import shutil
import subprocess
import tempfile
from functools import lru_cache
from pathlib import Path

from PIL import Image, UnidentifiedImageError

MAX_OCR_PAGES = 10
OCR_TIMEOUT_SECONDS = 60
PDF_RENDER_SCALE = 2.0


class OcrUnavailable(RuntimeError):
    """Raised when the local OCR runtime (tesseract) is not installed."""


def _require_tesseract() -> str:
    binary = shutil.which("tesseract")
    if not binary:
        raise OcrUnavailable("未检测到 tesseract，请安装后重试（macOS: brew install tesseract tesseract-lang）")
    return binary


@lru_cache(maxsize=1)
def _ocr_languages() -> str:
    binary = _require_tesseract()
    try:
        result = subprocess.run(
            [binary, "--list-langs"],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        return "eng"
    installed = set((result.stdout + result.stderr).split())
    languages = [lang for lang in ("chi_sim", "eng") if lang in installed]
    return "+".join(languages) if languages else "eng"


def _ocr_image_file(binary: str, image_path: Path) -> str:
    try:
        result = subprocess.run(
            [binary, str(image_path), "stdout", "-l", _ocr_languages(), "--psm", "4"],
            capture_output=True,
            text=True,
            timeout=OCR_TIMEOUT_SECONDS,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise ValueError("OCR 识别超时，请缩小文件或分批导入") from exc
    if result.returncode != 0:
        detail = (result.stderr or "").strip()[:200] or f"退出码 {result.returncode}"
        raise ValueError(f"OCR 识别失败：{detail}")
    return result.stdout.strip()


def _ocr_pil_image(image: Image.Image) -> str:
    binary = _require_tesseract()
    normalized = image.convert("RGB")
    with tempfile.TemporaryDirectory(prefix="resume-ocr-") as tmp:
        target = Path(tmp) / "page.png"
        normalized.save(target, format="PNG")
        return _ocr_image_file(binary, target)


def ocr_image_bytes(data: bytes) -> str:
    """Extract text from an image resume using local OCR."""
    try:
        image = Image.open(io.BytesIO(data))
        image.load()
    except (UnidentifiedImageError, OSError) as exc:
        raise ValueError("无法读取图片文件，请确认格式为 PNG / JPG / WEBP / BMP") from exc
    return _ocr_pil_image(image)


def ocr_pdf_bytes(data: bytes) -> str:
    """Render scanned PDF pages locally and OCR each page."""
    _require_tesseract()
    try:
        import pypdfium2 as pdfium
    except ImportError as exc:
        raise OcrUnavailable("缺少 pypdfium2，无法对扫描版 PDF 做 OCR") from exc

    try:
        document = pdfium.PdfDocument(data)
    except Exception as exc:
        raise ValueError("无法读取 PDF 文件，文件可能已损坏") from exc

    texts: list[str] = []
    try:
        page_count = min(len(document), MAX_OCR_PAGES)
        for index in range(page_count):
            page = document[index]
            bitmap = page.render(scale=PDF_RENDER_SCALE)
            text = _ocr_pil_image(bitmap.to_pil())
            if text:
                texts.append(text)
            page.close()
    finally:
        document.close()
    return "\n\n".join(texts).strip()
