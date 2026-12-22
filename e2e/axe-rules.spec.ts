import { expectAccessible, SWITCHED_ON } from "./checks";
import { expect, test } from "./fixtures";

/**
 * The rules expectAccessible switches on beyond axe's defaults, and label in name, each shown
 * to fail a page that breaks it, so a page that passes them is proved, not assumed (gaps 26
 * and 73). One page each, built here, in Desktop Chrome: the rules are the same on every device.
 */
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "Desktop Chrome", "axe's rules are the same on every device");
});

const page = (body: string) =>
  `<!doctype html><html lang="en"><head><title>Axe rules</title></head><body><main><h1>Axe rules</h1>${body}</main></body></html>`;

const BROKEN: Record<(typeof SWITCHED_ON)[number] | "label-content-name-mismatch", string> = {
  // Two 16px buttons side by side: under 24px, and too close for the spacing exception.
  "target-size": `<div style="display:flex"><button style="inline-size:16px;block-size:16px;padding:0;border:0">a</button><button style="inline-size:16px;block-size:16px;padding:0;border:0">b</button></div>`,
  "duplicate-id": `<p id="twice">One</p><p id="twice">Two</p>`,
  "duplicate-id-active": `<a id="twice" href="/a">One</a> <a id="twice" href="/b">Two</a>`,
  "label-content-name-mismatch": `<button aria-label="Close the panel">Open</button>`,
};

for (const [rule, body] of Object.entries(BROKEN)) {
  test(`expectAccessible fails a page that breaks ${rule}`, async ({ page: tab }) => {
    await tab.setContent(page(body));
    await expect(expectAccessible(tab)).rejects.toThrow(rule);
  });
}

test("expectAccessible passes the same page with none of them broken", async ({ page: tab }) => {
  await tab.setContent(
    page(
      `<div style="display:flex;gap:8px"><button style="inline-size:24px;block-size:24px">a</button><button style="inline-size:24px;block-size:24px">b</button></div><p id="once">One</p><button aria-label="Open the panel">Open</button>`,
    ),
  );
  await expectAccessible(tab);
});
