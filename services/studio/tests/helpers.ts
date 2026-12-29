import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import type { AddressInfo } from "node:net";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { load as loadYaml } from "js-yaml";
import type { Draft, DraftLesson, LessonLine, LessonTopic } from "@/lib/types";
import { madeFrom, translationState } from "@/lib/translations";

import { repoRoot } from "@/lib/repo";
const ROOT = repoRoot();
const FIXTURES = path.join(ROOT, "contracts", "fixtures");
const readJson = (p: string) => JSON.parse(fs.readFileSync(p, "utf-8"));

// ------------------------------------------------------------------ golden draft

/** The golden pack converted into a Draft (flags: [], review, revision), as the brief asks for the seed. */
export function goldenDraft(): Draft {
  const pack = path.join(FIXTURES, "golden-pack-v1");
  const part = (f: string) => readJson(path.join(pack, f));
  return {
    schemaVersion: "1.0",
    draftId: "how-plants-make-food-d1",
    chapterId: "how-plants-make-food",
    revision: 1,
    content: part("content.json"),
    glossary: part("glossary.json"),
    study: part("study.json"),
    mindmap: part("mindmap.json"),
    qa: part("qa.json"),
    flags: [],
    review: { status: "draft" },
  };
}

/** The golden draft with the English of golden-pack-v4, laid out as draft.english. */
export function draftWithEnglish(checked = false): Draft {
  const part = (f: string) => readJson(path.join(FIXTURES, "golden-pack-v4", f));
  const d = goldenDraft();
  const [content, study, glossary, mindmap, qa] = ["content.json", "study.json", "glossary.json", "mindmap.json", "qa.json"].map(part);
  d.english = {
    sentences: content.paragraphs.flatMap((p: { kind: string; sentences: { id: string; sourceSimple: string }[] }) =>
      p.kind === "equation" ? [] : p.sentences.map((s) => ({ id: s.id, simple: s.sourceSimple }))),
    ...study.english, glossary: glossary.english.terms, mindmap: mindmap.english.nodes, qa: qa.english.items,
    figures: content.english.figures, equations: content.english.equations, ...(checked ? { checked: true } : {}),
  };
  return d;
}

/** The lesson of golden-pack-v5, as the pipeline would write it: one example is marked for the teacher. */
export function goldenLesson(): DraftLesson {
  const doc = readJson(path.join(FIXTURES, "golden-pack-v5", "media", "lesson.json")) as DraftLesson;
  const line = ({ id, speaker, kind, text, paragraphIds, pauseAfterMs }: LessonLine): LessonLine => ({
    id, speaker, kind, text, paragraphIds, ...(pauseAfterMs ? { pauseAfterMs } : {}),
    ...(id === "t00.l02" ? { check: { reason: "outside_book" as const, message: "This example is not from the chapter." } } : {}),
  });
  return { speakers: doc.speakers, topics: doc.topics.map((t) => ({
    id: t.id, kind: t.kind, title: t.title, paragraphIds: t.kind === "topic" ? [t.id === "t01" ? "p002" : "p003"] : [], lines: t.lines.map(line), again: t.again.map(line),
  })) };
}

export const goldenEvents = () => readJson(path.join(FIXTURES, "events.example.json")) as { events: Record<string, unknown>[] };
export const goldenZip = () => fs.readFileSync(path.join(FIXTURES, "golden-pack-v1.zip"));

// ------------------------------------------------------------------ OpenAPI response validation

let validator: Ajv2020 | null = null;

function rewriteRefs(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(rewriteRefs);
  if (node && typeof node === "object") {
    return Object.fromEntries(
      Object.entries(node).map(([k, v]) => {
        if (k === "$ref" && typeof v === "string") {
          if (v.startsWith("../schemas/")) return [k, v.slice("../schemas/".length)];
          if (v.startsWith("#/")) return [k, `studio-api.yaml#/$defs/${v.slice("#/components/".length)}`];
        }
        return [k, rewriteRefs(v)];
      }),
    );
  }
  return node;
}

/** Errors of `data` against a schema component of contracts/openapi/studio-api.yaml. */
export function openapiErrors(component: string, data: unknown): string[] {
  if (!validator) {
    validator = new Ajv2020({ allErrors: true, strict: false });
    addFormats(validator);
    const dir = path.join(ROOT, "contracts", "schemas");
    for (const f of fs.readdirSync(dir)) validator.addSchema({ ...readJson(path.join(dir, f)), $id: f }, f);
    const doc = loadYaml(fs.readFileSync(path.join(ROOT, "contracts", "openapi", "studio-api.yaml"), "utf-8")) as { components: unknown };
    validator.addSchema({ $id: "studio-api.yaml", $defs: rewriteRefs(doc.components) }, "studio-api.yaml");
  }
  const fn = validator.compile({ $ref: `studio-api.yaml#/$defs/schemas/${component}` });
  return fn(data) ? [] : (fn.errors ?? []).map((e) => `${e.instancePath} ${e.message}`);
}

