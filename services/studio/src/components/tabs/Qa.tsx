"use client";

import { useState } from "react";
import { t } from "@/i18n";
import type { EditorProps } from "@/components/editors";
import { Icon } from "@/components/icons";
import { ParagraphPicker } from "@/components/ParagraphPicker";
import { Empty, ListDetail, Search, Text, Toolbar, useSelected } from "@/components/tabs/kit";
import { plainText } from "@/lib/web/markers";

/** The pack needs at least this many ways of asking each question (qa.schema.json). */
const MIN_WAYS = 2;
const filled = (rows: string[]) => rows.map((x) => x.trim()).filter(Boolean);

export function QaEditor({ draft, update, readOnly }: EditorProps) {
  const lang = draft.content.targetLanguage;
  const items = draft.qa.items;
  const [query, setQuery] = useState("");
  // The boxes as typed, blank ones included; the draft only ever gets the filled ones.
  const [typed, setTyped] = useState<Record<string, string[]>>({});
  const q = query.trim().toLowerCase();
  const list = items.filter((x) => !q || `${x.questions.join(" ")} ${x.answer}`.toLowerCase().includes(q));
  const [selected, select] = useSelected(list.map((x) => x.id));
  const i = items.findIndex((x) => x.id === selected);
  const item = items[i];
  if (items.length === 0) return <Empty>{t("noQa")}</Empty>;

  const own = item && typed[item.id];
  const stale = own && filled(own).length >= MIN_WAYS && filled(own).join("\n") !== item.questions.join("\n");
  const rows = !item ? [] : readOnly || !own || stale ? item.questions : own;
  const setRows = (next: string[]) => {
    setTyped({ ...typed, [item.id]: next });
    if (filled(next).length >= MIN_WAYS) update((d) => { d.qa.items[i].questions = filled(next); });
  };

  return (
    <div className="tb">
      <Toolbar summary={t("qaCounts", { n: items.length, ways: items.reduce((n, x) => n + x.questions.length, 0) })}>
        <Search label={t("qaSearch")} value={query} onChange={setQuery} />
      </Toolbar>
      {!readOnly && <p className="tb-help">{t("qaHelp")}</p>}

      {!item ? <Empty>{t("noMatches")}</Empty> : (
        <ListDetail label={t("tabQa")} noun={t("nounQuestion")} selected={selected} onSelect={select}
          entries={list.map((x) => ({
            id: x.id,
            title: <span lang={lang}>{x.questions[0]}</span>,
            sub: t("waysCount", { n: x.questions.length }),
            mark: x.paragraphIds.length ? undefined : <span className="ld-mark warn" title={t("mapNoCitation")}><Icon name="alert" size={14} /><span className="sr-only">{t("mapNoCitation")}</span></span>,
          }))}>
          <article className="ld-card" key={item.id} aria-label={t("tabQa")}>
            <section className="fx" aria-labelledby="qa-w-h">
              <h4 id="qa-w-h" className="fx-label">{t("qaWays")} <span className="tb-count">{filled(rows).length}</span></h4>
              <ol className="ways">
                {rows.map((row, j) => (
                  <li key={j}>
                    {readOnly ? <span lang={lang}>{row}</span> : (
                      <>
                        <input lang={lang} aria-label={t("qaWayN", { n: j + 1 })} value={row} onChange={(e) => setRows(rows.map((x, k) => (k === j ? e.target.value : x)))} />
                        <button type="button" className="icon-btn" disabled={rows.length <= MIN_WAYS} aria-label={t("qaRemoveWay", { n: j + 1 })} onClick={() => setRows(rows.filter((_, k) => k !== j))}><Icon name="close" size={16} /></button>
                      </>
                    )}
                  </li>
                ))}
              </ol>
              {!readOnly && <button type="button" className="small" onClick={() => setRows([...rows, ""])}><Icon name="plus" size={14} /> {t("qaAddWay")}</button>}
              {!readOnly && filled(rows).length < MIN_WAYS && <p className="notice" role="alert">{t("qaNeedTwo")}</p>}
            </section>
            <Text id="a-a" label={t("qaAnswer")} multiline lang={lang} draft={draft} readOnly={readOnly} value={item.answer} onChange={(v) => update((d) => { d.qa.items[i].answer = v; })} />
            {!readOnly && plainText(item.answer) !== item.answer && <p className="fx-hint">{t("markerHint")}</p>}
            <ParagraphPicker id="a-p" value={item.paragraphIds} paragraphs={draft.content.paragraphs} language={lang} disabled={readOnly} onChange={(v) => update((d) => { d.qa.items[i].paragraphIds = v; })} />
          </article>
        </ListDetail>
      )}
    </div>
  );
}
