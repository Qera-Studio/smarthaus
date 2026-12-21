import { readFileSync } from "node:fs";
import { test, expect } from "./fixtures";

/**
 * The third-party notices (checklist 101, Legal System §16) are written by
 * `pnpm build` into public/, never committed (scripts/third-party-notices.mjs).
 * The site under test was built that way, so this is the file a visitor gets,
 * byte for byte. Desktop Chrome only: a file is the same on every device.
 */

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "Desktop Chrome", "a text file is the same on every device");
});

test("/third-party-notices.txt serves the notices the build wrote", async ({ request }) => {
  const res = await request.get("/third-party-notices.txt");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toMatch(/^text\/plain/);
  const written = readFileSync("public/third-party-notices.txt", "utf8");
  expect(written).toMatch(/^Third-party notices for smarthaus\.ae\n/);
  expect(await res.text()).toBe(written);
});
