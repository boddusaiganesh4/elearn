"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { savePending } from "@/lib/web/pendingLesson";

/** Keeps the template as the lesson to draft, then goes where a chapter can be made for it. */
export function UseTemplate({ file, title, grade, subject, signedIn }: { file: string; title: string; grade: number; subject: string; signedIn: boolean }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  async function use() {
    setFailed(false);
    try {
      const res = await fetch(`/lesson-templates/${file}`);
      if (!res.ok) throw new Error(String(res.status));
      await savePending({ topic: title, grade, subject, language: "hi", file: new File([await res.text()], file, { type: "text/plain" }) });
      router.push(signedIn ? "/" : "/register");
    } catch {
      setFailed(true);
    }
  }
  return (
    <>
      <button type="button" className="btn2 solid" onClick={() => void use()}>Use template<span className="sr-only">: {title}</span></button>
      {failed && <span role="alert">Could not load it. Try again.</span>}
    </>
  );
}
