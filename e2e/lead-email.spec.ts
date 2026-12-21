import { test, expect, type Page } from "./fixtures";
import { expectHydrated, withConsentDecided } from "./checks";
import { LEGAL } from "../sanity/seed/legal";
import { line, mailFor, sentMail, uniqueAddress, uniqueName } from "./mail";

/**
 * The email a lead produces, read back from the e2e mail sink: what reaches
 * the inbox, which is the system of record for every enquiry. Each test names
 * its lead uniquely, because every worker and device writes to one sink.
 */

const contactForm = (page: Page) => page.locator("main");

const USE =
  "Use these details to answer this enquiry only. The visitor was not asked about marketing, so send none.";

async function sendFullForm(page: Page, name: string) {
  await page.goto("/contact");
  const form = contactForm(page);
  await form.getByLabel("Name").fill(name);
  await form.getByLabel("Phone").fill("054 375 5150");
  await form.getByLabel("Email").fill("lead@example.com");
  await form.getByLabel("What are you looking for?").selectOption("Smart home for my villa");
  await page.getByRole("button", { name: "Send your message" }).click();
  await expect(page.getByRole("status")).toBeVisible();
}

test.describe("the full contact form's email", () => {
  test("is addressed with the lead's name, and replies go to the lead", async ({ page }) => {
    const name = uniqueName("Nadia");
    await sendFullForm(page, name);
    const mail = await sentMail(name);
    expect(mail.subject).toBe(`New enquiry — ${name}`);
    expect(mail.replyTo).toBe("lead@example.com");
    expect(line(mail, "Name")).toBe(name);
  });

  test("carries the phone in the canonical +971 form, whatever was typed", async ({ page }) => {
    const name = uniqueName("Ravi");
    await sendFullForm(page, name);
    expect(line(await sentMail(name), "Phone")).toBe("+971543755150");
  });

  // No box to tick since 2026-12-20 (Shivanshu), so no answer to record: the
  // email tells whoever reads it what the details may be used for instead.
  test("says what the details may be used for, and records no tick", async ({ page }) => {
    const name = uniqueName("Aditya");
    await sendFullForm(page, name);
    const mail = await sentMail(name);
    expect(mail.text).toContain(USE);
    expect(line(mail, "Contact about this enquiry")).toBeUndefined();
    expect(line(mail, "Marketing")).toBeUndefined();
  });

  test("records the interest the visitor chose", async ({ page }) => {
    const name = uniqueName("Sana");
    await sendFullForm(page, name);
    expect(line(await sentMail(name), "Interest")).toBe("Smart home for my villa");
  });

  test("names the privacy policy at the time, and when", async ({ page }) => {
    const name = uniqueName("James");
    const before = Date.now();
    await sendFullForm(page, name);
    const mail = await sentMail(name);
    expect(line(mail, "Privacy policy at the time")).toBe(LEGAL.privacy.version);
    const sentAt = Date.parse(line(mail, "Sent at")!);
    expect(sentAt).toBeGreaterThanOrEqual(before - 1000);
    expect(sentAt).toBeLessThanOrEqual(Date.now() + 1000);
  });

  test("has no address to reply to when none was given", async ({ page }) => {
    const name = uniqueName("Phone only");
    await page.goto("/contact");
    const form = contactForm(page);
    await form.getByLabel("Name").fill(name);
    await form.getByLabel("Phone").fill("0543755150");
    await form.getByLabel("What are you looking for?").selectOption("Smart home for my villa");
    await page.getByRole("button", { name: "Send your message" }).click();
    await expect(page.getByRole("status")).toBeVisible();
    const mail = await sentMail(name);
    expect(mail.text).toContain(USE);
    expect(line(mail, "Email")).toBe("not given");
    expect(mail.replyTo).toBeUndefined();
  });

  test("is written once per submission", async ({ page }) => {
    const name = uniqueName("Once");
    await sendFullForm(page, name);
    await sentMail(name);
    expect(await mailFor(name)).toHaveLength(1);
  });

  test("is never written when validation fails", async ({ page }) => {
    const name = uniqueName("Invalid");
    await page.goto("/contact");
    const form = contactForm(page);
    await form.getByLabel("Name").fill(name);
    await form.getByLabel("Phone").fill("12345");
    await page.getByRole("button", { name: "Send your message" }).click();
    await expect(form.getByRole("alert").first()).toBeVisible();
    expect(await mailFor(name)).toEqual([]);
  });
});

test.describe("the homepage email field's email", () => {
  test("says the same of the details, and names no interest", async ({ page }) => {
    const address = uniqueAddress("Hero lead");
    await withConsentDecided(page);
    await page.goto("/");
    await expectHydrated(page);
    const hero = page.locator("section[data-hero]");
    await hero.getByRole("textbox", { name: "Email" }).fill(address);
    await hero.getByRole("button", { name: "Book a site visit" }).click();
    await expect(hero.getByRole("status")).toBeVisible();
    const mail = await sentMail(address);
    expect(mail.text).toContain(USE);
    expect(line(mail, "Interest")).toBe("not given");
  });
});
