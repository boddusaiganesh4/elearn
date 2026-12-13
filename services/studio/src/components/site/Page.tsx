import Link from "next/link";

export function PageHero({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="page-hero">
      <div className="site-wrap">
        <h1>{title}</h1>
        <p>{children}</p>
      </div>
    </div>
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
