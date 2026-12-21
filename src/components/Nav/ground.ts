/**
 * What lies under the bar, dark or light (checklist 71). The bar's ink is dark
 * on its light glass, which reads at 1.4 to 2.3:1 over a dark section, so the
 * part of the bar that lies over one is drawn again in light ink on dark glass
 * (NavShell's `inverse`, Nav.module.scss "Over dark ground").
 *
 * This file knows where the dark is. Nothing here listens to the scroll: the
 * places are written once in the page's own coordinates, and the stylesheet
 * moves them with the page (trackGround). Where the bar is one sheet, on a
 * phone or a touch screen always and elsewhere with an open menu, an observer
 * says whether anything dark is under it (watchGround).
 */

/**
 * Sections, cards and buttons that paint a dark ground. The Process sheets pin
 * and cover one another, so their list is one stretch of dark. The contact
 * card's ground is a mid-brown, and its own ink dark: with its title blurred
 * under the bar the menu's words read at 3.9:1, on neither side of dark.
 */
const GROUNDS = [
  "[data-hero]",
  "[data-contact-card]",
  "[data-process] > ol",
  "[data-solution-picture]",
  '[data-ground="dark"]',
  '[data-variant="solid"]',
].join();

/** A shut row's button and picture keep their size, and are not painted. */
const SHUT = "details:not([open])";

/** These paint to both edges of the screen, past their own box. */
const FULL_WIDTH = "[data-hero], footer";

/** How long the light must last before the bar turns back to it. Boxes go past
 *  one after another in a fast scroll, and the dark glass holds over anything. */
export const LIGHT_HOLD_MS = 200;

/** Light this narrow is no ground of its own. A box whose end is this close
 *  inside the bar's reaches it (a phone's cards are 8px narrower than the bar
 *  at each end), and two boxes this close are joined (two pictures side by
 *  side cut a sliver of the dark copy through the bar's button). */
const SLIVER_PX = 16;

/** A picture smaller than this passes under the bar as an icon, not a ground. */
const MIN_PICTURE_PX = 64;

/** Anything that starts this near the top of the page starts at its very top:
 *  the homepage's hero paints up behind the contact bar and this one, past its
 *  own box, and the bar rides down over it before it sticks. */
const PAGE_HEAD_PX = 128;

/**
 * Every dark box on the page, outermost only. A photograph counts as dark
 * whatever it shows: its tones change under each letter, and the light ink on
 * dark glass holds over all of them, white included, where dark ink on light
 * glass does not.
 */
export function darkBoxes(): HTMLElement[] {
  const pictures = [...document.querySelectorAll<HTMLElement>("main img")]
    // A filling picture may be taller than its frame, to slide through it.
    .map((img) => (img.dataset.nimg === "fill" && (img.offsetParent as HTMLElement | null)) || img)
    .filter((box) => box.offsetHeight >= MIN_PICTURE_PX);
  const grounds = document.querySelectorAll<HTMLElement>(`main :is(${GROUNDS}), footer`);
  return [...new Set([...grounds, ...pictures])].filter(
    (box) => box.offsetHeight > 0 && !box.parentElement?.closest(GROUNDS) && !box.closest(SHUT),
  );
}

/** How far down the page a box is laid out. Not getBoundingClientRect, which
 *  counts the scroll reveal's rise: the box would be marked 28px too low. */
function pageTop(box: HTMLElement): number {
  let top = 0;
  for (let at: Element | null = box; at instanceof HTMLElement; at = at.offsetParent) {
    top += at.offsetTop + (at === box ? 0 : at.clientTop);
  }
  return top;
}

interface Rect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The slivers of light between boxes that stand side by side. */
const slivers = (rects: Rect[]): Rect[] =>
  rects.flatMap((one) =>
    rects.flatMap((other) => {
      const gap = other.left - one.right;
      const top = Math.max(one.top, other.top);
      const bottom = Math.min(one.bottom, other.bottom);
      return gap > 0 && gap <= SLIVER_PX && top < bottom
        ? [{ left: one.right, right: other.left, top, bottom }]
        : [];
    }),
  );

/** A box on its side, so that what stands over another stands beside it. */
const turned = ({ left, right, top, bottom }: Rect): Rect => ({
  left: top,
  right: bottom,
  top: left,
  bottom: right,
});

