import Link from "next/link";
import type { CSSProperties } from "react";
import { Art } from "@/components/flow/Cover";
import { coverFrom } from "../../../../../design/covers";

/** A cover's colours and drawing. Read from design/covers here because these pages are drawn on the server. */
export function tint(id: string) {
  const c = coverFrom(id) ?? coverFrom("science/flask/0")!;
  return { art: c.art, style: { "--cv-sky": c.sky, "--cv-sea": c.sea, "--cv-glow": c.glow } as CSSProperties };
}

export function PageHero({ title, cover = "science/flask/0", children }: { title: string; cover?: string; children: React.ReactNode }) {
  const c = tint(cover);
  return (
    <div className="page-hero" style={c.style}>
      <Art name={c.art} className="page-art" />
      <div className="site-wrap">
        <h1>{title}</h1>
        <p>{children}</p>
      </div>
    </div>
  );
}

/** One thing the product does: its drawing on one side, what it does on the other. */
export function FeatureRow({ id, title, text, points, cover, flip }: { id: string; title: string; text: string; points: string[]; cover: string; flip: boolean }) {
  const c = tint(cover);
  return (
    <section id={id} className={flip ? "feature-row block flip" : "feature-row block"} style={c.style} aria-labelledby={`${id}-h`}>
      <div className="feature-art"><Art name={c.art} /></div>
      <div className="feature-text">
        <h2 id={`${id}-h`}>{title}</h2>
        <p>{text}</p>
        <ul>{points.map((p) => <li key={p}>{p}</li>)}</ul>
      </div>
    </section>
  );
}

export function CtaBand({ title, text, href = "/register", label = "Get started free" }: { title: string; text: string; href?: string; label?: string }) {
  return (
    <div className="cta-band">
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      <Link className="btn2" href={href}>{label}</Link>
    </div>
  );
}
