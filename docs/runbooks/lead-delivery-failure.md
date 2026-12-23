# A lead did not arrive

The enquiry email is the system of record: there is no database. When a send fails the lead is **not stored anywhere**. The visitor sees the failed message with the WhatsApp link, so the lead may be on WhatsApp instead.

## How it shows

- A visitor says they sent the form and heard nothing, or the WhatsApp number receives "the form did not work".
- The Worker's logs (Cloudflare, Workers & Pages, `smarthaus`, Logs, or `pnpm exec wrangler tail`) carry `[contact] delivery failed`, followed by the error. The error carries Resend's own name for the failure, for example `monthly_quota_exceeded` or `validation_error`.
- `rate-limit binding failed` is Cloudflare's shared send limit not answering. Every form send is refused to WhatsApp while it lasts, by design (`rate-limit.md`): check Cloudflare's status page, and nothing in the code needs changing.
- `invalid_idempotent_request` or `concurrent_idempotent_requests` is a visitor pressing again within two minutes of the same enquiry, on another Worker instance, while Resend still holds the first under its key (`sendKey` in `actions.ts`). The first usually arrived: look in the inbox before treating the lead as lost.
- At start-up: `{"event":"config-invalid", ...}`, naming a missing variable.
- `{"event":"honeypot","form":"contact"}` means the hidden spam field came back filled, so the enquiry was dropped and the sender thanked. The line names the form (`contact`, `short`, `hero`, `visit` or `chat`) and nothing that was typed. A few are bots. Many, on days with few leads, mean something is filling the field in for real visitors, as Chrome's autofill did while it was called "company".

A refusal by the send limit (five per visitor per ten minutes) is not a delivery failure and is not logged as one. That visitor saw "Several enquiries have come from here" and can message on WhatsApp.

## Being told at once

Once the Worker has deployed and logged at least once, set up a Cloudflare Monitor: Alerts, Monitors, Create a Monitor, Threshold. Use the Workers Logs dataset, filtered to the `smarthaus` Worker at error level with a message containing `[contact] delivery failed`, `config-invalid` or `request-error` (a page that threw, so a visitor saw the error page). The metric is COUNT, greater than 0, over a 15-minute window. Send it by email to whoever answers for leads, with a repeat interval long enough that one outage sends one email. Preview the query before creating it. While you are there, search the first day's logs in the Query Builder for `event` equals `honeypot`: if the event lines come back as fields, they can be filtered by name; if not, they are still found by their text. A quota failure is a delivery failure, so this catches it too. Keep `wrangler.jsonc`'s observability unsampled (no `head_sampling_rate`), because sampling could drop the one line that matters.

## What to check, in order

1. **The secrets.** `RESEND_API_KEY`, `LEAD_EMAIL`, `LEAD_FROM_EMAIL` on the Worker: `pnpm exec wrangler secret list` names them, never their values. A missing one logs `config-invalid` at every start-up. Set it with `pnpm exec wrangler secret put`; it is live at once, with no redeploy.
2. **The Resend dashboard, Logs.** Each send attempt is listed with its status. A rejection says why.
3. **The quota.** The account ran out on 2026-09-26, when the e2e suite still sent real email. The suite now writes to a local sink and sends one real email per CI run (the `delivery` job), so CI cannot exhaust it again, but a plan limit can still be reached.
4. **The sending domain.** `LEAD_FROM_EMAIL` must be on a domain verified in Resend, with SPF and DKIM in DNS. An unverified domain is a `validation_error`.
5. **The mailbox.** A send Resend accepted and the mailbox never showed is a spam filter or a forwarding rule, not the site.

## After it is fixed

- Send one real enquiry from the production site and confirm it arrives.
- Ask whoever reads the WhatsApp number to check for messages from the outage window: those are the leads the form could not deliver.
- Record it in `docs/launch-gate/catch-log.md`.
