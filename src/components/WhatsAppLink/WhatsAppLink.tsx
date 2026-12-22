"use client";

import type { ReactNode } from "react";
import { ui } from "../../content/ui";
import { SITE_URL, whatsappLink } from "../../lib/contact";
import type { Locale } from "../../lib/locale";
import { usePage } from "../../lib/use-page";

/**
 * The message a WhatsApp link without its own starts: the page's address, so
 * whoever answers knows what the visitor was reading, and WhatsApp shows its card.
 */
export function pageMessage(path: string, locale: Locale = "en"): string {
  return ui(locale).pageMessage(`${SITE_URL}${path === "/" ? "" : path}`);
}

/**
 * A WhatsApp link whose message starts with the current page (pageMessage); a
 * client island only for the path, server-rendered so it works without
 * JavaScript. Opens a new tab and says so: in `label` if given, else in hidden
 * text after the children.
 */
export function WhatsAppLink({
  number,
  className,
  label,
  text,
  onClick,
  children,
}: {
  /** Digits only, from the site settings. */
  number: string;
  className?: string;
  label?: string;
  /** The message to start with, in place of the page's. */
  text?: string | undefined;
  onClick?: () => void;
  children: ReactNode;
}) {
  const { href, locale, t } = usePage();
  return (
    <a
      className={className}
      href={whatsappLink(number, text ?? pageMessage(href, locale))}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      aria-label={label === undefined ? undefined : label + t.newTab}
    >
      {children}
      {label === undefined && <span className="visually-hidden">{t.newTab}</span>}
    </a>
  );
}
