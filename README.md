<p align="center">
  <img src=".github/readme/banner.svg" alt="Smarthaus, residential automation in Dubai" width="100%">
</p>

<p align="center">
  <a href="https://smarthaus.ae"><img alt="Live" src="https://img.shields.io/badge/live-smarthaus.ae-b0804f?style=flat-square&labelColor=14110e"></a>
  <img alt="Next.js 16" src="https://img.shields.io/badge/next.js-16.4-d8c7ac?style=flat-square&logo=nextdotjs&logoColor=d8c7ac&labelColor=14110e">
  <img alt="React 19" src="https://img.shields.io/badge/react-19.3-d8c7ac?style=flat-square&logo=react&logoColor=d8c7ac&labelColor=14110e">
  <img alt="TypeScript strict" src="https://img.shields.io/badge/typescript-strict-d8c7ac?style=flat-square&logo=typescript&logoColor=d8c7ac&labelColor=14110e">
  <img alt="Cloudflare Workers" src="https://img.shields.io/badge/runs_on-cloudflare_workers-d8c7ac?style=flat-square&logo=cloudflare&logoColor=d8c7ac&labelColor=14110e">
  <img alt="Sanity" src="https://img.shields.io/badge/content-sanity-d8c7ac?style=flat-square&logo=sanity&logoColor=d8c7ac&labelColor=14110e">
  <br>
  <img alt="English and Arabic" src="https://img.shields.io/badge/languages-en_·_ar-956a43?style=flat-square&labelColor=14110e">
  <img alt="WCAG 2.2 AA" src="https://img.shields.io/badge/WCAG_2.2-AA-956a43?style=flat-square&labelColor=14110e">
  <img alt="Tests to code 3.5 to 1" src="https://img.shields.io/badge/tests_to_code-3.5_:_1-956a43?style=flat-square&labelColor=14110e">
  <img alt="Line coverage 99.9%" src="https://img.shields.io/badge/line_coverage-99.9%25-956a43?style=flat-square&labelColor=14110e">
  <img alt="11 runtime dependencies" src="https://img.shields.io/badge/runtime_deps-11-956a43?style=flat-square&labelColor=14110e">
</p>

<p align="center">
  <b>The marketing site for Smarthaus</b>, the home automation brand of Maple Technologies, in Dubai.<br>
  Sixty pages, two languages, one conversion: a conversation.
</p>

<p align="center">
  <a href="#-the-thirty-second-version">In short</a> ·
  <a href="#-a-walk-through-the-site">The tour</a> ·
  <a href="#-how-it-is-built">How it is built</a> ·
  <a href="#-two-languages-one-site">Arabic</a> ·
  <a href="#-motion-without-a-library">Motion</a> ·
  <a href="#-fast-safe-accessible-findable">Quality</a> ·
  <a href="#-run-it">Run it</a> ·
  <a href="#-ci-and-the-checks">CI</a> ·
  <a href="#-commands">Commands</a> ·
  <a href="#-branches-and-runbooks">Branches</a>
</p>

---

## ◆ The thirty-second version

A marketing site, not an app: no accounts, no dashboard, no shop. Its whole job is to make Dubai homeowners, interior designers and property investors want to start a conversation, so every page ends at an enquiry form, a site visit booking or a WhatsApp link. The people it is written for do not respond to hype, so the code is held to the same standard as the copy: precise, restrained and verifiable.

```text
 ┌──────────────────────────────────────────────────────────────────────────┐
 │  SMARTHAUS / smarthaus.ae                                                │
 ├──────────────────────────────────────────────────────────────────────────┤
 │  pages       30 routes, each in English at / and in Arabic at /ar        │
 │  rendering   Server Components first, a short list of client islands     │
 │  content     Sanity, every page, both languages; the Studio at /studio   │
 │  motion      CSS + IntersectionObserver + Web Animations API, no library │
 │  leads       Server Action → Zod → honeypot → rate limit → Resend        │
 │  analytics   Clarity (cookieless until a choice), GA4 after an accept    │
 │  runtime     11 production dependencies                                  │
 │  host        Cloudflare Workers through OpenNext, deployed from main     │
 └──────────────────────────────────────────────────────────────────────────┘
```

