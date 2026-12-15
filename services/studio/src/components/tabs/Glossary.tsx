"use client";

import { useContext, useState } from "react";
import { t } from "@/i18n";
import type { EditorProps } from "@/components/editors";
import { Icon } from "@/components/icons";
import { JumpContext, ParagraphPicker } from "@/components/ParagraphPicker";
import { Empty, ListDetail, Rich, Search, Segmented, Text, Toolbar, useSelected } from "@/components/tabs/kit";
import { rejectTerm, setTermStatus, termUsage } from "@/lib/web/review";
import { shortId } from "@/lib/web/labels";

type Filter = "all" | "proposed" | "locked";

export function GlossaryEditor({ draft, update, readOnly }: EditorProps) {
  const jump = useContext(JumpContext);
  const lang = draft.content.targetLanguage;
  const terms = draft.glossary.terms;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [confirm, setConfirm] = useState("");
  const q = query.trim().toLowerCase();
  const proposed = terms.filter((x) => x.status === "proposed").length;
  const list = terms.filter((x) => (filter === "all" || x.status === filter) && (!q || `${x.en} ${x.localized} ${x.definition}`.toLowerCase().includes(q)));
  const [selected, select] = useSelected(list.map((x) => x.id));
  const i = terms.findIndex((x) => x.id === selected);
  const term = terms[i];
  const used = term ? termUsage(draft, term.id) : [];
  const sentences = draft.content.paragraphs.flatMap((p) => p.sentences.map((s) => ({ ...s, paragraphId: p.id })));
  const locked = term?.status === "locked";

  if (terms.length === 0) return <Empty>{t("noTerms")}</Empty>;
  return (
    <div className="tb">
      <Toolbar summary={t("glossaryCounts", { n: terms.length, locked: terms.length - proposed, proposed })}>
        <Search label={t("glossarySearch")} value={query} onChange={setQuery} />
        <Segmented label={t("filterStatus")} value={filter} onChange={setFilter}
          options={[["all", t("filterAll")], ["proposed", t("termProposed")], ["locked", t("termLocked")]]} />
        {!readOnly && proposed > 0 && (
          <button type="button" className={confirm === "all" ? "primary" : undefined}
            onClick={() => {
              if (confirm !== "all") { setConfirm("all"); return; }
              update((d) => { for (const x of d.glossary.terms) x.status = "locked"; });
              setConfirm("");
            }}>
            <Icon name="lock" size={16} /> {confirm === "all" ? t("lockAllConfirm", { n: proposed }) : t("lockAll", { n: proposed })}
          </button>
        )}
      </Toolbar>
      {!readOnly && <p className="tb-help">{t("glossaryHelp")}</p>}

      {list.length === 0 || !term ? <Empty>{t("noMatches")}</Empty> : (
        <ListDetail label={t("tileGlossary")} noun={t("nounTerm")} selected={selected} onSelect={(id) => { select(id); setConfirm(""); }}
          entries={list.map((x) => ({
            id: x.id,
            title: <span lang="en">{x.en}</span>,
            sub: <span lang={lang}>{x.localized}</span>,
            mark: <span className={`ld-mark ${x.status === "locked" ? "ok" : "warn"}`} title={x.status === "locked" ? t("termLocked") : t("termProposed")}>
              <Icon name={x.status === "locked" ? "lock" : "help"} size={14} />
              <span className="sr-only">{x.status === "locked" ? t("termLocked") : t("termProposed")}</span>
            </span>,
          }))}>
          <article className="ld-card" key={term.id} aria-labelledby="term-h">
            <header className="ld-head">
              <h3 id="term-h"><span lang="en">{term.en}</span> <span aria-hidden="true">→</span> <span lang={lang}>{term.localized}</span></h3>
              <span className={`chip ${locked ? "ok" : "warn"}`}>{locked ? t("termLocked") : t("termProposed")}</span>
              {!readOnly && (
                <span className="ld-actions">
                  <button type="button" className={locked ? undefined : "primary"} onClick={() => update((d) => setTermStatus(d, term.id, locked ? "proposed" : "locked"))}>
                    <Icon name="lock" size={16} /> {locked ? t("termUnlock") : t("termLock")}
                  </button>
                  {!locked && (
                    <button type="button" className="danger" onClick={() => {
                      if (confirm !== term.id) { setConfirm(term.id); return; }
                      update((d) => rejectTerm(d, term.id));
                      setConfirm("");
                    }}>{confirm === term.id ? t("termRejectConfirm", { n: used.length }) : t("termReject")}</button>
                  )}
                </span>
              )}
            </header>

            <Text id="g-l" label={t("termLocalized")} lang={lang} readOnly={readOnly} value={term.localized} onChange={(v) => update((d) => { d.glossary.terms[i].localized = v; })} />
            <Text id="g-d" label={t("termDefinition")} multiline lang={lang} readOnly={readOnly} value={term.definition} onChange={(v) => update((d) => { d.glossary.terms[i].definition = v; })} />
            <Text id="g-e" label={t("termExample")} multiline lang={lang} readOnly={readOnly} value={term.example} onChange={(v) => update((d) => { d.glossary.terms[i].example = v; })} />

            <section className="fx" aria-labelledby="used-h">
              <h4 id="used-h" className="fx-label">{t("usedIn")} <span className="tb-count">{used.length}</span></h4>
              {used.length === 0 ? <p className="muted">{t("termNoUse")}</p> : (
                <ul className="uses">
                  {used.map((sid) => {
                    const s = sentences.find((x) => x.id === sid);
                    if (!s) return null;
                    return (
                      <li key={sid}>
                        <button type="button" onClick={() => jump?.(s.paragraphId, s.id)}>
                          <span className="uses-id">{shortId(sid)}</span>
                          <Rich text={s.standard} draft={draft} lang={lang} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
            <ParagraphPicker id="g-p" value={term.paragraphIds} paragraphs={draft.content.paragraphs} language={lang} />
          </article>
        </ListDetail>
      )}
    </div>
  );
}
