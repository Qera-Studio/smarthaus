<p align="center">
  <img src=".github/readme/banner.svg" alt="Smarthaus, residential automation in Dubai" width="100%">
</p>

<p align="center">
  <a href="https://smarthaus.ae"><img alt="Live" src="https://img.shields.io/badge/live-smarthaus.ae-b0804f?style=flat-square&labelColor=14110e"></a>
  <img alt="Next.js 16" src="https://img.shields.io/badge/next.js-16.4-d8c7ac?style=flat-square&logo=nextdotjs&logoColor=d8c7ac&labelColor=14110e">
  <img alt="React 19" src="https://img.shields.io/badge/react-19.3-d8c7ac?style=flat-square&logo=react&logoColor=d8c7ac&labelColor=14110e">
  <img alt="TypeScript strict" src="https://img.shields.io/badge/typescript-strict-d8c7ac?style=flat-square&logo=typescript&logoColor=d8c7ac&labelColor=14110e">
  <img alt="Sanity" src="https://img.shields.io/badge/content-sanity-d8c7ac?style=flat-square&logo=sanity&logoColor=d8c7ac&labelColor=14110e">
  <img alt="English and Arabic" src="https://img.shields.io/badge/languages-en_·_ar-956a43?style=flat-square&labelColor=14110e">
  <img alt="WCAG 2.2 AA" src="https://img.shields.io/badge/WCAG_2.2-AA-956a43?style=flat-square&labelColor=14110e">
</p>

<p align="center">
  <b>The marketing site for Smarthaus</b>, the home automation brand of Maple Technologies, in Dubai.<br>
  Every page ends at one conversion: a conversation.
</p>

<p align="center">
  <a href="#-what-this-is">What this is</a> ·
  <a href="#-run-it">Run it</a> ·
  <a href="#-how-it-is-built">How it is built</a> ·
  <a href="#-content-and-languages">Content</a> ·
  <a href="#-ci-and-the-checks">CI</a> ·
  <a href="#-commands">Commands</a> ·
  <a href="#-where-the-rules-live">Rules</a> ·
  <a href="#-branches-and-runbooks">Branches</a>
</p>

---

## ◆ What this is

A marketing site, not an app: no accounts, no dashboard, no shop. It exists to make Dubai homeowners and interior designers want to start a conversation, so every page ends at an enquiry form or a WhatsApp link. Its readers do not respond to hype, and the code is held to the same standard as the copy: precise, restrained, verifiable.

```text
 ┌──────────────────────────────────────────────────────────────────────┐
 │  SMARTHAUS / smarthaus.ae                                            │
 ├──────────────────────────────────────────────────────────────────────┤
 │  pages       English at /, Arabic at /ar, from the same documents    │
 │  rendering   Server Components first, a short list of client islands │
 │  content     Sanity, every page; the Studio at /studio               │
 │  motion      CSS + IntersectionObserver + Web Animations API         │
 │  leads       Server Action → Zod → honeypot → rate limit → Resend    │
 │  analytics   Clarity (cookieless to a choice), GA4 after an accept   │
 │  runtime     11 production dependencies                              │
 │  host        Cloudflare Workers: production from main, by CI         │
 └──────────────────────────────────────────────────────────────────────┘
```

Read [`CLAUDE.md`](CLAUDE.md) next for who the site is for and why it looks the way it does, then [`AGENTS.md`](AGENTS.md) before changing code. Both hold rules only; the detail behind them is in [`docs/project-guide.md`](docs/project-guide.md).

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

## 🏛 How it is built

