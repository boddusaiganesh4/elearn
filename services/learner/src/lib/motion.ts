/**
 * Movement between the app's pages (UI-OVERHAUL-PLAN.md 3.5). Every movement answers a question: where did this come from,
 * where does Back go?
 *   - A card opens into its page, and Back folds the page into the card again.
 *   - A drawing that is on both pages travels from one place to the other.
 *   - Tabs slide a little to the side they lie on. The footer and the voice bubble stay where they are.
 * The browser's own View Transitions do the work. A phone without them, calm mode and "remove animations" change pages at
 * once. It also keeps how far each page was scrolled, because a folded page must find its card where it was.
 */
export type Way = "in" | "back" | "tab" | "swap";

interface Box {
  top: number;
  left: number;
  right: number;
  bottom: number;
  round: string;
  /** The name of the drawing on the card. */
  share?: string;
}
interface Transition {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition: () => void;
}

const GLIDE = "cubic-bezier(.2,0,0,1)";
const SOFT = "cubic-bezier(.2,.9,.25,1)";
const PLACES = [".tab-home", ".tab-subjects", ".tab-learn", ".tab-read", ".tab-progress", ".tab-ask", ".tab-you"];

const calm = (): boolean => document.documentElement.dataset.motion === "calm" || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const root = () => document.documentElement;

let tapped: (Box & { at: number }) | null = null;
/** The card each page was opened from, by the page the card is on. */
const cards = new Map<string, Box>();
const tops = new Map<string, number>();
let running: Transition | null = null;

const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return {
    top: r.top, left: r.left, right: window.innerWidth - r.right, bottom: window.innerHeight - r.bottom,
    round: getComputedStyle(el).borderTopLeftRadius || "22px", share: el.querySelector<HTMLElement>("[data-share]")?.dataset.share,
  };
};
const inset = (b: Box): string => `inset(${[b.top, b.right, b.bottom, b.left].map((v) => `${Math.max(0, v).toFixed(1)}px`).join(" ")} round ${b.round})`;
const FULL = "inset(0px 0px 0px 0px round 0px)";

/** What scrolls: the page on a phone, the area under the top bar on wider screens. */
const scroller = (): Element => {
  const main = document.getElementById("main");
  return main && getComputedStyle(main).overflowY === "auto" ? main : (document.scrollingElement ?? root());
};
/** A page read from the phone's storage grows for a moment, so a place further down is tried again until it is there. */
function scrollTo(top: number): void {
  const el = scroller();
  el.scrollTop = top;
  let tries = 40;
  const again = () => {
    if (Math.abs(el.scrollTop - top) < 2 || !tries--) return stop();
    el.scrollTop = top;
    requestAnimationFrame(again);
  };
  const stop = () => {
    tries = 0;
    window.removeEventListener("pointerdown", stop);
    window.removeEventListener("wheel", stop);
  };
  if (!top) return;
  window.addEventListener("pointerdown", stop, { passive: true });
  window.addEventListener("wheel", stop, { passive: true });
  requestAnimationFrame(again);
}

/** The drawing with this name that can be seen, and only inside `near` if there is one there. */
const drawing = (share: string | undefined, near?: Box): HTMLElement | undefined => {
  if (!share) return undefined;
  const all = [...document.querySelectorAll<HTMLElement>("#main [data-share]")].filter((el) => {
    const r = el.getBoundingClientRect();
    return el.dataset.share === share && r.width > 8 && r.bottom > 0 && r.top < window.innerHeight;
  });
  return all.find((el) => near && el.getBoundingClientRect().top >= near.top - 2 && el.getBoundingClientRect().bottom <= window.innerHeight - near.bottom + 2) ?? all[0];
};
const name = (el: HTMLElement | undefined, on: boolean): void => {
  if (el) el.style.viewTransitionName = on ? "drawing" : "";
};

function play(pseudo: "old" | "new", frames: Keyframe[], duration: number, easing = GLIDE, more: KeyframeAnimationOptions = {}): void {
  root().animate(frames, { duration, easing, fill: "both", pseudoElement: `::view-transition-${pseudo}(root)`, ...more });
}

/** When the page has stopped moving: what is drawn over a travelling drawing before that would make it jump. */
export const settled = (): Promise<unknown> => Promise.resolve(running?.finished).catch(() => undefined);

