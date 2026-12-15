"use client";

import { useState } from "react";
import { t } from "@/i18n";
import type { EditorProps } from "@/components/editors";
import { Icon } from "@/components/icons";
import { ParagraphPicker } from "@/components/ParagraphPicker";
import { Empty, Toolbar } from "@/components/tabs/kit";
import { plainText } from "@/lib/web/markers";
import type { ComparisonTable, Draft } from "@/lib/types";

/** Limits from study.schema.json. */
const MAX_TABLES = 3;
const MAX_ROWS = 8;
const MIN_COLUMNS = 2;
const MAX_COLUMNS = 4;

export function TablesEditor({ draft, update, readOnly }: EditorProps) {
  const lang = draft.content.targetLanguage;
  const tables = draft.study.comparisonTables ?? [];
  const [confirm, setConfirm] = useState("");
  const mut = (fn: (list: ComparisonTable[]) => void) => update((d: Draft) => { d.study.comparisonTables ??= []; fn(d.study.comparisonTables); });
  const add = () => mut((l) => { l.push({ id: `table-${Date.now().toString(36)}`, title: t("newTable"), columns: [t("newColumnItem"), t("newColumnDetail")], rows: [["", ""]], paragraphIds: draft.content.paragraphs.slice(0, 1).map((p) => p.id) }); });

  return (
    <div className="tb">
      <Toolbar summary={t("tableCounts", { n: tables.length })}>
        {!readOnly && tables.length < MAX_TABLES && <button type="button" className="primary" onClick={add}><Icon name="plus" size={16} /> {t("addTable")}</button>}
      </Toolbar>
      {!readOnly && <p className="tb-help">{t("tablesHelp")}</p>}
      {tables.length === 0 && <Empty>{t("noTables")}</Empty>}

      {tables.map((tb, ti) => (
        <section className="doc" key={tb.id} aria-labelledby={`t-h-${ti}`}>
          {readOnly ? <h3 id={`t-h-${ti}`} lang={lang}>{plainText(tb.title)}</h3> : (
            <div className="grid-title">
              <h3 id={`t-h-${ti}`} className="sr-only">{plainText(tb.title) || t("tableTitle")}</h3>
              <input lang={lang} aria-label={t("tableTitle")} value={tb.title} onChange={(e) => mut((l) => { l[ti].title = e.target.value; })} />
              <button type="button" className="small danger" onClick={() => {
                if (confirm !== tb.id) { setConfirm(tb.id); return; }
                mut((l) => { l.splice(ti, 1); });
                setConfirm("");
              }}>{confirm === tb.id ? t("tableDeleteConfirm") : t("tableDelete")}<span className="sr-only"> {tb.title}</span></button>
            </div>
          )}
          <div className="grid-wrap">
            <table className="grid-table">
              <thead>
                <tr>
                  {tb.columns.map((c, ci) => (
                    <th key={ci} scope="col">
                      {readOnly ? <span lang={lang}>{plainText(c)}</span> : (
                        <span className="grid-cell">
                          <input lang={lang} aria-label={t("columnN", { n: ci + 1 })} value={c} onChange={(e) => mut((l) => { l[ti].columns[ci] = e.target.value; })} />
                          <button type="button" className="icon-btn" disabled={tb.columns.length <= MIN_COLUMNS} aria-label={t("removeColumnN", { n: ci + 1 })}
                            onClick={() => mut((l) => { l[ti].columns.splice(ci, 1); l[ti].rows.forEach((r) => r.splice(ci, 1)); })}><Icon name="close" size={14} /></button>
                        </span>
                      )}
                    </th>
                  ))}
                  {!readOnly && <th className="grid-edge"><span className="sr-only">{t("rowActions")}</span></th>}
                </tr>
              </thead>
              <tbody>
                {tb.rows.map((r, ri) => (
                  <tr key={ri}>
                    {r.map((cell, ci) => (
                      <td key={ci}>
                        {readOnly ? <span lang={lang}>{plainText(cell)}</span>
                          : <textarea rows={1} lang={lang} aria-label={t("cellN", { row: ri + 1, column: ci + 1 })} value={cell} onChange={(e) => mut((l) => { l[ti].rows[ri][ci] = e.target.value; })} />}
                      </td>
                    ))}
                    {!readOnly && (
                      <td className="grid-edge">
                        <button type="button" className="icon-btn" disabled={tb.rows.length <= 1} aria-label={t("removeRowN", { n: ri + 1 })} onClick={() => mut((l) => { l[ti].rows.splice(ri, 1); })}><Icon name="close" size={14} /></button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!readOnly && (
            <div className="row grid-add">
              <button type="button" className="small" disabled={tb.rows.length >= MAX_ROWS} onClick={() => mut((l) => { l[ti].rows.push(l[ti].columns.map(() => "")); })}><Icon name="plus" size={14} /> {t("addRow")}</button>
              <button type="button" className="small" disabled={tb.columns.length >= MAX_COLUMNS} onClick={() => mut((l) => { l[ti].columns.push(""); l[ti].rows.forEach((r) => r.push("")); })}><Icon name="plus" size={14} /> {t("addColumn")}</button>
              <span className="fx-hint">{t("tableLimits", { rows: MAX_ROWS, columns: MAX_COLUMNS })}</span>
            </div>
          )}
          <ParagraphPicker id={`t-p-${ti}`} value={tb.paragraphIds} paragraphs={draft.content.paragraphs} language={lang} disabled={readOnly} onChange={(v) => mut((l) => { l[ti].paragraphIds = v; })} />
        </section>
      ))}
    </div>
  );
}
