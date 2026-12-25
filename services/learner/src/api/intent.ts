import type { Told } from "../voice/intent";
import { TUTOR_URL } from "./config";
import { request } from "./http";

/** What a sentence means that the app's own rules (voice/intent.ts) are not sure about. Null when nobody can say. */
export async function askIntent(classCode: string, text: string): Promise<Told | null> {
  const res = await request(`${TUTOR_URL}/v1/tutor/intent`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ classCode, text: text.slice(0, 500) }), timeoutMs: 8000 });
  if (!res.ok) return null;
  const told = (await res.json()) as Told;
  return ["question", "message", "replies", "leave"].includes(told.intent) ? told : null;
}