### By the numbers

Measured on 2026-12-23, the day 2.1.0 and 2.2.0 shipped together.

| What                              | Number                                                       |
| --------------------------------- | ------------------------------------------------------------ |
| Pages built                       | 60: 30 routes in 2 languages, plus a 404 that speaks both    |
| Articles                          | 8, each five minutes or less to read, counted, never typed   |
| Solution pages                    | 8, one for each system Smarthaus installs                    |
| Runtime dependencies              | 11                                                           |
| Lines of code (`src/`, non-blank) | 19,331                                                       |
| Lines of tests                    | 67,650 (46,907 unit, 20,743 end to end): 3.5 for every 1     |
| Line coverage                     | 99.93%, a floor that only ever rises                         |
| Unit tests                        | about 7,600, in 269 suites                                   |
| Browser tests per CI run          | about 4,200, on three devices, in high contrast and at zoom  |
| Homepage JavaScript, gzipped      | 181 KB, down from 196 KB before the sweep                    |
| Homepage HTML, gzipped            | 97 KB, down from 116 KB                                      |
| The whole repository, non-blank   | about 138,000 lines, down from 157,000, with no test dropped |

---

## 🚶 A walk through the site

Every effect below is built from the platform: CSS, a few observers, the Web Animations API and, in two places, a canvas. Each one stops under `prefers-reduced-motion`, and each one has a test that says so.

### The homepage

- **Reeded glass over a blurred ring.** The hero's ground is drawn in raw WebGL2, in under 200 lines (`src/components/HomeHero/GlassCanvas.tsx`): each reed shows a magnified, bent slice of what is behind it, and a soft glow follows a mouse behind the glass, even past the page's column. The stylesheet paints a 3 KB picture of the same scene first, so the canvas only ever sharpens what is already there. One frame when it loads, then frames only while the mouse moves. The shader caps its own brightness so the light text on top keeps its contrast, and a test measures the cap against the colour tokens.
- **An opening, played once per load.** The title arrives word by word, then the subtitle, then the email field, the strip, the nav and the contact bar together, then the proofs and the makers' marks. Everything lands inside five seconds, and a test holds it there. A soft navigation back to `/` finds the hero at rest.
- **A strip of pictures that comes in like a metro.** It slides in from the right edge and settles, then drifts on a CSS animation. Drag it, fling it or swipe a trackpad sideways and it follows your hand through that same animation, then glides to a stop. From lg the page's own scroll glides it too, worked out as one Web Animation the moment the scroll arrives, so a slow phone never flings it. A pause button stops all of it.
- **The makers' marks** drift in a loop below the proofs, slow to a crawl under a pointer, and stop with the same pause button.
- **Figures that roll up** once as they come on screen, blurred while they run, drawn over the real text, which never changes.
- **"The work so far"** fills in one character at a time as you scroll, with nothing but CSS: a scroll-driven animation, `sibling-index()` and `sibling-count()`. Arabic fills a word at a time, since its letters join. Where a browser cannot do it, the line is simply whole.
- **The standards section**, the six protocols Smarthaus installs on, over a gradient that Chromium bakes into a 3 KB picture once, so phones never redraw six blurs while scrolling.
- **The hardware carousel** moves on every five seconds, with a line under the current tab that shows the time left. It waits while it is off screen or under keyboard focus, and has a pause button.
- **Six process sheets** pin to the top of the screen and slide over each other like sheets of paper as you scroll. That is `position: sticky` and source order. No script at all.
- **The package cards**, with the Elevate card's gradient turning slowly under a mouse: two sheets of soft pools, one that only darkens and one that only lightens as far as its own cocoa, so the light copy keeps its contrast at every turn.
- **The enquiry form**, then the three newest articles.

### Everywhere else

