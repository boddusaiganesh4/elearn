// Light structural check of an event against the rules of event.schema.json (no ajv dependency).
export function errorsFor(ev: unknown): string[] {
  const e = ev as Record<string, unknown>;
  const errs: string[] = [];
  if (!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(String(e.eventId))) errs.push("eventId");
  if (!/^[A-Z0-9]{6}$/.test(String(e.classCode))) errs.push("classCode");
  if (!/^[a-f0-9]{16}$/.test(String(e.learnerId))) errs.push("learnerId");
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(String(e.occurredAt))) errs.push("occurredAt");
  if (!Number.isInteger(e.chapterVersion)) errs.push("chapterVersion");
  return errs;
}
