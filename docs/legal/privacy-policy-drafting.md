<!--
ARCHIVED 2026-11-11. The published wording now lives in Sanity (the legalPage
documents), with its version and changelog there. This file is kept as the
drafting record: the regime assumption, the drafting notes and the placeholder
register, which counsel reviews alongside the published text. It is not
rendered and is no longer the source of truth for the wording.
-->

---

title: Privacy Policy
slug: privacy
version: 0.5.0-draft
status: DRAFT — NOT FOR PUBLICATION. Requires review by a UAE-admitted lawyer before launch.
effectiveDate: null # 1.0.0 is in effect by Shivanshu's confirmation of 2026-12-12, without counsel; production dates it the day it is published
lastUpdated: 2026-11-11
governingRegime: UAE Federal PDPL (Decree-Law 45/2021) — ASSUMED, see Drafting Notes
noindex: false
---

<!--
================================================================================
DRAFTING NOTES — REMOVE THIS BLOCK BEFORE PUBLICATION
================================================================================

STATUS: Draft. Qera Legal System §5 tags a privacy policy for a real business as
(co-counsel): Qera drafts, a qualified lawyer reviews before it is relied on.
This document has NOT had that review. Do not publish it.

REGIME ASSUMPTION (the single most important open item):
This policy is drafted against the UAE FEDERAL PDPL (Federal Decree-Law 45/2021).
That assumes Maple Technologies / Smarthaus is licensed on Dubai mainland or in a
non-financial free zone. IF THE ENTITY IS LICENSED IN DIFC OR ADGM, THIS POLICY IS
WRITTEN AGAINST THE WRONG LAW and needs substantive rework — DIFC (DP Law 5/2020,
as amended July 2025) carries a private right of action, a reversed burden of proof
on breach claims, mandatory documented adequacy assessments before cross-border
transfers, and fines to USD 50,000/violation. Legal System §3 makes this a
(counsel) determination tied to entity licensing. CONFIRM BEFORE PUBLICATION.

PDPL executive regulations: still not locatable on official UAE sources as of the
Legal System's September 2026 re-verification. Publication starts a 6-month
compliance clock. This policy aligns to PDPL principles now; re-verify on
publication and revisit §"Your rights" response windows at that point.

SCOPE CONFIRMED: UAE residents only. No EU/UK user base, so GDPR and ePrivacy do
not fire and no cookie-consent banner is required (Legal System §6 — do not
over-apply GDPR cookie law where it does not bind). If Smarthaus ever markets into
the EU/UK, this is out of qera-system's scope entirely → escalate for
jurisdiction-specific advice.

ACCURACY DISCIPLINE (Legal System §5, Anti-Patterns table):
A policy describing data flows the site does not have is a MISREPRESENTATION —
worse than no policy. §4 below is split into CURRENT and NOT YET ACTIVE. Each
"not yet active" processor must be moved into the live table IN THE SAME PR THAT
ADDS THE DEPENDENCY — same discipline AGENTS.md applies to the CSP. An
unactivated entry left in the live table is an inaccurate policy, and so is an
installed one left in the planned table.

INSTALLED AND LIVE: next, react, react-dom, zod, @vercel/analytics,
@vercel/speed-insights, resend, sanity, next-sanity.

STILL PLANNED: Turnstile.

0.5.0-draft (2026-11-11) moved Sanity into §4.1: the content studio is installed
and runs at /studio for our own editors. It receives nothing about visitors; it
holds the site's content and the sign-in details of the staff who edit it. Its
data region is open in the register. Counsel has not reviewed this.

0.4.1-draft (2026-11-04) brought the two drafts below together: the Resend region
from 0.2.1 and the analytics tools from 0.4.0. Nothing else changed.

0.4.0-draft (2026-11-04) moved Google Analytics 4 into §4.1: it runs only after an
accept, and only once NEXT_PUBLIC_GA_ID is set (src/lib/ga4.ts). Counsel has not
reviewed this.

0.3.0-draft (2026-11-04) moved Microsoft Clarity into §4.1: it runs without
cookies until a visitor chooses, with cookies on accept, and not at all on a
decline or an opt-out signal. Counsel has not reviewed this. It takes effect
only when NEXT_PUBLIC_CLARITY_ID is set (src/lib/clarity.ts).

