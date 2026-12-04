"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_LOCALE, type Locale } from "../../lib/locale";
import { ui, type Ui } from "../../content/ui";

/**
 * The page's language, for client components: they cannot read the route's
 * root params, and the layout knows it. Server components use requestLocale().
 */
const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export const useLocale = (): Locale => useContext(LocaleContext);

/** The interface's words in the page's language. */
export const useUi = (): Ui => ui(useContext(LocaleContext));
