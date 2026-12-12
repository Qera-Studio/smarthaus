"use client";

import { useEffect } from "react";

/**
 * Tells the loader the page answers. React runs effects once it has hydrated
 * what it rendered, so from here the page's controls work, and the boot
 * script (src/lib/splash-boot.ts) counts that as one of the four things a
 * first load waits for (Shivanshu, 2026-12-12). Renders nothing.
 */
export function SplashReady() {
  useEffect(() => {
    document.documentElement.setAttribute("data-hydrated", "");
  }, []);
  return null;
}
