"use client";

import { localePath } from "../../lib/locale";
import { usePage } from "../../lib/use-page";

/**
 * This page in the other language (2.1.0): an English page offers العربية, an
 * Arabic one English, each named in its own language and marked so a screen
 * reader says it in that language (WCAG 3.1.2). A plain link, not next/link:
 * the other language is another root layout, a full load either way, and the
 * link works without JavaScript. Nothing switches by the browser's language
 * (docs/project-guide.md, 3.2.5 Change on Request); a visitor changes it only here.
 */
export function LanguageToggle({ className }: { className?: string }) {
  const { path, t } = usePage();
  const { name, locale } = t.otherLanguage;
  return (
    <a className={className} href={localePath(path, locale)} hrefLang={locale} lang={locale}>
      {name}
    </a>
  );
}
