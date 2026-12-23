import type { Ui } from "../content/ui";
import { normalisePhone, UAE_PHONE } from "./phone";
import { canVisitOn } from "./visit-dates";
import type { VisitField, VisitValues } from "./visit-fields";

export type VisitErrors = Partial<Record<VisitField, string>>;

/**
 * What is wrong with a phone number or an email as typed, said as the field is
 * left (Shivanshu, 2026-12-23), on every form; never that it is missing, which
 * waits for Next or Send. The server checks again, by contact-schema.ts.
 */
export function badlyTyped(
  name: "phone" | "email",
  value: string,
  e: Ui["formErrors"],
): string | undefined {
  if (name === "phone") {
    const phone = normalisePhone(value);
    return phone === "" || UAE_PHONE.test(phone) ? undefined : e.phoneInvalid;
  }
  const email = value.trim();
  // A dot in the domain with a character either side; written so the domain
  // takes one path through, where `[^\s@]+\.[^\s@]+` tried every dot.
  return email === "" || /^[^\s@]+@[^\s@][^\s@.]*\.[^\s@]+$/.test(email)
    ? undefined
    : e.emailInvalid;
}

/**
 * What the browser checks as a visitor presses Next, so a step is put right
 * while it is still in front of them. The server checks everything again by
 * its own schema, which is the one that counts (contact-schema.ts); the words
 * are the same ones, so the two never say a thing two ways.
 */
export function checkVisit(
  fields: readonly VisitField[],
  values: VisitValues,
  now: Date,
  e: Ui["formErrors"],
): VisitErrors {
  const phone = normalisePhone(values.phone);
  const email = values.email.trim();
  const found: VisitErrors = {
    ...(values.name.trim() === "" && { name: e.visitNameMissing }),
    // One of the two is enough to answer somebody on, whichever it is.
    ...(phone === "" && email === "" && { phone: e.reachMissing }),
    ...(badlyTyped("phone", values.phone, e) && { phone: e.phoneInvalid }),
    ...(badlyTyped("email", values.email, e) && { email: e.emailInvalid }),
    ...(values.community.trim() === "" && { community: e.communityMissing }),
    ...(values.unit.trim() === "" && { unit: e.unitMissing }),
    ...(values.street.trim() === "" && { street: e.streetMissing }),
    ...(!canVisitOn(values.date, now) && {
      date: values.date === "" ? e.dateMissing : e.dateInvalid,
    }),
  };
  return Object.fromEntries(
    Object.entries(found).filter(([f]) => fields.includes(f as VisitField)),
  );
}
