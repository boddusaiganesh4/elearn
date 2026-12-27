"""Chapter data and retrieval: cosine over embeddings.json, or a lexical fallback (Unicode-aware tokens, idf coverage)."""
from __future__ import annotations

import logging
import math
import re
import unicodedata
from dataclasses import dataclass, field, replace
from typing import Any, Protocol

import numpy as np
from fastapi.concurrency import run_in_threadpool

from .config import Settings
from .errors import UpstreamUnavailable
from .obs import log

TOP_K = 4
# Share of the question's idf weight that a paragraph must cover on the lexical path. Calibrate on the real chapter.
LEXICAL_MIN_COVERAGE = 0.5
MARKER_RE = re.compile(r"\[\[([a-z0-9]+(?:-[a-z0-9]+)*)\|([^\]]+)\]\]")
JOINERS = "\u200c\u200d"  # ZWNJ and ZWJ are part of Indic words and must not split them
ENGLISH_STOPWORDS = (
    "a an the of in on at to for from by with and or but is are was were be been am do does did what which who whom whose "
    "why how when where this that these those it its i you he she we they my your me tell about please can could would "
    "should explain define meaning mean"
)
HINDI_STOPWORDS = (
    "है हैं था थी थे हो होता होती होते क्या कैसे क्यों कौन कहाँ कहां कब कि की के का को में से पर और या यह वह ये वो एक "
    "ने भी तो ही हम आप मैं मुझे बताओ बताइए बताएं समझाओ समझाइए"
)
TELUGU_STOPWORDS = "ఏమిటి ఎలా ఎందుకు ఎవరు ఎక్కడ ఎప్పుడు ఏ ఒక ఇది అది ఈ ఆ మరియు లేదా కోసం గురించి నాకు చెప్పు చెప్పండి వివరించు వివరించండి అంటే"
KANNADA_STOPWORDS = "ಏನು ಹೇಗೆ ಏಕೆ ಯಾರು ಎಲ್ಲಿ ಯಾವಾಗ ಯಾವ ಒಂದು ಇದು ಅದು ಈ ಆ ಮತ್ತು ಅಥವಾ ಬಗ್ಗೆ ನನಗೆ ಹೇಳಿ ವಿವರಿಸಿ ಎಂದರೇನು ಎಂದರೆ"
STOPWORDS = frozenset(" ".join((ENGLISH_STOPWORDS, HINDI_STOPWORDS, TELUGU_STOPWORDS, KANNADA_STOPWORDS)).split())


def strip_markers(text: str, *, with_ids: bool = False) -> str:
    """[[id|shown]] becomes the shown text (and, for search, the English term id too)."""
    if with_ids:
        return MARKER_RE.sub(lambda m: f"{m.group(1).replace('-', ' ')} {m.group(2)}", text)
    return MARKER_RE.sub(lambda m: m.group(2), text)


def tokenize(text: str) -> list[str]:
    """Words made of letters, digits and combining marks, so Devanagari vowel signs never split a word."""
    tokens: list[str] = []
    current: list[str] = []
    for ch in unicodedata.normalize("NFC", text).casefold():
        if ch.isalnum() or unicodedata.category(ch).startswith("M") or ch in JOINERS:
            current.append(ch)
        elif current:
            tokens.append("".join(current))
            current = []
    if current:
        tokens.append("".join(current))
    return tokens


STEM_LENGTH = 6


def _stem(token: str) -> str:
    """Light stemming: drop an English plural 's'; keep the first 6 characters of long Indic words (inflection endings differ)."""
    if token.isascii():
        return token[:-1] if len(token) > 3 and token.endswith("s") and not token.endswith("ss") else token
    return token[:STEM_LENGTH] if len(token) > STEM_LENGTH else token


def content_tokens(text: str) -> list[str]:
    return [_stem(t) for t in tokenize(text) if t not in STOPWORDS and (len(t) > 1 or not t.isascii())]


@dataclass(frozen=True)
class Paragraph:
    id: str
    kind: str
    text: str  # standard-level text with [[term|shown]] markers, plus spoken equation or figure text
    tokens: frozenset[str]
    english: str = ""  # the same in English: the source text, plus English equation or figure text when the pack has it