```mermaid
flowchart LR
    subgraph Browser
        P["Server-rendered HTML<br/><sub>en at / · ar at /ar</sub>"]
        I["Client islands<br/><sub>glass · strip · nav · forms · consent</sub>"]
    end

    subgraph Cloudflare["Cloudflare Workers (OpenNext)"]
        RSC["Next.js 16<br/>Server Components"]
        SA["Server Actions<br/><sub>Zod · honeypot · rate limit</sub>"]
        RV["/api/revalidate<br/><sub>signed webhook</sub>"]
        IMG["Image optimiser<br/><sub>Images binding, our domain only</sub>"]
    end

    subgraph Sanity["Sanity (nqc5m5ls)"]
        D[("production dataset")]
        ST["Studio at /studio"]
    end

    D -- "build + on publish" --> RSC --> P
    D -- pictures --> IMG --> P
    ST -- publish --> D -- webhook --> RV --> RSC
    P -. hydrate .-> I
    I -- submit --> SA -- Resend --> Inbox[("leads inbox")]
    I -- "wa.me link" --> WA(["WhatsApp"])
```

- **Server first.** Every page is a Server Component. `'use client'` is a short, named list in [`docs/project-guide.md`](docs/project-guide.md#client-components--the-short-list), and each entry earns its place.
- **Pages live under `src/app/[lang]/`.** A rewrite serves `/x` from `/en/x`, and `/en/x` redirects to `/x`, so English keeps its addresses. An address no page answers gets `src/app/global-not-found.tsx`, in both languages at once.
- **No database.** A lead is an email. When a CRM exists, that changes. Not before.
- **The browser never talks to Sanity.** Pictures go through Next's image optimiser on our own domain.
- **CSP is `default-src 'self'`**, plus the Clarity and Google hosts while their ids are set, and one widening, `'unsafe-inline'`, an accepted risk reasoned in [`next.config.ts`](next.config.ts). Trusted Types runs beside it, report-only; both report to `/api/csp-report`. `/studio` and draft preview have a policy of their own.
- **Analytics.** GA4 loads only after an accept; Clarity runs without cookies before a choice and not at all after a decline. Both have been live since 2026-11-21, ahead of counsel's review: AGENTS.md, "Analytics", says what is still open.
- **The homepage hero** is reeded glass drawn in raw WebGL2 over a picture the stylesheet paints first (`src/components/HomeHero/`). The three.js villa and the fluid hero came before it, and were deleted in 2.1.0; both are at the git tag `archive/dormant-heroes`.

---

## ✍️ Content and languages

Every page's copy, pictures and search metadata live in Sanity, and so do the contact details, the footer, the legal pages and the consent wording. Editors change the site in the Studio; publishing refreshes it within seconds through the signed webhook, and a draft can be previewed in place first. Layout, behaviour, the primary nav and what must work without Sanity (the error pages, the form's validation) stay in code.

- **One read path.** `src/sanity/fetch.ts` fetches one document at build, cached under one tag; `src/sanity/content.ts` has a getter per document. A missing document fails the build rather than render an empty page.
- **Two languages, one document.** Every field holds `{ en, ar }`. The Studio will not publish an English change without its Arabic, and the claims audit (`src/sanity/claims.ts`) reads both. The words that stay in code are in one typed table, `src/content/ui.ts`.
- **The schema enforces the rules.** Structured fields only, no page builder. The claims audit refuses tiers, awards, superlatives, exclamation marks and em dashes at publish; search metadata is checked against the SEO System's lengths.
- **The seed** (`sanity/seed/`) is the content as first migrated, in both languages: the `ci` dataset that CI and e2e read, and the unit tests' content. Production was seeded once and is the Studio's now: never import the seed into it again.
- **The privacy policy is checked against the code.** `scripts/legal-accuracy.mjs` runs before every build and fails it if a processor the code installs is missing from the published policy.

