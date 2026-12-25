import { BrandMark, Icon } from "./components/Icon";
import { useEffect, useRef, useState } from "react";
import { AudioProvider } from "./audio/AudioProvider";
import { StudyClock } from "./components/StudyClock";
import brand from "@brand";
import { Dialog } from "./components/Dialog";
import { Footer, mainOf, MAIN_PLACES } from "./components/Footer";
import { FingerprintOffer, Unlock, useFingerprintOffer } from "./components/Fingerprint";
import { installBackButton } from "./lib/backButton";
import { isNativeApp } from "./lib/biometric";
import { getProfile, updateProfile, type Profile } from "./db/db";
import { setLang, t } from "./i18n";
import { ChapterRoute } from "./routes/Chapter";
import { Home } from "./routes/Home";
import { ChoosePassword, Login, NoClass, OAuthReturn, Reset } from "./routes/Login";
import { Privacy } from "./routes/Privacy";
import { Progress } from "./routes/Progress";
import { Review } from "./routes/Review";
import { Settings } from "./routes/Settings";
import { SubjectPage } from "./routes/Subject";
import { Subjects } from "./routes/Subjects";
import { TextbookPage } from "./routes/Textbook";
import { AppProvider, useApp } from "./state/app";
import { useReplies } from "./state/replies";
import { go, goBack, startOver, useRoute } from "./state/router";
import { useSizeClass } from "./state/hooks";
import { followSystemBars } from "./lib/systemBars";
import { watchTaps } from "./lib/motion";
import { applyTheme } from "./lib/theme";
import { VoiceBubble } from "./voice/VoiceBubble";

