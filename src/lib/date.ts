import { ui } from "../content/ui";
import type { Locale } from "./locale";

/** An ISO date as the site prints it: "27 September 2026"; in Arabic "27 سبتمبر 2026". */
export function formatDate(iso: string, locale: Locale = "en"): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(ui(locale).intl, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
