"""The gateway follows the class index to layout v2 class packs (plan 6.12) and never mixes two classes' packs."""
from __future__ import annotations

from typing import Any

from conftest import CHAPTER, CODE, OTHER_CODE


def test_reads_class_packs_named_by_the_class_index(make_harness: Any, openapi) -> None:
    h = make_harness(layout="v2")
    r = h.ask()
    assert r.status_code == 200 and r.json()["grounded"] is True
    hits = h.registry.state.hits
    assert f"public:{CODE}:1:manifest.json" in hits and f"public:{CODE}:1:content.json" in hits
    assert f"internal:{CODE}:1:embeddings.json" in hits
    assert not any(x.startswith("public:1:") for x in hits)  # no v1 path was tried


def test_same_chapter_id_in_two_classes_loads_each_class_pack(make_harness: Any) -> None:
    h = make_harness(layout="v2")
    assert h.ask().status_code == 200
    assert h.ask(classCode=OTHER_CODE).status_code == 200
    hits = h.registry.state.hits
    assert f"public:{OTHER_CODE}:1:manifest.json" in hits and f"public:{OTHER_CODE}:1:content.json" in hits
    assert h.ask(classCode=OTHER_CODE, chapterId=CHAPTER, chapterVersion=2).status_code == 404  # not listed for that class
