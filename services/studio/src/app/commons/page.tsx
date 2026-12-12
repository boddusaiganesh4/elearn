import { t } from "@/i18n";
import { Icon } from "@/components/icons";
import { Breadcrumb } from "@/components/ui";

const SAMPLES = [
  { id: "photosynthesis", en: "photosynthesis", hi: "प्रकाश संश्लेषण", who: "Sample teacher A" },
  { id: "chlorophyll", en: "chlorophyll", hi: "क्लोरोफिल", who: "Sample teacher B" },
  { id: "stomata", en: "stomata", hi: "रंध्र", who: "Sample teacher A" },
];

/** Mockup tier: bundled sample data, no network request, nothing leaves the studio. */
export default function Commons() {
  return (
    <div className="page">
      <Breadcrumb items={[{ label: t("navCommons") }]} />
      <header className="page-head">
        <div>
          <h1>{t("commonsTitle")}</h1>
          <p className="muted">{t("commonsHelp")}</p>
        </div>
        <span className="chip warn">{t("commonsBadge")}</span>
      </header>
      <ul className="term-cards">
        {SAMPLES.map((s) => (
          <li className="card" key={s.id}>
            <span className="stat-icon" aria-hidden="true"><Icon name="translate" size={22} /></span>
            <span>
              <strong>{s.en}</strong>
              <span className="term-hi" lang="hi">{s.hi}</span>
              <span className="muted fine">{t("attribution", { who: s.who })}</span>
            </span>
          </li>
        ))}
      </ul>
      <button disabled aria-describedby="share-note">{t("commonsShare")}</button>
      <p id="share-note" className="hint">{t("commonsShareNote")}</p>
    </div>
  );
}
