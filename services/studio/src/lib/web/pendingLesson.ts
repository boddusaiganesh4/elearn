/**
 * What a visitor typed or dropped on the home page, kept in this browser until they have signed in and made a chapter
 * for it. Nothing is sent anywhere until they upload it themselves.
 */
export type PendingLesson = { topic: string; grade: number; subject: string; language: string; file?: File; at: number };

const DB = "elearn-pending";
const STORE = "lesson";
const KEY = "one";
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;

function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(undefined);
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => resolve(undefined);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => { db.close(); resolve(request.result); };
      tx.onabort = () => { db.close(); resolve(undefined); };
    };
  });
}

export const savePending = (lesson: Omit<PendingLesson, "at">) => run("readwrite", (s) => s.put({ ...lesson, at: Date.now() }, KEY));

export const clearPending = () => run("readwrite", (s) => s.delete(KEY));

export async function readPending(): Promise<PendingLesson | null> {
  const found = await run<PendingLesson | undefined>("readonly", (s) => s.get(KEY));
  if (!found) return null;
  if (Date.now() - found.at <= MAX_AGE_MS) return found;
  await clearPending();
  return null;
}

/** A chapter title for it: the typed topic, else the file's name without its ending. */
export const pendingTitle = (p: PendingLesson) => (p.topic || p.file?.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ") || "").trim().slice(0, 200);
