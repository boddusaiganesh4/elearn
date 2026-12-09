"""Unicode NFC helpers. NFC never touches ZWJ/ZWNJ, which Indic scripts need."""
import unicodedata
from typing import Any


def nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text)


def nfc_deep(value: Any) -> Any:
    """NFC-normalise every string inside nested dicts and lists (keys are left alone)."""
    if isinstance(value, str):
        return nfc(value)
    if isinstance(value, list):
        return [nfc_deep(v) for v in value]
    if isinstance(value, dict):
        return {k: nfc_deep(v) for k, v in value.items()}
    return value


_LIGATURES = {"\ufb00": "ff", "\ufb01": "fi", "\ufb02": "fl", "\ufb03": "ffi", "\ufb04": "ffl"}


def clean_extracted(text: str) -> str:
    """Normalise text pulled out of a PDF: ligatures, soft hyphens, whitespace; then NFC."""
    for src, dst in _LIGATURES.items():
        text = text.replace(src, dst)
    text = text.replace("\u00ad", "").replace("\u00a0", " ")
    return nfc(" ".join(text.split()))
