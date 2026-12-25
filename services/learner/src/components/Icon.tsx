// Small inline icon set (24px grid, stroke icons). Decorative: always aria-hidden, the text label carries the meaning.
export const PATHS: Record<string, string> = {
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
  again: "M20 11.500a8 8 0 1 0-2.400 6 M20.500 5v6.500h-6.500",
  bulb: "M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.700 10.700c.700.600 1.200 1.300 1.200 2.300h5c0-1 .500-1.700 1.200-2.300A6 6 0 0 0 12 3z",
  soon: "M6 11h12v9H6z M8 11V8a4 4 0 0 1 8 0v3",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7 M12 17h.01",
  subjects: "M4 5h5v14H4z M9 7.500h5V19H9z M14.300 8.600l4.300-1.200 3 11-4.300 1.200z",
  home: "M4 11l8-7 8 7 M6 10v10h12V10",
  back: "M15 5l-7 7 7 7",
  expand: "M15 4h5v5 M9 20H4v-5 M20 4l-6 6 M4 20l6-6",
  collapse: "M14 10h6 M14 10V4 M10 14H4 M10 14v6 M14 10l6-6 M10 14l-6 6",
  plus: "M12 5v14 M5 12h14",
  more: "M12 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2z M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2z M12 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
  minus: "M5 12h14",
  download: "M12 4v11 M7 10l5 5 5-5 M5 20h14",
  close: "M6 6l12 12 M18 6L6 18",
  "chevron-right": "M9 6l6 6-6 6",
  "chevron-left": "M15 6l-6 6 6 6",
  unfold: "M7 9l5-5 5 5 M7 15l5 5 5-5",
  down: "M6 9l6 6 6-6",
  fold: "M7 4l5 5 5-5 M7 20l5-5 5 5",
  progress: "M4 20V10 M10 20V4 M16 20v-7 M22 20H2",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  today: "M5 5h14v15H5z M5 10h14 M9 3v4 M15 3v4 M9 14l2 2 4-4",
  star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z",
  check: "M5 12l5 5 9-10",
  privacy: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21c0-4 3.6-6 8-6s8 2 8 6",
  text: "M4 7V5h16v2 M12 5v14 M9 19h6",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M3 12h18 M12 3c2.500 2.500 3.500 5.500 3.500 9s-1 6.500-3.500 9c-2.500-2.500-3.500-5.500-3.500-9s1-6.500 3.500-9z",
  phone: "M8 3h8v18H8z M11 18h2",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3 2",
  storage: "M4 6c0-1.700 3.600-3 8-3s8 1.300 8 3-3.600 3-8 3-8-1.300-8-3z M4 6v6c0 1.700 3.600 3 8 3s8-1.300 8-3V6 M4 12v6c0 1.700 3.600 3 8 3s8-1.300 8-3v-6",
  trash: "M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v6 M14 11v6",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  "eye-off": "M3 3l18 18 M10.600 6.200A9.800 9.800 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3 3.600 M6.600 6.700C3.800 8.500 2 12 2 12s4 7 10 7c1.600 0 3.100-.4 4.400-1 M9.900 9.900a3 3 0 0 0 4.200 4.200",
  mail: "M3 6h18v12H3z M3 7l9 7 9-7",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M12 2.500v2 M12 19.500v2 M2.500 12h2 M19.500 12h2 M5.300 5.300l1.400 1.400 M17.300 17.300l1.400 1.400 M5.300 18.700l1.400-1.400 M17.300 6.700l1.400-1.400",
  moon: "M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z",
  lock: "M6 11h12v9H6z M8 11V8a4 4 0 0 1 8 0v3",
  logout: "M9 4H5v16h4 M16 8l4 4-4 4 M20 12H9",
  upload: "M12 20V9 M7 14l5-5 5 5 M5 4h14",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v5 M12 8h.01",
  arrow: "M4 12h16 M14 6l6 6-6 6",
  key: "M14 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M11.200 10.800 3 19v2h3v-2h2v-2h2l1.400-1.400",
  bell: "M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z M10 21h4",
  copy: "M9 9h11v11H9z M5 15V4h11",
  file: "M7 3h8l4 4v14H7z M15 3v4h4 M10 13h6 M10 17h6",
  share: "M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M8.600 10.500l6.800-3.900 M8.600 13.500l6.800 3.900",
  play: "M7 4l13 8-13 8z",
  pause: "M8 5v14 M16 5v14",
  classes: "M12 6.500C10 5 7 4.500 3 5v13c4-.500 7 0 9 1.500 2-1.500 5-2 9-1.500V5c-4-.500-7 0-9 1.500Zm0 0v13",
  dna: "M5 3c0 6 14 12 14 18M19 3c0 6-14 12-14 18M8 6h8M8.500 18h7M10 9.500h4M10 14.500h4",
  calculator: "M5 3h14v18H5ZM8 7h8M9 12h.100M12 12h.100M15 12h.100M9 16h.100M12 16h.100M15 16h.100",
  atom: "M12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2ZM12 3c5 0 5 18 0 18S7 3 12 3ZM4.200 7.500c2.500-4.300 18.100 4.700 15.600 9S1.700 11.800 4.200 7.500ZM19.800 7.500c2.500 4.300-13.100 13.300-15.600 9S17.300 3.200 19.800 7.500Z",
  landmark: "M3 9l9-5 9 5ZM5 10v8M10 10v8M14 10v8M19 10v8M3 20h18",
  pen: "M4 20l1-4L16 5l3 3L8 19ZM14 7l3 3",
  magnet: "M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4ZM6 8h4M14 8h4",
  fingerprint: "M6 6.5a9 9 0 0 1 12 0 M4 11a8 8 0 0 1 16 0v1 M8 20c.8-1.800 1.200-3.800 1.200-6a2.800 2.800 0 0 1 5.600 0c0 1.500 0 3 .6 4.500 M12 14c0 2.500-.4 4.800-1.400 7 M17 20c-.4-1.500-.6-3-.6-4.500 M5 15c0-1 0-2 .2-3",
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