export function validateProblem(body: unknown): string[] {
  openapiErrors("Lock", { holder: "x", expiresAt: "2026-01-01T00:00:00Z" }); // make sure the registry is built
  const fn = validator!.compile({ $ref: "common.schema.json#/$defs/Problem" });
  return fn(body) ? [] : (fn.errors ?? []).map((e) => `${e.instancePath} ${e.message}`);
}

// ------------------------------------------------------------------ test doubles for pipeline and registry

type Handler = (req: http.IncomingMessage, body: Buffer, res: http.ServerResponse) => void;

async function listen(handler: Handler): Promise<{ url: string; close: () => Promise<void> }> {
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => handler(req, Buffer.concat(chunks), res));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, close: () => new Promise<void>((r) => { server.close(() => r()); server.closeAllConnections(); }) };
}

const send = (res: http.ServerResponse, status: number, body: unknown, type = "application/json") => {
  const data = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
  res.writeHead(status, { "Content-Type": status >= 400 ? "application/problem+json" : type });
  res.end(data);
};
const problem = (res: http.ServerResponse, status: number, code: string, detail = code) =>
  send(res, status, { type: `urn:alp:problem:${code}`, title: code, status, code, detail });

export type PipelineDouble = Awaited<ReturnType<typeof startPipelineDouble>>;

