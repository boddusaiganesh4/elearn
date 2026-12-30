"use client";

import { countText } from "@/lib/web/groups";
import { plainText } from "@/lib/web/markers";
import { createContext, useContext } from "react";
import { t } from "@/i18n";
import type { Overview } from "@/lib/types";

export type OverviewState = { data: Overview | null; reload: () => void };

export const OverviewContext = createContext<OverviewState>({ data: null, reload: () => undefined });

/** Loaded by the Shell and refreshed on every page change. */
export const useOverview = () => useContext(OverviewContext);

export type AttentionKind = "questions" | "failed" | "review" | "approved" | "built" | "working" | "accounts" | "messages" | "flagged";
export type Attention = { key: string; kind: AttentionKind; tone: "bad" | "todo" | "work"; title: string; detail: string; href: string; classCode?: string; cover?: string };

/** What is waiting for the person, most urgent first. The bell and the dashboard show the same list. */
export function attentionItems(data: Overview | null): Attention[] {
  if (!data) return [];
  const names = new Map(data.classes.map((c) => [c.classCode, c.name]));
  const out: (Attention & { rank: number })[] = [];
  for (const c of data.chapters) {
    const base = { key: `${c.classCode}/${c.chapterId}`, detail: names.get(c.classCode) ?? c.classCode, href: `/classes/${c.classCode}/chapters/${c.chapterId}`, classCode: c.classCode, cover: c.cover };
    if (c.status === "failed") out.push({ ...base, rank: 0, kind: "failed", tone: "bad", title: t("needFailed", { title: c.title }) });
    else if (c.status === "draft_ready" || c.status === "in_review") {
      // Published before: students keep seeing that version until this one is published.
      out.push(c.publishedVersion
        ? { ...base, detail: `${base.detail} · ${t("stillSee", { v: c.publishedVersion })}`, rank: 2, kind: "review", tone: "todo", title: t("needEdits", { title: c.title }) }
        : { ...base, rank: 2, kind: "review", tone: "todo", title: t("needReview", { title: c.title }) });
    }
    else if (c.status === "approved") out.push({ ...base, rank: 3, kind: "approved", tone: "todo", title: t("needBuild", { title: c.title }) });
    else if (c.status === "built") out.push({ ...base, rank: 3, kind: "built", tone: "todo", title: t("needPublish", { title: c.title }) });
    else if (c.status === "drafting" || c.status === "building") out.push({ ...base, rank: 4, kind: "working", tone: "work", title: t("needWorking", { title: c.title }) });
  }
  for (const q of data.waitingQuestions) {
    out.push({ key: `q/${q.classCode}`, rank: 1, kind: "questions", tone: "todo", title: countText(q.count, "needQuestionsOne", "needQuestions"), detail: names.get(q.classCode) ?? q.classCode, href: `/messages?class=${q.classCode}`, classCode: q.classCode });
  }
  for (const x of data.flagged) {
    const chapter = data.chapters.find((c) => c.classCode === x.classCode && c.chapterId === x.chapterId);
    out.push({ key: `flag/${x.classCode}/${x.chapterId}/${x.sentenceId}`, rank: 2, kind: "flagged", tone: "todo", classCode: x.classCode,
      title: t("needFlagged", { n: x.learners }),
      detail: [x.text && `“${plainText(x.text).slice(0, 80)}”`, chapter?.title ?? names.get(x.classCode)].filter(Boolean).join(" · "),
      href: `/classes/${x.classCode}/chapters/${x.chapterId}?sentence=${x.sentenceId}` });
  }
  if (data.pendingAccounts) {
    out.push({ key: "accounts", rank: 1, kind: "accounts", tone: "todo", title: t("needAccounts", { n: data.pendingAccounts }), detail: t("needAccountsDetail"), href: "/admin?status=waiting" });
  }
  if (data.newMessages) {
    out.push({ key: "messages", rank: 2, kind: "messages", tone: "todo", title: t("needMessages", { n: data.newMessages }), detail: t("needMessagesDetail"), href: "/admin/messages" });
  }
  return out.sort((a, b) => a.rank - b.rank);
}

/** Work the AI is doing is shown in the list but not counted on the bell. */
export const attentionCount = (items: Attention[]) => items.filter((i) => i.tone !== "work").length;
