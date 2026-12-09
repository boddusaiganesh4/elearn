import { db, updateProfile } from "../../db/db";
import { t } from "../../i18n";
import { useApp } from "../../state/app";
import { useLive } from "../../state/hooks";
import { suggestLadder, termRecognition } from "../../lib/ladder";
import type { QuizResult } from "../../db/db";

/** Language Ladder (English help), levels 0 to 3. */
export default function Ladder() {
  const app = useApp();
  const level = app.profile.prefs.ladder;
  const all = useLive(async () => (await db.progress.toArray()).flatMap((p) => p.quizResults), [], [] as QuizResult[]);
  const suggested = suggestLadder(all, level);
  const rec = termRecognition(all);
  const set = (l: 0 | 1 | 2 | 3) => updateProfile({ prefs: { ...app.profile.prefs, ladder: l } });
  return (
    <div className="ladder">
      <p>{t("ladder.intro")}</p>
      <fieldset className="card">
        <legend>{t("ladder.level")}</legend>
        {([0, 1, 2, 3] as const).map((l) => (
          <label key={l} className="option">
            <input type="radio" name="ladder" checked={level === l} onChange={() => void set(l)} />
            <span>
              <strong>{t("ladder.l", { n: l })}</strong>: {t(`ladder.d${l}`)}
            </span>
          </label>
        ))}
      </fieldset>
      {suggested > level && (
        <div className="card notice" role="status">
          <p>{t("ladder.try_more")}</p>
          <button type="button" className="btn" onClick={() => void set(suggested as 0 | 1 | 2 | 3)}>
            {t("ladder.go", { n: suggested })}
          </button>
        </div>
      )}
      <section className="card" aria-label={t("ladder.progress")}>
        <p className="badge warn">{t("preview.badge")}</p>
        <h3>{t("ladder.progress")}</h3>
        <p>{rec.total ? t("ladder.recognised", { pct: Math.round((rec.correct / rec.total) * 100), right: rec.correct, total: rec.total }) : t("ladder.none_yet")}</p>
        <p className="muted small">{t("ladder.local_note")}</p>
      </section>
    </div>
  );
}
