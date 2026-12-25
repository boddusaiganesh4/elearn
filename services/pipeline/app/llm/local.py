"""Optional offline provider (Ref 05 section 7). Every heavy dependency is optional and detected lazily.

A task whose model is not installed raises LocalModelMissing (an UpstreamUnavailable), so jobs fail
clearly instead of degrading silently. Not exercised against real models in this build.
"""
import importlib.util
import io
import json
import wave
from pathlib import Path

from pydantic import BaseModel

from app.config import LANGUAGE_NAMES, Settings
from app.llm.adapter import BaseProvider, UpstreamUnavailable, l2_normalise

MMS_CODES = {"hi": "hin", "kn": "kan", "ta": "tam", "te": "tel", "mr": "mar", "bn": "ben",
             "gu": "guj", "ml": "mal", "or": "ory", "pa": "pan", "as": "asm"}


class LocalModelMissing(UpstreamUnavailable):
    pass


def _installed(module: str) -> bool:
    return importlib.util.find_spec(module) is not None


class LocalProvider(BaseProvider):
    name = "local"
    confidence_cap = 0.7

    def __init__(self, settings: Settings):
        super().__init__(settings, None)
        self._llm = None
        self._embedder = None

    def model_for(self, tier: str) -> str:
        return Path(self.settings.local_llm_gguf).name or "local-llm"

    def embed_model(self) -> str:
        return self.settings.local_embed_model or "local-embed"

    def tts_model(self) -> str:
        return "facebook/mms-tts"

    def status(self) -> dict[str, str]:
        """For tools-local/benchmark.py: 'ok' or 'not installed: <why>' per capability."""
        s = self.settings
        gguf = "ok" if s.local_llm_gguf and Path(s.local_llm_gguf).is_file() and _installed("llama_cpp") \
            else "not installed: set LOCAL_LLM_GGUF to a GGUF file and install llama-cpp-python"
        translate = "not implemented: IndicTrans2 is not wired in this build; translation uses LOCAL_LLM_GGUF"
        tts = "ok" if _installed("transformers") and _installed("torch") else "not installed: transformers + torch (MMS-TTS)"
        embed = "ok" if s.local_embed_model and _installed("sentence_transformers") \
            else "not installed: set LOCAL_EMBED_MODEL and install sentence-transformers"
        return {"translate": translate, "llm": gguf, "tts": tts, "embed": embed}

    # ---- generation (llama.cpp with JSON-schema grammar) -----------------------
    def _generate(self, *, task, tier, system, prompt, schema: type[BaseModel], images, thinking) -> str:
        if images:
            raise LocalModelMissing("local model not installed: vision model for page images")
        path = self.settings.local_llm_gguf
        if not path or not Path(path).is_file() or not _installed("llama_cpp"):
            raise LocalModelMissing("local model not installed: LOCAL_LLM_GGUF (llama-cpp-python)")
        if self._llm is None:
            from llama_cpp import Llama
            self._llm = Llama(model_path=path, n_ctx=8192, verbose=False)
        from llama_cpp import LlamaGrammar
        grammar = LlamaGrammar.from_json_schema(json.dumps(schema.model_json_schema()))
        out = self._llm.create_chat_completion(
            messages=[{"role": "system", "content": system}, {"role": "user", "content": prompt}],
            grammar=grammar, temperature=0.2)
        return out["choices"][0]["message"]["content"]

    def _embed(self, texts, kind) -> list[list[float]]:
        if not self.settings.local_embed_model or not _installed("sentence_transformers"):
            raise LocalModelMissing("local model not installed: LOCAL_EMBED_MODEL (sentence-transformers)")
        if self._embedder is None:
            from sentence_transformers import SentenceTransformer
            self._embedder = SentenceTransformer(self.settings.local_embed_model)
        vectors = [l2_normalise([float(x) for x in v]) for v in self._embedder.encode(texts)]
        if any(len(v) != 768 for v in vectors):
            raise LocalModelMissing("local model not installed: an embedder with 768 dimensions is required")
        return vectors

    def _tts(self, text, language, voice=None) -> bytes:
        if not _installed("transformers") or not _installed("torch"):
            raise LocalModelMissing("local model not installed: facebook/mms-tts (transformers + torch)")
        import torch
        from transformers import AutoTokenizer, VitsModel
        name = f"facebook/mms-tts-{MMS_CODES.get(language, language)}"
        tok, model = AutoTokenizer.from_pretrained(name), VitsModel.from_pretrained(name)
        with torch.no_grad():
            wave_form = model(**tok(text, return_tensors="pt")).waveform[0].numpy()
        pcm = (wave_form.clip(-1, 1) * 32767).astype("<i2").tobytes()
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            # there is one voice for each language, so the lesson's student is the same voice, a little higher
            w.setframerate(round(model.config.sampling_rate * (1.12 if voice == "student" else 1)))
            w.writeframes(pcm)
        return buf.getvalue()


__all__ = ["LocalProvider", "LocalModelMissing", "LANGUAGE_NAMES"]