- **Solution pages** open from the nav's menu in one native view transition: the menu's picture grows into the page's hero while the old page stays whole until the last moment. Below it, a "Works with" diagram wires the solution to the systems it pairs with. The wiring is pure CSS geometry from four sizes, mirrored by construction, and a glowing bar runs along the picked wire as the pairs take turns. The process cards' drawings come alive once, inside five seconds, as they come on screen.
- **Packages** at `/packages`: four homes' worth of devices, counts and starting prices from the package deck, with a comparison table that lists everything a card leaves out.
- **The blog**: a search that matches every word you type against titles and tags, a tag filter, and reading times counted from the words (238 a minute in English, 138 in Arabic). Nothing is fetched as you type, since the server already sent every article. An editor cannot publish one that reads longer than five minutes. Each language has its own RSS feed.
- **Book a site visit** at `/visit`: choose a day and a part of it, and the team calls you back.
- **The chat box**: our own island, no third-party script. It knows the office hours in Dubai, shows replies under an alias with "Sent" and "Seen by", and can put a staff reply into Arabic with Claude. It is switched on by its environment; with it off, a WhatsApp link stands in its place.
- **WhatsApp links** start the message with the full address of the page you were reading, so whoever answers knows what you were looking at.
- **Ask your AI**: the footer's links open your assistant of choice with a question about Smarthaus already written.
- **The nav** shrinks from a tall bar into a floating glass capsule as you scroll without moving a single pixel of layout (the shrink is one registered custom property), and steps aside once the footer has most of the screen.

### Small things worth finding

- **The loading splash** is a real loader, not a timer. It measures four things, the HTML, the fonts, the pictures on the first screen and hydration, and on a fast device it never shows at all.
- **Pages fade in** over 900ms as you move between them, under a nav and a footer that stand still. That is `@starting-style` and one transition.
- **The 404** draws its heading in particles that scatter around your cursor. The page for an address no route answers speaks English and Arabic at once, because nothing on the server can tell which was meant.
- **High contrast, 200% zoom, a 320px screen**: each has its own tests, and the layout holds in all of them.

---

## 🏛 How it is built

```mermaid
flowchart LR
    subgraph Browser
        P["Server-rendered HTML<br/><sub>en at / · ar at /ar</sub>"]
        I["Client islands<br/><sub>glass · strip · nav · forms · consent · chat</sub>"]
    end

    subgraph Cloudflare["Cloudflare Workers (OpenNext)"]
        RSC["Next.js 16<br/>Server Components"]
        SA["Server Actions<br/><sub>Zod · honeypot · rate limit</sub>"]
        RV["/api/revalidate<br/><sub>signed webhook</sub>"]
        IMG["Image optimiser<br/><sub>our domain only, edge-cached</sub>"]
        R2[("R2<br/><sub>page cache</sub>")]
        D1[("D1<br/><sub>tag cache</sub>")]
    end

    subgraph Sanity["Sanity"]
        D[("production dataset")]
        ST["Studio at /studio"]
    end

    D -- "build + on publish" --> RSC --> P
    RSC <--> R2
    RV --> D1
    D -- pictures --> IMG --> P
    ST -- publish --> D -- webhook --> RV
    P -. hydrate .-> I
    I -- submit --> SA -- Resend --> Inbox[("leads inbox")]
    I -- "wa.me link" --> WA(["WhatsApp"])
```

