"""Deterministic, instant, schema-valid provider (Ref 05 section 5). No key, no network."""
import hashlib
import io
import json
import math
import random
import re
import struct
import wave
from datetime import timedelta
from functools import lru_cache

from pydantic import BaseModel

from app.config import Settings
from app.llm.adapter import BaseProvider
from app.util.contracts import golden_pack_dir
from app.util.nfc import nfc
from app.util.terms import english_term_in, strip_markers
from app.util.timeutil import utcnow

FAKE_RESUME_SECONDS = 1
_LINE = re.compile(r"^\[(p\d{3,4})\] (.*)$", re.MULTILINE)


def _collapse(text: str) -> str:
    return nfc(" ".join(text.split()))


@lru_cache(maxsize=1)
def _golden() -> dict:
    root = golden_pack_dir()
    if root is None:
        return {"sentences": {}, "terms": []}
    content = json.loads((root / "content.json").read_text(encoding="utf-8"))
    glossary = json.loads((root / "glossary.json").read_text(encoding="utf-8"))
    sentences = {
        _collapse(s["source"]): (strip_markers(s["standard"]), strip_markers(s["simple"]))
        for p in content["paragraphs"] for s in p["sentences"]
    }
    return {"sentences": sentences, "terms": glossary["terms"]}


def _data(prompt: str) -> dict:
    match = re.search(r"^DATA: (.*)$", prompt, re.MULTILINE)
    return json.loads(match.group(1)) if match else {}


def _paragraphs(prompt: str) -> list[dict]:
    return [{"id": pid, "text": text} for pid, text in _LINE.findall(prompt)]


def _snippet(text: str, n: int = 70) -> str:
    text = " ".join(strip_markers(text).split())
    return text if len(text) <= n else text[: n - 1].rstrip() + "…"


