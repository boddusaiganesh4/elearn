"""A chapter the teacher added a language to is answered in that language; one without it, in the class language."""
from __future__ import annotations

import hashlib
import json
import re
import shutil
from pathlib import Path
from typing import Any

import conftest
import pytest

from app.intent import IntentOutput, by_rules, from_model

TELUGU = re.compile(r"[\u0C00-\u0C7F]")
DEVANAGARI = re.compile(r"[\u0900-\u097F]")
TELUGU_TEXT = "ఆకులలో ఉండే ఆకుపచ్చ పదార్థాన్ని పత్రహరితం అంటారు."
NOT_IN_CHAPTER_TE = "ఇది ఈ పాఠంలో లేదు. మీరు ఈ ప్రశ్నను మీ టీచర్‌కు పంపవచ్చు."


@pytest.fixture
def with_telugu(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """The golden pack with a media/lang.te.json: every sentence of the chapter in (made-up) Telugu."""
    pack = tmp_path / "golden-pack-v1"
    shutil.copytree(conftest.FIXTURES / "golden-pack-v1", pack)
    shutil.copy(conftest.FIXTURES / "class-index.example.json", tmp_path)
    content = json.loads((pack / "content.json").read_text(encoding="utf-8"))
    sentences: list[dict[str, Any]] = [{"id": s["id"], "standard": TELUGU_TEXT, "simple": TELUGU_TEXT}
                                       for p in content["paragraphs"] for s in p["sentences"]]
    body = json.dumps({"schemaVersion": "1.0.0", "chapterId": content["chapterId"], "language": "te", "title": "ఆహారం",
                       "content": {"sentences": sentences}}, ensure_ascii=False).encode("utf-8")
    (pack / "media").mkdir(exist_ok=True)
    (pack / "media" / "lang.te.json").write_bytes(body)
    manifest = json.loads((pack / "manifest.json").read_text(encoding="utf-8"))
    manifest["files"].append({"path": "media/lang.te.json", "role": "client", "bytes": len(body),
                              "sha256": hashlib.sha256(body).hexdigest()})
    (pack / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")
    monkeypatch.setattr(conftest, "FIXTURES", tmp_path)


def test_answers_in_the_added_language(with_telugu: None, harness: Any, openapi: Any) -> None:
    hindi = harness.ask("What is chlorophyll?").json()
    response = harness.ask("What is chlorophyll?", answerLanguage="te")
    openapi.check(response, conftest.ASK, "post")
    body = response.json()
    assert body["grounded"] is True and body["paragraphIds"] == hindi["paragraphIds"]
    assert TELUGU.search(body["answer"]) and not DEVANAGARI.search(body["answer"])
    assert DEVANAGARI.search(hindi["answer"])  # the two are not served from one cache entry
    refused = harness.ask(conftest.OUT_OF_CHAPTER, answerLanguage="te").json()
    assert refused["grounded"] is False and refused["answer"] == NOT_IN_CHAPTER_TE


def test_a_telugu_question_finds_the_paragraph(with_telugu: None, harness: Any) -> None:
    body = harness.ask("పత్రహరితం అంటే ఏమిటి?", answerLanguage="te").json()
    assert body["grounded"] is True and TELUGU.search(body["answer"])


def test_a_teacher_mentioned_in_another_language_goes_to_the_model() -> None:
    assert by_rules("మా టీచర్ నిన్న చెప్పింది నాకు గుర్తు లేదు") is None
    said = "टीचर से कहना था कि चुंबक समझ नहीं आया"
    sent = from_model(IntentOutput(intent="message", message="चुंबक समझ नहीं आया"), said)
    assert sent.message == "चुंबक समझ नहीं आया"
    invented = from_model(IntentOutput(intent="message", message="मुझे छुट्टी चाहिए"), said)
    assert invented.intent == "message" and invented.message is None


def test_a_language_the_pack_does_not_have_stays_in_the_class_language(with_telugu: None, harness: Any) -> None:
    body = harness.ask(answerLanguage="kn").json()
    assert body["grounded"] is True and DEVANAGARI.search(body["answer"])
