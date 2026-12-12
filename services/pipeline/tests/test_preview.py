"""Page pictures and layouts of an uploaded source (pipeline API 1.4.0)."""
import pymupdf


def _pdf() -> bytes:
    doc = pymupdf.open()
    page = doc.new_page(width=400, height=600)
    page.insert_text((40, 60), "Exploring magnets", fontsize=24)
    page.insert_text((40, 120), "A magnet pulls objects made of iron towards it.", fontsize=11)
    page.insert_text((40, 140), "Every magnet has a north pole and a south pole.", fontsize=11)
    pix = pymupdf.Pixmap(pymupdf.csRGB, pymupdf.IRect(0, 0, 40, 40), False)
    pix.clear_with(120)
    page.insert_image(pymupdf.Rect(100, 300, 300, 500), pixmap=pix)
    doc.new_page(width=400, height=600)
    data = doc.tobytes()
    doc.close()
    return data


def test_info_picture_and_layout(client):
    source = client.post("/v1/sources", files={"file": ("magnets.pdf", _pdf(), "application/pdf")}).json()
    base = f"/v1/sources/{source['sourceId']}"

    info = client.get(base).json()
    assert (info["filename"], info["pages"], info["kind"]) == ("magnets.pdf", 2, "pdf")
    assert info["bytes"] > 0

    picture = client.get(f"{base}/pages/1")
    assert picture.status_code == 200 and picture.headers["content-type"] == "image/jpeg"
    assert picture.content[:3] == b"\xff\xd8\xff"
    assert client.get(f"{base}/pages/1").content == picture.content  # served from the cache

    layout = client.get(f"{base}/pages/1/layout").json()
    kinds = [b["kind"] for b in layout["blocks"]]
    assert kinds[0] == "heading" and "text" in kinds and "figure" in kinds and not layout["scanned"]
    assert all(0 <= v <= 1 for b in layout["blocks"] for v in b["box"])
    assert layout["blocks"][0]["text"] == "Exploring magnets"

    empty = client.get(f"{base}/pages/2/layout").json()
    assert empty["scanned"] and empty["blocks"] == []


def test_decoration_is_not_counted_as_a_picture(client):
    """A background, a mark repeated on every page and a thin strip are left out; the illustration stays."""
    def grey(level: int) -> "pymupdf.Pixmap":
        pix = pymupdf.Pixmap(pymupdf.csRGB, pymupdf.IRect(0, 0, 40, 40), False)
        pix.clear_with(level)
        return pix

    doc = pymupdf.open()
    for n in range(4):
        page = doc.new_page(width=400, height=600)
        page.insert_text((40, 60), "A magnet pulls objects made of iron towards it.", fontsize=11)
        page.insert_image(page.rect, pixmap=grey(250), keep_proportion=False)
        page.insert_image(pymupdf.Rect(100, 200, 300, 400), pixmap=grey(200))
        if n == 0:
            page.insert_image(pymupdf.Rect(40, 450, 140, 550), pixmap=grey(90))
            page.insert_image(pymupdf.Rect(200, 450, 212, 550), pixmap=grey(60), keep_proportion=False)
    data = doc.tobytes()
    doc.close()

    source = client.post("/v1/sources", files={"file": ("m.pdf", data, "application/pdf")}).json()
    blocks = client.get(f"/v1/sources/{source['sourceId']}/pages/1/layout").json()["blocks"]
    figures = [b["box"] for b in blocks if b["kind"] == "figure"]
    assert figures == [[0.1, 0.75, 0.25, 0.1667]]


def test_missing_source_page_and_text_source(client):
    assert client.get("/v1/sources/nope").status_code == 404
    text = client.post("/v1/sources", files={"file": ("notes.txt", b"Magnets have poles.", "text/plain")}).json()
    assert client.get(f"/v1/sources/{text['sourceId']}").json()["kind"] == "txt"
    assert client.get(f"/v1/sources/{text['sourceId']}/pages/1").status_code == 404
    pdf = client.post("/v1/sources", files={"file": ("m.pdf", _pdf(), "application/pdf")}).json()
    assert client.get(f"/v1/sources/{pdf['sourceId']}/pages/3").status_code == 404
    assert client.get(f"/v1/sources/{pdf['sourceId']}/pages/0/layout").status_code == 404
