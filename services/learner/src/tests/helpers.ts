import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { vi } from "vitest";
import { db } from "../db/db";
import type { ClassIndex, Manifest } from "../lib/types";

const FX = join(process.cwd(), "..", "..", "contracts", "fixtures");

export function packDir(v: 1 | 2): string {
  return join(FX, `golden-pack-v${v}`);
}
export function readPackFile(v: 1 | 2, path: string): Uint8Array {
  return new Uint8Array(readFileSync(join(packDir(v), path)));
}
export function manifestOf(v: 1 | 2): Manifest {
  return JSON.parse(readFileSync(join(packDir(v), "manifest.json"), "utf-8")) as Manifest;
}
export function fixtureJson<T>(name: string): T {
  return JSON.parse(readFileSync(join(FX, name), "utf-8")) as T;
}
export function classIndex(v: 1 | 2): ClassIndex {
  const idx = fixtureJson<ClassIndex>("class-index.example.json");
  idx.chapters[0].version = v;
  idx.chapters[0].manifestUrl = `/packs/how-plants-make-food/${v}/manifest.json`;
  return idx;
}
export function listFiles(dir: string, base = ""): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? listFiles(p, `${base}${n}/`) : [`${base}${n}`];
  });
}

export interface FakeRegistry {
  requested: string[];
  tamper: Set<string>;
  failOnce: Map<string, "mid-stream">;
  rangeHeaders: string[];
  paths: string[];
}

/** Installs a fetch stub that serves the golden packs; returns the request log. */
export function installFakeRegistry(): FakeRegistry {
  const state: FakeRegistry = { requested: [], tamper: new Set(), failOnce: new Map(), rangeHeaders: [], paths: [] };
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    // Layout v1 (/packs/...) and v2 (/class-packs/CODE/...) serve the same golden files.
    const m = /^\/(?:packs|class-packs\/[A-Z0-9]{6})\/([a-z0-9-]+)\/(\d+)\/(.+)$/.exec(url.pathname);
    if (!m) return new Response("{}", { status: 404 });
    const rel = m[3];
    state.requested.push(`${m[2]}/${rel}`);
    state.paths.push(url.pathname);
    let data: Uint8Array;
    try {
      data = readPackFile(Number(m[2]) as 1 | 2, rel);
    } catch {
      return new Response(JSON.stringify({ title: "nope", status: 404, code: "not_found" }), { status: 404, headers: { "Content-Type": "application/problem+json" } });
    }
    if (state.tamper.has(rel)) data = new TextEncoder().encode(new TextDecoder().decode(data).replace("पौधे", "पेड़"));
    const range = (init?.headers as Record<string, string> | undefined)?.Range;
    if (range) state.rangeHeaders.push(range);
    const start = range ? Number(/bytes=(\d+)-/.exec(range)?.[1] ?? 0) : 0;
    if (state.failOnce.get(rel) === "mid-stream" && !range) {
      state.failOnce.delete(rel);
      const half = data.slice(0, Math.floor(data.length / 2));
      let sent = false;
      const stream = new ReadableStream<Uint8Array>({
        pull(c) {
          if (!sent) {
            sent = true;
            c.enqueue(half);
          } else c.error(new Error("connection lost"));
        },
      });
      return new Response(stream, { status: 200 });
    }
    return new Response(data.slice(start), { status: range ? 206 : 200 });
  });
  return state;
}

export async function resetDb(): Promise<void> {
  await Promise.all(db.tables.map((t) => t.clear()));
}