function applyPrefs(profile: Profile): void {
  applyTheme(profile.prefs.theme);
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
  const compact = useSizeClass() === "compact";
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);
  const account = app.profile.account;
  const signedIn = !!account && !app.profile.sessionExpired;
  const joined = signedIn && !account.mustChangePassword && !!app.profile.activeClassCode;
  const offerFingerprint = useFingerprintOffer();
  const replies = useReplies();

  useEffect(() => {
    applyPrefs(app.profile);
  }, [app.profile]);

  // Android's Back button needs the app to handle it (see lib/backButton.ts); a ref keeps one listener across lock changes.
  const lockedRef = useRef(app.locked);
  lockedRef.current = app.locked;
  useEffect(() => installBackButton(() => lockedRef.current), []);
  useEffect(() => followSystemBars(), []);
  useEffect(() => watchTaps(), []);
  // Signed in or out by hand: the pages from before cannot be reached by going back. (Not when a session ran out: the
  // student signs in again and stays on the page.)
  const had = useRef(!!account);
  useEffect(() => {
    if (had.current === !!account) return;
    had.current = !!account;
    if (!account) startOver("/login");
    else if (route.name === "login") startOver("/");
  }, [!!account]); // eslint-disable-line react-hooks/exhaustive-deps
  // Short confirmations ("Link copied") are shown for a few seconds; the same line is what screen readers hear.
  const [toast, setToast] = useState(false);
  useEffect(() => {
    if (!app.status) return setToast(false);
    setToast(true);
    const timer = window.setTimeout(() => setToast(false), 4500);
    return () => window.clearTimeout(timer);
  }, [app.status]);

  const library = route.name === "subject" || route.name === "book";
  const pageName = route.name === "chapter" ? app.packs.find((p) => p.chapterId === route.chapterId)?.manifest.title : route.name === "home" || route.name === "reset" || route.name === "login" ? undefined : route.name === "review" ? t("review.title") : library ? (app.classes.find((c) => c.classCode === route.classCode)?.index.subject ?? t("home.my_classes")) : t(`nav.${route.name}`);
  useEffect(() => {
    document.title = route.name === "reset" || route.name === "login" ? `${t("login.title")} · ${brand.name}` : pageName ? `${pageName} · ${brand.name}` : brand.name;
  }, [pageName, route.name, app.profile.uiLang]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    mainRef.current?.focus({ preventScroll: true });
  }, [route.name, route.chapterId, route.classKey, route.classCode, route.bookId]);

  const open = route.name === "privacy" || route.name === "reset" || route.name === "oauth";
  // The sign-in screens have their own top row (online status and language), so the app bar stays out of the way.
  // On a phone every page but Home has its own title row.
  const bare = (!signedIn && !open) || route.name === "oauth" || (compact && joined && route.name !== "home" && route.name !== "privacy");
  // Pages for one task fill the phone: no footer, and the voice bubble is small in the top corner.
  const task = route.name === "review" || (route.name === "chapter" && !!route.tool);
  const inChapter = route.name === "chapter" && app.packs.some((p) => p.chapterId === route.chapterId);
  const view = route.name === "reset" ? (
    <Reset token={route.token} />
  ) : route.name === "oauth" ? (
    <OAuthReturn query={route.query} />
  ) : !signedIn && !open ? (
    <Login />
  ) : signedIn && account.mustChangePassword && !open ? (
    <ChoosePassword />
  ) : !joined && !open && route.name !== "settings" ? (
    <NoClass />
  ) : route.name === "chapter" && route.chapterId ? (
    <ChapterRoute key={route.chapterId} route={route} />
  ) : route.name === "subjects" ? (
    <Subjects classKey={route.classKey} />
  ) : route.name === "subject" && route.classCode ? (
    <SubjectPage key={route.classCode} classCode={route.classCode} />
  ) : route.name === "book" && route.classCode && route.bookId ? (
    <TextbookPage key={`${route.classCode}/${route.bookId}`} classCode={route.classCode} bookId={route.bookId} />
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

  // Locked: nothing else of the app is reachable until the fingerprint (or a password sign-in) opens it.
  if (app.locked) {
    return (
      <div className="shell">
        <main id="main" tabIndex={-1} className="main"><Unlock /></main>
      </div>
    );
  }

  return (
    <AudioProvider initialSpeed={app.profile.prefs.speed} onSpeed={(s) => void updateProfile({ prefs: { ...app.profile.prefs, speed: s } })}>
      <div className="shell">
      <a href="#main" className="skip" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>
        {t("nav.skip")}
      </a>
      {!bare && (
      <header className="topbar">
        {route.name === "privacy" && <button type="button" className="icon-btn ghost back-btn" onClick={goBack} aria-label={t("common.back")}><Icon name="back" /></button>}
        <button type="button" className="brand" onClick={() => go("/")}><BrandMark />{brand.name}<em className="ai-badge" aria-hidden="true">{brand.badge}</em></button>
        <nav aria-label={t("nav.label")} className="topnav">
          {MAIN_PLACES.filter((p) => joined || (signedIn && p.id === "settings")).map((p) => (
            <button key={p.id} type="button" className="nav-link" aria-current={mainOf(route) === p.id ? "page" : undefined} onClick={() => go(p.to)}>{t(p.label)}</button>
          ))}
          {!signedIn && <button type="button" className="nav-link" aria-current={route.name === "privacy" ? "page" : undefined} onClick={() => go("/privacy")}>{t("nav.privacy")}</button>}
        </nav>
        <span className={app.online ? "sr-only" : "net off"} role="status">
          {app.online ? "" : `● ${t("net.offline")}`}
        </span>
        {joined && (
          <button type="button" className="icon-btn ghost bell" onClick={() => go(replies.to)} aria-label={replies.unseen ? t("nav.replies_new", { n: replies.unseen }) : t("nav.replies")}>
            <Icon name="bell" size={22} />
            {replies.unseen > 0 && <span className="bell-dot" aria-hidden="true">{replies.unseen}</span>}
          </button>
        )}
      </header>
      )}
      {app.swWaiting && (
        <div className="banner" role="status">
          {t("sw.update")}{" "}
          <button type="button" className="link-btn" onClick={app.applySw}>{t("sw.reload")}</button>
        </div>
      )}
      <main id="main" ref={mainRef} tabIndex={-1} className="main">
        {view}
      </main>
      <StudyClock studying={joined && (route.name === "chapter" || route.name === "review")} />
      {joined && compact && !task && <Footer route={inChapter ? route : { ...route, name: route.name === "chapter" ? "home" : route.name }} unseen={replies.unseen} />}
      </div>
      <p className={toast ? "toast" : "sr-only"} role="status" aria-live="polite">{app.status}</p>
      {joined && <VoiceBubble key={account.userId} settled={!offerFingerprint && app.profile.sharePrompted} />}
      {offerFingerprint && <FingerprintOffer />}
      {joined && !offerFingerprint && !app.profile.sharePrompted && (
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
    // In the Android app the app files come inside the APK and update with it, so no service worker there.
    if ("serviceWorker" in navigator && import.meta.env.PROD && location.protocol.startsWith("http") && !isNativeApp()) {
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
