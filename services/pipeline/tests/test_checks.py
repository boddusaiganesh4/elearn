"""Warnings the teacher gets: a missing equation or picture, and internal paragraph codes in student text."""
from app.stages.flags import FlagBook
from app.stages.study import flag_internal_codes
from app.stages.verify import check_references


def paragraph(n: int, source: str, kind: str = "text") -> dict:
    return {"id": f"p{n:03d}", "kind": kind, "sentences": [{"id": f"p{n:03d}.s01", "source": source}]}


def test_a_missing_equation_or_picture_is_flagged():
    flags = FlagBook()
    check_references({"paragraphs": [paragraph(1, "The reaction is shown below."), paragraph(2, "Look at the following diagram.")]}, flags)
    assert [(f["kind"], f["sentenceId"]) for f in flags.flags] == [("low_confidence", "p001.s01"), ("low_confidence", "p002.s01")]


def test_nothing_is_flagged_when_it_is_there_or_not_pointed_at():
    flags = FlagBook()
    content = {"paragraphs": [paragraph(1, "The reaction is shown below."), paragraph(2, "CO2 + H2O", "equation"),
                              paragraph(3, "The reaction needs sunlight."), paragraph(4, "Water moves below the soil.")]}
    check_references(content, flags)
    assert flags.flags == []


def test_internal_codes_in_student_text_are_flagged():
    flags = FlagBook()
    quiz = [{"stem": "Which is right?", "hint": "Look at p002.", "explanation": "Leaves.", "options": [{"text": "a"}, {"text": "b", "ifChosen": "See p003."}]}]
    flag_internal_codes({"text": "Plants and B12."}, [{"front": "Leaf", "back": "Green"}], quiz, [{"questions": ["Why?"], "answer": "Because."}], flags)
    assert len(flags.flags) == 1
    assert "p002, p003" in flags.flags[0]["message"]
