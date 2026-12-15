import { cookies } from "next/headers";
import Link from "next/link";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/latin-800.css";
import "./site.css";
import { BrandLockup } from "@/components/Logo";
import { SiteHeader } from "@/components/site/SiteHeader";
import { NAV } from "@/content/nav";
import { SESSION_COOKIE } from "@/lib/auth/cookie";
import { BRAND } from "@/lib/brand";

/** The frame of the public pages: the navigation bar, the page, the footer. */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const signedIn = (await cookies()).has(SESSION_COOKIE);
  return (
    <div className="site">
      <SiteHeader brand={BRAND} signedIn={signedIn} />
      <main id="main" tabIndex={-1}>{children}</main>
      <footer className="site-foot">
        <div className="site-wrap">
          <div>
            <Link className="site-brand" href="/welcome"><BrandLockup name={BRAND.name} badge={BRAND.badge} tagline={BRAND.tagline} size={36} /></Link>
            <p>A chapter in your students&apos; language, then in English. Checked by a teacher, usable offline.</p>
          </div>
          {NAV.filter((n) => n.items).map((n) => (
            <nav key={n.label} aria-label={n.label}>
              <h2>{n.label}</h2>
              <ul>{n.items!.map((s) => <li key={s.href}><Link href={s.href}>{s.label}</Link></li>)}</ul>
            </nav>
          ))}
          <nav aria-label="More">
            <h2>More</h2>
            <ul>
              {NAV.filter((n) => !n.items).map((n) => <li key={n.href}><Link href={n.href}>{n.label}</Link></li>)}
              <li><Link href="/contact">Contact us</Link></li>
              <li><Link href="/delete-account">Delete your account</Link></li>
              <li><Link href="/login">Log in</Link></li>
            </ul>
          </nav>
        </div>
      </footer>
    </div>
  );
}