class FakeProvider(BaseProvider):
    name = "fake"

    def __init__(self, settings: Settings):
        super().__init__(settings, settings.fake_quota_after)

    def model_for(self, tier: str) -> str:
        return f"fake-{tier}"

    def embed_model(self) -> str:
        return "fake-embed"

    def tts_model(self) -> str:
        return "fake-tts"

    def retry_at_on_quota(self):
        return utcnow() + timedelta(seconds=FAKE_RESUME_SECONDS)

    # ---- generation ----------------------------------------------------
    def _generate(self, *, task, tier, system, prompt, schema: type[BaseModel], images, thinking) -> dict:
        data, lang = _data(prompt), _data(prompt).get("lang", "hi")
        handler = getattr(self, f"_task_{task}", None)
        if handler is None:
            raise ValueError(f"fake provider has no handler for task {task}")
        return handler(data, lang, _paragraphs(prompt))

    def _task_translate(self, data, lang, _paras) -> dict:
        golden = _golden()["sentences"]
        locked = data.get("locked", [])
        items = []
        for s in data["sentences"]:
            hit = golden.get(_collapse(s["source"]))
            if hit:
                standard, simple = hit
            else:
                standard, simple = f"[{lang}] {self._apply_locked(s['source'], locked)}", f"[{lang}-simple] {self._apply_locked(s['source'], locked)}"
            items.append({"id": s["id"], "standard": standard, "simple": simple})
        return {"items": items}

    @staticmethod
    def _apply_locked(text: str, locked: list[dict]) -> str:
        for term in locked:
            text = re.sub(re.escape(term["en"]), term["localized"], text, flags=re.IGNORECASE)
        return text

    def _task_glossary(self, data, lang, paras) -> dict:
        joined = " ".join(p["text"] for p in paras)
        terms = []
        for g in _golden()["terms"]:
            ids = [p["id"] for p in paras if english_term_in(p["text"], g["en"])]
            if ids:
                terms.append({"id": g["id"], "en": g["en"], "localized": g["localized"],
                              "definition": g["definition"], "example": g["example"], "paragraphIds": ids})
        if not terms:
            words = re.findall(r"[A-Za-z]{7,}", joined.lower())
            ranked = sorted(set(words), key=lambda w: (-words.count(w), w))[:5]
            for w in ranked:
                ids = [p["id"] for p in paras if english_term_in(p["text"], w)]
                terms.append({"id": w, "en": w, "localized": f"[{lang}] {w}",
                              "definition": f"[{lang}] meaning of {w}", "example": f"[{lang}] example of {w}",
                              "paragraphIds": ids})
        have = {t["en"].lower() for t in terms}
        for t in data.get("locked", []):
            if t["en"].lower() not in have:
                ids = [p["id"] for p in paras if english_term_in(p["text"], t["en"])]
                terms.append({"id": t["en"], "en": t["en"], "localized": t["localized"],
                              "definition": f"[{lang}] meaning of {t['en']}", "example": f"[{lang}] example of {t['en']}",
                              "paragraphIds": ids})
        return {"terms": terms}

    def _task_backtranslate(self, data, _lang, _paras) -> dict:
        return {"items": [{"id": i["id"], "backTranslation": i["source"], "meaningPreserved": True} for i in data["items"]]}

    def _task_figures(self, data, lang, _paras) -> dict:
        eqs = [{"ref": e["ref"], "latex": e["text"],
                "mathml": "<math><mtext>" + e["text"].replace("&", "&amp;").replace("<", "&lt;") + "</mtext></math>",
                "spoken": [e["text"]]} for e in data.get("equations", [])]
        figs = [{"ref": f["ref"], "alt": f"[{lang}] {f.get('caption') or 'Figure'}"[:125],
                 "longDescription": f"[{lang}] A figure on page {f.get('page', 1)}."} for f in data.get("figures", [])]
        return {"equations": eqs, "figures": figs}

    def _task_ocr_page(self, _data, _lang, _paras) -> dict:
        return {"text": ""}

    def _task_summary_flashcards(self, data, lang, paras) -> dict:
        body = paras[:2] or paras
        wanted = data.get("cards", 12)
        cards = [{"id": f"card-{t['id']}", "front": f"{t['localized']} ({t['en']})", "back": t.get("definition") or t["localized"],
                  "termId": t["id"], "paragraphIds": [i for i in t.get("paragraphIds") or [] if i in {p["id"] for p in paras}] or [body[0]["id"]]}
                 for t in data.get("terms", [])[:wanted]]
        if "cards" in data:  # asked for a number of cards: fill up from the paragraphs
            cards += [{"id": f"card-{p['id']}", "front": f"[{lang}] What does part {int(p['id'][1:])} say?", "back": _snippet(p["text"], 100),
                       "paragraphIds": [p["id"]]} for p in paras[: max(0, wanted - len(cards))]]
        text = " ".join(_snippet(p["text"], 200) for p in body)
        return {"summary": {"text": text, "paragraphIds": [p["id"] for p in body]}, "flashcards": cards}

    def _task_explain_page(self, data, lang, _paras) -> dict:
        """The page's own text as the explanation, so a sample book keeps its sentences; pictures stay where they were."""
        blocks = data.get("blocks", [])
        words = [b for b in blocks if b["kind"] in ("text", "heading")]
        first = words[0]["text"].lower() if words else ""
        pictures = [b for b in blocks if b["kind"] in ("figure", "equation")]
        mode = data.get("mode") or ("skip" if not words and not pictures else
                                    "short" if first.startswith(("exercise", "let us enhance", "questions")) else "explain")
        heading = next((b["text"] for b in words if b["kind"] == "heading"), " ".join((words[0]["text"] if words else "").split()[:6]))
        kept = [] if mode == "skip" else words[:3] if mode == "short" else blocks
        out, caption = [], None
        for i, b in enumerate(kept):
            if b is caption:
                continue
            text = b.get("text", "")
            if b["kind"] == "figure":
                after = kept[i + 1] if i + 1 < len(kept) else {}
                caption = after if after.get("text", "").lower().startswith("fig") else None
                text = caption["text"] if caption else f"Figure {b['ref'].split('-')[1]}."
            out.append({"kind": b["kind"], "ref": b.get("ref"), "text": text})
        eqs = [{"ref": b["ref"], "latex": b["text"],
                "mathml": "<math><mtext>" + b["text"].replace("&", "&amp;").replace("<", "&lt;") + "</mtext></math>",
                "spoken": [b["text"]]} for b in blocks if b["kind"] == "equation"]
        figs = [{"ref": b["ref"], "alt": f"[{lang}] Figure", "longDescription": f"[{lang}] A figure on page {data['page']}."}
                for b in blocks if b["kind"] == "figure"]
        return {"title": heading or f"Page {data['page']}", "mode": mode, "reason": "" if mode == "explain" else "Nothing new to study.",
                "blocks": out, "figures": figs, "equations": eqs}

    def _task_comparison(self, _data, _lang, _paras) -> dict:
        return {"tables": []}

    def _task_quiz(self, data, lang, paras) -> dict:
        letters = "abc"
        questions = []
        for i, p in enumerate(paras[:data.get("questions", 6)]):
            correct_at = i % 3
            texts = {correct_at: _snippet(p["text"], 80)}
            texts.update({k: f"[{lang}] none of these {k}" for k in range(3) if k != correct_at})
            options = []
            for k in range(3):
                opt = {"id": letters[k], "text": texts[k]}
                if k != correct_at:
                    opt["ifChosen"] = f"[{lang}] Read part {int(p['id'][1:])} again. This option does not match it."
                options.append(opt)
            questions.append({"id": f"quiz-{p['id']}", "stem": f"[{lang}] Which statement matches part {int(p['id'][1:])}?",
                              "options": options, "correctOptionId": letters[correct_at],
                              "hint": f"[{lang}] Look at the first words of part {int(p['id'][1:])}.",
                              "explanation": f"[{lang}] Part {int(p['id'][1:])} says this.",
                              "difficulty": "easy", "paragraphIds": [p["id"]]})
        return {"questions": questions}

    def _task_mindmap(self, data, lang, paras) -> dict:
        ps = paras or [{"id": "p001", "text": ""}]
        nodes = [{"id": "root", "parentId": None, "depth": 0, "label": _snippet(data.get("title", "Chapter"), 60),
                  "paragraphIds": [ps[0]["id"]]}]
        for i in range(4):
            p = ps[i % len(ps)]
            chunk = f"chunk-{i + 1}"
            nodes.append({"id": chunk, "parentId": "root", "depth": 1, "label": _snippet(p["text"], 40),
                          "paragraphIds": [p["id"]]})
            nodes.append({"id": f"card-{i + 1}", "parentId": chunk, "depth": 2, "label": _snippet(p["text"], 40),
                          "definition": _snippet(p["text"], 120), "example": f"[{lang}] {_snippet(p['text'], 60)}",
                          "paragraphIds": [p["id"]]})
        return {"nodes": nodes}

    def _task_mindmap_branch(self, data, lang, paras) -> dict:
        """A fresh branch from the branch's own paragraphs (or the first ones), so tests can see it changed."""
        b = data["branch"]
        cited = [p for p in paras if p["id"] in b.get("paragraphIds", [])] or paras[:2] or [{"id": "p001", "text": ""}]
        head = {"id": b["id"], "parentId": None, "depth": b["depth"], "label": f"[{lang}] {_snippet(cited[0]['text'], 40)}",
                "paragraphIds": [cited[0]["id"]]}
        if b["depth"] == 2:
            head.update(definition=f"[{lang}] {_snippet(cited[0]['text'], 120)}", example=f"[{lang}] {_snippet(cited[-1]['text'], 60)}")
            return {"nodes": [head]}
        cards = [{"id": f"{b['id']}-card-{i + 1}", "parentId": b["id"], "depth": 2, "label": f"[{lang}] {_snippet(p['text'], 30)}",
                  "definition": f"[{lang}] {_snippet(p['text'], 120)}", "example": f"[{lang}] {_snippet(p['text'], 60)}",
                  "paragraphIds": [p["id"]]} for i, p in enumerate(cited[:2])]
        return {"nodes": [head, *cards]}

    def _task_qa(self, data, lang, paras) -> dict:
        items = []
        for t in data.get("terms", [])[:12]:
            ids = t.get("paragraphIds") or [paras[0]["id"]]
            items.append({"id": f"what-is-{t['id']}",
                          "questions": [f"{t['localized']}?", f"What is {t['en']}?", f"{t['en']} {t['localized']}"],
                          "answer": t.get("definition") or t["localized"], "paragraphIds": ids})
        for p in paras[: max(0, 3 - len(items))]:
            items.append({"id": f"about-{p['id']}", "questions": [f"What does {p['id']} say?", f"{p['id']}?"],
                          "answer": _snippet(p["text"], 200), "paragraphIds": [p["id"]]})
        return {"items": items}

    def _task_suggest_reply(self, data, lang, paras) -> dict:
        """Answer from the paragraphs the learner was reading, or the first one."""
        cited = [p for p in paras if p["id"] in data.get("paragraphIds", [])] or paras[:1]
        return {"answer": f"[{lang}] {_snippet(cited[0]['text'], 160)}", "paragraphIds": [p["id"] for p in cited]}

    def _task_suggest_note(self, data, lang, paras) -> dict:
        wrong = next((o["text"] for o in data.get("options", []) if o["id"] == data.get("wrongOptionId")), "")
        return {"note": f"[{lang}] {_snippet(wrong, 40)}: {_snippet(paras[0]['text'], 100)}", "paragraphIds": [paras[0]["id"]]}

    def _task_leak_check(self, _data, _lang, _paras) -> dict:
        return {"leaks": []}

    def _task_english_simple(self, data, _lang, _paras) -> dict:
        return {"items": [{"id": s["id"], "text": f"[en-simple] {s['source']}"} for s in data["sentences"]]}

    def _task_english_study(self, data, _lang, _paras) -> dict:
        """Echo every item with an [en] prefix: same ids and shapes, so the checks in the stage are exercised."""
        mark = lambda text: f"[en] {text}" if text else ""  # noqa: E731
        out: dict = {}
        if "summary" in data:
            out["summary"] = {"text": mark(data["summary"]["text"])}
        out["flashcards"] = [{"id": c["id"], "front": mark(c["front"]), "back": mark(c["back"])} for c in data.get("flashcards", [])]
        out["quiz"] = [{"id": q["id"], "stem": mark(q["stem"]), "hint": mark(q["hint"]), "explanation": mark(q["explanation"]),
                        "options": [{"id": o["id"], "text": mark(o["text"]),
                                     **({"ifChosen": mark(o["ifChosen"])} if o.get("ifChosen") else {})} for o in q["options"]]}
                       for q in data.get("quiz", [])]
        out["mindmap"] = [{"id": n["id"], "label": mark(n["label"])[:60], "definition": mark(n.get("definition", "")),
                           "example": mark(n.get("example", ""))} for n in data.get("mindmap", [])]
        out["pages"] = [{"id": p["id"], "title": mark(p["title"])} for p in data.get("pages", [])]
        out["figures"] = [{"id": f["id"], "alt": mark(f["alt"])[:125], "longDescription": mark(f["longDescription"])}
                          for f in data.get("figures", [])]
        out["equations"] = [{"id": e["id"], "spoken": [mark(x) for x in e["spoken"]]} for e in data.get("equations", [])]
        out["workedExamples"] = [{"id": w["id"], "title": mark(w["title"]), "steps": [mark(s) for s in w["steps"]]}
                                 for w in data.get("workedExamples", [])]
        out["comparisonTables"] = [{"id": x["id"], "title": mark(x["title"]), "columns": [mark(c) for c in x["columns"]],
                                    "rows": [[mark(c) for c in r] for r in x["rows"]]} for x in data.get("comparisonTables", [])]
        out["qa"] = [{"id": i["id"], "questions": [mark(q) for q in i["questions"]], "answer": mark(i["answer"])} for i in data.get("qa", [])]
        out["glossary"] = [{"id": g["id"], "definition": mark(g["definition"]), "example": mark(g.get("example", ""))}
                           for g in data.get("glossary", [])]
        return out

    # ---- the audio lesson: "[en]" marks it as sample text, so the studio does not let it reach students
    def _task_localize(self, data, lang, _paras) -> dict:
        """Letters of the language's own script, with the numbers, units and symbols of the English kept."""
        letter = {"hi": "\u0915", "mr": "\u0915", "bn": "\u0995", "as": "\u0995", "pa": "\u0a15", "gu": "\u0a95", "or": "\u0b15",
                  "ta": "\u0b95", "te": "\u0c15", "kn": "\u0c95", "ml": "\u0d15"}.get(lang, "x")

        def say(text: str) -> str:
            return " ".join(w if any(c.isdigit() for c in w) else letter * max(2, min(len(w), 8)) for w in text.split())

        return {"items": [{"id": i["id"], "text": say(i["en"])} for i in data["items"]]}

    def _task_localize_check(self, _data, _lang, _paras) -> dict:
        return {"problems": []}

    def _task_lesson_plan(self, _data, _lang, paras) -> dict:
        text = [p for p in paras if len(p["text"].split()) > 4] or paras
        size = max(1, -(-len(text) // 4))
        groups = [text[i:i + size] for i in range(0, len(text), size)]
        return {"hook": "I found something odd at home today. Can you guess why it happens?", "topics": [
            {"title": " ".join(re.sub(r"[^\w\s]", "", g[0]["text"]).split()[:5]), "paragraphIds": [p["id"] for p in g],
             "ideas": [_snippet(p["text"], 200) for p in g][:5], "wrongIdea": "I think it is the other way round.",
             "example": "Something you can hold in your kitchen."} for g in groups]}

    def _task_lesson_topic(self, data, _lang, paras) -> dict:
        def line(speaker, kind, text, ids=(), **extra):
            return {"speaker": speaker, "kind": kind, "text": text, "paragraphIds": list(ids), **extra}
        if "hook" in data:
            titles = [t["title"] for t in data["topics"]]
            if "mistakes" in data:
                p = paras[-1]
                return {"lines": [
                    line("student", "question", "[en] I still have one doubt. Is it always like this?"),
                    line("teacher", "answer", "Yes. The chapter says so.", [p["id"]]),
                    line("student", "recap", "Then I can tell it in my own words now."),
                    line("teacher", "question", "One quick question. What was the last thing we learnt?", pause=True),
                    line("teacher", "answer", self._say(p["text"]), [p["id"]]),
                    line("teacher", "bridge", "That is how we learn. Well done, both of you.")], "again": []}
            return {"lines": [
                line("teacher", "signpost", f"[en] {data['title']}."),
                line("teacher", "explain", "Hello. I am Priya Menon, and this is Ravi."),
                line("student", "example", data["hook"], outside="The puzzle"),
                line("teacher", "signpost", "Today we will learn about these things. " + ". ".join(titles) + "."),
                line("student", "explain", "What if I get stuck?"),
                line("teacher", "explain", "Then say, I did not understand, and I will explain it another way.")], "again": []}
        facts = [line("teacher", "explain", self._say(p["text"]), [p["id"]]) for p in paras[:6]]
        title = data["ideas"][0] if data.get("ideas") else "this"
        words = [line("teacher", "explain", f"A new word. {w['word']}. {self._say(w['meaning'])}", [paras[0]["id"]]) for w in data.get("words", [])]
        return {"lines": [
            line("teacher", "signpost", "[en] Here is the next topic."),
            line("student", "wrong_idea", data.get("wrongIdea") or "I think it is the other way round."),
            line("teacher", "correction", "Good thinking. Let's test it. " + self._say(paras[0]["text"]), [paras[0]["id"]]),
            *facts[1:], *words,
            line("student", "example", data.get("example") or "Like something at home?", outside="Something at home"),
            line("teacher", "question", "What do you think, listener?", pause=True),
            line("teacher", "answer", self._say(paras[-1]["text"]), [paras[-1]["id"]]),
            line("student", "recap", "So now I can say it in one sentence. " + self._say(title)),
            line("teacher", "bridge", "Exactly. Let us go on.")],
            "again": [line("teacher", "explain", "[en] Here is another way to say it. " + self._say(paras[0]["text"]), [paras[0]["id"]]),
                      line("student", "recap", "Now I understand.")]}

    @staticmethod
    def _say(text: str) -> str:
        """The first sentence, without symbols, short enough for the ear."""
        first = re.split(r"(?<=[.?!])\s", text)[0]
        return " ".join(re.sub(r"[^\w\s,.'?-]", " ", first).split()[:22]).rstrip(" ,.") + "."

    def _task_lesson_check(self, _data, _lang, _paras) -> dict:
        return {"unsupported": [], "missing": []}

    # ---- embeddings and speech ------------------------------------------
    def _embed(self, texts, kind) -> list[list[float]]:
        out = []
        for text in texts:
            rng = random.Random(int.from_bytes(hashlib.sha256(text.encode()).digest()[:8], "big"))
            vec = [rng.gauss(0, 1) for _ in range(768)]
            norm = sum(v * v for v in vec) ** 0.5
            out.append([round(v / norm, 6) for v in vec])
        return out

    def _tts(self, text, language, voice=None) -> bytes:
        """Half a second of silence, or for a lesson line soft beeps, one for each word: lower for the teacher, higher for the student."""
        buf = io.BytesIO()
        frames = struct.pack("<h", 0) * 12000
        if voice:
            pitch, beep, gap = (220 if voice == "teacher" else 330), 24000 // 5, 24000 // 8
            tone = b"".join(struct.pack("<h", round(2500 * math.sin(2 * math.pi * pitch * n / 24000) * min(1, n / 400, (beep - n) / 400)))
                            for n in range(beep))
            frames = (tone + struct.pack("<h", 0) * gap) * max(1, len(text.split()))
        with wave.open(buf, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(24000)
            w.writeframes(frames)
        return buf.getvalue()