0.2.1-draft (2026-11-04) corrected Resend's region to Tokyo, Japan, and named it
in §5.

0.2.0-draft (2026-09-26) corrected three statements the build contradicted:
Resend moved from §4.2 to §4.1 (it had delivered every enquiry since the
contact form shipped); the essential-cookie sentence no longer claims a cookie
rejects spam (the honeypot sets none, and the only cookie is the consent
record); and §3.1 no longer says unrequired fields are "marked optional" (the
form marks required ones) or that the phone number is optional (both forms
require it). Resend's sending region is a placeholder until the account's
region is confirmed.

PLACEHOLDERS: every [PLACEHOLDER: …] is collated in the final section. The policy
is not valid without a real controller identity and a monitored rights channel —
a rights channel you cannot receive on is a rights channel you cannot honour
(Legal System §7).

CLAIMS CONSTRAINT (CLAUDE.md): nothing here asserts certifications, standards
compliance, or a security posture Smarthaus cannot evidence today. Note the
absence of any "we are PDPL compliant" or "your data is secure/unbreachable"
sentence — Legal System bans warranting outcomes you cannot guarantee. The
security section deliberately describes PRACTICES, not GUARANTEES.
================================================================================
-->

# Privacy Policy

**Last updated:** [PLACEHOLDER: effective date — set on counsel sign-off]

Smarthaus is a smart home automation brand operating in Dubai, United Arab Emirates. This policy explains what personal information we collect when you use this website or enquire about our services, why we collect it, how long we keep it, who else sees it, and what you can ask us to do with it.

We have written this to be read, not to be impenetrable. If anything here is unclear, ask us and we will explain it.

---

## 1. Who is responsible for your information

Maple Technologies Security Systems LLC is the data controller for the information described in this policy. This means we decide what personal information is collected and why.

|                          |                                                                           |
| ------------------------ | ------------------------------------------------------------------------- |
| **Legal entity**         | Maple Technologies Security Systems LLC                                   |
| **Trading as**           | Smarthaus                                                                 |
| **Trade licence number** | 897839                                                                    |
| **SIRA licence number**  | SSP202210037219                                                           |
| **Licensing authority**  | Dubai, UAE                                                                |
| **Registered address**   | The Iridium, 2nd Floor, Office 225, Umm Suqeim St, Al Barsha First, Dubai |
| **Privacy contact**      | hello@smarthaus.ae                                                        |
| **General contact**      | hello@smarthaus.ae                                                        |

Smarthaus is a sub-brand of [PLACEHOLDER: confirm the exact corporate relationship — parent company name and whether the parent or the sub-brand is the contracting entity]. Where information is shared within the group, it is covered by section 4.

---

## 2. What this policy covers

This policy covers the Smarthaus website at smarthaus.ae and enquiries made through it.

It does **not** cover:

- Installed smart home systems in your property after handover. Devices and control apps supplied as part of an installation are operated by their manufacturers under their own terms and privacy policies. We will identify these in your project documentation.
- Third-party websites we link to.
- Your dealings with [PLACEHOLDER: parent company name] under any separate agreement.

---

## 3. What we collect, why, and on what basis

We collect two kinds of information: what you give us deliberately, and what is recorded automatically when any website is served to you.

### 3.1 Information you give us

When you submit an enquiry form on this site, we collect:

| What                                             | Why we need it                                                                     | Lawful basis                                                   |
| ------------------------------------------------ | ---------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Your name                                        | To address you properly and identify your enquiry                                  | Consent, and the performance of a contract or steps toward one |
| Email address                                    | To reply to your enquiry                                                           | Consent, and steps toward a contract                           |
| Phone number                                     | To call or message you about your enquiry. Every enquiry form requires it          | Consent, and steps toward a contract                           |
| Property location or area                        | To tell you whether we serve your area and to scope a site visit                   | Consent, and steps toward a contract                           |
| Project details you describe                     | To understand what you are asking for and prepare a useful response                | Consent, and steps toward a contract                           |
| Whether you are an owner, designer, or developer | To route your enquiry to the right person and respond in the right level of detail | Consent                                                        |

We ask for the minimum needed to respond usefully. The fields we need are marked required; leaving any other field blank does not stop us replying.

