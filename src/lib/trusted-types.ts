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
 * `<script></script>` on every soft navigation, and the boot scripts' text when
 * it draws the whole document itself (an unknown article's 404, the error page).
 */
const INERT_SCRIPTS = ["<script></script>", CONSENT_BOOT_SCRIPT, SPLASH_BOOT_SCRIPT];

type Rules = {
  createScriptURL: (value: string) => string | undefined;
  createHTML: (value: string) => string | undefined;
};
type Factory = { defaultPolicy: unknown; createPolicy: (name: string, rules: Rules) => unknown };

/**
 * Trusted Types' default policy, on every page but the Studio's (next.config.ts,
 * TRUSTED_TYPES). Every plain string a script sink receives goes through it:
 *
 * - a script URL passes if it is our build's (`/_next/`, where Turbopack loads
 *   every later chunk from) or an analytics loader above;
 * - HTML passes only as JSON with no `<` (JsonLd.tsx on a soft navigation),
 *   which cannot carry markup, or as one of INERT_SCRIPTS exactly;
 * - anything else returns nothing, which the browser reports (and, enforced,
 *   blocks). Never a throw, which would break the page while only reporting.
 *
 * Installed by src/instrumentation-client.ts, before hydration and any chunk
 * the HTML did not list. Not an inline <head> script: an unknown article's 404
 * is Next's error shell, which renders none of the layout's head.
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
        } catch {
          // Silent: a URL that will not parse is not ours, so it falls to the refusal
          // below, which the browser reports to /api/csp-report. That report is the log.
        }
        return undefined;
      },
      createHTML(value) {
        if (INERT_SCRIPTS.includes(value)) return value;
        if (value.includes("<")) return undefined;
        try {
          JSON.parse(value);
          return value;
        } catch {
          // Silent: HTML that is not JSON is refused, and the browser reports the
          // refusal to /api/csp-report, which is the log. A line here would say it twice.
          return undefined;
        }
      },
    });
  } catch {
    // Not logged: a page without the policy still works, and every sink it
    // then sees reaches /api/csp-report as a violation, which is the log.
    // Thrown, it would stop instrumentation-client before hydration.
  }
}
