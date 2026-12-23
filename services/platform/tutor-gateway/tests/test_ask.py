from __future__ import annotations

import json
import re

import pytest
from conftest import (
    ASK,
    CHLOROPHYLL_HI,
    CODE,
    OUT_OF_CHAPTER,
    ScriptedProvider,
    ask_body,
    make_settings,
    output,
)

from app.errors import UpstreamUnavailable
from app.limits import DailyBudget
from app.llm import FakeProvider

NOT_IN_CHAPTER_HI = "यह बात इस अध्याय में नहीं है। आप यह सवाल शिक्षक को भेज सकते हैं।"
ULID = re.compile(r"^[0-9A-HJKMNP-TV-Z]{26}$")
DEVANAGARI = re.compile(r"[\u0900-\u097F]")


def test_grounded_hindi_answer_for_the_chlorophyll_question(harness, openapi) -> None:
    response = harness.ask()
    openapi.check(response, ASK, "post")
    assert response.status_code == 200
    body = response.json()
    assert body["grounded"] is True and body["canEscalate"] is False
    assert body["paragraphIds"] == ["p003"]
    assert ULID.match(body["answerId"])
    assert "[[chlorophyll|क्लोरोफिल]]" in body["answer"] and DEVANAGARI.search(body["answer"])
    assert harness.provider.generate_calls == 1


def test_english_question_is_answered_from_the_hindi_chapter(harness, openapi) -> None:
    response = harness.ask("What is chlorophyll?", readingLevel="standard")
    openapi.check(response, ASK, "post")
    assert response.json()["grounded"] is True and response.json()["paragraphIds"] == ["p003"]


def test_answer_language_english_answers_from_the_english_source(harness, openapi) -> None:
    hindi = harness.ask("What is chlorophyll?").json()
    english = harness.ask("What is chlorophyll?", answerLanguage="en")
    openapi.check(english, ASK, "post")
    body = english.json()
    assert body["grounded"] is True and body["paragraphIds"] == ["p003"]
    assert "chlorophyll" in body["answer"] and not DEVANAGARI.search(body["answer"])
    assert DEVANAGARI.search(hindi["answer"])  # the two are not served from one cache entry
    refused = harness.ask(OUT_OF_CHAPTER, answerLanguage="en").json()
    assert refused["grounded"] is False and refused["answer"].startswith("This is not in this chapter.")


def test_out_of_chapter_question_is_refused_with_zero_model_calls(harness, openapi) -> None:
    for question in (OUT_OF_CHAPTER, "भारत की राजधानी क्या है?"):
        response = harness.ask(question)
        openapi.check(response, ASK, "post")
        body = response.json()
        assert response.status_code == 200
        assert body["grounded"] is False and body["canEscalate"] is True
        assert body["answer"] == NOT_IN_CHAPTER_HI and body["paragraphIds"] == [] and ULID.match(body["answerId"])
    assert harness.provider.usage()["requestsToday"] == 0
    assert harness.provider.generate_calls == 0 and harness.provider.embed_calls == 0


def test_invented_paragraph_id_is_dropped(make_harness, openapi) -> None:
    provider = ScriptedProvider(output("[[chlorophyll|क्लोरोफिल]] पत्तियों का हरा पदार्थ है।", ["p003", "p999"]))
    response = make_harness(provider=provider).ask()
    openapi.check(response, ASK, "post")
    assert response.json()["grounded"] is True and response.json()["paragraphIds"] == ["p003"]


def test_answer_citing_only_invented_ids_is_not_grounded(make_harness) -> None:
    provider = ScriptedProvider(output("पत्तियों का हरा पदार्थ।", ["p999"]))
    body = make_harness(provider=provider).ask().json()
    assert body["grounded"] is False and body["answer"] == NOT_IN_CHAPTER_HI and body["canEscalate"] is True


def test_model_saying_not_grounded_gets_the_fixed_message(make_harness) -> None:
    provider = ScriptedProvider(output("", [], grounded=False))
    body = make_harness(provider=provider).ask().json()
    assert body["grounded"] is False and body["answer"] == NOT_IN_CHAPTER_HI and provider.calls == 1


def test_unknown_term_markers_are_reduced_to_their_text(make_harness) -> None:
    provider = ScriptedProvider(output("[[ghost|भूत]] और [[chlorophyll|क्लोरोफिल]] पत्तियों में होता है।", ["p003"]))
    answer = make_harness(provider=provider).ask().json()["answer"]
    assert "[[ghost" not in answer and "भूत" in answer and "[[chlorophyll|क्लोरोफिल]]" in answer


def test_answer_in_the_wrong_language_is_refused(make_harness) -> None:
    provider = ScriptedProvider(output("Chlorophyll is the green substance in leaves.", ["p003"]))
    body = make_harness(provider=provider).ask().json()
    assert body["grounded"] is False and body["answer"] == NOT_IN_CHAPTER_HI


