// Small inline icon set (24px grid, stroke icons). Decorative: always aria-hidden, the text label carries the meaning.
const PATHS: Record<string, string> = {
  chapter: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z M4 19a2 2 0 0 1 2-2h13",
  ask: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z",
  study: "M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z",
  listen: "M3 14v-2a9 9 0 0 1 18 0v2 M3 14h4v6H5a2 2 0 0 1-2-2z M21 14h-4v6h2a2 2 0 0 0 2-2z",
  voice: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z M5 11a7 7 0 0 0 14 0 M12 18v3",
  mindmap: "M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M5 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M19 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M12 8v4 M12 12l-6 4 M12 12l6 4",
  flashcards: "M5 8h14v12H5z M8 4h8",
  quiz: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M8.5 12.5l2.5 2.5 4.5-5",
  terms: "M3 12l9-9h8v8l-9 9z M16 8h.01",
  summary: "M7 3h8l4 4v14H7z M15 3v4h4 M10 12h6 M10 16h6",
  ladder: "M4 5h9 M8 3v2 M6 11c3-1 5-3 6-6 M7 8c1 2 3 4 6 5 M13 21l4-10 4 10 M14.5 18h5",
  soon: "M6 11h12v9H6z M8 11V8a4 4 0 0 1 8 0v3",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7 M12 17h.01",
  home: "M4 11l8-7 8 7 M6 10v10h12V10",
  back: "M15 5l-7 7 7 7",
  expand: "M15 4h5v5 M9 20H4v-5 M20 4l-6 6 M4 20l6-6",
  collapse: "M14 10h6 M14 10V4 M10 14H4 M10 14v6 M14 10l6-6 M10 14l-6 6",
  plus: "M12 5v14 M5 12h14",
  minus: "M5 12h14",
  fit: "M4 9V5a1 1 0 0 1 1-1h4 M15 4h4a1 1 0 0 1 1 1v4 M20 15v4a1 1 0 0 1-1 1h-4 M9 20H5a1 1 0 0 1-1-1v-4 M9 9h6v6H9z",
  download: "M12 4v11 M7 10l5 5 5-5 M5 20h14",
  close: "M6 6l12 12 M18 6L6 18",
  "chevron-right": "M9 6l6 6-6 6",
  "chevron-left": "M15 6l-6 6 6 6",
  unfold: "M7 9l5-5 5 5 M7 15l5 5 5-5",
  fold: "M7 4l5 5 5-5 M7 20l5-5 5 5",
  progress: "M4 20V10 M10 20V4 M16 20v-7 M22 20H2",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  today: "M5 5h14v15H5z M5 10h14 M9 3v4 M15 3v4 M9 14l2 2 4-4",
  focus: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M3 12h3 M18 12h3 M12 3v3 M12 18v3",
  star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z",
  check: "M5 12l5 5 9-10",
  privacy: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20 }: { name: IconName | string; size?: number }) {
  const d = PATHS[name] ?? PATHS.study;
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  );
}

/** The eLearn mark: a hexagon folded into an "e". */
export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="-3.9 -0.3 46 46" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="bm-a" gradientUnits="userSpaceOnUse" x1="3" y1="30" x2="37" y2="30"><stop offset="0" stopColor="#2449e0" /><stop offset="0.55" stopColor="#6a55ee" /><stop offset="1" stopColor="#ad66f2" /></linearGradient>
        <linearGradient id="bm-b" gradientUnits="userSpaceOnUse" x1="5" y1="10" x2="33" y2="12"><stop offset="0" stopColor="#6fc6f8" /><stop offset="1" stopColor="#4a55dc" stopOpacity="0" /></linearGradient>
      </defs>
      <path d="M18.6 1 37.4 11.8v7L21.6 28.6c-2.4 1.500-5.4 0.8-6.700-1.500s-0.5-4.900 1.800-6.200L26.9 14.3 18.6 10.2 7.8 16v13.1l11.6 6.400 18-9.500v8.600L18.9 44.5 0.8 34V11.8Z" fill="url(#bm-a)" stroke="url(#bm-a)" strokeWidth="1.400" strokeLinejoin="round" />
      <path d="M0.8 11.8 18.6 1l18.8 10.8-7.500 4.3L18.6 10.2 7.8 16Z" fill="url(#bm-b)" />
    </svg>
  );
}
