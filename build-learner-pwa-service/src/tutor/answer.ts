import { ApiError, NetworkError } from "../api/http";
import { askTutor, type AskRequest } from "../api/tutor";
import type { AskResponse, QaItem } from "../lib/types";
import { searchParagraphs, searchQA, type SearchIndex } from "./search";

export type FallbackReason = "offline" | "busy" | "unavailable";

export type AnswerResult =
  | { kind: "stored"; item: QaItem }
  | { kind: "tutor"; response: AskResponse }
  | { kind: "fallback"; reason: FallbackReason; paragraphIds: string[] };

/**
 * Offline-first answer flow (Ref 09 5.5): stored Q&A first, then the live tutor when online,
 * otherwise the closest paragraphs. Nothing is ever invented on the device.
 */
export async function answerQuestion(args: {
  question: string;
  index: SearchIndex;
  online: boolean;
  request: AskRequest;
  ask?: typeof askTutor;
}): Promise<AnswerResult> {
  const stored = searchQA(args.index, args.question);
  if (stored) return { kind: "stored", item: stored.item };
  const paragraphIds = searchParagraphs(args.index, args.question);
  if (!args.online) return { kind: "fallback", reason: "offline", paragraphIds };
  try {
    return { kind: "tutor", response: await (args.ask ?? askTutor)(args.request) };
  } catch (e) {
    if (e instanceof ApiError && e.status === 429) return { kind: "fallback", reason: "busy", paragraphIds };
    if (e instanceof ApiError || e instanceof NetworkError) return { kind: "fallback", reason: "unavailable", paragraphIds };
    throw e;
  }
}
