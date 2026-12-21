@AGENTS.md

# CLAUDE.md — Smarthaus

> Read this before writing any code. This file is project orientation — who the client is, what we're building, and why. Engineering rules live in `AGENTS.md`.

**Every task lives in the master checklist, [`docs/checklist.md`](docs/checklist.md)** (Shivanshu, 2026-12-14). Every session reads it before starting work, adds a row the moment a new task comes up or something is flagged, and ticks its row in the same change that finishes it. Nothing open is tracked anywhere else; detail lives in `docs/updates/2.1.0.md`.

---

## The standards system is authoritative

`qera-system/` is a git submodule containing Qera's nine master documents. They govern every decision on this project.

**Precedence order**, owned by the System Charter (`qera-system/charter/system-charter.md`) and replicated here for convenience; the charter wins if they ever differ. Lower number wins:

1. Legal & Compliance
2. Security
3. Accessibility
4. Engineering correctness
5. Performance
6. SEO / AEO / GEO
7. Design & Brand

Before writing any threshold, version floor, or numeric standard into this project: check `qera-system/charter/owned-facts-register.md`. If another document owns it, point — never restate.

**Never edit qera-system/ from inside this project.** Note the issue, fix it in the qera-system repo, publish a version.

**This project targets the top tier across every system document.** Premium in Performance, SEO, Engineering, Design. AA in Accessibility (with select AAA criteria adopted where free — see below). Maximum scope in Security and Legal. No settling for Base or Standard on anything.

---

## What Smarthaus is

**Smarthaus** is a premium smart home automation brand based in Dubai, UAE. Sub-brand of **Maple Technologies** (MapleTech), a security and technology company. Smarthaus integrates lighting, climate, security, entertainment, and energy systems into unified home automation — positioned as high-end residential, not mass-market IoT.

**Domain:** smarthaus.ae (registered).

**What we're building:** A marketing site. Not an app, not a dashboard, not e-commerce. Every page ends at a lead capture form — that is the only conversion event. The site's job is to make affluent Dubai homeowners and interior designers want to start a conversation.

**Claims constraint:** Smarthaus is a young brand. No claims of "10 years of experience," no invented heritage, no "trusted by thousands." Everything stated must be verifiable today. This applies hardest on the About page.

---

## Who the site is for

Four buyer profiles drive every page:

| Persona          | Who they are                                                                                                                                      | What they need                                                                                             | What they don't respond to                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **Ravi**         | Existing Maple Technologies client upgrading. Technically literate. Wants a demo, a fixed price, and a written SLA                                | Don't oversimplify for him. He knows what he's buying — show him the spec, the process, and the commitment | Vague promises, marketing fluff                               |
| **James & Emma** | British couple renovating a Palm Jumeirah villa. Compare five vendors over six weeks. Their deepest fear is paying a company that then disappears | Evidence, credentials, transparency. A clear process they can follow from enquiry to installation          | Hype, pressure, urgency tactics                               |
| **Aditya**       | Property investor with three villas. ROI-first                                                                                                    | Numbers, volume pricing, a tenant-proof interface. He's buying outcomes, not technology                    | Lifestyle imagery without substance                           |
| **Nadia**        | Interior designer, 10–14 villa projects a year. The highest-value channel                                                                         | A professional B2B page and documentation she can hand to her own client without embarrassment             | Anything that makes her look less professional by association |

**None of them respond to hype. They respond to clarity, evidence, and quiet confidence.**

Ravi and Nadia are the most important channels — Ravi is an upsell within an existing relationship, Nadia is a multiplier who brings repeat projects. James & Emma are the volume persona. Aditya is highest per-deal value but lowest volume.

---

## Tone of voice

Precise. Warm. Unhurried. No exclamation marks. No "cutting-edge solutions." No urgency tactics.

Name the actual thing: "as-built drawings and two handover sessions", not "we go above and beyond."

- **Confident, not loud.** Smarthaus doesn't need to convince you it's premium — it assumes you already expect premium.
- **Warm, not corporate.** This is someone's home.
- **Specific, not vague.** "Your lights adjust to the time of day" beats "intelligent lighting solutions."
- **Restrained.** No superlatives. No "revolutionary." If the product is good, the copy doesn't shout.

---

## Visual direction

**Palette:** Dark charcoal base (`--ink`), warm white surfaces (`--bone`), bronze accent. Warm neutral palette: Ink, Umber, Leather, Bronze, Sand, Bone.

**Avoid:** Security-industry orange/red, IT-company cold blue, consumer-tech bright white, full-black luxury overplay.

**Typography:** Manrope (Google Fonts, variable, 200–800 weight). Geometric sans — confident and precise. Medium (500) for every heading, set by `heading($role)` (Shivanshu, 2026-12-12), regular (400) for body. Reference zone: premium property developers and architecture practices — generous spacing, confident hierarchy.

**Photography:** No client photography exists and none will be sourced. Every picture is an AI image generated for Smarthaus and approved by the client, the only option (Shivanshu, 2026-12-13): no stock, licensed or not, and no other source. All imagery must feel residential Dubai — not Scandinavian, not American suburban. Warm light, natural materials, architectural scale.

