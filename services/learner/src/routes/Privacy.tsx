/** What the app keeps and what it sends, in simple words. Open to anyone, also before signing in. */
import { PageBar } from "../components/PageHead";
import { t } from "../i18n";

export function Privacy() {
  return (
    <div className="you pad">
      <PageBar title={t("privacy.title")} />
      <div className="you-page">
        <p>{t("privacy.intro")}</p>
        {["stored", "sent", "tutor", "never"].map((s) => (
          <section key={s} className="card">
            <h2>{t(`privacy.${s}.h`)}</h2>
            <p>{t(`privacy.${s}.p`)}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
