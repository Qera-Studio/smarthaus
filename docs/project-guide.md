# Project guide — Smarthaus

> The detail behind `CLAUDE.md` and `AGENTS.md`, moved here word for word on 2026-12-22 (Shivanshu: those two files hold only what is vital). Read the part a task touches before starting it. Where this guide and those two files ever differ, the two files win: fix this guide.
>
> Where this guide names a contrast minimum or a target size, the value is the owned-facts register's (`qera-system/charter/owned-facts-register.md`), never restated here.

# Part 1. Orientation: who, what and why (from CLAUDE.md)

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

> **Superseded.** Phase 1 (the landing) shipped as real-time WebGL, not a pre-rendered clip: a three.js villa (`villa.glb`), then the fluid hero, then `HomeHero` with its reeded glass, which is the hero today. The villa and the fluid hero were deleted in 2.1.0 (2026-12-12), and three.js with them; both are at the git tag `archive/dormant-heroes`. Part 2 ("three.js — the ban, and why it was lifted for the hero only") keeps why runtime 3D was allowed for the villa. Phases 2 and 3 are unbuilt and their description here still stands.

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

The scene manifest contract, schema, and interaction rules live in Part 2.

---

## Page inventory (priority order)

Build order. Higher priority ships first.

| Priority | Page                  | Purpose                                                                  | Notes                                                                                                                                                                 |
| -------- | --------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **P0**   | Homepage              | Hero moment + value prop + lead capture                                  | The hero lives here. First impression. Ravi and James & Emma land here                                                                                                |
| **P0**   | Contact / Get Started | Lead capture form                                                        | Server Actions + Zod + honeypot + Resend                                                                                                                              |
| **P1**   | Solutions (umbrella)  | What Smarthaus does — lighting, climate, security, entertainment, energy | One page per solution in the nav's menu, at `/solutions/<id>` (2026-11-15). **All eight built**, reviewed, in search since 2026-11-20. See "Solution pages" in Part 2 |
| **P1**   | About                 | Who Smarthaus/MapleTech is                                               | Claims constraint applies hardest here. No invented heritage. Show the parent company's track record honestly                                                         |
| **P2**   | For Designers         | Nadia's page. Professional B2B landing                                   | Documentation she can hand to her client. Integration details, process, partnership path                                                                              |
| **P3**   | For Developers        | Aditya's page. Property developer landing                                | ROI framing, project scale, volume enquiry path                                                                                                                       |
| **P3**   | Blog                  | SEO + AEO content engine                                                 | **Built 2026-11-14** at `/blog`: the articles page (search, tag filter) and one page per article. Four seed articles; see "The blog" in Part 2                        |

**Sanity Studio** lives at `/studio` — authenticated, not public. Structured fields, not freeform rich text. English and Arabic by field-level translation, not page duplication: every piece of copy holds both, and the Studio will not publish one changed without the other (2.1.0).

**Every page's content is in Sanity** (2026-11-11): copy, pictures, search metadata, contact details, the footer, the legal pages and the consent wording. Editors change the site in the Studio and publishing updates it within seconds; a draft can be previewed in place first. Layout, behaviour, the primary nav and what must work without Sanity stay in code. How it fits together, and the rules the schema enforces (the claims audit among them), are in Part 2 under "CMS — Sanity".

---

## Arabic and RTL — in 2.1.0

Every page is in English at `/` and in Arabic at `/ar`, from the same documents (Shivanshu, 2026-12-04: Arabic covers everything, the legal pages included). The Arabic was drafted by Claude and is marked for a native speaker's review after 2.1.0 is on main, a risk the client accepts, and the legal pages' Arabic for counsel's as well. How it is built is in Part 2, "Locale routing"; what it means for the design:

