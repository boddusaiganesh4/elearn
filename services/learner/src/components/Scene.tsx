/** The drawings of a subject, small on a cover or large in a scene. Decoration: a screen reader never meets them. */
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { art, lookStyle, themeOf, type ArtName, type Cover } from "../lib/look";

/** The globe has a cut-out with an id, which must be its own each time it is drawn. */
function useDrawing(name: ArtName): { __html: string } {
  const id = useId();
  return { __html: art(name).replaceAll("v-globe", `globe${id}`) };
}

/** A small picture: a chapter's cover, or without one the drawing of its subject on the subject's colour. */
export function Thumb({ subject, cover, big, share }: { subject: string; cover?: Cover; big?: boolean; /** The same on two pages: the drawing travels between them (lib/motion.ts). */ share?: string }) {
  const drawing = useDrawing(cover?.art ?? themeOf(subject).art);
  return <span className={`thumb look${big ? " big" : ""}`} style={lookStyle(subject, cover)} aria-hidden="true" data-share={share} dangerouslySetInnerHTML={drawing} />;
}

const BACK = "M0 30Q150 2 300 30T600 30T900 30T1200 30V60H0z";
const FRONT = "M0 30Q150 56 300 30T600 30T900 30T1200 30V60H0z";
const Wave = ({ back }: { back?: boolean }) => (
  <svg className={back ? "wave back" : "wave"} viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d={back ? BACK : FRONT} /></svg>
);

/** True while the element cannot be seen: scrolled away, or the app is in the background. */
function useUnseen(ref: React.RefObject<HTMLElement | null>): boolean {
  const [away, setAway] = useState(false);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const show = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", show);
    const watch = typeof IntersectionObserver === "undefined" ? undefined : new IntersectionObserver(([e]) => setAway(!e.isIntersecting));
    if (ref.current) watch?.observe(ref.current);
    return () => {
      document.removeEventListener("visibilitychange", show);
      watch?.disconnect();
    };
  }, [ref]);
  return away || hidden;
}

/**
 * The top of a page: a sky with words beside a drawing, and the sea with what to do next. Without a sea, the page itself is
 * the water. `subject` gives the colours and the drawing; leave it out for the app's own pages. A chapter's `cover` wins.
 */
export function Scene({ subject = "", cover, name, share, sea, className = "", style, children }: { subject?: string; cover?: Cover; name?: ArtName; /** As on Thumb. */ share?: string; sea?: ReactNode; className?: string; style?: CSSProperties; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const still = useUnseen(ref);
  const drawing = useDrawing(cover?.art ?? name ?? themeOf(subject).art);
  return (
    <section ref={ref} className={`scene look${sea ? " has-sea" : ""} ${className}`} style={{ ...lookStyle(subject, cover), ...style }} data-still={still || undefined}>
      <div className="sc-sky">
        <i className="sc-sun" />
        <Wave back />
        <div className="sc-words">{children}</div>
        <span className="sc-art art" aria-hidden="true" data-share={share} dangerouslySetInnerHTML={drawing} />
        <Wave />
      </div>
      {sea && <div className="sc-sea">{sea}</div>}
    </section>
  );
}
