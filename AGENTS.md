<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

---

# AGENTS.md — Smarthaus Engineering Rules

> Rules only. The detail behind them, every component's record, and the history of each decision is in [`docs/project-guide.md`](docs/project-guide.md), Part 2. Everything the standards system covers is deferred to `qera-system/`. Read `CLAUDE.md` for who, what and why.

---

## Where to look

Before guessing a rule, check the owning document.

| Concern                                       | Document                                                    | Key sections                                                |
| --------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------- |
| Legal, privacy, PDPL, breach clocks           | `qera-system/systems/1-legal-system.md`                     | §6 (consent/cookies), §8 (breach)                           |
| Security headers, CSP, deps, SSRF             | `qera-system/systems/2-security-system.md`                  | §1 (auth), §8 (headers), §12 (deps)                         |
| WCAG conformance, contrast, motion, a11y      | `qera-system/systems/3-accessibility-system.md`             | §4 (contrast), §5 (keyboard), §16 (motion)                  |
| TypeScript, deps policy, AI code, testing     | `qera-system/systems/4-engineering-system.md`               | §16 (types), §17 (testing), §20 (AI coding), §24 (deps)     |
| CWV, budgets, fonts, images, animation        | `qera-system/systems/5-performance-system.md`               | §0 (budgets), §1 (CWV), §2 (images)                         |
| Meta, schema, crawl, AEO/GEO, AI crawlers     | `qera-system/systems/6-seo-system.md`                       | §0a (AI crawlers), §2 (meta), §9 (schema), §18-19 (AEO/GEO) |
| Tokens, typography, spacing, dark patterns    | `qera-system/systems/7-design-system.md`                    | §9 (tokens), §12a (dark patterns), §15 (spacing)            |
| Kill List (every deploy), Full Sweep (launch) | `qera-system/gates/launch-gate.md`                          | The Kill List section: its size is the gate's to state      |
| Token architecture, layers, components, SCSS  | `qera-system/implementations/design-system-architecture.md` | §1 (layers), §2 (tokens), §9 (enforcement)                  |
| Thresholds that cross documents               | `qera-system/charter/owned-facts-register.md`               | Check before writing any number                             |

---

## Next.js 16 — read the docs, not your memory

**`node_modules/next/dist/docs/`** is the source of truth for framework APIs. This version has breaking changes from what models are trained on:

- `proxy` replaces `middleware` for request interception
- `PageProps` and `LayoutProps` are global type helpers — use them
- `params` and `searchParams` are async — `await` them
- `next lint` is removed — use `eslint .` directly
- Turbopack is the default dev bundler — no `sassOptions.includePaths` (use relative `@use` paths)

**Before writing any Next.js API call, route handler, or config change:** check the docs directory. Do not rely on training data.

---

## SCSS rules — Turbopack constraints

### No `sassOptions.includePaths`

Turbopack does not support `sassOptions.includePaths` or `sassOptions.additionalData`. All `@use` statements must use **relative paths**.

### Import depth table

| File location                              | Import path for `_variables.scss`       |
| ------------------------------------------ | --------------------------------------- |
| `src/styles/globals.scss`                  | `@use 'variables' as *`                 |
| `src/app/[lang]/error.module.scss`         | `@use '../../styles/variables' as *`    |
| `src/app/[lang]/contact/page.module.scss`  | `@use '../../../styles/variables' as *` |
| `src/components/Button/Button.module.scss` | `@use '../../styles/variables' as *`    |

One more `../` per directory level below these. Every file named here exists; `src/__tests__/docs-consistency.test.ts` fails if one is moved.

### No stale compiled CSS

`.gitignore` includes `*.module.css` and `*.module.css.map`. If you see compiled CSS files tracked by git or lingering in the working tree, delete them — they are Turbopack/webpack artefacts that can serve stale styles.

### SCSS conventions (project-level, on top of design-system architecture spec)

- All sizing, colour, spacing, and z-index values via tokens (`var(--token)` or SCSS variable) — no magic numbers
- No `var()` inside CSS shorthands (`font`, `background`, `border`, `transition`, `grid-area`) — use longhands. Substitution happens before parsing; one missing token silently invalidates the entire declaration
- Logical properties only — `padding-inline`, `margin-block`, `inline-size`, never `padding-left` or `width`. Enforced for Arabic RTL readiness
- Every heading's type through `@include heading($role)` (`_mixins.scss`): page, section, group, card or minor, never its own size or weight. On the landing page every section sits at the start, its title and its text, but for the packages, whose title and line are centred there (Shivanshu, 2026-12-21); the text in the package cards sits at the start on both pages that show them. The closing bands still centre their titles (2026-12-12)
- **A sentence is 16px** (`--type-body`; Shivanshu, 2026-12-20), the legal pages' included. 14px is for labels, dates and the like, and 12px for a phone's table heads
- No `!important` except in the reduced-motion reset in `src/styles/_reset.scss`, kept on purpose (2026-12-12). It sits in `@layer reset`, the lowest layer, where an important declaration beats every layer above it, so it zeroes the literal durations (`globals.scss`, Button, Nav, WorksWith, Hardware) and scroll behaviour that zeroing the duration tokens, as the design-system spec suggests, would miss
- No ID selectors. Max specificity: `0,3,0`
- Component styles: `@layer components { }`. Block styles: `@layer blocks { }`

