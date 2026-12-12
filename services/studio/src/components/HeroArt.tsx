"use client";

import { useState, type CSSProperties } from "react";
import { Icon } from "@/components/icons";
import { useT } from "@/lib/web/locale";

const delay = (i: number) => ({ "--i": i }) as CSSProperties;

/** A tick in a green disc. */
const Check = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r="8.5" fill="#22a55b" />
    <path d="M-3.8 0.3l2.6 2.6 5-5.2" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

const Sparkle = ({ x, y, s, i }: { x: number; y: number; s: number; i: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path className="art-twinkle" style={delay(i)} d="M0-12C2-4 4-2 12 0 4 2 2 4 0 12-2 4-4 2-12 0-4-2-2-4 0-12Z" fill="#c4b5fd" />
  </g>
);

const Pine = ({ x, y, s }: { x: number; y: number; s: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x="-3" y="18" width="6" height="16" rx="2" fill="#7c5c46" />
    <path d="M0-34 17-4H8l14 22H-22L-8-4h-9Z" fill="#2f7d5b" />
    <path d="M0-34 17-4H8l14 22H0Z" fill="#25684b" />
  </g>
);

const Globe = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r={r} fill="#7cc4f0" />
    <path transform={`scale(${r / 30})`} d="M-18-17c10-8 20-9 27-4-3 7-10 4-12 10s6 8 2 13-12 0-15-6-6-8-2-13Zm26 20c8-3 17 1 18 6-4 9-11 16-19 19-4-6 2-9 0-15s-4-8 1-10Z" fill="#5fb368" />
    <circle r={r} fill="none" stroke="#2f7fb8" strokeWidth="1.5" />
  </g>
);

/** The landscape on the lesson slide, 208 x 236. */
const Landscape = () => (
  <g>
    <rect width="208" height="236" fill="#dbeefe" />
    <circle className="art-sun" cx="138" cy="52" r="17" fill="#fbbf24" />
    <g className="art-rays" stroke="#fbbf24" strokeWidth="3.5" strokeLinecap="round">
      <path d="M138 22v-9M138 91v-9M168 52h9M99 52h9M159 31l7-7M110 80l7-7M159 73l7 7M110 24l7 7" />
    </g>
    <path className="art-cloud" d="M22 52c0-9 9-14 17-11 2-12 22-16 28-2 9-3 18 3 16 13Z" fill="#fff" />
    <path d="M0 138C30 96 62 108 90 128s46-30 78-18c18 8 30 22 40 26v100H0Z" fill="#b7dfc4" />
    <path d="M0 162c40-30 80 4 120-8s60-30 88-12v94H0Z" fill="#93cf86" />
    <path d="M0 200c50-24 100 18 208-20v56H0Z" fill="#6fb95f" />
    <Pine x={34} y={136} s={1.25} />
    <Pine x={70} y={146} s={1} />
    <g transform="translate(172 128)">
      <rect x="-3" y="0" width="6" height="34" rx="2" fill="#7c5c46" />
      <ellipse cx="0" cy="-12" rx="19" ry="27" fill="#5fae55" />
      <path d="M0-30v46M0-8l-9-9M0 4l10-10" stroke="#3f7f3a" strokeWidth="2" fill="none" />
    </g>
    <g className="art-leaves">
      <path d="M62 214c-2-22 10-34 30-34 0 20-10 32-30 34Z" fill="#fbbf24" />
      <path d="M48 220c-20-6-26-20-22-36 16 4 25 18 22 36Z" fill="#3f9a52" />
      <path d="M60 222c4-16 16-24 32-20-6 14-18 21-32 20Z" fill="#e8a33d" />
    </g>
    <Globe x={166} y={188} r={30} />
  </g>
);

/**
 * The picture beside the sign-in forms: a lesson slide, the study tools and translation that come from it, and a few
 * facts. It is an illustration (hidden from screen readers, with a pause button because it keeps moving).
 */
export function HeroArt() {
  const t = useT();
  const [paused, setPaused] = useState(false);
  return (
    <aside className={`hero-art${paused ? " is-paused" : ""}`} aria-labelledby="hero-h">
      <div className="hero-words">
        <h2 id="hero-h">{t("heroTitle")}</h2>
        <p>{t("heroSub")}</p>
      </div>

      <svg className="hero-scene" viewBox="1384 478 1036 584" aria-hidden="true" focusable="false" lang="en">
        <defs>
          <linearGradient id="art-pill" x1="0" x2="1"><stop offset="0" stopColor="#2563eb" /><stop offset="1" stopColor="#8b5cf6" /></linearGradient>
          <linearGradient id="art-tag" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#dbeafe" /><stop offset="1" stopColor="#f3e8ff" /></linearGradient>
          <linearGradient id="art-wave-a" x1="0" x2="1"><stop offset="0" stopColor="#5eead4" /><stop offset="1" stopColor="#60a5fa" /></linearGradient>
          <linearGradient id="art-wave-b" x1="0" x2="1"><stop offset="0" stopColor="#818cf8" /><stop offset="1" stopColor="#e879f9" /></linearGradient>
          <clipPath id="art-slide"><rect x="1470" y="560" width="445" height="237" rx="14" /></clipPath>
          <clipPath id="art-t1"><rect x="1475" y="817" width="136" height="85" rx="8" /></clipPath>
          <clipPath id="art-t2"><rect x="1626" y="819" width="132" height="81" rx="8" /></clipPath>
          <clipPath id="art-t3"><rect x="1776" y="819" width="132" height="81" rx="8" /></clipPath>
        </defs>

        {/* dashed paths from the slide to what is made from it */}
        <g className="art-dash" fill="none" stroke="#b8a9ff" strokeWidth="2.5" strokeDasharray="9 8">
          <path d="M2020 536h142q20 0 20 20v30" />
          <path d="M1950 743h50" />
          <path d="M1952 871h14q14 0 14 14v52q0 14 14 14h6" />
        </g>
        <path d="M2173 578h18l-9 16ZM1996 734v18l16-9ZM1996 942v18l16-9Z" fill="#b8a9ff" />

        {/* the lesson slide and its thumbnails */}
        <g className="art-float" style={delay(0)}>
          <rect x="1439" y="528" width="508" height="409" rx="22" fill="#fff" fillOpacity="0.28" stroke="#fff" strokeOpacity="0.4" />
          <rect x="1454" y="544" width="477" height="377" rx="16" fill="#eef1fb" />
          <rect x="1470" y="560" width="445" height="237" rx="14" fill="#fff" />
          <g clipPath="url(#art-slide)"><g transform="translate(1707 560)"><Landscape /></g></g>
          <rect x="1492" y="582" width="146" height="27" rx="13.5" fill="url(#art-pill)" />
          <text x="1565" y="600" textAnchor="middle" fontSize="14.5" fontWeight="600" fill="#fff">Science • Grade 9</text>
          <g fontSize="23" fontWeight="700" fill="#0f172a">
            <text x="1492" y="639">Lesson:</text>
            <text x="1492" y="665">Ecosystems &amp;</text>
            <text x="1492" y="691">Biodiversity</text>
          </g>
          <g fontSize="15" fill="#1e293b">
            {["1. Introduction", "2. Energy Flow", "3. Species Diversity"].map((line, i) => (
              <g key={line} className="art-item" style={delay(i)}>
                <Check x={1501} y={717 + i * 25} />
                <text x="1517" y={722 + i * 25}>{line}</text>
              </g>
            ))}
          </g>

          <g className="art-thumb" style={delay(0)}>
            <rect x="1472" y="814" width="142" height="91" rx="11" fill="#fff" stroke="#a78bfa" strokeWidth="3" />
            <g clipPath="url(#art-t1)"><g transform="translate(1546 817) scale(0.36)"><Landscape /></g></g>
            <text x="1485" y="840" fontSize="12" fontWeight="700" fill="#0f172a">Slide 1</text>
            <g fontSize="9" fontWeight="600" fill="#334155"><text x="1485" y="854">Lesson:</text><text x="1485" y="865">Ecosystems &amp;</text><text x="1485" y="876">Biodiversity</text></g>
            <path d="M1485 885h46M1485 892h38" stroke="#cbd5e1" strokeWidth="3" />
          </g>
          <g className="art-thumb" style={delay(1)}>
            <rect x="1626" y="819" width="132" height="81" rx="9" fill="#fff" stroke="#c7d2fe" />
            <g clipPath="url(#art-t2)">
              <rect x="1696" y="827" width="54" height="64" rx="4" fill="#bfe3fb" />
              <path d="M1696 866q14-8 30-2t24-4v31h-54Z" fill="#7cc6ea" />
              <path d="M1724 868c0-14 2-22 6-30M1730 838c-8-4-14 0-16 6M1730 838c8-5 14-1 17 5M1730 838c-2-8-9-10-13-6" stroke="#2f7d5b" strokeWidth="3" fill="none" />
              <ellipse cx="1722" cy="870" rx="16" ry="5" fill="#f4d08a" />
            </g>
            <text x="1636" y="840" fontSize="12" fontWeight="700" fill="#0f172a">Slide 2</text>
            <path d="M1636 852h50M1636 862h50M1636 872h42M1636 882h46" stroke="#cbd5e1" strokeWidth="3" />
          </g>
          <g className="art-thumb" style={delay(2)}>
            <rect x="1776" y="819" width="132" height="81" rx="9" fill="#fff" stroke="#c7d2fe" />
            <g clipPath="url(#art-t3)"><rect x="1847" y="819" width="61" height="81" fill="#dbeefe" /><Globe x={1878} y={860} r={23} /></g>
            <text x="1786" y="840" fontSize="12" fontWeight="700" fill="#0f172a">Slide 3</text>
            <path d="M1786 852h48M1786 862h48M1786 872h40M1786 882h44" stroke="#cbd5e1" strokeWidth="3" />
          </g>
        </g>

        {/* "drafted in minutes" */}
        <g className="art-float" style={delay(1)}>
          <rect x="1832" y="505" width="188" height="70" rx="14" fill="url(#art-tag)" stroke="#a78bfa" strokeWidth="2" />
          <g fill="none" stroke="#475569" strokeWidth="2.5" strokeLinecap="round">
            <circle cx="1864" cy="543" r="13" />
            <path className="art-hand" d="M1864 535v8l5 4" />
            <path d="M1860 525h8M1864 525v5" />
          </g>
          <g fontSize="17" fontWeight="600" fill="#1e1b4b"><text x="1889" y="535">AI drafts it</text><text x="1889" y="558">in minutes</text></g>
        </g>

        {/* flashcards and quizzes */}
        <g className="art-float" style={delay(2)}>
          <rect x="2015" y="602" width="376" height="255" rx="20" fill="#fff" fillOpacity="0.3" stroke="#fff" strokeOpacity="0.4" />
          <rect x="2023" y="610" width="360" height="239" rx="14" fill="#eef1fb" />
          <text x="2044" y="650" fontSize="19.5" fontWeight="700" fill="#0f172a">Interactive Flashcards &amp; Quizzes</text>

          <rect x="2044" y="677" width="95" height="152" rx="10" fill="#fff" />
          <text x="2054" y="701" fontSize="14" fontWeight="700" fill="#0f172a">Progress</text>
          <circle cx="2091" cy="741" r="23" fill="none" stroke="#e2e8f0" strokeWidth="7" />
          <circle className="art-ring" cx="2091" cy="741" r="23" fill="none" stroke="#22a55b" strokeWidth="7" strokeLinecap="round" strokeDasharray="107 145" transform="rotate(-90 2091 741)" />
          <text x="2091" y="746" textAnchor="middle" fontSize="13" fontWeight="700" fill="#0f172a">74%</text>
          <g strokeWidth="6" strokeLinecap="round">
            <path d="M2057 783h68M2057 797h68M2057 811h68" stroke="#e2e8f0" />
            <path className="art-line" style={delay(0)} d="M2057 783h56" stroke="#22a55b" />
            <path className="art-line" style={delay(1)} d="M2057 797h44" stroke="#f59e0b" />
            <path className="art-line" style={delay(2)} d="M2057 811h28" stroke="#ef4444" />
          </g>

          <g className="art-tilt">
            <rect x="2153" y="677" width="100" height="150" rx="10" fill="#fff" stroke="url(#art-wave-b)" strokeWidth="2.5" />
            <text x="2167" y="701" fontSize="14" fontWeight="700" fill="#0f172a">Quiz</text>
            <g fontSize="10.5" fill="#1e293b"><text x="2166" y="721" fontWeight="700">Question 1:</text><text x="2166" y="734">What is an</text><text x="2166" y="746">ecosystem?</text></g>
            <circle cx="2170" cy="762" r="5" fill="#fff" stroke="#2563eb" strokeWidth="1.6" /><circle className="art-pick" cx="2170" cy="762" r="2.6" fill="#2563eb" />
            <circle cx="2170" cy="779" r="5" fill="#fff" stroke="#94a3b8" strokeWidth="1.6" />
            <g fontSize="11" fill="#1e293b"><text x="2180" y="766">Option A</text><text x="2180" y="783">Option B</text></g>
            <rect x="2163" y="794" width="78" height="20" rx="5" fill="url(#art-pill)" />
            <text x="2202" y="808" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">Submit</text>
          </g>

          <rect x="2265" y="677" width="142" height="152" rx="10" fill="#fff" />
          <text x="2276" y="701" fontSize="14" fontWeight="700" fill="#0f172a">Analytics</text>
          <text x="2276" y="719" fontSize="10.5" fill="#475569">Class progress</text>
          {[18, 32, 46, 27, 52, 44, 68].map((h, i) => (
            <rect key={i} className="art-bar" style={delay(i)} x={2280 + i * 17} y={806 - h} width="10" height={h} rx="2" fill={["#3b82f6", "#f59e0b", "#8b5cf6", "#22a55b", "#8b5cf6", "#f97316", "#10b981"][i]} />
          ))}
          <path className="art-trend" d="M2282 776l30-28 22 12 36-34 18-10" fill="none" stroke="#7c3aed" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" pathLength="100" />
          <path d="M2376 712l18-4-4 18Z" fill="#22a55b" />
          <path d="M2278 816h112" stroke="#cbd5e1" strokeWidth="4" strokeDasharray="10 7" />
        </g>

        {/* translation */}
        <g className="art-float" style={delay(3)}>
          <rect x="2015" y="892" width="368" height="116" rx="20" fill="#fff" fillOpacity="0.3" stroke="#fff" strokeOpacity="0.4" />
          <rect x="2023" y="900" width="352" height="100" rx="14" fill="#eef1fb" />
          <text x="2044" y="941" fontSize="20" fontWeight="700" fill="#0f172a">Translate for your class:</text>
          <g fontSize="18" fill="#334155">
            <text x="2044" y="973">
              <tspan className="art-lang" style={delay(0)}>English</tspan> • <tspan className="art-lang" style={delay(1)} lang="hi">हिन्दी</tspan> • <tspan className="art-lang" style={delay(2)} lang="te">తెలుగు</tspan> • <tspan className="art-lang" style={delay(3)} lang="ta">தமிழ்</tspan>
            </text>
          </g>
        </g>

        {/* read-aloud */}
        <path d="M1546 958v88" stroke="#93a5ff" strokeWidth="2.5" />
        <g className="art-wave">
          <path d="M1546 1000c45 0 70-48 122-48s72 70 134 70 50-24 88-22v0c-40 4-52-30-92-30s-60 40-102 36-60-20-150-6Z" fill="url(#art-wave-a)" fillOpacity="0.45" />
          <path d="M1546 1003c60 6 95-24 140-22s66 58 112 56 46-38 92-37" fill="none" stroke="url(#art-wave-b)" strokeWidth="3" />
          <path d="M1546 1000c45 0 70-48 122-48s72 62 134 62 50-16 88-14" fill="none" stroke="url(#art-wave-a)" strokeWidth="3" />
        </g>
        <path d="M1546 1000h344" stroke="#93a5ff" strokeOpacity="0.6" strokeWidth="1.5" />

        <Sparkle x={2260} y={533} s={1.7} i={0} />
        <Sparkle x={2231} y={562} s={0.75} i={1} />
        <Sparkle x={1406} y={832} s={1.15} i={2} />
        <g fill="#a5b4fc"><circle cx="1575" cy="488" r="4" /><circle cx="1418" cy="880" r="3.5" /><circle cx="2408" cy="880" r="5" /><circle cx="2222" cy="509" r="3" /><circle cx="2403" cy="937" r="3" /></g>
      </svg>

      <ul className="hero-stats">
        <li><span aria-hidden="true">✨</span> {t("heroStat1")}</li>
        <li><span aria-hidden="true">⭐</span> {t("heroStat2")}</li>
        <li><span aria-hidden="true">🏫</span> {t("heroStat3")}</li>
      </ul>

      <figure className="hero-quote">
        <svg width="66" height="66" viewBox="0 0 66 66" aria-hidden="true" focusable="false">
          <defs><clipPath id="art-face"><circle cx="33" cy="33" r="31" /></clipPath></defs>
          <g clipPath="url(#art-face)">
            <rect width="66" height="66" fill="#c7d2fe" />
            <path d="M13 66c0-13 9-19 20-19s20 6 20 19Z" fill="#4338ca" />
            <path d="M15 40c-4-22 6-31 18-31s23 9 18 31c-2 6-6 8-8 8H23c-3 0-6-2-8-8Z" fill="#2b1d16" />
            <rect x="28" y="38" width="10" height="12" rx="4" fill="#b97a56" />
            <ellipse cx="33" cy="29" rx="12.5" ry="14.5" fill="#cd8f68" />
            <path d="M20 27c2-13 22-18 27 2-8-1-16-5-19-10-1 4-4 7-8 8Z" fill="#2b1d16" />
            <path d="M27.5 30.5h.1M38.5 30.5h.1" stroke="#2b1d16" strokeWidth="3" strokeLinecap="round" />
            <path d="M28 36.5q5 4 10 0" fill="none" stroke="#7c3f2a" strokeWidth="1.8" strokeLinecap="round" />
          </g>
          <circle cx="33" cy="33" r="31" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="2" />
        </svg>
        <blockquote><p>“{t("heroQuote")}”</p><figcaption>— {t("heroQuoteBy")}</figcaption></blockquote>
      </figure>

      <button type="button" className="hero-pause" aria-pressed={paused} onClick={() => setPaused(!paused)}>
        <Icon name={paused ? "play" : "pause"} size={14} /> {paused ? t("pipePlay") : t("pipePause")}
      </button>
    </aside>
  );
}