**We do not ask for and do not want:** your identity documents, passport or Emirates ID numbers, bank or card details, salary or financial information, or health information. Do not send these through the website. If a project later requires any such document, we will tell you how to provide it securely and why it is needed.

**If you contact us on WhatsApp,** using a link on this site opens a conversation in your own WhatsApp application with a message pre-filled for convenience. You choose whether to send it. That conversation is carried by WhatsApp under WhatsApp's own privacy policy — we receive the message content and your WhatsApp display name and number, as in any WhatsApp chat.

### 3.2 Information recorded automatically

Serving a web page necessarily involves your device telling our hosting provider where to send it. Our hosting provider records, in its server logs:

- your IP address
- the pages you requested and when
- your browser and operating system type (the user-agent string)
- the page that referred you, if any

We use this for security, fraud and abuse prevention, and to diagnose faults. The basis is our legitimate interest in keeping the site available and secure. These logs are held by our hosting provider under its own retention schedule (section 6).

### 3.3 Cookies and analytics

<!--
  Rewritten from consent-content-deck.md §7.1, in the same change that shipped
  the consent banner and preferences panel. The previous text stated there was
  no consent banner and called it "a deliberate design decision, not an
  omission" — accurate until the banner existed, a misrepresentation the moment
  it did. Legal System §5: an inaccurate policy is worse than none.

  THIS DEVIATES FROM §7.1 and is flagged for the pending counsel review.
  Clarity runs without cookies before any choice, by decision (Shivanshu, 2026-11-04),
  which §7.1 did not contemplate. Keep in step with src/app/privacy/page.tsx.
-->

**Essential cookies** keep the site working. There is one: it remembers your cookie choice. It is always active.

**Analytics cookies are off until you turn them on.** Google Analytics runs only if you accept analytics. It counts visits and shows which pages are read, and it is not used to advertise to you.

**We do measure how the site performs, without cookies.** Vercel Web Analytics and Speed Insights count page views and record how quickly pages load. They set no cookies, store nothing in your browser, and create no identifier that survives your visit, so there is nothing here for you to switch off. You are counted; you are not followed.

**Microsoft Clarity runs without cookies until you choose.** It records how pages are used, including scrolling, clicks and pointer movement, and can replay a session, so we can see where people get stuck. Without cookies it gives each page view its own identifier and does not connect one to the next. If you accept analytics, it uses cookies to follow a visit across pages. If you decline, or your browser sends a Do Not Track or Global Privacy Control signal, it does not run. **Anything you type into a form is masked and never recorded.**

We do not use advertising or remarketing cookies. There is no Meta Pixel, no ad-network tag, and no third-party chat widget on this site.

You can change your choice at any time from **Cookie preferences** in the footer of any page. Turning analytics off stops it immediately.

### 3.4 Children

This website and our services are directed at adults arranging work on property. We do not knowingly collect information from anyone under 18. If you believe a child has sent us personal information, contact us at the privacy address above and we will delete it.

<!-- COUNSEL REVIEW POINT: UAE Federal Decree-Law 26/2025 (Child Digital Safety)
     adds age-verification, parental-consent and no-behavioural-advertising
     obligations for minors, with full enforcement from January 2027. Legal System
     §3 tags this (counsel). Current assessment: the site does not target or
     knowingly reach minors and runs no behavioural advertising, so the
     substantive obligations are not expected to bite. Confirm with counsel and
     re-check before January 2027. -->

---

## 4. Who else sees your information

We do not sell your personal information. We do not share it for anyone else's marketing.

We use a small number of service providers who process information on our instructions. Each one is listed below — we would rather name them than describe them vaguely.

### 4.1 Currently in use

| Provider                                | What it does                                  | What it sees                                                                                | Where                                               |
| --------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Vercel Inc.                             | Hosts and serves this website                 | Server log data in section 3.2                                                              | [PLACEHOLDER: confirm deployment region]            |
| Resend                                  | Delivers each enquiry you send to our mailbox | Everything you submit in an enquiry form                                                    | Japan (Asia Pacific, Tokyo)                         |
| Vercel Web Analytics and Speed Insights | Aggregate page performance and visit counts   | Aggregated, non-identifying usage data. No cookies, and no identifier that survives a visit | [PLACEHOLDER: confirm deployment region]            |
| Google (Analytics 4)                    | Aggregate usage analytics                     | Pages viewed, approximate location from IP, device type and referrer                        | [PLACEHOLDER: confirm from Google documentation]    |
| Microsoft (Clarity)                     | Heatmaps and session replay                   | Scrolling, clicks, pointer movement and the pages viewed. Form input masked                 | [PLACEHOLDER: confirm from Microsoft documentation] |
| Sanity                                  | Stores and manages the website's content      | Nothing about you. The site's content, and the sign-in details of our own staff who edit it | [PLACEHOLDER: confirm Sanity data region]           |