@dataclass
class ChapterData:
    chapter_id: str
    version: int
    content_hash: str
    language: str
    paragraphs: list[Paragraph]
    term_ids: frozenset[str]
    doc_freq: dict[str, int]
    vector_ids: list[str] = field(default_factory=list)
    vectors: np.ndarray | None = None
    embed_model: str = ""
    added: frozenset[str] = frozenset()  # languages the pack has a media/lang.<code>.json for

    @property
    def dimensions(self) -> int:
        return 0 if self.vectors is None else int(self.vectors.shape[1])


def _paragraph(p: dict[str, Any], equations: dict[str, Any], figures: dict[str, Any], english: dict[str, Any]) -> Paragraph:
    sentences = p["sentences"]
    shown = [s["standard"] for s in sentences]
    searchable = [s["source"] for s in sentences]
    searchable += [strip_markers(s[k], with_ids=True) for s in sentences for k in ("standard", "simple")]
    extras: list[str] = []
    if p.get("equationId") in equations:
        extras += list(equations[p["equationId"]].get("spoken", []))
    if p.get("figureId") in figures:
        figure = figures[p["figureId"]]
        extras += [figure["alt"], figure["longDescription"]]
    text = " ".join(shown + extras).strip()
    in_english = [s["source"] for s in sentences]
    spoken = {e["id"]: e["spoken"] for e in english.get("equations", [])}
    described = {f["id"]: f for f in english.get("figures", [])}
    in_english += spoken.get(p.get("equationId"), [])
    if p.get("figureId") in described:
        in_english += [described[p["figureId"]]["alt"], described[p["figureId"]]["longDescription"]]
    tokens = frozenset(content_tokens(" ".join(searchable + extras)))
    return Paragraph(p["id"], p["kind"], text, tokens, " ".join(in_english).strip())


def build_chapter(chapter_id: str, version: int, content_hash: str, content: dict[str, Any],
                  embeddings: dict[str, Any] | None) -> ChapterData:
    equations = {e["id"]: e for e in content.get("equations", [])}
    figures = {f["id"]: f for f in content.get("figures", [])}
    paragraphs = [_paragraph(p, equations, figures, content.get("english", {})) for p in content["paragraphs"]]
    doc_freq: dict[str, int] = {}
    for p in paragraphs:
        for token in p.tokens:
            doc_freq[token] = doc_freq.get(token, 0) + 1
    all_text = " ".join(s[k] for p in content["paragraphs"] for s in p["sentences"] for k in ("standard", "simple"))
    data = ChapterData(chapter_id, version, content_hash, content["targetLanguage"], paragraphs,
                       frozenset(m.group(1) for m in MARKER_RE.finditer(all_text)), doc_freq)
    known = {p.id for p in paragraphs}
    rows = [v for v in (embeddings or {}).get("vectors", []) if v["paragraphId"] in known]
    if embeddings and rows:
        matrix = np.asarray([v["vector"] for v in rows], dtype=np.float32)
        norms = np.linalg.norm(matrix, axis=1, keepdims=True)
        data.vectors = matrix / np.where(norms == 0, 1.0, norms)
        data.vector_ids = [v["paragraphId"] for v in rows]
        data.embed_model = embeddings["model"]
    return data


