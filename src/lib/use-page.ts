import { usePathname } from "next/navigation";
import { ui } from "../content/ui";
import { localePath, splitLocale } from "./locale";

/**
 * The page in view, for a client component: its language, its path in
 * English, the address the visitor sees, and the interface's words in its
 * language. Every client component reads the path through this, so the /en a
 * prerendered English page is built at never leaks into a link (splitLocale).
 */
export function usePage() {
  const { locale, path } = splitLocale(usePathname() ?? "/");
  return { locale, path, href: localePath(path, locale), t: ui(locale) };
}
