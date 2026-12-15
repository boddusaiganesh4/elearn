"use client";

import { useState } from "react";
import { t } from "@/i18n";
import type { EditorProps } from "@/components/editors";
import { Icon } from "@/components/icons";
import { ParagraphPicker } from "@/components/ParagraphPicker";
import { Empty, ListDetail, Text, Toolbar, useSelected } from "@/components/tabs/kit";
import { plainText } from "@/lib/web/markers";
import type { Flashcard } from "@/lib/types";

/** The card as a learner turns it over. */
export function FlipCard({ card, lang }: { card: Flashcard; lang: string }) {
  const [back, setBack] = useState(false);
  return (
    <button type="button" className={`flip${back ? " back" : ""}`} onClick={() => setBack(!back)}>
      <span className="flip-side">{back ? t("cardBack") : t("cardFront")}</span>
      <span className="flip-text" lang={lang} aria-live="polite">{plainText(back ? card.back : card.front) || t("emptyValue")}</span>
      <span className="flip-hint"><Icon name="refresh" size={14} /> {t("cardTurn")}</span>
    </button>
  );
}

export function FlashcardEditor({ draft, update, readOnly }: EditorProps) {
  const lang = draft.content.targetLanguage;
  const cards = draft.study.flashcards;
  const [selected, select] = useSelected(cards.map((x) => x.id));
  const i = cards.findIndex((x) => x.id === selected);
  const card = cards[i];
  if (!card) return <Empty>{t("noCards")}</Empty>;

  return (
    <div className="tb">
      <Toolbar summary={t("cardCounts", { n: cards.length })} />
      <ListDetail label={t("tileFlashcards")} noun={t("nounCard")} selected={selected} onSelect={select}
        entries={cards.map((x) => ({
          id: x.id,
          title: <span lang={lang}>{plainText(x.front) || t("emptyValue")}</span>,
          sub: <span lang={lang}>{plainText(x.back)}</span>,
          mark: x.paragraphIds.length ? undefined : <span className="ld-mark warn" title={t("mapNoCitation")}><Icon name="alert" size={14} /><span className="sr-only">{t("mapNoCitation")}</span></span>,
        }))}>
        <article className="ld-card" key={card.id} aria-label={t("tileFlashcards")}>
          <FlipCard key={card.id} card={card} lang={lang} />
          <Text id="f-f" label={t("cardFront")} lang={lang} draft={draft} readOnly={readOnly} value={card.front} onChange={(v) => update((d) => { d.study.flashcards[i].front = v; })} />
          <Text id="f-b" label={t("cardBack")} multiline lang={lang} draft={draft} readOnly={readOnly} value={card.back} onChange={(v) => update((d) => { d.study.flashcards[i].back = v; })} />
          <ParagraphPicker id="f-p" value={card.paragraphIds} paragraphs={draft.content.paragraphs} language={lang} disabled={readOnly} onChange={(v) => update((d) => { d.study.flashcards[i].paragraphIds = v; })} />
        </article>
      </ListDetail>
    </div>
  );
}