- **Server first.** Every page is a Server Component. `'use client'` is a short, named list in [`docs/project-guide.md`](docs/project-guide.md#client-components--the-short-list), and each entry earns its place.
- **Pages live under `src/app/[lang]/`.** A rewrite serves `/x` from `/en/x`, and `/en/x` redirects to `/x`, so English keeps its addresses.
- **Rendered at build, refreshed on publish.** Pages are prerendered; a publish in the Studio expires one cache tag, and the next visitor gets the new page. If a re-render throws, the last good page stays up.
- **No database.** A lead is an email, and the mailbox is the system of record. When a CRM exists, that changes. Not before.
- **The browser never talks to Sanity.** Pictures are resized on the server, served from our own domain and kept in Cloudflare's edge cache.
- **The homepage hero** is the third and last canvas in the codebase. The three.js villa and the fluid hero came before it and were deleted in 2.1.0; both rest at the git tag `archive/dormant-heroes`.

### The life of a lead

```mermaid
sequenceDiagram
    autonumber
    actor V as Visitor
    participant F as The form
    participant A as Server Action
    participant R as Resend
    participant M as Leads mailbox
    V->>F: a name, a number, what they want
    F->>A: post, with or without JavaScript
    A->>A: Zod, the honeypot, the rate limit, the duplicate guard
    A->>R: one formatted email
    R->>M: the lead, and the language it was written in
    A-->>V: a confirmation, and a WhatsApp link
```

One network call, one dependency, one thing that can fail, and a runbook for when it does. Validation never reaches the browser: the form's constants live in a Zod-free module, and an end-to-end test checks every script the contact page loads.

### The life of a publish

```mermaid
sequenceDiagram
    autonumber
    actor E as Editor
    participant S as Studio
    participant D as Sanity
    participant W as /api/revalidate
    participant N as IndexNow
    E->>S: change the English and the Arabic
    S->>S: the claims audit, the limits, both languages together
    S->>D: publish
    D->>W: signed webhook
    W->>W: expire the tag; the next visit re-renders
    W->>N: the pages changed in the last five minutes
```

---

## ✍️ Content and languages

Every page's copy, pictures and search metadata live in Sanity, and so do the contact details, the footer, the legal pages and the consent wording. Editors change the site in the Studio; publishing refreshes it within seconds, and a draft can be previewed in place first, click-to-edit included. Layout, behaviour, the primary nav and what must work without Sanity (the error pages, the form's validation) stay in code.

- **One read path.** `src/sanity/fetch.ts` fetches one document at build, cached under one tag; `src/sanity/content.ts` has a getter per document. A missing document fails the build rather than render an empty page.
- **Two languages, one document.** Every field holds `{ en, ar }`. The Studio will not publish an English change without its Arabic, and every limit the English has holds the Arabic too.
- **The schema enforces the rules.** Structured fields only, no page builder, so editors cannot break a layout. The claims audit (`src/sanity/claims.ts`) refuses tiers, awards, "years of experience", superlatives, exclamation marks and em dashes at publish, in both languages.
- **The seed** (`sanity/seed/`) is the content in render shape, in both languages: the `ci` dataset that CI and e2e read, and the unit tests' content. Production was seeded once and belongs to the Studio now: never import the seed into it again.
- **The privacy policy is checked against the code.** `scripts/legal-accuracy.mjs` runs before every build and fails it if a processor the code installs is missing from the published policy.

