/**
 * Tells the teacher's website which chapters a signed-in student has on this phone, so it can count who has each one
 * (said on the Privacy page). Each download is told once; anything that fails is told at the next chance.
 */
import { EVENTS_URL } from "../api/config";
import { request } from "../api/http";
import { db } from "../db/db";

const KEY = "alp.receipts";
const KEEP = 500;

const told = (): string[] => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? (value as string[]) : [];
  } catch {
    return [];
  }
};

let running: Promise<void> | undefined;

export function reportDownloads(token: string, userId: string): Promise<void> {
  // One at a time: a second call waits, then sends only what the first did not.
  running = (running ?? Promise.resolve()).then(() => send(token, userId)).catch(() => undefined);
  return running;
}

async function send(token: string, userId: string): Promise<void> {
  const packs = await db.packs.where("status").equals("ready").toArray();
  for (const pack of packs) {
    if (pack.imported) continue;
    const listed = (await db.classes.get(pack.classCode))?.index.chapters.find((c) => c.chapterId === pack.chapterId);
    if (!listed) continue;
    const version = Math.min(pack.version, listed.version);
    const key = `${userId}:${pack.classCode}:${pack.chapterId}:${version}`;
    if (told().includes(key)) continue;
    const res = await request(`${EVENTS_URL}/v1/me/downloads`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ classCode: pack.classCode, chapterId: pack.chapterId, version }),
    });
    if (res.ok) localStorage.setItem(KEY, JSON.stringify([...told(), key].slice(-KEEP)));
  }
}