/** Written from pipeline.yaml: sources, jobs (idempotent), drafts, artifact, quota. */
export async function startPipelineDouble() {
  const state = {
    mode: "succeed" as "succeed" | "running" | "paused" | "fail",
    branchMode: "ok" as "ok" | "quota",
    jobs: new Map<string, Record<string, unknown>>(),
    requests: [] as { path: string; body: Record<string, unknown> | null }[],
    down: false,
    sourceCount: 0,
  };
  const server = await listen((req, body, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    const json = body.length && (req.headers["content-type"] ?? "").includes("json") ? JSON.parse(body.toString()) : null;
    state.requests.push({ path: `${req.method} ${url.pathname}`, body: json });
    if (state.down) return problem(res, 503, "upstream_unavailable");
    if (req.method === "POST" && url.pathname === "/v1/sources") {
      state.sourceCount++;
      return send(res, 201, { sourceId: `src-${state.sourceCount}`, filename: "chapter.pdf", pages: 3, needsOcr: false });
    }
    const src = /^\/v1\/sources\/(src-\d+)(?:\/pages\/(\d+)(\/layout)?)?$/.exec(url.pathname);
    if (src && req.method === "GET") {
      const [, sourceId, page, layout] = src;
      if (!page) return send(res, 200, { sourceId, filename: "chapter.pdf", pages: 3, needsOcr: false, kind: "pdf", bytes: 2048 });
      if (Number(page) > 3) return problem(res, 404, "not_found");
      if (layout) return send(res, 200, { page: Number(page), width: 600, height: 800, scanned: false, blocks: [{ kind: "text", box: [0.1, 0.1, 0.8, 0.1], text: "Magnets have poles." }] });
      return send(res, 200, Buffer.from([0xff, 0xd8, 0xff, 0xd9]), "image/jpeg");
    }
    if (req.method === "POST" && url.pathname === "/v1/jobs") {
      const key = json.idempotencyKey as string;
      const existing = state.jobs.get(key);
      if (existing) return send(res, 200, existing);
      const now = new Date().toISOString();
      const job = { jobId: `job-${state.jobs.size + 1}`, kind: json.kind, status: "queued", stage: json.kind === "draft" ? "extract" : "audio", percent: 0, createdAt: now, updatedAt: now };
      state.jobs.set(key, job);
      return send(res, 202, job);
    }
    const jobMatch = /^\/v1\/jobs\/([^/]+)(\/artifact)?$/.exec(url.pathname);
    if (jobMatch && req.method === "GET") {
      const job = [...state.jobs.values()].find((j) => j.jobId === jobMatch[1]);
      if (!job) return problem(res, 404, "not_found");
      if (jobMatch[2]) return send(res, 200, goldenZip(), "application/zip");
      const now = new Date().toISOString();
      const base = { ...job, updatedAt: now };
      if (state.mode === "running") return send(res, 200, { ...base, status: "running", stage: "translate", percent: 40 });
      if (state.mode === "paused") return send(res, 200, { ...base, status: "paused_quota", stage: "translate", percent: 40, resumesAt: "2026-12-06T12:30:00Z" });
      if (state.mode === "fail") return send(res, 200, { ...base, status: "failed", stage: "translate", percent: 40, error: { type: "x", title: "Translation failed", status: 500, detail: "model error", code: "internal_error" } });
      return send(res, 200, { ...base, status: "succeeded", stage: "done", percent: 100, result: job.kind === "draft" ? { draftId: "how-plants-make-food-d1" } : { artifactUrl: "/artifact", clientBytes: 1000 } });
    }
    if (req.method === "GET" && url.pathname === "/v1/drafts/how-plants-make-food-d1") return send(res, 200, goldenDraft());
    if (req.method === "GET" && url.pathname === "/v1/drafts/how-plants-make-food-d1/figures/figure-1") return send(res, 200, Buffer.from([0x89, 0x50, 0x4e, 0x47]), "image/png");
    if (req.method === "POST" && url.pathname === "/v1/mindmap/branch") {
      if (state.branchMode === "quota") return send(res, 429, { type: "urn:alp:problem:quota-exhausted", title: "Quota exhausted", status: 429, code: "quota_exhausted", detail: "quota", retryAfterSeconds: 120 }, "application/problem+json");
      const b = json.branch;
      const cite = b.paragraphIds.length ? b.paragraphIds : [json.paragraphs[0].id];
      const head = { id: b.id, parentId: null, depth: b.depth, label: `New ${b.label}`.slice(0, 60), paragraphIds: cite };
      if (b.depth === 2) return send(res, 200, { nodes: [{ ...head, definition: "new definition", example: "new example" }] });
      return send(res, 200, { nodes: [head, { id: `${b.id}-fresh`, parentId: b.id, depth: 2, label: "Fresh card", definition: "d", example: "e", paragraphIds: cite }] });
    }
    if (req.method === "POST" && (url.pathname === "/v1/suggest/reply" || url.pathname === "/v1/suggest/note")) {
      if (state.branchMode === "quota") return send(res, 429, { type: "urn:alp:problem:quota-exhausted", title: "Quota exhausted", status: 429, code: "quota_exhausted", detail: "quota", retryAfterSeconds: 120 }, "application/problem+json");
      const cite = json.paragraphIds?.length ? json.paragraphIds : [json.paragraphs[0].id];
      if (url.pathname === "/v1/suggest/reply") return send(res, 200, { answer: `Suggested answer to: ${json.question}`, paragraphIds: cite });
      const wrong = json.options.find((o: { id: string }) => o.id === json.wrongOptionId);
      return send(res, 200, { note: `Not "${wrong.text}": see the chapter.`, paragraphIds: cite });
    }
    if (req.method === "POST" && url.pathname === "/v1/drafts/how-plants-make-food-d1/lesson") {
      if (state.branchMode === "quota") return send(res, 429, { type: "urn:alp:problem:quota-exhausted", title: "Quota exhausted", status: 429, code: "quota_exhausted", detail: "quota", retryAfterSeconds: 120 });
      const lesson = goldenLesson();
      if (json.step === "plan") return send(res, 200, { draft: { ...json.draft, lesson: { ...lesson, topics: lesson.topics.map((t) => ({ ...t, lines: [], again: [] })) } } });
      const topics = json.draft.lesson.topics.map((t: LessonTopic) => (t.id === json.topicId ? lesson.topics.find((x) => x.id === t.id) : t));
      return send(res, 200, { draft: { ...json.draft, lesson: { ...json.draft.lesson, topics } } });
    }
    const translate = /^\/v1\/drafts\/how-plants-make-food-d1\/translations\/([a-z]{2})$/.exec(url.pathname);
    if (req.method === "POST" && translate) {
      if (state.branchMode === "quota") return send(res, 429, { type: "urn:alp:problem:quota-exhausted", title: "Quota exhausted", status: 429, code: "quota_exhausted", detail: "quota", retryAfterSeconds: 120 }, "application/problem+json");
      const code = translate[1];
      const draft = json.draft as Draft;
      const state_ = translationState(draft, code);
      const made = [...state_.missing, ...state_.stale];
      const before = draft.translations?.[code] ?? { strings: {}, from: {} };
      const block = {
        ...before,
        strings: { ...before.strings, ...Object.fromEntries(made.map((path) => [path, `${code} ${path}`])) },
        from: { ...before.from, ...Object.fromEntries(made.map((path) => [path, madeFrom(state_.source.get(path)!)])) },
        ...(made.length ? { flags: { [made[0]]: "Please check: a number" } } : {}),
      };
      return send(res, 200, { draft: { ...draft, translations: { ...draft.translations, [code]: block } }, made });
    }
    if (req.method === "POST" && url.pathname === "/v1/speech") return send(res, 200, Buffer.from(`OggS ${json.speaker} ${json.take} ${json.text}${json.language ? ` ${json.language}` : ""}`), "audio/ogg");
    if (req.method === "GET" && url.pathname === "/v1/quota") return send(res, 200, { provider: "fake", requestsToday: 12, estimatedDailyLimit: 400, paused: false });
    problem(res, 404, "not_found");
  });
  return { ...server, state };
}

