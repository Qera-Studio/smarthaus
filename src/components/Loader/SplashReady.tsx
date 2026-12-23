"use client";

import { useEffect } from "react";

/**
 * Marks hydration (data-hydrated), one of the four things the splash's boot
 * script waits for (src/lib/splash-boot.ts). Renders nothing.
 */
export function SplashReady() {
  useEffect(() => {
    document.documentElement.setAttribute("data-hydrated", "");
  }, []);
  return null;
}
