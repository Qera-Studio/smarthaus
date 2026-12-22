# Deleting what is past its time

The privacy policy, section 6, says how long each kind of personal information is kept, and that when the time is up it is deleted or anonymised (Legal System §1, retention limits and deletion). Most of it goes by itself. This runbook is the part that needs a person, and the yearly check that the rest still goes. The periods are the policy's alone: when one changes there, the searches below change with it, and no number is kept here.

Nothing found or deleted is written in this repo. Each run is recorded in the private breach and ownership sheet (its link is in `docs/updates/2.1.0.md`, section 12): the date, who ran it, and how many threads and chats were deleted. A request from one person to delete their data now is [Requests from people about their data](rights-requests.md).

## Every month: the mailbox and WhatsApp

In the first week of the month. Every enquiry lands in the lead mailbox, and a chat that leads somewhere is kept in WhatsApp as an enquiry, so both are swept.

**The privacy mailbox reader, in the lead mailbox:**

1. **The day an enquiry becomes a project,** give its thread the label `Project`. Projects are kept for the policy's project period, in the project's own records, and the sweep leaves them alone.
2. **Search** for threads with nothing newer than the policy's period for enquiries that did not become projects: Gmail's `older_than:` in months, with `-label:Project`. The period runs from the last contact, so a thread with a newer message in it is not past its time.
3. **Delete** what the search finds, then delete it forever from Trash. Google then completes the deletion within its own period (`docs/legal/tool-intake.md`, Google Workspace).
4. **Record** the run in the private sheet.

**Each team member who answers on WhatsApp, on their own phone, and whoever holds the business number:** delete the chats whose last message is older than the same period, unless the enquiry became a project. Tell the mailbox reader the count, for the record.

## Every year: what goes by itself

**The technical lead,** in January. Each row below deletes on its own; the check is that it still does, and still within the policy's period. A provider whose period has moved past the policy's is a change to the policy, with Shivanshu's yes, or a change of setting.

| The policy's row               | Where it is held                   | What deletes it                                                                                                                                 | The yearly check                                                                                   |
| ------------------------------ | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Enquiries                      | Resend's copy of each email sent   | Resend's own period, which depends on the account's plan (`docs/legal/tool-intake.md`, Resend). Which applies here is not recorded: **unknown** | Re-read Resend's page and the plan against the policy                                              |
| Server logs                    | Cloudflare                         | Cloudflare's own periods for the Worker's log and the security sample                                                                           | Re-read Cloudflare's pages (the intake's sources)                                                  |
| Your cookie choice             | The visitor's browser              | The cookie's own expiry, and a check in the code that a moved clock cannot outlive (`CONSENT_MAX_AGE_DAYS` in `src/lib/consent.ts`)             | The constant matches the policy                                                                    |
| The cf_clearance cookie        | The visitor's browser              | Cloudflare sets and expires it                                                                                                                  | Re-read Cloudflare's page                                                                          |
| Analytics data                 | Google Analytics                   | Its data retention setting, set to match on 2026-11-21 (the intake's to-do list)                                                                | Admin, Data collection and modification, Data retention: still the setting that matches the policy |
| Session recordings             | Microsoft Clarity                  | Microsoft's own periods                                                                                                                         | Re-read Clarity's data retention page                                                              |
| Chats in the chat box          | Upstash, only while the chat is on | The expiry the code gives every chat (`TTL` in `src/lib/chat.ts`)                                                                               | The constant matches the policy. The copy kept in WhatsApp is swept monthly, above                 |
| Marketing list subscriptions   | None: no list is in use            | Not applicable                                                                                                                                  | If a list starts, its unsubscribe and suppression record join this runbook in the same change      |
| Enquiries that became projects | The project's own records          | Whoever keeps them, at the end of the policy's project period                                                                                   | The decision owner asks them, and records the answer in the private sheet                          |
| Records the law keeps          | Where the law requires             | That law's own period                                                                                                                           | The decision owner, with counsel where needed                                                      |

Anthropic keeps what it reads while the chat is on for its own period (`docs/legal/tool-intake.md`, Anthropic), which the policy's section 6 does not name yet; that is the owner's call. Sanity holds nothing about visitors.
