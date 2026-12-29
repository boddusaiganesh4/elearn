"use client";

/** Packing the approved chapter: audio, the tutor's search and one download that works offline. */
import type { CSSProperties, ReactNode } from "react";
import { Art, coverVars, type Cover } from "@/components/flow/Cover";
import { ActionBar } from "@/components/flow/Frame";
import { Icon } from "@/components/icons";
import { fmtTime } from "@/components/common";
import { t, type Key } from "@/i18n";
import type { JobView } from "@/lib/types";

/** The build job's stages, in order (services/pipeline/app/jobs/build_job.py). */
const PARTS: [string, Key, Key][] = [["audio", "flAudio", "flAudioSub"], ["embed", "flSearchData", "flSearchDataSub"], ["package", "flPack", "flPackSub"]];

export function BuildStep({ cover, built, building, failed, job, approvedBy, notes, canBuild, busy, onBuild, onPreview, back }: {
  cover: Cover;
  built: boolean;
  building: boolean;
  /** The last build did not finish: offered again. */
  failed: boolean;
  job?: JobView;
  approvedBy?: string;
  /** What goes in the pack and what is left out. */
  notes: string[];
  canBuild: boolean;
  busy: boolean;
  onBuild: () => void;
  onPreview: () => void;
  back: ReactNode;
}) {
  const at = PARTS.findIndex(([stage]) => stage === job?.stage);
  const state = (i: number) => (built ? "ok" : !building ? "waiting" : i < at ? "ok" : i === Math.max(0, at) ? "working" : "waiting");
  const percent = job?.percent ?? 0;
  return (
    <>
      <div className={`fl-flow fl-build ${building ? "going" : built ? "built" : "idle"}`} style={coverVars(cover)}>
        <section className="fl-forge">
          <div className="fl-parcel" aria-hidden="true">
            <span className="fly f1" lang="hi">हि</span><span className="fly f2"><Icon name="headphones" /></span><span className="fly f3" lang="te">తె</span>
            <span className="fly f4"><Icon name="bolt" /></span><span className="fly f5" lang="kn">ಕ</span><span className="fly f6"><Icon name="help" /></span>
            <div className="crate"><div className="lid" /><div className="box"><Art name={cover.art} /></div>{built && <span className="seal"><Icon name="tick" size={26} /></span>}</div>
          </div>
          <h2 role="status">{built ? t("flBuilt") : building ? t("buildingTitle") : approvedBy ? t("approvedTitle", { name: approvedBy }) : t("flBuild")}</h2>
          <p>{built ? t("flBuiltHelp") : t("buildHelp")}</p>
          {building && (
            <>
              <div className="fl-forge-bar" role="progressbar" aria-label={t("buildingTitle")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                <span style={{ width: `${percent}%` }} />
              </div>
              <small>{job?.status === "queued" ? t("pipeQueued") : `${percent}%`}</small>
              {job?.status === "paused_quota" && <p className="notice">{t("pausedQuota", { time: fmtTime(job.resumesAt) })}</p>}
            </>
          )}
        </section>
        <ul className="fl-forge-steps">
          {PARTS.map(([stage, title, sub], i) => (
            <li key={stage} className={state(i)} style={{ "--i": i } as CSSProperties}>
              <Icon name={stage === "audio" ? "headphones" : stage === "embed" ? "search" : "download"} size={30} />
              <b>{t(title)}</b>
              <small>{t(sub)}</small>
              {state(i) === "ok" && <em aria-hidden="true"><Icon name="tick" size={14} /></em>}
              <span className="sr-only">: {state(i) === "ok" ? t("checkDone") : state(i) === "working" ? t("pipeNow") : t("checkTodo")}</span>
            </li>
          ))}
        </ul>
        {notes.length > 0 && <ul className="fl-notes">{notes.map((note) => <li key={note}>{note}</li>)}</ul>}
      </div>

      <ActionBar back={back} next={built
        ? <button type="button" className="primary fl-big fl-shine" onClick={onPreview}><Icon name="eye" size={18} />{t("flTryIt")}</button>
        : canBuild ? <button type="button" className="primary fl-big fl-shine" disabled={busy || building} onClick={onBuild}><Icon name="tools" size={18} />{building ? t("flBuilding") : failed ? t("flBuildAgain") : t("buildButton")}</button>
        : undefined}>
        {building ? t("flLeave") : null}
      </ActionBar>
    </>
  );
}
