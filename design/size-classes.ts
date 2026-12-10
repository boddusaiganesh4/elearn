/**
 * Window size classes shared by the learner app and the studio (plan section 3b.1). Widths in CSS px.
 * Compact and medium and expanded follow Android/Material; large and extra-large are working values.
 * Keep these numbers in sync with the media queries in each app's stylesheet.
 */
export const SIZE_CLASSES = ["compact", "medium", "expanded", "large", "xlarge"] as const;
export type SizeClass = (typeof SIZE_CLASSES)[number];

export const BREAKPOINTS: Record<Exclude<SizeClass, "compact">, number> = {
  medium: 600,
  expanded: 840,
  large: 1200,
  xlarge: 1600,
};

/** Below this height (e.g. a phone in landscape) bottom bars give way to a side rail. */
export const COMPACT_HEIGHT = 480;

export function sizeClassFor(width: number): SizeClass {
  if (width >= BREAKPOINTS.xlarge) return "xlarge";
  if (width >= BREAKPOINTS.large) return "large";
  if (width >= BREAKPOINTS.expanded) return "expanded";
  if (width >= BREAKPOINTS.medium) return "medium";
  return "compact";
}

/** Media query strings, for matchMedia (never use resize listeners for this). */
export const MEDIA: Record<SizeClass, string> = {
  compact: `(max-width: ${BREAKPOINTS.medium - 0.02}px)`,
  medium: `(min-width: ${BREAKPOINTS.medium}px) and (max-width: ${BREAKPOINTS.expanded - 0.02}px)`,
  expanded: `(min-width: ${BREAKPOINTS.expanded}px) and (max-width: ${BREAKPOINTS.large - 0.02}px)`,
  large: `(min-width: ${BREAKPOINTS.large}px) and (max-width: ${BREAKPOINTS.xlarge - 0.02}px)`,
  xlarge: `(min-width: ${BREAKPOINTS.xlarge}px)`,
};

export const atLeast = (current: SizeClass, wanted: SizeClass): boolean =>
  SIZE_CLASSES.indexOf(current) >= SIZE_CLASSES.indexOf(wanted);
