"""Shared loader so every tool validates against the exact same schema files."""
import json
from pathlib import Path
from referencing import Registry, Resource
from referencing.jsonschema import DRAFT202012
from jsonschema import Draft202012Validator

SCHEMA_DIR = Path(__file__).resolve().parent.parent / "contracts" / "schemas"


def load_registry() -> Registry:
    resources = []
    for p in sorted(SCHEMA_DIR.glob("*.schema.json")):
        contents = json.loads(p.read_text(encoding="utf-8"))
        resources.append((p.name, Resource.from_contents(contents, default_specification=DRAFT202012)))
    return Registry().with_resources(resources)


_REGISTRY = None


def validator_for(schema_filename: str) -> Draft202012Validator:
    global _REGISTRY
    if _REGISTRY is None:
        _REGISTRY = load_registry()
    schema = json.loads((SCHEMA_DIR / schema_filename).read_text(encoding="utf-8"))
    return Draft202012Validator(schema, registry=_REGISTRY, format_checker=Draft202012Validator.FORMAT_CHECKER)


def errors_for(schema_filename: str, instance) -> list[str]:
    v = validator_for(schema_filename)
    out = []
    for e in sorted(v.iter_errors(instance), key=lambda e: list(e.absolute_path)):
        path = "/".join(str(x) for x in e.absolute_path) or "(root)"
        out.append(f"{path}: {e.message[:200]}")
    return out
