import { REGISTRY_URL } from "../api/config";
import { ApiError, NetworkError, problemFrom, request } from "../api/http";
import { db, updateProfile, type ClassRow } from "../db/db";
import { nowIso } from "../lib/crypto";
import type { ClassIndex } from "../lib/types";

// Letters I, L, O and digits 0, 1 are never used in class codes.
const CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;

export function normaliseCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export function isValidCode(code: string): boolean {
  return CODE_RE.test(code);
}

export type FetchedIndex = { status: "ok"; index: ClassIndex; etag?: string } | { status: "not-modified" };

export async function fetchClassIndex(code: string, etag?: string): Promise<FetchedIndex> {
  const headers: Record<string, string> = etag ? { "If-None-Match": etag } : {};
  const res = await request(`${REGISTRY_URL}/v1/classes/${code}`, { headers });
  if (res.status === 304) return { status: "not-modified" };
  if (!res.ok) throw await problemFrom(res);
  return { status: "ok", index: (await res.json()) as ClassIndex, etag: res.headers.get("ETag") ?? undefined };
}

async function store(index: ClassIndex, etag?: string): Promise<ClassRow> {
  const row: ClassRow = {
    classCode: index.classCode,
    name: index.name,
    language: index.language,
    index,
    lastCheckedAt: nowIso(),
    etag,
  };
  await db.classes.put(row);
  return row;
}

export async function joinClass(rawCode: string): Promise<ClassRow> {
  const code = normaliseCode(rawCode);
  if (!isValidCode(code)) throw new ApiError(422, "validation_failed", "invalid class code");
  const result = await fetchClassIndex(code);
  if (result.status !== "ok") throw new ApiError(500, "internal_error", "unexpected 304");
  const row = await store(result.index, result.etag);
  await updateProfile({ activeClassCode: code });
  return row;
}

/** Network-first with IndexedDB fallback. Returns the stored row and whether it came from the network. */
export async function refreshClass(code: string): Promise<{ row: ClassRow | undefined; fresh: boolean }> {
  const stored = await db.classes.get(code);
  try {
    const result = await fetchClassIndex(code, stored?.etag);
    if (result.status === "not-modified" && stored) {
      const row = { ...stored, lastCheckedAt: nowIso() };
      await db.classes.put(row);
      return { row, fresh: true };
    }
    if (result.status === "ok") return { row: await store(result.index, result.etag), fresh: true };
  } catch (e) {
    if (!(e instanceof NetworkError) && !(e instanceof ApiError && e.status >= 500)) throw e;
  }
  return { row: stored, fresh: false };
}
