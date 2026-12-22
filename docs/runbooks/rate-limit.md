# The shared rate limit

Security System §11 puts a ceiling on every public endpoint. Enquiry sends, from all three forms, have two:

1. **In code, per isolate** (`src/lib/rate-limit.ts`, `enquiryLimiter`): five sends per address, refilling over ten minutes. Each Worker isolate keeps its own buckets, so several warm isolates allow several times that.
2. **Shared, at Cloudflare** (`FORM_LIMIT` in `wrangler.jsonc`, read by `sharedLimitAllows`): ten sends a minute per address at each Cloudflare location, counted across every isolate there. It is asked only about a send the first limit allowed, and a refusal from either answers the visitor the same way ("rate-limited"), with what they typed handed back.

Nothing is set by hand: the binding deploys with the Worker. Off the Worker (`next dev`, and `next start` under e2e) there is no binding, and the first limit stands alone. If Cloudflare's counter errors, the send is refused (Security System §18: a limiter that cannot count does not allow): the visitor gets the plain failure with what they typed and the WhatsApp link, and the Worker logs `[contact] delivery failed` with `rate-limit binding failed`, which the lead-delivery Monitor emails (`lead-delivery-failure.md`).

**Why a binding and not a WAF rule** (2026-12-14). The Free plan's one rate-limiting rule matches on the path alone, with no method, and counts over ten seconds ([availability table](https://developers.cloudflare.com/waf/rate-limiting-rules/)). A rule on `/` or `/contact` would count every page view as a send, and UAE carriers put many visitors behind one address. The binding counts only real sends.

The other public routes keep their own limits in code: `/api/csp-report` (a per-address limiter, a 16KB cap and a schema check), `/api/draft-mode/enable` (thirty a minute per address, since each call costs a lookup at Sanity), and the chat's. The two webhooks, `/api/revalidate` and `/api/whatsapp`, have their sender's signature as their only gate and no limit per address: Sanity and Meta send everyone's webhooks from the same addresses, so a limit would let anyone with their own webhook pointed here use up ours.

Until 2.1.0, the shared limit was a Vercel Firewall rule (twenty POSTs a minute per address outside `/api/`; `docs/launch-gate/catch-log.md`, 2026-11-21).

## AI crawlers: the edge must agree with robots.txt

`robots.txt` allows every crawler, AI training crawlers included (`src/app/robots.ts`, decided 2026-09-28). An edge that blocks what robots.txt allows is a config that lies: answer engines are refused and no SEO tool shows it. The zone settings in checklist item 10 keep the edge out of the way:

- **AI Crawl Control:** blocking off, and the managed robots.txt off (ours is served as written).
- **Bot Fight Mode off.** It sets `__cf_bm` on every visitor, and turns on JavaScript Detections, which then set `cf_clearance` on every visitor too.
- **No challenge rule or challenge action in normal operation:** a challenge sets `cf_clearance`. Under Attack mode only during an incident, and only once the privacy policy names `cf_clearance`; Challenge Passage stays at its 30-minute default, the figure the policy states.
- **Email Address Obfuscation and Rocket Loader off.** Each rewrites the HTML and adds a script of Cloudflare's under `/cdn-cgi/`, served from our own address, which the cutover's smoke test looks for (`deploy-and-rollback.md`, step 7).
- **Web Analytics off.** Cloudflare turns it on for Free zones and injects its own beacon, which neither the CSP nor the policy allows. Clarity and GA4 are the site's analytics.

After any change under **Security**, check that no rule or bot setting blocks AI crawlers, search crawlers or Googlebot.

## What the limits key on

`cf-connecting-ip` first. Cloudflare sets it from the connection and overwrites any a visitor sends. Cloudflare only appends to `x-forwarded-for`, so its first hop is whatever the visitor wrote; the code reads it only where `cf-connecting-ip` is missing, which on Cloudflare is never.

The e2e suite relies on that fallback: its server is `next start` on loopback, with no Cloudflare in front, so each test presents its own `x-forwarded-for` (`e2e/fixtures.ts`).

## Checking it works

Unit tests hold every part: the binding's name and numbers (`scripts/__tests__/cloudflare-config.test.ts`), the refusal at the action (`src/app/[lang]/contact/__tests__/delivery.test.ts`), and the symbol OpenNext keeps the bindings under (`src/lib/__tests__/rate-limit.test.ts`, which fails on an upgrade that moves it). There is no live check: reaching the limit means sending real enquiries.