/** The boxes as one clip path: x from the bar's left edge, y down the page. */
export function groundPath(header: HTMLElement, boxes: HTMLElement[]): string {
  const bar = header.getBoundingClientRect();
  const rects = boxes.map((box) => {
    const { left, right } = box.matches(FULL_WIDTH)
      ? { left: 0, right: window.innerWidth }
      : box.getBoundingClientRect();
    const start = left - bar.left < SLIVER_PX ? Math.min(left, bar.left) : left;
    const end = bar.right - right < SLIVER_PX ? Math.max(right, bar.right) : right;
    const laid = pageTop(box);
    return {
      left: start - bar.left,
      right: end - bar.left,
      top: laid < PAGE_HEAD_PX ? 0 : laid,
      bottom: laid + box.offsetHeight,
    };
  });
  // Rows first, so a picture over two others is joined to the gap between them.
  const rows = [...rects, ...slivers(rects)];
  return [...rows, ...slivers(rows.map(turned)).map(turned)]
    .map(({ left, right, top, bottom }) => `M${left} ${top}H${right}V${bottom}H${left}z`)
    .join("");
}

/**
 * What grows when the page does: an answer opening, a font landing. Not the
 * body, which also grows when the footer makes room for the cookie banner, as
 * another observer reports: WebKit calls that a loop and logs an error. The
 * footer's own foot is never under the bar, which hides before it.
 */
const pageContent = () => document.querySelector("main")!;

/**
 * Looks whenever the page or the bar changes size, or a row opens: on a phone
 * one of the hardware's pictures gives way to another in a different place,
 * and where the two rows' words run to as many lines the page has not grown.
 */
function onLayout(header: HTMLElement, look: () => void): () => void {
  const sizes = new ResizeObserver(look);
  sizes.observe(pageContent());
  sizes.observe(header);
  // toggle does not bubble, so it is caught on the way down.
  document.addEventListener("toggle", look, true);
  return () => {
    sizes.disconnect();
    document.removeEventListener("toggle", look, true);
  };
}

/** Cuts `plane` to the page's dark boxes, and again as they move. */
export function trackGround(header: HTMLElement, plane: HTMLElement): () => void {
  return onLayout(header, () => {
    const path = groundPath(header, darkBoxes());
    // With nothing dark on the page, the stylesheet's empty clip.
    plane.style.clipPath = path && `path("${path}")`;
  });
}

/**
 * Says "dark" as soon as anything dark lies under the bar or its open menu, and
 * "light" once nothing has for LIGHT_HOLD_MS: for when the two are one sheet
 * and take one colour. The sheet is measured again as it grows, and as the
 * screen does: a phone's browser folds its own bars away in a scroll.
 */
export function watchGround(
  header: HTMLElement,
  onChange: (ground: "dark" | "light") => void,
): () => void {
  const panel = header.querySelector<HTMLElement>("[data-menu-panel]");
  const under = new Set<Element>();
  let observer: IntersectionObserver | undefined;
  let hold = 0;
  const look = () => {
    observer?.disconnect();
    under.clear();
    const bar = header.getBoundingClientRect();
    // From lg the panel hangs under the bar, always the capsule's width and
    // place; below it there is no panel, and the bar itself grows.
    const menu = panel?.getBoundingClientRect();
    const sheet = menu?.width ? menu : bar;
    const open = menu?.width && header.dataset.menu ? menuBlock(header) : 0;
    const edges = [
      bar.top,
      window.innerWidth - sheet.right,
      window.innerHeight - bar.bottom - open,
      sheet.left,
    ];
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) under.add(entry.target);
          else under.delete(entry.target);
        }
        window.clearTimeout(hold);
        if (under.size) onChange("dark");
        else hold = window.setTimeout(onChange, LIGHT_HOLD_MS, "light");
      },
      { rootMargin: edges.map((edge) => `${-Math.floor(edge)}px`).join(" ") },
    );
    for (const box of darkBoxes()) observer.observe(box);
  };
  const stop = onLayout(header, look);
  window.addEventListener("resize", look);
  return () => {
    stop();
    window.removeEventListener("resize", look);
    window.clearTimeout(hold);
    observer?.disconnect();
  };
}

/** The open panel's height, which NavShell measures for the glass. */
const menuBlock = (header: HTMLElement) =>
  parseFloat(header.style.getPropertyValue("--nav-menu-block")) || 0;