const place = (): number => PLACES.findIndex((x) => document.querySelector(`${x}[aria-current="page"]`));

export function changePage({ way, from, to, scroll, draw, drawNow }: { way: Way; from: string; to: string; scroll: boolean; draw: () => void; drawNow: () => void }): void {
  if (history.scrollRestoration !== "manual") history.scrollRestoration = "manual";
  if (scroll) tops.set(from, scroller().scrollTop);
  const settle = () => {
    if (scroll) scrollTo(way === "back" ? (tops.get(to) ?? 0) : 0);
  };

  const card = way === "in" ? (tapped && performance.now() - tapped.at < 700 ? tapped : undefined) : way === "back" ? cards.get(to) : undefined;
  tapped = null;
  if (way === "in") {
    if (card) cards.set(from, card);
    else cards.delete(from);
  }

  const doc = document as Document & { startViewTransition?: (update: () => void) => Transition };
  if (way === "swap" || !doc.startViewTransition || calm() || document.hidden || document.querySelector(".voice.on")) {
    draw();
    requestAnimationFrame(settle);
    return;
  }

  const was = place();
  const old = drawing(card?.share, way === "in" ? card : undefined);
  let fresh: HTMLElement | undefined;
  name(old, true);
  root().dataset.move = way;
  const move = doc.startViewTransition(() => {
    name(old, false);
    drawNow();
    settle();
    fresh = old && drawing(card?.share, way === "back" ? card : undefined);
    name(fresh, true);
  });
  running = move;
  move.ready
    .then(() => {
      if (way === "tab") {
        // The old page goes a little to one side, the new one comes from the other.
        const side = Math.sign(place() - was) || 1;
        play("old", [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(${side * -26}px)` }], 100, "linear");
        play("new", [{ opacity: 0, transform: `translateX(${side * 34}px)` }, { opacity: 1, transform: "none" }], 260, SOFT, { delay: 80 });
      } else if (way === "in" && card) {
        play("new", [{ clipPath: inset(card), opacity: 0 }, { opacity: 1, offset: 0.3 }, { clipPath: FULL, opacity: 1 }], 440);
        play("old", [{ transform: "none", opacity: 1 }, { transform: "scale(.95)", opacity: 0.6 }], 440);
      } else if (card) {
        play("new", [{ transform: "scale(.95)" }, { transform: "none" }], 380);
        play("old", [{ clipPath: FULL, opacity: 1 }, { opacity: 1, offset: 0.86 }, { clipPath: inset(card), opacity: 0 }], 380);
      } else {
        const side = way === "in" ? 1 : -1;
        play("new", [{ transform: `translateX(${side > 0 ? 100 : -26}%)` }, { transform: "none" }], 380);
        play("old", [{ transform: "none" }, { transform: `translateX(${side > 0 ? -26 : 100}%)` }], 380);
      }
    })
    .catch(() => undefined);
  void move.finished
    .catch(() => undefined)
    .then(() => {
      name(fresh, false);
      if (running !== move) return;
      running = null;
      delete root().dataset.move;
    });
}

/** Call once. Remembers what was tapped, and lets a tap during a movement end the movement and count. */
export function watchTaps(): () => void {
  let ended = false;
  const down = () => {
    ended = !!running;
    running?.skipTransition();
  };
  const click = (e: MouseEvent) => {
    const el = e.target as Element;
    // While pages move the screen is a picture, so the tap lands on the page itself instead of the button.
    if (ended && e.isTrusted && el === root()) {
      ended = false;
      document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("button, a, input, [role=button]")?.click();
      return;
    }
    const card = el.closest?.("[data-grow], .card, .tile, .pref-row, button");
    tapped = null;
    if (!card || card.closest(".footbar, .topbar, .chapter-bar, .over, [role=dialog]")) return;
    const r = card.getBoundingClientRect();
    if (r.width > 100 && r.height > 48) tapped = { ...boxOf(card), at: performance.now() };
  };
  // A reload starts where it was: the browser keeps that place, if it may.
  const leave = () => {
    history.scrollRestoration = "auto";
  };
  document.addEventListener("pointerdown", down, true);
  document.addEventListener("click", click, true);
  window.addEventListener("pagehide", leave);
  return () => {
    document.removeEventListener("pointerdown", down, true);
    document.removeEventListener("click", click, true);
    window.removeEventListener("pagehide", leave);
  };
}
