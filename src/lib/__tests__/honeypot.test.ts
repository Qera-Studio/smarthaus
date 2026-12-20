import { HONEYPOT_FIELD, HONEYPOT_LABEL } from "../contact-fields";

// A filled honeypot is answered as a bot, and nothing is sent. A browser's
// autofill fills hidden fields too, by their name and label and whatever their
// autocomplete says, so neither may be a word it keeps a value for.
describe("the honeypot's name and label", () => {
  const KNOWN =
    /name|company|organi[sz]ation|business|title|e-?mail|phone|mobile|tel|fax|address|street|city|town|area|state|region|post|zip|country|web|site|url|birth|sex|gender|language|user|pass|card|message|comment/i;

  it.each([
    ["name", HONEYPOT_FIELD],
    ["label", HONEYPOT_LABEL],
  ])("gives no browser a %s it has a value for", (_, words) => {
    expect(words).toMatch(/\w/);
    expect(words).not.toMatch(KNOWN);
  });

  it("does not name itself a trap, which a bot would skip", () => {
    expect(HONEYPOT_FIELD).not.toMatch(/honey|hp|trap|bot|spam/i);
  });
});
