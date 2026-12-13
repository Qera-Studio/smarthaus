import { test, expect } from "./fixtures";

/**
 * The homepage's care section. Its packages' title stood alone in a left
 * column until 2026-12-12; the lead-in now takes that column and the packages
 * sit on the right under their own title.
 */

test("from lg, the lead-in takes the left half and the packages the right", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "The columns stack on a phone.");
  await page.goto("/");
  const section = page.locator("section[aria-labelledby='care']");
  await section.scrollIntoViewIfNeeded();
  const box = (await section.boundingBox())!;
  const lead = (await section.getByRole("heading", { level: 2 }).boundingBox())!;
  const title = (await section.getByRole("heading", { level: 3 }).first().boundingBox())!;
  const packages = (await section.getByRole("list").boundingBox())!;
  const middle = box.x + box.width / 2;
  expect(lead.x + lead.width).toBeLessThanOrEqual(middle);
  expect(title.x).toBeGreaterThanOrEqual(middle);
  expect(packages.x).toBeGreaterThanOrEqual(middle);
  expect(packages.y).toBeGreaterThan(title.y + title.height - 1);
  // The two columns share a top line.
  expect(Math.abs(title.y - lead.y)).toBeLessThan(lead.height);
});