<!-- ACCURACY GATE — Legal System §5 requires the policy to name every third party
     that receives data, and to describe only what the build actually does. The
     table above reflects package.json as of this draft: next, react, react-dom,
     zod, the two Vercel packages, resend, sanity and next-sanity. Nothing else that receives data
     is installed.

     MOVE A ROW FROM 4.2 TO 4.1 IN THE SAME PR THAT ADDS ITS DEPENDENCY.
     Each also needs: the new-tool intake gate (Legal System §16), a CSP update
     (AGENTS.md), and a processor/DPA position (Legal System §14). -->

### 4.2 Not yet active

The following are planned but **not currently operating on this site**. We list them for transparency about our direction. Each will move into the table above, and this policy will be updated and re-dated, before it begins processing anything.

| Provider             | Planned purpose                                                 | What it would see                            |
| -------------------- | --------------------------------------------------------------- | -------------------------------------------- |
| Cloudflare Turnstile | Spam protection on the enquiry form, if spam volume requires it | Technical signals about your browser session |

### 4.3 Others who may receive information

- **Within our group.** Your enquiry may be seen by colleagues at [PLACEHOLDER: parent company name] where they are handling it — for example an engineer scoping a site visit.
- **Installation and trade partners.** Where a project requires a specialist subcontractor, we share what that partner needs to do the work, and no more. We tell you who they are.
- **Professional advisers.** Our accountants, auditors and lawyers, where they need it to advise us.
- **Where the law requires it.** A court order, a regulator, or a lawful request from a UAE authority. We respond to lawful requests and no more than the request requires.
- **If the business is sold or restructured**, information may transfer to the acquiring entity. It would remain subject to a policy no less protective than this one.

---

## 5. Where your information goes

Smarthaus operates in the UAE. Some of our service providers are established outside the UAE, which means your information may be processed outside the country — for example by our hosting provider, by Resend, which delivers enquiries from Tokyo, Japan, and by Google and Microsoft, which run our analytics tools.

Where information leaves the UAE, we rely on the transfer routes the PDPL permits: transfer to a jurisdiction offering an adequate level of protection, or contractual safeguards binding the recipient to protect the information.

<!-- COUNSEL REVIEW POINT — this is a (counsel) item in Legal System §9, and it
     fires here without anyone deliberately "sending data abroad": choosing a
     hosting region IS a transfer decision (Appendix A makes exactly this point).
     Required before publication:
       1. Confirm the Vercel deployment region.
       2. Identify the correct PDPL transfer mechanism for that corridor, and the
          onward transfers by Vercel's own sub-processors.
       3. Record the basis in writing — Legal System §9 requires the hosting
          region choice to be documented against the transfer rules.
     If the entity turns out to be DIFC, a DOCUMENTED ADEQUACY ASSESSMENT is
     mandatory before transfer, not optional. Do not publish this section as a
     bare assertion until the mechanism is actually identified. -->

---

## 6. How long we keep it

We do not keep personal information indefinitely.

| Information                           | Retention                                                                                  | Why                                                                                                                                                          |
| ------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Enquiries that do not become projects | [PLACEHOLDER: proposed 24 months] from last contact                                        | Enquiries in this sector mature slowly — a villa renovation decision can take a year or more, and we would rather know we have spoken before than start cold |
| Enquiries that become projects        | For the life of the project and [PLACEHOLDER: proposed 7 years] after completion           | Warranty, as-built records, and statutory record-keeping                                                                                                     |
| Marketing list subscriptions          | Until you unsubscribe, then a minimal suppression record                                   | The suppression record is how we ensure we do not email you again after you ask us to stop                                                                   |
| Server logs                           | Per our hosting provider's schedule — [PLACEHOLDER: confirm Vercel's log retention period] | Security and fault diagnosis                                                                                                                                 |
| Your cookie choice                    | 12 months from the choice                                                                  | Proving what was consented to and when, and not asking you again inside that period                                                                          |
| Analytics data                        | Up to 14 months                                                                            | Year-on-year comparison, then deletion                                                                                                                       |
| Session recordings                    | Microsoft's own retention period — [PLACEHOLDER: confirm from Microsoft documentation]     | Diagnosing where pages fail                                                                                                                                  |
| Records we must keep by law           | For the period the relevant UAE law requires                                               | Where tax, accounting or other law requires retention, that obligation governs that specific record                                                          |

