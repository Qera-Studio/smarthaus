"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { NEW_TAB, pageMessage, whatsappLink } from "../../lib/contact";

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
  children,
}: {
  /** Digits only, from the site settings. */
  number: string;
  className?: string;
  label?: string;
  children: ReactNode;
}) {
  const path = usePathname() ?? "/";
  return (
    <a
      className={className}
      href={whatsappLink(number, pageMessage(path))}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label === undefined ? undefined : label + NEW_TAB}
    >
      {children}
      {label === undefined && <span className="visually-hidden">{NEW_TAB}</span>}
    </a>
  );
}
