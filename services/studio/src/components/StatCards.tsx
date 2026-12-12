import { Icon, type IconName } from "@/components/icons";

export type Stat = { label: string; value: string | number; icon?: IconName; ring?: number; sub?: string; tone?: "warn" };

/** A small progress ring; the value next to it says the same in words. */
function Ring({ share }: { share: number }) {
  const r = 10;
  const c = 2 * Math.PI * r;
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" focusable="false">
      <circle cx="14" cy="14" r={r} fill="none" stroke="var(--border)" strokeWidth="3.5" />
      {share > 0 && <circle cx="14" cy="14" r={r} fill="none" stroke="var(--primary)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${c * Math.min(1, share)} ${c}`} transform="rotate(-90 14 14)" />}
    </svg>
  );
}

export function StatCards({ stats, label }: { stats: Stat[]; label: string }) {
  return (
    <ul className="stat-cards" aria-label={label}>
      {stats.map((s) => (
        <li key={s.label} className={s.tone ? `tone-${s.tone}` : undefined}>
          <span className={`stat-icon${s.ring === undefined ? "" : " plain-ring"}`}>{s.ring === undefined ? <Icon name={s.icon ?? "classes"} size={22} /> : <Ring share={s.ring} />}</span>
          <span><strong>{s.value}</strong><span>{s.label}</span>{s.sub && <span className={`stat-sub${s.tone ? ` ${s.tone}` : ""}`}>{s.sub}</span>}</span>
        </li>
      ))}
    </ul>
  );
}
