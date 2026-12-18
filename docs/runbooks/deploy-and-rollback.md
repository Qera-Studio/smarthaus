# Deploy and roll back

Production is a Cloudflare Worker (2.1.0 onward; `wrangler.jsonc`, `open-next.config.ts`), built and deployed from `main` by `.github/workflows/deploy.yml`. `latest` is staging, and `main` is updated from it by pull request.

**Never deploy from a laptop.** OpenNext copies every `.env` file into the Worker, `.env.local`'s secrets included. `pnpm cf:deploy` runs `scripts/worker-env-guard.mjs` first, which refuses such a build, and only CI, which holds no `.env` file, runs the deploy. `pnpm cf:preview` runs a build locally as `DEPLOY_ENV=local`, so nothing local reaches IndexNow.

## The first deploy (the cutover, checklist 43)

Once checklist 8 to 11 are done: the account, the zone on Cloudflare with its nameservers switched, the zone settings, and `wrangler` signed in on this Mac. Before the nameservers are switched, run `bash scripts/dns-import-check.sh <one of Cloudflare's assigned nameservers>`: it compares Cloudflare's copy of the zone with Etisalat's, and exit 0, "All records match", means the switch is safe.

1. **The two stores the Worker binds**, once: `pnpm exec wrangler r2 bucket create smarthaus-cache` and `pnpm exec wrangler d1 create smarthaus-tags`. If wrangler offers to write the binding into `wrangler.jsonc`, decline: it is there, by name. The deploy fills the cache and creates the tag table itself.
2. **GitHub**, in Settings, Secrets and variables, Actions: the secret `CLOUDFLARE_API_TOKEN` (a token from the "Edit Cloudflare Workers" template, plus D1 Edit), and the variables `CLOUDFLARE_ACCOUNT_ID`, `NEXT_PUBLIC_GA_ID` and `NEXT_PUBLIC_CLARITY_ID`. The deploy job runs only once `CLOUDFLARE_ACCOUNT_ID` is set.
3. **Deploy.** First cut Vercel's link to the repo, `vercel git disconnect` in the project (`vercel git connect` undoes it). Left linked, Vercel builds `main` too: while the production policy names Vercel the build fails, and once it names Cloudflare Vercel serves 2.1.0 under a policy naming another host until step 6 moves the domain. Unlinked, Vercel keeps serving 2.0.0 until then. Then the push of the merge into `main` runs the deploy, or Actions, deploy, Run workflow, on `main`. The Worker answers at its `workers.dev` address.
4. **Secrets**, from this Mac, piped so no value is printed or written to a file: `RESEND_API_KEY`, `LEAD_EMAIL`, `LEAD_FROM_EMAIL`, `SANITY_REVALIDATE_SECRET` and `SANITY_API_TOKEN`, each as `grep '^NAME=' .env.local | cut -d= -f2- | pnpm exec wrangler secret put NAME`. Each goes live at once, as a new version. `ANTHROPIC_API_KEY` stays unset while the chat is off. `SANITY_REVALIDATE_SECRET` must be the value the Sanity webhook signs with; the webhook's address, `https://smarthaus.ae/api/revalidate`, does not change.
5. **Check the `workers.dev` address:** the pages, a 404, `/pricing` redirecting to `/packages`, `/studio`, and the response headers: the pages' (CSP, HSTS), a chunk's and a `/hero` picture's from `public/_headers`, and `/_next/image`'s Cache-Control and nosniff from `worker.js` (checklist 84; CI's `workers` job checks the same on each pull request). The HTML must come compressed: `curl -s -D - -o /dev/null -H 'accept-encoding: br, gzip' https://<host>/` shows `content-encoding` br or gzip, for `/` and `/ar` (checklist 85). Watch the logs while doing it (below). Then drill a rollback here, before step 6 (checklist 63): deploy N, deploy N+1, `pnpm exec wrangler rollback` to N, and confirm N answers. An untested rollback is a NO-GO.
6. **Point smarthaus.ae at the Worker:** add `"routes": [{ "pattern": "smarthaus.ae", "custom_domain": true }]` to `wrangler.jsonc` by pull request, and update the test that says no route is claimed. In the zone, a Redirect Rule sends `www.smarthaus.ae` to `https://smarthaus.ae` with a 308, keeping the path and query, as Vercel does today. In the same pull request, `"workers_dev": false` and `"preview_urls": false`: the zone's rules do not cover the `workers.dev` address, and `preview_urls` keeps its old setting when it is left out. Not before this step, since step 5 uses `workers.dev`. Once it is deployed, the `workers.dev` address no longer answers with the site.
7. **Then** Deploy's steps 3 to 5 below, and the smoke test (checklist 44). On smarthaus.ae, also:
   - The HTML comes compressed, as in step 5, now on the production host.
   - A resized picture is kept at the edge: request one `/_next/image` address twice, and the second answers without the first's wait. The edge cache does nothing on `workers.dev`, so this is its first real check.
   - No Cloudflare feature touches an ordinary visitor. Both of these print nothing; any output means a cookie or a script the privacy policy does not name, so turn the feature off before the policy goes out:

     ```sh
     curl -sD - -o /tmp/sh.html https://smarthaus.ae/ | grep -iE '^set-cookie: *(cf_|__cf)'
     grep -o 'cdn-cgi/[a-z/-]*' /tmp/sh.html | sort -u
     ```

## Deploy

1. Merge the work's pull request into `latest`. The ruleset requires every CI check green and the branch up to date, so there is nothing to run by hand. The `workers` job builds the Worker and checks it answers.
2. Open a pull request from `latest` into `main`, wait for the same checks, and merge it. The deploy workflow builds the Worker from `main` and deploys it.
3. Run the Kill List (`qera-system/gates/launch-gate.md`) against the production URL, as `docs/launch-gate/kill-list.md` sets out for this site, and add the run to its record.
4. Watch the logs for ten minutes: the Cloudflare dashboard, Workers & Pages, `smarthaus`, **Logs** (kept 7 days), or `pnpm exec wrangler tail` on a signed-in machine. Three lines matter:
   - `{"event":"config-invalid", ...}` at start-up means a setting is missing. It names the setting, never the value. Set it with `wrangler secret put` (a secret) or in the deploy workflow (a public build setting, which needs a new deploy).
   - `[contact] delivery failed` means a lead did not arrive. See `lead-delivery-failure.md`.
   - `{"event":"rate-limit-binding", ...}` means Cloudflare's shared limit errored and sends fell back to the in-memory one (`rate-limit.md`).
5. Run `node scripts/live-console.mjs`. It opens every page in the sitemap on smarthaus.ae, in Chromium and WebKit, with analytics accepted, and fails on any console line, page error or failed load that `e2e/console.ts` does not allow. Clarity's and Google's tags run, but their collection calls are answered locally, so no visit is recorded, and no form is sent. A line it prints is a finding: fix it at its cause, or allow it in `e2e/console.ts` with its reason. Trusted Types reports show here too, which is how the report-only policy is read before it is enforced (`docs/launch-gate/accepted-risks.md`).

## Hotfix

For a fault on production that cannot wait for the work in progress. Done once this way, on 2026-11-30 (PRs #75 and #76).

1. Branch `hotfix/<what>` from `origin/main`, fix it, and open a pull request straight into `main`. The same required checks run.
2. Merge it, and the deploy workflow deploys it. Then steps 3 to 5 of Deploy.
3. Open a pull request from `main` into `latest` and merge it once green, so staging carries the fix.
4. Delete the hotfix branch with `gh pr close --delete-branch` or the API: `git push --delete` runs the pre-push hook.

A required check that fails as a flake is put to Shivanshu before any re-run.

## Roll back

Rolling back is for when production is broken now. Fix forward when it can wait for a normal pull request.

1. The Cloudflare dashboard, Workers & Pages, `smarthaus`, **Deployments**. Find the last version that worked and choose **Rollback**, or run `pnpm exec wrangler rollback <version-id>` on a signed-in machine. It switches traffic to that version without a build, in seconds.
2. Check the site, then the enquiry form: send one real enquiry and confirm it reaches the lead mailbox.
3. Fix the fault on a branch and merge through `latest` and `main` as normal; that deploy replaces the rolled-back version.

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
