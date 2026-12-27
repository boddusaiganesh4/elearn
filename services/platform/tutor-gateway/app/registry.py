"""Registry client: class index (cached 60 s), chapter content from the public path, embeddings from /internal."""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import random
import re
from dataclasses import replace
from typing import Any

import httpx

from .cache import TtlCache
from .errors import ProblemError, UpstreamUnavailable
from .obs import log
from .retrieve import ChapterData, build_chapter, build_translation

CACHE_SECONDS = 60.0
KEEP_CHAPTERS = 20
RETRY_STATUSES = frozenset({502, 503, 504})
LANGUAGE_FILE = re.compile(r"media/lang\.([a-z]{2,3})\.json")


class RegistryClient:
    def __init__(self, base_url: str, service_token: str, *, transport: httpx.AsyncBaseTransport | None = None,
                 backoffs: tuple[float, ...] = (0.5, 1.0)) -> None:
        self._http = httpx.AsyncClient(base_url=base_url, transport=transport, timeout=httpx.Timeout(10.0, connect=3.0))
        self._token, self._backoffs = service_token, backoffs
        self._indexes: TtlCache[str, dict[str, Any]] = TtlCache(500, CACHE_SECONDS)
        self._hashes: TtlCache[str, str] = TtlCache(500, CACHE_SECONDS)
        self._chapters: TtlCache[tuple[str, str], ChapterData] = TtlCache(KEEP_CHAPTERS, None)

    async def aclose(self) -> None:
        await self._http.aclose()

    async def _get(self, path: str, headers: dict[str, str] | None = None) -> httpx.Response:
        """GET with 3 tries (retrying only network errors and 502/503/504), as the architecture page requires."""
        failure = "no attempt"
        for attempt in range(len(self._backoffs) + 1):
            if attempt:
                delay = self._backoffs[attempt - 1]
                await asyncio.sleep(delay + random.uniform(0, delay / 4))
            try:
                response = await self._http.get(path, headers=headers)
            except httpx.HTTPError as exc:
                failure = type(exc).__name__
                continue
            if response.status_code in RETRY_STATUSES:
                failure = f"HTTP {response.status_code}"
                continue
            return response
        log(logging.WARNING, "registry unavailable", path_kind=path.split("/")[1], error=failure)
        raise UpstreamUnavailable("the registry could not be reached")

    async def _class_index(self, class_code: str) -> dict[str, Any]:
        cached = self._indexes.get(class_code)
        if cached is not None:
            return cached
        response = await self._get(f"/v1/classes/{class_code}")
        if response.status_code == 404:
            raise ProblemError(404, "not_found", "No class has this code.")
        if response.status_code != 200:
            raise UpstreamUnavailable(f"registry answered {response.status_code} for the class index")
        index: dict[str, Any] = response.json()
        self._indexes.set(class_code, index)
        return index

    async def _manifest(self, prefix: str, chapter_id: str, version: int) -> dict[str, Any]:
        response = await self._get(f"{prefix}/manifest.json")
        if response.status_code == 404:
            raise ProblemError(404, "not_found", f"{chapter_id} version {version} is not stored.")
        if response.status_code != 200:
            raise UpstreamUnavailable(f"registry answered {response.status_code} for the manifest")
        manifest: dict[str, Any] = response.json()
        return manifest

    async def _json_file(self, path: str, manifest: dict[str, Any], name: str, headers: dict[str, str] | None = None) -> Any:
        response = await self._get(path, headers)
        if response.status_code == 404:
            raise ProblemError(404, "not_found", f"{name} is not in this pack.")
        if response.status_code != 200:
            raise UpstreamUnavailable(f"registry answered {response.status_code} for {name}")
        expected = next((f["sha256"] for f in manifest["files"] if f["path"] == name), None)
        if expected and hashlib.sha256(response.content).hexdigest() != expected:
            raise UpstreamUnavailable(f"{name} does not match its manifest hash")
        return json.loads(response.content)

    async def _embeddings(self, prefix: str, chapter_id: str, manifest: dict[str, Any]) -> dict[str, Any] | None:
        """Embeddings are optional: any failure means lexical retrieval, never a failed question."""
        path = f"/internal{prefix}/embeddings.json"
        try:
            found: dict[str, Any] = await self._json_file(path, manifest, "embeddings.json", {"X-Service-Token": self._token})
            return found
        except (ProblemError, UpstreamUnavailable, ValueError) as exc:
            log(logging.WARNING, "embeddings not loaded, using lexical retrieval", chapterId=chapter_id, error=type(exc).__name__)
            return None

    async def _chapter(self, prefix: str, chapter_id: str, version: int) -> ChapterData:
        """prefix is the pack folder URL; caches key on it, so two classes' packs with one chapterId never mix."""
        manifest: dict[str, Any] | None = None
        content_hash = self._hashes.get(prefix)
        if content_hash is None:
            manifest = await self._manifest(prefix, chapter_id, version)
            content_hash = manifest["contentHash"]
            self._hashes.set(prefix, content_hash)
        cached = self._chapters.get((prefix, content_hash))
        if cached is not None:
            return cached
        manifest = manifest or await self._manifest(prefix, chapter_id, version)
        content = await self._json_file(f"{prefix}/content.json", manifest, "content.json")
        embeddings = await self._embeddings(prefix, chapter_id, manifest)
        data = build_chapter(chapter_id, version, content_hash, content, embeddings)
        added = frozenset(found[1] for f in manifest["files"] if (found := LANGUAGE_FILE.fullmatch(f["path"])))
        data = replace(data, added=added)
        self._chapters.set((prefix, content_hash), data)
        return data

    async def translated(self, prefix: str, chapter: ChapterData, language: str) -> ChapterData:
        """The chapter in one of its added languages. Any failure leaves it in the class language."""
        key = (f"{prefix}#{language}", chapter.content_hash)
        cached = self._chapters.get(key)
        if cached is not None:
            return cached
        name = f"media/lang.{language}.json"
        try:
            manifest = await self._manifest(prefix, chapter.chapter_id, chapter.version)
            content = await self._json_file(f"{prefix}/content.json", manifest, "content.json")
            lang_file = await self._json_file(f"{prefix}/{name}", manifest, name)
            data = build_translation(chapter, content, lang_file)
        except (ProblemError, UpstreamUnavailable, ValueError, KeyError) as exc:
            log(logging.WARNING, "language file not loaded, answering in the class language",
                chapterId=chapter.chapter_id, language=language, error=type(exc).__name__)
            return chapter
        self._chapters.set(key, data)
        return data

    async def resolve(self, class_code: str, chapter_id: str, version: int, language: str | None = None) -> ChapterData:
        """The chapter at the requested version, if the class lists that chapter at that version or newer. In `language`
        when the teacher added it to that version."""
        index = await self._class_index(class_code)
        entry = next((c for c in index["chapters"] if c["chapterId"] == chapter_id), None)
        if entry is None or entry["version"] < version:
            raise ProblemError(404, "not_found", "This class does not have that chapter version.")
        prefix = pack_prefix(entry.get("manifestUrl", ""), class_code, chapter_id, version)
        chapter = await self._chapter(prefix, chapter_id, version)
        if language and language != chapter.language and language in chapter.added:
            return await self.translated(prefix, chapter, language)
        return chapter


def pack_prefix(manifest_url: str, class_code: str, chapter_id: str, version: int) -> str:
    """Folder of the requested version, in the layout the class index uses (v2 /class-packs or v1 /packs)."""
    if manifest_url.startswith(f"/class-packs/{class_code}/{chapter_id}/"):
        return f"/class-packs/{class_code}/{chapter_id}/{version}"
    return f"/packs/{chapter_id}/{version}"
