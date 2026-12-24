# Deploy and roll back

Production is a Cloudflare Worker (2.1.0 onward; `wrangler.jsonc`, `open-next.config.ts`), built and deployed from `main` by `.github/workflows/deploy.yml`. Every change reaches `main` by pull request from a short-lived branch.

**Never deploy from a laptop.** OpenNext copies every `.env` file into the Worker, `.env.local`'s secrets included. `pnpm cf:deploy` runs `scripts/worker-env-guard.mjs` first, which refuses such a build, and only CI, which holds no `.env` file, runs the deploy. `pnpm cf:preview` runs a build locally as `DEPLOY_ENV=local`, so nothing local reaches IndexNow.

## The first deploy (the cutover, checklist 43)

Once checklist 8 to 11 are done: the account, the zone on Cloudflare with its nameservers switched, the zone settings, and `wrangler` signed in on this Mac. Flood protection's setup (below) goes in with checklist 8. Before the nameservers are switched, run `bash scripts/dns-import-check.sh <one of Cloudflare's assigned nameservers>`: it compares Cloudflare's copy of the zone with Etisalat's, and exit 0, "All records match", means the switch is safe.

**Switch the nameservers at least 8 hours before step 6.** Etisalat's own NS records carry a lifetime of 28,800 seconds (read 2026-12-21; the .ae registry's carry 3,600), so for that long some resolvers still ask Etisalat. Both zones hold the same records, so nothing breaks in between. If the domain moves inside those 8 hours, some visitors stay on Vercel's 2.0.0, and Sanity's webhook may refresh the wrong site.

**Choose the account's `workers.dev` name first,** by opening Workers & Pages in the dashboard once. The deploy runs on GitHub, where wrangler cannot ask for it, and on an account without one it stops.

**The production writes go in four groups** (checklist 41; what is in each is in `docs/updates/2.1.0.md`, "Before anything else"). Each is one transaction, pinned to the revisions it read, after a backup and a dry run that reads with the signed-in user's token: without a token an open draft cannot be seen. Never `scripts/arabic-to-production.mjs` alone, whose draft check has no token.

1. **Before:** what 2.0.0 does not read and the build needs, and the Arabic of every field whose English is already final. Any time before the merge into `main`.
2. **Legal:** the three legal pages, the consent copy and the footer's legal links. Minutes before that merge, since the deploy's build fails until the policy names Cloudflare. The live site then shows that policy while Vercel still serves it, for about an hour: two builds, the rollback drill and step 6's pull request. Open that pull request straight after the merge, so its checks run during steps 4 and 5. The privacy policy and the terms are dated the day of this write.
3. **With the deploy:** every other change and the new articles. Only once smarthaus.ae answers from the Worker (step 6), so 2.0.0 never shows 2.1.0's words or links.
4. **After:** takes out what only 2.0.0 reads. Only once nobody would go back to Vercel, since 2.0.0 needs those fields.

The steps:

1. **The two stores the Worker binds**, once: `pnpm exec wrangler r2 bucket create smarthaus-cache` and `pnpm exec wrangler d1 create smarthaus-tags`. If wrangler offers to write the binding into `wrangler.jsonc`, decline: it is there, by name. The deploy fills the cache and creates the tag table itself.
2. **GitHub**, in Settings, Secrets and variables, Actions: the secret `CLOUDFLARE_API_TOKEN` (a token from the "Edit Cloudflare Workers" template, plus D1 Edit), and the variables `CLOUDFLARE_ACCOUNT_ID`, `NEXT_PUBLIC_GA_ID` and `NEXT_PUBLIC_CLARITY_ID`. The deploy job runs only once `CLOUDFLARE_ACCOUNT_ID` is set.
3. **Deploy.** First cut Vercel's link to the repo, `vercel git disconnect` in the project (`vercel git connect` undoes it). Left linked, Vercel builds `main` too: while the production policy names Vercel the build fails, and once it names Cloudflare Vercel serves 2.1.0 under a policy naming another host until step 6 moves the domain. Unlinked, Vercel keeps serving 2.0.0 until then. Then the push of the merge into `main` runs the deploy, or Actions, deploy, Run workflow, on `main`. The Worker answers at its `workers.dev` address.
4. **Secrets**, from this Mac, piped so no value is printed or written to a file: `RESEND_API_KEY`, `LEAD_EMAIL`, `LEAD_FROM_EMAIL`, `SANITY_REVALIDATE_SECRET` and `SANITY_API_TOKEN`, each as `grep '^NAME=' .env.local | cut -d= -f2- | pnpm exec wrangler secret put NAME`. Each goes live at once, as a new version. `ANTHROPIC_API_KEY` stays unset while the chat is off. `SANITY_REVALIDATE_SECRET` must be the value the Sanity webhook signs with; the webhook's address, `https://smarthaus.ae/api/revalidate`, does not change.
5. **Check the `workers.dev` address:** the pages, a 404, `/pricing` redirecting to `/packages`, `/studio/` and a route under it such as `/studio/structure`, both with the Studio's CSP and `X-Robots-Tag: noindex` from `public/_headers` (checklist 264: the second comes through `worker.js`, so it proves the assets give their headers to the Worker's fetch too), and the response headers: the pages' (CSP, HSTS), a chunk's and a `/hero` picture's from `public/_headers`, and `/_next/image`'s Cache-Control and nosniff from `worker.js` (checklist 84; CI's `workers` job checks the same on each pull request). The HTML must come compressed: `curl -s -D - -o /dev/null -H 'accept-encoding: br, gzip' https://<host>/` shows `content-encoding` br or gzip, for `/` and `/ar` (checklist 85). Watch the logs while doing it (below). Then drill a rollback here, before step 6 (checklist 63): deploy N, deploy N+1, `pnpm exec wrangler rollback` to N, and confirm N answers. An untested rollback is a NO-GO.
6. **Point smarthaus.ae at the Worker,** at least 8 hours after the nameservers were switched, and only once the zone's certificate for smarthaus.ae is Active (SSL/TLS, Edge Certificates): the site sends HSTS, so a visitor cannot click past a certificate error. Add `"routes": [{ "pattern": "smarthaus.ae", "custom_domain": true }]` to `wrangler.jsonc` by pull request, and update the test that says no route is claimed. The deploy replaces the apex record itself. In the zone, first switch the `www` record to Proxied: a rule never runs on a record that is DNS only, and `www` would then stop answering the day the Vercel project is deleted. Then a Redirect Rule sends `www.smarthaus.ae` to `https://smarthaus.ae` with a 308, keeping the path and query, as Vercel does today. In the same pull request, `"workers_dev": false` and `"preview_urls": false`: the zone's rules do not cover the `workers.dev` address, and `preview_urls` keeps its old setting when it is left out. Not before this step, since step 5 uses `workers.dev`. Once it is deployed, the `workers.dev` address no longer answers with the site. Once it answers, open the Studio's Presentation tool and confirm a draft shows: entering a preview through the Worker, with its eight-hour stamp, is the one path no test reaches.
7. **Then** the third group of production writes, above, once smarthaus.ae answers with `server: cloudflare`. For the first minutes Sanity's webhook may still reach Vercel, so check that the Worker shows the new words, and publish once more if it does not. Then Deploy's steps 3 to 5 below, and the smoke test (checklist 44). On smarthaus.ae, also:
   - The HTML comes compressed, as in step 5, now on the production host.
   - A resized picture is kept at the edge: request one `/_next/image` address twice, and the second answers without the first's wait. The edge cache does nothing on `workers.dev`, so this is its first real check.
   - No Cloudflare feature touches an ordinary visitor. Both of these print nothing; any output means a cookie or a script the privacy policy does not name, so turn the feature off before the policy goes out:

     ```sh
     curl -sD - -o /tmp/sh.html https://smarthaus.ae/ | grep -iE '^set-cookie: *(cf_|__cf)'
     grep -o 'cdn-cgi/[a-z/-]*' /tmp/sh.html | sort -u
     ```

8. **Harden the zone,** once smarthaus.ae answers from the Worker. Each is one setting in the dashboard:
   - **HTTPS.** SSL/TLS, Edge Certificates: Always Use HTTPS on, and Minimum TLS Version 1.2. Not 1.3, which turns away older phones and some crawlers.
   - **HSTS.** SSL/TLS, Edge Certificates: HTTP Strict Transport Security off; the Worker sends its own (`next.config.ts`). After the move, `curl -sI https://smarthaus.ae/ | grep -i strict-transport` must show the Worker's value, never `max-age=0`.
   - **DNSSEC.** DNS, Settings: enable DNSSEC, which shows the DS record. Add that DS record at the registrar, and wait for Cloudflare to show DNSSEC as active. **If the domain ever moves off Cloudflare, take the DS record out at the registrar first:** a DS left there after the move makes every lookup fail, and the domain, the site and its email go down.
   - **CAA.** DNS, Records: `smarthaus.ae CAA 0 issue "letsencrypt.org"`. Cloudflare adds the records for its own certificate authorities by itself. Never add `issuewild ";"`: it forbids every wildcard certificate, Cloudflare's own edge certificate included.
   - **DMARC.** Email, DMARC Management lists who sends as smarthaus.ae. Only once it shows Google and Resend as the only senders, both passing, change `p=none` to `p=quarantine` in the `_dmarc` record, keeping its report addresses. While anything else sends, `quarantine` puts its mail in spam.
   - **`workers.dev` and preview addresses off.** Step 6's `"workers_dev": false` and `"preview_urls": false` did this; confirm under Workers & Pages, the Worker, Settings, Domains & Routes, that both are off and the `workers.dev` address no longer serves the site.
   - **AI crawlers allowed, as robots.txt says** (AGENTS.md, "Metadata, structured data and crawlers"). Security, Settings: Block AI bots off, AI Labyrinth off, and the managed robots.txt off, so Cloudflare adds nothing to ours. Then check a real crawler gets through: Security, Analytics, filtered to verified bots, shows their requests answered 200, and Security, Events, filtered the same way, shows none blocked or challenged.

## Flood protection (checklist 100)

Every page, RSC prefetch and `/_next/image` request runs the Worker; files served from assets do not. The Workers spending limit is set to Block, and Cloudflare reads it as usage above the $5 fee ("excludes the monthly subscription fee"), so a month can reach $12; the limit is kept at that reading, the safer one for uptime, since a Block takes the site offline (checklist 8, settled 2026-12-18).

- Included: 10M requests and 30M CPU-ms a month; then $0.30 per extra million requests and $0.02 per extra million CPU-ms. A $7 limit on usage is reached at about 21M requests at 10ms CPU each, or about 12M at 30ms.
- Once reached, Worker routes answer error 1103 until the next billing period: **every page is offline**. Static assets stay up, and blocked requests are not billed.
- A request blocked at the zone never reaches the Worker, so the zone is the defence.

Nothing here is applied before the cutover, and nothing without Shivanshu's word: these are its steps, written down.

### At setup (with checklist 8)

1. **The alert email.** Spend limits email at 80% and 100% of the limit. A limit created in the dashboard has no recipient by default; add one from the CLI (`notification_email`). Without it nobody hears until pages answer 1103.
2. **The rate-limiting rule** (Security, WAF, Rate limiting rules; the Free plan has one rule, counts per IP over 10 seconds, blocks for 10 seconds, and its expression takes only Path and Verified Bot, with no regex):
   - Expression: `not cf.bot_management.verified_bot`, so verified crawlers are never counted.
   - 150 requests per 10 seconds per IP; action Block for 10 seconds.
   - **No path exclusions, on purpose.** A request for a file that does not exist falls through to the Worker. A rule that excluded `/_next/static/` or file extensions would let a flood of made-up `/_next/static/x` or `/x.jpg` requests through uncounted, each rendering a 404 on the Worker.
   - Counting static files only uses up a visitor's allowance: 150 covers a first page view (30 or more static files plus 30 to 40 Worker requests) about twice over.
   - If the builder will not save `not`: a custom rule (Free has five) with action Skip, option "All rate limiting rules", for verified bots. Custom rules run before rate limiting, and a Skip there bypasses it.
   - What it does and does not do: an attacker pacing just under 150 per 10 seconds gets about 15 requests a second from one IP, which reaches the limit in about 16 days at 10ms CPU, about 9 at 30ms. The rule makes an attack slow and visible; the 80% alert is what catches it.
   - After the cutover, read the Worker's median CPU time and redo the sums. Cloudflare's always-on DDoS protection handles large floods by itself.
   - This rule is the zone's flood guard. The enquiry forms' own limit is the Worker's binding (`rate-limit.md`), since a Free rule cannot tell a send from a page view.
3. **Challenge Passage** (zone Security settings): 30 minutes, the figure the privacy policy states for `cf_clearance`. If one changes, the other changes with it.
4. **Confirm on the day** (the docs do not say): the expression saves as written on Free, and Security, Traffic Sequence shows the WAF and rate limiting before Workers.

The `workers.dev` address is outside the zone's rules until step 6 of the first deploy turns it off.

### During a flood (in this order)

1. **Find the source:** Security, Events, and the Worker's metrics: top IPs, countries, user agents.
2. **Delete the Logpush job**, if one is set up (checklist 127): Analytics & Logs, then Logpush, in Cloudflare. Disconnecting in Clarity does not stop it. Logpush is billed by use, and the Workers spending limit does not cap it, so a flood sends every request's log line on and bills for it.
3. **Narrow block:** a custom rule blocking those IPs, that network or that user agent. It sets no cookie and touches nobody else.
4. **Under Attack mode** (zone Overview, Quick Actions), only when the flood is too spread out to block.
   - Every visitor gets a JavaScript check, decided "within five seconds"; analytics are skewed while it is on. Cloudflare: "Only use Under Attack mode when a website is under a DDoS attack."
   - The docs do not say whether verified crawlers pass, so assume Google, Bing and AI crawlers are challenged too. Turn it off as soon as traffic is normal: hours, never days.
   - It sets the `cf_clearance` cookie. Use it only once the privacy policy and the consent panel name that cookie, which happens in the merge-day publish (checklists 41 and 43). Until then the rate-limit rule and the narrow block in step 3 are the only levers. Bot Fight Mode stays off in every case: it sets `__cf_bm` on every visitor, all the time.
5. **If the limit has already blocked the Worker:** stop the flood with 3 or 4 first. Then, in Billing, Spend Management, raise the Workers limit above the current spend, or turn it off; the docs say changes "can take a few minutes to apply". Raising it mid-flood only spends the new headroom. Put it back afterwards.

Record it in `docs/launch-gate/catch-log.md`: the date, the source, what stopped it and what it cost. Set up Logpush again only once the flood is over.

### Images: never the paid plan

`next/image` resizes through Cloudflare Images, which is outside the Workers spending limit (that covers Workers and Durable Objects only).

- On Images' free allowance, 5,000 unique transformations a month, new ones past that fail with error 9422 and are never charged. A unique transformation is a source picture plus its parameters; format and quality do not count. The site needs about 2,000 to 3,500 (some 137 pictures in `public/` plus Sanity's, times about 15 allowed widths).
- **Never subscribe to Images' paid plan:** the same flood would then bill $0.50 per 1,000 with no cap.
- Worst case on the free allowance: a flood cycling through every allowed width of every Sanity asset uses up the 5,000, and new sizes fail until the month ends.

