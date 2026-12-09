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

export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="9" fill="var(--primary)" />
      <path d="M9 21V11.5A2.5 2.5 0 0 1 11.5 9H23v12H11.5A2.5 2.5 0 0 0 9 23.5" fill="none" stroke="var(--on-primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13.5 15.5l2.2 2.2 4.3-4.6" fill="none" stroke="var(--on-primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
