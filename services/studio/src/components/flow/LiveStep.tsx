"use client";

/** The chapter is with students: who has it, sending it further and starting the next version. */
import Link from "next/link";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Art, coverVars, type Cover } from "@/components/flow/Cover";
import { ActionBar } from "@/components/flow/Frame";
import { Icon, type IconName } from "@/components/icons";
import { t, type Key } from "@/i18n";
import { countText } from "@/lib/web/groups";
import type { PublishResult } from "@/lib/service/publish";

const AFTER: [IconName, Key, Key][] = [["download", "flAfterPhone", "flAfterPhoneSub"], ["analytics", "flAfterSee", "flAfterSeeSub"], ["chat", "flAfterAsk", "flAfterAskSub"]];
const COLOURS = ["#ffd257", "#ff8b7a", "#7ee2b8", "#8fb4ff", "#d9a8ff"];

/** A short burst, only right after publishing and not for people who ask for less motion (flow.css). */
function Confetti() {
  const [bits] = useState(() => Array.from({ length: 80 }, (_, i) => ({
    left: `${Math.random() * 100}%`, background: COLOURS[i % COLOURS.length],
    "--d": `${Math.random() * 0.7}s`, "--x": `${(Math.random() - 0.5) * 220}px`, "--r": `${Math.random() * 900}deg`, "--t": `${1.8 + Math.random() * 1.4}s`,
  })));
  return <div className="fl-confetti" aria-hidden="true">{bits.map((style, i) => <i key={i} style={style as CSSProperties} />)}</div>;
}

export function LiveStep({ cover, title, version, className, delivery, published, just, seeHref, classHref, onEditAgain, more, back }: {
  cover: Cover;
  title: string;
  version: number;
  className: string;
  delivery?: { have: number; students: number };
  published: PublishResult | null;
  /** Published a moment ago on this page. */
  just: boolean;
  seeHref: string;
  classHref: string;
  /** Leave out for a reviewer. */
  onEditAgain?: () => void;
  /** Sending the same version to more classes. */
  more?: ReactNode;
  back: ReactNode;
}) {
  const also = published?.also ?? [];
  return (
    <>
      <div className="fl-flow" style={coverVars(cover)}>
        <section className="fl-party">
          {just && <Confetti />}
          <Art name={cover.art} className="fl-party-art p1" />
          <Art name={cover.art} className="fl-party-art p2" />
          <span className="fl-party-tick" aria-hidden="true"><Icon name="tick" size={46} /></span>
          <h2 role="status">{t("flLive", { title })}</h2>
          <p className="muted">
            {t("publishedVersion", { v: version })} {t("flPublishedTo", { name: [className, ...also.map((c) => c.name)].join(", ") })}
          </p>
          {!!published?.emailed && <p className="muted">{countText(published.emailed, "flEmailedOne", "flEmailed")}</p>}
          {published?.failed.map((c) => <p key={c.classCode} className="notice bad">{t("publishFailedFor", { name: c.name, detail: c.detail })}</p>)}
          {delivery && (
            <div className="fl-reach">
              <div className="fl-ring" style={{ "--p": delivery.students ? (delivery.have / delivery.students) * 100 : 0 } as CSSProperties}>
                <span><b>{delivery.have}</b>/{delivery.students}</span>
              </div>
              <div><b>{t("haveOfStudents", { have: delivery.have, students: delivery.students })}</b><small>{t("flDownloadsLater")}</small></div>
            </div>
          )}
          <ul className="fl-after">
            {AFTER.map(([icon, name, sub]) => <li key={name}><Icon name={icon} size={26} /><b>{t(name)}</b><small>{t(sub)}</small></li>)}
          </ul>
          <div className="row">
            {onEditAgain && <button type="button" className="primary fl-big" onClick={onEditAgain}><Icon name="pen" size={18} />{t("flNewVersion")}</button>}
            <Link className="btn fl-big fl-soft" href={seeHref}><Icon name="eye" size={18} />{t("seeNowLink")}</Link>
          </div>
        </section>
        {more}
      </div>
      <ActionBar back={back} next={<Link className="btn primary fl-big" href={classHref}>{t("flBackToClass")}</Link>} />
    </>
  );
}