---

## CSP and third parties

- The policy is built once, by `csp()` in `next.config.ts`, and enforced. It lists no hash or nonce, ever: one would make browsers ignore its `'unsafe-inline'` (an accepted risk) and block Next's inline scripts.
- A third party's origins enter the CSP **in the same PR that adds it**, never later. Check each addition against Security System §8, the dependency policy below, and Legal System §6.
- `/studio` and draft mode have their own policy, and Trusted Types are reported on every page but the Studio. Detail: the guide, "CSP and third-party domains".

## Forms

Server Actions, Zod on the server only, a honeypot and Resend. No database: the lead mailbox is the system of record. Zod never reaches the browser.

## CMS

- All the site's content is in Sanity; the code holds layout, behaviour, and what must work without Sanity. One read path: `getDoc` in `src/sanity/fetch.ts`.
- **Never import the seed into production.** Every write to production waits for Shivanshu's word, after a backup, each document pinned to its revision, after a dry run.
- Structured fields only, no page builder. Every piece of copy is `{ en, ar }`, published together. The claims audit (`src/sanity/claims.ts`) runs on every copy field.

## Languages

- Server Components read the language with `requestLocale()`, client components with `usePage()` (`src/lib/use-page.ts`), never `usePathname()` directly; internal links go through `LocaleLink`.
- The code's own words are in `src/content/ui.ts`, one table per language.

## Analytics

Microsoft Clarity and Google Analytics 4, each on only while its id is set (`NEXT_PUBLIC_CLARITY_ID`, `NEXT_PUBLIC_GA_ID`); GA4 only after an accept. No other tracker, pixel or tag. A new processor ships with its privacy-policy row, which `scripts/legal-accuracy.mjs` checks on every build.

## Hosting

Cloudflare Workers through OpenNext. Production deploys from `main` by `.github/workflows/deploy.yml`, never from a laptop (`scripts/worker-env-guard.mjs`). Secrets are Worker secrets, never in `wrangler.jsonc`. Procedure: `docs/runbooks/deploy-and-rollback.md`.

## Claims

- Only what Maple Technologies has delivered, and only facts with a source. The confirmed list, with dates, is the guide's "Claims and capability audit". **If you find yourself writing a claim with no source, stop and ask.**
- No tier words ("certified", "authorised dealer"), awards, years of experience, superlatives, exclamation marks or em dashes in copy.
- The SIRA licence evidences security work only: never stretch it into a general quality or safety claim, or imply SIRA endorses Smarthaus.

---

## Git workflow

- **Branches:** `main` is production and `latest` is staging, and each takes changes only by pull request (the ruleset below; Shivanshu, 2026-11-21). Each release is built on a branch of its own, which reaches `latest` and then `main` by pull request and is deleted once the release is live: 2.0.0 on `version/2.0.0`, and 2.1.0 on `version/2.1.0` (Shivanshu, 2026-12-04). No other branches. Dependabot opens no branches (`.github/dependabot.yml`)
- **Commits:** imperative mood, lowercase, concise. The diff tells what; the message tells why
- **No co-author attribution** on commits or PRs
- **Pre-commit:** Husky runs `lint-staged` — ESLint fix + Prettier + typecheck on staged `.ts`/`.tsx` files
- **PR:** one concern per PR. Title under 70 characters. Body has summary bullets + test plan
- **Deploy:** a merge to `main` deploys to Cloudflare (`.github/workflows/deploy.yml`). The Kill List is run by hand after every deploy, not automatically: see `docs/runbooks/deploy-and-rollback.md`. The other runbooks are in `docs/runbooks/`

---

## Dependency policy

Before adding any dependency, answer:

1. **Does it already exist in the codebase or stdlib?** Check first
2. **What does it cost?** Run `npx import-cost` or check bundlephobia. If it's > 10KB gzipped and only used in one place, inline the logic
3. **Does it touch user data?** If yes, check Security System §13 (supply chain) and Legal System §1 (lawful basis, data flow)
4. **Does it need a CSP change?** If yes, the CSP update ships in the same PR
5. **Is it maintained?** Last publish > 12 months with open security issues = no

**Explicitly banned:** GSAP, Framer Motion, Lenis, React Three Fiber, any scroll-hijacking library, GA4 on load, Meta Pixel on load, any chat widget SDK, any CMS page builder plugin.

