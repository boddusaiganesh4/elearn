/**
 * The bar on top of a scene. It is see-through at first, takes the scene's colour once the scene moves under it, and is a
 * solid bar when the scene has gone. On wider screens the app's own bar is above the page, so this one stays in the scene.
 */
import { useEffect, useState, type ReactNode } from "react";
import { t } from "../i18n";
import { lookStyle, type Cover } from "../lib/look";
import { overScene } from "../lib/systemBars";
import { useApp } from "../state/app";
import { goBack } from "../state/router";
import { Icon } from "./Icon";

type Place = "top" | "moved" | "past";

/** Where the scene is under the top of a phone's screen. The icons of the phone's own status bar follow it. */
export function useScenePlace(): Place {
  const [place, setPlace] = useState<Place>("top");
  useEffect(() => {
    const look = () => {
      const scene = document.querySelector("#main .scene");
      const bottom = scene ? scene.getBoundingClientRect().bottom : 0;
      const bar = document.querySelector<HTMLElement>(".over-bar")?.offsetHeight ?? 64;
      setPlace(bottom < bar + 32 ? "past" : window.scrollY > 18 ? "moved" : "top");
    };
    look();
    window.addEventListener("scroll", look, { passive: true });
    window.addEventListener("resize", look);
    return () => {
      window.removeEventListener("scroll", look);
      window.removeEventListener("resize", look);
    };
  }, []);
  useEffect(() => overScene(place !== "past"), [place]);
  useEffect(() => () => overScene(false), []);
  return place;
}

export function OverBar({ subject = "", cover, title, brand, main, children }: { /** Of the scene under it: the bar takes its colour. */ subject?: string; cover?: Cover; title?: string; /** Home: the app's name instead of a way back. */ brand?: ReactNode; /** One of the main pages: no way back in the bar. */ main?: boolean; children?: ReactNode }) {
  const app = useApp();
  const place = useScenePlace();
  return (
    <div className={`over look${brand || main ? " home-bar" : ""}`} style={lookStyle(subject, cover)} data-place={place}>
      <div className="over-bar">
        {brand ?? (
          <>
            {!main && <button type="button" className="icon-btn ghost" onClick={goBack} aria-label={t("common.back")}><Icon name="back" /></button>}
            {/* The page has its own heading in the scene. */}
            <span className="over-title" aria-hidden="true">{title}</span>
          </>
        )}
        {!app.online && <span className="net off" role="status">{t("net.offline")}</span>}
        {children}
      </div>
    </div>
  );
}