When a retention period ends, we delete the information or anonymise it so it can no longer identify you.

**On the conflict between deletion and retention:** if you ask us to delete your information but we are legally required to keep part of it — an invoice, for instance — we will delete what we can, keep only what the law requires, tell you which is which, and delete the remainder when that obligation ends.

<!-- COUNSEL REVIEW POINT: the retention periods above are PROPOSALS, not advice.
     Legal System §15 flags the tension directly — data protection says delete when
     the purpose ends, tax and company law say retain for years — and requires the
     retention schedule to state which governs, "or a deletion request will either
     be wrongly refused or wrongly honoured." Confirm the statutory periods for a
     UAE entity with the accountant, and the deletion scope with counsel.
     A published retention period is a commitment. Do not publish a number the
     business cannot actually operate. -->

---

## 7. Your rights

You have the following rights over your personal information. Exercising them is free, and we will not treat you differently for asking.

- **Ask what we hold.** Request a copy of the personal information we hold about you, and information about how we use it.
- **Correct it.** Have inaccurate or out-of-date information fixed.
- **Have it deleted.** Ask us to delete your information where we have no continuing lawful reason to keep it (see the note in section 6).
- **Withdraw consent.** Where we rely on your consent, withdraw it at any time. Withdrawing is as easy as giving it. We then stop that processing, though it does not undo processing already carried out lawfully.
- **Restrict or object.** Ask us to stop or limit a particular use of your information.
- **Ask for it in a portable form.** Receive the information you gave us in a structured, commonly used, machine-readable format.
- **Stop marketing.** Opt out of marketing at any time, by the unsubscribe link in any marketing email or by contacting us. We act on this promptly and permanently.

**How to exercise a right:** email hello@smarthaus.ae and tell us what you want. We will acknowledge your request and respond within [PLACEHOLDER: proposed 30 days] of receiving it. If a request is complex and needs longer, we will tell you why and when to expect our response.

**We will verify who you are first.** Before we hand over or delete personal information, we need to be reasonably satisfied you are the person the information is about — otherwise a request channel becomes a way to obtain someone else's data. We will ask you to confirm details we already hold, and we will not ask for more identification than the request requires.

**If you are unhappy with how we have handled your information,** tell us first — most problems are faster to fix directly. Contact hello@smarthaus.ae, and we will investigate and respond. If you remain dissatisfied, you may complain to the UAE Data Office.

<!-- COUNSEL REVIEW POINT: the 30-day response window is a proposal drawn from
     common practice, NOT from the published federal PDPL executive regulations —
     which, as of the Legal System's September 2026 re-verification, are still not
     locatable on official UAE sources. Legal System §7 requires meeting "the
     regime's timeframe" and marks it (verify currency). Confirm the statutory
     window with counsel; re-check when the executive regulations publish, as that
     starts a 6-month compliance clock. Also confirm the correct complaint route
     and the precise regulator name to cite. -->

---

## 8. How we protect your information

We take practical measures to protect the information we hold:

- The website is served over HTTPS, so information you submit is encrypted in transit.
- Access to enquiry information is limited to the people who need it to do their work, and is removed when someone leaves or changes role.
- Accounts on the systems we use are protected by strong, unique credentials and multi-factor authentication where the system supports it.
- We keep the number of systems holding your information deliberately small, and we ask what a new tool would see before we adopt it.
- We collect less than we could. The information we never collect is the information that cannot be exposed.

**What we will not claim:** no organisation can promise that information transmitted over the internet is completely secure, and we do not make that promise. What we commit to is taking reasonable measures, keeping them under review, and telling you honestly if something goes wrong.

**If a breach occurs** that is likely to harm you, we will notify the UAE Data Office and affected individuals as the law requires, tell you what happened and what information was involved, and tell you what we are doing about it.

