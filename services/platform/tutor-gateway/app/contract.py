"""Validates requests against the shared JSON Schemas in contracts/schemas (loaded from disk, never copied)."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator
from referencing import Registry, Resource
from referencing.jsonschema import DRAFT202012


class ContractValidator:
    def __init__(self, repo_root: Path) -> None:
        schema_dir = repo_root / "contracts" / "schemas"
        resources = [(p.name, Resource.from_contents(json.loads(p.read_text(encoding="utf-8")),
                                                     default_specification=DRAFT202012))
                     for p in sorted(schema_dir.glob("*.schema.json"))]
        registry = Registry().with_resources(resources)
        self._ask_request, self._intent_request = (
            Draft202012Validator({"$ref": f"tutor.schema.json#/$defs/{name}"}, registry=registry,
                                 format_checker=Draft202012Validator.FORMAT_CHECKER) for name in ("AskRequest", "IntentRequest"))

    def ask_request_errors(self, instance: Any) -> list[dict[str, str]]:
        return self._errors(self._ask_request, instance)

    def intent_request_errors(self, instance: Any) -> list[dict[str, str]]:
        return self._errors(self._intent_request, instance)

    @staticmethod
    def _errors(validator: Draft202012Validator, instance: Any) -> list[dict[str, str]]:
        found = sorted(validator.iter_errors(instance), key=lambda e: list(map(str, e.absolute_path)))
        return [{"path": "/".join(str(p) for p in e.absolute_path) or "(body)", "message": e.message[:200]} for e in found[:10]]
