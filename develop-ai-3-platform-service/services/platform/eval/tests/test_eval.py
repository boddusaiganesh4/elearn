from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parents[1]
SCRIPTS, TEMPLATES = HERE / "scripts", HERE / "templates"
sys.path.insert(0, str(SCRIPTS))

import chrf  # noqa: E402
import tutor_eval  # noqa: E402
import wer  # noqa: E402
from common import read_jsonl  # noqa: E402


def run_script(name: str, *args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run([sys.executable, str(SCRIPTS / name), *args], capture_output=True, text=True, check=True,
                          encoding="utf-8", cwd=HERE)


def test_chrf_on_the_template_prefers_the_system_over_the_baseline(tmp_path: Path) -> None:
    out = tmp_path / "chrf.json"
    run_script("chrf.py", str(TEMPLATES / "translation_refs.jsonl"), "--out", str(out))
    data = json.loads(out.read_text(encoding="utf-8"))
    assert data["n"] == 3 and data["containsFakeRows"] is True and data["metric"] == "chrF++"
    assert set(data["system"]["perSentence"]) == {"p002.s01", "p002.s02", "p003.s02"}
    assert data["system"]["mean"] > 80 > data["baseline"]["mean"]
    assert data["meanDelta"] == pytest.approx(data["system"]["mean"] - data["baseline"]["mean"], abs=0.01)


def test_chrf_identical_text_scores_100() -> None:
    row = {"sentenceId": "p001.s01", "reference": "पौधे भोजन बनाते हैं", "system": "पौधे भोजन बनाते हैं", "baseline": "x"}
    assert chrf.score_rows([row])["system"]["mean"] == 100.0


def test_wer_values_and_empty_reference(tmp_path: Path) -> None:
    rows = [{"id": "a", "reference": "what is chlorophyll", "hypothesis": "what is chlorophyll"},
            {"id": "b", "reference": "what is chlorophyll", "hypothesis": "what is clorofil"},
            {"id": "c", "reference": "", "hypothesis": "noise"}]
    result = wer.score_rows(rows)
    assert result["n"] == 2 and result["skippedEmptyReference"] == 1
    assert [i["wer"] for i in result["items"]] == [0.0, round(1 / 3, 4)] and result["meanWer"] == pytest.approx(1 / 6, abs=1e-3)


def fake_gateway(question: dict) -> dict | None:
    text = question["question"]
    if "cricket" in text:
        return {"grounded": False, "paragraphIds": []}
    if "photosynthesis" in text:
        return {"grounded": True, "paragraphIds": ["p002", "p003"]}  # one correct and one extra citation
    return {"grounded": True, "paragraphIds": ["p003"]}


def test_tutor_scoring_on_the_template() -> None:
    result = tutor_eval.run(read_jsonl(TEMPLATES / "tutor_questions.jsonl"), fake_gateway)
    assert result["n"] == 3 and result["nErrors"] == 0 and result["groundedAccuracy"] == 1.0
    assert result["citation"] == {"n": 2, "precision": 0.75, "recall": 1.0}
    assert result["refusal"] == {"n": 1, "correctRate": 1.0} and result["containsFakeRows"] is True


def test_tutor_scoring_counts_errors_and_wrong_refusals() -> None:
    questions = read_jsonl(TEMPLATES / "tutor_questions.jsonl")
    answers = [None, {"grounded": False, "paragraphIds": []}, {"grounded": True, "paragraphIds": ["p001"]}]
    result = tutor_eval.score(questions, answers)
    assert result["nErrors"] == 1 and result["nAnswered"] == 2 and result["groundedAccuracy"] == 0.0
    assert result["refusal"]["correctRate"] == 0.0 and result["citation"]["n"] == 0


def test_report_from_the_templates_has_tables_n_and_the_caution_line(tmp_path: Path) -> None:
    chrf_out, tutor_out, wer_in, wer_out = (tmp_path / n for n in ("chrf.json", "tutor.json", "wer.jsonl", "wer.json"))
    run_script("chrf.py", str(TEMPLATES / "translation_refs.jsonl"), "--out", str(chrf_out))
    scored = tutor_eval.run(read_jsonl(TEMPLATES / "tutor_questions.jsonl"), fake_gateway)
    tutor_out.write_text(json.dumps(scored), encoding="utf-8")
    wer_in.write_text('{"reference": "a b c", "hypothesis": "a b d", "note": "FAKE EXAMPLE"}\n', encoding="utf-8")
    run_script("wer.py", str(wer_in), "--out", str(wer_out))
    report = tmp_path / "report.md"
    run_script("report.py", "--chrf", str(chrf_out), "--wer", str(wer_out), "--tutor", str(tutor_out),
               "--comprehension", str(TEMPLATES / "comprehension.csv"), "--a11y", str(TEMPLATES / "a11y_tasks.csv"),
               "--out", str(report))
    text = report.read_text(encoding="utf-8")
    for heading in ("chrF++", "word error rate", "Tutor", "Comprehension", "Screen-reader"):
        assert heading in text
    assert text.count("small sample; interpret with caution") == 5
    assert text.count("FAKE example rows") == 5
    assert "| teacher_reviewed | 2 | 3.00 | 7.50 | 4.50 | 6.50 |" in text
    assert "| NVDA | 2 | 2 of 2 | 95 |" in text and "| TalkBack | 1 | 0 of 1 | 120 |" in text
    assert "| all learners | 3 |" in text


def test_report_omits_the_caution_for_30_or_more_and_never_invents_sections(tmp_path: Path) -> None:
    csv = tmp_path / "big.csv"
    csv.write_text("learnerId,group,pre,post,retention\n" + "\n".join(f"{i},g,2,5,4" for i in range(30)) + "\n", encoding="utf-8")
    report = tmp_path / "report.md"
    run_script("report.py", "--comprehension", str(csv), "--out", str(report))
    text = report.read_text(encoding="utf-8")
    assert "_n = 30._" in text and "small sample" not in text and "FAKE" not in text and "chrF" not in text
    empty = tmp_path / "empty.md"
    run_script("report.py", "--out", str(empty))
    assert "nothing to report" in empty.read_text(encoding="utf-8")