## Deploy

1. Open the work's pull request from its branch into `main`. The ruleset requires every CI check green and the branch up to date, so there is nothing to run by hand. The `workers` job builds the Worker and checks it answers.
2. Merge it once green; its branch is deleted on merge. The deploy workflow builds the Worker from `main` and deploys it.
3. Run the Kill List (`qera-system/gates/launch-gate.md`) against the production URL, as `docs/launch-gate/kill-list.md` sets out for this site, and add the run to its record.
4. Watch the logs for ten minutes: the Cloudflare dashboard, Workers & Pages, `smarthaus`, **Logs** (kept 7 days), or `pnpm exec wrangler tail` on a signed-in machine. Three lines matter:
   - `{"event":"config-invalid", ...}` at start-up means a setting is missing. It names the setting, never the value. Set it with `wrangler secret put` (a secret) or in the deploy workflow (a public build setting, which needs a new deploy).
   - `[contact] delivery failed` means a lead did not arrive. See `lead-delivery-failure.md`.
   - `[contact] delivery failed` with `rate-limit binding failed` means Cloudflare's shared limit errored and form sends are being refused to WhatsApp until it answers (`rate-limit.md`).
5. Run `node scripts/live-console.mjs`. It opens every page in the sitemap on smarthaus.ae, in Chromium and WebKit, with analytics accepted, and fails on any console line, page error or failed load that `e2e/console.ts` does not allow. Clarity's and Google's tags run, but their collection calls are answered locally, so no visit is recorded, and any request that is not a read is refused and fails the run. The same pass, followed by every page's status, heading, alt text, width and axe (`e2e/live.spec.ts`), runs every six hours from `.github/workflows/production-check.yml`, since an editor's publish changes the site without a deploy; by hand, `E2E_LIVE=https://smarthaus.ae pnpm exec playwright test --project "live Desktop Chrome" --project "live iPhone 17"`. A line it prints is a finding: fix it at its cause, or allow it in `e2e/console.ts` with its reason. Trusted Types reports show here too, which is how the report-only policy is read before it is enforced (`docs/launch-gate/accepted-risks.md`).

