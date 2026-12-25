"""POST /v1/tutor/intent: a question, a message to the teacher, "any replies?" or leaving."""
from __future__ import annotations

from typing import Any

import pytest
from conftest import CODE, ScriptedProvider, make_settings

from app.errors import QuotaExhausted, UpstreamUnavailable
from app.intent import IntentOutput, by_rules
from app.limits import next_pacific_midnight

URL = "/v1/tutor/intent"


def tell(harness: Any, text: str) -> Any:
    return harness.client.post(URL, json={"classCode": CODE, "text": text})


@pytest.mark.parametrize("text", [
    "What is a magnet?",
    "Tell me about the two poles",
    "Why do leaves look green",
    "Can you explain the answer again",
    "Which message does the chapter give?",
    "Does a magnet stop working when it is hot?",
    "what is the end of a magnet called",
])
def test_questions(text: str) -> None:
    told = by_rules(text)
    assert told is not None and told.intent == "question"


@pytest.mark.parametrize(("text", "message"), [
    ("Tell my teacher that I did not understand page four.", "I did not understand page four."),
    ("tell my teacher I will be late", "I will be late"),
    ("Please ask my teacher why the compass moved", "Why the compass moved"),
    ("Send a message to my teacher: can we do the experiment again?", "Can we do the experiment again?"),
    ("message ma'am that the audio stopped", "The audio stopped"),
    ("let my teacher know I finished", "I finished"),
    ("Can you tell Priya Menon that I liked the lesson", "I liked the lesson"),
    ("tell my science teacher the page is wrong", "The page is wrong"),
    ("Message my teacher", None),
    ("send this to my teacher", None),
    ("I want to send a message to my teacher.", None),
])
def test_messages_keep_the_students_own_words(text: str, message: str | None) -> None:
    told = by_rules(text)
    assert told is not None and (told.intent, told.message) == ("message", message)


@pytest.mark.parametrize("text", [
    "Any replies?",
    "Did my teacher reply?",
    "has my teacher replied yet",
    "Did ma'am answer my question?",
    "are there any messages from my teacher",
    "read my replies",
    "what did my teacher say?",
    "Do I have any new messages",
])
def test_replies(text: str) -> None:
    told = by_rules(text)
    assert told is not None and told.intent == "replies"


@pytest.mark.parametrize("text", [
    "Close tutor",
    "close the tutor please",
    "exit",
    "Goodbye.",
    "ok, that's all",
    "go back to the lesson",
    "stop",
])
def test_leaving(text: str) -> None:
    told = by_rules(text)
    assert told is not None and told.intent == "leave"


def test_clear_sentences_cost_no_model_call(harness: Any, openapi: Any) -> None:
    response = tell(harness, "Tell my teacher that I need help")
    assert response.status_code == 200 and response.json() == {"intent": "message", "message": "I need help"}
    openapi.check(response, URL, "post")
    assert tell(harness, "What is chlorophyll?").json() == {"intent": "question"}
    assert harness.provider.generate_calls == 0


UNCLEAR = "I think my teacher should hear that I am stuck on page four"


def test_the_model_decides_an_unclear_sentence(make_harness: Any) -> None:
    provider = ScriptedProvider(IntentOutput(intent="message", message="I am stuck on page four"))
    assert tell(make_harness(provider=provider), UNCLEAR).json() == {"intent": "message", "message": "I am stuck on page four"}
    assert provider.calls == 1


def test_words_the_student_did_not_say_are_never_offered_as_a_message(make_harness: Any) -> None:
    provider = ScriptedProvider(IntentOutput(intent="message", message="Please call my parents"))
    assert tell(make_harness(provider=provider), UNCLEAR).json() == {"intent": "message"}


@pytest.mark.parametrize("error", [UpstreamUnavailable("down"), "quota"])
def test_without_the_model_it_is_a_question(make_harness: Any, error: Any) -> None:
    from datetime import UTC, datetime
    error = QuotaExhausted(next_pacific_midnight(datetime.now(UTC))) if error == "quota" else error
    response = tell(make_harness(provider=ScriptedProvider(error=error)), UNCLEAR)
    assert response.status_code == 200 and response.json() == {"intent": "question"}


def test_bad_requests_limits_and_logs(make_harness: Any, openapi: Any, log_lines: list[str]) -> None:
    harness = make_harness(make_settings(rate_class_per_min=2))
    for body in ({"classCode": CODE}, {"classCode": CODE, "text": ""}, {"classCode": "x", "text": "hi"},
                 {"classCode": CODE, "text": "hi", "learnerId": "a"}):
        response = harness.client.post(URL, json=body)
        assert response.status_code == 422, body
        openapi.check(response, URL, "post")
    assert tell(harness, "Tell my teacher I am at Rose Lane").status_code == 200
    assert tell(harness, "Any replies?").status_code == 200
    limited = tell(harness, "Any replies?")
    assert limited.status_code == 429 and int(limited.headers["Retry-After"]) >= 1
    assert not [line for line in log_lines if "Rose" in line]
