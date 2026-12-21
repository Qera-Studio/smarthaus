"use client";

import Image from "next/image";
import { LocaleLink as Link } from "../LocaleLink";
import { isRtl, localePath } from "../../lib/locale";
import { usePage } from "../../lib/use-page";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";

import { canOpen, openSolution, plainClick, warmPicture } from "../../lib/solution-opening";
import type { SolutionsMenu as SolutionsMenuData } from "../../sanity/types";

/** How far a finger has to travel across the picture to count as a swipe. */
export const SWIPE_MIN_PX = 40;

/** A solution in the menu and its page, which the picture can grow into. */
export type SolutionLink = SolutionsMenuData["items"][number] & { href: string };

// CSS Module lookups are string | undefined under noUncheckedIndexedAccess.
type ClassName = string | undefined;

export type SolutionsMenuClasses = {
  root: ClassName;
  list: ClassName;
  item: ClassName;
  link: ClassName;
  media: ClassName;
  image: ClassName;
};

/**
 * The eight solutions and a picture of the one in hand: hovering or focusing
 * a link shows its picture, and the highlight follows. Nav renders it twice,
 * once in the desktop panel and once in the phone menu, and passes each its
 * own classes, so all its styling lives in Nav.module.scss beside the states
 * that drive it.
 *
 * With `swipe`, a finger dragged sideways across the picture moves to the
 * next or previous solution and wraps round (Shivanshu's easter egg). A tap
 * opens the one showing; the click a swipe ends in does not.
 *
 * The picture is a second way to the same link, for a pointer: hidden from
 * AT and out of the tab order, since the text link beside it is the real one.
 *
 * A solution opens its page with the opening (lib/solution-opening.ts).
 * Reaching a link warms its page's picture.
 */
export function SolutionsMenu({
  menu: { items },
  classes,
  sizes,
  swipe = false,
}: {
  /** The solutions and where they go: Nav's solutionLinks(). */
  menu: { items: readonly SolutionLink[] };
  classes: SolutionsMenuClasses;
  sizes: string;
  swipe?: boolean;
}) {
  const [active, setActive] = useState(0);
  const press = useRef<number | null>(null);
  const swiped = useRef(false);
  const media = useRef<HTMLAnchorElement>(null);
  const router = useRouter();
  // The page's English path: the items' hrefs are English, and the links
  // and the opening add the /ar (LocaleLink, openSolution's push below).
  const { path: pathname, locale } = usePage();

  const warm = (index: number) => {
    const item = items[index];
    if (item) warmPicture(item.image);
  };

  const show = (index: number) => {
    setActive(index);
    warm(index);
  };

  const open = (event: React.MouseEvent, index: number) => {
    const item = items[index];
    if (!item || item.href === pathname || !plainClick(event) || !canOpen()) return;
    const picture = media.current?.querySelectorAll("img")[index];
    // A copy of the menu that is not on screen has nothing to grow.
    if (!picture || picture.getClientRects().length === 0) return;
    event.preventDefault();
    flushSync(() => setActive(index));
    openSolution(picture, item.id, () => router.push(localePath(item.href, locale)));
  };

  const step = (by: number) => show((active + by + items.length) % items.length);

  const swipeHandlers = swipe
    ? {
        onPointerDown: (event: React.PointerEvent) => {
          press.current = event.clientX;
          swiped.current = false;
        },
        onPointerUp: (event: React.PointerEvent) => {
          if (press.current === null) return;
          const dx = event.clientX - press.current;
          press.current = null;
          if (Math.abs(dx) < SWIPE_MIN_PX) return;
          swiped.current = true;
          // A finger moving left brings the next; in Arabic, moving right.
          step(dx < 0 !== isRtl(media.current) ? 1 : -1);
        },
        onPointerCancel: () => {
          press.current = null;
        },
        onClick: (event: React.MouseEvent) => {
          if (!swiped.current) return open(event, active);
          swiped.current = false;
          event.preventDefault();
        },
        // The browser's own image drag would take the gesture.
        onDragStart: (event: React.DragEvent) => event.preventDefault(),
      }
    : { onClick: (event: React.MouseEvent) => open(event, active) };

  return (
    <div className={classes.root}>
      <ul className={classes.list}>
        {items.map((item, index) => (
          <li key={item.id} className={classes.item}>
            <Link
              href={item.href}
              className={classes.link}
              data-shown={index === active || undefined}
              // A finger has no hover: on a phone a tap lands where the next
              // view's link will be, and would light it up. It still warms
              // the picture as it lands.
              onPointerEnter={(event) => event.pointerType !== "touch" && show(index)}
              onPointerDown={(event) => event.pointerType === "touch" && warm(index)}
              onFocus={() => show(index)}
              onClick={(event) => open(event, index)}
              // The solution whose page this is (WCAG 2.4.8).
              aria-current={item.href === pathname ? "page" : undefined}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
      <Link
        ref={media}
        href={items[active]?.href ?? "/"}
        className={classes.media}
        tabIndex={-1}
        aria-hidden="true"
        data-solutions-media
        {...swipeHandlers}
      >
        {items.map((item, index) => (
          <Image
            key={item.id}
            src={item.image.src}
            alt={item.image.alt}
            fill
            sizes={sizes}
            className={classes.image}
            data-shown={index === active || undefined}
            draggable={false}
          />
        ))}
      </Link>
    </div>
  );
}
