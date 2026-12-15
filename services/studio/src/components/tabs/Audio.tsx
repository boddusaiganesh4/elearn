"use client";

import { useContext, useState } from "react";
import { t } from "@/i18n";
import { kindLabel } from "@/components/ChapterParts";
import { JumpContext } from "@/components/ParagraphPicker";
import { Segmented, Toolbar } from "@/components/tabs/kit";
import { plainText } from "@/lib/web/markers";
import type { Draft } from "@/lib/types";
import { shortId } from "@/lib/web/labels";

type Level = "standard" | "simple";

/**
 * What the recordings will say. The pipeline records one file for every sentence at each level while the pack is built
 * (stages/audio.py), with glossary markers removed, so this is the script.
 */
export function AudioScript({ draft }: { draft: Draft }) {
  const jump = useContext(JumpContext);
  const lang = draft.content.targetLanguage;
  const [level, setLevel] = useState<Level>("standard");
  const sentences = draft.content.paragraphs.flatMap((p) => p.sentences);
  const count = (l: Level) => sentences.filter((s) => plainText(s[l]).trim()).length;
  const empty = sentences.length * 2 - count("standard") - count("simple");

  return (
    <div className="tb">
      <Toolbar summary={t("audioCounts", { n: count("standard") + count("simple"), standard: count("standard"), simple: count("simple") })}>
        <Segmented label={t("previewLevel")} value={level} onChange={setLevel} options={[["standard", t("levelStandard")], ["simple", t("levelSimple")]]} />
      </Toolbar>
      <p className="info">{t("audioHelp")} {t("audioScriptHelp")}</p>
      {empty > 0 && <p className="notice" role="note">{t("audioEmpty", { n: empty })}</p>}
      <ol className="script">
        {draft.content.paragraphs.map((p) => (
          <li key={p.id}>
            <p className="script-head">
              <strong>{shortId(p.id)}</strong> <span>{kindLabel(p.kind)}</span>
              {jump && <button type="button" className="small ghost" onClick={() => jump(p.id)}>{t("sourceOpen")}<span className="sr-only"> {shortId(p.id)}</span></button>}
            </p>
            <ul>
              {p.sentences.map((s) => (
                <li key={s.id}><span className="script-id">{shortId(s.id)}</span><span lang={lang}>{plainText(s[level]) || <em className="muted">{t("emptyValue")}</em>}</span></li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