<!-- Legal System §1 owns the LEGAL requirement; the Security System owns the
     TECHNICAL controls — this section must not drift into restating Security's
     content. Every claim above is a described practice, deliberately free of
     "secure", "fully compliant" and "unbreachable" per the Anti-Patterns table.
     BEFORE PUBLICATION: confirm each bullet is actually true operationally.
     A security claim the business does not meet is a misrepresentation.
     Breach readiness also needs (Legal System §8): a NAMED decision owner plus a
     named backup, in writing, before any incident — and confirmation of the UAE
     notification trigger and clock for the applicable regime. -->

---

## 9. Marketing

We will only send you marketing about Smarthaus if you ask us to, or if you have enquired about our services and we think a small amount of relevant follow-up is useful to you. Either way:

- Every marketing email has a working unsubscribe link.
- Unsubscribing takes effect promptly and permanently.
- We do not buy, rent, or scrape marketing lists. If you are hearing from us, it is because you contacted us or subscribed.
- Replying to an enquiry is not marketing, and you cannot unsubscribe from us answering your question.

---

## 10. Automated decision-making

We do not make decisions about you by automated means. Every enquiry is read and answered by a person. Nothing on this site scores, ranks, or profiles you.

---

## 11. Changes to this policy

We will update this policy when our practices change or the law requires it. The version and date are at the top.

Where a change materially affects how we handle information we already hold about you, we will tell you directly rather than relying on you noticing an updated page.

<!-- Legal System §5 requires the policy to be versioned and dated, with users
     notified of material changes. The frontmatter carries version and date —
     keep them accurate; a stale policy is a direct, quantifiable risk, and is the
     single most commonly reported compliance failure in the Legal System's own
     assessment. Annual review minimum, per the Maintenance Schedule. -->

---

## 12. Contact

|                                 |                                                                           |
| ------------------------------- | ------------------------------------------------------------------------- |
| **Privacy and data protection** | hello@smarthaus.ae                                                        |
| **General enquiries**           | hello@smarthaus.ae                                                        |
| **Post**                        | The Iridium, 2nd Floor, Office 225, Umm Suqeim St, Al Barsha First, Dubai |

---

<!--
================================================================================
PLACEHOLDER REGISTER — clear every row before publication
================================================================================

IDENTITY
  [x] Registered legal entity name — Maple Technologies Security Systems LLC, which
      contracts; Smarthaus is its trading name (Shivanshu, 2026-12-12)
  [x] Trade licence number — 897839
  [x] SIRA licence number — SSP202210037219, not in this page's company details
      since 2026-12-20 (Shivanshu, checklist 177)
  [ ] Commercial Register Number, to go in the company details (checklist 177)
  [ ] Licensing authority — THIS ALSO SETTLES THE REGIME QUESTION (federal vs DIFC/ADGM)
  [x] Registered address — The Iridium, 2nd Floor, Office 225, Umm Suqeim St,
      Al Barsha First, Dubai (confirmed 2026-09-26 against the trade licence)
  [x] Exact corporate relationship to the parent company — a trading name, not a
      separate company (Shivanshu, 2026-12-12)

REGULATED SECTOR — NEW, TRIGGERED BY THE SIRA LICENCE
  A SIRA licence means Smarthaus is regulated by Dubai's Security Industry
  Regulatory Agency for security systems work (CCTV, access control, alarms).
  Legal System §0 makes the regulated-sector check a (counsel) item, and says
  sector rules stack ON TOP OF privacy law. Consequences to work through with
  counsel before publication:
  [ ] Do SIRA rules impose obligations on CCTV/surveillance footage that this
      policy must describe? Footage of identifiable people is personal data, and
      §2 of this policy currently disclaims post-handover systems entirely —
      confirm that disclaimer is accurate for SIRA-regulated installations
  [ ] Does SIRA require specific consumer-facing disclosures or a published
      licence number?
  [ ] Federal PDPL §3 notes sectoral carve-outs exist — confirm none applies
  [ ] Confirm whether SIRA imposes its own incident/breach reporting duty,
      separate from and possibly tighter than the PDPL clock (§8)

