"""Model and API-key rotation."""
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest

from app.llm.adapter import QuotaExhausted, UpstreamUnavailable
from app.llm.gemini import GeminiProvider
from app.llm.rotation import Rotator, load_models, parse_keys, quota_free_at, thinks_by_level
from app.llm.schemas import OcrOut
from tests.conftest import ROOT, make_settings

NOW = datetime(2026, 12, 12, 12, 0, tzinfo=UTC)
RESET = datetime(2026, 12, 13, 8, 0, tzinfo=UTC)  # midnight Pacific
MODELS = ["gemini-3.8-flash", "gemini-2.5-flash"]


class ApiError(Exception):
    def __init__(self, code, message="api error"):
        super().__init__(f"{code} {message}")
        self.code = code


def build(tmp_path, fails: dict):
    """Two keys, two models. `fails[(model, key)]` is raised for that pair; every attempt is recorded."""
    models_file = tmp_path / "models.json"
    models_file.write_text(json.dumps({"roles": {"hard": MODELS, "bulk": MODELS, "tts": MODELS}}), encoding="utf-8")
    settings = make_settings(tmp_path, LLM_PROVIDER="gemini", GEMINI_API_KEYS="a,b", GEMINI_MODELS_FILE=models_file)
    provider = GeminiProvider(settings, sleep=lambda _: None, clock=lambda: NOW)
    calls: list[tuple[str, int]] = []

    def stub(key):
        def generate_content(model, contents, config):
            calls.append((model, key))
            if (model, key) in fails:
                raise fails[model, key]
            assert (config.thinking_config is not None) == thinks_by_level(model)
            return SimpleNamespace(text='{"text":"ok"}')
        return SimpleNamespace(models=SimpleNamespace(generate_content=generate_content))

    provider._clients = {0: stub(0), 1: stub(1)}
    return provider, calls


def ask(provider, prompt="p"):
    return provider.generate_json(task="ocr_page", tier="hard", system="s", prompt=prompt, schema=OcrOut)


@pytest.fixture(autouse=True)
def _no_leftover_env(monkeypatch):
    for name in ("GEMINI_API_KEYS", "GEMINI_MODELS_FILE", "GEMINI_MODEL_HARD"):
        monkeypatch.setenv(name, "")


def test_a_limit_moves_to_the_next_key_then_the_next_model(tmp_path):
    limit = ApiError(429, "Please retry in 30s.")
    provider, calls = build(tmp_path, {("gemini-3.8-flash", 0): limit, ("gemini-3.8-flash", 1): limit})
    assert ask(provider).text == "ok"
    # work of the "hard" kind starts on the third key, which wraps to the first of two
    assert calls == [("gemini-3.8-flash", 0), ("gemini-3.8-flash", 1), ("gemini-2.5-flash", 0)]
    assert provider.models_used() == ["gemini-2.5-flash"]
    calls.clear()
    ask(provider, "again")
    assert calls == [("gemini-2.5-flash", 0)]  # the resting pairs are not tried again


def test_all_daily_limits_used_up_pauses_until_the_reset(tmp_path):
    daily = ApiError(429, "Quota exceeded: GenerateRequestsPerDayPerProjectPerModel")
    provider, calls = build(tmp_path, {(m, k): daily for m in MODELS for k in (0, 1)})
    with pytest.raises(QuotaExhausted) as info:
        ask(provider)
    assert info.value.retry_at == RESET and len(calls) == 4


def test_a_model_one_key_cannot_use_is_still_used_with_the_other(tmp_path):
    provider, calls = build(tmp_path, {("gemini-3.8-flash", 0): ApiError(404)})
    ask(provider)
    assert calls == [("gemini-3.8-flash", 0), ("gemini-3.8-flash", 1)]


def test_a_request_a_model_rejects_goes_to_the_next_model(tmp_path):
    provider, calls = build(tmp_path, {("gemini-3.8-flash", k): ApiError(400) for k in (0, 1)})
    ask(provider)
    assert calls == [("gemini-3.8-flash", 0), ("gemini-2.5-flash", 0)]


def test_every_key_refused_is_an_error_not_a_pause(tmp_path):
    provider, calls = build(tmp_path, {(m, k): ApiError(400, "API key not valid") for m in MODELS for k in (0, 1)})
    with pytest.raises(UpstreamUnavailable):
        ask(provider)
    assert len(calls) == 2


def test_quota_message_parsing():
    assert quota_free_at("Please retry in 23.5s.", NOW) == NOW + timedelta(seconds=23.5)
    assert quota_free_at("'retryDelay': '40s'", NOW) == NOW + timedelta(seconds=40)
    assert quota_free_at("limit: 0, retry in 5s", NOW) == RESET
    assert quota_free_at("limit: 10, retry in 5s", NOW) == NOW + timedelta(seconds=5)


def test_model_list_and_keys(tmp_path):
    path = tmp_path / "m.json"
    path.write_text('{"roles": {"bulk": ["new", "old"], "tts": []}}', encoding="utf-8")
    assert load_models(str(path), "bulk", "default") == ["new", "old"]
    assert load_models(str(path), "bulk", "old", pinned=True) == ["old", "new"]
    assert load_models(str(path), "tts", "default") == ["default"]
    assert load_models("", "bulk", "default") == ["default"]
    assert parse_keys(" a, b ,a,", "z") == ("a", "b") and parse_keys("", "z") == ("z",)


def test_the_tutor_gateway_has_the_same_rotation_code():
    ours = ROOT / "services/pipeline/app/llm/rotation.py"
    theirs = ROOT / "services/platform/tutor-gateway/app/rotation.py"
    assert Path(ours).read_text(encoding="utf-8") == theirs.read_text(encoding="utf-8")


def test_a_free_model_is_picked_with_a_clock_that_never_stands_still():
    """Linux clocks move between two reads; a coarse Windows clock often hides that."""
    ticks = iter(range(1000))
    rotator = Rotator(("a",), clock=lambda: NOW + timedelta(microseconds=next(ticks)))
    assert rotator.pick(["m"]) == ("m", 0)
