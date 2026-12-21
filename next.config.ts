import type { NextConfig } from "next";
import bundleAnalyzer from "@next/bundle-analyzer";

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env["ANALYZE"] === "true",
});

const nextConfig: NextConfig = {
  poweredByHeader: false,

  // The 404 for an address no page answers, served before any layout
  // (src/app/global-not-found.tsx). Experimental in Next 16, and the way its
  // docs give for a root layout under a dynamic segment, which [lang] is: a
  // notFound() thrown under it while a page is rendered on request leaves an
  // empty error shell, blank without JavaScript. e2e/not-found.spec.ts reads
  // the page with JavaScript off, so a Next upgrade that changes this fails
  // there.
  experimental: { globalNotFound: true },

  images: {
    // WebP only. With AVIF first, `next start` on CI's Linux intermittently
    // hung encoding one photo's AVIF (hero/process/1.2.jpg at 640px) and never
    // answered it for the rest of the run: probed 2026-09-27 with the
    // browser's own Accept header, the server did not answer in 30s, while
    // other runs of the same commit were clean. Not reproducible on macOS.
    // Decided by Shivanshu: WebP until the cause is found. Production images
    // go through Cloudflare's Images binding (OpenNext), and this config
    // decides the formats there too. e2e/infra.spec.ts asserts it, so bringing AVIF back is deliberate.
    formats: ["image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    // Pictures from Sanity, fetched by the optimiser on the server and served
    // from our own domain. The visitor's browser never asks Sanity for them,
    // so the marketing CSP stays closed and the privacy policy's "Sanity sees
    // nothing about you" stays true. Only this project's images, from the
    // dataset the build reads, with no query string (checklist 84): on the
    // Worker each new query on one picture is a new Cloudflare Images
    // transformation, and the free allowance is 5,000 a month. The site's own
    // Sanity sources never carry one. Widths are held to the sizes below and
    // quality to Next's default of 75, so neither multiplies them either.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn.sanity.io",
        pathname: `/images/${process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ?? "nqc5m5ls"}/${process.env.NEXT_PUBLIC_SANITY_DATASET ?? "production"}/**`,
        search: "",
      },
    ],
  },

  // Two addresses that should not answer as they did (2026-12-04): /index
  // served the whole homepage with a 200, and /apple-touch-icon.png, the
  // default address some clients ask for, sent the 242KB 404 page. Pages
  // link /apple-icon.png, the file Next serves from src/app.
  async redirects() {
    return [
      { source: "/index", destination: "/", permanent: true },
      // English has no prefix (2.1.0): /en is where the rewrite below sends a
      // page inside the app, never an address of its own.
      { source: "/en", destination: "/", permanent: true },
      { source: "/en/:path*", destination: "/:path*", permanent: true },
      { source: "/apple-touch-icon.png", destination: "/apple-icon.png", permanent: true },
      // Pricing became Packages (Shivanshu, 2026-12-12); old links and search
      // results keep working.
      { source: "/pricing", destination: "/packages", permanent: true },
      { source: "/ar/pricing", destination: "/ar/packages", permanent: true },
      {
        source: "/apple-touch-icon-precomposed.png",
        destination: "/apple-icon.png",
        permanent: true,
      },
    ];
  },

  // Every page lives under src/app/[lang]. English answers at the root, so its
  // addresses are sent to /en inside the app; /ar is matched as it is. After
  // the files, so public/, the icons, robots.txt and the sitemap are served as
  // they are, and before the dynamic routes, so /about is never read as a
  // language. An address no page answers matches no route, and Next serves
  // src/app/global-not-found.tsx (experimental.globalNotFound, below).
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [
        { source: "/", destination: "/en" },
        {
          source: "/:path((?!ar(?:/|$)|en(?:/|$)|api/|studio(?:/|$)|_next/).+)",
          destination: "/en/:path",
        },
      ],
      fallback: [],
    };
  },

  async headers() {
    // The e2e suite serves plain HTTP on loopback. HSTS and
    // upgrade-insecure-requests both make WebKit refuse those assets, so they
    // are omitted for that run only — see the CSP note below. Never set this
    // variable outside the Playwright webServer command.
    const isE2E = Boolean(process.env["PLAYWRIGHT"]);

    // Content-Security-Policy: defence-in-depth against XSS, data injection, and framing.
    // 'unsafe-inline' is needed for Next.js style injection in dev/prod.
    // Wildcards only for Clarity and Google Analytics, below. 'unsafe-eval' is dev-server only (see script-src below).
    //
    // script-src 'unsafe-inline': Next.js emits inline <script> tags for the
    // bootstrap payload and streaming chunks. A nonce-based CSP would require
    // per-request header generation, which forces dynamic rendering and defeats
    // this site's static-generation performance strategy. Accepted as a
    // permanent risk (docs/launch-gate/accepted-risks.md, Shivanshu,
    // 2026-12-12), so the strict report-only twin that measured removing it
    // is retired. Revisit if the site ever adds authentication or renders
    // user-generated content. Never add a hash or nonce to this policy: a
    // policy that lists one makes browsers ignore its 'unsafe-inline', which
    // would block every inline script Next emits.
    // Microsoft Clarity (consent-content-deck.md §8): open only once its id is
    // set, so the policy stays closed until it can run. Its ingest hosts vary,
    // so connect-src needs the wildcard; c.bing.com is its cookie sync.
    const clarity = process.env.NEXT_PUBLIC_CLARITY_ID
      ? {
          script: " https://www.clarity.ms https://scripts.clarity.ms",
          img: " https://c.clarity.ms https://c.bing.com",
          connect: " https://*.clarity.ms https://c.bing.com",
        }
      : { script: "", img: "", connect: "" };
    // Google Analytics, the same way (Google's own CSP guidance for GA4).
    const ga4 = process.env.NEXT_PUBLIC_GA_ID
      ? {
          script: " https://www.googletagmanager.com",
          img: " https://*.google-analytics.com https://*.googletagmanager.com",
          connect:
            " https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com",
        }
      : { script: "", img: "", connect: "" };

    // The Studio at /studio talks to Sanity's API over https and wss (project
    // hosts and api.sanity.io itself), shows images from its CDN, avatars from
    // the sign-in providers, and blob: previews of uploads. That route only:
    // the marketing pages stay closed. Clarity and GA4 are left out there, so
    // no session recording ever sees an editor's work. sanity-cdn.com is the
    // Studio asking, on load and every 15 minutes, which version of Sanity is
    // current (JSON only, so connect-src and not script-src); blocked, it
    // logged "Failed to fetch version for package" on every visit.
    const sanity = {
      img: " blob: https://cdn.sanity.io https://lh3.googleusercontent.com https://avatars.githubusercontent.com",
      connect: " https://*.sanity.io wss://*.sanity.io https://sanity-cdn.com",
      font: " https://design-system-static.sanity.io",
    };

    // `studio` is the Studio's own policy (Sanity's origins in, analytics out).
    // `preview` is a page the Studio frames for an editor's draft preview: the
    // same, and framable by our own origin only.
    const csp = (studio = false, preview = false) =>
      [
        "default-src 'self'",
        // React's dev-only debugging (callstack reconstruction) needs
        // full 'unsafe-eval'. Dev server only — never in production.
        //
        // No 'wasm-unsafe-eval' and no worker-src since 2026-12-04: they were
        // for the villa hero's Draco decoder (public/draco/), which compiled
        // wasm in a worker built from a blob:. The villa was unmounted on
        // 2026-09-28 and deleted in 2.1.0 (tag archive/dormant-heroes);
        // bringing it back needs both back, with the reasoning docs/project-guide.md
        // keeps under three.js.
        `script-src 'self'${studio ? "" : clarity.script + ga4.script} 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
        "style-src 'self' 'unsafe-inline'",
        `img-src 'self' data:${studio ? sanity.img : clarity.img + ga4.img}`,
        `font-src 'self'${studio ? sanity.font : ""}`,
        `connect-src 'self'${studio ? sanity.connect : clarity.connect + ga4.connect}`,
        "media-src 'self'",
        "object-src 'none'",
        preview ? "frame-ancestors 'self'" : "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        // Omitted when PLAYWRIGHT is set, and only then. That server is plain
        // HTTP on loopback, and WebKit honours this directive there:
        // every script and stylesheet is upgraded to https, the handshake
        // fails, and the page never hydrates. Server Components still
        // render, so page-level assertions pass and the gap is silent —
        // any test of client behaviour checks a dead page.
        //
        // Chromium exempts loopback, which is why this only ever showed
        // up on the iPhone project. Production is unaffected: PLAYWRIGHT
        // is set by the e2e run, nothing else.
        ...(isE2E ? [] : ["upgrade-insecure-requests"]),
        // Both reporting mechanisms: report-to is the Reporting API
        // (Chromium, via the Reporting-Endpoints header above); report-uri
        // is what Firefox and Safari still send to. Same endpoint.
        "report-uri /api/csp-report",
        "report-to csp-endpoint",
      ].join("; ");

    // Report-only, beside the enforced policy above. Enforce it (move the
    // directive into csp()) once a release reads no reports on live with
    // analytics accepted, Clarity's and Google's tags included.
    const TRUSTED_TYPES = [
      "require-trusted-types-for 'script'",
      "report-uri /api/csp-report",
      "report-to csp-endpoint",
    ].join("; ");

    // The public/ assets: the hero's pictures, the makers' marks, the logos
    // and icons. A day, then a week of serving the cached copy while
    // it revalidates in the background (Performance System §8).
    //
    // Not `immutable`, which §8 reserves for fingerprinted files: these keep
    // their names when they change, so a year-long immutable cache would serve
    // a replaced picture to returning visitors for a year. Next's own hashed
    // files under /_next/static are already immutable and cannot be changed.
    const publicAssetCache = {
      key: "Cache-Control",
      value: "public, max-age=86400, stale-while-revalidate=604800",
    };

    return [
      {
        source: "/(.*)",
        headers: [
          // Prevents clickjacking by blocking all framing of this site.
          {
            key: "X-Frame-Options",
            value: "DENY",
          },

          // Enforces HTTPS for 2 years with subdomains; eligible for browser preload list.
          // max-age 0 under Playwright so a cached policy from an earlier run
          // cannot keep upgrading the plain-HTTP test server.
          {
            key: "Strict-Transport-Security",
            value: isE2E ? "max-age=0" : "max-age=63072000; includeSubDomains; preload",
          },

          // Stops browsers from MIME-sniffing the content-type, preventing XSS via type confusion.
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },

          // Sends the origin on cross-origin requests but full URL on same-origin; balances analytics with privacy.
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },

          // Restricts which browser features (camera, mic, geolocation, etc.) this site can access.
          // Omits deprecated/removed directives (interest-cohort, browsing-topics, ambient-light-sensor).
          // Keeps fullscreen=(self) for embedded video players.
          // No bluetooth (2026-12-12): Chrome on Linux ships without Web
          // Bluetooth and logs "Unrecognized feature: 'bluetooth'" on every
          // page, which failed CI's console gate. Its default allowlist is
          // 'self', and the CSP frames no other origin, so nothing is lost.
          {
            key: "Permissions-Policy",
            value: [
              "camera=()",
              "microphone=()",
              "geolocation=()",
              "gyroscope=()",
              "magnetometer=()",
              "accelerometer=()",
              "autoplay=()",
              "payment=()",
              "usb=()",
              "hid=()",
              "serial=()",
              "midi=()",
              "screen-wake-lock=()",
              "xr-spatial-tracking=()",
              "display-capture=()",
              "idle-detection=()",
              "picture-in-picture=()",
              "publickey-credentials-create=()",
              "publickey-credentials-get=()",
              "speaker-selection=()",
              "storage-access=()",
              "window-management=()",
              "local-fonts=()",
              "fullscreen=(self)",
            ].join(", "),
          },

          // Prevents other origins from embedding or reading resources from this origin.
          {
            key: "Cross-Origin-Resource-Policy",
            value: "same-origin",
          },

          // Isolates the browsing context from cross-origin windows (Security
          // System §8). same-origin, not same-origin-allow-popups: the site
          // opens no popup that needs a handle back to it. Its external links
          // (WhatsApp, socials) open new tabs with rel="noopener", which needs
          // no opener either.
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin",
          },

          // No Cross-Origin-Embedder-Policy (dropped 2026-12-12, Shivanshu):
          // nothing on the site needs cross-origin isolation. WebKit notes on
          // a reload that a page with COOP is not isolated, with or without
          // "credentialless", which it does not support; allowed by name in
          // e2e/console.ts.

          // Where browsers send CSP violation reports (report-to csp-endpoint).
          // A relative URL resolves against the page, so previews report to
          // themselves. src/app/api/csp-report/route.ts receives them.
          {
            key: "Reporting-Endpoints",
            value: 'csp-endpoint="/api/csp-report"',
          },

          {
            key: "Content-Security-Policy",
            value: csp(),
          },
        ],
      },
      // Trusted Types, reported and not yet enforced (accepted-risks.md): a
      // script sink fed a plain string (innerHTML, a script's src) goes
      // through the default policy (src/lib/trusted-types-boot.ts), and what
      // it refuses is reported to /api/csp-report, where e2e fails on the
      // console line. Every page but the Studio's, which is Sanity's code.
      {
        source: "/:path((?!studio).*)",
        headers: [{ key: "Content-Security-Policy-Report-Only", value: TRUSTED_TYPES }],
      },
      // After the site-wide rule, so this key replaces its (the last match
      // wins). `:path*` matches /studio itself too.
      {
        source: "/studio/:path*",
        headers: [{ key: "Content-Security-Policy", value: csp(true) }],
      },
      // Draft preview, and only that: the Studio's Presentation tool frames the
      // page beside the form, so it may be framed by our own origin, and runs
      // under the Studio's policy, so no analytics records an editor's drafts.
      // Draft mode is a cookie only the enable route sets, after Sanity has
      // checked the editor's secret; a visitor never carries it. Setting it by
      // hand gains nothing but this policy on your own browser.
      {
        source: "/:path*",
        has: [{ type: "cookie", key: "__prerender_bypass" }],
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: csp(true, true) },
        ],
      },
      { source: "/hero/:path*", headers: [publicAssetCache] },
      { source: "/brand/:path*", headers: [publicAssetCache] },
      { source: "/icons/:path*", headers: [publicAssetCache] },
    ];
  },
};

export default withBundleAnalyzer(nextConfig);
