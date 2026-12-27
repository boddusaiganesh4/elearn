/** What the voice screens need from the app. The screens themselves know nothing about storage, sign-in or the network. */
import type { ArtName, Look } from "../lib/look";
import type { Told } from "./intent";
import type { Listening } from "./lesson";

export interface VoiceChapter {
  id: string;
  n: number;
  title: string;
  /** Other names it answers to when spoken: its English one. */
  also?: string[];
  art: ArtName;
  /** It has no audio lesson yet: it is shown, but cannot be opened. */
  soon: boolean;
}
export interface VoiceSubject {
  /** The class code. */
  id: string;
  name: string;
  also?: string[];
  /** The textbook, or empty. */
  book: string;
  /** "Class 6 – A" */
  group: string;
  teacher: string;
  look: Look;
  art: ArtName;
  chapters: VoiceChapter[];
}
/** Where a listener is in a chapter: which part of it and which line. */
export interface Place {
  part: number;
  i: number;
}
export type Missing = "" | "chapter" | "lesson";
export type DownloadTrouble = "" | "space" | "signin" | "network" | "busy";

export interface Answer {
  text: string;
  /** The language of the answer, when it is not the app's. */
  lang?: string;
  /** From the answers saved with the chapter, not from the tutor. */
  saved?: boolean;
  /** Nothing was found: the student is asked whether to send it to the teacher. */
  unanswered?: boolean;
  next?: string[];
}
export interface TeacherReply {
  id: string;
  question: string;
  text: string;
  fresh: boolean;
  /** Other replies that have not been heard yet. */
  more: number;
}

export interface Host {
  subjects: () => VoiceSubject[];
  student: () => string;
  /** The teacher chose the big bubble as this student's home. */
  voiceHome: () => boolean;
  online: () => boolean;
  calm: () => boolean;
  contrast: () => boolean;
  textSize: () => number;
  speed: () => number;
  setSpeed: (speed: number) => void;
  missing: (subject: VoiceSubject, chapter: VoiceChapter) => Missing;
  /** Changes when there is something new to load for the chapter. */
  edition: (chapter: VoiceChapter) => string;
  load: (chapter: VoiceChapter) => Promise<Listening | null>;
  clip: (chapterId: string, version: number, file: string) => Promise<ArrayBuffer | undefined>;
  download: (subject: VoiceSubject, chapter: VoiceChapter, onProgress: (part: number) => void) => Promise<DownloadTrouble>;
  place: (chapterId: string) => Promise<Place | undefined>;
  keepPlace: (chapterId: string, place: Place | undefined) => void;
  /** A chapter began to play. */
  opened: (subject: VoiceSubject, chapter: VoiceChapter) => void;
  /** Seconds listened to. */
  listened: (seconds: number) => void;
  /** Questions a student could ask. */
  ideas: (chapter: VoiceChapter) => Promise<string[]>;
  ask: (subject: VoiceSubject, chapter: VoiceChapter, question: string, before: { role: "learner" | "tutor"; text: string }[]) => Promise<Answer>;
  /** What a sentence means when the app's own rules are not sure. Null: nobody could say. */
  intent: (subject: VoiceSubject, text: string) => Promise<Told | null>;
  /** Only ever called after the student said yes. */
  sendToTeacher: (subject: VoiceSubject, chapter: VoiceChapter, text: string) => Promise<boolean>;
  unread: () => number;
  reply: () => Promise<TeacherReply | null>;
  heardReply: (id: string) => void;
  /** Stops anything else in the app that is making sound. */
  quiet: () => void;
  /** The voice screens opened or closed. */
  changed: (open: boolean) => void;
}
