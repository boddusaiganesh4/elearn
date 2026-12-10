"""Regenerate one branch of a mind map (studio plan 5.4): a synchronous call that returns a proposed subtree.

The studio shows the proposal as a diff and only saves it when the teacher accepts. Nothing is stored here.
"""
from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from app.errors import ProblemError
from app.llm import prompts
from app.llm.adapter import InvalidOutput, QuotaExhausted, UpstreamUnavailable
from app.llm.schemas import MindmapOut
from app.stages.study import cite
from app.util.ids import unique_slug
from app.util.nfc import nfc
from app.util.timeutil import utcnow

router = APIRouter()


class BranchParagraph(BaseModel):
    id: str = Field(pattern=r"^p\d{3,4}$")
    text: str = Field(max_length=6000)


class BranchTerm(BaseModel):
    id: str
    en: str
    localized: str


class BranchNode(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    depth: Literal[1, 2]
    label: str = Field(max_length=120)
    paragraphIds: list[str] = Field(default_factory=list, max_length=50)


class BranchRequest(BaseModel):
    language: str = Field(min_length=2, max_length=8)
    title: str = Field(default="", max_length=200)
    paragraphs: list[BranchParagraph] = Field(min_length=1, max_length=400)
    terms: list[BranchTerm] = Field(default_factory=list, max_length=300)
    branch: BranchNode
    siblings: list[str] = Field(default_factory=list, max_length=20)
    takenIds: list[str] = Field(default_factory=list, max_length=500)
    instruction: str = Field(default="", max_length=300)


def _clean(text: str | None) -> str:
    return nfc(" ".join((text or "").split()))


def normalise_branch(out: MindmapOut, req: BranchRequest, valid: set[str], term_ids: set[str]) -> list[dict] | None:
    """The branch root keeps its id; cards get fresh ids that do not collide with the rest of the map."""
    taken = set(req.takenIds) | {req.branch.id}

    def node(n, depth: int, node_id: str) -> dict | None:
        cites = cite(n.paragraphIds, valid)
        label = _clean(n.label)
        if not cites or not label:
            return None
        d = {"id": node_id, "depth": depth, "label": label if len(label) <= 60 else label[:59].rstrip() + "…", "paragraphIds": cites}
        if depth == 2:
            if not _clean(n.definition) or not _clean(n.example):
                return None
            d.update(definition=_clean(n.definition), example=_clean(n.example))
        if n.termId in term_ids:
            d["termId"] = n.termId
        if n.examImportant is not None:
            d["examImportant"] = n.examImportant
        return d

    heads = [n for n in out.nodes if n.depth == req.branch.depth]
    head = next((n for n in heads if n.id == req.branch.id), heads[0] if heads else None)
    root = node(head, req.branch.depth, req.branch.id) if head else None
    if not root:
        return None
    root["parentId"] = None  # the studio keeps the branch's real parent
    nodes = [root]
    if req.branch.depth == 1:
        for n in out.nodes:
            if n.depth == 2 and n.parentId == head.id and len(nodes) < 4:
                d = node(n, 2, unique_slug(n.id or n.label, taken))
                if d:
                    d["parentId"] = req.branch.id
                    nodes.append(d)
        if len(nodes) < 2:
            return None
    return nodes


@router.post("/v1/mindmap/branch")
def regenerate_branch(body: BranchRequest, request: Request) -> dict:
    provider = request.app.state.provider
    valid = {p.id for p in body.paragraphs}
    term_ids = {t.id for t in body.terms}
    chapter = prompts.chapter_block([{"id": p.id, "text": p.text} for p in body.paragraphs])
    data = {"title": body.title, "branch": body.branch.model_dump(), "siblings": body.siblings,
            "terms": [t.model_dump() for t in body.terms], "instruction": body.instruction}
    note = ""
    for _ in range(2):
        system, prompt = prompts.render("mindmap_branch", body.language, data, chapter=chapter, retry_note=note)
        try:
            out = provider.generate_json(task="mindmap_branch", tier="bulk", system=system, prompt=prompt, schema=MindmapOut)
        except QuotaExhausted as q:
            wait = max(1, int((q.retry_at - utcnow()).total_seconds()))
            raise ProblemError("quota_exhausted", "The AI service has used today's quota. Try again later.", retry_after=wait) from q
        except UpstreamUnavailable as u:
            raise ProblemError("upstream_unavailable", "The AI service is not reachable. Try again in a minute.") from u
        except InvalidOutput:
            out = None
        nodes = normalise_branch(out, body, valid, term_ids) if out else None
        if nodes:
            return {"nodes": nodes}
        note = "RETRY. The branch was invalid: keep the same id and depth, cite paragraph ids, give cards a definition and an example."
    raise ProblemError("schema_mismatch", "The AI did not return a usable branch twice. Try again or edit it by hand.")