export type RegistryDouble = Awaited<ReturnType<typeof startRegistryDouble>>;

/** Written from registry.yaml: admin writes, class index read. */
export async function startRegistryDouble() {
  const state = {
    classes: new Map<string, Record<string, unknown>>(),
    packMode: "ok" as "ok" | "conflict" | "down",
    stored: 0,
    packPaths: [] as string[],
    chapters: [] as { chapterId: string; version: number }[],
    auth: [] as string[],
    deleted: [] as string[],
    /** The bodies of the assign calls, newest last. */
    assigned: [] as { version: number; cover?: string }[],
    down: false,
  };
  const server = await listen((req, body, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    state.auth.push(String(req.headers.authorization));
    if (state.down) return problem(res, 503, "upstream_unavailable");
    const cls = /^\/v1\/classes\/([A-Z0-9]{6})(?:\/chapters\/([a-z0-9-]+))?$/.exec(url.pathname);
    if (cls && req.method === "PUT" && !cls[2]) {
      state.classes.set(cls[1], JSON.parse(body.toString()));
      return send(res, 200, { classCode: cls[1], chapters: [] });
    }
    if (cls && req.method === "PUT" && cls[2]) {
      const assignment = JSON.parse(body.toString()) as { version: number; cover?: string };
      state.assigned.push(assignment);
      const version = assignment.version;
      state.chapters = [{ chapterId: cls[2], version }];
      return send(res, 200, { classCode: cls[1], chapters: state.chapters });
    }
    if (cls && req.method === "DELETE") {
      state.deleted.push(url.pathname);
      res.writeHead(204);
      return res.end();
    }
    if (cls && req.method === "GET") return send(res, 200, { classCode: cls[1], chapters: state.chapters });
    const classPack = /^\/v1\/classes\/([A-Z0-9]{6})\/packs$/.exec(url.pathname);
    if (req.method === "POST" && classPack) {
      state.packPaths.push(url.pathname);
      if (state.packMode === "conflict") {
        state.chapters = [{ chapterId: "how-plants-make-food", version: 3 }];
        return problem(res, 409, "conflict", "version is not highest + 1");
      }
      if (state.packMode === "down") return problem(res, 503, "upstream_unavailable");
      state.stored++;
      return send(res, 201, { chapterId: "how-plants-make-food", version: 1, contentHash: "a".repeat(64), clientBytes: 1000, manifestUrl: `/class-packs/${classPack[1]}/how-plants-make-food/1/manifest.json` });
    }
    if (req.method === "POST" && url.pathname === "/v1/packs") {
      if (state.packMode === "conflict") {
        state.chapters = [{ chapterId: "how-plants-make-food", version: 3 }];
        return problem(res, 409, "conflict", "version is not highest + 1");
      }
      if (state.packMode === "down") return problem(res, 503, "upstream_unavailable");
      state.stored++;
      return send(res, 201, { chapterId: "how-plants-make-food", version: 1, contentHash: "a".repeat(64), clientBytes: 1000, manifestUrl: "http://registry/packs/how-plants-make-food/1/manifest.json" });
    }
    problem(res, 404, "not_found");
  });
  return { ...server, state };
}

// ------------------------------------------------------------------ request helpers

/** The session token of the seeded admin (see seedAdmin), sent as a bearer token like the learner app and scripts do. */
export const TOKEN = "test-admin-session-token";
export const ADMIN = { id: "admin-1", email: "admin@test.example", password: "admin password one", name: "Test Admin" };

/** An admin account with a known session, so requests made with request() are signed in. Safe to call repeatedly. */
export async function seedAdmin() {
  const { db } = await import("@/db");
  const { sessions, users } = await import("@/db/schema");
  const { hashPassword, sha256 } = await import("@/lib/auth/core");
  await db.insert(users).values({ id: ADMIN.id, email: ADMIN.email, name: ADMIN.name, role: "admin", passwordHash: await hashPassword(ADMIN.password) }).onConflictDoNothing();
  await db.insert(sessions).values({ idHash: sha256(TOKEN), userId: ADMIN.id, expiresAt: new Date(Date.now() + 86_400_000) }).onConflictDoNothing();
}

export function request(method: string, url: string, body?: unknown, headers: Record<string, string> = {}, auth = true) {
  const init: RequestInit = { method, headers: { ...(auth ? { Authorization: `Bearer ${TOKEN}` } : {}), ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...headers } };
  if (body !== undefined) init.body = JSON.stringify(body);
  return new Request(`http://studio.test${url}`, init);
}

export const ctx = <P extends Record<string, string>>(params: P) => ({ params: Promise.resolve(params) });

export async function read(res: Response) {
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
}
