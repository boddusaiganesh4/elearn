"""Locate the shared contracts and validate against them. Schemas are loaded from disk, never copied."""
import json
from functools import cache, lru_cache
from pathlib import Path

from jsonschema import Draft202012Validator
from referencing import Registry, Resource
from referencing.jsonschema import DRAFT202012


@lru_cache(maxsize=1)
def repo_root() -> Path:
    for parent in Path(__file__).resolve().parents:
        if (parent / "contracts" / "schemas").is_dir():
            return parent
    raise RuntimeError("contracts/schemas not found above services/pipeline; the shared folders are required")


def schema_dir() -> Path:
    return repo_root() / "contracts" / "schemas"


def validate_pack_script() -> Path:
    path = repo_root() / "tools" / "validate_pack.py"
    if not path.is_file():
        raise RuntimeError("tools/validate_pack.py not found; the shared folders are required")
    return path


def golden_pack_dir() -> Path | None:
    path = repo_root() / "contracts" / "fixtures" / "golden-pack-v1"
    return path if path.is_dir() else None


@lru_cache(maxsize=1)
def _registry() -> Registry:
    resources = [
        (p.name, Resource.from_contents(json.loads(p.read_text(encoding="utf-8")), default_specification=DRAFT202012))
        for p in sorted(schema_dir().glob("*.schema.json"))
    ]
    return Registry().with_resources(resources)


@cache
def _validator(schema_file: str) -> Draft202012Validator:
    schema = json.loads((schema_dir() / schema_file).read_text(encoding="utf-8"))
    return Draft202012Validator(schema, registry=_registry(), format_checker=Draft202012Validator.FORMAT_CHECKER)


def errors_for(schema_file: str, instance) -> list[dict]:
    """Return [{path, message}] (empty when valid), the shape of Problem.errors."""
    found = []
    for e in sorted(_validator(schema_file).iter_errors(instance), key=lambda e: list(e.absolute_path)):
        found.append({"path": "/".join(str(x) for x in e.absolute_path) or "(root)", "message": e.message[:300]})
    return found
