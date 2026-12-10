"use client";

import { useEffect, useState } from "react";
import { MEDIA, sizeClassFor, type SizeClass } from "../../../../../design/size-classes";

/**
 * Window size class (plan 3b.1), shared numbers with the learner app. Starts as "expanded" on the server and the first
 * client render (so hydration matches), then follows matchMedia.
 */
export function useSizeClass(): SizeClass {
  const [size, setSize] = useState<SizeClass>("expanded");
  useEffect(() => {
    const on = () => setSize(sizeClassFor(window.innerWidth));
    on();
    const lists = Object.values(MEDIA).map((q) => window.matchMedia(q));
    lists.forEach((m) => m.addEventListener("change", on));
    return () => lists.forEach((m) => m.removeEventListener("change", on));
  }, []);
  return size;
}
