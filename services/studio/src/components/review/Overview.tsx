"use client";

/** Every section in every language at a glance, and the list of what still needs a look. */
import { useReview } from "@/components/review/Field";
import { Icon } from "@/components/icons";
import { t, type Key } from "@/i18n";
import { languageName } from "@/lib/languages";
import { ownName } from "@/lib/translations";
import { flagRows } from "@/lib/web/flags";
import { shortId } from "@/lib/web/labels";
import { plainText } from "@/lib/web/markers";
import { lineValue, sectionOf, type Issue, type SectionId } from "@/lib/web/reviewLines";

export type SectionInfo = { id: SectionId; name: string; count: number; unit: Key };
export const languageLabel = (code: string) => (code === "en" ? "English" : languageName(code));

/** The list stops here; fixing what is shown brings up the rest. */
const SHOWN = 60;

export function Overview({ sections, languages, issues, approved, onOpen, onGoto, onResolve, onPreview }: {
  sections: SectionInfo[];
  languages: string[];
  issues: Map<string, Map<string, Issue>>;
  /** The chapter has been approved. */
  approved: boolean;
  onOpen: (code: string, section: SectionId) => void;
  onGoto: (code: string, path: string) => void;
  onResolve: (flagId: string, resolved: boolean) => void;
  onPreview: () => void;
}) {
  const { draft, own, readOnly, update } = useReview();
  const todo = languages.flatMap((code) => [...(issues.get(code) ?? [])].map(([path, issue]) => ({ code, path, issue })));
  const count = (code: string, section: SectionId) => [...(issues.get(code)?.keys() ?? [])].filter((p) => sectionOf(p) === section).length;
  const resolved = flagRows(draft).filter((r) => r.resolved);

  return (
    <>
      <p className="rv-note">
        <b>{todo.length === 0 ? t("rvNoteClear") : todo.length === 1 ? t("rvNoteCheck1") : t("rvNoteCheck", { n: todo.length })}</b>{" "}
        {todo.length === 0 && !approved && t("rvNoteClearHelp")}
      </p>
      <div className="rv-scroll">
        <table className="rv-matrix">
          <thead>
            <tr>
              <th aria-label={t("rvSection")} />
              {languages.map((code) => <th key={code} scope="col"><span lang={code}>{ownName(code)}</span><small>{code === own ? t("rvClassLang") : languageLabel(code)}</small></th>)}
            </tr>
          </thead>
          <tbody>
            {sections.map((s) => (
              <tr key={s.id}>
                <th scope="row">{s.name}<small>{t(s.count === 1 ? (`${s.unit}One` as Key) : s.unit, { n: s.count })}</small></th>
                {languages.map((code) => {
                  const n = count(code, s.id);
                  // Nothing in it and nothing to check: it was not made (the audio lesson is optional), not "ready".
                  const state = n ? t("rvToCheckN", { n }) : s.count ? t("rvReady") : t("rvNotMade");
                  return (
                    <td key={code}>
                      <button type="button" className={n ? "warn" : s.count ? "ok" : "none"} aria-label={`${s.name}, ${languageLabel(code)}: ${state}`} onClick={() => onOpen(code, s.id)}>
                        {state}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {todo.length > 0 && (
        <>
          <h3 className="rv-sub">{t("rvToCheckHead")}</h3>
          <ul className="rv-fixes">
            {todo.slice(0, SHOWN).map(({ code, path, issue }) => {
              const section = sectionOf(path);
              const about = sections.find((s) => s.id === section)?.name;
              const words = section ? plainText(lineValue(draft, code, path) || lineValue(draft, "en", path)) : "";
              return (
                <li key={`${code}:${path}`}>
                  <button type="button" className="rv-fix" disabled={!section} onClick={() => onGoto(code, path)}>
                    <span className="chip warn">{languageLabel(code)}</span>
                    <span><b>{about ? `${about} · ` : ""}{issue.why}</b>{words && <small lang={code}>{words}</small>}</span>
                    {section && <Icon name="arrow" size={16} />}
                  </button>
                  {!section && issue.fix && !readOnly && <button type="button" className="small" onClick={() => update((d) => issue.fix!(d))}>{t("resolve")}</button>}
                </li>
              );
            })}
          </ul>
          {todo.length > SHOWN && <p className="rv-note">{t("rvMoreN", { n: todo.length - SHOWN })}</p>}
        </>
      )}

      {resolved.length > 0 && (
        <details className="rv-resolved">
          <summary>{t("rvResolved", { n: resolved.length })}</summary>
          <ul>
            {resolved.map((r) => (
              <li key={r.id}>
                <span>{shortId(r.message)}</span>
                <button type="button" className="small" disabled={readOnly} onClick={() => onResolve(r.id, false)}>{t("reopen")}</button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <p><button type="button" onClick={onPreview}><Icon name="eye" size={16} /> {t("rvFullPreview")}</button></p>
    </>
  );
}
