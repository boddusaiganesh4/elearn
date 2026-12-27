"""Pydantic models mirroring contracts/openapi/pipeline.yaml (camelCase on the wire)."""
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

TargetLanguage = Literal["hi", "kn", "ta", "te", "mr", "bn", "gu", "ml", "or", "pa", "as"]
Slug = Annotated[str, Field(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=64)]
Key = Annotated[str, Field(min_length=8, max_length=80)]


class Camel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class Source(Camel):
    source_id: str
    filename: str
    pages: int = Field(ge=1)
    needs_ocr: bool
    suspected_legacy_font: bool | None = None


class LockedTerm(Camel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="ignore")
    en: str
    localized: str


class DraftJobRequest(Camel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")
    kind: Literal["draft"]
    idempotency_key: Key
    chapter_id: Slug
    source_id: str
    target_language: TargetLanguage
    title: str | None = Field(default=None, max_length=200)
    class_code: str | None = Field(default=None, max_length=12)
    locked_terms: list[LockedTerm] = Field(default_factory=list)
    # Languages to add beside the class language (MULTI-LANGUAGE-PLAN.md)
    languages: list[TargetLanguage] = Field(default_factory=list, max_length=8)


class License(Camel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")
    name: str
    attribution: str | None = None
    redistributable: bool


class BuildOptions(Camel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")
    audio: bool = True
    audio_levels: list[Literal["standard", "simple"]] = Field(default_factory=lambda: ["simple", "standard"])
    embeddings: bool = True


class BuildJobRequest(Camel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")
    kind: Literal["build"]
    idempotency_key: Key
    version: int | None = Field(default=None, ge=1)
    draft: dict
    license: License
    options: BuildOptions = Field(default_factory=BuildOptions)


class JobResult(Camel):
    draft_id: str | None = None
    artifact_url: str | None = None
    client_bytes: int | None = None


def pydantic_errors(exc) -> list[dict]:
    """Convert pydantic errors to Problem.errors entries."""
    return [{"path": "/".join(str(p) for p in e["loc"]) or "(root)", "message": e["msg"][:300]} for e in exc.errors()]
