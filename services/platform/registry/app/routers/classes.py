"""Class metadata and chapter assignment. The class index is what the learner app loads after a class code."""
from __future__ import annotations

import json
import re
from datetime import UTC, datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from ..auth import require_admin
from ..errors import ProblemError
from ..httputil import etag_matches, strong_etag
from ..storage import Storage, StoredPack, is_class_code, is_slug, sha256_bytes

router = APIRouter()
NO_CACHE = {"Cache-Control": "no-cache"}
LANGUAGE_FILE = re.compile(r"media/lang\.([a-z]{2,3})\.json")
Language = Literal["hi", "kn", "ta", "te", "mr", "bn", "gu", "ml", "or", "pa", "as"]


class TextbookChapter(BaseModel):
    model_config = ConfigDict(extra="forbid")
    number: int = Field(ge=1)
    title: str = Field(min_length=1, max_length=200)


class Textbook(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(max_length=64, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    title: str = Field(min_length=1, max_length=200)
    chapters: list[TextbookChapter] = Field(max_length=100)


class ClassBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1)
    subject: str = Field(min_length=1)
    grade: int = Field(ge=1, le=12)
    language: Language
    teacher_name: str | None = Field(default=None, alias="teacherName")
    section: str | None = Field(default=None, max_length=16)
    textbooks: list[Textbook] | None = Field(default=None, max_length=12)


class AssignBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: int = Field(ge=1)
    changelog: str | None = None
    textbook_id: str | None = Field(default=None, alias="textbookId", max_length=64, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    number: int | None = Field(default=None, ge=1)
    announce: bool = False
    cover: str | None = Field(default=None, max_length=48, pattern=r"^[a-z]+/[a-z]+/[0-9]$")


def _storage(request: Request) -> Storage:
    return request.app.state.storage


def _code_or_422(class_code: str) -> None:
    if not is_class_code(class_code):
        raise ProblemError(422, "validation_failed", "classCode must be six characters from A-Z and 0-9.",
                           errors=[{"path": "classCode", "message": "does not match ^[A-Z0-9]{6}$"}])


def _languages(pack: StoredPack) -> list[dict[str, Any]]:
    """The languages a chapter can be read in besides English, with its title in each: the class language, and every
    language the teacher approved (one media/lang.<code>.json each). `title` of the entry stays English."""
    found: dict[str, dict[str, Any]] = {}

    def title_of(path: str, pick: str) -> str | None:
        try:
            value: Any = json.loads((pack.directory / path).read_bytes())
            for key in pick.split("."):
                value = value[key]
        except (OSError, ValueError, KeyError, TypeError):
            return None
        return value if isinstance(value, str) and value else None

    own = pack.manifest["targetLanguage"]
    title = title_of("content.json", "title.target")
    if title:
        found[own] = {"language": own, "title": title}
    for path in sorted(pack.files):
        match = LANGUAGE_FILE.fullmatch(path)
        if not match or match[1] in found:
            continue
        title = title_of(path, "title")
        if title:
            found[match[1]] = {"language": match[1], "title": title}
    for code, entry in found.items():
        if f"media/lesson.{code}.json" in pack.files:
            entry["audioLesson"] = True
    return list(found.values())


def _utc_now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


@router.get("/v1/classes/{class_code}")
def get_class_index(class_code: str, request: Request) -> Response:
    raw = _storage(request).read_class_bytes(class_code)
    if raw is None:
        raise ProblemError(404, "not_found", "No class has this code.")
    etag = strong_etag(sha256_bytes(raw))
    headers = {**NO_CACHE, "ETag": etag}
    if etag_matches(request.headers.get("if-none-match"), etag):
        return Response(status_code=304, headers=headers)
    return Response(raw, media_type="application/json", headers=headers)


@router.put("/v1/classes/{class_code}", dependencies=[Depends(require_admin)])
def upsert_class(class_code: str, body: ClassBody, request: Request) -> JSONResponse:
    _code_or_422(class_code)
    storage = _storage(request)
    with storage.write_lock():
        existing = storage.read_class(class_code) or {"chapters": []}
        if existing["chapters"] and existing.get("language") not in (None, body.language):
            raise ProblemError(409, "conflict", "The language of a class cannot change once it has chapters.")
        doc: dict[str, Any] = {"classCode": class_code, "name": body.name, "subject": body.subject,
                               "grade": body.grade, "language": body.language}
        if body.teacher_name:
            doc["teacherName"] = body.teacher_name
        if body.section:
            doc["section"] = body.section
        if body.textbooks:
            doc["textbooks"] = [b.model_dump() for b in body.textbooks]
        doc["chapters"] = existing["chapters"]
        storage.write_class(class_code, doc)
    return JSONResponse(doc)


@router.delete("/v1/classes/{class_code}", status_code=204, dependencies=[Depends(require_admin)])
def delete_class(class_code: str, request: Request) -> Response:
    """Take a class away: its index and every pack stored for it. Learners who already installed a chapter keep it."""
    _code_or_422(class_code)
    storage = _storage(request)
    with storage.write_lock():
        if not storage.delete_class(class_code):
            raise ProblemError(404, "not_found", "No class has this code.")
        storage.delete_class_packs(class_code)
    return Response(status_code=204)


@router.delete("/v1/classes/{class_code}/chapters/{chapter_id}", status_code=204, dependencies=[Depends(require_admin)])
def remove_chapter(class_code: str, chapter_id: str, request: Request) -> Response:
    """Take one chapter out of a class and delete its stored packs. Removing a chapter the class does not have is fine."""
    _code_or_422(class_code)
    if not is_slug(chapter_id):
        raise ProblemError(422, "validation_failed", "chapterId must be a lowercase kebab-case slug.")
    storage = _storage(request)
    with storage.write_lock():
        doc = storage.read_class(class_code)
        if doc is None:
            raise ProblemError(404, "not_found", "No class has this code.")
        remaining = [c for c in doc["chapters"] if c["chapterId"] != chapter_id]
        if len(remaining) != len(doc["chapters"]):
            doc["chapters"] = remaining
            storage.write_class(class_code, doc)
        storage.delete_class_packs(class_code, chapter_id)
    return Response(status_code=204)


@router.put("/v1/classes/{class_code}/chapters/{chapter_id}", dependencies=[Depends(require_admin)])
def assign_chapter(class_code: str, chapter_id: str, body: AssignBody, request: Request) -> JSONResponse:
    _code_or_422(class_code)
    if not is_slug(chapter_id):
        raise ProblemError(422, "validation_failed", "chapterId must be a lowercase kebab-case slug.")
    storage = _storage(request)
    with storage.write_lock():
        doc = storage.read_class(class_code)
        if doc is None:
            raise ProblemError(404, "not_found", "No class has this code.")
        # The class's own pack (layout v2) wins; a v1 pack shared by chapterId is still accepted.
        pack = storage.read_pack(chapter_id, body.version, class_code) or storage.read_pack(chapter_id, body.version)
        if pack is None:
            raise ProblemError(404, "not_found", f"{chapter_id} version {body.version} is not stored.")
        if pack.manifest["targetLanguage"] != doc["language"]:
            pack_language = pack.manifest["targetLanguage"]
            raise ProblemError(422, "validation_failed",
                               f"The pack language ({pack_language}) differs from the class language ({doc['language']}).",
                               errors=[{"path": "language", "message": "pack and class languages must match"}])
        entry: dict[str, Any] = {
            "chapterId": chapter_id, "title": pack.manifest["title"], "version": body.version,
            "manifestUrl": pack.manifest_url,
            "publishedAt": _utc_now(), "clientBytes": pack.client_bytes,
        }
        changelog = body.changelog if body.changelog is not None else pack.manifest.get("changelog")
        if changelog:
            entry["changelog"] = changelog
        # The chapter stays where it was in its textbook unless the caller says otherwise.
        earlier = next((c for c in doc["chapters"] if c["chapterId"] == chapter_id), {})
        for key, value in (("textbookId", body.textbook_id), ("number", body.number), ("cover", body.cover)):
            if value is not None or key in earlier:
                entry[key] = value if value is not None else earlier[key]
        if body.announce:
            entry["announce"] = True
        if "media/lesson.json" in pack.files:
            entry["audioLesson"] = True
        languages = _languages(pack)
        if languages:
            entry["languages"] = languages
        others = [c for c in doc["chapters"] if c["chapterId"] != chapter_id]
        position = next((i for i, c in enumerate(doc["chapters"]) if c["chapterId"] == chapter_id), len(others))
        others.insert(position, entry)
        doc["chapters"] = others
        storage.write_class(class_code, doc)
    return JSONResponse(doc)
