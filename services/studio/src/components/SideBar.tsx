"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { t } from "@/i18n";
import { BrandMark, Icon, type IconName } from "@/components/icons";
import { Help } from "@/components/TopbarTools";
import { Avatar, MenuButton } from "@/components/ui";
import { useNewThings } from "@/components/NewThings";
import type { Me } from "@/lib/web/me";
import { useOverview } from "@/lib/web/overview";
import { groupClasses, groupHref, groupName } from "@/lib/web/groups";
import { classTone } from "@/lib/web/classTheme";

export type Brand = { name: string; badge: string; tagline: string };

/** Classes listed under "Classes" before the rest are left to the Classes page. */
const KIDS = 6;

type Item = { href: string; label: string; icon: IconName; current: boolean; badge?: number };

/** The side bar: the same on every signed-in page, folded to icons where the page needs the room. */
export function SideBar({ brand, me, mini, onFold, onGo, onSignOut }: {
  brand: Brand;
  me: Me | null;
  mini: boolean;
  /** Not given where the bar cannot be folded or opened: the chapter screens and the phone drawer. */
  onFold?: () => void;
  onGo?: () => void;
  onSignOut: () => void;
}) {
  const path = usePathname();
  const { data } = useOverview();
  const scroll = useRef<HTMLDivElement>(null);
  const glide = useRef<HTMLElement>(null);

  const admin = me?.role === "admin";
  const classes = data?.classes ?? [];
  const groups = groupClasses(classes);
  const under = (code: string) => path === `/classes/${code}` || path.startsWith(`/classes/${code}/`);
  const questions = (data?.waitingQuestions ?? []).reduce((n, q) => n + q.count, 0);

  const sections: { title: string; items: Item[] }[] = [
    { title: "", items: [
      { href: "/dashboard", label: t("navDashboard"), icon: "navHome", current: path.startsWith("/dashboard") },
      { href: "/", label: t("navClasses"), icon: "navClasses", current: path === "/" || path.startsWith("/class") },
      { href: "/messages", label: t("navMessages"), icon: "chat", current: path.startsWith("/messages"), badge: questions },
    ] },
    { title: t("navFollowUp"), items: [{ href: "/analytics", label: t("navAnalytics"), icon: "navInsights", current: path.startsWith("/analytics") }] },
    { title: t("navLibrary"), items: [
      { href: "/commons", label: t("navCommons"), icon: "navWords", current: path.startsWith("/commons") },
      { href: "/resources", label: t("navResources"), icon: "navPrint", current: path.startsWith("/resources") },
    ] },
    ...(admin ? [{ title: t("navSchoolAdmin"), items: [
      { href: "/admin", label: t("navAdmin"), icon: "navPeople" as IconName, current: path === "/admin", badge: data?.pendingAccounts },
      { href: "/admin/messages", label: t("navSiteMessages"), icon: "mail" as IconName, current: path.startsWith("/admin/messages"), badge: data?.newMessages },
    ] }] : []),
  ];

  // The highlight slides to the open page. Measured after every render: the list grows as the classes arrive.
  useLayoutEffect(() => {
    const box = scroll.current;
    const mark = glide.current;
    if (!box || !mark) return;
    const on = box.querySelector<HTMLElement>(".sb-item[aria-current='page']");
    mark.style.opacity = on ? "1" : "0";
    if (!on) return;
    mark.style.translate = `0 ${on.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop}px`;
    mark.style.height = `${on.offsetHeight}px`;
  });

  const link = (x: Item) => (
    <Link className="sb-item" href={x.href} aria-current={x.current ? "page" : undefined} title={mini ? x.label : undefined} onClick={onGo}>
      <Icon name={x.icon} />
      <span>{x.label}</span>
      {!!x.badge && <em>{x.badge > 99 ? "99+" : x.badge}</em>}
    </Link>
  );

  const make = useNewThings(onGo);
  const newClass = { label: t("newClass"), onSelect: make.newClass };
  const newItems = make.nowhere ? [newClass] : [
    { label: t("newAddChapter"), onSelect: make.addChapter },
    newClass,
    { label: t("newAddStudents"), onSelect: make.addStudents },
  ];

  return (
    <div className={`sb${mini ? " mini" : ""}`}>
      <div className="sb-top">
        <Link className="sb-brand" href="/" onClick={onGo} aria-label={`${brand.name} ${brand.badge}`}>
          <BrandMark />
          <span lang="en">{brand.name} <small>{brand.badge}</small></span>
        </Link>
        {onFold && (
          <button type="button" className="sb-fold" aria-label={t(mini ? "sideOpen" : "sideFold")} title={t(mini ? "sideOpen" : "sideFold")} onClick={onFold}>
            <Icon name={mini ? "unfold" : "fold"} />
          </button>
        )}
      </div>

      {make.canCreate && (
        <MenuButton label={t("sideNew")} className="sb-new" items={newItems}>
          <Icon name="plus" />
          <span>{t("sideNew")}</span>
        </MenuButton>
      )}

      <nav className="sb-nav" aria-label={t("navMain")}>
        <div className="sb-scroll" ref={scroll}>
          <i className="sb-glide" ref={glide} aria-hidden="true" />
          {sections.map((s) => (
            <div key={s.title}>
              {s.title && <p className="sb-label">{s.title}</p>}
              <ul>
                {s.items.map((x) => (
                  <li key={x.href}>
                    {link(x)}
                    {x.href === "/" && groups.length > 0 && (
                      <ul className="sb-kids">
                        {groups.slice(0, KIDS).map((g) => (
                          <li key={g.key}>
                            <Link className={`tone-${classTone(g.subjects[0])}`} href={groupHref(g)} onClick={onGo}
                              aria-current={path === groupHref(g) || g.subjects.some((c) => under(c.classCode)) ? "page" : undefined}>
                              <i aria-hidden="true" />{groupName(g)}
                            </Link>
                          </li>
                        ))}
                        {groups.length > KIDS && <li><Link className="sb-more" href="/" onClick={onGo}>{t("moreClasses", { n: groups.length - KIDS })}</Link></li>}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <ul className="sb-bottom">
          <li>{link({ href: "/settings", label: t("navSettings"), icon: "navGear", current: path.startsWith("/settings") })}</li>
          <li><Help /></li>
        </ul>
      </nav>

      {me && (
        <div className="sb-me">
          <span className="sb-face" title={`${me.name} · ${me.email}`}><Avatar name={me.name} size={36} /></span>
          <span className="sb-who"><b>{me.name}</b><small>{t(`role_${me.role}`)}</small></span>
          <button type="button" aria-label={t("signOut")} title={t("signOut")} onClick={onSignOut}><Icon name="signOut" size={18} /></button>
        </div>
      )}

      {make.dialog}
    </div>
  );
}
