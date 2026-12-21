"use client";

import { useEffect, useState } from "react";
import { latestEntry } from "../../lib/observer";
import { usePage } from "../../lib/use-page";
import { WhatsAppLink } from "../WhatsAppLink";
import styles from "./ChatBox.module.scss";

/** What the corner's landmark carries to stand aside: faded, and out of reach. */
export type Aside = { "data-shy"?: true; inert?: true };

/**
 * The hero's pause button (HomeHero) sits in this corner on the home page's
 * first screen, so the launcher, or the WhatsApp link in its place, stands
 * aside while that button is on screen: faded, and inert, out of the tab
 * order (Design, 2026-12-13, after CI found the launcher over it). Until the
 * observer answers for this page it is unknown, and the corner stands aside
 * only if the page has a hero (the stylesheet), so the server's HTML shows
 * nothing over the button before hydration. `held` keeps it shown, while the
 * launcher holds the focus closing the box gave it. The site-visit form's own
 * buttons (data-keep-clear) get the same; from lg only while they are down
 * where the launcher floats, since they are on screen most of the time there.
 * Below lg it floats higher while the cookie banner is up, so anywhere is in
 * the way.
 */
export function useStandAside(held: boolean): Aside {
  const { href } = usePage();
  const [pauseAt, setPauseAt] = useState<{ href: string; shown: boolean } | null>(null);
  useEffect(() => {
    const pause = document.querySelector("[data-hero] [data-pause], [data-keep-clear]");
    if (!pause) return;
    const io = new IntersectionObserver(
      (entries) => {
        setPauseAt({ href, shown: latestEntry(entries)?.isIntersecting ?? false });
      },
      {
        rootMargin:
          pause.matches("[data-keep-clear]") && matchMedia("(min-width: 1024px)").matches
            ? "-70% 0px 0px"
            : "0px",
      },
    );
    io.observe(pause);
    return () => io.disconnect();
  }, [href]);
  const hero = pauseAt?.href === href ? pauseAt.shown : null;
  return {
    "data-shy": (hero !== false && !held) || undefined,
    inert: (hero === true && !held) || undefined,
  };
}

/** The WhatsApp link in the chat's corner and landmark: the chat while it is off, and before its script runs. */
export function WhatsAppCorner({ whatsapp, aside }: { whatsapp: string; aside: Aside }) {
  const { t } = usePage();
  return (
    // Masked in Clarity, as the contact form is: what is typed here names people.
    <aside aria-label={t.chat.region} data-clarity-mask="true" data-chat {...aside}>
      <WhatsAppLink number={whatsapp} className={styles.whatsapp} label={t.messageWhatsApp}>
        {/* Named, as every picture on the site is; lazy, so React does not
            preload it in the head of every page. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/whatsapp.svg" alt="WhatsApp" width={24} height={24} loading="lazy" />
      </WhatsAppLink>
    </aside>
  );
}

/** The corner while the chat is off: the link alone, without the chat box's code. */
export function ChatCorner({ whatsapp }: { whatsapp: string }) {
  return <WhatsAppCorner whatsapp={whatsapp} aside={useStandAside(false)} />;
}