- **Readex Pro for Arabic, Manrope for everything else** (Shivanshu's pick). Digits stay Western (0 to 9) in both languages. Readex Pro's own Latin faces draw the brand's name and a phone number on an Arabic page.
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

| Criterion                            | What it asks                                              | Why we're not doing it                                                                                                                                                                                                 | Trigger to reconsider                                                      |
| ------------------------------------ | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| **1.4.6 Contrast (Enhanced)**        | 7:1 normal text, 4.5:1 large text                         | Kills the bronze accent on dark backgrounds. Body text (bone-on-ink) likely clears 7:1 naturally, but enforcing 7:1 everywhere removes half the palette as text-legal colours. AA's text contrast minimum is the floor | If accessibility audit reveals real user difficulty with current contrast  |
| **1.2.6 Sign Language**              | Sign language interpretation for video with audio         | No spoken-audio video content at launch. The Blender hero is silent motion                                                                                                                                             | Any video with speech is added to the site                                 |
| **1.2.7 Extended Audio Description** | Extended audio description where pauses insufficient      | Same — hero is silent, no narration track                                                                                                                                                                              | Video with narration is added                                              |
| **1.2.8 Media Alternative**          | Full text alternative for video                           | The hero is decorative/atmospheric. A text alternative adds nothing a sighted user doesn't also miss on `prefers-reduced-motion`. The poster frame + alt text covers the informational content                         | Hero carries essential information that the static fallback doesn't convey |
| **3.1.3 Unusual Words**              | Mechanism for definitions of jargon                       | Smart home terminology (KNX, Lutron, DALI) is the audience's vocabulary. Ravi and Nadia know these terms. James & Emma encounter them in context with plain-language descriptions                                      | User testing reveals comprehension issues                                  |
| **3.1.5 Reading Level**              | Supplementary content for advanced text                   | A B2B/technical site can't dumb down to lower secondary reading level without losing Ravi and Nadia. Plain language is the standard; supplementary easy-read versions are disproportionate                             | Public-sector or mass-consumer audience is added                           |
| **2.5.5 Target Size (Enhanced)**     | Every pointer target at the register's best-practice size | AA is the target (Shivanshu, 2026-12-18). 2.5.8 (AA, the register's minimum) passes on every page; 46 to 63 targets a page are under 2.5.5's size, and growing them all would change the design's density everywhere   | Visitors are seen missing targets on touch screens                         |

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
- Hero strip controls (`HomeHero/StripControls.tsx` — the pause button above the strip, and the hand on the strip; the makers' marks drift again since 2026-12-14, four makers (they stood still with three from 2026-12-12); the pause button stops them too, and a pointer over them slows them to a crawl through their own animation's rate). The homepage hero (`HomeHero/`) is a Server Component: its image strip drifts on a CSS animation over two copies of the list, stops on focus inside the track, and never moves under reduced motion, where it scrolls sideways instead. Pause sets `data-paused`, the WCAG 2.2.2 stop that hover is not: a mouse over the strip slows its drift to a crawl through the drift's own rate, easing there and back, and over a card hides the pointer and shows the card's tag, its link's words in a square of glass, in the pointer's place, moved by a frame loop that runs only while the pointer is over the strip or the pace is easing (Shivanshu, 2026-12-13, in place of the stop and the overlay; the whole card is its link; on a touch screen the tag shows still at the card's foot, and under keyboard focus in its middle). A mouse or finger drag, or a sideways trackpad swipe, moves the same CSS animation through the Web Animations API (its `currentTime`), so the strip still has one source of motion; a press is followed on `window` until release, and a drag that ends on a card's link does not open it. A drag let go while still moving carries on: the hand's speed over its last `FLING_WINDOW_MS` goes into the same eased glide the page's scroll uses, at every width, and eases off to a stop (Shivanshu, 2026-12-16); a press catches it, and it never moves under reduced motion. The arrows were removed on 2026-10-28. The page's scroll leaves the strip alone at every width (Shivanshu, 2026-12-21; "The homepage opening" in Part 2). It also takes `data-intro` off `<html>` once the opening's last step has played: see "The homepage opening" in Part 2
- Contact bar arrows (`AnnouncementBar/AnnouncementScroller.tsx` — steps the bar's one-item-wide scroll-snap row and wraps at both ends). The bar sits above the nav on every page; swiping is native scroll snap, and from md up all three items share one row with no arrows
- The figures' roll (`Stats/RollingFigures.tsx` — one IntersectionObserver and a timer, no requestAnimationFrame; each figure rolls up once in 1.6s as the list comes on screen, blurred while it runs, as an attribute the stylesheet draws over the real text, which never changes; never under reduced motion)
- The homepage's scroll reveal (`ScrollReveal/ScrollReveal.tsx` — one IntersectionObserver that moves one attribute, and renders nothing; the animation is CSS in `globals.scss`. See "The scroll reveal" in Part 2)
- About page values (`About/ValuesHover.tsx` — delegated pointer listeners that open a value while a mouse rests on it and close it when the mouse leaves, unless it was clicked; the rows are native `<details name="values">`, so one-at-a-time, click, keyboard and no-JS are the browser's)
- The hardware rows (`Hardware/HardwareRows.tsx` — keeps one native `<details name="hardware">` row open, turns the rows every 4s with a pause button (WCAG 2.2.2), holds off screen, under keyboard focus and under a press, never starts under reduced motion, and loads the shut rows' pictures once the section is a screen away. See "The hardware" in Part 2)
- The loading splash's hydration mark (`Loader/SplashReady.tsx` — renders nothing; one effect sets `data-hydrated` on `<html>` once React has hydrated, the last of the four things the splash's boot script waits for on a first load. The splash itself is server-rendered and driven by `src/lib/splash-boot.ts`: see "The loading splash" in Part 2)
- Contact form (`contact/ContactForm.tsx` — form state; Turnstile is V2, Part 2 "Spam protection")
- The visit form (`visit/VisitForm.tsx` — form state over its server action, as the contact form)
- The language toggle (`LanguageToggle/LanguageToggle.tsx`, 2.1.0 — the path only, to link the page to its twin in the other language; rendered on the server with the path, so it works without JavaScript)
- Every internal link (`LocaleLink/LocaleLink.tsx`, 2.1.0 — next/link that keeps the page's language, `/packages` becoming `/ar/packages` on an Arabic page). Client components read the page's language and path through `usePage()` (`src/lib/use-page.ts`), never from `usePathname()` directly: a page prerendered in English is built at `/en/...`, and that prefix must never reach a link
- Mobile navigation (`Nav/NavShell.tsx`: toggle state, the observers that shrink the bar and hide it over the footer, and the Solutions menu: open state from lg, the solutions in place of the links below it; a new page closes it), `Nav/SolutionsMenu.tsx` (the solution in hand, the swipe on its picture, and the opening: a solution with a page grows its picture into that page in a view transition, see "Solution pages" in Part 2), `Nav/ground.ts` (marks the page's dark boxes, so the bar's light copy shows only over them; it measures when the page or the bar changes size, and nothing runs on a scroll), and `Nav/NavLink.tsx` (`aria-current` on the current page, which only the client router knows after a soft navigation)
- The homepage's process cards' drawings (`ProcessCards/ProcessMotion.tsx` — one IntersectionObserver that sets `data-motion` on a card once it is half on screen, and back once it is wholly off; renders nothing. The drawings' run is CSS, every part of it done inside five seconds, and never under reduced motion. See "The process cards" in Part 2)
- The solution pages' "Works with" diagram (`WorksWith/Wiring.tsx` — which tab is picked, the panel's 4.5s cycle through the pairs as a CSS animation's end, the glowing progress bar along the picked wire, a pause button for both (WCAG 2.2.2), one IntersectionObserver that holds the cycle off screen, and the arrow keys; the geometry is CSS. The middle is a label with no card (Shivanshu, 2026-12-19, after standing still from 2026-12-12). Nothing moves under reduced motion. See "Solution pages" in Part 2)
- The contact bar's and the footer's WhatsApp link (`WhatsAppLink/WhatsAppLink.tsx` — `usePathname()` only, to start the message with the page it was sent from; rendered on the server with the path, so it works without JavaScript)
- The chat box (`ChatBox/ChatBox.tsx`, 2.1.0: at every hour, Dubai time, a launcher that says whether the person is online or away, and the box: an introduction and popular questions, the visitor's messages, staff replies under an alias with "Sent" and "Seen by" in words, a card for a site page a reply names, "Move to WhatsApp" once, and out of hours an optional form for the reply by WhatsApp or email. A poll every 4 seconds while open and every 15 while closed (only within an hour of the last message, never in a hidden tab), the chat's id in localStorage. Whenever `chatFromEnv()` finds the chat off, and before hydration, a WhatsApp link in its place. Our own island: no third-party script and no CSP change. Escape closes, focus returns to the launcher, replies arrive in a `role="log"`. A reply Claude put into Arabic (`src/lib/translate.ts`, server only, with `ANTHROPIC_API_KEY`) says "Machine-translated from English" after its time. See `docs/runbooks/chat-box.md`)
- Legal page table of contents (`LegalPage/LegalToc.tsx` — active-section tracking via IntersectionObserver)
- The articles page's search and tag filter (`Blog/ArticleBrowser.tsx` — two controlled fields that choose among the articles the server already sent; nothing is fetched as you type, the search button only puts the field down, and without JavaScript every article is listed)
- The consent banner and its preferences panel (`Consent/ConsentShell.tsx`), and the footer's Cookie Preferences link (`Consent/PreferencesLink.tsx` — opens the panel in place; its href, `/cookie-preferences`, is the path without JavaScript)
- The back-to-top button (`ScrollToTop/ScrollToTop.tsx` — a sentinel and one IntersectionObserver show it once the page top has scrolled away; the scroll is `scrollTo`)
- A solution page's picture (`Solution/SolutionPicture.tsx` — the menu's own, or the one the visitor opened the page with from the hero strip or the hardware, chosen once as the page arrives), and the features grid's two pictures taking turns (`Solution/TurningPictures.tsx`, with a button to stop them, WCAG 2.2.2)
- The bento's looping drawing (`Bento/LoopingDrawing.tsx` — an animated SVG in an `<img>`, stopped by showing its still copy)
- The error pages (`[lang]/error.tsx`, `global-error.tsx`: Next requires an error boundary to be a client component). The Studio is no island: since checklist 264 it is static files Sanity's own build makes, and nothing in Next imports it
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
- **Run only while there is something to move.** Nothing runs off screen (an IntersectionObserver), and where nothing can hover (`any-hover: none`) the loop runs from a finger landing until the field has settled (`SETTLE_STEPS`), so an idle phone spends nothing on it. A finger drives the field only while it is down; that replaced a fine-pointer gate on 2026-09-13, which had sent every phone the plain text.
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
- **Cap the light.** The shader caps the glass's luminance at `LUMINANCE_CAP` (0.14), because `--color-text-inverse` (brown-100) sits on it: the text contrast minimum or better at the cap, measured exactly in the test. Contrast is a floor; the effect is not.
- **One consumer.** A second glass surface is a new decision.

`src/components/HomeHero/__tests__/GlassCanvas.test.tsx` asserts the gates and the frames; `glass-shader.test.ts` the cap against the tokens; `glass.test.ts` the WebGL calls.

#### Before it: the fluid hero, deleted

`FluidCanvas.tsx` ran a `requestAnimationFrame` loop that drives a GPU fluid simulation (`fluid.ts`, `shaders.ts`) on a `<canvas>` under the hero's copy. It replaced the villa hero on the homepage on 2026-09-28, as a temporary hero while the content is written, and held the third exception until the glass took it on 2026-11-14.

**Deleted in 2.1.0** (2026-12-12), after being unmounted on 2026-10-28 when `HomeHero` replaced it. The code is at the git tag `archive/dormant-heroes`. This record stays for why it was allowed and what it had to do: if it ever comes back, it takes the exception back from the glass rather than adding a fourth, and its conditions below stand for that day.

**Why it was allowed:**

- **The documented stack cannot express this.** The brief is brown-700 ink that swirls and dissipates behind the pointer like dye in water. That is a velocity field advecting itself and a pressure solve every frame, a computation, not a transition between two states. CSS transitions on lagged gradients were considered and read as a soft glow, not as water.
- **Zero dependencies.** Raw WebGL2, about 300 lines of TypeScript and GLSL. three.js was not used: it is still the villa's, and the "one consumer" condition in Part 2 stands.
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

# Part 2. Engineering: how (from AGENTS.md)

## Scene manifest contract

The Blender pipeline exports `src/content/scene-manifest.json`. The site reads it at build time. Swapping placeholder renders for final renders requires **zero code changes** — only new asset files and an updated manifest.

### Schema

The hero has three phases: landing (static), approach (transition video), and explorer (interactive hub with service branches).

```
manifest = {
  landing: {
    still: { desktop: path, mobile: path },         // 110% oversized for parallax travel
    parallax: { x: number, y: number },             // max px shift (e.g. 25, 15)
  },
  approach: {
    clip: { desktop: path, mobile: path },         // zoom + rotate + peel video
    poster: { desktop: path, mobile: path },
  },
  explorer: {
    base: { desktop: path, mobile: path },         // dusk isometric still
    services: [
      {
        id: string,                                 // e.g. "garage"
        label: string,                              // tab label: "Garage"
        deviceId: string,                           // join key to Sanity CMS
        cameraMove: { desktop: path, mobile: path },// clip: isometric → service area
        demo: { desktop: path, mobile: path },      // clip: automation effect
        poster: { desktop: path, mobile: path },    // fallback still for this service
      },
    ],
  },
}
```

- All `path` values are relative to `public/hero/`
- Mobile renders are separate portrait compositions (4:5), never a CSS crop of desktop (16:9)
- `deviceId` is the join key to hotspot copy in Sanity CMS
- A service with `cameraMove` or `demo` set to `null` degrades to its `poster` still — this is how placeholders work during development

### Implementation

- **`src/lib/manifest.ts`** — Zod schema + typed loader. **Not yet imported by any page**: it is the contract for hero phases 2 and 3, which are unbuilt, so today it is enforced only by `src/lib/__tests__/manifest.test.ts`. Once `HeroStage` reads it, a malformed manifest fails the **build**, not the browser
- **`src/content/scene-manifest.json`** — the manifest file itself. Committed to git. Updated by the Blender Python export module
- **Asset directory:** `public/hero/landing/`, `public/hero/approach/`, `public/hero/explorer/{serviceId}/`

### Validation rules

The build must fail if:

- Any non-null `path` in the manifest does not resolve to a file in `public/`
- Any `service.id` is duplicated
- Any `service` is missing a `poster` (stills are never optional — they're the reduced-motion fallback)
- The manifest fails Zod parsing

---

## Hero interaction rules

### Phase 1 — Landing

> **SUPERSEDED — this section describes an image-parallax landing that is not
> what shipped.** Phase 1 shipped as real-time WebGL: a three.js villa
> (`villa.glb`), then the fluid hero, then `HomeHero`'s reeded
> glass, which is the hero today. The villa, the fluid hero and three.js were
> deleted in 2.1.0 (2026-12-12), with the Blender export script; all are at
> the git tag `archive/dormant-heroes`. The still-image parallax below, and the
> 45-frame cursor grid that briefly replaced it, are gone too. See the three.js
> section under "Dependency policy" for why the villa was allowed. Phases 2
> and 3 below are unbuilt and their spec still stands.
>
> What carried over unchanged: the two CTAs, the camera range (azimuth ±4°,
> elevation 0–5°, one-sided so the camera never looks up from below ground),
> the server-rendered still as the LCP element, and every adaptive-loading and
> reduced-motion gate.

Front-view villa on warm background with **mouse-driven parallax**. Heading, subtitle, two CTAs: "Book a site visit" (primary) and "Explore Villa" (secondary).

**Parallax effect:** The villa render is 110% of the display container. Container has `overflow: hidden`. On `mousemove`, a client component updates `--parallax-x` and `--parallax-y` custom properties (normalized -0.5 to 0.5). The image transforms: `translate(calc(var(--parallax-x) * -25px), calc(var(--parallax-y) * -15px))`. Subtle — enough to feel 3D, nothing more.

- Mouse handler throttled via `requestAnimationFrame` (no scroll listeners, no resize listeners)
- `prefers-reduced-motion` → parallax disabled, static centered image
- Mobile/touch devices → parallax disabled (no persistent cursor position). Optionally respond to `deviceorientation` API if available — same subtle range
- The image is the LCP element: server-rendered `<img>` with `fetchpriority="high"`, visible on first paint. No entrance animation that delays LCP

**Blender render spec for the landing still:**

- Front-facing villa, camera slightly elevated (~8° above horizontal)
- Render at **110% of display area** — desktop: 2112×1320 minimum (1920×1200 × 1.1); mobile portrait: 1188×1584 minimum (1080×1440 × 1.1)
- The extra 10% on each edge provides the parallax travel range
- PNG 16-bit for the conversion pipeline (→ AVIF primary + WebP fallback via the planned optimise-images script)
- Warm afternoon lighting, palette consistent with brand (brown-100 bg tones, brown-400 bronze warmth in the light)

### Phase 2 — Approach

**Triggered by clicking "Explore Villa."** Not scroll-driven — scroll-scrubbing video stutters on mobile and inflates file size. The approach is a one-shot clip that plays smoothly on click.

During playback:

- Heading, subtitle, and CTAs fade out (CSS transition on a parent class toggle)
- Camera zooms into the villa, rotates, villa peels into cutaway
- On completion, the explorer (phase 3) is revealed

If the user scrolls past instead of clicking "Explore Villa," the hero scrolls away normally. The interactive experience is opt-in.

### Phase 3 — Isometric explorer

Dusk-lit floating cutaway. Everything goes dark to enhance automation visibility.

**Service tabs:** Vertical tab list on the right side. ARIA `role="tablist"` with `role="tab"` buttons. One tab per automation service (Garage, AC, Lighting, Security, Entertainment, Energy).

**On tab click:**

1. Camera-move clip plays: isometric view → service area
2. Demo clip plays: automation effect (garage door opening, AC activating, lights adjusting)
3. Service info panel appears with indexable text (device name, description) from Sanity via `deviceId`

**On scroll from explorer:** Exit the interactive section, continue to proof/credentials. No reverse animation — the section scrolls away naturally.

**Reversible actions** (gate open/close) need clips rendered in BOTH directions — video cannot reliably play backwards.

### Video element rules

All clips: `muted playsinline preload="none"` with a poster. Clips load on demand — `src` set only when the clip is about to play. AV1 primary via `<source type="video/av1">`, H.264 fallback.

### Adaptive loading

`prefers-reduced-motion`, `Save-Data` header, or slow connection (`navigator.connection.effectiveType === '2g' || '3g'`) → stills only, no clips, no camera moves. Service tabs still work: clicking a tab cross-fades to that service's poster still and shows the info panel. All meaning lives in HTML text.

### Accessibility

- The `<video>` elements are `aria-hidden="true"` (decorative media — see Part 1 accessibility section)
- Service tabs are a real ARIA tablist — keyboard navigable with arrow keys, Enter/Space to activate
- Service info panels contain indexable, screen-reader-accessible text
- Poster frame `<img>` has descriptive `alt` text (visible to screen readers, used as reduced-motion fallback)
- `prefers-reduced-motion` path: landing still → static dusk isometric still → service poster stills. No clips play. All content still accessible via tabs

---

## The Process stack — sheets on scroll

`src/components/Process/` is six full-screen brown-950 sheets under the form on `/visit` (Shivanshu, 2026-12-20; on the homepage, after the hardware, until then), one per sheet of the `visitPage` document's Process sheets in Sanity (seed: `sanity/seed/visit-page.ts`). Each pins at the top of the screen when it gets there, and the next rises from the bottom edge and covers it, like a sheet of paper pushed up over the last. It replaced the horizontal rail and its portal zoom on 2026-10-04, at Shivanshu's call; the rail is kept at the git tag `archive/process-rail`.

### The mechanism

`position: sticky; inset-block-start: 0` on each `<li>`, inside one `<ol>`. Later sheets paint above earlier ones by source order, so no z-index. The list is the sticky containing block, so when the last sheet arrives the whole stack leaves together. No timeline, no listener, no client code: the section is a Server Component.

Three things that are load-bearing:

- **Every sheet is exactly one screen (`100svh`).** CSS cannot pin a box by its bottom edge without knowing its height, so a pinned sheet taller than the screen has its foot covered before anyone reads it. The images give way instead (`min-block-size: 0` on the frames), and `e2e/process.spec.ts` asserts every sheet's content fits on all three devices. New copy that does not fit fails that test; shorten it or drop a picture rather than letting the sheet grow.
- **The stack is gated: `prefers-reduced-motion: no-preference` and `min-height: 32rem`.** Below that height (a phone on its side, or the desktop at 200% zoom) the copy and a picture cannot share one screen, so the sheets become plain sections and the frames take a 4:3 box of their own. Reduced motion gets the same plain layout.
- **Below lg the sheet pads its foot by the floating nav bar**, so copy and pictures stop above it while the ground still runs to the screen edge. From lg it pads its head by the nav capsule.

**No hold and no snap** (Shivanshu, 2026-12-12). On the homepage the stack once held the section before it still under its first sheet, which rose at 80% and grew to fill the screen. Both are gone: the form scrolls away as any section does, and the first sheet rises and pins whole, as every later one does. The stack has no client code.

**The last sheet meets the footer**, dark on dark: no space below the section, nor the room `main` keeps for the bar on a phone (`globals.scss`), where a gap was a light stripe between two black grounds. The form numbers its steps too ("Step 1 of 4"), so the sheets are a section of their own, outside the form, under their own `<h2>`, and say "Step 01".

**Half a screen on each sheet** (Shivanshu, 2026-12-15: the next lifted as soon as the last had arrived). Every sheet but the last has `$sheet-hold` (50svh) of margin after it, so the page scrolls that far with a sheet pinned whole before the next begins to rise. The pinned sheet covers the gap; the list's own ground, brown-950, fills it where the screen is taller than 100svh. CSS only, in the stack's media query, so reduced motion and a short screen keep the plain sections. Not a hold of the kind above: nothing outside the stack is held, and nothing snaps.

**The first sheet** (Shivanshu, 2026-12-15): its copy pinned to the top start and the index of steps to the bottom end from lg, the index's names at 16px, and no line above the title.

**The ground runs the screen's full width** (2026-11-14): the sheets reach past the page's 1440px column to both edges of any screen, and give the distance back as padding, so their content stays in the column.

**The pictures' parallax** (2026-11-04). In the stack each picture is 22.5% taller than its frame and slides down through it on `animation-timeline: view(block 0px)`, on the screen's own edges rather than html's scroll padding, which moves with the nav and the consent banner (2026-12-13), a tenth shallower than the hero strip's (CSS; still in Firefox). Sheet and frame are `overflow: clip`, because `hidden` is a scroll container and `view()` would watch it. A pinned box's timeline stretches while it stays pinned, so the range is a length, one screen of scroll; browsers start it part of the way up the rise.

### Accessibility

Single-axis now: nothing scrolls sideways, so the 1.4.10 Reflow exception the rail carried is gone, and with it the focusable `role="group"` scroller. Six `<h3>` in a real `<ol>`, with the section's `<h2>` on the first sheet in the slot the steps use for "Step 01", read but not shown (Shivanshu, 2026-12-15, who took the line off the sheet), so the six `<h3>` still sit under it.

### Photography

The eight Process pictures are the client's approved AI images (`public/hero/process/`, 2026-12-13), and `src/sanity/__tests__/seed/process.test.ts` holds that none is ticked "Temporary stock image". Production gets them with the `visitPage` document.

---

## The loading splash

`src/components/Loader/Splash.tsx` covers the page on a visitor's **first full load in a tab**, and never again in that tab: not on a reload, and not on a soft navigation, which never re-renders the root layout.

- **Decided before first paint.** `src/lib/splash-boot.ts` runs in `<head>` and sets `data-splash` on `<html>`: `show` on a first load (and records it in `sessionStorage`), `skip` after that. The splash is server-rendered but **hidden by default**, so a repeat visit never flashes it, and with JavaScript off or storage blocked it never shows, since nothing could take it down.
- **A loader, not a timer** (Shivanshu, 2026-12-12). It covers the page until the page is ready on this device, which is four things, each measured: the HTML parsed; the stylesheets in and the fonts they lay the page out with loaded; every picture on the first screen decoded (an IntersectionObserver's first look, so clipped and lower pictures do not count, plus the pictures preloaded for a stylesheet, the hero's ground); and hydration, which `SplashReady` marks as `data-hydrated` on `<html>`. Until then it was a timer: it waited for every picture on the page and held a ready page 600ms at least, so it covered fast loads for nothing and lifted at its cap before a slow one was ready.
- **Fast devices see nothing of it.** A page ready inside `SPLASH_GRACE_MS` (500ms) is let through at once with no fade: the splash was only its ground. Past the grace the loader shows itself (`data-splash-busy`): the mark, and a bar and count that read the share of those checks done, never a clock. It then stays `SPLASH_HOLD_MS` (400ms) at least, so it never flickers, completes the bar and fades (`leaving`, then `done`). At `SPLASH_MAX_MS` (5s) it leaves regardless: the words are in the HTML, and past five seconds they serve a visitor better than a cover. Under reduced motion the bar steps instead of easing. **While it is up it touches nothing but itself** (2026-12-20): its progress is written on `#splash`, never on `<html>`, whose custom properties every element inherits, and the count changes inside its own text node, since a node put in or taken out has every `:has()` asked again; either restyled the whole page 60 times a second. Hidden by CSS state rather than DOM removal, because the element is React's.
- **The page's own ground.** The canvas colour, and on the homepage the dark hero's (`data-splash-ground`, set from the address, `SPLASH_DARK_PATHS`): the hero is some 18KB of gzipped HTML in, past the first round trip, so a stylesheet rule that looked for it painted the light ground first on a slow connection.
- **Above everything** on `--z-modal`, the consent banner included; the banner is painted underneath from the first frame.
- **e2e marks it seen** for every spec through the product's own `sessionStorage` key (`e2e/fixtures.ts`); `e2e/splash.spec.ts` opts back in with `test.use({ splash: true })`, and checks on each device that it leaves only with those checks in or at the cap, shows itself past the grace while a font is held back, and never outlasts the cap on pictures that never load.

## The homepage opening

On every full load the homepage builds itself in order (Shivanshu, 2026-11-04; the hero redesigned 2026-11-14): the title word by word, the subtitle word by word from 533ms; at 800ms the email field, the strip, the nav and the contact bar together, each over about 2.1s; at about 1.1s the four proofs, the makers' marks and the pause button. The last of it lands at about 3.3s. Five seconds is the ceiling: motion that starts by itself and runs past that needs a pause control (WCAG 2.2.2), and a test holds it under. The words fade only, as inline spans, so a screen reader still reads one sentence; their delays are `nth-of-type` rules in the stylesheet. The timings are custom properties on `:where(:root[data-intro])` in `HomeHero.module.scss`, so the nav and the bar read the same numbers.

- **The strip comes in like a metro.** A second animation on `.track`, added to the drift (`animation-composition: add`), so the drift keeps its clock: 1.6s on a hard ease-out, from the two lead cards at the screen's right edge, past the left edge, to the first card's place at rest. The lead cards are a third, inert list off the track's start (`data-lead`), clipped at rest; the track's rest and the first card's place, the LCP, are unchanged. Holds on the drift name two play states, and hover's crawl is the drift's own rate, so nothing stops or slows this. CSS only.
- **One label takes the pointer's place over the whole strip** (Shivanshu, 2026-12-21, in place of a tag to each card): it stays open to every edge and over the gaps, where it keeps the last card's words. The words two labels share at their start ("View") never move against the pointer; the name after them rolls over, and the label grows and shrinks at its end alone, to the left in Arabic. Each card's own tag is for keyboard focus and a touch screen.
- **The page's scroll leaves the strip alone, at every width** (Shivanshu, 2026-12-21): it drifts at its own pace while the page moves past it. From lg the scroll glided it on and back from 2026-11-04 until then. A drag let go while still moving carries on at every width (Shivanshu, 2026-12-16): the hand's speed over its last `FLING_WINDOW_MS` (80ms, so a hand that rested first adds nothing) goes into a glide (`speedUp()`, `glide.ts`) that eases away, nine tenths of it within a quarter second, worked out at the release and run as one Web Animation over the drift's, which takes over where it ends; no requestAnimationFrame and no timer. A flick back stands the drift aside, and it returns from nothing over 400ms (`DRIFT_RETURN_MS`), since running back into a full-speed drift read as a bounce. And each photograph is 25% taller than its card and slides through it on a scroll timeline, as the About page's pictures do (CSS; still in Firefox).
- **From lg a card is up to 30vw wide.** `--hero-strip-block` is that card's height at 4:3 (a width in the strip's own height, `cqb`, since `aspect-ratio` left WebKit a blank gap at the loop's seam), capped at 36svh; below lg the cards keep their size.
- **The strip starts at 95% of the screen** (Shivanshu, 2026-11-14), so only its top shows above the fold and the page asks to be scrolled. The glass fills the screen down to it (`--hero-peek`); the hero is a minimum, not a fixed height, so copy that needs more room pushes the strip down rather than running under it.
- **The hero is dark: reeded glass over a blurred ring**, drawn by the stylesheet first and sharpened by `GlassCanvas` (Part 1, the third canvas exception). Its text is `--color-text-inverse`; from lg the nav at rest takes the light ink and the light button over it (`Nav.module.scss`, "Over the homepage's dark hero"), and the capsule is unchanged.
- **The email field sends a lead at once** (`HeroLead`, `submitHeroLead`): an address alone, through the same honeypot, rate limit and duplicate guard as the two forms, its subject the address since there is no name. No privacy line beside it, at Shivanshu's call (2026-11-14), confirmed after the risk was raised; cleared by counsel (Shivanshu, 2026-12-18: settled, not to be asked again).
- **The makers' marks** drift in a loop under the proofs, four makers since 2026-12-14 (Shivanshu, 2026-12-14; they stood still in the middle with three from 2026-12-12; `brands.ts`, in code, not Sanity, since a mark is a file here). `BRAND_RUNS` at `DRIFT_RUNS` lays the list out again as copies, and the stylesheet runs the rail only while its track holds them (`:has([data-copy])`), the strip's CSS pattern, stopped by the strip's pause button (WCAG 2.2.2) and slowed to a crawl under a pointer (`BRANDS_HOVER_RATE`); under reduced motion the copies go and the marks stand still. `BRAND_RUNS` at 1 stands them still in the middle again, wrapping on a narrow screen. One tone, light, whatever colours their files carry; their own colours under forced colours.
- **Gated on `data-intro` on `<html>`.** `src/lib/splash-boot.ts` sets it on every full load, before its storage check. StripControls takes it off once the pause row has faded in, the opening's last step (`animationend` of `hero-in` on its own row), so a soft navigation back to `/` finds the hero at rest; never on unmount, which React's development double mount turned into "no opening at all", and a reload plays it again. Without JavaScript it is never set, and nothing waits on an animation. The gate sits in `:where()`, adding no specificity; the nav and the bar also need `:has([data-hero])`, so only the homepage plays it.
- **Paused under the splash** (`data-splash="show"`), so it starts as the splash lets the page through rather than finishing unseen.
- **Held at its end until `data-intro` goes, then let go.** Every piece fills both ways, so none can draw its first frame again as its last, which WebKit did to some when they let go at their own end (2026-12-21, checklist 221); once the attribute is off, opacity and translate are the element's own again, and the nav's own states depend on that. StripControls takes it off at once if the opening was over before the script ran.
- **Never under reduced motion.** Every rule sits inside `prefers-reduced-motion: no-preference`.
- **e2e holds it off** for every spec but `e2e/intro.spec.ts` (`e2e/fixtures.ts`, `intro`), since axe reads half-faded text as low contrast.

## The scroll reveal

Below the hero, the homepage's section headings fade in word by word and sharpen, 400ms after arriving and over 1.2s each, so it is still playing once the scroll has stopped (6px of blur, none on a phone, 60ms apart); the paragraph under a heading follows it; and the groups rise 28px and fade (90ms apart, capped at the sixth), once, as each comes on screen (Shivanshu, 2026-11-04). Homepage only for now: `<ScrollReveal />` is mounted in `src/app/[lang]/page.tsx`, and `data-reveal` does nothing without it, which is why `/packages` can share the tier cards. The rules are in `globals.scss`.

- **Hidden late, not early.** Everything is visible in the server HTML. Only once ScrollReveal runs does what is still below the screen get `data-reveal="waiting"`. Nothing on screen waits for JavaScript, a failed script leaves the page standing, and there is no boot-script gate.
- **Animations, not transitions.** They fill both ways, and ScrollReveal takes the mark off as soon as they have ended, so a card's own hover keeps its timing and WebKit draws no blink at the end: 66 of the pieces faded in over 12 loads had one, and none since (2026-12-21, checklist 221).
- **Inner content only, never the Process sheets, the hero, the nav, the carousels or the form.** `opacity` and `translate` on a parent break the glass and sticky inside it, and a slide off screen sideways would never come into view.
- **Not in print, and not under reduced motion.** The hidden state is in `@media screen` and `no-preference`.
- **e2e holds it off** for every spec but `e2e/scroll-reveal.spec.ts` (`e2e/fixtures.ts`, `reveal`).

## The page fade

Going from page to page, the new page's content fades in over 900ms, under a nav, a contact bar and a footer that stand still (Shivanshu, 2026-12-19, in place of a page turn tried the same day, which looked abrupt). CSS, in `globals.scss`: `@starting-style` gives what the router has just put in `main` its first frame at no opacity, and a transition takes it to its own, so it plays once and leaves nothing behind for the glass and the sticky sheets inside to trip on.

- **The router marks it.** `onRouterTransitionStart` (`src/instrumentation-client.ts`) sets `data-page-fade` on `<html>` as a navigation starts, so a first load never fades, and takes it off going back or forward, to a page the visitor has seen.
- **Never over the solution opening**, which has its own way in (`:not([data-solution-opening])`), and never under reduced motion. A browser without `@starting-style` shows the page at once.
- **e2e holds it off** for every spec but `e2e/page-fade.spec.ts` (`e2e/fixtures.ts`, `pageFade`), since axe reads half-faded text as low contrast.

## The process cards

Above the hardware (Shivanshu, 2026-12-20), and on no solution page any more, where the same three stood on all eight from 2026-11-16: a heading and its line at the start, then three framed cards in an `<ol>`, Site visit, Installation, Maintenance, each with its drawing large and centred at the top and its title and line left aligned at the foot; one under another on a phone, a row from md. `src/components/ProcessCards/`; copy in the homepage document's "Process cards" tab, exactly three steps, approved as written (2026-11-19). The Process stack further down is the same job told step by step.

- **One height, two rows.** From md the cards share two rows (CSS subgrid), the drawings' and the words', so every title starts level and the longest line reaches the foot.
- **Under a pointer, a card's title glides home and its line is written** (Shivanshu, 2026-12-19, in place of a box that grew from the middle of the cards). At rest the title stands at the card's foot at 1.6 times its size (`$title-rest`); under a pointer or a keyboard's focus it glides up to its own place and size, and the step's line fades in under it a letter at a time, 5ms apart, or a word at a time in Arabic, whose letters join. The layout is the card with its line shown and never changes: the title is moved to the foot by transforms (`.stepRise`), so nothing shifts. The line is in the HTML once as text, for a screen reader, and once as spans hidden from it. Only where a pointer hovers; on a touch screen and under reduced motion the title and its line simply stand. `e2e/process-cards.spec.ts` steps the glide a frame at a time.
- **The drawings move.** The drawings are code's, not Sanity's (`PROCESS_DRAWINGS` in `ProcessCards.tsx`, the SVG itself in `drawings.json` beside it), matched to the steps by order and each described in `src/lib/picture-alt.ts`. They are drawn in the page, so their parts can move (Shivanshu, 2026-12-19): each moving part is marked `data-part`, and a copy that only appears in motion (a ping round a marker, the current along a wire, the light chasing round a ring) is drawn at no opacity, so at rest the drawing is the one that was approved. The page builds them as React elements on the server (`drawing.ts`), never as `dangerouslySetInnerHTML`, which a soft navigation writes through innerHTML, a Trusted Types sink. **Their motion:** once a card is half on screen (`ProcessMotion.tsx`, one IntersectionObserver that sets `data-motion`) its drawing plays a run, the scan line sweeping and the markers pinging, the plan and the floors settling, the current along the wires, the ring lit round and the tick drawn, and then rests: every part done inside five seconds, its delay and ease included, so it needs no pause button (WCAG 2.2.2). `src/components/ProcessCards/__tests__/styles.test.ts` adds up every part's run and `e2e/process-cards.spec.ts` reads each one's end in the browser. Wholly off screen and back, it plays again. Under a pointer the same parts loop while it stays and hold where they are when it leaves, the visitor's own start and stop. CSS only, transform, opacity and stroke offsets; never under reduced motion, and never looping on a touch screen. **The line under each step shows only under a pointer** (Shivanshu, 2026-12-19; how, above), in a place kept for it so the card never changes size; the cards take focus, so a keyboard shows it too, and on a touch screen every line shows.
- **Their elements count.** The homepage is 2,161 elements with them, and its budget went to 2,500 (Shivanshu, 2026-12-20; `e2e/dom-budget.spec.ts`). So the browser skips each drawing until it is near the screen (`content-visibility: auto`, in a box of the drawing's own shape).

## The hardware

Eight rows on the homepage after the process cards, one per system, with the open row's picture (Figma 5193:578; Shivanshu, 2026-12-20, in place of the carousel, which moved on every 5s). `src/components/Hardware/`; copy and pictures in the homepage document's Hardware tab, cameras last (Shivanshu, 2026-10-02).

- **Native rows.** Each is a `<details name="hardware">`, so the browser opens one at a time, by pointer and keyboard and without JavaScript; the first is open on load. `HardwareRows.tsx`, the one client island, keeps one open (a press on the open row is let go, so there is always a picture), holds a pressed row under the finger on a phone (a row shutting above it shuts at once there, `data-snap`), and loads the shut rows' pictures once the section is a screen away.
- **The rows take turns every 4s** (Shivanshu, 2026-12-21), in order, the first after the last, counted from the start of each change. The timer is a CSS animation drawn as a line filling along the open row's top rule; each of its iterations opens the next row. A pause button above the list's end stops it (WCAG 2.2.2); it holds while the rows are out of the middle 40% of the screen (checklist 266: held while under 40% of them was on screen, they sat still in plain sight on a phone, where they run past a screen and 40% of them asked for nearly all of it), under keyboard focus in the list and while the list is pressed, by mouse or finger (a turn between a press and its release used to shut the row before its button opened anything), a press on a row ends it for good with its button, and under reduced motion it never starts. Nothing is announced.
- **A change on one clock, 1.5s** (Shivanshu, 2026-12-21). From the first moment the rows fold and unfold, the names grow or give way, the new picture slides in over the last, from below when its row is further down the list and from above when further up (`data-from`, set before the row opens), and the new words rise 16px into place, all on one curve: 90% of the way at 0.3s, the last 10% over the other 1.2s. Its length and its curve are the two numbers to change (`$change`, `$settle`). The old words fade in the first 200ms. The last picture stays still and goes once covered. Nothing stands still before it, since a wait and then a quick move reads as a snap. Never on load, and under reduced motion the rows swap at once.
- **Nothing outside the section moves, at any width** (Shivanshu, 2026-12-21). Every open row's words take one height, the longest row's (`$open-row` from lg, `$open-row-narrow` below), and the shutting and opening rows fold on one clock and curve, so the section keeps its height in every frame; `e2e/hardware.spec.ts` reads the next section's place frame by frame through all eight changes. A shut row's words are hidden by `visibility`, which the browser holds to the fold's end, not by `content-visibility`, which WebKit drops at once with the height it gave; `display: flow-root` on `::details-content` keeps the picture's margin inside the fold. `_reset.scss` does not reach `::details-content`, so its motion is set only under `prefers-reduced-motion: no-preference`.
- **From lg** the picture stands beside the list at the column's end, 49% of it, level with the list top to foot, the open row's frame over the others. Below lg it is inside the open row under its words.
- **The names** are headings: a shut row's `heading(minor)` at 65% ink, the text contrast minimum or better and full ink under a mouse, the open row's `heading(group)`. The frame's 16px regular and 32px medium are not heading roles. `e2e/hardware.spec.ts` holds all of it.

## The six cards

Under the hardware (Shivanshu's design, 2026-12-21; `src/components/Bento/`): "What you can hold us to" and its line, then privacy beside the villa, one team, eight hours at the door, the SIRA licence, no lock-in over the lock, and the demo. Three rows of 275px from lg, wide and narrow, narrow and wide, two halves; two across from md; one column on a phone; mirrored in Arabic. A Server Component with one client island, `LoopingDrawing`.

- **The words are his, and each is a promise**, so `src/sanity/__tests__/seed/bento.test.ts` writes them out: footage kept in the house, a technical team at the door in 6 hours (8 until 2026-12-28, Shivanshu, to match the other claims), a SIRA licence in Dubai and technicians who carry its cards, and a working system brought to a second visit. They are in the homepage document's "Six cards"; the grounds, the drawings and the emblem are code's. Changing a promise is his decision.
- **The two drawings are files, not markup**, each hundreds of elements against the homepage's budget (`e2e/dom-budget.spec.ts`). The villa's walls rise and its roof shuts to his recording, ten seconds a loop; the lock's rings spread. Neither ends, so **each has a stop** (WCAG 2.2.2): a button that draws only its focus ring, over the villa, and over the whole lock card, whose edge would cut a ring round a drawing that runs past it. What an `<img>` shows cannot be paused, so a stop shows the still copy beside the file (`privacy-still.svg`). Two files rather than one with a fragment: WebKit ignores a new fragment on a file it has, and Chromium loses it. The still is in the HTML, and is all there is without JavaScript and under reduced motion, with no button. Change a drawing in both of its files.
- **The figures are decoration.** The 1 and the 06 are hidden from a screen reader, whose heading says "One team" and "6 hours". They stay Manrope in Arabic.
- **The SIRA emblem is a mask** (`public/bento/sira.svg`, the round emblem alone) in the card's own light ink, fading out: no link, no words, no number. From md the card's words end before it; on a phone they run over it, the card's full width (Shivanshu, 2026-12-21), and its brightest line holds 5.1:1 under them. The card keeps the height it had when they stopped short of it, by its own least height.
- **Titles are 8px under the design's 64** (Shivanshu, the same day), still larger than any heading role, so `e2e/headings.spec.ts` leaves the cards' h3s out and `e2e/bento.spec.ts` holds them.
- **160px above and below from lg, 96 on a phone,** as drawn: the neighbours bring 96 each and the section adds 64 from lg.
- **The light cards are a shade darker than his file's**, whose page is white: porcelain is this page's own ground, and his cards vanished on it. The cards keep their colours under forced colours, since a gradient outlives the text colours the system would set on it.

## The standards section

Under the figures, before the process cards and the hardware (Figma 4914:839, built 2026-11-16): a heading and a line over a brown ground (its site-visit button went on 2026-12-12, one of eight on the homepage), and the six standards Smarthaus installs on (CoSS, Matter, Zigbee, Wi-Fi, Z-Wave, Bluetooth) as marks. `src/components/Connectivity/`, a Server Component; copy in the homepage document's "Connectivity" tab, marks in code (`protocols.ts`, as the hero's are). A 1220px block centred in the column, as wide as the contact card further down and from the same value (`$card-max`; Shivanshu, 2026-12-21, from the drawings' 1200), edge to edge on a phone, 64px from the sections above and below it (2026-11-16). Its line is 16px on a 1.2 line and fainter than the heading (Shivanshu, 2026-12-21, who asked for 70%): 77% on a phone and 90% from 480px, the least that hold the text contrast minimum on the ground. From lg it is the frame's 594px tall, the copy at its head and the marks at its foot, with no button; below lg it is as tall as its content, the marks 64px under the line from md. On a phone they are three across and two down in equal cells, 96px under it (Shivanshu, 2026-12-21): each is fitted to one 7:2 box, so the long words run its width and the two badges its height, and CoSS, the heaviest, is drawn at 0.8 of it. It was cut to its content's height on 2026-12-12 (the design review), and went back to the frame's on 2026-12-14 (Shivanshu: too short).

- **"The work so far", above it,** has no rule and no visible title (its h2 is read, not shown). Its line runs the column at 32px on 40px lines, about 100 characters a line at 1440 and no wider past it (Shivanshu, 2026-12-21); it still fills on scroll.
- **The ground is Figma's export, plain, drawn once as a picture.** `scripts/bake-connectivity-ground.mjs` has Chromium draw `bg.svg` (Figma's own export: six ellipses under a 100px blur) at half the frame's size, and writes `ground.webp` (3KB), the section's background in the stylesheet. Painted as the SVG, WebKit redrew the blurs at 3x as the section scrolled in, long enough on a phone to drop the frames the scroll reveal watches for (found 2026-11-16, `e2e/scroll-reveal.spec.ts` on iPhone 17). Not sharp: its blur came out 6 levels darker on average. Re-run the script if `bg.svg` changes. The Figma also has a Dither effect over it, which was built the same day and dropped before it was committed, at Shivanshu's call: nothing else on the site is dithered. If it is ever wanted again: Figma exports the effect only as a WebGPU runtime, its maths is short enough to repeat in an SVG filter, and inside a filter WebKit blends semi-transparent layers in linear light, so the filter needs an opaque picture under it. The same script bakes the contact card's ground (`public/landing/contact/`), at quality 96 because a light ground shows 92's blocks; CSS flips it in Arabic.
- **The crop keeps the copy legible.** The picture covers the section with its top kept and its middle centred (`background-position: center top`). Kept at the left, a phone's tall box showed the bright corner and the line read 4.4:1; centred, 8:1. At the frame's shape nothing is cropped. `e2e/connectivity.spec.ts` measures the heading against the large-text minimum and the line against the text minimum on the ground on every device, since axe cannot see through a picture, and checks the picture paints at all, since the flat brown under it would pass on its own.
- **Forced colours keep the section's own colours** (`forced-color-adjust: none`): the system would recolour the copy but not the picture under it.
- **The Elevate package card wears the same ground** (Shivanshu, 2026-12-15): the picture turned for a tall card by the same script and stretched to it, so the whole gradient shows. **Its light corner is at the top end, away from the words**, which start at the other side: `ground-portrait-right.webp`, and `ground-portrait.webp` in Arabic. Under the words the name read 3.8:1 from the day the text came to the start (2026-12-19). Its copy is the light ink; the lines at 70% elsewhere are at 90% there and the tagline at full. The card keeps its colours under forced colours.
- **Its gradient moves under a mouse** (Shivanshu, 2026-12-19): two sheets of soft pools turn against each other over the picture, one that only darkens (`multiply`) and one that only lightens as far as its own cocoa (`lighten`), so the light copy holds the text contrast minimum at every turn. CSS only; they fade out as the pointer leaves and wait where they stopped. Hidden at rest, not only faded: at no opacity they were still layers, which put the words in one of their own, and Shivanshu's browser left it undrawn (2026-12-21); `expectWordsDrawn` reads the letters back from the screen. Never on a touch screen or under reduced motion. **Faster and starker on the homepage** (Shivanshu, 2026-12-21, approved as it is): the `--tier` values in `Pricing.module.scss` turn it once in 4 and 5 seconds, from near black up to leather, swelling as it goes; `/packages` keeps the slow one.
- **Contrast on a picture is measured under the words** (`wordsOnPicture` in `e2e/checks.ts`), each line of them, at rest and through the turns: averaged over the element's whole box, the Elevate card's name passed at 4.57:1 where its letters stood on 3.74. `expectElevateLegible` holds the homepage's card and `/packages`', in both languages, on every device.
- **The copy was drafted for review, and approved as written** (Shivanshu, 2026-11-19). It claims nothing about certification or partnership: five of the marks are certification marks, cleared by counsel (Shivanshu, 2026-12-18: settled, not to be asked again).

## Nav behaviour

The same on every page; the hero phases this table once described are unbuilt.

| State                                     | From lg                                                                                                                                                                    | Below lg                                                                                    |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| At the top of a page                      | A tall bar across the top with no ground: the logo, the links and the button (light ink over the homepage's dark hero, and over a solution's picture as far as it reaches) | A floating capsule at the bottom, the logo and the menu button, clear of the home indicator |
| Once the top of the page has scrolled out | The bar shrinks into the floating glass capsule, sticky at the top                                                                                                         | Unchanged                                                                                   |
| Once the footer covers 70% of the screen  | Hidden and inert: the footer has its own links                                                                                                                             | The same                                                                                    |

The shrink is CSS (`--nav-stuck-duration`), set off by an IntersectionObserver on a sentinel at the top of the page, and the hiding by one on the footer (`NavShell.tsx`). No scroll listener.

**Four links and one button** (Shivanshu, 2026-12-21): Solutions, Packages, About and Contact, and "Book a site visit". The footer's Pages list has the visit under Contact. The row's width is measured and written back (`measure.ts`), so a label never wraps: one that did would be measured narrow and stay so, which put Arabic's two-word labels out of line.

**The shrink moves nothing in layout** (2026-12-12). The bar's box keeps its rest size in both states, and one registered number, `--nav-shrink` (0 to 1), draws the capsule inside it: the logo and the button by `translate`, the glass and its grain by `clip-path`, and the frame and its shadow by two halves (`[data-nav-frame]`) that slide in with them and are cut at the centre, over the glass. Animating the box's width and margins scored a CLS of 0.148 for three trips past the top at 1280px; `e2e/nav-cls.spec.ts` holds it under 0.05, and `e2e/nav-shrink.spec.ts` the geometry of every frame. Outside the capsule the stuck bar takes no presses. Under forced colours the box's reserved 1px border is padding instead, since a transparent border is drawn there. Do not animate the box's size again.

**Over dark ground** (checklist 71; Shivanshu, 2026-12-19). The bar's dark ink on its light glass read at 1.4 to 2.3:1 over a dark section, so the row is drawn a second time in light ink on dark glass (`--glass-dark`, 5.2:1 over white, its worst ground) and only the part of it over something dark shows: the bar turns along the section's own edge as it passes under. `Nav/ground.ts` writes the page's dark boxes as one clip path in the page's own coordinates, and two transforms on a scroll timeline move it with the page, so nothing runs on a scroll. The contact card counts as dark (`data-contact-card`): its mid-brown with its title blurred under the bar read 3.9:1.

- **Every photograph counts as dark**, whatever it shows, and so does anything that says so: `data-ground="dark"`, the hero, the Process list, the footer, a solid button. A picture in a shut `<details>` counts for nothing, and the bar looks again whenever a row opens (`toggle`), since on a phone the hardware's picture moves to the open row. A new dark section needs one of these or the bar stays dark ink over it, and `e2e/nav-dark-ground.spec.ts`, which reads the painted pixels under every word down five pages on every device, fails.
- **On a phone or a touch screen the bar is one layer and turns whole** (Shivanshu, 2026-12-21): an iPhone scrolls ahead of the page's own drawing, so in a fast scroll the light copy came off the bar and both showed. There is no copy there, only `data-ground`: dark as soon as anything dark is under the bar, light once nothing has been for `LIGHT_HOLD_MS`, its colours fading between the two.
- **With a menu open, or under the keyboard's focus,** the whole bar takes one colour the same way from lg, by whether anything dark lies under the sheet. Firefox, which has no scroll timeline, does the same at all times. Under forced colours the copy is not drawn.
- **Not a blend mode.** Ink that inverts its ground meets itself at mid-tones, 1:1 at grey 100.
- **At rest from lg over a solution's picture** the copy shows with no glass: the picture's own shade across its top holds the light words (`Solution.module.scss`).

**The Solutions menu** (Figma 4678:50257, 2026-10-28). The eight solutions, each to its own page, with a picture of the one hovered, focused or swiped to (`Nav/SolutionsMenu.tsx`, content in the site settings' "Nav: Solutions menu" in Sanity).

- **From lg:** a panel hanging from the Solutions item, always exactly the scrolled capsule's width and place (`--nav-stuck-size`, centred on the header). Under the tall bar it floats 8px below with its own frame; once the bar shrinks the gap closes and the frame between them drops, so a menu open during the shrink never changes size and ends as one box with the capsule. It opens on hover (closing 150ms after the pointer leaves) and on focus, closes at once when focus leaves, on Escape (focus back to Solutions) and on a press outside. Solutions is a button that goes nowhere (Shivanshu, 2026-11-30): a click or a tap opens the menu if it is shut and leaves it open if it is not, and Enter or Space opens it after Escape. It opens by height, as the phone menu does, items arriving once it is 90% open.
- **Below lg:** a tap on Solutions slides the links out to the left, the menu changes height, and the solutions slide in from the right (mirrored in Arabic), picture on top; Back reverses it. A sideways swipe on the picture moves through the solutions. Each side has its own `0fr`/`1fr` row: two rows of one grid would size both to the taller content.
- **On a screen 320px tall or less** (1280 by 1024 at 400% zoom is a page 320 by 256, WCAG 1.4.10; 2026-12-20): the links and the solutions each scroll in all the room above the bar, and the picture and the lockup are left out. The solutions always arrive at their start, Back whole, on every phone: focus goes to Back without scrolling to it, since its row has no height yet. The chat launcher is hidden while the phone menu is open, below lg only; the WhatsApp square in its place when the chat is off covers no link and stays. `e2e/nav-menu.spec.ts` and `e2e/chat.spec.ts` hold it.
- **The capsule and the open panel are one sheet of glass.** The capsule's blur and tint live on its `::after`, inside its frame, and while the menu is open that layer reaches down over the panel (`--nav-menu-block`, measured by NavShell), on the panel's own duration and curve; the joined panel has no glass of its own. It reaches in both states of the bar, faded out on the tall one, so a bar collapsing over an open menu moves nothing: the panel's glass and this one only cross-fade (`--nav-glass-fade`). Reaching only once stuck was a curtain, the panel standing clear while the tint slid down it (found 2026-11-04). The reach is one registered number (`--nav-reach`, 0 to 1) that both the layer's foot and its `clip-path` read, and its foot is exactly the panel's in every frame of the fold: the frame and the gap (`--nav-reach-gap`) do not scale with it, only the height does. Below the bar's foot the layer is clipped to the panel's width: a menu open on the tall bar joins it while the bar is still shrinking, and unclipped the glass hung the bar's full width under it. Two blurs never match at a seam (each invents what lies past its own edge differently), and a header that carries `backdrop-filter` is a backdrop root, so a panel inside it cannot blur the page at all. Do not move the glass back onto `.nav` or give the joined panel its own.
- Without JavaScript, from lg, the panel opens by CSS while the pointer or focus is in the Solutions item (`@media (scripting: none)`); below lg the phone menu needs JavaScript, as it always has. Solutions keeps `aria-current` on every solution page. `e2e/nav-menu.spec.ts` covers both bands and the page without JavaScript.

Mobile bottom nav must account for `env(safe-area-inset-bottom)` — iOS home indicator and Android gesture bar.

---

## Media pipeline

**Input:** Blender `.blend` scene
**Output:** Optimised assets in `public/hero/`

### Scripts (in `scripts/`)

The three pipeline scripts for hero phases 2 and 3 are **planned, not written**: they arrive with those phases, and nothing in the build calls them yet.

| Script             | Purpose                                               | Status  |
| ------------------ | ----------------------------------------------------- | ------- |
| render-export.sh   | Wraps Blender CLI render → raw frames/clips           | Planned |
| encode-video.sh    | ffmpeg: raw → AV1 (`.mp4` container) + H.264 fallback | Planned |
| optimise-images.sh | Sharp: raw stills → AVIF primary + WebP fallback      | Planned |

### Asset naming

```
public/hero/landing/front.avif             — landing still, primary
public/hero/landing/front.webp             — landing still, fallback
public/hero/approach/approach.mp4          — approach clip, AV1
public/hero/approach/approach.h264.mp4     — approach clip, H.264 fallback
public/hero/approach/poster.avif           — approach poster frame
public/hero/explorer/base.avif             — dusk isometric base, primary
public/hero/explorer/base.webp             — dusk isometric base, fallback
public/hero/explorer/{serviceId}/move.mp4  — camera-move clip, AV1
public/hero/explorer/{serviceId}/demo.mp4  — automation demo clip, AV1
public/hero/explorer/{serviceId}/poster.avif — service fallback still
```

H.264 fallback and WebP fallback follow the same `{name}.h264.mp4` / `{name}.webp` pattern throughout.

### Codec targets

| Format        | Codec                  | Quality       | Max file size guidance                            |
| ------------- | ---------------------- | ------------- | ------------------------------------------------- |
| Video (AV1)   | libaom-av1 / libsvtav1 | CRF 30–35     | ~2MB per 5s clip                                  |
| Video (H.264) | libx264                | CRF 23–28     | ~3MB per 5s clip (fallback, larger is acceptable) |
| Still (AVIF)  | AVIF                   | quality 60–70 | ~150KB per hero-sized still                       |
| Still (WebP)  | WebP                   | quality 75–80 | ~250KB per hero-sized still                       |

---

## CSP and third-party domains

The CSP in `next.config.ts` is `default-src 'self'` plus one widening, `'unsafe-inline'` for scripts and styles, accepted as a permanent risk in `docs/launch-gate/accepted-risks.md` (Shivanshu, 2026-12-12): the pages stay static, and Next's inline scripts need it. The Draco decoder's `'wasm-unsafe-eval'` and `blob:` worker were removed on 2026-12-04, since the villa that needed them is unmounted (below). The marketing pages allow two third parties' origins, each only while its id is set: Microsoft Clarity's (`NEXT_PUBLIC_CLARITY_ID`) and Google Analytics' (`NEXT_PUBLIC_GA_ID`), in `script-src`, `img-src` and `connect-src`. Both ids are set in production since 2026-11-21 (see Analytics); a build without them, CI's included, allows none. `/studio` has its own policy, below. As third parties are added, update the CSP **in the same PR that adds the dependency**. Never leave a CSP update for later — it will break in production.

The policy is built once, by `csp()` in `next.config.ts`, and enforced. It lists no hash or nonce, ever: a policy that lists one makes browsers ignore its `'unsafe-inline'`, which would block every inline script Next emits. The strict report-only twin that measured removing `'unsafe-inline'`, and the boot scripts' hashes it carried, were retired on 2026-12-12 with that decision. Beside it, every page but the Studio's sends `Content-Security-Policy-Report-Only: require-trusted-types-for 'script'` (`TRUSTED_TYPES`, accepted-risks.md): a script sink fed a plain string is reported, and e2e fails on the console line it logs. The sinks we use pass through one default policy (`src/lib/trusted-types.ts`), installed by `src/instrumentation-client.ts`, which Next runs on every page before it hydrates, its error shell included; an inline script in the layout's `<head>` missed that shell, where an unknown article's 404 renders. Both report to `/api/csp-report` (`report-uri` for Firefox and Safari, `report-to csp-endpoint` via `Reporting-Endpoints` for Chromium). The endpoint is rate-limited, capped at 16KB, schema-checked, strips query strings, and logs each distinct violation once an hour as one `csp-violation` JSON line. `e2e/headers.spec.ts` holds both headers on every route.

**The Studio's policy** (2026-11-11). A second header rule for `/studio/:path*`, after the site-wide one, replaces the CSP there with `csp(true)`, and the Studio is left out of Trusted Types, since it is Sanity's code: `connect-src` adds `https://*.sanity.io wss://*.sanity.io` and `https://sanity-cdn.com` (the Studio's check for a newer Sanity, on load and every 15 minutes; JSON only, and blocked it logged "Failed to fetch version for package", 2026-11-15), `img-src` adds `blob:`, `cdn.sanity.io` and the Google and GitHub avatar hosts, `font-src` adds `design-system-static.sanity.io`, and Clarity and GA4 are left out, so no session recording sees an editor's work. `script-src` gains nothing: `scripts/studio-page.mjs` takes Sanity's remote bridge script (`core.sanity-cdn.com`, which only ties the Studio into Sanity's dashboard) out of the static Studio's page, as it takes out the page's second copy of Inter (`studio-static.sanity.io`), and fails the build on anything else the page loads from a host this policy does not name. The rule also sends `X-Robots-Tag: noindex` (checklist 264). On the Worker the Studio is static files, so the same headers come from `public/_headers`' `/studio/*` block, held to this rule by `src/__tests__/headers-file.test.ts`. `e2e/studio.spec.ts` holds all of it.

### Planned CSP changes (update when implementing)

None. Sanity's images reach visitors through Next's image optimiser on our own domain, so the marketing pages' `img-src` needs no Sanity origin (decided 2026-11-11).

**The hero's Draco decoder's widening is removed** (2026-12-04). It added
`'wasm-unsafe-eval'` to `script-src` and `worker-src 'self' blob:`, and no new
origin, for the villa, unmounted since 2026-09-28 and deleted in 2.1.0;
nothing else compiles wasm or builds a worker (the Studio included). Bringing
the villa back puts both back in the same change, with the reasoning kept
under the three.js section below.

**Each addition must be checked against:**

1. Security System §8 (headers) — new origins expand the attack surface
2. Engineering System Part C (dependency policy) — is there a data flow? does it send PII?
3. Legal System §6 (consent, cookies & tracking) — does it set cookies? does it track users?

---

## Forms and lead capture

### Stack

Server Actions + Zod validation + honeypot field + Resend (email).

No database. Email to a dedicated mailbox (`leads@smarthaus.ae` or equivalent) is the system of record. Gmail doesn't lose emails. If structured reporting is needed later, a Zapier/Make trigger on that mailbox writes to Google Sheets — no code, no deploy, no dependency in the site.

**When to add a database:** The client gets a CRM, lead volume exceeds what email can handle (hundreds/month), or they need structured querying that email search can't do. Not before.

### Spam protection

**V1: honeypot field only.** A hidden form field that real users never see, named and labelled so that no browser's autofill knows it (`HONEYPOT_FIELD`; Chrome fills a hidden field it knows, whatever its `autocomplete`) — bots fill it, and the Server Action rejects any submission where it's populated. Zero dependencies, zero JS required, zero CSP changes.

**V2 (when needed): Cloudflare Turnstile.** Added when spam volume exceeds what the honeypot catches. Requires `challenges.cloudflare.com` in `script-src` and `frame-src` CSP directives, a site key, and a secret key. Turnstile requires JS — when added, the honeypot remains as the no-JS fallback.

### What happens on submit

1. Zod validates the payload server-side. Name, phone and interest are required; email and message say "(optional)" in their labels. Nothing is ticked: an enquiry is answered as a step toward a contract the visitor asked for (privacy policy 1.3.0), nobody is asked about marketing, so none is sent, and each lead email says so (Shivanshu, 2026-12-20)
2. Honeypot field checked (reject if filled)
3. Resend sends the lead as a formatted email to the designated mailbox
4. User sees a confirmation message + WhatsApp link
5. Done — one network call, one dependency, one thing that can fail

A field's warning is 12px, 8px under its line, after an asterisk that is drawn and never read out (Shivanshu, 2026-12-20); `.fieldError` in `contact/page.module.scss`, on every form.

Every answer but the message is held to one line (`LINE_STRIP` in `src/lib/contact-schema.ts`): the email gives each a line of its own, and a line break typed into one could read as another answer, a second phone number to ring.

### The site-visit page

`/visit` and `/ar/visit` (checklist 40, Shivanshu's design, 2026-12-20): four short steps on one card, the answers gathering beside it, sent as one email. Every "Book a site visit" opens it, and every "Contact us" opens `/contact`, which is for everything else (Shivanshu, 2026-12-21). The homepage, About and the eight solution pages have no form: they carry one card with those two buttons (`src/components/ContactCard/`, his Figma 5221:550). On a phone it is four wide by five high at the least (`min(125vw, 32rem)`), its words at the head, its line at 16px and its buttons at the foot (Shivanshu, 2026-12-21). At every width its line is the title's ink at 80%, the least that holds the text contrast minimum on its ground (he asked for 70%), and its buttons are the site's `sm`. Under the form, how a job runs from the visit on (the Process stack, above). Code in `src/app/[lang]/visit/`, its wording in the `visitPage` document, its options in code (`src/lib/visit-fields.ts`, labels in `src/content/ui.ts`, areas and drawings in `src/content/visit.ts`).

- **Asked for, never booked.** There is no calendar behind it and no database: the email goes through the enquiry form's path (`submitVisit` in `contact/actions.ts`: honeypot, rate limit, duplicate guard), its subject starts "Site visit", and the confirmation says a person will call, or email where there is no number, to agree the day. Like every website enquiry it gets a reply within 6 hours, and the site says so (Shivanshu, 2026-12-21, final); no other reply time is promised.
- **What is required:** name, a phone number or an email, the whole address (area, home number, street or building) and the day. One of the phone and the email is enough, whichever it is, which a line over the two says, so neither is marked optional; nobody can visit a home without its address (both Shivanshu, 2026-12-20). The rest says "(optional)" or starts answered (Dubai, Not sure yet).
- **A step opens the next one by itself once every field in it is filled in**, the optional ones too (Shivanshu, 2026-12-20): leaving one out is the visitor's to say, with Next. It moves 200ms after the last answer. A line under step 1's heading says so (WCAG 3.2.2: a screen reader's line alone is not enough, since those who see the page are not told), where it stays for as long as the form moves. What counts as a last answer: the last digit of the phone number typed, never pasted or filled in by the browser; a typed field left for empty space, or by closing a phone's keyboard; a tile pressed. What never does: Tab, the arrows, a press on any other control (read from what was pressed, since Safari gives a button no focus), another tab or app, a step come back to and not changed, and the last step, which only its button sends. Any key or press inside the 200ms calls it off. Next is always there, and does nothing for 0.7s once the step so opened is drawn, when a finger may already be on its way to it.
- **The card changes length into a step** (Shivanshu, 2026-12-20): one Web Animation of its height, 280ms, never under reduced motion. With the 200ms it ends inside the half second in which a browser puts a layout shift down to the visitor.
- **The answers beside the card have no titles over them** (Shivanshu, 2026-12-20): each step's are a group with its Edit link, and the address is one answer on two lines, "25, Golf Place," over "DAMAC Hills, Dubai". The lead email keeps its four parts on lines of their own.
- **The days** are the visitor's next three months in Dubai's time, from tomorrow, Sundays shut (`src/lib/visit-dates.ts`). The server works them out again as the request arrives. The page is prerendered, so the calendar is drawn only once its step is reached, and one month at a time: with a day picked, Safari's Tab goes to that one radio of a group and no other, so a group holding all three months shut a keyboard out of the other two.
- **All seven emirates**, Dubai first, with no condition on any of them: the work is done anywhere in the UAE (Shivanshu, 2026-12-21, final).
- **One real form.** Every step stays in the HTML, the ones not in hand hidden, so Back finds what was typed, and without JavaScript the steps show one under another and post as any form does. It is sent by hand rather than through the form's own action, which React resets the form after: a send that fails keeps every answer and offers WhatsApp.
- **The chat launcher stands aside** for the form's own buttons (`data-keep-clear`, `ChatBox.tsx`), which it would cover: from lg only while they are down where it floats, on a phone while they are on screen at all, since the cookie banner moves it up there. The back-to-top square, which covered the end of Next on a phone, is not shown there.
- **Masked whole in Clarity** (`data-clarity-mask` on the card and the answers beside it); the analytics hear which step was reached (`visit_step_2` to `4`) and that a visit was sent, never an answer.

---

## WhatsApp conversion

`wa.me/{number}` deep links with prefilled, context-aware messages. No chat widget scripts, no third-party chat SDKs.

Every WhatsApp link opens a new tab and says so ("(opens in a new tab)", hidden text or the end of its label; `NEW_TAB` in `src/lib/contact.ts`). The contact bar's and the footer's start the message with the page they were sent from, by its full address ("Hi, I have a question about https://smarthaus.ae/packages", `pageMessage()`), so whoever answers knows what the visitor was reading and WhatsApp shows the page's card; a link rather than a topic, so there is no table of page names to keep beside the pages (2026-12-04). They are `WhatsAppLink`, a client island only for `usePathname()`, server-rendered with the path, so they work without JavaScript and follow a soft navigation. The others keep the message their place gives them: the contact page's and the legal pages' from Sanity, the form's and the error page's in code. The number is in the site settings in Sanity, with `FALLBACK_CONTACT` for the error pages.

**CSP implication:** `wa.me` links are standard `<a href>` — no CSP change needed. No scripts loaded.

---

## CMS — Sanity

**All of the site's content is in Sanity** (migrated 2026-11-11): every page's copy, pictures and search metadata, the contact details, the footer, the legal pages and the consent wording. The code holds layout, behaviour and what must work without Sanity. Project `nqc5m5ls`, dataset `production`, public; read without a token.

### How the site reads it

- **One read path.** `getDoc(id)` (`src/sanity/fetch.ts`) fetches one document, at build, cached under one tag; one getter per document in `src/sanity/content.ts`, wrapped in React's `cache()`. Every document has a fixed id, and pages and sections are async Server Components that read their own. A missing document fails the build, never renders empty. The one exception is the blog's articles, read as a list (below).
- **Render shape.** `localize()` (`src/sanity/localize.ts`) turns a stored document into what components take: copy as English strings, pictures as `{ src, width, height, alt }` (size read from the asset id, no second query), Sanity's `_` fields gone. Types in `src/sanity/types.ts`.
- **Publishing.** A webhook in sanity.io/manage (production dataset, create/update/delete) posts to `/api/revalidate`, signed with `SANITY_REVALIDATE_SECRET`; a valid call expires the tag (`expire: 0`), an invalid one gets a 401 and changes nothing. If a re-render throws, Next keeps the last good page. Once a valid call is answered, the pages in search that Sanity shows edited in the last five minutes go to IndexNow (`edits()` in `src/lib/indexnow.ts`, 2026-12-04), by Sanity's own edit time and not the sitemap's date, which for an article and `/blog` is a day an editor sets (row 237), so Bing and the engines that share its index hear of a change without waiting for a crawl; Google does not take part. Production only, public addresses only, never an error to Sanity; the key is the file in `public/` named after it.
- **Pictures never come from Sanity's CDN in the browser.** `next/image` fetches them on the server (`remotePatterns`, this project's images only) and serves them from our domain, so the marketing CSP stays closed and the privacy policy's "Sanity sees nothing about you" stays true. `e2e/cms.spec.ts` fails on any browser request to a Sanity host.
- **Live preview.** The Studio's Presentation tool frames the site with drafts. `/api/draft-mode/enable` (next-sanity's, checked with the Viewer token `SANITY_API_TOKEN`) sets the draft cookie and a stamp signed with a key drawn from `SANITY_REVALIDATE_SECRET`, and a preview counts only while that stamp is under 8 hours old (`src/sanity/draft.ts`): Next's cookie alone is good on any client until the next deploy, so a copy of it would show drafts that long. In draft mode `getDoc` reads drafts uncached and marks copy for click-to-edit (`shouldMark`: the English of a field, never ids, links, layouts or SEO), and the layout mounts `<VisualEditing />`. A request with the draft cookie gets the Studio's CSP plus `frame-ancestors 'self'` (a `has: cookie` header rule in `next.config.ts`); every other request is unchanged.
- **CI and e2e read the `ci` dataset**, a copy of the seed (`NEXT_PUBLIC_SANITY_DATASET=ci` in `.github/workflows/ci.yml` and the Playwright web server), so copy pins never move under an editor. Unit tests get the seed through a global `getDoc` mock (`jest.setup.ts`); async components render through `src/__tests__/helpers/server.tsx`.

### The seed

`sanity/seed/` is the content as it was migrated, in render shape: the `ci` dataset, the unit tests' content, and the record of what was first published. `to-documents.ts` turns it into documents guided by the schema, strict both ways, and `src/sanity/__tests__/seed.test.ts` round-trips every document through it and `localize()`. It is outside `src/` on purpose: data, not shipped code.

- **Re-seed `ci`** after a schema change: `pnpm sanity:seed`, then `pnpm exec sanity dataset import sanity/seed/out/seed.ndjson ci --replace` (Sanity CLI, Node 24 as everywhere else, `pnpm exec sanity login` once).
- **Never import the seed into production again.** Production was seeded once; since then the Studio is its source of truth, and an import would overwrite every edit.
- **Three exceptions, each made once and asked for:** the blog's five documents (2026-11-14, `sanity/seed/out/blog.ndjson`, `BLOG_SEED`), the cameras solution page (2026-11-15, `SOLUTION_SEED`; Shivanshu's yes, after the page failed in a dev server reading production) and the other seven solution pages (2026-11-15, the same file less cameras; Shivanshu's yes before they were built). Each was a set of new documents production did not have, imported alone and without `--replace`, so nothing that existed was touched. Do not repeat any of them: those documents are the Studio's now. A new document goes in through the Studio, or through the same kind of import only when Shivanshu says so. One write of another kind, also asked for: the standards section's three fields were set on production's homepage document on 2026-11-16 by a single `setIfMissing` patch, pinned to the document's revision, so nothing that existed could change (there was no draft). A new field on an existing document goes in the same way, only when Shivanshu says so. The package deck went in the same way on 2026-11-19, asked for ("execute everything"): one transaction of `set` patches to the pricing document, the homepage's pricing copy, the FAQ, the contact page's questions and the Instagram link, each pinned to its revision after a dry run found every field exactly as seeded and no draft open. The eleven reviewed pages went into search the same way on 2026-11-20, asked for (Shivanshu: "show on search and live on prod"): one transaction setting `seo.index` on the eight solution pages and the three drafted articles, each pinned to its revision, with no draft open. Google Workspace went into the privacy policy the same way on 2026-11-21, asked for ("send it"): one transaction pinned to its revision, with no draft open, adding its row to the providers in use, naming it in section 5 and moving the policy to 0.6.0-draft; the seed and the `ci` dataset were brought into line the same day, and `scripts/legal-accuracy.mjs` now holds the row in place. Eighteen picture descriptions went in the same way on 2026-12-04, asked for (Shivanshu: "I patch them"): one transaction setting only the empty alts of About's two photographs, the eight Solutions menu pictures and the eight solution pages' feature pictures, each document pinned to its revision after a dry run found every one empty and no draft open; the seed and the `ci` dataset match. The footer's Ask your AI heading and question went in the same way on 2026-12-12, asked for (Shivanshu: "do both"): one `setIfMissing` patch to the site settings, pinned to its revision after a dry run found neither field and no draft open, in English and Arabic, the seed's; the live 2.0.0 site does not read them.
- **Prices are the package deck's, and only where the deck puts them.** Shown from 2026-11-19 (Shivanshu), reversing "no prices in the seed" of 2026-11-04: each package's starting price on its card on `/packages` (the homepage's cards show none since 2026-12-19, Shivanshu) and the range in the FAQ's cost answer. The dataset is public, so a price that is stored is published; `src/sanity/__tests__/seed/pricing.test.ts` and `faq.test.ts` pin where one may appear. The cost article may quote the four packages' starting prices too, and no other article may (Shivanshu, 2026-12-19); `blog.test.ts` checks them against the pricing seed.

### Studio

At `/studio`, static files since checklist 264 (2026-12-24, Shivanshu's choice of the two ways measured): config `src/sanity/config.ts`, sidebar `src/sanity/structure.ts`. One sidebar entry per page; every document is fixed, with no create, duplicate or delete, because a route is code. The articles are the exception (`COLLECTIONS` in `src/sanity/schema/index.ts`): editors create, duplicate and delete them under "Blog". Not indexed (its page's robots line and an `X-Robots-Tag`), not in the sitemap, and none of the site's chrome, since it is Sanity's own page.

- **Out of the Worker's script** (checklist 264). Embedded as a Next page it put all of Sanity into the Worker, about 8.8MB of its 26MB, and Cloudflare compiles every byte at each start: a deploy failed on the startup limit (10021) at 1s, and the same code had measured 429 to 755ms. Out, the upload halves (25,985 to 12,054 KiB) and the startup CPU with it. Behind `next/dynamic` with `ssr: false` it grew instead (88,646 KiB), since Turbopack still compiles it for the server and OpenNext bundles every chunk. `wrangler check startup` measures it locally, without a login.
- **Built by `pnpm build:studio`**, which `pnpm build` runs before `next build`: `sanity build public/studio` from `sanity.config.ts` (it re-exports the config) and `sanity.cli.ts` (base path `/studio`, no auto-updates, no copy of `public/`, and the two public ids written in, the only names it reads). The workspace in `src/sanity/config.ts` has no base path of its own: Sanity joins it to the build's, which made `/studio/studio`. Then `scripts/studio-page.mjs` fixes its page: it takes out Sanity's remote bridge script, which its build adds to every Studio with no setting to stop it, and fails the build if Sanity changes it; takes out the page's own Inter faces from `studio-static.sanity.io`, a host the policy does not name (Sanity UI's stylesheet already has Inter from `design-system-static.sanity.io`); and gives the icon links their base path. Last, it checks what the page loads, with its stylesheet and manifest, against the Studio's CSP in `public/_headers`, and fails the build on any origin the policy does not name, so a strip that stops matching cannot pass quietly. What the scripts fetch once running is the browser's to refuse, and `e2e/studio.spec.ts`'s console gate fails on a refusal. What it writes is a build product, gitignored and never committed. For `next dev`, run `pnpm build:studio` once.
- **Served by the Worker's assets**: its files, `/studio/` (and `/studio`, which they send there). Any other path under `/studio` is a route the Studio draws itself, opened directly or reloaded: `src/lib/studio-assets.ts`, in `worker.js`, answers it with the Studio's page from the assets. Under `next start` and `next dev`, two rewrites at the head of `afterFiles` in `next.config.ts` do the same, so e2e tests the same files: not in `fallback`, which comes after `[lang]` has read `/studio` as a language and answered 404. Its headers come from `public/_headers` on the Worker, `next.config.ts`'s values exactly (`src/__tests__/headers-file.test.ts`), and CI's `workers` job checks both pages.

- **CORS origins** are set by hand in sanity.io/manage, with credentials: `http://localhost:3000` (the scheme counts) and the production hosts.
- **Env:** `NEXT_PUBLIC_SANITY_PROJECT_ID`, `NEXT_PUBLIC_SANITY_DATASET` (public); `SANITY_REVALIDATE_SECRET` and `SANITY_API_TOKEN` (a Viewer token, never write access), server-only. `src/lib/runtime-config.ts` reports all four if missing in production, the token since 2026-12-05: without it only the draft preview fails, and only when an editor opens one. Without the secret the webhook answers 503 and no preview opens.
- **Jest cannot load `sanity` or `next-sanity`** (ESM). Schemas are plain objects, not `defineType()`, so Jest can read them; the rest is mocked, and e2e covers the real Studio.

### Content rules, enforced in the schema

- **Structured fields only, no page builder.** Layout is code; the CMS fills the slots the code defines. Editors are non-technical and must not be able to break layout: so the primary nav's links and its button stay in code (`src/lib/nav-links.ts`; the capsule is measured around their widths), the hero's title and lede have word limits matched to the stylesheet, a Process sheet must have the pictures its layout has room for, and icons are picked from the files that exist.
- **The claims audit** runs on every copy field (`src/sanity/claims.ts`): tiers ("certified", "authorised dealer"), awards, years of experience, "trusted by", superlatives, exclamation marks and em dashes are refused at publish. Narrow on purpose; legal text is not checked.
- **Links** go only to https, mailto, tel or a path on this site (`src/lib/safe-href.ts`): every link field, a rich-text link included, refuses anything else at publish (`url()` in the schema's primitives), and `localize()` throws on one that got in some other way, so a `javascript:` or `data:` link never reaches a page and the last good page stays.
- **Search metadata** is checked against SEO System §2's lengths before it can be published (`seoRule`), and `pageMetadata()` still throws at build.
- **Pending facts.** A `{braced}` FAQ answer needs a pending note; any note keeps `/faq` out of search. A stock picture is ticked "Temporary stock image".
- **Field-level translation:** every piece of copy is `{ en, ar }`, and both are published together (2.1.0; the publish rule is under "Locale routing"). Rich text (the legal bodies) is `localeBlocks`, one Portable Text array per language, and an article's text `localeArticle`.
- **`deviceId` join** (hero phases 2 and 3, unbuilt): hotspot copy will live in Sanity, joined to the scene manifest by `deviceId`; the manifest itself stays in code with the Blender pipeline.

### What stays in code

The error, 404 and global-error pages (they render when Sanity may be what failed, with `FALLBACK_CONTACT` in `src/lib/contact.ts`); UI chrome (aria-labels, carousel controls, table headers, the skip link); the form's validation, error and confirmation messages and its interest options (a closed set the server action checks: reading them from Sanity would put a second network call on the lead path); and the scene manifest.

### Legal pages

Privacy, terms and the accessibility statement are `legalPage` documents (`legal-privacy`, `legal-terms`, `legal-accessibility`) rendered by `LegalDocumentPage` and `LegalBody`, a small server renderer for the Portable Text they use. Each has a version, a status and a changelog; a document with a placeholder mark left cannot be marked effective. Contact details inside them are tokens read from the site settings. A place another page links to (the banner's `/privacy#cookies`) is a "Link target" inside its heading, so renaming the heading never breaks the link; `LegalBody.test.tsx` fails if a seeded `/privacy#` link has no target. The drafting notes and placeholder registers are archived, unpublished, in `docs/legal/`.

**The accuracy gate** (`scripts/legal-accuracy.mjs`) runs before every `pnpm build`: it reads the published privacy policy and fails the build if a processor the code installs is missing from its "in use" table, if an installed one is still listed as planned, or if the Clarity and Google Analytics promises are gone while those tools are wired in. A new processor ships in the same change as its policy row, as before; now the row is published in the Studio first.

---

## Analytics

**Two tools, both live:** Microsoft Clarity and Google Analytics 4 (since 2026-11-21, at Shivanshu's instruction). Vercel Web Analytics and Speed Insights came out on 2026-12-14 with the move to Cloudflare (Shivanshu, 2026-12-13): their scripts are served only by Vercel's platform, and Clarity already reports Web Vitals. Their privacy-policy row comes out with the policy's Cloudflare rewrite (`docs/updates/2.1.0.md`, checklist 7); the accuracy gate no longer asks for it.

No Meta Pixel. No ad-network tag. No chat widget SDK. No third-party tracking script on initial load, Clarity's idle load the one exception (below) — these are the largest sources of JS bloat and CLS on marketing sites.

**GA4 and Microsoft Clarity run in production, ahead of their legal gate.** Both ids were set for Production in Vercel on 2026-11-21 (on Cloudflare they are the deploy workflow's repository variables) at Shivanshu's instruction, while the consent deck's section 13 blockers were still open: the regime confirmation (client), a DPIA screen for session recording (counsel), the transfer basis for Google and Microsoft (counsel), counsel's review of the deck with the privacy policy, the new-tool intake, and a real Clarity replay watched by a named person, because the privacy policy promises form input is masked. The launch gate calls a tag firing before them a no-go; Shivanshu accepted that as a risk on 2026-12-12 (`docs/launch-gate/accepted-risks.md`) and settled the legal questions himself the same day, without counsel; the privacy policy's wording on both was corrected then (0.7.0-draft), and the replay check is what is left (`docs/updates/2.1.0.md`, "Before anything else"). `src/components/Consent/` renders the banner and preferences panel, `src/lib/consent.ts` holds the record, and `/cookie-preferences` is the permanent withdrawal route. The banner fades in 2.5 seconds after the page is live and the splash has gone (`BANNER_DELAY_MS`; Shivanshu, 2026-12-20): it is laid out in the server HTML from the start, unseen and inert, so it moves nothing, hides no focused link and is never the page's largest paint in Chromium's measure (`e2e/consent-arrival.spec.ts`), and it takes a press only half a second after it has come in, so a tap meant for the page never lands on Accept. Clarity does not wait for it. `src/lib/clarity.ts` runs Clarity without cookies until a visitor chooses, with cookies on accept, and not at all on a decline or an opt-out signal (Shivanshu, 2026-11-04; a deliberate exception to "no third-party script on initial load", loaded at idle). `src/lib/ga4.ts` runs GA4 directly, no Tag Manager, only after an accept. `NEXT_PUBLIC_CLARITY_ID` and `NEXT_PUBLIC_GA_ID` are the switches: unset, nothing loads and the CSP stays closed. CI builds have no id, so the Lighthouse script budget does not see Clarity's 73KB. Its form fields, and the contact confirmation that repeats a visitor's name and number, are masked by `data-clarity-mask` as well as by the project's own setting, so the promise holds whatever the setting is; the project is set to Strict masking with cookies off (Shivanshu, 2026-11-21), and moves to Relaxed once the confirmation's mask is in production (`docs/updates/2.1.0.md`). Leads are events in both (`src/lib/lead-events.ts`, 2.1.0): a sent form is Clarity's `lead_sent` and GA4's `generate_lead`, each with the form it came from, a WhatsApp press is `whatsapp_click`, a press on one of the footer's Ask your AI links is `ai_ask_click` with the assistant it opens, and Clarity tags each session with its language; the names of things only, never what was typed. The forms call it on a send; the banner's `ConsentShell` hears every WhatsApp link, and the Ask your AI links, with one listener on the document.

The CSP widens for each only while its id is set (see "CSP and third-party domains"); the privacy policy lists both as in use, which the accuracy gate checks on every build.

Consent is owned by **Legal System §6** (Consent, Cookies & Tracking). Earlier revisions of this file cited §10; §10 is now Accessibility as a Legal Requirement.

---

## Hosting

**Cloudflare Workers, from 2.1.0** (Shivanshu, 2026-12-13, for cost: Workers Paid at $5 a month, with a $7 spending limit set to Block). Next runs through OpenNext (`@opennextjs/cloudflare`): pages render at build and are revalidated on demand by the Sanity webhook, with an R2 cache and a D1 tag cache (`open-next.config.ts`, `wrangler.jsonc`). The procedure is `docs/runbooks/deploy-and-rollback.md`.

- Production deploys from `main`, by `.github/workflows/deploy.yml`, and never from a laptop: OpenNext copies `.env` files into the Worker, and `scripts/worker-env-guard.mjs` refuses such a build
- No preview per PR: CI's `workers` job builds each PR's Worker and checks it answers, and the headers below
- **Headers on the Worker** (checklist 84): `headers()` in `next.config.ts` reaches only what Next's server renders. The files the assets binding serves (chunks, fonts, `public/`) take theirs from `public/_headers`, held to `next.config.ts` by `src/__tests__/headers-file.test.ts`. `/_next/image`, which OpenNext answers before Next sees it, takes its Cache-Control, nosniff and CORP from `worker.js`, the Worker's entry, which wraps OpenNext's worker with `src/lib/image-cache.ts`. That also keeps each resized picture in Cloudflare's edge cache, which works only on a custom domain. Sanity pictures resize only from the build's dataset and with no query string, since each new query is a new Cloudflare Images transformation
- `DEPLOY_ENV=production` (`wrangler.jsonc`) is the production signal; `pnpm cf:preview` runs as `local`
- Secrets are Worker secrets (`wrangler secret put`), never in `wrangler.jsonc`; the public build settings are the deploy workflow's
- Vercel served 2.0.0; its project is deleted after a clean week on Cloudflare (`docs/checklist.md`, 51)
- The Studio is static files in the assets, not a route of the Worker's (Studio, below)
- `qera-system/` submodule is skipped in builds (it is documentation, not code; only the `unit` job checks it out, for the docs test: README, "CI and the checks")

---

## Claims and capability audit

**Only services Maple Technologies has actually delivered may appear as claims, hotspots, or package features.** The capability audit is the ground truth.

- **Confirmed capabilities:** Security systems, access control, audio — these can be claimed. Lighting control, AC control, garage doors, motorised curtains and blinds, and wall controllers were confirmed on 2026-11-15 (Shivanshu: installed in clients' homes), so each has a solution page; the pages still name no maker and no figure
- **Licences held, and evidenced — these are verifiable facts, not claims:**
  - **Dubai trade licence: 897839**
  - **SIRA licence: SSP202210037219** — the Security Industry Regulatory Agency licence for security systems work. This is the strongest credential the brand currently has: it is state-issued, independently checkable, and directly relevant to the security half of the offer. Say it in words, "licensed by SIRA", on the About page and wherever James & Emma are looking for evidence that the company is real and regulated
  - **Neither number is on the site, but for the trade licence number in the company details on `/privacy` and `/terms`** (Shivanshu, 2026-12-20). The Commercial Register Number stands beside it there and nowhere else (Shivanshu, 2026-12-21): a company has to state it on its website (Cabinet Decision 107 of 2022, Article 7), and it is not the licence's number. `src/sanity/__tests__/seed/licence-numbers.test.ts` holds both
  - **The licence evidences security work — it is not a warranty of anything else.** Do not stretch it into a general quality or safety claim, and do not imply SIRA endorses Smarthaus
  - **Regulated sector consequence:** a SIRA licence puts Smarthaus in a regulated sector, which Legal System §0 makes a `(counsel)` item — sector rules stack on top of privacy law. Open items are tracked in the privacy policy's placeholder register
- **The About page's promises are confirmed** (Shivanshu, 2026-10-07, as true of every job today): one team designs, installs and maintains; no finished home is photographed, no address published, no plan shared; footage stays on equipment in the house; no quote without a visit. The approach cards' facts were confirmed the same day: a technician and a technical lead spend about 90 minutes at the visit, the price that follows is fixed and itemised, and most jobs are in homes already lived in. Copy in the About page document in Sanity (seed: `sanity/seed/about-page.ts`). Its two photographs (`public/about/`) were chosen by Shivanshu as final after the cold-blue, non-residential look was raised against the visual direction. Both are licensed for commercial use (Shivanshu, 2026-11-20), as is every picture on the site
- **TIS and Fibaro partnerships are confirmed** (formalised, confirmed by Shivanshu on 2026-10-06). The partner cards said Smarthaus is a partner and installs each maker's systems, and nothing more (unmounted on 2026-11-14, deleted in 2.1.0 with their Partners tab; at the git tag `archive/dormant-heroes`). The hero's rail of makers' marks names them now, under the same limit: no tier ("certified", "authorised"), no figure and no superlative until one is confirmed with a source. The Studio refuses "certified", "authorised dealer", partner tiers, superlatives and the rest of the list in `src/sanity/claims.ts` in every copy field. Any other partner or brand reference still needs asking first, before an editor adds it as a card
- **The solution pages' pairings are confirmed** (Shivanshu, 2026-11-16): every pairing in the "Works with" sections has been delivered on a client's job, one app runs every system on every job, and gates are installed as well as garage doors. So a pair needs no pending mark, and the copy may say "in the same app". A new pairing an editor adds is a new claim: ask first
- **The six standards in the homepage's standards section are confirmed** (Shivanshu, 2026-11-16, as installed in clients' homes): CoSS (LifeSmart's own protocol), Matter, Zigbee, Wi-Fi, Z-Wave and Bluetooth, as marks only. Five are certification marks, cleared by counsel (Shivanshu, 2026-12-18); the copy beside them claims no certification. `src/components/Connectivity/__tests__/protocols.test.ts` pins the list; a new one is asked first
- **The hero's rail shows TIS, Fibaro, LifeSmart, Aqara and BroadLink** (Shivanshu: TIS and Fibaro alone from 2026-11-30, shipped to production at once; LifeSmart back on 2026-12-12, once it approved; Aqara back on 2026-12-14, Shivanshu; BroadLink added 2026-12-24, a partner since the week before, Shivanshu): the other six makers confirmed on 2026-11-14 (Lutron, Shelly, Control4, KNX, Loxone, Crestron) were taken out, and their files are in git history. As marks only; the rail says nothing about any of them beyond the name a screen reader reads. `src/components/HomeHero/__tests__/brands.test.ts` pins the list; a maker goes back in, or a new one goes in, only when asked
- **"182+ Dubai projects" is confirmed** (Shivanshu, 2026-10-28; this wording 2026-11-04; the count 182 from Sunil's records, 2026-12-12, where it had been rounded to 180) for the hero's proofs, as is the 4.8 Google rating (2026-11-14). Both are the homepage document's proof line in Sanity; `src/components/HomeHero/__tests__/HomeHero.test.tsx` pins the seed's wording. The byline names one SIRA licence, singular
- **The four homepage figures are confirmed** (Shivanshu, 2026-10-07): Smarthaus's own record, not Maple Technologies', backed by its project and maintenance-contract records. They live in the homepage document's Figures tab in Sanity and change only when those records do; `src/components/Stats/__tests__/Stats.test.tsx` pins the seed's
- **The founding year is 2020** (the client, 2026-12-23; 2019 from 2026-11-19 until then): Maple Technologies', the same team, ownership, operations and resources as Smarthaus. The FAQ and the contact page say "operating since 2020"; "years of experience" stays refused by the claims audit
- **The villa article's three claims are confirmed** (Shivanshu, 2026-12-19, for "Fitting a smart home into a villa you already live in"): what an older house can change (room in the conduits, the depth of the switch boxes, space in the electrical panel); a cable to each speaker set into a ceiling or a wall; and the order to do rooms in, the network, then rooms about to be painted, then everyday rooms, then the rest
- **The package deck is the source for the packages** (Shivanshu, 2026-11-19: "Smart Haus_Smart Home Packages.pdf", final, and ahead of anything the site said before). On the site they are Packages, at `/packages` (Shivanshu, 2026-12-12; `/pricing` and `/ar/pricing` redirect there permanently, in `next.config.ts`). A card has no button (Shivanshu, 2026-12-19): one under the row goes to the form. It shows its first six lines and counts the rest, which the comparison table lists (`CARD_LINES` in `PricingTiers.tsx`); the seed leads each card with lighting, climate, curtains, the lock and the cameras (`CARD_FIRST`), and in production the order an editor gives the lines decides which six show. On a phone `/packages` stands the cards two by two, name, tagline, home and price, so all four are on one screen, and leaves the lists to the table, whose four columns fit every phone side by side with nothing scrolling sideways (Shivanshu, 2026-12-20). Between the two stand three pictures of his own, a keypad, a lock and a thermostat, with no maker named (`public/packages/`). Starter, Aura, Elevate and Luxe, sized by the home (one living room and one to four bedrooms), each with its devices, counts and starting price (AED 16,000, 25,000, 42,000, 68,000), installation and configuration included; and the deck's package notes. Confirmed with it: the makers it names (Apex, NICE, Fibaro, Yubii, Akubela, Dahua); both switch finishes, crystal glass and classic metal, in every package; the CCTV count is a count of cameras; both controllers in Elevate and Luxe are intended. Smoke and CO sensors are worded as alerts to a phone, alongside a home's fire alarm, never as fire protection. Nothing on the site says what a site visit costs, and "free" is never written about it, in either language (Shivanshu, 2026-12-21, final; `visit-cost.test.ts`). "Site visit" is the one name for it: no survey and no assessment (Shivanshu, 2026-12-20). Audio, garage doors and gates can be added to any package, at a price the proposal settles (Shivanshu, 2026-12-20). The payment split and the three designer commitments on `/faq` were approved as written. `src/sanity/__tests__/seed/pricing.test.ts` pins the deck line by line, but for one slip in it: Elevate has 3 colour lighting controllers and Luxe 4 (Shivanshu, 2026-12-21)
- **Deferred to 2.1.0** (Shivanshu, 2026-11-19): whether a package includes its warranty, and the new makers in the hero's rail. The warranty is settled: Smarthaus gives none of its own, only each maker's, and the FAQ says so (Shivanshu, 2026-12-13). Premium care's "day or night, someone will pick up" is confirmed as true (Shivanshu, 2026-12-20). Care is settled: `/packages` comes before every other page (Shivanshu, 2026-12-12), so the FAQ says care is chosen after the installation, as `/packages` does. Every open task is in `docs/checklist.md`, with its detail in `docs/updates/2.1.0.md`
- "Sustainable Tomorrows" and similar unevidenced claims must not appear
- **If you find yourself writing a claim with no source, stop and ask.** Do not guess, do not interpolate from the brand name

---

## The blog

`/blog` lists every article and `/blog/<slug>` is one article (Figma 4900:2914 and 4898:2609, built 2026-11-14). Components in `src/components/Blog/`, schema in `src/sanity/schema/blog.ts`, seed in `sanity/seed/blog.ts`.

- **The one type editors create.** An article (`post`) is the only document that is not fixed: its route is built from its slug, so a new article needs no code. `getPosts()` reads them all in one list query (`getDocs` in `src/sanity/fetch.ts`, newest first, same cache tag); the index, each article and the sitemap share it. `routes()` in `src/sanity/content.ts` is `ROUTES` plus one route per article, and the sitemap and `llms.txt` read it.
- **What an editor can write.** A slug of lower-case words and hyphens; one to three tags from `BLOG_TAGS` (a fixed list, so the filter never fills with near-duplicates); text in paragraphs, two heading levels, lists, a quote, a box and pictures, nothing else. The claims audit runs over every line of the text.
- **The articles page's search** matches every word typed against titles and tags, and the tag filter narrows to one tag. The search is a line under its words with a button at the end, the filter a framed box with its arrow drawn in from the edge (Shivanshu, 2026-11-14); the list narrows as you type, so the button sends nothing and only puts the field down, closing a phone's keyboard. It chooses among the articles the server sent (`ArticleBrowser`, the one client island); while narrowing, the wide "latest" panel gives way to plain rows so no match hides behind it. No date filter (2026-11-14): with a handful of articles it narrows nothing.
- **Reading time, five minutes at most** (Shivanshu, 2026-11-15). Counted, never typed: the text's words at 238 a minute (Brysbaert, 2019), rounded up, pictures not counted (`src/lib/reading-time.ts`). A card shows the tag, the date and it on one row wherever the card holds the three, with the arrow at the row's end wherever that fits too (Shivanshu, 2026-12-21). No width is asked: the three are a line of text, each dot drawn on the space between two of them, and the arrow is floated to its end, so it drops to the next line only on a card with no room for it, and a line too long for its card breaks before the reading time with no dot left at its end. Every article published so far has all four on one row from 390px; the article's details end with "read:". An article that reads longer than five minutes cannot be published (`readTimeRule`, beside the claims audit in `schema/blog.ts`), so the limit is held where the text is written, and the number shown is always the true one.
- **Updated on** (row 237): an optional date an editor sets once an article's text changes in substance, never before its publication. The article's details show it ("updated:"), and its structured data, share card and sitemap entry take it as the last change; left empty, the publication date stands (`postModified()` in `src/sanity/content.ts`). Never Sanity's own edit time, which a typo, a picture's words or the launch's Arabic would move; IndexNow alone reads that, so every publish still reaches Bing. Not on the cards. A schema field with no value, so production needed no write for it.
- **The main picture's caption** (row 237): an optional line in both languages under an article's main picture, for SEO System's figure and figcaption on meaningful pictures. Written, the picture and the line become a `figure`; left empty, the page in that language is exactly as it was. None in the seed: Content drafts them, and each goes in through the Studio.
- **A card under a pointer** (Shivanshu, 2026-12-19): the arrow leaves its square through the top corner it points at while another comes in from the opposite corner, and nothing else moves: the picture does not grow, the title is not underlined and the arrow is not nudged. Two copies of `public/blog/arrow-open.svg` in a clipped square, moved along its diagonal, mirrored in Arabic. One card everywhere: the articles page, the homepage's three, a solution page's and an article's related row.
- **Related articles** are the three newest others, those sharing a tag first (`related()` in `ArticlePage.tsx`). Never picked by hand. The homepage ends on the three newest, under its contact card (2026-12-04), its heading in the homepage document's Articles tab.
- **Search and sharing.** Each article has its own title, description and switch, its main picture as its share card (cropped by Sanity's image pipeline, requested only by the crawler of the site it is shared on), `og:type: article`, and BlogPosting structured data with a three-step breadcrumb (`articleGraph`). An article not in search has none of that and is not in the sitemap.
- **The four seed articles.** "One Home, Five Vendors" is Shivanshu's. The other three were drafted for his review and approved as written (2026-11-19). All four are in search (the three since 2026-11-20, in the Studio and the seed): anything the three say about Smarthaus is limited to the confirmed facts in the claims audit below, and `src/sanity/__tests__/seed/blog.test.ts` pins that.
- **Two more, drafted 2026-12-13 for Shivanshu's review:** "Room control systems: how a villa works one room at a time" and "Automatic garage doors and gates: what to check before you connect them", on the two topics Search Console shows people reach the site for ("room control system dubai/uae", "automatic garage doors in dubai"). Held to the same limits as the three drafts; the pairings they describe are the solution pages' confirmed Works with. Arabic drafted for the native speaker's read. Their main pictures are Shivanshu's own, licensed and final (2026-12-13), so neither is ticked as stock; each alt describes the picture that arrived.
- **The cost article** (2026-12-19): "What home automation costs in Dubai", its text approved by Shivanshu as written and its three pictures his own. He moved the packages and their prices to its end the same day, with one line near the top giving the range.
- **Links in the text** (2026-12-19): the cost, room control and garage articles link to the pages they name, in both languages. The `LINKS` map in `blog.test.ts` pins every article's links, so one lost or added fails.
- **The text spans the column** (Shivanshu, 2026-12-18): an article's title, picture and text are one width, `--blog-column` (1000px), about 150 characters a line at full width. The 68ch measure of 2026-12-12 left the text short of the picture above it. `e2e/blog.spec.ts` holds it on every article in both languages.
- **Back** on an article goes to `/blog`. The footer's "Articles" link is in the seed, the ci dataset and production (added to production 2026-11-15: no deployed branch read Sanity yet, so it could not show a link to a 404).

## Solution pages

`/solutions/<id>` is one solution from the nav's Solutions menu (Figma 4903:4464, built 2026-11-15): its picture on the screen's left half at full height with its name beside it; nine features round two pictures taking turns and a dark box that asks for a site visit; then its questions, the contact card and three articles, in that order on every solution page. Components in `src/components/Solution/`, schema in `src/sanity/schema/solution.ts`, seed in `sanity/seed/solutions.ts`, route `src/app/[lang]/solutions/[slug]/page.tsx`.

- **Fixed documents, one per solution with a page.** `FIXED_DOCUMENTS.solutionPage` lists them (`solution-<menu id>`); `SOLUTION_SLUGS` in `src/sanity/content.ts` reads it, and every other address under `/solutions/` is a 404. Every solution in the menu has one since 2026-11-15 (cameras first, the other seven the same day). A new solution gets a page with one line there and a document; until then it is left out of the menu and of the footer's "What we install", which lists the menu's solutions (`solutionLinks()` in `Nav.tsx`). Each homepage strip card and hardware row links to its solution's page by its own `href`, and shows no button without one. Nothing links to the coming-soon `/solutions`, `/designers` or `/developers` (Shivanshu, 2026-12-12: not built now); they answer an old or typed address, noindex, in plain type.
- **The picture is the menu item's** (site settings, "Nav: Solutions menu"), not the page's own, so the menu's picture and the page's are one file and the opening can grow one into the other. A page whose item has left the menu fails its build.
- **Or the picture that opened it** (Shivanshu, 2026-12-21). A press on a hero strip card or an open hardware row's button grows that card's own picture into the page's left half, and it stays as the page's (`openPressed()` in `src/lib/solution-opening.ts`, `SolutionPicture.tsx`). Kept in memory only (`noteOpening()` in `src/lib/solution-picture.ts`): back and forward keep it, any other way in, a reload and search get the menu's. Under reduced motion the page has the same picture with no growing. The bar and the chat button stay as they were above the picture and change in one step as the page gives way (`data-solution-opening="card"`). All 24 pictures hold the bar's words at the text contrast minimum (`e2e/nav-dark-ground.spec.ts`).
- **The opening** (Shivanshu, 2026-11-15). A click on a solution in the menu, from lg or on a phone, grows its picture into the page's in one native view transition (`openSolution()` in `Nav/SolutionsMenu.tsx`, CSS in `globals.scss`): about 900ms over the page it was opened from, which stays whole until the picture has come 90% of its way (66% of the time, on its curve) and then gives way to the new page in 90ms; the title rises in once the picture has landed (Shivanshu, the same day: the old page used to empty from the first frame). The navigation runs inside the transition, so the browser holds the old screen until the page and its decoded picture are there, at most `OPENING_WAIT_MS` (1.5s), after which the page arrives without the opening. Reaching a link (hover, focus, a finger landing) warms the page's picture at the page's own `sizes` (`src/lib/solution-picture.ts`), so nothing loads in view. While it runs `<html>` carries `data-solution-opening`: from lg the panel hides at once on the new page and the bar is its own layer above the picture. As the old screen is taken it carries `data-solution-leaving` instead, so from lg the old bar, open panel and all, is a layer of its own too, hidden from the first frame. The bar is named in `globals.scss` through `data-site-nav`, never in a CSS Module, which renames a `view-transition-name` as it does a class: until 2026-11-15 that kept every rule for the bar's layer from reaching it. Names are set only while it runs and removed after. No opening without the API, under reduced motion, for a click meant for a new tab, or on the page already open: a plain navigation. React's own `<ViewTransition>` was not used: it pairs elements that unmount and mount, and the menu stays mounted in the layout.
- **"Works with", under the hero** (Shivanshu, 2026-11-16). The page's solution as a square at the diagram's left (64px from md and 48 below, half what it was, its name for a screen reader only since it no longer fits; Shivanshu, 2026-12-21), the solutions it is paired with (one to three) as sharp tabs in a column to its right, each wired to it, and a panel saying what each pairing does: a title, a When chip, a Then chip, a sentence and a link to that solution's page, pinned to the card's bottom left whatever is above it. Only the pairs are drawn; the other solutions are one menu away. Only the pairs have cards (Shivanshu, 2026-12-19): the middle is a label, and the panel opens on the first pair. Smarthaus is one system, not eight gadgets. A dark band, brown-950, from one edge of the screen to the other, starting from lg exactly where the hero's picture ends (Shivanshu, 2026-12-21; a pixel of it lies under the picture, so a zoomed browser shows no light line between them), its content in the page's column, its heading with no label above it and the line under it about 600px wide (`data-ground="dark"` brings the light focus ring and cursor). `src/components/WorksWith/`: the header and a plain-text list of the pairs for a screen reader are server-rendered; the diagram and the panel are one client island (`Wiring.tsx`). Copy in each solution page document's "Works with" group (heading, line under it, the pairs; the page's own one-line description, `line`, is gone since 2026-12-19, Shivanshu, with the card that showed it); names are the Solutions menu's; icons are the files in `public/hero/hardware/icons/` (the homepage's hardware showed them until 2026-12-21), cut from the text colour by CSS mask.
  - **The wiring is CSS, square and symmetrical.** The column always has three rows: three tabs fill them, two take the outer rows, one the middle, so the middle always faces the middle row. A wire has one turn at most: the middle row's runs straight across; the top one rises out of the middle's top edge, from its centre, and turns once into the top tab's middle; the bottom one is the same box set from the foot and turned over (`scale: 1 -1`), so the two are mirror images by construction. Every length comes from four sizes (the middle's side, a tab's height, the gap, the column's width), so nothing is measured. Wires are 2px, so each is centred exactly on the lines it follows.
  - **The pairs take turns, with a pause** (WCAG 2.2.2; Shivanshu, 2026-12-19, reversing his "nothing moves by itself" of 2026-12-12). Once on screen the panel steps down the pairs every 4.5s (a CSS animation's end is the timer), and the picked tab's wire fills with a glowing bar in the same time: up out of the middle, then across, brightest at its head. The timer, drawn. Transform and opacity only. It loops, so a pause button in the card's foot, opposite the link, stops it (no line round it, its 18px glyph at 70% until a pointer or focus brings it to full; Shivanshu, 2026-12-21); the cycle stops for good once a tab is pointed at, focused or picked, and holds off screen (one IntersectionObserver). Under reduced motion none of it starts, the button is never shown, and the first pair's wire is lit, still. The one-time draw-in of before 2026-12-12 stayed out.
  - **What a reader gets.** Every tab is a button with `aria-pressed`, named "Smart lock, works with Cameras"; the arrows walk them in order. The middle is a label, not a button, so Tab lands on the first tab. Every panel is in the HTML, stacked in one cell, so the box never jumps and the hidden ones are hidden from everyone; a pick is announced in a polite live region of its own, the cycle never is.
  - **Colour, on the dark, and no ring.** The middle and the tabs are lit the same: linen (brown-100) with dark icons, square-cornered. Nothing sits on them: no ring, glow or dot (Shivanshu, 2026-11-16: "it looks very AI"). The pick is shown by its wire, lit bronze end to end once still (5.4:1 on brown-950), against the walnut track; under forced colours, where the system draws the wires, the picked box takes a Highlight border instead. `e2e/works-with.spec.ts` measures the geometry drawn, the symmetry, the icons and the link's place.
- **The grid.** Five by three from lg: the features flow in order round the picture (bottom left, two by two) and the dark box (the bottom row's last two); two columns from md with the box beside the ninth feature; one on a phone. The hairlines are the grid's own 1px gaps over linen at a fifth. The dark box's line sits at its top left, left aligned, and its button at its bottom right (Shivanshu, 2026-11-15). The picture is two, taking turns (Shivanshu, 2026-12-21; `TurningPictures.tsx`): every 5s the other slides in over the last from the right, in Arabic too, 1.5s in all and 80% of the way at 0.4s, and a button over them that draws only its focus ring stops and starts them (WCAG 2.2.2). They wait off screen, in a hidden tab and until the next picture is decoded; without JavaScript, under reduced motion or with no `features.secondImage`, the one picture stands still.
- **The features on black** (Shivanshu, 2026-12-19), joining "Works with" above them in one dark band, 32px further under it than the band closes (Shivanshu, 2026-12-21): the section is brown-950 from one edge of the screen to the other, its content in the column, its words linen and its line under the heading brown-200. The box that asks for a visit is brown-900 (Shivanshu, 2026-12-21, after brown-800), with a linen button (`data-ground="dark"` on the section brings the light ring and cursor). Beside that button an outlined one goes to `/packages`, "See the packages" (Shivanshu, 2026-12-20). `src/styles/__tests__/contrast.test.ts` measures every pair. **A feature turns over under a pointer** (Shivanshu, 2026-12-21): linen with the black's ink, only where a pointer hovers, instant under reduced motion, the system's colours under forced colours; it carries `data-hover-ground="light"`, which gives it the dark cursor dot back in `globals.scss`.
- **The features section is 4px under the design** (Shivanshu, 2026-11-15): a feature's title 20px, the box's line 20px. Since 2026-12-21 (Shivanshu) a feature's line is 14px at 70%, 8px under its title (8.2:1 on the black, 7.1:1 turned over), and its icon 20px in a 40px square with a line and no fill, the line a fifth of the ink so it turns over with the feature. The heading is a section title like any other since 2026-12-12; it was 4px under them. The standfirst went to 16px rather than 14px, so it never sits under the features' own lines.
- **The questions end on a button to /faq** (Shivanshu, 2026-12-19, in place of a line of underlined text under the title): the site's own solid button, after the answers, from lg at the section's foot on the title's side. About and Contact have the same (`expectFaqButton` in `e2e/checks.ts` holds all three).
- **The bar over the picture.** From lg the bar at rest lies on the picture, so the logo and the links over it are light and the ones past its edge dark, each letter by the ground it stands on (2026-12-20, in place of a plate of light glass behind the links; "Over dark ground" under Nav behaviour). A shade across the picture's top, brown-950 at 64%, holds them at the text contrast minimum on all eight, as light as the curtains' ceiling allows. Once the bar shrinks to its glass the logo is dark again over light ground. In the opening both turn over the last 40%, with the title, because the picture reaches the logo's corner only as it lands. CSS only (`:has([data-solution-picture])` in `Nav.module.scss`), as the homepage's dark hero does it.
- **Icons are Lucide's** (`lucide-react`, Shivanshu's call), picked in the Studio from `SOLUTION_ICONS`; `src/components/Solution/icons.ts` maps each to its component, and TypeScript holds the two lists together. Server-rendered SVG, no client code. A name the list no longer has fails the build. **One family across the site** since 2026-12-12 (the design review found three): About's six approach icons (`public/about/icons/`) and the eight in `public/hero/hardware/icons/` (the Works With diagram's masks) are Lucide's drawings too, written once to those files from `lucide-react` at the solution pages' 1.5 stroke in brown-900, each file naming its icon in a comment. The Studio still picks About's by file name, so no content changed, and their alt text in `src/lib/picture-alt.ts` says what Lucide draws; the hardware's are masks only since its rows lost their icons (2026-12-21).
- **The articles** are the newest three, those carrying the page's tag first (`byTags()` in `Blog/RelatedArticles.tsx`, shared with an article's related row).
- **All eight pages' copy was drafted for Shivanshu's review** (cameras, then lighting, audio, AC, garage, smart lock, wall controller and curtains, 2026-11-15) and approved as written (Shivanshu, 2026-11-19), and in search since 2026-11-20 (in production and the seed). It names no maker, no figure and no price (the makers the package deck names are confirmed, and naming them here is for 2.1.0, with pictures of their products), and says nothing about Smarthaus beyond the confirmed facts above (one team, the visit, the fixed and itemised price, most homes already lived in, footage kept in the house); the SIRA licence appears only on the two security pages, cameras and smart lock. `src/sanity/__tests__/seed/solutions.test.ts` pins all of that. Each feature picture lives in `public/solutions/<id>/features.jpg`.
- **All eight in production since 2026-11-15** (cameras, then the other seven, each set imported on its own; see "The seed" above), and the Studio's from then on. A new solution's document must be in production before code routing to it is deployed, or that build fails: a fixed document missing from its dataset always does. A dev server reading production caches the missing answer, so restart it once the document is there.

## Photography constraint

No client photography exists and none will be sourced. Client privacy makes it permanently unavailable — this is positioned as a discretion signal, not an apology.

**Every picture is a client-approved AI image, the only option** (Shivanshu, 2026-12-13: "no other option"). No stock, licensed or not, and no other source; stock of smart homes is instantly recognisable and destroys credibility with this audience (Nadia and James & Emma will both clock it). Beside the pictures, the design carries itself on typography and confident use of space, schematic diagrams and the brand's visual identity.

**How the AI images came in** (decided 2026-12-12, delivered 2026-12-13): images generated for Smarthaus and approved by the client, residential Dubai in a warm grade, the Smarthaus mark on the crew's clothes, no maker's product or mark. The first 40 are in: the hero strip's 8 (`public/hero/hero_carousel/`), the hardware's 8 (`public/hero/hardware/`), the Solutions menu's 8 (`public/hero/navBar/`, also each solution page's top picture and share card), the solution pages' feature pictures (`public/solutions/<id>/features.jpg`, and since 2026-12-21 the one it takes turns with, `features-2.jpg`) and the Process sheets' 8 (`public/hero/process/`). Each was converted from its PNG to JPEG (quality 82, mozjpeg, 2560px at most on the long edge), described afresh in English and Arabic, and carries no "Temporary stock image" tick; the seed tests for each set hold that none is ticked. The sources are 4:5 portraits, mostly, and every slot crops with `object-fit: cover`, so a picture is chosen for a slot by what stays in its middle. Three more came on 2026-12-20 for `/packages`, a keypad, a smart lock and a thermostat (`public/packages/`), made and converted the same way and shown whole at 4:5. Still stock, and kept: the Burj Khalifa on `/contact` and About's mission picture, verified by Shivanshu on 2026-12-13, the rule's only exceptions (the blog's are covered below). Neither is a share card: both pages keep the site's cards. The About page opens on its words, then Shivanshu's own picture across the column (2026-12-21, `opening.image`): 16:7 from md, 4:5 on a phone, never over 70svh, cropped to the people and the tower in both languages. It is the page's largest paint, so it alone is fetched first; the mission's photograph stays lazy and stays the share card.

**The hero strip's stock** (`public/hero/hero_carousel/`, 2026-10-28 to 2026-12-13): the client asked for lifestyle images there and Shivanshu confirmed they were licensed for our use, a stand-in ticked "Temporary stock image" until the approved pictures replaced them.

**The same exception covers the blog's pictures** (`public/blog/`, 2026-11-14): licensed stock, every picture ticked "Temporary stock image", and `src/sanity/__tests__/seed/blog.test.ts` fails once the seed's last mark is cleared. When the approved pictures came in, Shivanshu left the four articles' pictures as they are (2026-12-13), then the same day gave all four a main picture of his own (`public/blog/<slug>.jpg`): installation day's is the bottom 16:9 of his 4:5 picture (the tools on the dust sheet), since every slot an article has is 16:9 or wider and a centre crop was mostly bare wall; the other three are 16:9 as he made them. All four are unticked, so each joins its article's sitemap entry; the blog test lists them as approved. The room control and garage articles came the same day with pictures of his own, already 16:9 (`public/blog/room-control-systems.jpg`, `public/blog/garage-doors-and-gates.jpg`, 2000 by 1125, converted like the others), unticked and listed the same way. Later the same day he gave "One Home, Five Vendors" a new main picture (the villa at dusk across its pool, 2560 by 1440 from his 16:9) and moved its living room inside the article (`public/blog/one-home-five-vendors-living-room.jpg`) in place of the stock garden, so the blog has no stock picture left.

The solution pages' feature pictures (from 2026-11-15) and the nav's Solutions menu (from 2026-10-28) were the same kind of ticked stand-in until 2026-12-13. Some of those features showed a maker's product or mark (eufy on cameras, SIFLY on the lock, a Google-style display on the wall controller), which no confirmed maker covered; the approved pictures show none.

---

## Metadata, structured data and crawlers

- **Every page's metadata goes through `pageMetadata()`** (`src/lib/metadata.ts`). Next merges metadata shallowly, so a page's own `openGraph` replaces the layout's whole object; before the helper, pages set none and all inherited the layout's `og:url` of `/`. The helper sets canonical and og:url from one `path`, carries the card images, writes the robots line, and throws at build when an indexable page's title or description is outside SEO System §2's ranges. The layout's metadata is only a fallback for the 404 and error pages, and names no URL.
- **The sitemap is the indexable pages, exactly.** Each page's "Show in search" in the Studio decides both its robots line and its place in the sitemap, and its date is its document's last edit (`ROUTES` in `src/sanity/content.ts`). `src/app/__tests__/sitemap.test.ts` derives the indexable set from every page's metadata and fails on any difference. `/blog` is dated by the newer of its own document and its newest article. Every page's head links it too (`<link rel="sitemap">` in the layout).
- **Pictures follow the stock mark** (2026-12-04). A picture ticked "Temporary stock image" is in no sitemap entry and on no share card; unticked, a solution page's picture joins its sitemap entry and becomes its share card (`shareImage()` in `src/lib/metadata.ts`), and an article's main picture joins its entry. Replacing a picture and unticking it is all it takes; the solution pages' and the six articles' main pictures are unticked in the seed since 2026-12-13. The articles' share cards were their pictures before this, stock or not, and still are.
- **The articles' feed** (row 237): `/feed.xml` and `/ar/feed.xml`, RSS 2.0 of the articles in search, newest first, each item its title, address, date and search description (`src/app/[lang]/feed.xml/route.ts`). Every page's head links its language's feed (`pageMetadata()`, `feedPath()`).
- **Two redirects** in `next.config.ts`: `/index` to `/`, and `/apple-touch-icon.png` (and its `-precomposed` twin) to `/apple-icon.png`, the default address some clients ask for whatever the page links.
- **JSON-LD** (`src/components/Schema/`): the business once in the layout, described in the page's language (`BUSINESS_DESCRIPTION`, the FAQ's and About's approved words, row 237), and the website on the homepage alone, where Google reads a site's name (row 237), a `WebPage` and `BreadcrumbList` on each indexable page, a `Service` on each solution page as its main entity (its heading and lede, provided by the business; 2026-12-12) and one on `/visit`, the visit itself, and `FAQPage` on `/contact` (2026-11-19, once its answers were confirmed), on `/about` (row 237), on each solution page (row 237) and on `/faq`, from the questions ticked for it in the Studio; never a question still pending. A page's questions go in, in order, up to `FAQ_DATA_BUDGET` (1,400 bytes in English, 1,200 in Arabic) in each language, a solution page's up to `SOLUTION_FAQ_BUDGET` (1,000 and 650), since its `Service` takes room, so it carries its own first questions and never the ones every solution page shares, which come last: Google asks that a question repeated across a site be marked up once, and `src/sanity/__tests__/seed/faq-data.test.ts` fails if one is marked up on two pages, so its JSON-LD stays under SEO System §9's 4 KB, which is bytes: `e2e/metadata.spec.ts` measures every page in the sitemap, Arabic included (row 237). Confirmed facts only; the business names Maple Technologies Security Systems LLC as its parent, with the footer's "Brand by" line and its link (row 237); `sameAs` lists only the live profiles (Instagram, Facebook and LinkedIn, 2026-11-20); the area served is the United Arab Emirates, for the business and each `Service` (Shivanshu, 2026-12-21); the opening hours are the footer's, from the one field in the site settings (`src/lib/hours.ts`); the contact point names the four languages the team answers in, English, Arabic, Hindi and Malayalam (`TEAM_LANGUAGES`), and `priceRange` is the lowest package's starting price from the packages document, "AED 16,000 and up" (Shivanshu, 2026-12-18); no `geo` (not wanted, 2026-11-20), and no ratings or `Offer` until each is real.
- **Crawlers:** every crawler is allowed, AI training crawlers included (decided by Shivanshu, 2026-09-28; SEO System §0a makes it a per-client call). `src/app/robots.ts` has one allow-all group, and its tests fail if any crawler is singled out. Cloudflare's edge must not block what robots.txt allows (`docs/runbooks/rate-limit.md`).
- **Metadata routes export only what Next allows**, like pages. Data they read lives in `src/content/`.

## Locale routing — English at `/`, Arabic at `/ar`

Built in 2.1.0 (Shivanshu, 2026-12-04). This replaced "no `/en` prefix at V1", and kept its point: English addresses never change and never redirect.

### Routes

- **Every page is under `src/app/[lang]/`**, and `src/app/[lang]/layout.tsx` is the root layout: `lang` and `dir` on `<html>` come from the segment, and `generateStaticParams` builds `en` and `ar`. No `dynamicParams = false`: Next applies it to every segment below, an unknown article included. The Studio is not a Next page (checklist 264).
- **English answers at the root by a rewrite**, not a prefix (`next.config.ts`, `afterFiles`): `/` goes to `/en`, and every path that is not `/ar`, `/en`, `/api`, `/studio` or `/_next` goes to `/en/...`. After the files, so `public/`, the icons, `robots.txt` and the sitemap are served as they are. `/en` and `/en/...` 308 to the address without it, so there is one address per page.
- **An address no page answers** matches no route, and Next serves `src/app/global-not-found.tsx` (`experimental.globalNotFound`), the 404 in both languages at once, whole in the server HTML: each language's line, its way home and three more, Packages, Solutions (the homepage's hardware, since `/solutions` is a coming-soon page) and Contact (Shivanshu, 2026-12-20; `NotFoundWays`, which the 404 inside the site shows too). A catch-all under `[lang]` that threw `notFound()` was tried first: a `notFound()` thrown while a page is rendered on request escapes server rendering in Next 16 and leaves an empty error shell, blank without JavaScript (found 2026-12-04). That is still what an unknown article or solution address gets, as it did in 2.0.0: the 404 in its own language, inside the site, once the JavaScript runs (`src/app/[lang]/not-found.tsx`). `e2e/not-found.spec.ts` reads the global one with JavaScript off.
- **The global error page stays English.** It renders when the root layout itself has failed, so there is no language to read.

### Reading the language

- **Server Components** call `requestLocale()` (`src/lib/request-locale.ts`, `next/root-params`).
- **Client components** read the language and the English path through `usePage()` (`src/lib/use-page.ts`), never `usePathname()` directly: a page prerendered in English is built at `/en/...`, and `splitLocale` drops that prefix before it can reach a link or a WhatsApp message.
- **Route handlers and server actions** are not inside a page, so they name their own: the sitemap and `llms.txt` name both languages, and the contact actions take the language from a hidden field (`LOCALE_FIELD`) checked against `LOCALES`. The lead email says which language the visitor wrote in.
- **Links** go through `LocaleLink`, which keeps the page's language, Sanity's hrefs and link marks included, and takes a link to the page already open back to its top, where Next leaves the page as it is (2026-12-20: the bar's button did nothing down `/visit`). Its `locale` prop fixes a language instead, for the one page that is both, the global 404.

### Words

- **Sanity's copy** is `{ en, ar }` in every field, read by `getDoc(id, locale)` and `localize(doc, locale)`. The Arabic seed is `sanity/seed/ar/`, in the same render shape as the English, round-tripped by the seed test.
- **The publish rule.** Wherever English is filled in, its Arabic is required; and an editor who changes the English and not the Arabic cannot publish (the rule reads the published document through `context.getClient`). Every limit the English has (words, characters, `seoRule`, `readTimeRule`, `legalRule`) holds the Arabic too, and the claims audit has the same claims in Arabic (`src/sanity/claims.ts`, with explicit word boundaries, since `\b` knows only Latin letters).
- **The code's own words** are in `src/content/ui.ts`, one table per language, held to one shape by TypeScript and to Arabic script, the house voice and the claims audit by `src/content/__tests__/ui.test.ts`. Stored values stay English (a tag, an interest the server checks); only their labels are translated.
- **Dates and figures** use `ar-AE` with Latin digits (Shivanshu: Western digits). An Arabic article's reading time is counted at 138 words a minute (IReST, `src/lib/reading-time.ts`), and the articles page's search folds Arabic's spelling variants (`src/lib/search-text.ts`).

### Right to left

- **One sign for everything that moves sideways:** `--inline-sign` (`_tokens.scss`, 1, or -1 under `:root[dir="rtl"]`) in CSS, and `isRtl()` (`src/lib/locale.ts`) in script, which reads the nearest `dir` attribute rather than computed style. A slide is `translate: calc(Xpx * var(--inline-sign))`, an origin `calc(50% ± 50% * var(--inline-sign))`, a chevron `scale: var(--inline-sign) 1`. `src/styles/__tests__/rtl.test.ts` fails on a physical translate, origin, position or gradient direction outside the components kept left to right.
- **Kept left to right:** the hero strip and the makers' marks (`direction: ltr` on the track, each card back to `rtl` by `[dir="rtl"]`), the solution pages' two pictures, which always slide in from the right (`TurningPictures.tsx`), numbers, addresses and the fields that take them (`dir="ltr"`, or `<bdi dir="ltr">` inside a sentence).
- **Arabic letters join**, so `RollingText` rolls Arabic as whole words: one span per letter would break every join.
- **Scroll positions run negative** right to left: a script works in position times sign (`AnnouncementScroller`).

### Faces

The five faces the site uses are `@font-face` rules in `globals.scss` (row 199: next/font/google wrote one for every subset Google serves): Google's own files with Google's ranges, in `public/fonts/` under names that carry the start of each file's SHA-256, so `public/_headers` and `next.config.ts` keep them a year, immutable, and a changed font is a new address (Manrope's Latin and Latin Extended, Readex Pro's Arabic, Latin and Latin Extended; their OFL texts in `src/fonts/`). Each language preloads what its first screen is drawn with (`FONT_PRELOADS` in `src/lib/fonts.ts`, rendered first in `<head>` by the layout and the global 404): Manrope's Latin on an English page, Readex Pro's Arabic and Latin on an Arabic page, never Manrope there. next/font preloaded Manrope on every page, since it preloads by module and one layout serves both languages, and Readex Pro, found only through the stylesheet, swapped in late and moved `/ar`'s text, a layout shift of 0.13 (2026-12-22). Both fallbacks are local Arial with next/font/google's metrics. Readex Pro is used only where Arabic is written: an Arabic page's `body`, and the global 404's Arabic line. `src/styles/__tests__/fonts.test.ts` holds the faces, the file names, the preloads and the fallbacks.

### Search

`pageMetadata({ path, locale })` writes the canonical, `og:locale` and the alternates (`en`, `ar`, `x-default` to the English); the sitemap names both languages of every page, and leaves hreflang to the head, since SEO System keeps it to one place (row 237); the JSON-LD carries `inLanguage`; `llms.txt` stays English and points to `/ar`.

### Production

Production's documents hold no Arabic until 2.1.0 merges, and the publish rule would refuse every edit in the Studio once the schema asks for it. So the Arabic goes into production in one transaction, pinned to each document's revision after a dry run, just before the merge, and only when Shivanshu says so (see "The seed" above).

---

### three.js — the ban, and why it was lifted for the hero only

three.js was on the list above, and the ban was lifted for one component, the
villa hero (`VillaCanvas.tsx`). The villa was unmounted on
2026-09-28 and deleted in 2.1.0 (2026-12-12) with its model, its self-hosted
Draco decoder and three.js itself; all are at the git tag
`archive/dormant-heroes`. three.js is not a dependency now, and bringing it
back is a new decision, which starts from the reasoning and conditions below.
**React Three Fiber and drei remain banned** — they are a second React
reconciler and a grab-bag, for no capability a hero needs.

**Why the original reasoning did not hold.** Part 1's Blender-hero section
rejects runtime 3D on the grounds that "a 10MB WebGL bundle would blow the JS
budget on page one and exclude every mid-range phone in Dubai". That is a sound
argument about a large textured scene. It is not the scene we have. Measured
from the `.blend`:

|                   | Assumed           | Actual                             |
| ----------------- | ----------------- | ---------------------------------- |
| Triangles         | (a full 3D scene) | **30,528**                         |
| Textures          | (implied many)    | **zero**                           |
| Lights            | (implied a rig)   | **zero** — world background only   |
| Model on the wire | ~10MB             | **716KB** gzipped (3.1MB raw glTF) |

The model has since grown past the 304KB this table first recorded: the shipped
export is a richer scene than the one that was measured, and it is Draco-
compressed — see the Draco bullet below, which reverses the decision the earlier
revision of this file recorded.

**Why pre-rendered frames actually failed.** The 45-frame grid this replaced
cross-faded between adjacent viewpoints on pointer move. A cross-fade between
two _different_ camera angles is a double exposure: at 50% opacity every
vertical edge appears twice. The camera moved ~8px per step, far above the ~2px
where a dissolve reads as blur rather than as a ghost. No frame count and no
encoding fixes that — opacity is simply the wrong operator for rotation. The
choice was never "pre-rendered vs. real-time quality"; it was "visible ghosting
vs. no ghosting".

**What the exception is conditional on.** If any of these stops being true, this
decision should be reopened rather than extended:

- **Dynamic import, always.** three.js is in no initial chunk. It loads after
  the page is interactive, and only on a device that will use it.
- **The poster is never removed.** The server-rendered still is the LCP element
  and the first paint; the canvas fades in over it. Touch, `prefers-reduced-
motion`, `Save-Data`, 2g/3g and any WebGL failure keep the poster and load
  **no three.js at all**.
- **Draco, and the CSP change it needs — this reverses an earlier refusal.**
  A previous revision of this file refused Draco on the grounds that it saved
  140KB but cost a "752KB wasm decoder _and_ `wasm-unsafe-eval`". Both figures
  were wrong for what actually shipped. The decoder is **192KB** of wasm plus a
  58KB wrapper, not 752KB, and it is cached independently of the model. The
  model itself is no longer the 1.6MB scene that was measured — the shipped
  export is richer, and uncompressed it is far past the point where gzip alone
  is acceptable on a Dubai mobile connection.

  `villa.glb` declares `KHR_draco_mesh_compression` in
  `extensionsRequired`, so this is not a tuning knob: without the decoder the
  model cannot be parsed at all.

  **What it costs in policy, stated plainly.** Two directives in
  `next.config.ts`, removed on 2026-12-04 while the villa is unmounted, and
  needed again the day it returns:
  - `'wasm-unsafe-eval'` in `script-src` — permits WebAssembly compilation
    **only**, and still forbids JavaScript string evaluation. It is not a step
    toward `'unsafe-eval'`.
  - `worker-src 'self' blob:` — DRACOLoader assembles its decoder worker from a
    Blob, so the worker URL is `blob:`. Scoped to workers alone; it does not
    allow `blob:` as a script or frame source.

  Both are reviewed against Security System §8. The decoder is **self-hosted**
  under public/draco/, never a public CDN, so the only wasm module that can be
  compiled is one this repo ships. That self-hosting is the condition the
  exception rests on — if the decoder ever moves to a CDN, this decision is
  reopened.

  The decoder is Google's Draco under Apache-2.0, so public/draco/ carried
  `LICENSE` (the full text) and `NOTICE` (upstream, copyright, and the three.js
  version it was copied from). The two decoder files are byte-identical to
  `three/examples/jsm/libs/draco/gltf/`; `draco.test.ts`
  fails when a three.js upgrade leaves them stale, and when anything unlicensed
  lands beside them.

- **One consumer.** If a second component wants three.js, that is a new
  decision, not a precedent.

The JS budget in `lighthouserc.json` covers the initial load, which the dynamic
import keeps clear. If the hero's chunk ever starts counting against it,
re-baseline deliberately and record why — see the budget note in Part 1.

---

## Known tech debt and open items

| Item                                       | Status                                                                                                                                                                                                                                                                                                                                             | Action                                                                                                                                                                                              |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Per-page OG images not built               | The solution pages and the articles share their own pictures (`shareImage()`); every other page has the site-wide cards (`public/og-image.png` 1200×630 + `public/og-image-square.png` 1200×1200, the footer's tagline on both since 2026-12-13). About and contact take their pictures the same way once the AI images replace their stock        | With those two pictures                                                                                                                                                                             |
| `twitter:site` / `twitter:creator` not set | Both need a real @handle and the brand has no X account yet — the footer's X link is a bare `https://x.com/` placeholder. Omitted rather than invented: X silently drops an invalid handle, and a non-resolving claim is worse than none. Affects X only; no other platform reads these tags, and neither renders as visible text on a modern card | Post-launch. Add `site: "@handle"` to the `twitter` block in `src/app/[lang]/layout.tsx` once the account exists. Skip `creator` unless Journal posts get named authors — it is for bylined content |
| Social profile links: X is a placeholder   | WhatsApp, Instagram (`smarthaus.dxb`), Facebook and LinkedIn are the real profiles (Shivanshu, 2026-11-20), and the last three are the business's `sameAs`. X has no profile: it points at `https://x.com/`, carries `pending` and an accessible name ending "(profile coming soon)". TikTok and Snapchat exist and wait for 2.1.0                 | In 2.1.0 (Shivanshu, 2026-11-20): a real profile URL and handle, or the link comes out. Until then it stays marked coming soon, and `sameAs` leaves it out                                          |
