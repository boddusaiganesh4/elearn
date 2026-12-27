/**
 * What a student who speaks to the tutor wants. These are the tutor gateway's own rules (platform/tutor-gateway/app/intent.py),
 * used here first so that clear sentences need no internet: keep the two alike.
 */
import { bare, phrases, written } from "./native";

export type Intent = "question" | "message" | "replies" | "leave";
export interface Told {
  intent: Intent;
  /** The words for the teacher. Absent when the student has not said them yet. */
  message?: string;
}

const TEACHER = "(?:(?:my|the|our)\\s+)?(?:(?:\\w+\\s+)?teacher|miss|ma'?am|madam|sir|priya(?:\\s+menon)?)";
const POLITE = "(?:(?:ok|okay|hey|hi|please|now|tutor|can you|could you|will you|i want to|i want you to|i would like to|i'd like to)[\\s,]+)*";
const LEAVE = new RegExp(
  `^${POLITE}(?:(?:close|exit|leave|quit|stop|end|finish)(?:\\s+(?:the\\s+|this\\s+)?(?:tutor|chat|it|this|now))?`
  + "|go back(?: to (?:the )?(?:chapter|lesson))?"
  + "|good\\s?bye|bye(?: bye)?|that'?s all|that is all|i am done|i'm done)(?:\\s+please)?$", "i");
const REPLIES = new RegExp(
  `^${POLITE}(?:(?:(?:is|are) there |do i have |have i got |read (?:me )?|check (?:for )?|show (?:me )?|open )?`
  + `(?:(?:any|my|the|new|a)\\s+)*(?:repl(?:y|ies)|messages?)(?:\\s+(?:from|by)\\s+${TEACHER})?`
  + `|(?:did|has|have|is|what did)\\s+${TEACHER}\\s+(?:\\w+\\s+){0,2}?`
  + "(?:repl(?:y|ied)|answer(?:ed)?|respond(?:ed)?|say|said|wr(?:ite|ote|itten)(?:\\s+back)?)"
  + "(?:\\s+(?:to )?(?:me|back|yet|anything|something|my (?:question|message)))*"
  + ")(?:\\s+(?:yet|please|now))*$", "i");
const MESSAGE = new RegExp(
  `^${POLITE}(?:(?:tell|ask|message|inform|text|write to|write|let)\\s+${TEACHER}(?:\\s+know)?`
  + `|send\\s+(?:a\\s+|this\\s+|my\\s+)?(?:message|question|this|it)?\\s*to\\s+${TEACHER}`
  + `|send\\s+${TEACHER}\\s+(?:a\\s+|this\\s+)?(?:message|question)?`
  + ")\\b[\\s,:]*(.*)$", "is");
const FILLER = /^(?:that|this|to say(?: that)?|saying(?: that)?|please)[\s,:]+|^(?:that|this|it|please)$/i;
const MENTIONS = /\b(?:teacher|ma'?am|madam|sir|miss|repl(?:y|ies|ied)|tutor)\b/i;

const flat = (text: string) => text.replace(/\u2019/g, "'").split(/\s+/).filter(Boolean).join(" ");
const trim = (text: string) => text.replace(/^[ ,:]+|[ ,:]+$/g, "");

/** The part to send, starting with a capital letter; undefined when nothing is left to send. */
export function tidyMessage(said: string): string | undefined {
  let text = trim(flat(said));
  for (;;) {
    const shorter = trim(text.replace(FILLER, ""));
    if (shorter === text) break;
    text = shorter;
  }
  return text ? (text[0].toUpperCase() + text.slice(1)).slice(0, 500) : undefined;
}

/** The clear cases. Null means it mentions the teacher in some other way: the server decides, or without internet it is a question. */
export function byRules(text: string): Told | null {
  const whole = flat(text);
  const said = whole.replace(/^[ .!?,।]+|[ .!?,।]+$/g, "");
  const own = phrases();
  if (own) {
    const plain = bare(said);
    if (own.leave.test(plain)) return { intent: "leave" };
    if (own.replies.test(plain)) return { intent: "replies" };
    for (const pattern of own.message) {
      const found = written(said, pattern);
      if (found === null) continue;
      const message = found.trim() ? tidyMessage(found) : undefined;
      return message ? { intent: "message", message } : { intent: "message" };
    }
    if (own.mentions.test(plain)) return null;
  }
  if (LEAVE.test(said)) return { intent: "leave" };
  if (REPLIES.test(said)) return { intent: "replies" };
  const found = MESSAGE.exec(whole);
  if (found) {
    const message = /\w/.test(found[1]) ? tidyMessage(found[1]) : undefined;
    return message ? { intent: "message", message } : { intent: "message" };
  }
  return MENTIONS.test(said) ? null : { intent: "question" };
}

const YES = /^(?:yes|yeah|yep|yup|ok|okay|sure|send(?: it)?|please send(?: it)?)(?:[\s,]+(?:yes|please|send(?: it)?|ma'?am|sir|now|that is right|that's right|correct))*$/i;

/** A message leaves the phone only after this. The whole sentence has to be a yes: "yes but change it" is not one. */
const ending = (text: string): string => flat(text).replace(/[.!?,।\s]+$/g, "");
const inOwn = (kind: "yes" | "no" | "change", text: string): boolean => !!phrases()?.[kind].test(bare(ending(text).replace(/,/g, "")));
export const isYes = (text: string): boolean => YES.test(ending(text)) || inOwn("yes", text);
export const isNo = (text: string): boolean => /^(?:no|nope|don'?t|do not|cancel|stop|never ?mind)\b/i.test(flat(text)) || inOwn("no", text);
export const wantsChange = (text: string): boolean => /\b(?:change|again|wrong|different|correct it|not that)\b/i.test(text) || inOwn("change", text);
