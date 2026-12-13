"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/web/locale";
import { clearPending, pendingTitle, readPending, type PendingLesson } from "@/lib/web/pendingLesson";

export function usePendingLesson() {
  const [pending, setPending] = useState<PendingLesson | null>(null);
  useEffect(() => { void readPending().then(setPending); }, []);
  const discard = () => { setPending(null); void clearPending(); };
  return { pending, discard };
}

/** "The lesson you started on the home page is waiting", with a way to drop it. */
export function PendingNotice({ text }: { text: "pendingBeforeSignIn" | "pendingAfterSignIn" }) {
  const t = useT();
  const { pending, discard } = usePendingLesson();
  if (!pending) return null;
  return (
    <p className="notice pending-lesson" role="status">
      <span>{t(text, { title: pendingTitle(pending) })}</span>
      <button type="button" className="small" onClick={discard}>{t("pendingDiscard")}</button>
    </p>
  );
}
