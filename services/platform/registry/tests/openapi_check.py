"""Validate real HTTP responses against an OpenAPI file from contracts/openapi (the contract is the source)."""
from __future__ import annotations

import os
import sys
from pathlib import Path
from typing import Any

import yaml
from jsonschema import Draft202012Validator

ROOT = (Path(os.environ["ALP_REPO_ROOT"]).resolve() if os.environ.get("ALP_REPO_ROOT")
        else next(p for p in Path(__file__).resolve().parents if (p / "contracts").is_dir()))
sys.path.insert(0, str(ROOT / "tools"))
from alp_schemas import load_registry  # noqa: E402

PROBLEM = {"$ref": "common.schema.json#/$defs/Problem"}


class OpenApi:
    def __init__(self, filename: str) -> None:
        self.doc = yaml.safe_load((ROOT / "contracts" / "openapi" / filename).read_text(encoding="utf-8"))
        self.registry = load_registry()

    def _pointer(self, ref: str) -> Any:
        node: Any = self.doc
        for part in ref.removeprefix("#/").split("/"):
            node = node[part]
        return node

    def _inline(self, node: Any) -> Any:
        if isinstance(node, dict):
            ref = node.get("$ref")
            if isinstance(ref, str) and ref.startswith("../schemas/"):
                return {"$ref": ref.removeprefix("../schemas/")}
            if isinstance(ref, str) and ref.startswith("#/"):
                return self._inline(self._pointer(ref))
            return {k: self._inline(v) for k, v in node.items()}
        if isinstance(node, list):
            return [self._inline(v) for v in node]
        return node

    def _validate(self, schema: Any, instance: Any) -> None:
        validator = Draft202012Validator(schema, registry=self.registry, format_checker=Draft202012Validator.FORMAT_CHECKER)
        errors = [e.message for e in validator.iter_errors(instance)]
        assert not errors, f"response does not match the contract: {errors[:3]}"

    def check(self, response: Any, path_template: str, method: str) -> None:
        """Status must be documented (or any 4xx/5xx as Problem), and the JSON body must match the schema."""
        status = str(response.status_code)
        ctype = response.headers.get("content-type", "").split(";")[0]
        if response.status_code >= 400:
            assert ctype == "application/problem+json", f"{status} must be application/problem+json, got {ctype}"
            self._validate(self._inline(PROBLEM), response.json())
            return
        declared = self.doc["paths"][path_template][method.lower()]["responses"]
        assert status in declared, f"{method} {path_template} does not document {status}"
        entry = self._inline(declared[status])
        content = entry.get("content", {})
        if not content or ctype not in content:
            return
        if ctype in ("application/json", "application/problem+json"):
            self._validate(content[ctype]["schema"], response.json())
