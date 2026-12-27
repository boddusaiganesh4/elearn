"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiProblem } from "@/lib/web/api";
import type { LessonLine } from "@/lib/types";

export const clipKey = (l: Pick<LessonLine, "speaker" | "text" | "take">) => JSON.stringify([l.speaker, l.text.trim(), l.take ?? 1]);

async function fetchClip(path: string, line: LessonLine, language?: string): Promise<string> {
  const res = await fetch(path, {
    method: "POST", credentials: "same-origin", headers: { "X-Studio-Client": "web", "Content-Type": "application/json" },
    body: JSON.stringify({ text: line.text.trim(), speaker: line.speaker, take: line.take ?? 1, ...(language ? { language } : {}) }),
  });
  if (!res.ok) throw new ApiProblem(await res.json().catch(() => ({ type: "about:blank", title: "Request failed", status: res.status })));
  return URL.createObjectURL(await res.blob());
}

/** Plays lines of the lesson, one after the other with their pauses. A recording is fetched once and kept while the tab is open. */
export function useLinePlayer(path: string, onError: (e: unknown) => void, language?: string) {
  const clips = useRef(new Map<string, Promise<string>>());
  const sound = useRef<HTMLAudioElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const turn = useRef(0);
  const [now, setNow] = useState<{ id: string; many: boolean; loading: boolean } | null>(null);
  const [heard, setHeard] = useState<ReadonlySet<string>>(new Set());

  const stop = useCallback(() => {
    turn.current++;
    clearTimeout(timer.current);
    sound.current?.pause();
    setNow(null);
  }, []);

  useEffect(() => {
    const kept = clips.current;
    return () => {
      turn.current++; // eslint-disable-line react-hooks/exhaustive-deps -- a counter, not a node
      clearTimeout(timer.current);
      sound.current?.pause();
      for (const c of kept.values()) c.then((url) => URL.revokeObjectURL(url)).catch(() => undefined);
      kept.clear();
    };
  }, []);

  const clip = useCallback((line: LessonLine) => {
    const key = clipKey(line);
    let c = clips.current.get(key);
    if (!c) {
      c = fetchClip(path, line, language);
      clips.current.set(key, c);
      c.catch(() => clips.current.delete(key));
    }
    return c;
  }, [path, language]);

  const play = useCallback(async (lines: LessonLine[]) => {
    stop();
    const mine = turn.current;
    const on = () => turn.current === mine;
    const many = lines.length > 1;
    try {
      for (const [i, line] of lines.entries()) {
        setNow({ id: line.id, many, loading: true });
        const url = await clip(line);
        if (!on()) return;
        if (lines[i + 1]) clip(lines[i + 1]).catch(() => undefined);
        setNow({ id: line.id, many, loading: false });
        setHeard((s) => new Set(s).add(clipKey(line)));
        const audio = (sound.current ??= new Audio());
        audio.src = url;
        await new Promise<void>((done, bad) => {
          audio.onended = () => done();
          audio.onerror = () => bad(new Error("sound"));
          audio.play().catch(bad);
        });
        if (many && line.pauseAfterMs) await new Promise<void>((done) => { timer.current = setTimeout(done, line.pauseAfterMs); });
        if (!on()) return;
      }
      setNow(null);
    } catch (e) {
      if (!on()) return;
      setNow(null);
      onError(e);
    }
  }, [clip, onError, stop]);

  return { now, heard, play, stop };
}
