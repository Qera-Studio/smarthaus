import { VISIT_FIELDS, type VisitField, type VisitTime } from "../../../lib/visit-fields";

/**
 * The forms' state shape, NOT in actions.ts: a "use server" module may export
 * only async functions (see there), and INITIAL_STATE is a real object.
 */

/** Every field of the enquiry form, and of the site-visit form (/visit). */
const FIELDS = ["message", "interest", ...VISIT_FIELDS] as const;

export type FieldErrors = Partial<Record<"message" | "interest" | VisitField, string>>;

/**
 * What the visitor typed, echoed back to refill the form: raw strings, NOT the
 * parsed output, which an error does not have and which rewrites a phone to +971….
 */
export type SubmittedValues = FieldErrors;

export type ContactState =
  | { status: "idle" }
  /** Values echoed back for the confirmation copy; the email, day and time are a site visit's. */
  | {
      status: "ok";
      name: string;
      phone: string;
      email?: string | undefined;
      date?: string;
      time?: VisitTime;
    }
  /** `values` refills the form: an error must never cost the visitor their typing. */
  | { status: "invalid"; fieldErrors: FieldErrors; values: SubmittedValues }
  /** The send itself failed. Distinct from "invalid": nothing the user typed is wrong. */
  | {
      status: "failed";
      values: SubmittedValues;
      /** Set when the send was refused by the rate limit rather than failing. */
      reason?: "rate-limited";
    };

export const INITIAL_STATE: ContactState = { status: "idle" };

/**
 * Lift the raw strings out of a submission so a failed one can refill the form.
 * Only known fields are read, so nothing unexpected is echoed into the HTML.
 */
export function submittedValues(formData: FormData): SubmittedValues {
  const values: SubmittedValues = {};
  for (const field of FIELDS) {
    const value = formData.get(field);
    if (typeof value === "string" && value !== "") values[field] = value;
  }
  return values;
}