def test_long_answers_are_truncated_and_follow_ups_limited(make_harness) -> None:
    long_text = "पत्तियों में क्लोरोफिल होता है। " * 200
    follow = ["प्रकाश संश्लेषण कहाँ होता है?", "  ", "क्लोरोफिल कहाँ मिलता है?", "तीसरा सवाल?"]
    body = make_harness(provider=ScriptedProvider(output(long_text, ["p003"], follow_ups=follow))).ask().json()
    assert len(body["answer"]) <= 1500 and body["answer"].endswith("।")
    assert body["followUps"] == ["प्रकाश संश्लेषण कहाँ होता है?", "क्लोरोफिल कहाँ मिलता है?"]


def test_answer_cache_hit_costs_no_request(harness) -> None:
    first = harness.ask()
    second = harness.ask("  क्लोरोफिल  क्या है  ")  # same question after normalisation
    assert second.status_code == 200
    assert harness.provider.generate_calls == 1 and harness.provider.usage()["requestsToday"] == 1
    assert second.json()["answer"] == first.json()["answer"]
    assert second.json()["answerId"] != first.json()["answerId"]
    harness.ask(mode="exam_revision")  # another mode is a different cache entry
    assert harness.provider.generate_calls == 2


def test_questions_with_history_skip_the_cache(harness) -> None:
    history = [{"role": "learner", "text": "प्रकाश संश्लेषण क्या है?"}, {"role": "tutor", "text": "पौधे भोजन बनाते हैं।"}]
    harness.ask(history=history)
    harness.ask(history=history)
    assert harness.provider.generate_calls == 2


def test_guided_hints_never_returns_a_final_answer_only(harness) -> None:
    hint = harness.ask(mode="guided_hints").json()
    assert hint["grounded"] is True and hint["answer"].startswith("[hint] ") and "?" in hint["answer"]
    assert hint["paragraphIds"] == ["p003"]
    points = harness.ask(mode="exam_revision").json()["answer"]
    assert points.startswith("[points] ") and "1." in points
    check = harness.ask(mode="check_understanding").json()
    assert check["grounded"] is True and check["answer"].startswith("[check] ") and check["answer"].endswith("?")
    assert check["paragraphIds"] == ["p003"]
    plain = harness.ask(mode="new_to_this").json()["answer"]
    assert not plain.startswith("[hint]") and "?" not in plain.split("।")[0]


def test_rate_limit_per_class_and_per_ip(make_harness, openapi) -> None:
    by_class = make_harness(make_settings(rate_class_per_min=2))
    assert [by_class.ask().status_code for _ in range(2)] == [200, 200]
    blocked = by_class.ask()
    openapi.check(blocked, ASK, "post")
    assert blocked.status_code == 429 and blocked.json()["code"] == "quota_exhausted"
    assert int(blocked.headers["retry-after"]) >= 1
    assert blocked.json()["retryAfterSeconds"] == int(blocked.headers["retry-after"])

    by_ip = make_harness(make_settings(rate_ip_per_min=1))
    assert by_ip.ask().status_code == 200
    assert by_ip.ask().status_code == 429


def test_fake_quota_after_gives_429_and_cached_answers_still_work(make_harness, openapi) -> None:
    harness = make_harness(make_settings(fake_quota_after=1))
    assert harness.ask().status_code == 200
    exhausted = harness.ask("प्रकाश संश्लेषण क्या है?")
    openapi.check(exhausted, ASK, "post")
    assert exhausted.status_code == 429 and exhausted.json()["code"] == "quota_exhausted"
    assert int(exhausted.headers["retry-after"]) >= 1
    assert harness.ask().status_code == 200  # served from the answer cache


def test_daily_budget_gives_429(make_harness) -> None:
    settings = make_settings(daily_request_budget=1)
    provider = FakeProvider(DailyBudget(1))
    harness = make_harness(settings, provider)
    assert harness.ask().status_code == 200
    assert harness.ask("प्रकाश संश्लेषण क्या है?").status_code == 429


def test_upstream_error_gives_503(make_harness, openapi) -> None:
    response = make_harness(provider=ScriptedProvider(error=UpstreamUnavailable("down"))).ask()
    openapi.check(response, ASK, "post")
    assert response.status_code == 503 and response.json()["code"] == "upstream_unavailable"


def test_model_timeout_gives_503(make_harness) -> None:
    harness = make_harness(make_settings(ask_timeout_seconds=0.2), ScriptedProvider(output("x", ["p003"]), delay=1.0))
    assert harness.ask().status_code == 503


def test_unexpected_model_garbage_is_never_a_500(make_harness) -> None:
    from app.errors import InvalidOutput

    response = make_harness(provider=ScriptedProvider(error=InvalidOutput("bad json"))).ask()
    assert response.status_code == 503


