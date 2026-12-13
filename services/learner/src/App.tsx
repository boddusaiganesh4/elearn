import { BrandMark } from "./components/Icon";
import { useEffect, useRef, useState } from "react";
import { AudioProvider } from "./audio/AudioProvider";
import brand from "@brand";
import { Dialog } from "./components/Dialog";
import { getProfile, updateProfile, type Profile } from "./db/db";
import { setLang, t } from "./i18n";
import { ChapterRoute } from "./routes/Chapter";
import { Home } from "./routes/Home";
import { ChoosePassword, Login, NoClass, Reset } from "./routes/Login";
import { Privacy } from "./routes/Privacy";
import { Progress } from "./routes/Progress";
import { Review } from "./routes/Review";
import { Settings } from "./routes/Settings";
import { AppProvider, useApp } from "./state/app";
import { go, useRoute } from "./state/router";

function applyPrefs(profile: Profile): void {
  const el = document.documentElement;
  el.dataset.textSize = String(profile.prefs.textSize);
  el.dataset.contrast = profile.prefs.highContrast ? "high" : "normal";
  el.dataset.comfort = profile.prefs.comfort ? "on" : "off";
  el.dataset.line = String(profile.prefs.lineSpacing ?? 1);
  el.dataset.measure = String(profile.prefs.measure ?? 1);
  el.dataset.motion = profile.prefs.calm ? "calm" : "normal";
}

function Shell() {
  const app = useApp();
  const route = useRoute();
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);
  const account = app.profile.account;
  const signedIn = !!account && !app.profile.sessionExpired;
  const joined = signedIn && !account.mustChangePassword && !!app.profile.activeClassCode;

  useEffect(() => {
    applyPrefs(app.profile);
    document.title = brand.name;
  }, [app.profile]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    mainRef.current?.focus();
  }, [route.name, route.chapterId]);

  const open = route.name === "privacy" || route.name === "reset";
  const view = route.name === "reset" ? (
    <Reset token={route.token} />
  ) : !signedIn && !open ? (
    <Login />
  ) : signedIn && account.mustChangePassword && !open ? (
    <ChoosePassword />
  ) : !joined && !open && route.name !== "settings" ? (
    <NoClass />
  ) : route.name === "chapter" && route.chapterId ? (
    <ChapterRoute key={route.chapterId} route={route} />
  ) : route.name === "settings" ? (
    <Settings section={route.section} />
  ) : route.name === "privacy" ? (
    <Privacy />
  ) : route.name === "progress" ? (
    <Progress />
  ) : route.name === "review" ? (
    <Review />
  ) : (
    <Home />
  );

  return (
    <AudioProvider initialSpeed={app.profile.prefs.speed} onSpeed={(s) => void updateProfile({ prefs: { ...app.profile.prefs, speed: s } })}>
      <div className="shell">
      <a href="#main" className="skip" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>
        {t("nav.skip")}
      </a>
      <header className="topbar">
        <button type="button" className="brand" onClick={() => go("/")}><BrandMark />{brand.name}<em className="ai-badge" aria-hidden="true">{brand.badge}</em></button>
        <nav aria-label={t("nav.label")} className="topnav">
          {joined && <button type="button" className="nav-link" aria-current={route.name === "home" ? "page" : undefined} onClick={() => go("/")}>{t("nav.home")}</button>}
          {joined && <button type="button" className="nav-link" aria-current={route.name === "progress" ? "page" : undefined} onClick={() => go("/progress")}>{t("nav.progress")}</button>}
          {signedIn && <button type="button" className="nav-link" aria-current={route.name === "settings" ? "page" : undefined} onClick={() => go("/settings")}>{t("nav.settings")}</button>}
          <button type="button" className="nav-link" aria-current={route.name === "privacy" ? "page" : undefined} onClick={() => go("/privacy")}>{t("nav.privacy")}</button>
        </nav>
        <span className={`net ${app.online ? "on" : "off"}`} role="status">
          {app.online ? t("net.online") : `● ${t("net.offline")}`}
        </span>
      </header>
      {app.swWaiting && (
        <div className="banner" role="status">
          {t("sw.update")}{" "}
          <button type="button" className="link-btn" onClick={app.applySw}>{t("sw.reload")}</button>
        </div>
      )}
      <main id="main" ref={mainRef} tabIndex={-1} className="main">
        {view}
      </main>
      </div>
      <p className="sr-only" role="status" aria-live="polite">{app.status}</p>
      {joined && !app.profile.sharePrompted && (
        <Dialog title={t("share.prompt_title")} onClose={() => void updateProfile({ sharePrompted: true })}>
          <p>{t("share.prompt_body")}</p>
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={() => void updateProfile({ sharePrompted: true, shareProgress: true })}>{t("share.yes")}</button>
            <button type="button" className="btn ghost" onClick={() => void updateProfile({ sharePrompted: true, shareProgress: false })}>{t("share.no")}</button>
          </div>
        </Dialog>
      )}
    </AudioProvider>
  );
}

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [swWaiting, setSwWaiting] = useState(false);

  useEffect(() => {
    void getProfile().then((p) => {
      setLang(p.uiLang);
      applyPrefs(p);
      setProfile(p);
    });
    if ("serviceWorker" in navigator && import.meta.env.PROD && location.protocol.startsWith("http")) {
      navigator.serviceWorker
        .register("./sw.js")
        .then((reg) => {
          if (reg.waiting) setSwWaiting(true);
          reg.addEventListener("updatefound", () => {
            reg.installing?.addEventListener("statechange", () => {
              if (reg.waiting && navigator.serviceWorker.controller) setSwWaiting(true);
            });
          });
        })
        .catch(() => undefined);
    }
  }, []);

  if (!profile) return <p role="status" className="pad">…</p>;
  return (
    <AppProvider initial={profile} swWaiting={swWaiting}>
      <Shell />
    </AppProvider>
  );
}
