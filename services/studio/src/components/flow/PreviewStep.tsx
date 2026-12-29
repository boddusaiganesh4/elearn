"use client";

/** Trying the built chapter the way a student will, before anyone else sees it. */
import { useMemo, useState, type ReactNode } from "react";
import { Art, coverVars, type Cover } from "@/components/flow/Cover";
import { ActionBar } from "@/components/flow/Frame";
import { Icon } from "@/components/icons";
import { Preview, type Section } from "@/components/Preview";
import { t, type Key } from "@/i18n";
import { inLanguage, ownName } from "@/lib/translations";
import type { Draft } from "@/lib/types";

const TRY: [string, Key][] = [["lesson", "flTryRead"], ["cards", "flTryCard"], ["quiz", "flTryQuiz"], ["language", "flTryLanguage"]];

export function PreviewStep({ draft, cover, languages, chapterTitle, onNext, back }: {
  draft: Draft;
  cover: Cover;
  /** The class language and each approved language. */
  languages: string[];
  chapterTitle: string;
  /** Leave out once it is published. */
  onNext?: () => void;
  back: ReactNode;
}) {
  const own = draft.content.targetLanguage;
  const [code, setCode] = useState(own);
  const [tried, setTried] = useState<Set<string>>(new Set(["lesson"]));
  const tick = (what: string) => setTried((s) => (s.has(what) ? s : new Set(s).add(what)));
  const shown = useMemo(() => (code === own ? draft : inLanguage(draft, code)), [draft, code, own]);
  const done = TRY.filter(([id]) => tried.has(id)).length;
  return (
    <>
      <div className="fl-room" style={coverVars(cover)}>
        <Art name={cover.art} className="fl-room-art" />
        <section className="fl-glass" aria-label={t("flLanguages")}>
          <h3>{t("flLanguages")}</h3>
          <div className="row">
            {languages.map((l) => (
              <button type="button" key={l} lang={l} aria-pressed={code === l} onClick={() => { setCode(l); if (l !== own) tick("language"); }}>{ownName(l)}</button>
            ))}
          </div>
        </section>
        <div className="fl-stand">
          <Preview draft={shown} title={chapterTitle} onSection={(s: Section) => tick(s)} />
        </div>
        <section className="fl-glass">
          <h3>{t("flTryThese")}</h3>
          <p>{done === TRY.length ? t("flTriedAll") : t("flTryHelp")}</p>
          <div className="fl-try-bar" aria-hidden="true"><span style={{ width: `${(done / TRY.length) * 100}%` }} /></div>
          <ul className="fl-try">
            {TRY.map(([id, key]) => (
              <li key={id} className={tried.has(id) ? "ok" : undefined}><span aria-hidden="true"><Icon name="tick" size={13} /></span>{t(key)}<span className="sr-only">: {tried.has(id) ? t("checkDone") : t("checkTodo")}</span></li>
            ))}
          </ul>
        </section>
      </div>
      <ActionBar back={back} next={onNext && (
        <button type="button" className="primary fl-big fl-shine" onClick={onNext}>{t("flLooksGood")} <Icon name="arrow" size={18} /></button>
      )}>
        {onNext ? t("flNothingYet") : null}
      </ActionBar>
    </>
  );
}
