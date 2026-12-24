import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,

  // The 404 for an address no page answers (src/app/global-not-found.tsx):
  // under the [lang] root layout, a notFound() thrown on request leaves an
  // empty shell, blank without JavaScript. e2e/not-found.spec.ts holds it.
  experimental: { globalNotFound: true },

  images: {
    // WebP only (Shivanshu, 2026-09-27): an AVIF encode on CI's Linux hung and
    // never answered for the rest of the run. This decides Cloudflare's Images
    // binding too; e2e/infra.spec.ts holds it.
    formats: ["image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    // Sanity's pictures, fetched on the server and served from our domain, so
    // the marketing CSP stays closed and the privacy policy's "Sanity sees
    // nothing about you" stays true. Only the build's dataset, and no query
    // string: each new one is a billed Cloudflare Images transformation.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn.sanity.io",
        pathname: `/images/${process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ?? "nqc5m5ls"}/${process.env.NEXT_PUBLIC_SANITY_DATASET ?? "production"}/**`,
        search: "",
      },
    ],
  },

  // /index served the homepage with a 200, and /apple-touch-icon.png, which
  // some clients ask for unprompted, the 242KB 404 page.
  async redirects() {
    return [
      { source: "/index", destination: "/", permanent: true },
      // English has no prefix: /en exists only inside the app (the rewrite below).
      { source: "/en", destination: "/", permanent: true },
      { source: "/en/:path*", destination: "/:path*", permanent: true },
      { source: "/apple-touch-icon.png", destination: "/apple-icon.png", permanent: true },
      // Pricing became Packages (Shivanshu, 2026-12-12).
      { source: "/pricing", destination: "/packages", permanent: true },
      { source: "/ar/pricing", destination: "/ar/packages", permanent: true },
      {
        source: "/apple-touch-icon-precomposed.png",
        destination: "/apple-icon.png",
        permanent: true,
      },
    ];
  },

  // English answers at the root, rewritten to /en inside src/app/[lang]. After
  // the files, so public/, robots.txt and the sitemap are served as they are,
  // and before the dynamic routes, so /about is never read as a language.
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [
        // The static Studio (public/studio, checklist 264) under `next start`
        // and `next dev`, as src/lib/studio-assets.ts serves it on the Worker:
        // its page for every route it draws itself, and a missing file a 404.
        // Here, not in fallback, which comes after [lang] has read /studio as
        // a language and answered 404.
        { source: "/studio", destination: "/studio/index.html" },
        { source: "/studio/:path((?!static/).*)", destination: "/studio/index.html" },
        { source: "/", destination: "/en" },
        {
          source: "/:path((?!ar(?:/|$)|en(?:/|$)|api/|studio(?:/|$)|_next/).+)",
          destination: "/en/:path",
        },
      ],
    };
  },

  async headers() {
    // The e2e server is plain HTTP on loopback, where HSTS and
    // upgrade-insecure-requests make WebKit refuse every asset. Never set
    // PLAYWRIGHT outside the Playwright webServer command.
    const isE2E = Boolean(process.env["PLAYWRIGHT"]);

    // script-src 'unsafe-inline': Next emits inline scripts, and a nonce would
    // force dynamic rendering. Accepted as a permanent risk
    // (docs/launch-gate/accepted-risks.md, Shivanshu, 2026-12-12); revisit if
    // the site adds authentication or user-generated content. Never add a hash
    // or nonce: browsers then ignore 'unsafe-inline' and block Next's scripts.
    // Microsoft Clarity (consent-content-deck.md §8): open only once its id is
    // set. Its ingest hosts vary, hence the wildcard; c.bing.com is its cookie sync.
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

    // The Studio's origins: Sanity's API over https and wss, its CDN, the
    // sign-in providers' avatars, blob: upload previews, and sanity-cdn.com's
    // version check (JSON, so connect-src only). /studio only, and without
    // Clarity and GA4, so no session recording sees an editor's work.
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
        // 'unsafe-eval' for React's dev-only callstacks; never in production.
        // No 'wasm-unsafe-eval' or worker-src: the villa hero's Draco decoder
        // needed both, and needs them back if it returns (docs/project-guide.md,
        // three.js).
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
        // Not under PLAYWRIGHT: WebKit upgrades loopback's scripts to https,
        // the page never hydrates, and every client test checks a dead page
        // while server-rendered assertions still pass. Chromium exempts loopback.
        ...(isE2E ? [] : ["upgrade-insecure-requests"]),
        // report-to for Chromium (the Reporting-Endpoints header), report-uri
        // for Firefox and Safari. Same endpoint.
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

    // public/ assets: a day, then a week stale-while-revalidate (Performance
    // System §8). Not `immutable`, which §8 reserves for fingerprinted files:
    // these keep their names when they change.
    const publicAssetCache = {
      key: "Cache-Control",
      value: "public, max-age=86400, stale-while-revalidate=604800",
    };
    // The faces in public/fonts/ are fingerprinted: each name carries its
    // content's hash (src/styles/__tests__/fonts.test.ts).
    const fingerprintedCache = {
      key: "Cache-Control",
      value: "public, max-age=31536000, immutable",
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

          // Restricts which browser features this site can access. Omits
          // deprecated directives (interest-cohort, browsing-topics,
          // ambient-light-sensor). No bluetooth: Chrome on Linux logs it as
          // unrecognized on every page, failing CI's console gate, and its
          // default is 'self', which frames no other origin.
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

          // Isolates the browsing context (Security System §8). No popup needs
          // a handle back; external links open with rel="noopener".
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin",
          },

          // No Cross-Origin-Embedder-Policy (Shivanshu, 2026-12-12): nothing
          // needs isolation. WebKit's note about it is allowed in e2e/console.ts.

          // For report-to csp-endpoint; src/app/api/csp-report/route.ts receives them.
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
      // plain string at a script sink goes through the default policy
      // (src/lib/trusted-types.ts), and e2e fails on what it reports. Not the
      // Studio, which is Sanity's code.
      {
        source: "/:path((?!studio).*)",
        headers: [{ key: "Content-Security-Policy-Report-Only", value: TRUSTED_TYPES }],
      },
      // After the site-wide rule, so this key replaces its (the last match
      // wins). `:path*` matches /studio itself too.
      // public/_headers gives the static Studio the same on the Worker
      // (src/__tests__/headers-file.test.ts).
      {
        source: "/studio/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp(true) },
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
      // Draft preview: the Studio's Presentation tool frames the page, under the
      // Studio's policy, so no analytics records drafts. Only the enable route
      // sets the cookie, after Sanity checks the secret; forged, it gains
      // nothing but this policy in one's own browser.
      {
        source: "/:path*",
        has: [{ type: "cookie", key: "__prerender_bypass" }],
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: csp(true, true) },
        ],
      },
      { source: "/fonts/:path*", headers: [fingerprintedCache] },
      { source: "/hero/:path*", headers: [publicAssetCache] },
      { source: "/brand/:path*", headers: [publicAssetCache] },
      { source: "/icons/:path*", headers: [publicAssetCache] },
    ];
  },
};

export default nextConfig;
