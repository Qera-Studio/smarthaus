import { lang } from "next/root-params";
import { DEFAULT_LOCALE, isLocale, type Locale } from "./locale";

/**
 * The language of the page being rendered, from its /ar or the absence of it.
 * Server Components only: a route handler or a server action is not inside a
 * page and Next throws, so those name their locale themselves.
 */
export async function requestLocale(): Promise<Locale> {
  const value = await lang();
  return isLocale(value) ? value : DEFAULT_LOCALE;
}