Details in [`docs/project-guide.md`](docs/project-guide.md#cms--sanity) and its "Locale routing" section.

---

## 🌍 Two languages, one site

Every page is in English at `/` and in Arabic at `/ar`, from the same documents.

- **Right to left by the page's `dir`.** The stylesheets use logical properties only, so the Arabic pages mirror on their own. Anything that moves sideways reads one sign, `--inline-sign` (1, or -1 on an Arabic page), and a test fails on any physical direction that sneaks in.
- **What stays left to right:** the hero strip and the makers' marks, numbers, addresses and the fields that take them.
- **Two faces.** Readex Pro for Arabic, Manrope for everything else, both self-hosted under content-hashed names, and each language preloads only its own. Digits stay Western in both.
- **A toggle, never a redirect.** The contact bar and the footer link each page to its twin, named in its own language. The site never switches language by itself.
- **English slugs everywhere** (`/ar/solutions/cameras`), so one page is one slug in both languages, and search engines get the alternates, the canonical and `og:locale` for each.

---

## 🎞 Motion without a library

CSS transitions and animations, IntersectionObserver, the Web Animations API and the View Transitions API. No GSAP, no Framer Motion, no Lenis, no smooth-scroll library: the JavaScript budget cannot afford them, and reduced motion is simpler when the animation is CSS.

The rule has exactly three exceptions, and the numbers are never reused:

| #   | Where             | What                                                       | Status   |
| --- | ----------------- | ---------------------------------------------------------- | -------- |
| 1   | The 404s          | Particle text on a canvas, loaded only where it is shown   | Standing |
| 2   | The Process rail  | A `requestAnimationFrame` fallback for a horizontal rail   | Retired  |
| 3   | The homepage hero | Reeded glass in raw WebGL2, no loop, frames only on demand | Standing |

Each canvas checks reduced motion in JavaScript, because a stylesheet cannot stop a frame loop, and each keeps the real text in the page for screen readers. The reasoning is in [`docs/project-guide.md`](docs/project-guide.md#motion-stack). There will not be a fourth.

---

## 🧭 Fast, safe, accessible, findable

### Fast on a mid-range phone

- **Measured, not simulated.** Lighthouse runs on a genuinely slowed network and CPU, and calibrates the slowdown to each machine's benchmark so every run emulates the same target phone. Its thresholds live in [`lighthouserc.json`](lighthouserc.json) and nowhere else; accessibility and SEO must score 1.00 on every page it checks.
- **Budgets with teeth.** A first-load JavaScript budget, and the standards' CSS budget held for every prerendered page and for the site as a whole, both checked on every pull request.
- **Code splitting where it pays.** The chat box loads only while the chat is on, the glass only after the page is interactive, the 404's canvas only on the 404. The 2.2.0 sweep took 8 to 16 KB of gzipped JavaScript off every page.
- **Nothing third-party on the first paint.** Clarity loads at idle; GA4 only after an accept.

### Safe by default

- **A strict Content Security Policy**, `default-src 'self'` with one documented widening, and Trusted Types reported on every page. Both report to `/api/csp-report`, which is rate-limited, size-capped and schema-checked.
- **Every form** is validated on the server, guarded by a honeypot and a rate limit, and refuses duplicates.
- **Secrets are Worker secrets**, never in config. A build refuses to bundle a stray `.env` file, and production deploys only from `main`, by CI.
- **The supply chain is watched.** Every CI install produces an SBOM, `pnpm audit` fails the build on a high-severity advisory, and lint rules forbid regex backtracking and import cycles.

### Accessible to everyone

- **WCAG 2.2 AA**, with the AAA criteria that come free adopted on top (no timing, no interruptions, change on request, identify purpose and more), and the ones declined written down with the reason and the trigger to reconsider.
- **axe with every rule** on every route, in both languages, on three devices, plus high contrast and 200% zoom.
- **Every picture has alt text.** None is treated as decoration, and a test fails on any `<img>` without words.
- **Everything that moves by itself can be paused**, and nothing moves at all under reduced motion.

### Found by people and by machines

- **The sitemap is exactly the indexable pages**, in both languages, each dated by its last edit, and a test derives the set from every page's own metadata.
- **Structured data** for the business, each page, each solution, each article and the question pages, kept small enough to stay in budget.
- **`llms.txt`**, with a block of facts read straight from Sanity, and every crawler allowed, AI crawlers included.
- **IndexNow** hears about a publish within seconds.

---

## ⚡ Run it

> **Node 24** (pinned in `engines`, as in CI) and **pnpm 12** (pinned in `packageManager`). An older Node installs, then fails in odd places.

```bash
git clone --recurse-submodules https://github.com/Qera-Studio/smarthaus.git
cd smarthaus
pnpm install
cp .env.example .env.local   # fill in the values below
pnpm dev                     # http://localhost:3000, and http://localhost:3000/ar
```

Cloned without submodules? `git submodule update --init` pulls in `qera-system/`, the standards this repo answers to. Nothing in the build needs it; the docs test does.

<details>
<summary><b>Environment variables</b></summary>
<br>

| Variable                        | Scope  | Purpose                                                                           |
| ------------------------------- | ------ | --------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`          | public | Canonical origin for metadata, share cards and the sitemap                        |
| `NEXT_PUBLIC_SANITY_PROJECT_ID` | public | The Sanity project                                                                |
| `NEXT_PUBLIC_SANITY_DATASET`    | public | `production` on the site; `ci` in CI and e2e, a copy of the seed                  |
| `SANITY_REVALIDATE_SECRET`      | server | Signs the publish webhook that refreshes pages                                    |
| `SANITY_API_TOKEN`              | server | A Viewer token for draft preview; never write access                              |
| `RESEND_API_KEY`                | server | Sends lead emails                                                                 |
| `LEAD_EMAIL`                    | server | The mailbox that receives leads, the system of record                             |
| `LEAD_FROM_EMAIL`               | server | Sender address, on a domain verified in Resend                                    |
| `NEXT_PUBLIC_CLARITY_ID`        | public | Microsoft Clarity. Set in Production; unset, it never loads. Read AGENTS.md first |
| `NEXT_PUBLIC_GA_ID`             | public | Google Analytics 4, after an accept only. Set in Production; unset, never loads   |

For local work, point `NEXT_PUBLIC_SANITY_DATASET` at `ci` unless you mean to read production. `DEPLOY_ENV` is `production` only on the Worker, set by `wrangler.jsonc`; leave it unset here. `pnpm cf:preview` runs a Worker build locally as `local`.

</details>

---

## ✅ CI and the checks

Nothing merges into `main` on trust. Every job below is a required status, enforced by a repository ruleset with an empty bypass list, and runs on every pull request into it.

| Job                    | What it proves                                                                                                               |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `static`               | ESLint, `tsc`, `pnpm audit`, a production build of every page in both languages, the cascade layer order, and the CSS budget |
| `unit`                 | Jest + RTL with coverage, the coverage gate, the 2.5:1 test-ratio gate, and the docs against the repo and qera-system        |
| `e2e (Desktop Chrome)` | Playwright + axe on every route, English and Arabic                                                                          |
| `e2e (iPhone 17)`      | The same suite, WebKit, 402 px wide                                                                                          |
| `e2e (Galaxy S24)`     | The same suite, Chromium, 360 px wide                                                                                        |
| `e2e-extra`            | `forced-colors` and 200% zoom, then the footer with the chat off                                                             |
| `lighthouse`           | Lighthouse CI on the production build: `/`, `/ar`, `/packages`, `/contact`, `/visit`, a solution page and an article, mobile |
| `workers`              | The pull request's own Worker, built, answering and sending its headers                                                      |

`delivery` also runs on every pull request and is deliberately not required: it sends one real email through Resend, so a broken key, domain or quota shows without blocking code that did not cause it. Every other e2e job writes its emails to `.e2e-mail/` and reads them back.

**Tests.** Every line of code carries two and a half lines of test, written for edge cases, quirks and bugs, never to reach the number (`pnpm test:ratio` prints where it stands). Every line a pull request adds or changes must run in a unit test, and global coverage only goes up. Unit tests fail on any `console.error` or `warn`, and on any CSS Module key that does not exist. A test that passes only on a retry counts as a failure, and a failing test is reported, never retried, skipped or softened.

Locally, Husky runs ESLint, Prettier and `tsc` on commit, and the unit suite and both gates on push.

---

## 🧰 Commands

| Command               | Does                                                                                      |
| --------------------- | ----------------------------------------------------------------------------------------- |
| `pnpm dev`            | Dev server (Turbopack)                                                                    |
| `pnpm build`          | The privacy-policy accuracy gate, the third-party notices, then a production build        |
| `pnpm start`          | Serve the production build                                                                |
| `pnpm lint`           | `eslint .` (`next lint` no longer exists in Next 16)                                      |
| `pnpm format`         | Prettier over the repo                                                                    |
| `pnpm typecheck`      | `next typegen`, then `tsc --noEmit`                                                       |
| `pnpm test`           | Jest unit suite                                                                           |
| `pnpm test:coverage`  | Jest with coverage                                                                        |
| `pnpm test:e2e`       | Playwright across all device projects                                                     |
| `pnpm test:lhci`      | Calibrated Lighthouse CI against a local production build                                 |
| `pnpm test:ratio`     | Measure the code-to-test line ratio                                                       |
| `pnpm coverage:gate`  | Check coverage against the baseline and the changed lines                                 |
| `pnpm coverage:raise` | Raise `coverage-baseline.json` after adding tests (only goes up)                          |
| `pnpm sanity:seed`    | Write the seed to `sanity/seed/out/` for importing into the `ci` dataset                  |
| `pnpm cf:build`       | Build the Worker with OpenNext                                                            |
| `pnpm cf:preview`     | Run the Worker build locally                                                              |
| `pnpm analyze`        | Turbopack's bundle analyser (`next analyze`): every route's modules and why each is there |

Production is never deployed from a laptop: a merge to `main` deploys it, through [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

---

## 🗺 Project layout

```text
smarthaus/
├── src/
│   ├── app/              [lang]/ pages · the global 404 · robots · sitemap · feeds · /api · the Studio
│   ├── components/       one folder per component, each with its module.scss and __tests__
│   ├── sanity/           schema · the read path · localize · the claims audit · Studio config
│   ├── content/          what stays in code: the interface's words in both languages
│   ├── lib/              locale helpers, the consent record, analytics loaders, the chat, the forms
│   └── styles/           tokens, reset, mixins, cascade layers
├── sanity/seed/          the content in render shape, in both languages
├── public/               pictures, the brand's marks, icons, fonts
├── e2e/                  Playwright specs, one per surface
├── scripts/              the gates, legal accuracy, layer order, CSS budget, Lighthouse, bakes
├── docs/                 the project guide, the checklist, the accepted risks, the audit, the runbooks
├── qera-system/          ⟵ submodule: the standards (read-only from here)
├── worker.js             the Worker's entry: OpenNext, plus the image cache
├── AGENTS.md             engineering rules: how
└── CLAUDE.md             project orientation: who, what, why
```

**Routes**, each in English and under `/ar`: `/`, `/about`, `/contact`, `/visit`, `/packages` (`/pricing` redirects there), `/faq`, `/blog` and one page per article, eight solution pages at `/solutions/<id>`, `/privacy`, `/terms`, `/accessibility` and `/cookie-preferences`. Placeholders until their content is written: `/solutions`, `/designers`, `/developers`. `/studio` is the Studio. A page with "Show in search" off in the Studio is `noindex` and out of the sitemap.

---

## 🚫 Things you will not find here

- **A database.** A lead is an email.
- **An animation library.** See above.
- **three.js.** It left with the villa, which rests at `archive/dormant-heroes`.
- **A tracking script before a choice.** Clarity runs without cookies until the visitor decides; GA4 waits for an accept.
- **A chat widget SDK.** The chat box is ours.
- **A page builder.** Editors fill slots; code owns layout.
- **`!important`**, outside the one reduced-motion reset that needs it.
- **`padding-left`.** Logical properties only, or the Arabic pages break.
- **`var()` inside a CSS shorthand.** One missing token silently kills the whole declaration.
- **An exclamation mark in the copy.** The Studio refuses it.
- **"Ten years of experience."** Nothing is claimed that cannot be shown today.
- **Stock photos of smart homes.** The pictures are AI images made for Smarthaus, residential Dubai in a warm grade, each approved by the client.
- **A redirect by browser language.** A toggle, never a redirect.

---

## 📐 Where the rules live

This repo answers to [`qera-system/`](qera-system/), nine documents with a fixed precedence, which the System Charter sets (`qera-system/charter/system-charter.md`). When two rules disagree, the one the charter ranks higher wins. Before writing any threshold into this repo, check `qera-system/charter/owned-facts-register.md`: if another document owns the number, point to it, don't copy it. How the project measures against every one of those documents is in [`docs/system-audit.md`](docs/system-audit.md).

| Read                                                             | For                                                                                                                                               |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`CLAUDE.md`](CLAUDE.md)                                         | The rules: standards, the client, voice, look, accessibility floors, performance targets, how we work                                             |
| [`AGENTS.md`](AGENTS.md)                                         | The engineering rules: SCSS, CSP, CMS, claims, git, dependencies, testing policy                                                                  |
| [`docs/project-guide.md`](docs/project-guide.md)                 | The detail behind both: readers, pages, accessibility tables, components, CMS, claims list, history                                               |
| [`docs/checklist.md`](docs/checklist.md)                         | The master checklist: every open task, numbered                                                                                                   |
| [`docs/checklist-done.md`](docs/checklist-done.md)               | The checklist's done and dropped rows, by the same numbers                                                                                        |
| [`docs/updates/2.1.0.md`](docs/updates/2.1.0.md)                 | The detail behind each open task; the decisions behind each risk in `docs/launch-gate/accepted-risks.md`                                          |
| [`docs/accessibility-records.md`](docs/accessibility-records.md) | The accessibility records the standards ask for: the legal trigger, EU exposure, the screen-reader matrix, owner, upkeep and the remediation plan |

---

## 🌿 Branches and runbooks

```text
 short-lived branch  ──PR──▶  main  ──▶  Cloudflare production
                                ▲
                         all CI checks
```

`main` is the one branch, and production. Every change is a short-lived branch from it, merged back by pull request once every check is green and deleted on merge. No other branches. Commits are imperative, lowercase, and explain **why**. A bad deploy rolls back in seconds with `wrangler rollback`.

When something needs doing by hand, or has gone wrong:

| Situation                                       | Runbook                                                                   |
| ----------------------------------------------- | ------------------------------------------------------------------------- |
| Shipping, or undoing a bad release              | [Deploy and roll back](docs/runbooks/deploy-and-rollback.md)              |
| A lead did not arrive                           | [Lead delivery failure](docs/runbooks/lead-delivery-failure.md)           |
| The Resend key may be exposed, or is due        | [Rotate the Resend key](docs/runbooks/rotate-resend-key.md)               |
| The banner asks for something new               | [Bump the consent version](docs/runbooks/consent-version-bump.md)         |
| A new page                                      | [Add a route](docs/runbooks/adding-a-route.md)                            |
| The shared rate limit, and the edge             | [Rate limit](docs/runbooks/rate-limit.md)                                 |
| A dependency is compromised                     | [Compromised dependency](docs/runbooks/compromised-dependency.md)         |
| The chat box: turning it on, staff, faults      | [Chat box](docs/runbooks/chat-box.md)                                     |
| Someone asks about their data                   | [Requests from people about their data](docs/runbooks/rights-requests.md) |
| A breach of personal data, or a suspected one   | [Breach log template](docs/runbooks/breach-log.md)                        |
| Personal data past the privacy policy's periods | [Deleting what is past its time](docs/runbooks/retention.md)              |
| Publishing in the Studio                        | [Editing in the Studio](docs/runbooks/editing-in-the-studio.md)           |

---

## 🗓 Releases

The footer shows the release that is live, the version in `package.json`: a release raises it in its own pull request.

| Version         | Live       | What it brought                                                                                                                                                                                                                                   |
| --------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.0.0           | 2026-11-21 | The first release: every page's content in Sanity, the reeded-glass hero, eight solution pages, the blog, pricing and the consent banner                                                                                                          |
| 2.1.0 and 2.2.0 | 2026-12-23 | Cloudflare Workers, every page in Arabic, a design pass across the site, the site visit page, the chat box, and a sweep that took 19,000 lines out with no test dropped                                                                           |
| 2.2.1           | 2026-12-24 | The client's corrections (the founding year, the new number, the visit form's area, the lead inbox), phone fixes to the hero, forms and privacy tables, BroadLink in the hero's rail, the version in the footer, and the Studio out of the Worker |

<br>

<p align="center">
  <sub>Built by <b>Qera Studio</b> for <b>Maple Technologies</b> · Dubai</sub>
</p>
