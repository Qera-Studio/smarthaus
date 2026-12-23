import type { ConsentState } from "./consent";

/**
 * Google Analytics 4, loaded directly, not through Tag Manager, so every tag
 * change is in a reviewed PR (Shivanshu, 2026-11-04). It runs only after an
 * accept. NEXT_PUBLIC_GA_ID is the switch: without it nothing loads and the CSP
 * stays closed.
 *
 * Google's consent state alone stops new cookies but leaves the old ones, so a
 * withdrawal also sets `ga-disable-<id>` and erases `_ga` and `_ga_<stream>`.
 */

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    /** gtag.js's own switch: true and it sends nothing for that id. */
    [key: `ga-disable-${string}`]: boolean;
  }
}

let on = false;

function setDisabled(id: string, disabled: boolean) {
  window[`ga-disable-${id}`] = disabled;
}

function load(id: string) {
  window.dataLayer = window.dataLayer ?? [];
  // gtag.js reads the `arguments` object itself; an array is silently ignored.
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  window.gtag("consent", "default", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  window.gtag("js", new Date());
  // Neither tool is used to advertise (the preferences panel says so).
  window.gtag("config", id, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  const add = () => {
    if (!on) return;
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.append(script);
  };
  if ("requestIdleCallback" in window) window.requestIdleCallback(add);
  else setTimeout(add);
}

function eraseCookies() {
  for (const part of document.cookie.split(";")) {
    const name = part.split("=")[0]!.trim();
    if (name !== "_ga" && !name.startsWith("_ga_")) continue;
    for (const domain of ["", `; domain=.${location.hostname}`]) {
      document.cookie = `${name}=; path=/; max-age=0${domain}`;
    }
  }
}

/** Safe to call on every consent read: it acts only when the choice changes. */
export function applyGa4({ analytics }: ConsentState, id = process.env.NEXT_PUBLIC_GA_ID) {
  if (!id || analytics === on) return;
  on = analytics;
  setDisabled(id, !analytics);
  if (!analytics) {
    window.gtag?.("consent", "update", { analytics_storage: "denied" });
    eraseCookies();
    return;
  }
  if (window.gtag) window.gtag("consent", "update", { analytics_storage: "granted" });
  else load(id);
}
