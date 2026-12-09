from __future__ import annotations

import json

import pytest
from conftest import FIXTURES, make_settings

from app.cache import TtlCache, normalise_question
from app.errors import UpstreamUnavailable
from app.limits import DailyBudget, RateLimiter
from app.llm import FakeProvider
from app.retrieve import build_chapter, lexical_hits, retrieve, strip_markers, tokenize
from app.ulid import ALPHABET, new_ulid


@pytest.fixture(scope="module")
def chapter():
    pack = FIXTURES / "golden-pack-v1"
    content = json.loads((pack / "content.json").read_text(encoding="utf-8"))
    embeddings = json.loads((pack / "embeddings.json").read_text(encoding="utf-8"))
    return build_chapter("how-plants-make-food", 1, "hash", content, embeddings)


def test_tokenizer_keeps_devanagari_words_whole() -> None:
    assert tokenize("क्लोरोफिल क्या है?") == ["क्लोरोफिल", "क्या", "है"]
    assert tokenize("Photosynthesis, CO2 and H2O!") == ["photosynthesis", "co2", "and", "h2o"]
    assert tokenize("क\u200dष") == ["क\u200dष"]  # a joiner stays inside the word


def test_markers_become_shown_text_or_text_with_term_id() -> None:
    assert strip_markers("यह [[chlorophyll|क्लोरोफिल]] है") == "यह क्लोरोफिल है"
    assert strip_markers("[[plant-cell|कोशिका]]", with_ids=True) == "plant cell कोशिका"


def test_chapter_text_includes_equation_and_figure_material(chapter) -> None:
    by_id = {p.id: p for p in chapter.paragraphs}
    assert [p.id for p in chapter.paragraphs] == ["p001", "p002", "p003", "p004", "p005"]
    assert len(by_id["p004"].text) > len(by_id["p004"].text.split("।")[0])  # spoken equation text appended
    assert "photosynthesis" in chapter.term_ids and "chlorophyll" in chapter.term_ids
    assert chapter.vectors is not None and chapter.dimensions == 768


@pytest.mark.parametrize(("question", "expected"), [
    ("क्लोरोफिल क्या है?", "p003"), ("What is chlorophyll?", "p003"), ("पत्तियाँ हरी क्यों होती हैं? क्लोरोफिल", "p003"),
    ("What is photosynthesis?", "p002"), ("पौधे अपना खाना कैसे बनाते हैं?", "p002"),
])
def test_lexical_hits_find_the_right_paragraph(chapter, question: str, expected: str) -> None:
    hits = lexical_hits(chapter, question)
    assert expected in [p.id for p in hits] and len(hits) <= 4


@pytest.mark.parametrize("question", ["Who won the cricket world cup?", "भारत की राजधानी क्या है?", "what", "?!", "",
                                      "What do you think about football and plants and elephants?"])
def test_lexical_hits_ignore_out_of_chapter_questions(chapter, question: str) -> None:
    assert lexical_hits(chapter, question) == []


class SemanticStub:
    """Pretends to be Gemini embeddings by returning stored golden vectors."""

    semantic = True

    def __init__(self, vector: list[float] | None = None, error: Exception | None = None) -> None:
        self.vector, self.error, self.calls = vector, error, 0

    def embed(self, texts: list[str], *, kind: str) -> list[list[float]]:
        self.calls += 1
        assert kind == "query"
        if self.error:
            raise self.error
        assert self.vector is not None
        return [self.vector]


@pytest.mark.asyncio
async def test_semantic_retrieval_uses_cosine_and_threshold(chapter) -> None:
    settings = make_settings(gemini_model_embed="fixture-random-not-a-real-model")
    stored = json.loads((FIXTURES / "golden-pack-v1" / "embeddings.json").read_text(encoding="utf-8"))
    vectors = {v["paragraphId"]: v["vector"] for v in stored["vectors"]}
    near = await retrieve(chapter, "anything", SemanticStub(vectors["p003"]), settings)
    assert near.method == "semantic" and [p.id for p in near.paragraphs][0] == "p003"
    far = await retrieve(chapter, "क्लोरोफिल क्या है?", SemanticStub([1.0] + [0.0] * 767), make_settings(
        gemini_model_embed="fixture-random-not-a-real-model", min_similarity=0.99))
    assert far.method == "semantic" and far.paragraphs == []  # no lexical rescue once a semantic search ran


@pytest.mark.asyncio
async def test_semantic_falls_back_to_lexical_on_model_mismatch_or_failure(chapter) -> None:
    stub = SemanticStub([0.1] * 768)
    mismatch = await retrieve(chapter, "क्लोरोफिल क्या है?", stub, make_settings(gemini_model_embed="another-model"))
    assert mismatch.method == "lexical" and stub.calls == 0 and mismatch.paragraphs[0].id == "p003"
    failing = SemanticStub(error=UpstreamUnavailable("down"))
    settings = make_settings(gemini_model_embed="fixture-random-not-a-real-model")
    result = await retrieve(chapter, "क्लोरोफिल क्या है?", failing, settings)
    assert failing.calls == 1 and result.method == "lexical" and result.paragraphs[0].id == "p003"


@pytest.mark.asyncio
async def test_fake_provider_never_embeds_during_retrieval(chapter) -> None:
    provider = FakeProvider(DailyBudget(10))
    await retrieve(chapter, "क्लोरोफिल क्या है?", provider, make_settings())
    assert provider.embed_calls == 0


def test_normalise_question() -> None:
    assert normalise_question("  What   IS chlorophyll?? ") == "what is chlorophyll"
    assert normalise_question("क्लोरोफिल क्या है।") == "क्लोरोफिल क्या है"


def test_ttl_cache_expires_and_evicts() -> None:
    now = [0.0]
    cache: TtlCache[str, int] = TtlCache(2, 10, clock=lambda: now[0])
    cache.set("a", 1)
    cache.set("b", 2)
    cache.set("c", 3)
    assert cache.get("a") is None and cache.get("b") == 2  # least recently used goes first
    now[0] = 11
    assert cache.get("b") is None


def test_rate_limiter_refills_over_time() -> None:
    now = [0.0]
    limiter = RateLimiter(2, clock=lambda: now[0])
    assert [limiter.check("k"), limiter.check("k")] == [0, 0]
    wait = limiter.check("k")
    assert wait == 30 and limiter.check("other") == 0
    now[0] = 31
    assert limiter.check("k") == 0


def test_ulid_format_and_order() -> None:
    first, second = new_ulid(1_000), new_ulid(2_000)
    assert len(first) == 26 and set(first) <= set(ALPHABET) and first[:10] < second[:10]
    assert new_ulid() != new_ulid()