CHANNELS (a rights channel must exist and be monitored — Legal System §7)
  [ ] privacy@ inbox — created, monitored, owner named
  [ ] hello@ inbox
  [x] Effective date — 1.0.0 in effect on Shivanshu's confirmation, without
      counsel (Shivanshu, 2026-12-12); production is dated the day the 2.1.0 merge publishes it

RETENTION (confirm with accountant + counsel; these are proposals)
  [x] Non-converting enquiries — 24 months from last contact (Shivanshu, 2026-12-12)
  [x] Project records — 7 years after completion (Shivanshu, 2026-12-12)
  [x] Vercel server log retention period — runtime logs 1 hour on Hobby, 1 day on
      Pro, 30 days with Observability Plus (vercel.com/docs/logs/runtime, read
      2026-12-12). Vercel publishes no period for its own fraud and abuse logs
  [x] Cloudflare server log retention period: 7 days for Workers Logs, up to 31
      days for the zone's Security Analytics and Security Events samples, which
      hold the IP address (Cloudflare's docs, read 2026-12-19; policy 1.2.1)
  [ ] Statutory retention periods for a UAE entity

MARKETING
  [x] Only to someone who asks for it: an enquiry is not asking (1.3.0). Approved by
      Shivanshu on 2026-12-20, knowing it stops offers and news to people who only
      enquired, and not a follow-up on their own enquiry or quote. The rest of 1.3.0
      was approved with it. One line was corrected afterwards, as fact: the forms
      mark their optional fields, not their required ones (checklist 163)

LAWFUL BASIS
  [x] Enquiries: steps toward a contract, taken at the person's request (1.3.0,
      2026-12-20, when the form's tick boxes went, checklist 172). The PDPL's
      Article 4 lists it among the cases that need no consent, read on two sites
      that reproduce or summarise the law, since the official portal refuses
      automated reading: docs.modulos.ai (its text) and dlapiperdataprotection.com
  [ ] Server logs: OPEN. Until 1.3.0 the policy named a legitimate interest, which
      Article 4's list does not include on either site, so it now gives the reason
      and no basis. Which of the law's cases fits is for counsel

TRANSFERS
  [ ] Which route the PDPL permits each transfer relies on. OPEN, and the policy
      names none since 1.2.1 (2026-12-19). Until then it claimed an adequate
      jurisdiction or contractual safeguards, and neither could be shown: no UAE
      list of adequate countries was found (2026-12-19), and no provider's terms
      name the PDPL (docs/legal/tool-intake.md, "Transfer terms"). The law's
      other routes, express consent and what a contract with the visitor needs
      among them, are a legal position nobody has taken. Settles the two
      corridor rows below with it
  [x] Vercel deployment region — functions in iad1, Washington, D.C. (project
      settings, read 2026-12-12); pages are served from Vercel's edge
  [ ] PDPL transfer mechanism for that corridor, documented in writing
  [ ] Vercel sub-processor list reviewed for onward transfers
  [ ] Resend sending region — Tokyo, Japan, confirmed by Shivanshu on 2026-11-04
      (it was first reported as US East, Virginia)
  [ ] PDPL transfer mechanism for the UAE to Japan corridor, for Resend
  [ ] Resend sub-processor list reviewed for onward transfers
  [x] Sanity data region — Google Cloud, Belgium primary, the US also listed
      (sanity.io/third-party-sub-processors, dated 2026-01-19, read 2026-12-12).
      No per-project choice is published
  [ ] Sanity sub-processor list reviewed for onward transfers

RIGHTS
  [x] Response window — 30 days (Shivanshu, 2026-12-12); the PDPL sets none itself and its
      executive regulations are unpublished
  [ ] Correct regulator name and complaint route

VERIFICATION BEFORE PUBLICATION
  [ ] Regime confirmed: federal PDPL vs DIFC vs ADGM  ← blocks everything else
  [ ] Every security bullet in §8 confirmed true operationally
  [ ] §4.1 matches package.json exactly on the day of publication
  [ ] Breach decision owner + backup named in writing (Legal System §8)
  [ ] Records of processing written for this client (Legal System §1)
  [x] Reviewed and signed off by a UAE-admitted lawyer — waived: Shivanshu
      confirmed every value and the publication himself (Shivanshu, 2026-12-12). The rows still
      open here stay open after publication, by the same decision
  [ ] Remove all drafting-note comment blocks
================================================================================
-->
