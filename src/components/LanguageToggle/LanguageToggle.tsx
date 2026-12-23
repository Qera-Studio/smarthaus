"use client";

import { localePath } from "../../lib/locale";
import { usePage } from "../../lib/use-page";

/**
 * This page in the other language, named in that language with its lang
 * (WCAG 3.1.2). A plain link: the other language is another root layout, a full
 * load anyway. Never switched by the browser's language (WCAG 3.2.5).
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