**`lucide-react`** (2026-11-15, Shivanshu's call for the solution pages' icons). ISC licence, maintained, no data flow, no CSP change. Server Components only: each icon is an inline SVG in the HTML, so it ships no JavaScript, and only the icons `src/components/Solution/icons.ts` imports are bundled.

**`@anthropic-ai/sdk`** (2026-12-12, Shivanshu's call for the chat box's Arabic translation, Claude Opus 5.5). Apache-2.0, Anthropic's own, maintained. Server only, in `src/lib/translate.ts`: no client JavaScript, no CSP change. It touches user data: with `ANTHROPIC_API_KEY` set, every chat message goes to Anthropic, so the privacy policy names Anthropic and `scripts/legal-accuracy.mjs` fails the build without that row.

Why three.js was once allowed for the hero, and the conditions for bringing it back, are in the guide.

---

## Testing policy: 1:2.5, enforced

**Every line of code carries two and a half lines of test.** A standing rule, set by Shivanshu on 2026-09-26 at three lines and lowered to two and a half on 2026-12-18, and enforced by machines rather than by review. Missing it is not an option under any condition, including a deadline.

**Why 2.5 and not 3** (Shivanshu, 2026-12-18): the point of the tests is to cover as many edge cases, quirks and bugs as possible, never to reach a number. With every branch already taken, the last stretch to 3:1 could only be closed by lines that prove nothing. A test is written because it can fail on something real; one written to move the ratio is padding, and padding is what the coverage gate below is there to catch.

### What is counted

`scripts/test-ratio.mjs` is the only place the counting rules live. In short:

- **Code** is the non-blank lines of `src/**/*.{ts,tsx}`, excluding tests, `index.ts` barrels and `.d.ts` files. `src/content/*.ts` counts as code, because copy and tables ship to users and can be wrong.
- **Tests** are the non-blank lines of `src/**/__tests__/**`, `src/**/*.test.{ts,tsx}` and everything under `e2e/`, fixtures and helpers included.
- Blank lines are dropped on both sides. Finder duplicates (`name 2.ts`) are skipped.

Run it with `pnpm test:ratio`.

### The two gates

**Ratio** (`scripts/test-ratio.mjs --base <ref>`). The tree passes when it is at 2.5:1 or above. Below it, a PR passes only when both hold, the ratchet that carried the repo up from 0.43:1, where an absolute check would have been red on every PR, including the PRs that paid the backlog (a permanently red gate hides real regressions; see the JS budget note in CLAUDE.md):

1. its new code carries two and a half times its lines in new tests;
2. the overall ratio did not fall.

The tree is above 2.5:1, so the absolute check applies and the ratchet is a fallback only.

**Where it stands** (2026-12-18): 2.78:1 on `version/2.2.0`, above the 2.5:1 the gate asks for. On 2026-12-14 it was 2.74:1 with 99.90% of lines and 99.21% of branches covered: deleting the dormant code took it from 2.25 to 2.57, tests for the rules no test checked took it to 2.58, and a test for every branch no test took, 88 of them, took it to 2.74. The 25 branches still untaken are guards no input reaches (a ref the render always sets, an observer callback that always has an entry, a lookup over fixed keys); a test cannot take them without editing the code to make them reachable.

**Coverage** (`scripts/coverage-gate.mjs --base <ref>`). Line counts alone can be padded, so coverage proves the tests exercise the code:

1. **Floor:** global line and statement coverage may not fall below `coverage-baseline.json`. Raise it with `pnpm coverage:raise` after adding tests, and commit it. It only ever goes up. Functions and branches are reported but not floored: Jest counts them only in files a test loads, so the first test for an untested file lowers their percentage (measured: lines 30% to 45%, branches 77.9% to 76.7%, in a change that only added tests).
2. **Changed lines:** every executable line a PR adds or changes must be run by a test, and at least 90% of the branch arms on those lines must be taken. Blank and comment-only lines are exempt. Untested old lines in the same file are backlog, measured by the ratio, not a condition on the fix (decided 2026-09-26: holding a one-line fix to the coverage of the whole file around it turned every bug fix into a backfill project).

### What runs where

| Where                           | What                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------- |
| Pre-commit                      | ESLint, Prettier, whole-project `tsc` on staged files (`lint-staged`)                             |
| Pre-push (`.husky/pre-push`)    | Typecheck, Jest with coverage, both gates against `origin/latest` (override with `PRE_PUSH_BASE`) |
| CI (`.github/workflows/ci.yml`) | Everything, on every PR into `latest` or `main` and every push to them                            |

The CI jobs, which are the required status checks:

