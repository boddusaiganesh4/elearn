import { AccountError, downloadToken } from "../api/account";
import { ApiError, NetworkError, problemFrom, request, sleep } from "../api/http";
import { tokenOf } from "../state/session";
import { packBase, registryFile, resolveRegistry } from "../api/config";
import { db, readyPack, type PackRow } from "../db/db";
import { contentHash, nowIso, sha256Hex } from "../lib/crypto";
import type { ClassChapter, Manifest, ManifestFile } from "../lib/types";
import { readZip, writeZip, ZipError } from "../lib/zip";

export type InstallErrorCode = "hash_mismatch" | "network" | "quota" | "invalid" | "already" | "not_redistributable" | "signin";

export class InstallError extends Error {
  readonly code: InstallErrorCode;
  constructor(code: InstallErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export interface InstallProgress {
  doneFiles: number;
  totalFiles: number;
  bytesDone: number;
  bytesTotal: number;
}

export interface InstallDeps {
  sleepFn?: (ms: number) => Promise<void>;
  onProgress?: (p: InstallProgress) => void;
  backoffMs?: number[];
  /** Sent with every file of a restricted chapter. */
  authorization?: string;
}

/**
 * A chapter whose licence forbids sharing is given by the registry only to members of its class (plan 3.5). Without a
 * token the registry decides: it answers 401, and the learner is asked to sign in.
 */
async function authorizationFor(manifest: Manifest, classCode: string): Promise<string | undefined> {
  if (manifest.license.redistributable) return undefined;
  const session = tokenOf((await db.profile.get(1))?.account);
  if (!session) return undefined;
  try {
    return `Bearer ${await downloadToken(session, classCode)}`;
  } catch (e) {
    if (e instanceof AccountError) return undefined;
    throw e;
  }
}

const PATH_RE = /^(content|glossary|study|mindmap|qa|audio|embeddings)\.json$|^audio\/[A-Za-z0-9._-]+\.opus$|^media\/[A-Za-z0-9._-]+$/;
const BACKOFF = [500, 1000, 2000];

export const isAudioClip = (path: string): boolean => path.startsWith("audio/");

export interface InstallPlan {
  download: ManifestFile[];
  reuse: ManifestFile[];
  skipped: ManifestFile[];
}

/** Delta planner (Ref 04 section 5): download only client files whose sha256 differs or is new. */
export function planInstall(manifest: Manifest, installed: Map<string, string>, includeAudio: boolean): InstallPlan {
  const plan: InstallPlan = { download: [], reuse: [], skipped: [] };
  for (const f of manifest.files) {
    if (f.role !== "client" || (isAudioClip(f.path) && !includeAudio)) plan.skipped.push(f);
    else if (installed.get(f.path) === f.sha256) plan.reuse.push(f);
    else plan.download.push(f);
  }
  return plan;
}

/** Sanity checks on a manifest plus the contentHash recomputation. */
export async function checkManifest(manifest: Manifest): Promise<void> {
  if (!manifest || !Array.isArray(manifest.files) || !manifest.chapterId || !manifest.contentHash) {
    throw new InstallError("invalid", "manifest is incomplete");
  }
  for (const f of manifest.files) {
    if (!PATH_RE.test(f.path) || f.path.includes("..")) throw new InstallError("invalid", `unsafe path ${f.path}`);
  }
  if ((await contentHash(manifest.files)) !== manifest.contentHash) {
    throw new InstallError("hash_mismatch", "contentHash does not match the file list");
  }
}

export async function verifyFile(entry: ManifestFile, bytes: Uint8Array): Promise<boolean> {
  return bytes.length === entry.bytes && (await sha256Hex(bytes)) === entry.sha256;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

export interface PartialStore {
  load(): Promise<Uint8Array>;
  save(bytes: Uint8Array): Promise<void>;
  clear(): Promise<void>;
}

export function dbPartialStore(chapterId: string, version: number, path: string): PartialStore {
  const key: [string, number, string] = [chapterId, version, path];
  return {
    async load() {
      const row = await db.partials.get(key);
      return row ? new Uint8Array(row.data) : new Uint8Array(0);
    },
    async save(bytes) {
      await db.partials.put({ chapterId, version, path, data: bytes.slice().buffer as ArrayBuffer });
    },
    async clear() {
      await db.partials.delete(key);
    },
  };
}

async function readBody(res: Response, sink: Uint8Array[]): Promise<void> {
  if (!res.body) {
    sink.push(new Uint8Array(await res.arrayBuffer()));
    return;
  }
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    if (value) sink.push(value);
  }
}

/** Resumable download: 3 attempts, backoff, continues with a Range header from the bytes already received. */
export async function downloadWithResume(url: string, store: PartialStore, deps: InstallDeps = {}): Promise<Uint8Array> {
  const wait = deps.sleepFn ?? sleep;
  const delays = deps.backoffMs ?? BACKOFF;
  let received = await store.load();
  let lastError: unknown = new NetworkError("download failed");
  for (let attempt = 0; attempt < 3; attempt++) {
    const parts: Uint8Array[] = [];
    try {
      const headers: Record<string, string> = received.length ? { Range: `bytes=${received.length}-` } : {};
      if (deps.authorization) headers.Authorization = deps.authorization;
      const res = await request(url, { headers, timeoutMs: 60000 });
      if (res.status === 416) {
        received = new Uint8Array(0);
        await store.clear();
        continue;
      }
      if (!res.ok) throw await problemFrom(res);
      const resumed = res.status === 206 && received.length > 0;
      if (!resumed) received = new Uint8Array(0);
      try {
        await readBody(res, parts);
      } catch (e) {
        received = concat([received, ...parts]);
        await store.save(received);
        throw new NetworkError(e instanceof Error ? e.message : "stream interrupted");
      }
      const all = concat([received, ...parts]);
      await store.clear();
      return all;
    } catch (e) {
      lastError = e;
      if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429) throw e;
      if (attempt < 2) await wait(delays[attempt] ?? 1000);
    }
  }
  throw lastError;
}

function asInstallError(e: unknown): InstallError {
  if (e instanceof InstallError) return e;
  if (e instanceof Error && (e.name === "QuotaExceededError" || e.name === "DOMException:QuotaExceededError" || /quota/i.test(e.message))) {
    return new InstallError("quota", "storage is full");
  }
  if (e instanceof ApiError && e.status === 401) return new InstallError("signin", e.message);
  if (e instanceof NetworkError || e instanceof ApiError) return new InstallError("network", e.message);
  return new InstallError("network", e instanceof Error ? e.message : "install failed");
}

async function stageFile(chapterId: string, version: number, entry: ManifestFile, bytes: Uint8Array): Promise<void> {
  await db.files.put({ chapterId, version, path: entry.path, data: bytes.slice().buffer as ArrayBuffer, sha256: entry.sha256, size: bytes.length });
}

async function fetchVerified(chapterId: string, version: number, entry: ManifestFile, deps: InstallDeps, base?: string): Promise<Uint8Array> {
  const store = dbPartialStore(chapterId, version, entry.path);
  const url = base ? `${base}${entry.path}` : registryFile(chapterId, version, entry.path);
  for (let attempt = 0; attempt < 2; attempt++) {
    const bytes = await downloadWithResume(url, store, deps);
    if (await verifyFile(entry, bytes)) return bytes;
    await store.clear();
  }
  throw new InstallError("hash_mismatch", `${entry.path} failed verification`);
}

async function discardStaged(chapterId: string, version: number): Promise<void> {
  await db.transaction("rw", db.files, db.partials, db.packs, async () => {
    await db.files.where("[chapterId+version]").equals([chapterId, version]).delete();
    await db.partials.filter((p) => p.chapterId === chapterId && p.version === version).delete();
    const row = await db.packs.get([chapterId, version]);
    if (row && row.status === "installing") await db.packs.delete([chapterId, version]);
  });
}

/** Atomic swap: new pack ready, old superseded, in one transaction. Superseded files are deleted afterwards. */
async function swapIn(chapterId: string, version: number, audioReady: boolean): Promise<void> {
  await db.transaction("rw", db.packs, async () => {
    const rows = await db.packs.where("chapterId").equals(chapterId).toArray();
    for (const r of rows) {
      if (r.version === version) await db.packs.update([r.chapterId, r.version], { status: "ready", audioReady, installedAt: nowIso() });
      else if (r.status === "ready") await db.packs.update([r.chapterId, r.version], { status: "superseded" });
    }
  });
  const old = (await db.packs.where("chapterId").equals(chapterId).toArray()).filter((r) => r.status === "superseded");
  for (const r of old) {
    await db.files.where("[chapterId+version]").equals([r.chapterId, r.version]).delete();
    await db.packs.delete([r.chapterId, r.version]);
  }
}

async function installedHashes(chapterId: string, version: number): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  await db.files.where("[chapterId+version]").equals([chapterId, version]).each((f) => map.set(f.path, f.sha256));
  return map;
}

