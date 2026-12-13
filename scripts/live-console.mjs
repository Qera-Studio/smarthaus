#!/usr/bin/env node
// The live half of the clean console (2.1.0, section 9): e2e holds every
// route on CI's build, which has no analytics ids, so Clarity's and Google's
// tags never run there. This opens every page in the sitemap on the live site
// with analytics accepted, in Chromium and WebKit, and fails on any console
// line, page error or failed load that e2e/console.ts does not allow.
//
// The tags load and run, but nothing they collect leaves the machine: their
// collection calls, and Vercel's own analytics, are answered here with an
// empty 204, so no visit is recorded. No form is ever filled in or sent.
//
// Usage (after every production deploy, docs/runbooks/deploy-and-rollback.md):
//   node scripts/live-console.mjs [base URL, default https://smarthaus.ae]

/** The calls that would record a visit. */
export const COLLECT =
  /google-analytics\.com\/g\/collect|analytics\.google\.com\/g\/collect|\.clarity\.ms\/collect|\/\/c\.bing\.com\/|\/_vercel\/(insights|speed-insights)\//;

/** Every page the sitemap lists, both languages, at `base`. */
export function routesFrom(xml, base) {
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>|href="([^"]+)"/g)].map((m) => m[1] ?? m[2]);
  return [...new Set(urls.map((url) => new URL(new URL(url).pathname, base).href))];
}

async function main() {
  const base = process.argv[2] ?? "https://smarthaus.ae";
  // Node strips the types from e2e/console.ts, which imports nothing.
  const { expected, ownPreloads, said } = await import("../e2e/console.ts");
  const { chromium, webkit, devices } = await import("@playwright/test");
  const routes = routesFrom(await (await fetch(new URL("/sitemap.xml", base))).text(), base);
  let failures = 0;

  for (const [name, type, device] of [
    ["Chromium", chromium, devices["Desktop Chrome"]],
    ["WebKit", webkit, devices["iPhone 15"]],
  ]) {
    const browser = await type.launch();
    const context = await browser.newContext(device);
    await context.route(COLLECT, (route) => route.fulfill({ status: 204 }));

    // Accept analytics once, as a visitor does, on the first page.
    const first = await context.newPage();
    await first.goto(base);
    await first.getByRole("button", { name: "Accept analytics", exact: true }).click();
    await first.close();

    for (const route of routes) {
      const page = await context.newPage();
      const heard = [];
      page.on("console", (m) => heard.push({ text: m.text(), url: m.location().url ?? "" }));
      page.on("pageerror", (error) => heard.push({ text: error.message, url: "" }));
      page.on("requestfailed", (request) =>
        heard.push({ text: `failed: ${request.failure()?.errorText}`, url: request.url() }),
      );
      const response = await page.goto(route, { waitUntil: "load" });
      const own = ownPreloads((await response?.text()) ?? "");
      // Preload warnings come a few seconds after load.
      await page.waitForTimeout(4_000);
      const left = heard.filter((line) => !expected(line, new Set(), [], own));
      console.log(`${name} ${left.length ? "FAIL" : "ok  "} ${route}`);
      for (const line of left) console.log(`    ${said(line)}`);
      failures += left.length;
      await page.close();
    }
    await browser.close();
  }
  console.log(failures ? `FAIL: ${failures} console lines` : "PASS: the console is clean");
  process.exit(failures ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 2;
  });
}
