import { desc, eq, and, isNull } from "drizzle-orm";
import { db } from "@/db";
import { inquiries, users } from "@/db/schema";
import { CLIENT_HEADER, newId } from "@/lib/auth/core";
import { env } from "@/lib/env";
import { ApiError, fail } from "@/lib/http-errors";
import { sendMail } from "@/lib/mail";
import { underLimit } from "@/lib/service/accounts";

export const TOPICS = ["rollout", "pricing", "privacy", "help", "other"] as const;
export type Topic = (typeof TOPICS)[number];
const LIMIT = 5; // per address, per 15 minutes

export type InquiryView = { id: string; name: string; email: string; school?: string; topic: Topic; message: string; createdAt: string; handled: boolean };

const view = (r: typeof inquiries.$inferSelect): InquiryView => ({
  id: r.id, name: r.name, email: r.email, ...(r.school ? { school: r.school } : {}), topic: r.topic as Topic,
  message: r.message, createdAt: r.createdAt.toISOString(), handled: !!r.handledAt,
});

const field = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** A visitor writes to the school from the public contact page. */
export async function submitInquiry(req: Request, body: unknown): Promise<void> {
  if (req.headers.get(CLIENT_HEADER) !== "web") throw fail.validation("Send this from the contact page.");
  const b = (body ?? {}) as Record<string, unknown>;
  // A field people never see: programs that fill in everything are told it worked, and nothing is kept.
  if (field(b.website)) return;
  if (!underLimit(`contact:${req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local"}`, LIMIT)) {
    throw new ApiError(429, "quota_exhausted", "Too many messages from here. Wait a few minutes and try again.", { retryAfterSeconds: 900 });
  }
  const name = field(b.name), email = field(b.email), school = field(b.school), message = field(b.message);
  const topic = TOPICS.find((t) => t === b.topic);
  const errors = [
    ...(!name || name.length > 120 ? [{ path: "/name", message: "enter your name (up to 120 characters)" }] : []),
    ...(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ? [{ path: "/email", message: "enter an email address" }] : []),
    ...(school.length > 200 ? [{ path: "/school", message: "up to 200 characters" }] : []),
    ...(!topic ? [{ path: "/topic", message: "choose one of the topics" }] : []),
    ...(message.length < 10 || message.length > 4000 ? [{ path: "/message", message: "write between 10 and 4000 characters" }] : []),
  ];
  if (errors.length) throw fail.validation("Check the highlighted fields.", errors);
  await db.insert(inquiries).values({ id: newId(), name, email, school: school || null, topic: topic!, message });
  // The message is saved either way; the email is only a nudge.
  const to = env().adminEmail || (await db.select({ email: users.email }).from(users).where(and(eq(users.role, "admin"), isNull(users.disabledAt))).limit(1))[0]?.email;
  if (to) void sendMail({ to, subject: `eLearn contact form: ${topic}`, text: `${name} <${email}>${school ? `, ${school}` : ""}\n\n${message}\n\nAll messages: ${env().origin}/admin/messages` });
}

export async function listInquiries(): Promise<InquiryView[]> {
  return (await db.select().from(inquiries).orderBy(desc(inquiries.createdAt)).limit(500)).map(view);
}

export async function setHandled(id: string, body: unknown): Promise<InquiryView> {
  const handled = (body as { handled?: unknown } | null)?.handled;
  if (typeof handled !== "boolean") throw fail.validation("handled must be true or false.");
  const [row] = await db.update(inquiries).set({ handledAt: handled ? new Date() : null }).where(eq(inquiries.id, id)).returning();
  if (!row) throw fail.notFound("There is no such message.");
  return view(row);
}

export async function removeInquiry(id: string): Promise<void> {
  const [row] = await db.delete(inquiries).where(eq(inquiries.id, id)).returning({ id: inquiries.id });
  if (!row) throw fail.notFound("There is no such message.");
}
