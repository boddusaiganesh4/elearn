import { env } from "@/lib/env";
import { call, ensureOk, registryHeaders } from "@/lib/upstream";

export type PackInfo = { chapterId: string; version: number; contentHash: string; clientBytes: number; manifestUrl: string };

export type ClassMeta = {
  name: string; subject: string; grade: number; language: string; teacherName?: string;
  section?: string;
  textbooks?: { id: string; title: string; chapters: { number: number; title: string }[] }[];
};

type ClassIndex = { chapters?: { chapterId: string; version: number }[] };

const url = (p: string) => `${env().registryUrl}${p}`;

export async function upsertClass(classCode: string, meta: ClassMeta): Promise<void> {
  await ensureOk(
    await call(url(`/v1/classes/${classCode}`), {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...registryHeaders() },
      body: JSON.stringify(meta),
      idempotent: true,
    }),
  );
}

/**
 * Registry layout v2 (plan 6.12): the pack is stored for this class, so classes may share a chapterId.
 * renumber: store it under this class's next version number, for a pack that was built for another class.
 */
export async function uploadPack(classCode: string, zip: ArrayBuffer, renumber = false): Promise<PackInfo> {
  const res = await ensureOk(
    await call(url(`/v1/classes/${classCode}/packs${renumber ? "?renumber=true" : ""}`), {
      method: "POST",
      headers: { "Content-Type": "application/zip", ...registryHeaders() },
      body: zip,
      timeoutMs: 120_000,
    }),
  );
  return res.json();
}

export type Assignment = { version: number; changelog?: string; textbookId?: string; number?: number; announce?: boolean; cover?: string };

export async function assignChapter(classCode: string, chapterId: string, assignment: Assignment): Promise<void> {
  await ensureOk(
    await call(url(`/v1/classes/${classCode}/chapters/${chapterId}`), {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...registryHeaders() },
      // JSON.stringify leaves out what is undefined.
      body: JSON.stringify(assignment),
      idempotent: true,
    }),
  );
}

/** Takes a class and every pack stored for it out of the registry. A registry that does not know the class has nothing left to remove. */
export async function removeClass(classCode: string): Promise<void> {
  const res = await call(url(`/v1/classes/${classCode}`), { method: "DELETE", headers: registryHeaders(), idempotent: true });
  if (res.status !== 404) await ensureOk(res);
}

/** Takes one chapter out of the class's index and deletes its stored packs. Already gone counts as done. */
export async function removeChapter(classCode: string, chapterId: string): Promise<void> {
  const res = await call(url(`/v1/classes/${classCode}/chapters/${chapterId}`), { method: "DELETE", headers: registryHeaders(), idempotent: true });
  if (res.status !== 404) await ensureOk(res);
}

/** Highest version the registry shows this class for a chapter, or 0 when none. */
export async function registryVersion(classCode: string, chapterId: string): Promise<number> {
  const res = await ensureOk(await call(url(`/v1/classes/${classCode}`), { idempotent: true }));
  const index = (await res.json()) as ClassIndex;
  return index.chapters?.find((c) => c.chapterId === chapterId)?.version ?? 0;
}
