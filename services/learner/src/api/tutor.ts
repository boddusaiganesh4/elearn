import type { AskResponse, ReadingLevel, TutorLevel, TutorMode } from "../lib/types";
import { TUTOR_URL } from "./config";
import { problemFrom, request } from "./http";

export interface AskRequest {
  classCode: string;
  chapterId: string;
  chapterVersion: number;
  question: string;
  mode: TutorMode;
  readingLevel: TutorLevel;
  /** Sent only when the chapter is read in English; left out means the class language. */
  answerLanguage?: "en";
  history?: { role: "learner" | "tutor"; text: string }[];
}

export interface TurnLike {
  role: "learner" | "tutor";
  text: string;
}

/** Exactly the AskRequest fields; no other properties are allowed by the schema. */
export function buildAskRequest(args: {
  classCode: string;
  chapterId: string;
  chapterVersion: number;
  question: string;
  mode: TutorMode;
  level: ReadingLevel;
  turns: TurnLike[];
  english?: boolean;
}): AskRequest {
  const req: AskRequest = {
    classCode: args.classCode,
    chapterId: args.chapterId,
    chapterVersion: args.chapterVersion,
    question: args.question.trim().slice(0, 500),
    mode: args.mode,
    readingLevel: args.level === "source" ? "standard" : args.level,
  };
  if (args.english) req.answerLanguage = "en";
  const history = args.turns.slice(-6).map((t) => ({ role: t.role, text: t.text.slice(0, 1000) }));
  if (history.length) req.history = history;
  return req;
}

export async function askTutor(req: AskRequest): Promise<AskResponse> {
  const res = await request(`${TUTOR_URL}/v1/tutor/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
    timeoutMs: 20000,
  });
  if (!res.ok) throw await problemFrom(res);
  return (await res.json()) as AskResponse;
}
