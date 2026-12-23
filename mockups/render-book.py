"""Makes the page pictures the mockup shows, from TestBook.pdf in the repo root.

    ..\\.venv\\Scripts\\python.exe render-book.py

The pictures are the textbook's own pages (NCERT, "not to be republished"), so
book/ is listed in .gitignore. Keep it on your own computer.
"""
from pathlib import Path

import pymupdf

HERE = Path(__file__).resolve().parent
OUT = HERE / "book"
PREVIEW = 80 / 72  # the crop boxes below were measured on an 80 dpi preview

# name: (PDF page, left, top, right, bottom)
FIGURES = {
    "reshma": (1, 62, 222, 240, 372), "ship": (1, 302, 362, 588, 540), "compass-old": (1, 72, 636, 212, 776),
    "items": (2, 68, 68, 582, 152), "shapes": (2, 142, 358, 382, 516),
    "objects": (3, 72, 70, 565, 266),
    "filings": (4, 142, 650, 345, 728),
    "hanging": (5, 420, 385, 582, 532),
    "compass": (6, 64, 382, 236, 552),
    "stroke": (7, 432, 128, 596, 232), "cork": (7, 440, 342, 580, 446),
    "pencils": (8, 176, 378, 574, 644),
    "deflect": (9, 115, 488, 452, 765),
    "wood": (10, 86, 380, 412, 604),
    "garland": (11, 96, 546, 248, 734),
    "maze": (12, 170, 118, 362, 414), "water": (12, 374, 236, 582, 414), "cars": (12, 168, 500, 578, 598),
    "safe": (13, 348, 104, 530, 196),
    "uclips": (15, 354, 306, 584, 376),
    "rings": (16, 476, 175, 592, 328), "three": (16, 382, 376, 588, 518),
    "frog": (17, 108, 188, 472, 502),
    "kinds": (18, 66, 226, 594, 494),
}
BESIDE_TEXT = {"stroke": (80, 120, 466, 196)}


def main() -> None:
    OUT.mkdir(exist_ok=True)
    doc = pymupdf.open(HERE.parent / "TestBook.pdf")
    for number, page in enumerate(doc, start=1):
        page.get_pixmap(dpi=130).save(OUT / f"page-{number:02d}.jpg", jpg_quality=78)
    for name, (number, *box) in FIGURES.items():
        clip = pymupdf.Rect(*(v / PREVIEW for v in box))
        page = pymupdf.open(HERE.parent / "TestBook.pdf")[number - 1]
        if name in BESIDE_TEXT:  # take the neighbouring words off before cropping
            page.add_redact_annot(pymupdf.Rect(*(v / PREVIEW for v in BESIDE_TEXT[name])))
            page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE)
        page.get_pixmap(dpi=170, clip=clip).save(OUT / f"{name}.jpg", jpg_quality=82)
    size = sum(f.stat().st_size for f in OUT.glob("page-*.jpg"))
    print(f"{doc.page_count} pages and {len(FIGURES)} pictures written to {OUT} ({size / 1e6:.1f} MB of pages)")


if __name__ == "__main__":
    main()
