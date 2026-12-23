@AGENTS.md

# CLAUDE.md — Smarthaus

> Rules only. The detail behind them, the four readers in full, the page inventory, the accessibility tables, the client-island list, the canvas exceptions and the history of each decision, is in [`docs/project-guide.md`](docs/project-guide.md), Part 1. Read the part a task touches before starting it.

**Every task lives in the master checklist, [`docs/checklist.md`](docs/checklist.md)** (Shivanshu, 2026-12-14). Every session reads it before starting work, adds a row the moment a new task comes up or something is flagged, and ticks its row in the same change that finishes it.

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

## The client and the site

- **Smarthaus** is a premium smart home automation brand in Dubai, a sub-brand of Maple Technologies. The site, smarthaus.ae, is a marketing site: every page ends at a lead form, the only conversion.
- **Four readers:** Ravi (an existing client upgrading), James & Emma (comparing vendors for a villa), Aditya (an investor), Nadia (an interior designer). None responds to hype; all respond to clarity, evidence and quiet confidence.
- **Claims:** a young brand. Nothing is stated unless it is verifiable today: no invented heritage, no "trusted by thousands". A claim with no source: stop and ask (AGENTS.md, "Claims").

## Voice

Precise. Warm. Unhurried. No exclamation marks, no superlatives, no urgency tactics, no "cutting-edge solutions". Name the actual thing: "as-built drawings and two handover sessions", not "we go above and beyond".

## Look

- **Palette:** Ink, Umber, Leather, Bronze, Sand, Bone; dark charcoal base, warm white surfaces, bronze accent. Never security orange or red, cold IT blue, bright consumer white or full black.
- **Type:** Manrope; every heading Medium (500) through `heading($role)`, body Regular (400). Readex Pro for Arabic. Digits stay Western in both languages.
- **Pictures:** every picture is an AI image generated for Smarthaus and approved by the client: no stock, no other source. Residential Dubai, warm light, natural materials.
- Where the Design System covers something (tokens, spacing, components), follow it; this direction is brand on top of it.

## Arabic

Every page is in English at `/` and Arabic at `/ar`, from the same documents. Right to left by the page's `dir`, through logical properties; whatever moves sideways reads `--inline-sign` or `isRtl()`, never a physical direction. A toggle, never a redirect by the browser's language.

## Accessibility

WCAG 2.2 AA, with the AAA criteria adopted in the guide. Never negotiable, whatever the tier:

- `prefers-reduced-motion` honoured on all significant motion, and gated in JavaScript for anything CSS cannot stop
- Keyboard access to everything, and no keyboard traps
- Text and UI contrast at the AA thresholds on the owned-facts register
- Every form field labelled
- Every picture has alt text in both languages; none is treated as decoration (`e2e/alt-text.spec.ts`)

## Performance targets

Ours, beside the system's Core Web Vitals on the owned-facts register:

- **CLS < 0.05** on every page
- **TBT < 200ms** in the lab (Lighthouse CI)
- **First-load JS ≤ 640KB uncompressed** on marketing pages (`lighthouserc.json`); re-baseline it on any major Next or React upgrade
- **Lighthouse mobile ≥ 0.95**, with measured throttling

## Code

- **Server Components first.** `'use client'` only for the islands named in the guide's "Client components — the short list"; a new island joins that list in the same change.
- **Motion stack:** CSS transitions, IntersectionObserver, the Web Animations API, and the View Transitions API. No GSAP, Framer Motion, Lenis or smooth-scroll library.
- **Canvas:** two places draw outside that stack, the first and third exceptions: the 404's particle text and the hero's glass, each argued in the guide, with what it must always do. The second is retired. **This still does not license a fourth.**

---

## Collaboration style

- **Stop after each deliverable for review.** Don't run ahead.
- **qera-system is read-only from this repo.** If a system document needs updating, say so — don't edit it here.
- **No co-author attribution on commits or PRs.**
- **Commit messages:** imperative mood, lowercase, concise. The diff tells what changed; the message tells why.
- **Branch strategy:** `main` is production and `latest` is staging (2026-11-21); changes reach `latest`, then `main`, by pull request. Each release is built on a branch of its own, deleted once it is live: 2.0.0 on `version/2.0.0`, and 2.1.0 on `version/2.1.0` (Shivanshu, 2026-12-04). No feature branches.
- **Push back.** If something is wrong, smells wrong, or could be better — say it immediately with the fix. Don't wait to be asked. Don't soften it.
