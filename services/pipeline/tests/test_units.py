import json
import unicodedata

from app.stages.segment import build_ids
from app.util.contracts import repo_root
from app.util.hashing import content_hash
from app.util.ids import slugify, unique_slug
from app.util.nfc import clean_extracted, nfc, nfc_deep
from app.util.numbers import digit_signature, number_problems, strip_markers
from app.util.terms import contains_term, insert_markers
from app.util.textsplit import split_sentences
from app.util.ulid import new_ulid

ZWJ, ZWNJ = "\u200d", "\u200c"


def test_sentence_splitter_basics():
    assert split_sentences("Plants make food. This is called photosynthesis.") == [
        "Plants make food.", "This is called photosynthesis."]
    assert split_sentences("Is it green? Yes! It is.") == ["Is it green?", "Yes!", "It is."]


def test_sentence_splitter_keeps_abbreviations_decimals_and_initials_together():
    assert len(split_sentences("See Fig. 2 for details. It shows 3.5 g of sugar.")) == 2
    assert len(split_sentences("Dr. Rao measured the leaf. It was 10 cm long.")) == 2
    assert len(split_sentences("The ratio, e.g. 3 to 1, is common. It matters.")) == 2
    assert split_sentences("") == []


def test_sentence_splitter_handles_danda():
    assert split_sentences("यह पहला है। यह दूसरा है।") == ["यह पहला है।", "यह दूसरा है।"]


def _extracted(texts):
    return {"blocks": [{"page": 1, "text": t, "size": s, "kind": "text", "y0": i * 40.0, "y1": i * 40.0 + 12, "ocr": False}
                       for i, (t, s) in enumerate(texts)], "equations": [], "figures": []}


def test_id_minting_is_stable_and_follows_reading_order():
    extracted = _extracted([("A heading", 18.0), ("One. Two. Three.", 11.0), ("Next paragraph here.", 11.0)])
    first, second = build_ids(extracted, "x"), build_ids(extracted, "x")
    assert first == second
    ids = [(p["id"], [s["id"] for s in p["sentences"]]) for p in first["paragraphs"]]
    assert ids == [("p001", ["p001.s01"]), ("p002", ["p002.s01", "p002.s02", "p002.s03"]), ("p003", ["p003.s01"])]
    assert first["paragraphs"][0]["kind"] == "heading" and first["title"] == "A heading"


def test_checkpointed_ids_are_reused_on_rerun(client):
    from tests.conftest import SAMPLE_PDF, draft_request, upload, wait_job
    source = upload(client, SAMPLE_PDF.read_bytes())
    job = client.post("/v1/jobs", json=draft_request(source["sourceId"])).json()
    wait_job(client, job["jobId"])
    path = client.app_ref.state.store.job_dir(job["jobId"]) / "stage-ids.json"
    before = path.read_text(encoding="utf-8")
    client.app_ref.state.store.update(job["jobId"], status="queued")
    client.app_ref.state.runner.wake()
    wait_job(client, job["jobId"])
    assert path.read_text(encoding="utf-8") == before


def test_nfc_normalises_and_keeps_zwj_zwnj():
    decomposed = unicodedata.normalize("NFD", "é")
    assert nfc(decomposed) == "é"
    text = f"क{ZWJ}ष क्{ZWNJ}ष"
    assert ZWJ in nfc(text) and ZWNJ in nfc(text)
    assert ZWJ in clean_extracted(f"  क{ZWJ}ष \u00ad  ") and "\u00ad" not in clean_extracted("a\u00adb")
    assert nfc_deep({"a": [decomposed, {"b": decomposed}]}) == {"a": ["é", {"b": "é"}]}
    assert clean_extracted("e\ufb03cient \ufb02ow") == "efficient flow"


def test_number_checker():
    assert number_problems("Add 5 g of salt to 10 ml water.", "5 g नमक और 10 ml पानी मिलाएँ।") == []
    assert number_problems("Add 5 g of salt.", "6 g नमक मिलाएँ।")
    assert number_problems("It is 10 cm long.", "यह 10 सेमी लंबा है।")  # unit must stay "cm"
    assert number_problems("Water is H2O.", "पानी H2O है।") == []
    assert number_problems("Water is H2O.", "पानी जल है।")
    assert number_problems("It costs 12.5 rupees.", "कीमत १२.५ रुपये है।") == []  # other digit scripts are normalised
    assert digit_signature("6CO_2 + 6H_2O") == digit_signature("6CO2+6H2O")
    assert strip_markers("[[photosynthesis|प्रकाश संश्लेषण]] होता है") == "प्रकाश संश्लेषण होता है"


def test_term_marker_insertion():
    terms = [{"id": "photosynthesis", "localized": "प्रकाश संश्लेषण"}, {"id": "chlorophyll", "localized": "क्लोरोफिल"}]
    out = insert_markers("पत्तियों में प्रकाश संश्लेषण होता है, क्लोरोफिल मदद करता है।", terms)
    assert out == "पत्तियों में [[photosynthesis|प्रकाश संश्लेषण]] होता है, [[chlorophyll|क्लोरोफिल]] मदद करता है।"
    assert insert_markers(out, terms) == out  # idempotent
    assert contains_term(out, "प्रकाश संश्लेषण")


def test_term_markers_prefer_longer_terms_and_respect_latin_word_boundaries():
    terms = [{"id": "cell", "localized": "cell"}, {"id": "cell-wall", "localized": "cell wall"}]
    assert insert_markers("The cell wall protects the cell.", terms) == "The [[cell-wall|cell wall]] protects the [[cell|cell]]."
    assert insert_markers("Cellular", terms) == "Cellular"


def test_term_marker_keeps_zwj_inside_term():
    term = {"id": "kshetra", "localized": f"क{ZWJ}ष"}
    assert f"[[kshetra|क{ZWJ}ष]]" in insert_markers(f"यह क{ZWJ}ष है", [term])


def test_content_hash_matches_golden_manifest():
    manifest = json.loads((repo_root() / "contracts/fixtures/golden-pack-v1/manifest.json").read_text(encoding="utf-8"))
    assert content_hash(manifest["files"]) == manifest["contentHash"]


def test_slug_and_ulid_helpers():
    assert slugify("Cell Wall (plants)!") == "cell-wall-plants"
    taken: set[str] = set()
    assert [unique_slug("Cell", taken), unique_slug("cell", taken)] == ["cell", "cell-2"]
    import re
    assert re.fullmatch(r"[0-9A-HJKMNP-TV-Z]{26}", new_ulid())


def test_teacher_title_wins_over_the_source_heading():
    block = {"kind": "text", "page": 1, "text": "A heading", "size": 18, "heading": 1}
    body = {"kind": "text", "page": 1, "text": "Plants make their own food in their leaves.", "size": 11}
    extracted = {"blocks": [block, body], "figures": [], "equations": []}
    renamed = build_ids(extracted, "Fallback", "  Light and leaves ")
    assert renamed["title"] == "Light and leaves" and renamed["titleSentenceId"] is None
    same = build_ids(extracted, "Fallback", "a HEADING")
    assert same["title"] == "A heading" and same["titleSentenceId"] == "p001.s01"
    assert build_ids(extracted, "Fallback")["title"] == "A heading"
