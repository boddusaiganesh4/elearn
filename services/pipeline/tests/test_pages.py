"""Page by page: every page is Explain, Short or Skip, and one page can be made again (plan phase 8)."""
import pymupdf

from app.util.contracts import errors_for
from tests.conftest import approve, assert_problem, build_request, make_draft, make_pdf, running, wait_job
from tests.test_flow import validate_zip


def book() -> bytes:
    """Three pages of a book that starts at page 61: two that teach and a page for notes, with a picture."""
    pages = [
        [("Magnets around us", 18.0), ("A magnet attracts objects made of iron. Nickel and cobalt are attracted too.", 11.0)],
        [("Poles of a magnet", 18.0), ("Every magnet has two poles, a north pole and a south pole.", 11.0)],
        [],
    ]
    with pymupdf.open(stream=make_pdf(pages, images={1: (56, 400, 296, 580)}), filetype="pdf") as doc:
        for n, page in enumerate(doc):
            page.insert_text((290, page.rect.height - 30), str(61 + n), fontsize=9)
        return doc.tobytes()


def test_pages_are_kept_explained_and_can_be_made_again(tmp_path):
    with running(tmp_path / "d") as c:
        draft = make_draft(c, pdf=book(), locked=False)
        content = draft["content"]
        assert errors_for("draft.schema.json", draft) == []
        assert [(p["n"], p["label"], p["mode"]) for p in content["pages"]] == [(1, "61", "explain"), (2, "62", "explain"), (3, "63", "skip")]
        assert [p["image"] for p in content["pages"]] == [f"media/page-{n:03d}.jpg" for n in (1, 2, 3)]
        assert all("page" in p for p in content["paragraphs"])
        assert draft["study"]["flashcards"] and draft["study"]["quiz"]
        picture = c.get(f"/v1/drafts/{draft['draftId']}/pages/2/picture")
        assert picture.status_code == 200 and picture.content[:3] == b"\xff\xd8\xff"

        url = f"/v1/drafts/{draft['draftId']}/pages/2/rewrite"
        old_ids = {p["id"] for p in content["paragraphs"] if p["page"] == 2}
        r = c.post(url, json={"mode": "skip", "draft": draft})
        assert r.status_code == 200, r.text
        skipped = r.json()["draft"]
        assert not [p for p in skipped["content"]["paragraphs"] if p["page"] == 2]
        assert next(p for p in skipped["content"]["pages"] if p["n"] == 2)["mode"] == "skip"
        cited = {i for key in ("flashcards", "quiz") for x in skipped["study"][key] for i in x["paragraphIds"]}
        assert not (cited & old_ids)

        r = c.post(url, json={"mode": "explain", "draft": skipped})
        assert r.status_code == 200, r.text
        back = r.json()["draft"]
        new_ids = {p["id"] for p in back["content"]["paragraphs"] if p["page"] == 2}
        assert new_ids and not (new_ids & old_ids), "ids of removed paragraphs are never used again"
        assert [p["page"] for p in back["content"]["paragraphs"]] == sorted(p["page"] for p in back["content"]["paragraphs"])
        assert errors_for("draft.schema.json", back) == []
        assert_problem(c.post(f"/v1/drafts/{draft['draftId']}/pages/9/rewrite", json={"mode": "skip", "draft": back}), 404, "not_found")

        done = wait_job(c, c.post("/v1/jobs", json=build_request(approve(back), key="pages-build")).json()["jobId"])
        assert done["status"] == "succeeded", done
        validate_zip(c.get(done["result"]["artifactUrl"]).content, tmp_path)


def test_pasted_text_has_no_pages(tmp_path):
    with running(tmp_path / "d") as c:
        source = c.post("/v1/sources", files={"file": ("t.txt", b"# Magnets\n\nA magnet attracts iron objects.", "text/plain")}).json()
        job = c.post("/v1/jobs", json={"kind": "draft", "idempotencyKey": "text-key-0001", "chapterId": "magnets",
                                       "sourceId": source["sourceId"], "targetLanguage": "hi"}).json()
        done = wait_job(c, job["jobId"])
        assert done["status"] == "succeeded", done
        content = c.get(f"/v1/drafts/{done['result']['draftId']}").json()["content"]
        assert "pages" not in content and not [p for p in content["paragraphs"] if "page" in p]
