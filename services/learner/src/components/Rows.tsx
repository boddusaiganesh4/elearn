/** The rows of a list card: something to open, something to read, a switch, or a choice. */
import type { ReactNode } from "react";
import { Icon } from "./Icon";

const Words = ({ title, sub, lang }: { title: string; sub?: string; lang?: string }) => (
  <span className="grow"><b lang={lang}>{title}</b>{sub && <small>{sub}</small>}</span>
);

interface RowProps {
  title: string;
  sub?: string;
  icon?: string;
  /** Which of the six accents colours the icon. */
  tone?: number;
  /** The language of the title. */
  lang?: string;
  /** One of several: a tick when it is the chosen one. */
  chosen?: boolean;
  /** The page this row opens is the one beside the list. */
  current?: boolean;
  /** What stands at the end of the row. */
  end?: ReactNode;
  disabled?: boolean;
  danger?: boolean;
  onClick?: () => void;
}

export function Row({ title, sub, icon, tone = 1, lang, chosen, current, end, disabled, danger, onClick }: RowProps) {
  const inside = (
    <>
      {icon && <Tone icon={icon} tone={tone} />}
      <Words title={title} sub={sub} lang={lang} />
      {chosen ? <Icon name="check" /> : end}
    </>
  );
  // A row that only says something is not a button.
  if (!onClick) return <div className="item">{inside}</div>;
  return <button type="button" className={`item${danger ? " is-danger" : ""}`} aria-pressed={chosen} aria-current={current ? "page" : undefined} disabled={disabled} onClick={onClick}>{inside}</button>;
}

/** An icon on its soft tile. */
export const Tone = ({ icon, tone = 1 }: { icon: string; tone?: number }) => (
  <span className="tile-ic" style={{ "--t": `var(--accent-${tone})` } as React.CSSProperties} aria-hidden="true"><Icon name={icon} /></span>
);

/** At the end of a row that opens something. */
export const Open = () => <Icon name="chevron-right" />;

export function Toggle({ title, sub, on, disabled, onChange }: { title: string; sub?: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="item">
      <Words title={title} sub={sub} />
      <input type="checkbox" role="switch" className="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function Pick<V extends number | string>({ title, value, options, onChange }: { title: string; value: V; options: [V, string][]; onChange: (v: V) => void }) {
  return (
    <label className="item">
      <Words title={title} />
      <select value={value} onChange={(e) => onChange(options[e.target.selectedIndex][0])}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );
}

/** A few choices side by side, under their name. The third part is what a screen reader says for a sign like A+. */
export function Choice<V extends number | string>({ title, value, options, onChange }: { title: string; value: V; options: [V, string, string?][]; onChange: (v: V) => void }) {
  return (
    <div className="choice">
      <p className="muted small">{title}</p>
      <div role="group" aria-label={title} className="seg">
        {options.map(([v, text, name]) => (
          <button key={v} type="button" className="seg-btn" aria-label={name} aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>
        ))}
      </div>
    </div>
  );
}
