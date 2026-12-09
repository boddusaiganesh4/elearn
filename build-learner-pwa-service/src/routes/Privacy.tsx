import { t } from "../i18n";

const SECTIONS = ["stored", "sent", "tutor", "never"] as const;

export function Privacy() {
  return (
    <div className="privacy pad">
      <h1>{t("privacy.title")}</h1>
      <p>{t("privacy.intro")}</p>
      {SECTIONS.map((s) => (
        <section key={s} className="card">
          <h2>{t(`privacy.${s}.h`)}</h2>
          <p>{t(`privacy.${s}.p`)}</p>
        </section>
      ))}
    </div>
  );
}
