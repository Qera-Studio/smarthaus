This file's draft text, with its drafting notes and counsel review points, was cut on 2026-12-22 and is at `git show 45dc6be4:docs/legal/privacy-policy-drafting.md`. The published wording is the `legal-privacy` document in Sanity; only the placeholder register is kept here.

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
  [x] Commercial Register Number, in the company details since 1.4.1 (Shivanshu,
      2026-12-21, checklist 177)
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
