import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import type { ValidateFunction } from "ajv";
import { contractsDir } from "@/lib/repo";

export type FieldError = { path: string; message: string };

const SCHEMA_DIR = path.join(contractsDir(), "schemas");

let ajv: Ajv2020 | null = null;
const cache = new Map<string, ValidateFunction>();

/** Load every contract schema from contracts/schemas (the single source of truth). */
function getAjv(): Ajv2020 {
  if (ajv) return ajv;
  const instance = new Ajv2020({ allErrors: true, strict: false });
  addFormats(instance);
  for (const file of fs.readdirSync(SCHEMA_DIR).filter((f) => f.endsWith(".schema.json"))) {
    const schema = JSON.parse(fs.readFileSync(path.join(SCHEMA_DIR, file), "utf-8"));
    schema.$id = file;
    instance.addSchema(schema, file);
  }
  ajv = instance;
  return instance;
}

function compile(ref: string): ValidateFunction {
  const hit = cache.get(ref);
  if (hit) return hit;
  const fn = getAjv().compile({ $ref: ref });
  cache.set(ref, fn);
  return fn;
}

/** Validate `data` against a schema file, e.g. "draft.schema.json" or "common.schema.json#/$defs/ClassCode". */
export function errorsFor(ref: string, data: unknown): FieldError[] {
  const fn = compile(ref);
  if (fn(data)) return [];
  return (fn.errors ?? []).slice(0, 25).map((e) => ({ path: e.instancePath || "(body)", message: e.message ?? "invalid" }));
}

export const isValid = (ref: string, data: unknown): boolean => errorsFor(ref, data).length === 0;
