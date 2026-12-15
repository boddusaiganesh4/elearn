"use client";

import { createContext, useContext, useState } from "react";
import { t } from "@/i18n";
import "./figure.css";

/** Where this draft's pictures are served from; provided by the page that shows the draft. */
export const FigureBase = createContext<string | null>(null);

/** A picture from the textbook, opening full size in a new tab. Says so when the file is not there. */
export function FigureImage({ id, alt, lang }: { id?: string; alt: string; lang?: string }) {
  const base = useContext(FigureBase);
  const [failed, setFailed] = useState("");
  if (!base || !id) return null;
  const src = `${base}/${id}`;
  if (failed === src) return <p className="fig-missing">{t("figureMissing")}</p>;
  return (
    <a className="fig-link" href={src} target="_blank" rel="noreferrer" title={t("figureOpen")}>
      {/* eslint-disable-next-line @next/next/no-img-element -- served behind sign-in, at its own size */}
      <img src={src} alt={alt || t("figureOpen")} lang={lang} loading="lazy" onError={() => setFailed(src)} />
    </a>
  );
}
