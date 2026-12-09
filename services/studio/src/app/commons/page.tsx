import { t } from "@/i18n";

const SAMPLES = [
  { id: "photosynthesis", en: "photosynthesis", hi: "प्रकाश संश्लेषण", who: "Sample teacher A" },
  { id: "chlorophyll", en: "chlorophyll", hi: "क्लोरोफिल", who: "Sample teacher B" },
  { id: "stomata", en: "stomata", hi: "रंध्र", who: "Sample teacher A" },
];

/** Mockup tier: bundled sample data, no network request, nothing leaves the studio. */
export default function Commons() {
  return (
    <div className="page page-narrow">
      <h1>{t("commonsTitle")}</h1>
      <p><span className="chip warn">{t("commonsBadge")}</span></p>
      <p className="muted">{t("commonsHelp")}</p>
      <ul style={{ listStyle: "none", padding: 0 }}>
        {SAMPLES.map((s) => (
          <li className="card" key={s.id}>
            <strong>{s.en}</strong> · <span lang="hi">{s.hi}</span>
            <p className="muted" style={{ margin: 0 }}>{t("attribution", { who: s.who })}</p>
          </li>
        ))}
      </ul>
      <button disabled aria-describedby="share-note">{t("commonsShare")}</button>
      <p id="share-note" className="hint">{t("commonsShareNote")}</p>
    </div>
  );
}