async function copyReused(chapterId: string, from: number, to: number, reuse: ManifestFile[]): Promise<void> {
  for (const f of reuse) {
    if (await db.files.get([chapterId, to, f.path])) continue;
    const row = await db.files.get([chapterId, from, f.path]);
    if (row) await db.files.put({ ...row, version: to });
  }
}

export async function fetchManifest(chapter: ClassChapter): Promise<Manifest> {
  const res = await request(resolveRegistry(chapter.manifestUrl));
  if (!res.ok) throw await problemFrom(res);
  const manifest = (await res.json()) as Manifest;
  await checkManifest(manifest);
  // The manifest must be the one the class index promised, wherever the URL pointed.
  if (manifest.chapterId !== chapter.chapterId || manifest.version !== chapter.version) {
    throw new InstallError("invalid", `manifest is ${manifest.chapterId} v${manifest.version}, the class lists ${chapter.chapterId} v${chapter.version}`);
  }
  return manifest;
}

/** Size of the update the learner would download, in bytes (manifest.json excluded). */
export async function updateSize(chapter: ClassChapter): Promise<number> {
  const manifest = await fetchManifest(chapter);
  const old = await readyPack(manifest.chapterId);
  const have = old ? await installedHashes(manifest.chapterId, old.version) : new Map<string, string>();
  return planInstall(manifest, have, old?.audioReady ?? false).download.reduce((n, f) => n + f.bytes, 0);
}