def build_translation(chapter: ChapterData, content: dict[str, Any], lang_file: dict[str, Any]) -> ChapterData:
    """The same chapter with the text of one added language, matched to the paragraphs by id. A paragraph keeps its
    other words for search, so a question in English or in the class language still finds it. Embeddings stay as they
    are: they are made for the meaning, not the language."""
    text = lang_file.get("content", {})
    sentences = {s["id"]: s for s in text.get("sentences", [])}
    equations = {e["id"]: e for e in text.get("equations", [])}
    figures = {f["id"]: f for f in text.get("figures", [])}
    paragraphs: list[Paragraph] = []
    for source, known in zip(content["paragraphs"], chapter.paragraphs, strict=True):
        found = [sentences.get(s["id"]) for s in source["sentences"]]
        shown = [f["standard"] if f else s["standard"] for f, s in zip(found, source["sentences"], strict=True)]
        searchable = [strip_markers(f[k], with_ids=True) for f in found if f for k in ("standard", "simple")]
        extras = list(equations.get(source.get("equationId"), {}).get("spoken", []))
        if figure := figures.get(source.get("figureId")):
            extras += [figure["alt"], figure["longDescription"]]
        tokens = known.tokens | frozenset(content_tokens(" ".join(searchable + extras)))
        paragraphs.append(Paragraph(known.id, known.kind, " ".join(shown + extras).strip(), tokens, known.english))
    doc_freq: dict[str, int] = {}
    for p in paragraphs:
        for token in p.tokens:
            doc_freq[token] = doc_freq.get(token, 0) + 1
    terms = frozenset(m.group(1) for f in sentences.values() for k in ("standard", "simple") for m in MARKER_RE.finditer(f[k]))
    return replace(chapter, language=lang_file["language"], paragraphs=paragraphs, doc_freq=doc_freq,
                   term_ids=chapter.term_ids | terms)


def lexical_hits(chapter: ChapterData, question: str) -> list[Paragraph]:
    """Paragraphs covering at least LEXICAL_MIN_COVERAGE of the question's idf weight, best first, at most TOP_K."""
    wanted = list(dict.fromkeys(content_tokens(question)))
    count = len(chapter.paragraphs)
    if not wanted or count == 0:
        return []
    weight = {t: math.log(1 + (count - chapter.doc_freq.get(t, 0) + 0.5) / (chapter.doc_freq.get(t, 0) + 0.5)) for t in wanted}
    total = sum(weight.values())
    scored = [(sum(w for t, w in weight.items() if t in p.tokens) / total, -i, p) for i, p in enumerate(chapter.paragraphs)]
    keep = sorted((s for s in scored if s[0] >= LEXICAL_MIN_COVERAGE), key=lambda s: (s[0], s[1]), reverse=True)
    return [p for _, _, p in keep[:TOP_K]]


def semantic_hits(chapter: ChapterData, query_vector: list[float], min_similarity: float) -> list[Paragraph]:
    assert chapter.vectors is not None
    query = np.asarray(query_vector, dtype=np.float32)
    norm = float(np.linalg.norm(query))
    if norm == 0:
        return []
    scores = chapter.vectors @ (query / norm)
    by_id = {p.id: p for p in chapter.paragraphs}
    order = np.argsort(-scores)[:TOP_K]
    return [by_id[chapter.vector_ids[i]] for i in order if scores[i] >= min_similarity]


class Embedder(Protocol):
    semantic: bool

    def embed(self, texts: list[str], *, kind: str) -> list[list[float]]: ...


@dataclass(frozen=True)
class Retrieval:
    paragraphs: list[Paragraph]
    method: str  # semantic | lexical


def _vector_mismatch(chapter: ChapterData, settings: Settings) -> str | None:
    if chapter.vectors is None:
        return "no embeddings for this chapter"
    if chapter.dimensions != 768:
        return f"embeddings have {chapter.dimensions} dimensions, expected 768"
    if chapter.embed_model != settings.gemini_model_embed:
        return "embeddings were made with a different model than GEMINI_MODEL_EMBED"
    return None


async def retrieve(chapter: ChapterData, question: str, provider: Embedder, settings: Settings) -> Retrieval:
    """Semantic search when the provider has real embeddings and they match; otherwise the lexical path.

    A semantic search that finds nothing above MIN_SIMILARITY is final (out of chapter). QuotaExhausted propagates.
    """
    if provider.semantic:
        mismatch = _vector_mismatch(chapter, settings)
        if mismatch is None:
            try:
                vector = (await run_in_threadpool(provider.embed, [question], kind="query"))[0]
                return Retrieval(semantic_hits(chapter, vector, settings.min_similarity), "semantic")
            except UpstreamUnavailable:
                log(logging.WARNING, "embedding failed, using lexical retrieval", chapterId=chapter.chapter_id)
        else:
            log(logging.WARNING, "semantic retrieval unavailable, using lexical retrieval", reason=mismatch)
    return Retrieval(lexical_hits(chapter, question), "lexical")
