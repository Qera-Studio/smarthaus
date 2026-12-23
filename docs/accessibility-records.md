# Accessibility records

The records Accessibility System §0, §17, §22 and §23 and its Maintenance Schedule ask a project to keep, drafted on 2026-12-22. {pending} marks what only Shivanshu can answer. The target, WCAG 2.2 AA with the AAA criteria adopted and declined, is in CLAUDE.md's accessibility section and is not repeated here. The published statement is the `legal-accessibility` document in Sanity (seed: `sanity/seed/legal/accessibility.json`).

## Legal trigger

Accessibility System §0 and Legal System §10: whether a law requires this site to be accessible, which sets the stakes of the statement's claim rather than the work, since the site is built to AA either way. {pending}: Shivanshu's answer for the UAE, with its source.

## EU exposure

Accessibility System §0a, a floor item. The question is whether Smarthaus sells goods or services to consumers in any EU member state, not whether it is European. It installs in homes in the UAE (Shivanshu, 2026-12-21). {pending}: Shivanshu confirms that nothing is sold or delivered to a consumer in the EU, including an EU resident buying for a home in the UAE through the site. If anything is, the European Accessibility Act applies and the site is audited against EN 301 549.

## Assistive-technology matrix

Accessibility System §17. "Tested" means the critical flow completed with each pair below, in English and on one Arabic page: the homepage to a sent enquiry on `/contact`, the hero's email field, the consent banner and `/cookie-preferences`, the Solutions menu, `/packages` and a WhatsApp link.

| Assistive technology | Browser and device           | Status                                                                                                                                                                          |
| -------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VoiceOver            | A Mac                        | Partly. 2026-12-21: Shivanshu went through the contact and the visit form to the end, mostly by keyboard (checklist 34). The rest of the flow not yet; the browser not recorded |
| VoiceOver            | An iPhone                    | Shivanshu, 2026-12-22: VoiceOver on iPhone works. Which pages it covered is not recorded                                                                                        |
| TalkBack             | Chrome on an Android phone   | Not run. {pending}: whether it is run, and on what device                                                                                                                       |
| NVDA                 | Chrome or Firefox on Windows | Not run. {pending}: whether it is run, and on what device                                                                                                                       |
| Voice Control        | A Mac or an iPhone           | Not run                                                                                                                                                                         |

JAWS is left out: the system asks for it for enterprise and public-sector work, which this is not. The accepted risk is in `docs/launch-gate/accepted-risks.md`, and its detail in `docs/updates/2.1.0.md`, section 8.

## Owner and handover

Accessibility System §0 and §23. {pending}: the named person accountable for the site's accessibility. If the name is not to be public, the private breach and ownership sheet holds it and this line says so.

The handover boundary. What was tested is what the statement's "How we checked" lists, as of its "Last assessed" date. The code is checked again on every change before it can go live (CI's axe, keyboard, forced-colours, zoom and reduced-motion checks). What an editor publishes in the Studio is not: it reaches the site by the publish webhook without running a test. The Studio holds what it can (a description required on every picture, headings fixed by the code, or two levels at most in an article, the claims audit), and the monthly check below covers the rest. A new page template, a new third-party embed or a new component runs the relevant part of the system's delta audit (Accessibility System Appendix A) before it ships. {pending}: whether the site is ever handed to someone outside the team, and if so who owns this after.

## Maintenance

Accessibility System's Maintenance Schedule, as it applies here. Owner: {pending}.

| When         | What                                                                                                                                                                                                                   |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every change | CI: axe on every route on three devices, keyboard, forced colours, 200% zoom, reduced motion and Lighthouse accessibility at 1.00. Already running                                                                     |
| Monthly      | Axe on the live site in both languages, since content edits skip CI; a look at the alt text and headings of whatever was published that month                                                                          |
| Quarterly    | The matrix above through the critical flow; reduced motion and forced colours by hand; the statement re-dated and made true to the site; the Gaps Ledger and any declined AAA criterion's trigger in CLAUDE.md checked |
| Yearly       | {pending}: whether an independent audit and testing with people who use assistive technology are wanted                                                                                                                |

## The statement's date and remediation plan

Accessibility System §22: the statement is dated and re-dated, and its known gaps have a plan that is dated and put in order of who they affect most. The statement was last assessed on 2026-12-12. It is re-dated when it is next reassessed, {pending: the date, at the latest the new launch day}, then quarterly.

| Order | Gap (the statement's "What we know does not work yet")             | Plan                                                                                                   | By           |
| ----- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ | ------------ |
| 1     | No screen-reader testing                                           | VoiceOver on a Mac and an iPhone through the critical flow (checklist 34), then the rest of the matrix | {pending}    |
| 2     | Keyboard focus on an iPhone with a keyboard connected not yet seen | Tab through every route on a real iPhone (checklist 34; `docs/updates/2.1.0.md`, section 15)           | {pending}    |
| 3     | "Coming soon" pages are placeholders                               | Checked in full when they are written                                                                  | When written |
| 4     | WCAG 2.4.8, Level AAA, met for screen readers only                 | None: the visible marker was removed at Shivanshu's request (2026-09-28). Kept as a known limitation   | Not planned  |

{pending}: whether this plan is published in the statement itself at its re-date, which is a new version of a legal page and needs Shivanshu's yes.