/** The core installer (Ref 02 flow H). Throws InstallError; the previous version stays usable on any failure. */
export async function installPack(classCode: string, chapter: ClassChapter, deps: InstallDeps = {}): Promise<PackRow> {
  try {
    const manifest = await fetchManifest(chapter);
    const { chapterId, version } = manifest;
    const base = packBase(chapter.manifestUrl);
    let old = await readyPack(chapterId);
    // The same pack (by content, not only by number) is already here: just record which class it now serves.
    if (old && old.contentHash === manifest.contentHash) {
      if (old.classCode !== classCode || old.baseUrl !== base) await db.packs.update([old.chapterId, old.version], { classCode, baseUrl: base });
      return (await db.packs.get([old.chapterId, old.version])) as PackRow;
    }
    // Another class's pack with this chapterId and version number but different content (registry layout v2 allows it):
    // it cannot be upgraded in place, so it is removed first. Files are still reused by hash where they match.
    if (old && old.version === version) {
      await db.transaction("rw", db.packs, db.files, async () => {
        await db.packs.delete([chapterId, version]);
        await db.files.where("[chapterId+version]").equals([chapterId, version]).delete();
      });
      old = undefined;
    }
    const includeAudio = old?.audioReady ?? false;
    const have = old ? await installedHashes(chapterId, old.version) : new Map<string, string>();
    const plan = planInstall(manifest, have, includeAudio);
    await db.packs.put({
      chapterId, version, classCode, manifest, contentHash: manifest.contentHash,
      status: "installing", installedAt: nowIso(), audioReady: false, ...(base ? { baseUrl: base } : {}),
    });
    if (old) await copyReused(chapterId, old.version, version, plan.reuse);
    const bytesTotal = plan.download.reduce((n, f) => n + f.bytes, 0);
    let bytesDone = 0;
    let doneFiles = 0;
    const allowed = plan.download.length ? { ...deps, authorization: await authorizationFor(manifest, classCode) } : deps;
    for (const entry of plan.download) {
      const staged = await db.files.get([chapterId, version, entry.path]);
      if (!staged || staged.sha256 !== entry.sha256) {
        try {
          await stageFile(chapterId, version, entry, await fetchVerified(chapterId, version, entry, allowed, base));
        } catch (e) {
          if (e instanceof InstallError && e.code === "hash_mismatch") await discardStaged(chapterId, version);
          throw e;
        }
      }
      bytesDone += entry.bytes;
      deps.onProgress?.({ doneFiles: ++doneFiles, totalFiles: plan.download.length, bytesDone, bytesTotal });
    }
    await swapIn(chapterId, version, includeAudio);
    return (await db.packs.get([chapterId, version])) as PackRow;
  } catch (e) {
    throw asInstallError(e);
  }
}

