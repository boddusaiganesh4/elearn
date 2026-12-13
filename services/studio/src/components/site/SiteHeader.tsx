"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandLockup } from "@/components/Logo";
import { Icon } from "@/components/icons";
import { NAV, type NavItem } from "@/content/nav";

type Brand = { name: string; badge: string; tagline: string };

/** A nav entry with sub-links: the link goes to the page, the arrow button opens the list (disclosure pattern). */
function Dropdown({ item, current, open, onToggle, onClose }: { item: NavItem; current: boolean; open: boolean; onToggle: () => void; onClose: () => void }) {
  const id = `menu-${item.label.toLowerCase()}`;
  const button = useRef<HTMLButtonElement>(null);
  return (
    <li className="nav-drop" onKeyDown={(e) => { if (e.key === "Escape" && open) { onClose(); button.current?.focus(); } }}
      onBlur={(e) => { if (open && !e.currentTarget.contains(e.relatedTarget)) onClose(); }}>
      <button ref={button} type="button" aria-expanded={open} aria-controls={id} className={current ? "current" : undefined} onClick={onToggle}>
        {item.label} <span className="caret" aria-hidden="true" />
      </button>
      <ul id={id} hidden={!open}>
        <li><Link href={item.href} onClick={onClose}><strong>All {item.label.toLowerCase()}</strong></Link></li>
        {item.items!.map((s) => (
          <li key={s.href}><Link href={s.href} onClick={onClose}><strong>{s.label}</strong><small>{s.help}</small></Link></li>
        ))}
      </ul>
    </li>
  );
}

export function SiteHeader({ brand, signedIn }: { brand: Brand; signedIn: boolean }) {
  const path = usePathname();
  const [menu, setMenu] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const nav = useRef<HTMLElement>(null);

  // A click anywhere else closes an open list.
  useEffect(() => {
    if (!menu) return;
    const away = (e: PointerEvent) => { if (!nav.current?.contains(e.target as Node)) setMenu(null); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [menu]);

  const close = () => { setMenu(null); setDrawer(false); };

  return (
    <header className="site-top">
      <div className="site-wrap">
        <Link className="site-brand" href="/welcome" onClick={close}><BrandLockup name={brand.name} badge={brand.badge} tagline={brand.tagline} /></Link>
        <button type="button" className="site-burger" aria-expanded={drawer} aria-controls="site-nav" aria-label="Menu" onClick={() => setDrawer(!drawer)}>
          <Icon name={drawer ? "close" : "menu"} size={24} />
        </button>
        <nav ref={nav} id="site-nav" aria-label="Main" className={drawer ? "open" : undefined}>
          <ul className="site-links">
            {NAV.map((item) => item.items ? (
              <Dropdown key={item.label} item={item} current={path === item.href} open={menu === item.label}
                onToggle={() => setMenu(menu === item.label ? null : item.label)} onClose={close} />
            ) : (
              <li key={item.label}><Link href={item.href} aria-current={path === item.href ? "page" : undefined} onClick={close}>{item.label}</Link></li>
            ))}
          </ul>
          <ul className="site-actions">
            <li><Link href="/contact" aria-current={path === "/contact" ? "page" : undefined} onClick={close}>Contact Sales</Link></li>
            {signedIn ? (
              <li><Link className="site-cta" href="/">Open studio <span aria-hidden="true">→</span></Link></li>
            ) : (
              <>
                <li><Link href="/login" onClick={close}>Log In</Link></li>
                <li><Link className="site-cta" href="/register" onClick={close}>Get Started Free <span aria-hidden="true">→</span></Link></li>
              </>
            )}
          </ul>
        </nav>
      </div>
    </header>
  );
}
