"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { t } from "@/i18n";
import { Icon } from "@/components/icons";
import { Modal } from "@/components/ui";
import { classRoleOf, useMe } from "@/lib/web/me";
import { useOverview } from "@/lib/web/overview";
import { groupClasses, groupHref, groupName } from "@/lib/web/groups";

type Pick = { label: string; detail: string; href: string };

/**
 * Starting something new, from the side bar or Home. Each goes straight to the right page's own form when there is only
 * one place it can go, and asks which class otherwise. `dialog` must be rendered by whoever uses this.
 */
export function useNewThings(onGo?: () => void) {
  const me = useMe();
  const router = useRouter();
  const { data } = useOverview();
  const [picking, setPicking] = useState<{ title: string; list: Pick[] } | null>(null);

  const canCreate = !!me && me.role !== "reviewer" && me.role !== "student" && me.approved !== false;
  const classes = data?.classes ?? [];
  const teaches = classes.filter((c) => classRoleOf(me, c.classCode) === "teacher").sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  const go = (href: string) => {
    setPicking(null);
    router.push(href);
    onGo?.();
  };
  const choose = (title: string, list: Pick[]) => {
    if (list.length === 1) go(list[0].href);
    else if (list.length === 0) go("/?new=1");
    else setPicking({ title, list });
  };

  return {
    canCreate,
    /** No class to add anything to yet: the only thing to start is a class. */
    nowhere: !!data && teaches.length === 0,
    addChapter: () => choose(t("newAddChapter"), teaches.map((c) => ({ label: c.name, detail: c.subject, href: `/classes/${c.classCode}?add=1` }))),
    newClass: () => go("/?new=1"),
    addStudents: () => choose(t("newAddStudents"), groupClasses(teaches).map((g) => ({
      label: groupName(g), detail: g.subjects.map((c) => c.subject).join(", "),
      href: g.section ? `${groupHref(g)}?tab=students&add=1` : `${groupHref(g)}/members?add=1`,
    }))),
    dialog: picking && (
      <Modal open size="sm" title={picking.title} description={t("whichClass")} onClose={() => setPicking(null)}>
        <ul className="sb-picks">
          {picking.list.map((p) => (
            <li key={p.href}>
              <Link href={p.href} onClick={() => { setPicking(null); onGo?.(); }}>
                <span><strong>{p.label}</strong><small>{p.detail}</small></span>
                <Icon name="arrow" size={18} />
              </Link>
            </li>
          ))}
        </ul>
      </Modal>
    ),
  };
}