## Hotfix

For a fault on production that cannot wait for the work in progress. Done once this way, on 2026-11-30 (PRs #75 and #76).

1. Branch `hotfix/<what>` from `origin/main`, fix it, and open a pull request straight into `main`. The same required checks run.
2. Merge it, and the deploy workflow deploys it. Then steps 3 to 5 of Deploy.
3. Delete the hotfix branch with `gh pr close --delete-branch` or the API: `git push --delete` runs the pre-push hook.

A required check that fails as a flake is put to Shivanshu before any re-run.

## Roll back

Rolling back is for when production is broken now. Fix forward when it can wait for a normal pull request.

1. The Cloudflare dashboard, Workers & Pages, `smarthaus`, **Deployments**. Find the last version that worked and choose **Rollback**, or run `pnpm exec wrangler rollback <version-id>` on a signed-in machine. It switches traffic to that version without a build, in seconds.
2. Check the site, then the enquiry form: send one real enquiry and confirm it reaches the lead mailbox.
3. Fix the fault on a branch and merge it into `main` as normal; that deploy replaces the rolled-back version.

Record what happened in `docs/launch-gate/catch-log.md`: the date, what broke, which version was restored, and what fixed it.

Not yet drilled on Cloudflare (the Vercel drill was 2026-11-20): it is drilled once on `workers.dev` during the first deploy, before the domain moves (step 5 above, checklist 63).

## What a rollback does not undo

- **Content.** It lives in Sanity, not in the build. Restore it from a backup (below).
- **Secrets.** They are set apart from the code. If the fault was a secret, set it again.
- **Emails already sent.** Leads that arrived stay in the mailbox.
- **Consent records.** They live in each visitor's cookie. A rollback to a build with an older `CONSENT_VERSION` re-asks everyone who agreed to the newer one; see `consent-version-bump.md`.

## Taking a picture down

For a privacy or rights complaint about a picture on the site. Resized pictures are kept in Cloudflare's edge cache (checklist 84): a Sanity picture as immutable, a `public/` one for a day.

1. Remove it at its source: delete it in the Studio (its document, then the asset), or remove the file from `public/` by pull request.
2. In the Cloudflare dashboard, the zone, **Caching**, **Configuration**: **Purge Everything**. A purge by URL does not reach it, since the cache key carries the format (`f`) as well as the address. Pages and pictures are made again on their next visit.

## Restore the content from a backup

Backups are exports of the production dataset, kept outside the repo in `../smarthaus-backups/`. Run it on Node 24, the version `engines` in `package.json` pins.

1. **Back up first**, and before every production write: `sh scripts/backup-sanity.sh`, which writes `../smarthaus-backups/sanity-production-<date and time>.tar.gz`, drafts included. A nightly copy of the published documents and their files is also kept for 30 days as the `sanity-production` artifact of `.github/workflows/backup.yml` (Actions, backup): its `data.ndjson` is the raw export, asset records included, and `files/` holds each asset's file by its CDN name. Restore from the hand-taken tarball when there is one; the nightly copy is for when there is not, and has never been restored in a drill.
2. **Restore:** `pnpm exec sanity dataset import ../smarthaus-backups/<file>.tar.gz production --replace`. Only on Shivanshu's yes. It puts every document the backup holds back to its backed-up version and leaves any document created since then alone: an import never deletes.
3. **Check:** every document in the backup's `data.ndjson` matches the dataset once its `_rev`, `_createdAt` and `_updatedAt` are set aside, and its `_sanityAsset` strings are read as the asset references they become. For pictures, each backup file is the original (its SHA-1 is the asset id), but Sanity's CDN serves JPEGs re-encoded, so compare the CDN's bytes with another dataset's CDN bytes, never with the backup file.

Tested on 2026-11-20: the backup of 2026-11-19 restored into `ci`, with all 26 documents identical and all 50 pictures served exactly as production serves them; `ci` was re-seeded after it.