/** Optional audio download after the core install. */
export async function installAudio(chapterId: string, deps: InstallDeps = {}): Promise<void> {
  const pack = await readyPack(chapterId);
  if (!pack) throw new InstallError("invalid", "chapter not installed");
  const todo = pack.manifest.files.filter((f) => f.role === "client" && isAudioClip(f.path));
  let done = 0;
  try {
    const allowed = todo.length ? { ...deps, authorization: await authorizationFor(pack.manifest, pack.classCode) } : deps;
    for (const entry of todo) {
      const staged = await db.files.get([chapterId, pack.version, entry.path]);
      if (!staged || staged.sha256 !== entry.sha256) {
        await stageFile(chapterId, pack.version, entry, await fetchVerified(chapterId, pack.version, entry, allowed, pack.baseUrl));
      }
      deps.onProgress?.({ doneFiles: ++done, totalFiles: todo.length, bytesDone: 0, bytesTotal: 0 });
    }
    await db.packs.update([chapterId, pack.version], { audioReady: true });
  } catch (e) {
    throw asInstallError(e);
  }
}

export function audioBytes(pack: PackRow): number {
  return pack.manifest.files.filter((f) => f.role === "client" && isAudioClip(f.path)).reduce((n, f) => n + f.bytes, 0);
}

export function audioBytesFromManifest(manifest: Manifest): number {
  return manifest.files.filter((f) => f.role === "client" && isAudioClip(f.path)).reduce((n, f) => n + f.bytes, 0);
}

/** Export: manifest.json plus every client file present for the installed version. */
export async function exportPack(chapterId: string): Promise<Uint8Array> {
  const pack = await readyPack(chapterId);
  if (!pack) throw new InstallError("invalid", "chapter not installed");
  if (!pack.manifest.license.redistributable) throw new InstallError("not_redistributable", "licence forbids sharing");
  const entries = [{ name: "manifest.json", data: new TextEncoder().encode(JSON.stringify(pack.manifest)) }];
  for (const f of pack.manifest.files) {
    if (f.role !== "client") continue;
    const row = await db.files.get([chapterId, pack.version, f.path]);
    if (row) entries.push({ name: f.path, data: new Uint8Array(row.data) });
  }
  return writeZip(entries);
}

/** Import a shared file: same verification as a download; installs only if every check passes. */
export async function importPack(bytes: Uint8Array): Promise<PackRow> {
  try {
    const entries = new Map((await readZip(bytes)).map((e) => [e.name, e.data]));
    const rawManifest = entries.get("manifest.json");
    if (!rawManifest) throw new InstallError("invalid", "manifest.json is missing");
    const manifest = JSON.parse(new TextDecoder().decode(rawManifest)) as Manifest;
    await checkManifest(manifest);
    const { chapterId, version } = manifest;
    const old = await readyPack(chapterId);
    if (old && old.version >= version) throw new InstallError("already", "this version or a newer one is installed");
    const staged: { entry: ManifestFile; data: Uint8Array }[] = [];
    let audioComplete = true;
    for (const entry of manifest.files.filter((f) => f.role === "client")) {
      const data = entries.get(entry.path);
      if (!data) {
        if (isAudioClip(entry.path)) {
          audioComplete = false;
          continue;
        }
        throw new InstallError("invalid", `${entry.path} is missing`);
      }
      if (!(await verifyFile(entry, data))) throw new InstallError("hash_mismatch", `${entry.path} failed verification`);
      staged.push({ entry, data });
    }
    const classRow = (await db.classes.toArray()).find((c) => c.index.chapters.some((ch) => ch.chapterId === chapterId));
    await db.packs.put({
      chapterId, version, classCode: classRow?.classCode ?? "imported", imported: !classRow, manifest,
      contentHash: manifest.contentHash, status: "installing", installedAt: nowIso(), audioReady: false,
    });
    try {
      for (const s of staged) await stageFile(chapterId, version, s.entry, s.data);
    } catch (e) {
      await discardStaged(chapterId, version);
      throw e;
    }
    await swapIn(chapterId, version, audioComplete);
    return (await db.packs.get([chapterId, version])) as PackRow;
  } catch (e) {
    if (e instanceof ZipError) throw new InstallError("invalid", "this is not a chapter file");
    throw asInstallError(e);
  }
}