- `static`: lint, typecheck, production build, cascade layer order in every CSS chunk (`scripts/assert-layer-order.mjs`), and the register's CSS budget, held for each prerendered page and for the site's CSS as a whole, gzipped (`scripts/css-budget.mjs`, 2026-12-04), and the first-load JS budget in `lighthouserc.json` held raw for each prerendered page (`scripts/js-budget.mjs`, 2026-12-22), since Lighthouse compares it with the compressed bytes
- `unit`: Jest with coverage, the coverage gate, the ratio gate
- `e2e (Desktop Chrome)`, `e2e (iPhone 17)`, `e2e (Galaxy S24)`: the Playwright suite per device, with axe. iPhone 17 is the current base iPhone width (402 CSS px, WebKit); Galaxy S24 is the narrow Android width (360 CSS px, Chromium). A project name sets screen size, density, user agent and touch only; the engine is Playwright's current build
- `e2e-extra`: specs tagged `@forced-colors` and `@zoom`, in the `forced-colors` and `zoom-200` projects; then a second build without the chat (`E2E_CHAT=off`), as production has it, where the `chat-off Desktop Chrome` and `chat-off Galaxy S24` projects run `footer-banner.spec.ts` on the WhatsApp square
- `lighthouse`: `lighthouserc.json` against the production build: `/`, `/ar` (row 237), `/packages`, `/contact`, `/visit`, a solution page (`/solutions/cameras`) and an article (2026-12-04), mobile, measured throttling (see the Lighthouse note in CLAUDE.md)

Not required, and visible on every PR: `delivery`, one real email through Resend.

`scripts/__tests__/ci-workflow.test.ts` fails if any of these jobs is renamed, removed, or allowed to fail quietly.

### Branch protection

A repository ruleset, "protect latest and main" (Settings, then Rules, then Rulesets), set 2026-09-26. A ruleset rather than classic branch protection: one ruleset covers both branches, the bypass list is explicit, and each required check is pinned to the GitHub Actions app so nothing else can report it green.

- Enforcement active, bypass list empty: nobody, the owner included, skips it.
- Targets `latest` and `main`.
- Deletions and force pushes blocked.
- Pull request required, 0 approvals (a sole author cannot approve their own PR), conversation resolution required.
- Every check listed above required, source GitHub Actions, and the branch must be up to date before merging.

Required checks are matched by job name. Renaming a job or a Playwright project leaves the ruleset waiting for a check that never reports, and nothing can merge. Change the ruleset in the same sitting as the rename, once the renamed checks have run on the PR.

Repository secrets `RESEND_API_KEY`, `LEAD_EMAIL`, `LEAD_FROM_EMAIL` go to the `delivery` job only. `QERA_SYSTEM_DEPLOY_KEY`, the private half of a read-only deploy key on the private `qera-system` repo, goes to the `unit` job only, so it can check out the submodule that `src/__tests__/docs-consistency.test.ts` reads. Every other e2e job writes the emails its form tests produce to a mail sink (`.e2e-mail/`, read back by `e2e/mail.ts`), because sending them all for real exhausted the Resend account's monthly quota on 2026-09-26. The sink needs both `PLAYWRIGHT=1` and `E2E_MAIL_SINK`, and no deployment sets `PLAYWRIGHT`. The `delivery` job sends one real email per run (`e2e/delivery.spec.ts`, `E2E_REAL_MAIL=1`). It is deliberately not a required check: it fails when Resend refuses a send, which is a fact about the account, not the code. It is visible on every PR.

### When a test fails

**A failing test is a finding, reported to Shivanshu with its output.** It is never fixed by weakening, skipping, retrying or deleting the assertion. If the test is right and the code is wrong, fix the code. If the test encodes a decision that has changed, say which decision and ask. A test that only passes on retry is flaky, and flaky is a failure: CI runs with `failOnFlakyTests`, so a flaky pass blocks the merge.

### Writing tests

- **Unit (Jest + RTL):** behaviour only; jsdom does not apply CSS Modules, so never assert appearance. CSS Module class lookups go through a strict proxy (`__mocks__/strictStyleProxy.js`) that throws on an impossible key.
- **Console guard:** `jest.setup.ts` fails any test that writes `console.error` or `console.warn`. A test that expects a log spies on `console` and asserts on it.
- **E2E (Playwright + axe):** every route loads, has one `<h1>`, and passes axe, on all three devices. The shared checks live in `e2e/checks.ts`: `expectAccessible` (axe with every rule, no tag filter), `expectNoHorizontalOverflow` (against `clientWidth`, no slack) and `expectNoEmDash` (`textContent`, so a closed `<details>` is read too). Specs import axe only through it; ESLint enforces that. Workers are fixed at three locally and two in CI: at the default count WebKit timed out under load, and the CI runner is smaller.
- **Lighthouse:** thresholds live in `lighthouserc.json` and nowhere else.
- **Placeholders:** content carrying a `pending` marker has a test that fails once the marker is cleared, so publishing is a deliberate act.
