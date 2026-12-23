/**
 * @jest-environment node
 */
import { ui } from "@/content/ui";
import { HONEYPOT_FIELD } from "@/lib/contact-fields";
import { LOCALES } from "@/lib/locale";

/**
 * What a browser or a password manager knows how to fill in, by a field's name
 * or its label, in both languages. Chrome fills a field it knows whether or
 * not it can be seen, and whatever its autocomplete says: a trap named
 * "company" took the company out of a saved address, and the enquiry with it.
 */
const FILLED_IN =
  /name|first|last|mail|phone|tel|mobile|company|business|organi[sz]ation|firm|title|job|address|street|building|unit|apartment|city|town|area|region|state|province|emirate|country|zip|post|code|url|web|site|link|birth|date|age|gender|user|login|pass|card|account|شركة|مؤسسة|منشأة|اسم|بريد|هاتف|جوال|عنوان|شارع|مبنى|مدينة|منطقة|إمارة|دولة|بلد|رمز|موقع|تاريخ|مستخدم|مرور|بطاقة/i;

/** What a bot that looks for a trap looks for. */
const A_TRAP = /honey|pot|trap|hp|bot|spam|captcha/i;

describe("the forms' honeypot", () => {
  it("has a name no browser fills in, and none that says what it is", () => {
    expect(HONEYPOT_FIELD).not.toMatch(FILLED_IN);
    expect(HONEYPOT_FIELD).not.toMatch(A_TRAP);
  });

  it.each(LOCALES)("has a label no browser fills in, in %s", (locale) => {
    expect(ui(locale).form.leaveEmpty).not.toMatch(FILLED_IN);
    expect(ui(locale).form.leaveEmpty).not.toMatch(A_TRAP);
  });

  it("would fail on the names that were filled in", () => {
    for (const known of ["company", "Company", "website", "الشركة", "الموقع الإلكتروني"])
      expect(known).toMatch(FILLED_IN);
  });
});