**Elements feel embedded and architectural, not floating or decorative.** The logo is a dome-and-converging-strands mark — a Middle Eastern home, merged wiring, unified automation.

Where the Design System covers something (tokens, spacing, component conventions), follow it. This direction is brand expression layered on top, not a replacement.

---

## The Blender hero

> **Superseded.** Phase 1 (the landing) shipped as real-time WebGL, not a pre-rendered clip: a three.js villa (`villa.glb`), then the fluid hero, then `HomeHero` with its reeded glass, which is the hero today. The villa and the fluid hero were deleted in 2.1.0 (2026-12-12), and three.js with them; both are at the git tag `archive/dormant-heroes`. AGENTS.md ("three.js — the ban, and why it was lifted for the hero only") keeps why runtime 3D was allowed for the villa. Phases 2 and 3 are unbuilt and their description here still stands.

The homepage hero is a **pre-rendered 3D scene** — not real-time WebGL. Blender renders frames or video; the site plays them.

**Why pre-rendered:** No runtime 3D library, no shader compilation, no GPU requirement on the client. A 10MB WebGL bundle would blow the JS budget on page one and exclude every mid-range phone in Dubai. Pre-rendered video is a fraction of the code cost and works on every device.

### Three phases

| Phase                  | What the user sees                                                                                                                                                | Trigger                                                                  |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| **Landing**            | Front-view villa on warm background. Heading, subtitle, "Book a site visit" + "Explore Villa" CTAs                                                                | Page load                                                                |
| **Approach**           | Camera zooms + rotates into the villa, villa peels into architectural cutaway. Text/buttons fade out, left behind                                                 | Click "Explore Villa" (not scroll-scrubbed — video plays once, smoothly) |
| **Isometric explorer** | Floating dusk-lit cutaway. Vertical service tabs on right (Garage, AC, Lighting, Security, etc.). Click a tab → camera moves to that area → automation demo plays | Tab clicks. Scroll exits to next section                                 |

The landing is a single still with two CTAs. The interactive experience is opt-in via "Explore Villa." Users who scroll past see the rest of the homepage without entering the explorer.

Mobile gets separate portrait compositions for every asset — never a CSS crop of desktop. Mobile nav is at the bottom, not the top.

**Media pipeline:** Blender scene → ffmpeg (AV1 primary + H.264 fallback) + Sharp (AVIF primary + WebP fallback). Two video codecs, two image formats, selected by `<source>` / `<picture>`.

The scene manifest contract, schema, and interaction rules live in `AGENTS.md`.

---

## Page inventory (priority order)

Build order. Higher priority ships first.

| Priority | Page                  | Purpose                                                                  | Notes                                                                                                                                                                    |
| -------- | --------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **P0**   | Homepage              | Hero moment + value prop + lead capture                                  | The hero lives here. First impression. Ravi and James & Emma land here                                                                                                   |
| **P0**   | Contact / Get Started | Lead capture form                                                        | Server Actions + Zod + honeypot + Resend                                                                                                                                 |
| **P1**   | Solutions (umbrella)  | What Smarthaus does — lighting, climate, security, entertainment, energy | One page per solution in the nav's menu, at `/solutions/<id>` (2026-11-15). **All eight built**, reviewed, in search since 2026-11-20. See "Solution pages" in AGENTS.md |
| **P1**   | About                 | Who Smarthaus/MapleTech is                                               | Claims constraint applies hardest here. No invented heritage. Show the parent company's track record honestly                                                            |
| **P2**   | For Designers         | Nadia's page. Professional B2B landing                                   | Documentation she can hand to her client. Integration details, process, partnership path                                                                                 |
| **P3**   | For Developers        | Aditya's page. Property developer landing                                | ROI framing, project scale, volume enquiry path                                                                                                                          |
| **P3**   | Blog                  | SEO + AEO content engine                                                 | **Built 2026-11-14** at `/blog`: the articles page (search, tag filter) and one page per article. Four seed articles; see "The blog" in AGENTS.md                        |

**Sanity Studio** lives at `/studio` — authenticated, not public. Structured fields, not freeform rich text. English and Arabic by field-level translation, not page duplication: every piece of copy holds both, and the Studio will not publish one changed without the other (2.1.0).

**Every page's content is in Sanity** (2026-11-11): copy, pictures, search metadata, contact details, the footer, the legal pages and the consent wording. Editors change the site in the Studio and publishing updates it within seconds; a draft can be previewed in place first. Layout, behaviour, the primary nav and what must work without Sanity stay in code. How it fits together, and the rules the schema enforces (the claims audit among them), are in AGENTS.md under "CMS — Sanity".

---

## Arabic and RTL — in 2.1.0

Every page is in English at `/` and in Arabic at `/ar`, from the same documents (Shivanshu, 2026-12-04: Arabic covers everything, the legal pages included). The Arabic was drafted by Claude and is marked for a native speaker's review after 2.1.0 is on main, a risk the client accepts, and the legal pages' Arabic for counsel's as well. How it is built is in AGENTS.md, "Locale routing"; what it means for the design:

- **Readex Pro for Arabic, Manrope for everything else** (Shivanshu's pick). Digits stay Western (0 to 9) in both languages. Readex Pro has no basic-Latin face, so the brand's name and a phone number on an Arabic page fall through to Manrope.
- **Right to left by the page's `dir`.** Layout is logical properties, so it mirrors on its own. What moves sideways in CSS or script reads one sign, `--inline-sign` (1, or -1 on an Arabic page), and never a physical direction; `src/styles/__tests__/rtl.test.ts` fails on a physical one. A script asks `isRtl()` (`src/lib/locale.ts`).
- **What stays left to right:** the hero strip and the makers' marks (their drift, glide and parallax are one direction, and the marks' order with them; each card's own text is still Arabic), numbers, addresses and the fields that take them, and the media play triangle.
- **A toggle, never a redirect.** The contact bar and the footer each link the page to its twin, named in its own language. The site never switches by the browser's language (3.2.5, no change of context the visitor did not ask for).
- **English slugs in Arabic addresses** (`/ar/solutions/cameras`), so one page is one slug in both languages.
- **The 404 for an address no page answers is both languages at once** (`src/app/global-not-found.tsx`): nothing on the server can tell which was asked for. An unknown article or solution gets the 404 in its own language.

---

## Project-level performance targets

Values owned by the system (via Owned Facts Register) — do not restate, point only:

- **LCP, INP, CLS** → Performance System §1
- **CSS budget** → Performance System, on the owned-facts register

**Project-specific targets** (these are ours, not the system's):

- **CLS < 0.05** — tighter than the system's CLS threshold (Performance System §1, on the register) because the scroll-driven hero and motion-heavy design create more CLS risk. Project decision, not a system change
- **TBT < 200ms** — lab metric (Lighthouse CI), complementary to the system's INP (field metric). Different measurements, not conflicting
- **First-load JS: ≤ 640KB uncompressed** on marketing pages — set in `lighthouserc.json` as `resource-summary:script:size`. The system says JS budgets are per-project; this is ours. Does not apply to the `/studio` route (Sanity Studio is its own bundle). Zod never reaches the browser: validation is server-only, and the form's constants live in the Zod-free `src/lib/contact-fields.ts` (`e2e/contact.spec.ts` checks every script `/` and `/contact` load). Turnstile, when it lands, loads only on the pages with a form. Clarity and GA4 sit outside this budget, by accepted risk (`docs/launch-gate/accepted-risks.md`).

  This was originally 100KB, described as gzipped. That was wrong twice over: Lighthouse's `resource-summary:script:size` counts **uncompressed** bytes, and the React 19 + Next 16 baseline alone is ~575KB uncompressed before a single line of our own code — so the gate failed from the day it was written and never once passed. A permanently-red gate is worse than none, because a real regression looks identical to the standing failure. 640KB is the measured baseline plus roughly 10% headroom, so it now catches what it was meant to catch: our code growing, not the framework existing. Re-baseline it on any major Next or React upgrade.

- **Lighthouse mobile: ≥ 0.95** — project floor for Premium tier. The system does not set a Lighthouse threshold; it says "lab scores are a proxy, field data is the truth." We use this as a CI gate to catch regressions. A mostly-static Server Components site with optimised media has no excuse for scoring below 95

  **Measured, not simulated** (decided 2026-09-27). `lighthouserc.json` runs mobile with `throttlingMethod: "devtools"`: a genuinely slowed network and 4x CPU, timed as it happens. Lighthouse's default simulation reported LCP 4.7s on `/` while the trace showed the poster painted at 82ms, because it charges the page for JavaScript chunks that did not hold the paint. The measured run found the one real problem the simulation hid among false ones: the consent banner painted only after hydration and was `/contact`'s LCP at 4.1s on a first visit. It now paints from the server HTML (`src/lib/consent-boot.ts`), and `/contact` measures 1.7s. Since 2026-12-20 it is laid out in the server HTML and fades in 2.5 seconds after the page is live, and is never the largest paint in Chromium's measure (`e2e/consent-arrival.spec.ts`). `/pricing` went into search on 2026-11-19, once the package deck confirmed its figures, and is held to the whole SEO category as `/` and `/contact` are; `src/app/__tests__/sitemap.test.ts` ties any exemption to a page's own metadata, so a noindex page gets one only while it is noindex

  **Calibrated, and two assertions temporarily warnings** (decided 2026-09-28). `scripts/lighthouse-calibrated.mjs` sets the CPU slowdown from each machine's benchmark so every run emulates one target phone, the slower GitHub runner at 4x; a fixed 4x passed or failed by which runner CI drew. On that phone blocking time measured `/` 269ms, `/pricing` 315ms, `/contact` 132ms against 200ms, so the performance score and TBT are warnings, recorded in `docs/launch-gate/accepted-risks.md`, until field data decides them: the 75th-percentile LCP and INP for `/` in Clarity's Web Vitals (`docs/updates/2.1.0.md`, section 17). Every other assertion is an error, and a test fails if anything else is downgraded

---

## Accessibility — AA with free AAA upgrades

Build target is **WCAG 2.2 Level AA** (Accessibility System default). The following AAA criteria are adopted where the design meets them for free or near-free. The rest are explicitly declined with reasoning.

### AA criteria this table used to list as AAA

Three rows here were Level AA, not AAA, so they are required by the build target rather than adopted as extras. Corrected 2026-09-27:

| Criterion                     | How it is met                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1.4.12 Text Spacing**       | No fixed heights on text containers; fluid type and logical properties                                                                                                                                                                                                                                                                                                                       |
| **2.4.5 Multiple Ways**       | The primary nav, and the footer, which links every page and serves as the site map. There are no breadcrumbs and no search; `sitemap.xml` is for crawlers, not people                                                                                                                                                                                                                        |
| **2.4.6 Headings and Labels** | Content discipline, and every form field has a visible label, but one: the hero's email field shows the design's placeholder and is named by a label for screen readers only (Shivanshu, 2026-11-14). 2.4.6 asks that labels describe, not that they show; 3.3.2 is met by the placeholder and the button beside it. Its focus shows as its frame going to full strength, in place of a ring |

### AAA criteria we adopt (zero or trivial extra cost)

| Criterion                         | What it asks                                          | How it is met                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **2.4.8 Location**                | User's location within the site is available          | **Partly.** The nav, the footer's page and legal lists, the cookie preferences link and the Solutions menu's open solution mark the current page (`aria-current="page"`, `Nav/NavLink.tsx`; 2026-12-04 for all but the nav). Programmatic only: the visible rule under the nav's was removed 2026-09-28 at Shivanshu's request, so 2.4.8 is met for a screen reader, not by sight. Not the footer's install list, whose links share `/solutions`. No breadcrumbs |
| **2.4.10 Section Headings**       | Content organised with headings                       | Every page has a heading structure                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **2.1.3 Keyboard (No Exception)** | All functionality operable by keyboard, no exceptions | Every client component in the list below is keyboard operable; the hero strip, hardware carousel and consent panel have their own keyboard tests                                                                                                                                                                                                                                                                                                                 |
| **2.2.3 No Timing**               | No time limits on content                             | Nothing is timed. The hardware carousel moves on every 5s on its own (Shivanshu, 2026-12-14), which is not a time limit: nothing is lost when it does, every slide is a tab or an arrow away, a pause button stops it, it waits off screen and under keyboard focus, and it never starts under reduced motion                                                                                                                                                    |
| **2.2.4 Interruptions**           | User can postpone/suppress interruptions              | No pop-ups or auto-playing modals. The consent banner is non-modal, fades in 2.5 seconds after the page is live without taking focus (Shivanshu, 2026-12-20), and can be ignored                                                                                                                                                                                                                                                                                 |
| **3.2.5 Change on Request**       | Context changes only on user action                   | No auto-redirects, no surprise navigation. Not on `/visit`, where a complete step opens the next by itself, as a line above the first field says (Shivanshu, 2026-12-20): that meets 3.2.2 (A), not 3.2.5                                                                                                                                                                                                                                                        |
| **3.3.6 Error Prevention (All)**  | User submissions: reversible, checked, or confirmed   | By "checked": the server validates every field and the error summary lets the visitor correct them before anything is sent. There is no confirmation step, and 3.3.6 does not require one                                                                                                                                                                                                                                                                        |
| **1.3.6 Identify Purpose**        | Programmatic purpose of UI components                 | Semantic HTML + `autocomplete` attributes on form fields                                                                                                                                                                                                                                                                                                                                                                                                         |

### AAA criteria explicitly declined

| Criterion                            | What it asks                                         | Why we're not doing it                                                                                                                                                                                 | Trigger to reconsider                                                      |
| ------------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| **1.4.6 Contrast (Enhanced)**        | 7:1 normal text, 4.5:1 large text                    | Kills the bronze accent on dark backgrounds. Body text (bone-on-ink) likely clears 7:1 naturally, but enforcing 7:1 everywhere removes half the palette as text-legal colours. AA's 4.5:1 is the floor | If accessibility audit reveals real user difficulty with current contrast  |
| **1.2.6 Sign Language**              | Sign language interpretation for video with audio    | No spoken-audio video content at launch. The Blender hero is silent motion                                                                                                                             | Any video with speech is added to the site                                 |
| **1.2.7 Extended Audio Description** | Extended audio description where pauses insufficient | Same — hero is silent, no narration track                                                                                                                                                              | Video with narration is added                                              |
| **1.2.8 Media Alternative**          | Full text alternative for video                      | The hero is decorative/atmospheric. A text alternative adds nothing a sighted user doesn't also miss on `prefers-reduced-motion`. The poster frame + alt text covers the informational content         | Hero carries essential information that the static fallback doesn't convey |
| **3.1.3 Unusual Words**              | Mechanism for definitions of jargon                  | Smart home terminology (KNX, Lutron, DALI) is the audience's vocabulary. Ravi and Nadia know these terms. James & Emma encounter them in context with plain-language descriptions                      | User testing reveals comprehension issues                                  |
| **3.1.5 Reading Level**              | Supplementary content for advanced text              | A B2B/technical site can't dumb down to lower secondary reading level without losing Ravi and Nadia. Plain language is the standard; supplementary easy-read versions are disproportionate             | Public-sector or mass-consumer audience is added                           |
| **2.5.5 Target Size (Enhanced)**     | Every pointer target at least 44 by 44 CSS px        | AA is the target (Shivanshu, 2026-12-18). 2.5.8 (AA, 24px) passes on every page; 46 to 63 targets a page are under 44px, and growing them all would change the design's density everywhere             | Visitors are seen missing targets on touch screens                         |

### What stays non-negotiable regardless of tier

- `prefers-reduced-motion` honoured on all significant motion (`[Floor]`)
- Keyboard access to all functionality (`[Floor]`)
- Text and UI contrast at the AA thresholds on the owned-facts register (`[Floor]`)
- No keyboard traps (`[Floor]`)
- All form fields labelled (`[Floor]`)
- All meaningful images have alt text (`[Floor]`)
- **Every picture has alt text; none is treated as decoration** (Shivanshu, 2026-12-03). Photographs and drawings say what they show, icons what they depict; the loop's repeated copies are named too and stay `aria-hidden`, so a screen reader hears each once. Words for Sanity's pictures are required in the Studio; words for pictures kept in code are in `src/lib/picture-alt.ts`. `e2e/alt-text.spec.ts` fails on any `<img>` without them. Drawn UI glyphs (arrows, chevrons, the Lucide feature icons beside their titles) are inline SVG, not pictures, and stay hidden
- Automated tools catch only a minority of issues (the figure is on the owned-facts register) — manual + AT testing required for the rest

### Hero and WCAG 1.2.5 (Audio Description) — resolved

WCAG 1.2.5 applies to "prerecorded video content in synchronized media" — video synchronized with audio or with time-based interaction. The Blender hero is a silent, scroll-driven, decorative animation with no audio track and no information that isn't already in the surrounding text. Under W3C's own Understanding SC 1.2.5, the criterion does not trigger when there is no audio track and the video is decorative/atmospheric.

**Implementation:**

- `aria-hidden="true"` on the `<video>` element — the animation is decorative, not informational
- Descriptive `alt` on the poster frame `<img>` (e.g., "Smarthaus-automated villa interior at dusk — lights, blinds and climate adjusting as the sun sets")
- The poster frame is the `prefers-reduced-motion` fallback — it must communicate the same mood as the animation
- This matches the industry standard approach (Apple, Bang & Olufsen, Porsche Design all treat silent hero animations as decorative media on AA-compliant marketing sites)

**Tripwire:** If the hero ever gains narration, spoken audio, or conveys information not present in the surrounding text, 1.2.5 triggers immediately and requires an audio description track or a full text transcript. Same for any other video added to the site with speech.

---

## Client components — the short list

Server Components first. `'use client'` limited to:

- Hero glass (`HomeHero/GlassCanvas.tsx` — raw WebGL2, dynamically imported; the reeded glass over the ring picture, and the glow behind it under a mouse. One frame, then frames only while a mouse moves or the glow fades. See the third motion-stack exception below)
- Hero email field (`HomeHero/HeroLead.tsx` — `useActionState` over `submitHeroLead`, which sends the address as a lead at once; works without JavaScript)
- Hero strip controls (`HomeHero/StripControls.tsx` — the pause button above the strip, and the hand on the strip; the makers' marks drift again since 2026-12-14, four makers (they stood still with three from 2026-12-12); the pause button stops them too, and a pointer over them slows them to a crawl through their own animation's rate). The homepage hero (`HomeHero/`) is a Server Component: its image strip drifts on a CSS animation over two copies of the list, stops on focus inside the track, and never moves under reduced motion, where it scrolls sideways instead. Pause sets `data-paused`, the WCAG 2.2.2 stop that hover is not: a mouse over the strip slows its drift to a crawl through the drift's own rate, easing there and back, and over a card hides the pointer and shows the card's tag, its link's words in a square of glass, in the pointer's place, moved by a frame loop that runs only while the pointer is over the strip or the pace is easing (Shivanshu, 2026-12-13, in place of the stop and the overlay; the whole card is its link; on a touch screen the tag shows still at the card's foot, and under keyboard focus in its middle). A mouse or finger drag, or a sideways trackpad swipe, moves the same CSS animation through the Web Animations API (its `currentTime`), so the strip still has one source of motion; a press is followed on `window` until release, and a drag that ends on a card's link does not open it. A drag let go while still moving carries on: the hand's speed over its last `FLING_WINDOW_MS` goes into the same eased glide the page's scroll uses, at every width, and eases off to a stop (Shivanshu, 2026-12-16); a press catches it, and it never moves under reduced motion. The arrows were removed on 2026-10-28. From lg, while any of the strip is on screen, the page's scroll glides it: one Web Animation over the drift's, its keyframes worked out when the scroll comes (`HomeHero/glide.ts`, 2026-12-04, after a timer that eased the speed fired late on slow phones and flung the strip), which hands back to the drift where it ends; `SCROLL_SPEED` pixels of strip per pixel of page in all, with no limit (below lg the page's scroll leaves the strip alone, 2026-12-12); going up, the drift stands aside and returns from nothing afterwards, so the strip never bounces. Hover's crawl and the pause button touch only the drift, not this, though a press of pause ends a glide in progress. A passive listener, attached by an IntersectionObserver, skipped under keyboard focus in the track, under a drag and under reduced motion (2026-11-04). It also takes `data-intro` off `<html>` once the opening's last step has played: see "The homepage opening" in AGENTS.md
- Contact bar arrows (`AnnouncementBar/AnnouncementScroller.tsx` — steps the bar's one-item-wide scroll-snap row and wraps at both ends). The bar sits above the nav on every page; swiping is native scroll snap, and from md up all three items share one row with no arrows
- The figures' roll (`Stats/RollingFigures.tsx` — one IntersectionObserver and a timer, no requestAnimationFrame; each figure rolls up once in 1.6s as the list comes on screen, blurred while it runs, as an attribute the stylesheet draws over the real text, which never changes; never under reduced motion)
- The homepage's scroll reveal (`ScrollReveal/ScrollReveal.tsx` — one IntersectionObserver that moves one attribute, and renders nothing; the animation is CSS in `globals.scss`. See "The scroll reveal" in AGENTS.md)
- About page values (`About/ValuesHover.tsx` — delegated pointer listeners that open a value while a mouse rests on it and close it when the mouse leaves, unless it was clicked; the rows are native `<details name="values">`, so one-at-a-time, click, keyboard and no-JS are the browser's)
- Hardware carousel (`Hardware/HardwareStage.tsx` — ARIA tablist, active slide, the arrows, a swipe and a trackpad's sideways gesture. It moves on every 5s, shown by a line under the current tab (Shivanshu, 2026-12-14, after standing still from 2026-12-12); a pause button after the arrows stops it (WCAG 2.2.2), it waits off screen and under keyboard focus, never starts under reduced motion, and scrolls only its own tab strip, never the page)
- The loading splash's hydration mark (`Loader/SplashReady.tsx` — renders nothing; one effect sets `data-hydrated` on `<html>` once React has hydrated, the last of the four things the splash's boot script waits for on a first load. The splash itself is server-rendered and driven by `src/lib/splash-boot.ts`: see "The loading splash" in AGENTS.md)
- Contact form (`contact/ContactForm.tsx` — form state; Turnstile is V2, AGENTS.md "Spam protection")
- The language toggle (`LanguageToggle/LanguageToggle.tsx`, 2.1.0 — the path only, to link the page to its twin in the other language; rendered on the server with the path, so it works without JavaScript)
- Every internal link (`LocaleLink/LocaleLink.tsx`, 2.1.0 — next/link that keeps the page's language, `/packages` becoming `/ar/packages` on an Arabic page). Client components read the page's language and path through `usePage()` (`src/lib/use-page.ts`), never from `usePathname()` directly: a page prerendered in English is built at `/en/...`, and that prefix must never reach a link
- Mobile navigation (toggle state, and the Solutions menu: open state from lg, the solutions in place of the links below it; a new page closes it), `Nav/SolutionsMenu.tsx` (the solution in hand, the swipe on its picture, and the opening: a solution with a page grows its picture into that page in a view transition, see "Solution pages" in AGENTS.md), `Nav/ground.ts` (marks the page's dark boxes, so the bar's light copy shows only over them; it measures when the page or the bar changes size, and nothing runs on a scroll), and `Nav/NavLink.tsx` (`aria-current` on the current page, which only the client router knows after a soft navigation)
- The homepage's process cards' drawings (`ProcessCards/ProcessMotion.tsx` — one IntersectionObserver that sets `data-motion` on a card once it is half on screen, and back once it is wholly off; renders nothing. The drawings' run is CSS, every part of it done inside five seconds, and never under reduced motion. See "The process cards" in AGENTS.md)
- The solution pages' "Works with" diagram (`WorksWith/Wiring.tsx` — which tab is picked, the panel's 4.5s cycle through the pairs as a CSS animation's end, the glowing progress bar along the picked wire, a pause button for both (WCAG 2.2.2), one IntersectionObserver that holds the cycle off screen, and the arrow keys; the geometry is CSS. The middle is a label with no card (Shivanshu, 2026-12-19, after standing still from 2026-12-12). Nothing moves under reduced motion. See "Solution pages" in AGENTS.md)
- The contact bar's and the footer's WhatsApp link (`WhatsAppLink/WhatsAppLink.tsx` — `usePathname()` only, to start the message with the page it was sent from; rendered on the server with the path, so it works without JavaScript)
- The chat box (`ChatBox/ChatBox.tsx`, 2.1.0: at every hour, Dubai time, a launcher that says whether the person is online or away, and the box: an introduction and popular questions, the visitor's messages, staff replies under an alias with "Sent" and "Seen by" in words, a card for a site page a reply names, "Move to WhatsApp" once, and out of hours an optional form for the reply by WhatsApp or email. A poll every 4 seconds while open and every 15 while closed (only within an hour of the last message, never in a hidden tab), the chat's id in localStorage. Whenever `chatFromEnv()` finds the chat off, and before hydration, a WhatsApp link in its place. Our own island: no third-party script and no CSP change. Escape closes, focus returns to the launcher, replies arrive in a `role="log"`. A reply Claude put into Arabic (`src/lib/translate.ts`, server only, with `ANTHROPIC_API_KEY`) says "Machine-translated from English" after its time. See `docs/runbooks/chat-box.md`)
- Legal page table of contents (active-section tracking via IntersectionObserver)
- The articles page's search and tag filter (`Blog/ArticleBrowser.tsx` — two controlled fields that choose among the articles the server already sent; nothing is fetched as you type, the search button only puts the field down, and without JavaScript every article is listed)
- 404 particle text (canvas + requestAnimationFrame — see the motion-stack exception below), on both 404s, the one inside the site and the one for an address no page answers. The coming-soon pages set their heading in plain type since 2026-12-12. Fetched only where it is shown (`ParticleText/LazyParticleText.tsx`, next/dynamic, 2026-12-12)

Everything else is a Server Component. If you're reaching for `'use client'`, a Server Component with a small client island probably works instead.

---

## Motion stack

CSS transitions + IntersectionObserver + Web Animations API. Nothing else.

The View Transitions API counts as CSS here (2026-11-15): the browser snapshots the page and the stylesheet animates the snapshots, with no library and no loop. One use, the solution opening (`Nav/SolutionsMenu.tsx`, its CSS in `globals.scss`), never under reduced motion.

No GSAP. No Framer Motion. No Lenis. No smooth-scroll libraries. The JS budget can't afford them, and the `prefers-reduced-motion` path is simpler when animations are CSS-driven.

### The one exception: canvas on `/404`

`src/components/ParticleText/` runs a hand-written `requestAnimationFrame` loop on a `<canvas>`. It is the only place in the codebase that animates outside the stack above, and it is deliberate — recorded here so the next person does not read it as precedent.

**Why it was allowed:**

- **Zero dependencies.** No animation library; the whole effect is one file and adds ~1KB gzipped to a route nobody lands on deliberately.
- **Cheaper than the compliant alternative.** The same effect in DOM needs 400+ nodes animating transforms — worse for main-thread time and CLS than a single canvas element.
- **Contained.** It ships only on the two 404s, which are outside the conversion path, so it cannot regress the homepage's JS budget, LCP, or the Lighthouse gate. That holds through `LazyParticleText`: the site's 404 boundary sits in every page's tree, so until 2026-12-12 a plain import had every page download it.

**What it must always do** (and what to check if it is ever touched):

- **Gate `prefers-reduced-motion` in JS.** The `_reset.scss` reduced-motion block zeroes CSS durations and has **no effect on a rAF loop**. The component checks the media query itself and never starts the loop when it is set.
- **Gate coarse pointers.** No hover means no cursor to orbit, so touch devices get the static fallback rather than a loop that spends battery on an effect that cannot be triggered.
- **Keep the real text in the DOM.** The `<h1>` is always rendered and only faded with `opacity`, never `display:none` or `visibility:hidden` — both would drop it from the accessibility tree, and the canvas is `aria-hidden`.

**This does not license a second one.** Any further canvas or rAF work needs the same justification made explicitly, or it belongs in the documented stack.

### The second exception: retired

The Process rail's requestAnimationFrame fallback (`ProcessFallback.tsx`) was the second exception until 2026-10-04, when the rail was replaced by sticky sheets that need no script. The rail and its fallback are at the git tag `archive/process-rail`. The number is not reused.

**This still does not license a fourth.** The third is below, and it is the last.

### The third exception: the hero's glass

`src/components/HomeHero/GlassCanvas.tsx` draws the homepage hero's ground on a `<canvas>` with raw WebGL2 (`glass.ts`, `glass-shader.ts`): a blurred ring picture seen through reeded glass, and a small glow that follows a mouse behind the glass (Figma 4886:1856, built 2026-11-14). It took this exception over from the fluid hero (below), which never mounts beside it. It is the third and last place in the codebase drawing outside the stack above, and the number is not reused.

**Why it was allowed:**

- **The documented stack cannot express this.** Each reed shows a magnified, bent slice of what is behind it, and the glow behind the glass is bent with it. That is a lookup per pixel at an offset that depends on the pixel, a refraction, not a transition. CSS stripes over the picture were the fallback considered, and they draw lines on a picture rather than glass; an SVG displacement filter repaints the whole screen on the CPU in Safari on every pointer move.
- **Zero dependencies.** Raw WebGL2, under 200 lines of TypeScript and GLSL. three.js was not used, and it left the project with the villa in 2.1.0.
- **Off the initial load.** The shader is a dynamic import after the page is interactive. The picture is a 3KB WebP (`public/hero/glass/ground.webp`, baked by `scripts/bake-glass-ground.mjs`) that the stylesheet paints first under drawn reed lines, so the canvas only sharpens what is already there. That picture, painted as the section's background and preloaded at high priority, is usually the largest paint; it lands with the first one.
- **No loop.** One frame when the picture and the shader have loaded, one on a resize, and one a frame only while a mouse moves over the glass or the glow is fading (200ms). A still pointer and a touch screen cost nothing after the first frame.

**What it must always do** (and what to check if it is ever touched):

- **Gate `prefers-reduced-motion` in JS.** The glass is drawn, still, and the glow never is. `_reset.scss` cannot stop a requestAnimationFrame.
- **Glow only for a fine pointer.** `(hover: hover) and (pointer: fine)`; a finger has nothing for it to follow. The pointer is heard on the window, so the glow reaches the screen's edges past the page's column.
- **Gate Save-Data before the import**, and keep the CSS ground on any WebGL failure, a picture that will not decode, or a lost context. The canvas shows only once its first frame is drawn (`data-ready`).
- **Cap the light.** The shader caps the glass's luminance at `LUMINANCE_CAP` (0.14), because `--color-text-inverse` (brown-100) sits on it: 4.5:1 or better at the cap, measured exactly in the test. Contrast is a floor; the effect is not.
- **One consumer.** A second glass surface is a new decision.

`src/components/HomeHero/__tests__/GlassCanvas.test.tsx` asserts the gates and the frames; `glass-shader.test.ts` the cap against the tokens; `glass.test.ts` the WebGL calls.

#### Before it: the fluid hero, deleted

`FluidCanvas.tsx` ran a `requestAnimationFrame` loop that drives a GPU fluid simulation (`fluid.ts`, `shaders.ts`) on a `<canvas>` under the hero's copy. It replaced the villa hero on the homepage on 2026-09-28, as a temporary hero while the content is written, and held the third exception until the glass took it on 2026-11-14.

**Deleted in 2.1.0** (2026-12-12), after being unmounted on 2026-10-28 when `HomeHero` replaced it. The code is at the git tag `archive/dormant-heroes`. This record stays for why it was allowed and what it had to do: if it ever comes back, it takes the exception back from the glass rather than adding a fourth, and its conditions below stand for that day.

**Why it was allowed:**

- **The documented stack cannot express this.** The brief is brown-700 ink that swirls and dissipates behind the pointer like dye in water. That is a velocity field advecting itself and a pressure solve every frame, a computation, not a transition between two states. CSS transitions on lagged gradients were considered and read as a soft glow, not as water.
- **Zero dependencies.** Raw WebGL2, about 300 lines of TypeScript and GLSL. three.js was not used: it is still the villa's, and the "one consumer" condition in AGENTS.md stands.
- **Off the initial load.** The simulation is a dynamic import behind every gate, so it never counts against the JS budget, and the h1 is the LCP element. There is no poster image.
- **Bounded work per frame.** A fixed number of full-screen passes at 128 and 512 texels, on the GPU. The main thread does one `step` and one `draw` call. No layout reads in the loop.

**What it must always do** (and what to check if it is ever touched):

- **Gate `prefers-reduced-motion` in JS.** Same trap as the two above: `_reset.scss` cannot stop a rAF loop.
- **Gate Save-Data before the import.** The chunk must not be fetched on a connection the visitor has marked as metered. The connection estimate (`effectiveType`) is deliberately not a gate, unlike the villa canvas: Chromium derives it from recent round-trip times, so a phone hotspot or a jittery Wi-Fi reads as "3g" at full throughput (seen 2026-09-28 on Shivanshu's own machine, hero static for no reason), and the chunk it would protect is about 9KB gzipped against the villa's 716KB model.
- **Keep the CSS ground.** The section paints brown-100 with a hint of brown-800 from the stylesheet. Every gate, every WebGL failure, and every frame before the first draw shows that. The section never depends on the canvas.
- **Cap the ink.** The display shader saturates at a 60% mix of brown-100 and brown-700, because `--color-text-primary` sits on top of the field: 4.7:1 at the cap, 4.2:1 at a 65% mix. Contrast is a floor; the effect is not.
- **Run only on screen, in a visible tab, and while there is ink to move.** One IntersectionObserver, `visibilitychange`, and the simulation's own `active` flag each stop the loop.
- **The glyph layer is part of this exception, not a fourth.** `glyphs.ts` draws the hardware icons as a scrambled grid over the whole field on an offscreen 2D canvas, flips every cell to a different icon every 100ms while the loop runs, so nothing sits still under the pool, and the loop above uploads it as one texture; the display shader shows it only where the liquid is dark. It keeps clear of the copy (`data-hero-quiet` on the copy, the CTAs and the closing paragraph), because dark characters under dark text would cost the headline its contrast. If the icons never load, the liquid runs without it.
- **One consumer.** A second fluid surface is a new decision.

`FluidCanvas.test.tsx` asserted the gates and the loop's lifecycle; `shaders.test.ts` asserted the cap against the tokens in `_variables.scss`.

---

## Collaboration style

- **Stop after each deliverable for review.** Don't run ahead.
- **qera-system is read-only from this repo.** If a system document needs updating, say so — don't edit it here.
- **No co-author attribution on commits or PRs.**
- **Commit messages:** imperative mood, lowercase, concise. The diff tells what changed; the message tells why.
- **Branch strategy:** `main` is production and `latest` is staging (2026-11-21); changes reach `latest`, then `main`, by pull request. Each release is built on a branch of its own, deleted once it is live: 2.0.0 on `version/2.0.0`, and 2.1.0 on `version/2.1.0` (Shivanshu, 2026-12-04). No feature branches.
- **Push back.** If something is wrong, smells wrong, or could be better — say it immediately with the fix. Don't wait to be asked. Don't soften it.
