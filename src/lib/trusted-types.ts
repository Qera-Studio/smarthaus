import { CONSENT_BOOT_SCRIPT } from "./consent-boot";
import { SPLASH_BOOT_SCRIPT } from "./splash-boot";

/**
 * The origins whose scripts the CSP may allow, besides our own: Google
 * Analytics' and Clarity's loaders (next.config.ts opens them only while each
 * id is set). src/__tests__/csp-clarity.test.ts holds the two lists together.
 */
export const TRUSTED_SCRIPT_ORIGINS = [
  "https://www.googletagmanager.com",
  "https://www.clarity.ms",
  "https://scripts.clarity.ms",
];

/**
 * What React writes into a script element it creates, which never runs:
 * `<script></script>` to make one (seen on every soft navigation), and the
 * layout's boot scripts as their text when it draws the whole document
 * itself, as on an unknown article's 404 and the error page (2026-12-12).
 */
const INERT_SCRIPTS = ["<script></script>", CONSENT_BOOT_SCRIPT, SPLASH_BOOT_SCRIPT];

type Rules = {
  createScriptURL: (value: string) => string | undefined;
  createHTML: (value: string) => string | undefined;
};
type Factory = { defaultPolicy: unknown; createPolicy: (name: string, rules: Rules) => unknown };

/**
 * Trusted Types' default policy, on every page but the Studio's (next.config.ts,
 * TRUSTED_TYPES). A browser asking for Trusted Types routes every plain string
 * a script sink receives through it:
 *
 * - a script's URL passes if it is one of our own build's files (`/_next/`,
 *   which Turbopack's runtime loads every later chunk from) or an analytics
 *   loader above;
 * - HTML passes only as JSON with no `<`, which is what JsonLd.tsx writes on a
 *   soft navigation, and which cannot carry markup, or as one of
 *   INERT_SCRIPTS exactly;
 * - anything else returns nothing, which the browser reports (and, once the
 *   policy is enforced, blocks). Never a throw: that would break the page
 *   even while the policy only reports.
 *
 * Installed by src/instrumentation-client.ts, which Next runs before it
 * hydrates and before it loads a chunk the HTML did not list. Not an inline
 * script in <head>: an unknown article's 404 is Next's error shell, which
 * renders none of the layout's head (found 2026-12-12), and Next puts its own
 * async scripts above ours on every other page.
 */
export function installDefaultPolicy(): void {
  const tt = (window as { trustedTypes?: Factory }).trustedTypes;
  if (!tt?.createPolicy || tt.defaultPolicy) return;
  try {
    tt.createPolicy("default", {
      createScriptURL(value) {
        try {
          const url = new URL(value, document.baseURI);
          if (url.origin === location.origin && url.pathname.startsWith("/_next/")) return value;
          if (TRUSTED_SCRIPT_ORIGINS.includes(url.origin)) return value;
        } catch {}
        return undefined;
      },
      createHTML(value) {
        if (INERT_SCRIPTS.includes(value)) return value;
        if (value.includes("<")) return undefined;
        try {
          JSON.parse(value);
          return value;
        } catch {
          return undefined;
        }
      },
    });
  } catch {}
}
