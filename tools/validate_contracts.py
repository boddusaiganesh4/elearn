#!/usr/bin/env python3
"""Check that every schema and OpenAPI file in contracts/ is itself valid. Run before every commit that touches contracts/."""
import json
import sys
from pathlib import Path

import yaml
from openapi_spec_validator import validate
from openapi_spec_validator.readers import read_from_filename
from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parent.parent / "contracts"
bad = 0
for p in sorted((ROOT / "schemas").glob("*.json")):
    try:
        Draft202012Validator.check_schema(json.loads(p.read_text(encoding="utf-8")))
        print("ok   schema", p.name)
    except Exception as e:  # noqa: BLE001
        bad += 1
        print("FAIL schema", p.name, str(e)[:200])
for p in sorted((ROOT / "openapi").glob("*.yaml")):
    try:
        spec, url = read_from_filename(str(p))
        validate(spec, base_uri=p.resolve().as_uri())
        print("ok   openapi", p.name)
    except Exception as e:  # noqa: BLE001
        bad += 1
        print("FAIL openapi", p.name, str(e)[:300])
sys.exit(1 if bad else 0)
