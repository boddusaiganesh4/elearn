import { useEffect, useRef, useState } from "react";
import { speak, useAudio } from "../../audio/AudioProvider";
import { t } from "../../i18n";
import { stopSpeaking } from "../../lib/tts";
import { useChapter } from "../../state/chapter";
import { useKnownSilent, useSizeClass } from "../../state/hooks";
import { Icon } from "../Icon";
import { Markup } from "../Markup";

/** The chapter in one minute (plan phase 6, UI §6.6): hear it, work through the examples a step at a time, compare. */
export default function Summary() {
  const { data, peek } = useChapter();
  const audio = useAudio();
  const compact = useSizeClass() === "compact";
  const lang = data.content.targetLanguage;
  const { summary, workedExamples = [], comparisonTables = [] } = data.study;
  const silent = useKnownSilent(lang);
  const [speaking, setSpeaking] = useState(false);
  /** How many steps of each worked example are shown. */
  const [shown, setShown] = useState<Record<string, number>>({});
  const talking = useRef(false);
  talking.current = speaking;
  useEffect(() => () => void (talking.current && stopSpeaking()), []);

  const listen = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    audio.stop(); // the chapter's own voice would carry on over this one
    setSpeaking(speak(summary.text, lang, audio.speed, () => setSpeaking(false), () => setSpeaking(false)));
  };

  const source = (ids: string[]) =>
    ids.length > 0 && (
      <button type="button" className="link-btn from-btn" onClick={() => peek(ids)}>
        <Icon name="chapter" size={18} /> {ids.length === 1 ? t("summary.from_one") : t("summary.from", { n: ids.length })}
      </button>
    );

  return (
    <div className="summary">
      <section className="card">
        {!silent && (
          <button type="button" className="btn tonal wide" aria-pressed={speaking} onClick={listen}>
            <Icon name={speaking ? "pause" : "listen"} size={20} /> {t(speaking ? "summary.stop" : "summary.listen")}
          </button>
        )}
        <p className="summary-text">
          <Markup text={summary.text} lang={lang} />
        </p>
        {source(summary.paragraphIds)}
      </section>

      {workedExamples.map((w) => {
        const n = Math.min(shown[w.id] ?? 1, w.steps.length);
        return (
          <section key={w.id} className="card">
            <h3 lang={lang}>{w.title}</h3>
            <ol className="steps" lang={lang} aria-live="polite">
              {w.steps.slice(0, n).map((s, k) => (
                <li key={k}>
                  <Markup text={s} lang={lang} />
                </li>
              ))}
            </ol>
            {n < w.steps.length ? (
              <button type="button" className="btn ghost" onClick={() => setShown((m) => ({ ...m, [w.id]: n + 1 }))}>{t("summary.next_step")}</button>
            ) : (
              w.steps.length > 1 && (
                <button type="button" className="link-btn" onClick={() => setShown((m) => ({ ...m, [w.id]: 1 }))}>{t("summary.again")}</button>
              )
            )}
            {source(w.paragraphIds)}
          </section>
        );
      })}

      {comparisonTables.map((c) =>
        compact ? (
          // On a narrow phone each row is a card of its own, so nothing has to be scrolled sideways.
          <section key={c.id} className="compare" aria-label={c.title}>
            <h3 lang={lang}>{c.title}</h3>
            {c.rows.map((row, r) => (
              <dl key={r} className="card" lang={lang}>
                {row.map((cell, k) => (
                  <div key={k}>
                    <dt>{c.columns[k]}</dt>
                    <dd><Markup text={cell} lang={lang} /></dd>
                  </div>
                ))}
              </dl>
            ))}
            {source(c.paragraphIds)}
          </section>
        ) : (
          <section key={c.id} className="card">
            <div className="table-wrap" tabIndex={0} role="region" aria-label={c.title}>
              <table lang={lang}>
                <caption>{c.title}</caption>
                <thead>
                  <tr>
                    {c.columns.map((col) => (
                      <th key={col} scope="col">{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {c.rows.map((row, r) => (
                    <tr key={r}>
                      {row.map((cell, k) =>
                        k === 0 ? (
                          <th key={k} scope="row"><Markup text={cell} lang={lang} /></th>
                        ) : (
                          <td key={k}><Markup text={cell} lang={lang} /></td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {source(c.paragraphIds)}
          </section>
        ),
      )}
    </div>
  );
}
