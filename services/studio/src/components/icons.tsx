/** Line icons on a 24px grid, drawn for the studio. Always decorative: the control or heading next to them has the words. */
const PATHS = {
  tick: "M4.5 12.5 9.500 17.500 19.500 6.500",
  scan: "M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10",
  sparkle: "M12 3l1.900 5.600L19.500 10.500l-5.600 1.900L12 18l-1.900-5.600L4.500 10.500l5.600-1.900ZM19 16v4M17 18h4",
  file: "M6 3h8l5 5v13H6ZM14 3v5h5M9 13h6M9 17h6",
  pause: "M8 5v14M16 5v14",
  play: "M7 5l12 7-12 7Z",
  eye: "M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  eyeOff: "M3 3l18 18M10.500 5.600c.500-.100 1-.100 1.500-.100 6.400 0 10 6.500 10 6.500a18 18 0 0 1-3 3.700M6.600 7C3.700 9 2 12 2 12s3.600 6.500 10 6.500c1.600 0 3-.400 4.200-1M9.900 9.900a3 3 0 0 0 4.200 4.200",
  mail: "M3 5.500h18v13H3ZM3.500 6.500 12 13l8.500-6.500",
  lock: "M6 11h12v9H6ZM8.500 11V8a3.500 3.500 0 0 1 7 0v3M12 14.500v2",
  lifebuoy: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM5.600 5.600l3.900 3.900M14.500 14.500l3.900 3.900M18.400 5.600l-3.900 3.900M9.500 14.500l-3.900 3.900",
  calendar: "M4 6h16v15H4ZM4 10.5h16M8 3v5M16 3v5",
  bookmark: "M6 3h12v18l-6-4.5L6 21Z",
  rows: "M4 4h16v6H4ZM4 14h16v6H4Z",
  home: "M3 10.5 12 3l9 7.5M5.5 9v11h13V9M10 20v-5h4v5",
  classes: "M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5Zm0 0v13",
  glossary: "M6 3h13v15H6a2 2 0 0 0-2 2V5a2 2 0 0 1 2-2ZM4 20a2 2 0 0 0 2 2h13v-4",
  analytics: "M5 20v-7M12 20V4M19 20v-11",
  resources: "M3 6a1 1 0 0 1 1-1h5l2 2.500h9a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM3 10h18",
  settings: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM10.3 3h3.4l.5 2.6 1.9 1.1 2.5-.9 1.7 3-2 1.7v2.2l2 1.7-1.7 3-2.5-.9-1.9 1.1-.5 2.6h-3.4l-.5-2.6-1.9-1.1-2.5.9-1.7-3 2-1.7v-2.2l-2-1.7 1.7-3 2.5.9 1.9-1.1Z",
  accounts: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-4 3.6-6 8-6s8 2 8 6",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c0-3.5 2.9-5.5 6.500-5.500S15.500 16.500 15.500 20M16 4.500a3.500 3.500 0 0 1 0 6.500M17.500 14.800c2.400.6 4 2.400 4 5.200",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4-4",
  bell: "M6 16V10a6 6 0 0 1 12 0v6l1.500 2h-15ZM10 21h4",
  help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.700.300-1 .900-1 1.700v.500M12 17.200v.100",
  plus: "M12 5v14M5 12h14",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c2.500 2.500 3.800 5.500 3.800 9S14.500 18.500 12 21c-2.500-2.500-3.800-5.500-3.800-9S9.500 5.500 12 3Z",
  cap: "M2 9l10-5 10 5-10 5ZM6 11.500V16c1.500 1.700 3.500 2.500 6 2.500s4.500-.8 6-2.500v-4.500M22 9v5",
  sort: "M4 6h10M4 12h7M4 18h4M18 5v14M14.500 15.500 18 19l3.500-3.500",
  grid: "M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h6v6h-6Z",
  list: "M9 6h11M9 12h11M9 18h11M4 6h.100M4 12h.100M4 18h.100",
  arrow: "M4 12h16M14 6l6 6-6 6",
  chevron: "M6 9l6 6 6-6",
  translate: "M3 5h10M8 3v2M11 5c-.8 4-3.800 7.500-7.500 9M5.500 9c1.500 2.500 3.500 4 6 5M13 21l4.500-10L22 21M14.500 17.500h6",
  check: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM8 12.200l2.700 2.700L16 9.500",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "M6 6l12 12M18 6L6 18",
  signOut: "M14 4H5v16h9M10 12h11M17 8l4 4-4 4",
  magnet: "M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4ZM6 8h4M14 8h4",
  leaf: "M5 19C4 10 10 4 20 4c0 10-6 16-15 15ZM5 19l8-8",
  calculator: "M5 3h14v18H5ZM8 7h8M9 12h.100M12 12h.100M15 12h.100M9 16h.100M12 16h.100M15 16h.100",
  atom: "M12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2ZM12 3c5 0 5 18 0 18S7 3 12 3ZM4.200 7.500c2.500-4.300 18.100 4.700 15.600 9S1.700 11.800 4.200 7.500ZM19.800 7.500c2.500 4.300-13.100 13.300-15.600 9S17.300 3.200 19.800 7.500Z",
  dna: "M5 3c0 6 14 12 14 18M19 3c0 6-14 12-14 18M8 6h8M8.500 18h7M10 9.500h4M10 14.500h4",
  landmark: "M3 9l9-5 9 5ZM5 10v8M10 10v8M14 10v8M19 10v8M3 20h18",
  pen: "M4 20l1-4L16 5l3 3L8 19ZM14 7l3 3",
  chat: "M4 5h16v11H9l-5 4Z",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3.500 2",
  alert: "M12 4 2.500 20h19ZM12 10v4M12 17v.100",
  card: "M3 5h18v14H3ZM7 9h5v5H7ZM15 9h2M15 13h2",
  external: "M14 4h6v6M20 4l-9 9M10 5H4v15h15v-6",
  trend: "M4 4h16v13H9l-5 4ZM8 13l3-3 2 2 4-4M14 8h3v3",
  pdf: "M6 3h8l5 5v13H6ZM14 3v5h5M9 17c2-1 3.500-4 3.500-6s-1.500-1.500-1 .500 2 4 4.500 4.500-.500 1.500-2 .500-3.500-.500-5 .500Z",
  printer: "M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7Z",
  download: "M12 4v11m-4-4 4 4 4-4M5 17v3h14v-3",
  refresh: "M20 11a8 8 0 0 0-14-4L4 9m0-5v5h5M4 13a8 8 0 0 0 14 4l2-2m0 5v-5h-5",
  tools: "M14 7a4 4 0 0 0 5.5 4.600L11 20a2 2 0 0 1-3-3l8.500-8.500M4 5l3-2 4 4v2H9L5 5.500ZM15 15l5 5",
  upload: "M12 16V5m-4 4 4-4 4 4M5 15v5h14v-5",
  shield: "M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6ZM8.500 12l2.500 2.500 4.500-5",
  tag: "M3 12V4h8l10 10-7 7ZM8 8h.100",
  flag: "M5 21V4M5 4h12l-2.500 4L17 12H5",
  bolt: "M13 3 5 14h6l-1 7 8-11h-6Z",
  headphones: "M4 18v-5a8 8 0 0 1 16 0v5M4 14h3v6H5a1 1 0 0 1-1-1ZM20 14h-3v6h2a1 1 0 0 0 1-1Z",
  nodes: "M6 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5ZM18 3.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5ZM18 15.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5ZM8.300 11l7.400-3.800M8.300 13l7.400 3.800",
  keyboard: "M3 6h18v12H3ZM7 10h.100M11 10h.100M15 10h.100M17 10h.100M8 14h8",
  history: "M3.500 12a8.500 8.500 0 1 0 2.500-6L3.500 8.500M3.500 4v4.500H8M12 8v4.500l3 2",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The studio's mark: an open cube, in the brand's indigo. */
export { LogoMark as BrandMark } from "@/components/Logo";
