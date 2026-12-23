import { expectAccessible, expectNoHorizontalOverflow } from "./checks";
import { expect, test } from "./fixtures";
import { routesFrom, verdict } from "./live-site";

/**
 * The live site, every page its sitemap lists, read only: the checks every
 * route gets in the suite, against what visitors are served now, which an
 * editor's publish changes without a deploy. Run by
 * .github/workflows/production-check.yml, with E2E_LIVE set to the site's
 * address (playwright.config.ts), and by hand the same way.
 *
 * Nothing is written: no form is filled in, analytics calls are answered
 * here, and any other request that is not a read is refused and fails the run
 * (e2e/live-site.ts).
 */
test("@live every page in the sitemap loads whole and passes axe", async ({
  page,
  context,
  baseURL,
}) => {
  test.setTimeout(15 * 60_000);
  const refused: string[] = [];
  await context.route("**/*", (route) => {
    const request = route.request();
    const way = verdict(request.method(), request.url());
    if (way === "answer") return route.fulfill({ status: 204 });
    if (way === "send") return route.continue();
    if (way === "refuse") refused.push(`${request.method()} ${request.url()}`);
    return route.abort();
  });

  const routes = routesFrom(await (await page.request.get("/sitemap.xml")).text(), baseURL!);
  expect(routes.length, "pages in the sitemap").toBeGreaterThan(0);
  const failures: string[] = [];
  for (const url of routes) {
    await test.step(url, async () => {
      try {
        expect((await page.goto(url))?.status(), "status").toBe(200);
        await expect(page.locator("h1")).toHaveCount(1);
        const unnamed = await page
          .locator("img")
          .evaluateAll((imgs) =>
            imgs
              .filter((img) => !(img.getAttribute("alt") ?? "").trim())
              .map((img) => img.getAttribute("src") ?? "(no src)"),
          );
        expect(unnamed, "pictures with no alt text").toEqual([]);
        await expectNoHorizontalOverflow(page);
        await expectAccessible(page);
      } catch (error) {
        failures.push(`${url}: ${error instanceof Error ? error.message : String(error)}`);
      }
    });
  }
  expect(refused, "requests that are not reads").toEqual([]);
  expect(failures).toEqual([]);
});
