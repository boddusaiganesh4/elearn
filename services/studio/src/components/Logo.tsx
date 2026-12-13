"use client";

import { useId } from "react";

/** The eLearn mark: a hexagon folded into an "e". */
export function LogoMark({ size = 40, className = "brand-mark" }: { size?: number; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const shape = "M18.6 1 37.4 11.8v7L21.6 28.6c-2.4 1.500-5.4 0.8-6.700-1.500s-0.5-4.900 1.800-6.200L26.9 14.3 18.6 10.2 7.8 16v13.1l11.6 6.400 18-9.500v8.600L18.9 44.5 0.8 34V11.8Z";
  return (
    <svg className={className} width={size} height={size} viewBox="-3.9 -0.3 46 46" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}a`} gradientUnits="userSpaceOnUse" x1="3" y1="30" x2="37" y2="30">
          <stop offset="0" stopColor="#2449e0" /><stop offset="0.55" stopColor="#6a55ee" /><stop offset="1" stopColor="#ad66f2" />
        </linearGradient>
        <linearGradient id={`${id}b`} gradientUnits="userSpaceOnUse" x1="5" y1="10" x2="33" y2="12">
          <stop offset="0" stopColor="#6fc6f8" /><stop offset="1" stopColor="#4a55dc" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}c`} gradientUnits="userSpaceOnUse" x1="0" y1="11" x2="0" y2="34">
          <stop offset="0" stopColor="#4aa4f0" /><stop offset="1" stopColor="#2449e0" />
        </linearGradient>
      </defs>
      <path d={shape} fill={`url(#${id}a)`} stroke={`url(#${id}a)`} strokeWidth="1.400" strokeLinejoin="round" />
      <path d="M0.8 11.8 18.6 1l18.8 10.8-7.500 4.3L18.6 10.2 7.8 16Z" fill={`url(#${id}b)`} />
      <path d="M0.8 11.8 7.8 16v13.1L0.8 34Z" fill={`url(#${id}c)`} />
    </svg>
  );
}

/** Mark, name, "AI" badge and the line under them, as one unit. */
export function BrandLockup({ name, badge, tagline, size = 42 }: { name: string; badge?: string; tagline?: string; size?: number }) {
  return (
    <span className="lockup">
      <LogoMark size={size} />
      <span className="lockup-text">
        <span className="lockup-name"><strong lang="en">{name}</strong>{badge && <em className="ai-badge" lang="en">{badge}</em>}</span>
        {tagline && <small>{tagline}</small>}
      </span>
    </span>
  );
}