Details in [`docs/project-guide.md`](docs/project-guide.md#cms--sanity) and its "Locale routing" section.

---

## ✅ CI and the checks

Nothing merges into `latest` or `main` on trust. Every job below is a required status, enforced by the `protect latest and main` ruleset, and runs on every pull request into either branch.

| Job                    | What it proves                                                                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `static`               | ESLint, `tsc`, a production build of every page in both languages, the cascade layer order, and the CSS budget        |
| `unit`                 | Jest + RTL with coverage, the coverage gate, the 1:2.5 test-ratio gate, and the docs against the repo and qera-system |
| `e2e (Desktop Chrome)` | Playwright + axe on every route, English and Arabic                                                                   |
| `e2e (iPhone 17)`      | The same suite, WebKit, 402 px wide                                                                                   |
| `e2e (Galaxy S24)`     | The same suite, Chromium, 360 px wide                                                                                 |
| `e2e-extra`            | `forced-colors` and 200% zoom, then the footer with the chat off                                                      |
| `lighthouse`           | Lighthouse CI on the production build: `/`, `/packages`, `/contact`, `/visit`, a solution page and an article, mobile |

`delivery` also runs on every pull request and is deliberately not required: it sends one real email through Resend, so a broken key, domain or quota shows without blocking code that did not cause it. Every other e2e job writes its emails to `.e2e-mail/` and reads them back.

**Lighthouse thresholds** live in [`lighthouserc.json`](lighthouserc.json) and nowhere else. Accessibility and SEO must score 1.00. The performance score and blocking time are warnings until field data decides them, an accepted risk recorded in `docs/launch-gate/accepted-risks.md`. Runs are measured, not simulated, and calibrated so every machine emulates one target phone.

**Tests.** Every line of code carries two and a half lines of test (three until 2026-12-18), written for edge cases, quirks and bugs, never to reach the number. The tree passes at 2.5:1 (`pnpm test:ratio` prints where it stands); below it, each pull request must meet 2.5:1 on its own diff and must not lower the overall ratio. Every line it adds or changes must run in a unit test, and global coverage only goes up. Unit tests fail on any `console.error` or `warn`, and on any CSS Module key that does not exist. A failing test is reported, never retried, skipped or softened.

Locally, Husky runs ESLint, Prettier and `tsc` on commit, and the unit suite and both gates on push.

---

## 🧰 Commands

| Command               | Does                                                                                      |
| --------------------- | ----------------------------------------------------------------------------------------- |
| `pnpm dev`            | Dev server (Turbopack)                                                                    |
| `pnpm build`          | The privacy-policy accuracy gate, the third-party notices, then a production build        |
| `pnpm start`          | Serve the production build                                                                |
| `pnpm lint`           | `eslint .` (`next lint` no longer exists in Next 16)                                      |
| `pnpm typecheck`      | `next typegen`, then `tsc --noEmit`                                                       |
| `pnpm test`           | Jest unit suite                                                                           |
| `pnpm test:coverage`  | Jest with coverage                                                                        |
| `pnpm test:e2e`       | Playwright across all device projects                                                     |
| `pnpm test:lhci`      | Calibrated Lighthouse CI against a local production build                                 |
| `pnpm test:ratio`     | Measure the code-to-test line ratio                                                       |
| `pnpm coverage:gate`  | Check coverage against the baseline and the changed lines                                 |
| `pnpm coverage:raise` | Raise `coverage-baseline.json` after adding tests (only goes up)                          |
| `pnpm sanity:seed`    | Write the seed to `sanity/seed/out/` for importing into the `ci` dataset                  |
| `pnpm analyze`        | Turbopack's bundle analyser (`next analyze`): every route's modules and why each is there |

---

## 🗺 Project layout

```text
smarthaus/
├── src/
│   ├── app/              [lang]/ pages · the global 404 · robots · sitemap · /api · the Studio
│   ├── components/       one folder per component, each with its module.scss and __tests__
│   ├── sanity/           schema · the read path · localize · the claims audit · Studio config
│   ├── content/          what stays in code: the interface's words, the scene manifest
│   ├── lib/              Zod schemas, locale helpers, consent record, analytics loaders
│   └── styles/           tokens, reset, cascade layers
├── sanity/seed/          the content as migrated, in both languages
├── public/               pictures, the brand's marks, icons
├── e2e/                  Playwright specs, one per surface
├── scripts/              the gates, legal accuracy, layer order, CSS budget, Lighthouse, bakes
├── docs/                 the project guide, the checklist, the accepted risks, the legal records, the runbooks
├── qera-system/          ⟵ submodule: the standards (read-only from here)
├── AGENTS.md             engineering rules: how
└── CLAUDE.md             project orientation: who, what, why
```

**Routes**, each in English and under `/ar`: `/`, `/about`, `/contact`, `/packages` (`/pricing` redirects there), `/faq`, `/blog` and one page per article, eight solution pages at `/solutions/<id>`, `/privacy`, `/terms`, `/accessibility` and `/cookie-preferences`. Placeholders until their content is written: `/solutions`, `/designers`, `/developers`. `/studio` is the Studio. A page with "Show in search" off in the Studio is `noindex` and out of the sitemap.

---

## 📐 Where the rules live

This repo answers to [`qera-system/`](qera-system/), nine documents with a fixed precedence:

```text
 1 Legal  ▸  2 Security  ▸  3 Accessibility  ▸  4 Engineering  ▸  5 Performance  ▸  6 SEO  ▸  7 Design
```

When two rules disagree, the lower number wins. Before writing any threshold into this repo, check `qera-system/charter/owned-facts-register.md`: if another document owns the number, point to it, don't copy it.

| Read                                                             | For                                                                                                                                               |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`CLAUDE.md`](CLAUDE.md)                                         | The rules: standards, the client, voice, look, accessibility floors, performance targets, how we work                                             |
| [`AGENTS.md`](AGENTS.md)                                         | The engineering rules: SCSS, CSP, CMS, claims, git, dependencies, testing policy                                                                  |
| [`docs/project-guide.md`](docs/project-guide.md)                 | The detail behind both: readers, pages, accessibility tables, components, CMS, claims list, history                                               |
| [`docs/checklist.md`](docs/checklist.md)                         | The master checklist: every open task, numbered                                                                                                   |
| [`docs/checklist-done.md`](docs/checklist-done.md)               | The checklist's done and dropped rows, by the same numbers                                                                                        |
| [`docs/updates/2.1.0.md`](docs/updates/2.1.0.md)                 | The detail behind each open task; the decisions behind each risk in `docs/launch-gate/accepted-risks.md`                                          |
| [`docs/accessibility-records.md`](docs/accessibility-records.md) | The accessibility records the standards ask for: the legal trigger, EU exposure, the screen-reader matrix, owner, upkeep and the remediation plan |

