import { getImageProps } from "next/image";

import type { Picture } from "../sanity/localize";
import { focusMain } from "./focus-main";
import {
  pressPicture,
  SOLUTION_COPY_NAME,
  SOLUTION_PICTURE_NAME,
  solutionPictureProps,
} from "./solution-picture";

/** How long the opening holds the screen for the page's picture, at most. */
export const OPENING_WAIT_MS = 1500;

/**
 * On <html> while an opening runs: Nav.module.scss hides the menu's panel at
 * once. Empty from the menu, FROM_CARD from a picture on the page.
 */
export const OPENING = "data-solution-opening";

/** The value of both marks when the picture is the page's: the bar stays put. */
export const FROM_CARD = "card";

/**
 * On <html> only while the old screen is taken: from lg the bar, open panel
 * and all, is its own layer of it, which globals.scss hides from the first
 * frame. Not OPENING, which collapses the panel the picture is still in.
 */
export const LEAVING = "data-solution-leaving";

/**
 * The page's picture and copy, named for the view transition, once the page
 * is in the document and its picture decoded; nothing if that takes longer
 * than OPENING_WAIT_MS, so a slow page arrives without the opening rather
 * than holding the screen.
 */
function arrival(slug: string): Promise<HTMLElement[]> {
  return new Promise((resolve) => {
    let done = false;
    let found = false;
    const finish = (named: HTMLElement[]) => {
      done = true;
      observer.disconnect();
      window.clearTimeout(timer);
      resolve(named);
    };
    const look = () => {
      if (found) return;
      const picture = document.querySelector<HTMLElement>(`[data-solution-picture="${slug}"]`);
      const image = picture?.querySelector("img");
      if (!picture || !image) return;
      found = true;
      observer.disconnect();
      const name = () => {
        if (done) return;
        const copy = document.querySelector<HTMLElement>("[data-solution-copy]");
        picture.style.viewTransitionName = SOLUTION_PICTURE_NAME;
        if (copy) copy.style.viewTransitionName = SOLUTION_COPY_NAME;
        finish(copy ? [picture, copy] : [picture]);
      };
      image.decode().then(name, name);
    };
    const observer = new MutationObserver(look);
    const timer = window.setTimeout(() => finish([]), OPENING_WAIT_MS);
    observer.observe(document.body, { childList: true, subtree: true });
    look();
  });
}

/**
 * The opening (Shivanshu, 2026-11-15): a solution's picture grows into its
 * page's, half the screen, while the rest of the page cross-fades and the
 * title arrives after it. From the Solutions menu, and since 2026-12-21 from a
 * card of the hero strip and an open hardware row. One native view transition,
 * animated by CSS in globals.scss; the navigation runs inside it, so the
 * browser holds the old screen until the new page and its picture are ready,
 * and nothing loads in view. The picture was warmed when the pointer reached
 * its link.
 */
export function openSolution(
  picture: HTMLElement,
  slug: string,
  push: () => void,
  from: "" | typeof FROM_CARD = "",
) {
  // The picture as it shows now, whatever its fade was doing.
  picture.style.transition = "none";
  picture.style.opacity = "1";
  picture.style.viewTransitionName = SOLUTION_PICTURE_NAME;
  let named: HTMLElement[] = [];
  const root = document.documentElement;
  root.setAttribute(LEAVING, from);
  const transition = document.startViewTransition(async () => {
    // The old screen is taken: from here on is the page it opens.
    picture.style.viewTransitionName = "";
    root.removeAttribute(LEAVING);
    root.setAttribute(OPENING, from);
    push();
    named = await arrival(slug);
  });
  const settle = () => {
    root.removeAttribute(OPENING);
    picture.style.removeProperty("transition");
    picture.style.removeProperty("opacity");
    picture.style.removeProperty("view-transition-name");
    for (const element of named) element.style.removeProperty("view-transition-name");
  };
  transition.finished.then(settle, settle);
}

/** No opening without the API, or under reduced motion: a plain navigation. */
export const canOpen = () =>
  typeof document.startViewTransition === "function" &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A click the browser would open in a new tab or window is left to it. */
export const plainClick = (
  event: Pick<
    MouseEvent,
    "defaultPrevented" | "button" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey"
  >,
) =>
  !event.defaultPrevented &&
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey;

/** Kept, so each file is sent for once and stays in memory for the page. */
const warmed = new Map<string, HTMLImageElement>();

/**
 * A picture at the size a solution's page asks for, so it is in the cache when
 * the opening needs it. An image rather than a preload link, which Chrome
 * reports in the console when the visitor moves on without a click.
 */
export function warmPicture(picture: Picture) {
  const { props } = getImageProps(solutionPictureProps(picture));
  if (!props.src || warmed.has(props.src)) return;
  const image = new Image();
  // The src last: the browser picks a file as soon as it is set.
  Object.assign(image, { sizes: props.sizes, srcset: props.srcSet, src: props.src });
  warmed.set(props.src, image);
}

/**
 * The solution link an event is on, in a card of the hero strip or a hardware
 * row, and that card's picture, read off the page: its frame, which crops it
 * and holds still while the photograph slides inside it, its file under the
 * image optimiser's address, and its alt, in the page's language.
 */
function pressed(event: Event) {
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[href*="/solutions/"]');
  const image = link?.closest("li, details")?.querySelector("img");
  if (!link || !image) return null;
  const picture: Picture = {
    src: new URL(image.src).searchParams.get("url") ?? image.src,
    width: Number(image.getAttribute("width")),
    height: Number(image.getAttribute("height")),
    alt: image.alt,
  };
  return { link, frame: image.parentElement!, picture };
}

/** Warms the picture of the card an event has reached. */
export function warmPressed(event: Event) {
  const card = pressed(event);
  if (card) warmPicture(card.picture);
}

/**
 * A click on a card's link opens the page with the card's own picture, which
 * stays as the page's (Shivanshu, 2026-12-21). Heard as the click goes down to
 * the link, so the link leaves it alone. Where there is no opening the link
 * navigates as it always does, to the same picture.
 */
export function openPressed(event: MouseEvent, push: (href: string) => void) {
  const card = pressed(event);
  if (!card || !plainClick(event)) return;
  const { link, frame, picture } = card;
  pressPicture(link.pathname, picture);
  if (!canOpen()) return;
  event.preventDefault();
  const open = () => {
    push(link.pathname);
    // The link goes with its page, and the router's own way was not taken.
    focusMain(link);
  };
  openSolution(frame, link.pathname.split("/").pop()!, open, FROM_CARD);
}
