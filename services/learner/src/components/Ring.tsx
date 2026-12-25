/** How much of a whole, as a ring with the number inside. */
import { t } from "../i18n";

export function Ring({ n, total, size = 172, width = 14, text, label }: { n: number; total: number; size?: number; width?: number; /** A small ring: what stands in it. */ text?: string; /** What a small ring says to a screen reader, when the words beside it do not. */ label?: string }) {
  const r = (size - width) / 2, len = 2 * Math.PI * r;
  const circle = { cx: size / 2, cy: size / 2, r, strokeWidth: width };
  return (
    <span className={text ? "ring small" : "ring"} style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true" focusable="false">
        <circle {...circle} />
        {n > 0 && <circle {...circle} className="ring-on" strokeDasharray={len} strokeDashoffset={len * (1 - Math.min(1, n / total))} style={{ "--len": len } as React.CSSProperties} />}
      </svg>
      {text ? <b aria-hidden="true">{text}</b> : <b>{n} <small>{t("ring.of", { n: total })}</small></b>}
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}