def test_request_validation_gives_422(harness, openapi) -> None:
    bad_bodies = [
        {k: v for k, v in ask_body().items() if k != "question"},
        ask_body("x" * 501), ask_body(""), ask_body(mode="chatty"), ask_body(readingLevel="source"),
        ask_body(classCode="abc"), ask_body(chapterVersion=0), ask_body(history=[{"role": "robot", "text": "hi"}]),
        ["not", "an", "object"],
    ]
    for body in bad_bodies:
        response = harness.client.post(ASK, json=body)
        openapi.check(response, ASK, "post")
        assert response.status_code == 422 and response.json()["code"] == "validation_failed", body
        assert response.json()["errors"]
    broken = harness.client.post(ASK, content=b"{not json", headers={"Content-Type": "application/json"})
    assert broken.status_code == 422 and broken.json()["code"] == "validation_failed"
    huge = harness.client.post(ASK, content=b" " * (70 * 1024), headers={"Content-Type": "application/json"})
    assert huge.status_code == 413 and huge.json()["code"] == "payload_too_large"
    assert harness.provider.usage()["requestsToday"] == 0


def test_unknown_class_chapter_or_version_gives_404(harness, openapi) -> None:
    for overrides in ({"classCode": "ZZZZZZ"}, {"chapterId": "no-such-chapter"}, {"chapterVersion": 2}):
        response = harness.ask(**overrides)
        openapi.check(response, ASK, "post")
        assert response.status_code == 404 and response.json()["code"] == "not_found", overrides


def test_older_requested_version_is_answered_when_class_lists_a_newer_one(make_harness) -> None:
    harness = make_harness(listed_version=2)
    assert harness.ask(chapterVersion=1).json()["grounded"] is True
    assert harness.ask(chapterVersion=2).json()["grounded"] is True
    assert harness.ask(chapterVersion=3).status_code == 404
    assert any(h.startswith("public:1:content.json") for h in harness.registry.state.hits)


def test_registry_down_gives_503_not_500(harness) -> None:
    harness.registry.state.fail = 503
    response = harness.ask()
    assert response.status_code == 503 and response.json()["code"] == "upstream_unavailable"


def test_chapter_data_is_cached_and_embeddings_use_the_internal_route(harness) -> None:
    harness.ask()
    harness.ask("What is photosynthesis?")
    harness.ask("What is chlorophyll?")
    hits = harness.registry.state.hits
    assert hits.count("public:1:content.json") == 1 and hits.count("internal:1:embeddings.json") == 1
    assert hits.count(f"class:{CODE}") == 1  # class index cached for 60 s
    assert "public:1:embeddings.json" not in hits


def test_missing_embeddings_fall_back_to_lexical_retrieval(harness) -> None:
    # a wrong service token makes the internal route answer 401; the question must still be answered
    harness.client.app.state.registry._token = "wrong"
    assert harness.ask().json()["grounded"] is True
    assert "internal:1:embeddings.json" in harness.registry.state.hits


def test_no_question_text_in_logs(harness, log_lines) -> None:
    secret = "क्लोरोफिल क्या है और यह क्यों हरा होता है?"
    harness.ask(secret, history=[{"role": "learner", "text": "मेरा पुराना सवाल"}])
    harness.ask(OUT_OF_CHAPTER)
    text = "\n".join(log_lines)
    assert "क्लोरोफिल क्या" not in text and "मेरा पुराना" not in text and "cricket" not in text
    entries = [json.loads(line) for line in log_lines]
    asked = [e for e in entries if e["msg"] == "ask answered"]
    assert asked and {"requestId", "chapterId", "ms", "grounded", "questionHash"} <= set(asked[0])
    assert all(e["service"] == "tutor-gateway" and e["ts"].endswith("Z") for e in entries)
    assert CODE not in text


def test_health_cors_and_request_id(harness, openapi) -> None:
    health = harness.client.get("/v1/health", headers={"X-Request-Id": "req-1"})
    openapi.check(health, "/v1/health", "get")
    assert health.json() == {"status": "ok", "provider": "fake"} and health.headers["x-request-id"] == "req-1"
    cors = harness.client.post(ASK, json=ask_body(), headers={"Origin": "http://localhost:5105"})
    assert cors.headers["access-control-allow-origin"] == "http://localhost:5105"
    assert "retry-after" in cors.headers.get("access-control-expose-headers", "").lower()
    assert "access-control-allow-origin" not in harness.client.post(ASK, json=ask_body(), headers={"Origin": "http://x.test"}).headers


@pytest.mark.parametrize("question", [CHLOROPHYLL_HI, "What is photosynthesis?", "प्रकाश संश्लेषण क्या है?"])
def test_response_shape_matches_ask_response(harness, question: str) -> None:
    body = harness.ask(question).json()
    assert set(body) == {"answerId", "grounded", "answer", "paragraphIds", "followUps", "canEscalate"}
    assert body["canEscalate"] is (not body["grounded"]) and body["paragraphIds"]
