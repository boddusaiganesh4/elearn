import { useEffect, useMemo, useRef, useState } from "react";
import { go } from "../../state/hooks";
import { t } from "../../i18n";
import { useApp } from "../../state/app";

// Everything on these screens is bundled sample content. No network request is made and no event is written.
const DIALOGUE = [
  { who: "teacher", text: "Today we meet a made-up chapter: How rivers shape land." },
  { who: "student", text: "Why do rivers curve instead of going straight?" },
  { who: "teacher", text: "Fast water wears away the outside of a bend and drops sand on the inside." },
  { who: "student", text: "So the bend moves slowly over many years?" },
  { who: "teacher", text: "Yes. This is a sample conversation, not real chapter content." },
];
const ATLAS_SAMPLE = [
  { title: "Sample: How rivers shape land", bridge: "water carries material" },
  { title: "Sample: Why seasons change", bridge: "sunlight and angle" },
];
const COMMONS = [
  { term: "sample term: delta", meaning: "Land made where a river drops sand and mud near the sea.", by: "Sample teacher A", licence: "CC BY 4.0 (sample)" },
  { term: "sample term: erosion", meaning: "Slow wearing away of soil or rock by water or wind.", by: "Sample teacher B", licence: "CC BY 4.0 (sample)" },
];

function Banner() {
  return (
    <p className="banner" role="note">
      <span aria-hidden="true">⚠ </span>
      {t("preview.banner")}
    </p>
  );
}

/** A 0.5 s sample tone, generated here as a WAV. Not real speech. */
function useTone() {
  const url = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (url.current) URL.revokeObjectURL(url.current);
    },
    [],
  );
  return () => {
    if (!url.current) {
      const rate = 8000;
      const n = rate / 2;
      const buf = new ArrayBuffer(44 + n);
      const v = new DataView(buf);
      const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
      w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true);
      v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate, true);
      v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true);
      for (let i = 0; i < n; i++) v.setUint8(44 + i, 128 + Math.round(40 * Math.sin((2 * Math.PI * 440 * i) / rate)));
      url.current = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
    }
    void new Audio(url.current).play().catch(() => undefined);
  };
}

export function DialoguePreview() {
  const tone = useTone();
  return (
    <div>
      <Banner />
      <ol className="dialogue">
        {DIALOGUE.map((l, i) => (
          <li key={i} className="card">
            <strong>{l.who === "teacher" ? t("preview.teacher") : t("preview.student")}: </strong>
            <span lang="en">{l.text}</span>
            <button type="button" className="link-btn" onClick={tone} aria-label={t("preview.play_line", { n: i + 1 })}>
              ▶ {t("player.play")}
            </button>
          </li>
        ))}
      </ol>
      <p className="muted small">{t("preview.tone_note")}</p>
    </div>
  );
}

export function AtlasPreview() {
  const app = useApp();
  const installed = new Set(app.packs.map((p) => p.chapterId));
  const real = useMemo(() => [...new Map(app.classes.flatMap((c) => c.index.chapters).map((c) => [c.chapterId, c])).values()], [app.classes]);
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div>
      <Banner />
      <ul className="atlas">
        {real.map((c) => (
          <li key={c.chapterId} className="card">
            <button type="button" className="link-btn" onClick={() => (installed.has(c.chapterId) ? go(`/chapter/${c.chapterId}`) : setPicked(c.chapterId))}>
              {c.title}
            </button>
            <span className="muted small"> {installed.has(c.chapterId) ? t("atlas.open") : t("atlas.not_installed")}</span>
          </li>
        ))}
        {ATLAS_SAMPLE.map((s) => (
          <li key={s.title} className="card">
            <span lang="en">{s.title}</span>
            <span className="muted small"> — {t("atlas.bridge")}: <span lang="en">{s.bridge}</span></span>
          </li>
        ))}
      </ul>
      {picked && <p role="status">{t("atlas.install_first")}</p>}
    </div>
  );
}

export function CommonsPreview() {
  return (
    <div>
      <Banner />
      <ul className="commons">
        {COMMONS.map((c) => (
          <li key={c.term} className="card" lang="en">
            <h3>{c.term}</h3>
            <p>{c.meaning}</p>
            <p className="muted small">{c.by} · {c.licence}</p>
          </li>
        ))}
      </ul>
      <button type="button" className="btn" disabled aria-describedby="contrib-note">
        {t("commons.contribute")}
      </button>
      <p id="contrib-note" className="muted small">{t("commons.na")}</p>
    </div>
  );
}