**Five rules that surprise people:**

1. **No GSAP, Framer Motion, Lenis, or React Three Fiber.** Two canvas exceptions stand (the second is retired), each argued in docs/project-guide.md; there will not be a fourth.
2. **Logical properties only.** `padding-inline`, never `padding-left`, so the Arabic pages turn over without a stylesheet of their own.
3. **No `var()` inside CSS shorthands.** One missing token silently kills the whole declaration.
4. **No claim without a source.** No invented heritage, no unconfirmed partner, no figure nobody can show. What is confirmed, and when, is listed in docs/project-guide.md; the Studio refuses the rest.
5. **No stock photos of smart homes, in the long run.** The stock on the site today is marked temporary in the Studio, and tests fail once the last mark is cleared.

---

## 🌿 Branches and runbooks

```text
 version/<x>  ──PR──▶  latest  ──PR──▶  main  ──▶  Cloudflare production
                          ▲               ▲
                  all CI checks    all CI checks
```

`main` is production and `latest` is staging. Each release is built on a branch of its own, which reaches `latest` and then `main` by pull request and is deleted once the release is live: 2.0.0 on `version/2.0.0`, 2.1.0 on `version/2.1.0`. No other branches. Commits are imperative, lowercase, and explain **why**.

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

<br>

<p align="center">
  <sub>Built by <b>Qera Studio</b> for <b>Maple Technologies</b> · Dubai</sub>
</p>
