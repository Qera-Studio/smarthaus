"use client";

import type { ReactNode } from "react";
import { pageMessage, whatsappLink } from "../../lib/contact";
import { usePage } from "../../lib/use-page";

/**
 * A WhatsApp link that starts the message with the page it was sent from
 * (pageMessage). A client island only for the path, which a layout's Server
 * Components are never told; it renders on the server with it, so the link
 * works without JavaScript. Opens a new tab, as every WhatsApp link on the
 * site does, and says so.
 *
 * With `label`, the link is named by it (an icon link); without, by its
 * children, and the new tab is said in hidden text after them.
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
