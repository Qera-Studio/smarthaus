"use client";

import { usePathname } from "next/navigation";
import { usePage } from "../../lib/use-page";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import styles from "./Nav.module.scss";
import { latestEntry } from "@/lib/observer";
import { trackGround, watchGround } from "./ground";
import { trackNavWidths } from "./measure";

/** Share of the viewport the footer covers before the nav hides: it has the same links. */
const FOOTER_HIDE_RATIO = 0.7;

/** Close delay once the pointer leaves the Solutions menu, so crossing to the panel keeps it. */
export const MENU_CLOSE_DELAY_MS = 150;

/**
 * How long the bar and its menu stay one sheet of one colour after the menu
 * closes: --nav-collapse-hold plus --nav-collapse-duration in Nav.module.scss.
 */
export const SHEET_CLOSE_MS = 1100;

type NavShellProps = {
  /** Mark-only lockup, shown below lg where there is no room for the wordmark. */
  brandMark: ReactNode;
  /** Full horizontal lockup, shown from lg up. */
  brandFull: ReactNode;
  /** The <ul> of primary links, server-rendered. */
  links: ReactNode;
  /** The eight solutions, for the phone menu: shown in place of the links. */
  solutions: ReactNode;
  cta: ReactNode;
  /** Wordmark + parent-company line, pinned under the links when open. */
  footer: ReactNode;
  /** The bar's row once more, drawing only: the light copy shown over dark ground. */
  inverse: ReactNode;
};

/**
 * The nav's client shell. Everything visible arrives as server-rendered slots,
 * so Link, Logo and RollingText stay out of the client bundle; state reaches
 * Nav.module.scss as data attributes on <header>.
 */
export function NavShell({
  brandMark,
  brandFull,
  links,
  solutions,
  cta,
  footer,
  inverse,
}: NavShellProps) {
  const [open, setOpen] = useState(false);
  // The Solutions panel from lg. "focus" shows at once, so the next Tab never
  // lands on an item still fading in.
  const [menu, setMenu] = useState<false | "hover" | "focus">(false);
  // Below lg: the open menu shows the eight solutions in place of the links.
  const [sub, setSub] = useState(false);
  // The phone's solutions mount on first use, so nobody pays for them before.
  const [subUsed, setSubUsed] = useState(false);
  const [stuck, setStuck] = useState(false);
  // A new page closes the phone menu. Set while rendering, not an effect later.
  const pathname = usePathname();
  const { t } = usePage();
  const [menuPath, setMenuPath] = useState(pathname);
  if (pathname !== menuPath) {
    setMenuPath(pathname);
    setOpen(false);
  }
  const [atFooter, setAtFooter] = useState(false);
  // From lg the panel is the links and never inert. Null until measured: a
  // server-rendered inert panel left desktop links unreachable without JS.
  const [isDesktop, setIsDesktop] = useState<boolean | null>(null);
  // Keyboard focus is in the bar: the light copy must not lie over its ring.
  const [keyed, setKeyed] = useState(false);
  // The bar and a menu open or still folding, or the bar under keyboard focus,
  // take one colour between them (ground.ts, watchGround).
  const [whole, setWhole] = useState(false);
  // The light copy can follow the scroll: not on touch, where an iPhone scrolls
  // ahead of the page's drawing and the copy came off the bar (Shivanshu,
  // 2026-12-21), nor without scroll timelines (Firefox). Null until measured.
  const [follows, setFollows] = useState<boolean | null>(null);
  const [ground, setGround] = useState<"dark" | "light">();
  const panelId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  // An outside tap is outside the whole header, so the toggle gets its own click.
  const headerRef = useRef<HTMLElement>(null);
  const linksRef = useRef<HTMLElement>(null);
  const ctaRef = useRef<HTMLSpanElement>(null);
  const planeRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  // Focus follows a move between links and solutions once its side is not inert.
  const focusAfterSub = useRef(false);
  // So Escape's focus back to Solutions does not reopen the menu.
  const returningFocus = useRef(false);

  // The capsule's trigger: a sentinel, since scroll listeners are ruled out.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      setStuck(!latestEntry(entries)?.isIntersecting);
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Hide the nav once the footer covers most of the screen (it has the same
  // links, and on a phone the bar covers them). The footer is outside this
  // tree, so it is found by selector.
  useEffect(() => {
    const el = document.querySelector("footer");
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = latestEntry(entries);
        if (!entry) return;
        const hide = entry.isIntersecting;
        setAtFooter(hide);
        // A menu left open would be stranded off-screen with the bar.
        if (hide) {
          setOpen(false);
          setMenu(false);
        }
      },
      // A shrunk root, not thresholds: thresholds are fractions of the footer,
      // which is far taller than the screen, and WebKit stopped firing at 0.2,
      // leaving the bar over a full-screen footer. Entering the shrunk root is
      // the footer's top passing FOOTER_HIDE_RATIO of the viewport.
      {
        rootMargin: `0px 0px -${Math.round(FOOTER_HIDE_RATIO * 100)}% 0px`,
        threshold: 0,
      },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // The lg breakpoint, $bp-lg in _variables.scss: keep in step. Crossing it
  // closes whichever menu belongs to the other side.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => {
      setIsDesktop(mq.matches);
      setFollows(
        mq.matches &&
          window.matchMedia("(pointer: fine)").matches &&
          CSS.supports("animation-timeline: scroll()"),
      );
      if (mq.matches) setOpen(false);
      else setMenu(false);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Escape closes and returns focus to the toggle, not a panel that has gone.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // A tap outside closes it, on pointerdown, before anything under it activates.
  // Focus is not returned to the toggle: that would scroll the page to the bar.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (headerRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    // Capture, so a handler that stops propagation cannot block it.
    document.addEventListener("pointerdown", onPointerDown, { capture: true });
    return () => document.removeEventListener("pointerdown", onPointerDown, { capture: true });
  }, [open]);

  // The Solutions menu from lg: open while pointer or focus is in the item,
  // closing a moment after the pointer leaves, at once when focus does. Not
  // :hover, since the delay, Escape and a touch's first tap all need a say.
  useEffect(() => {
    const zone = headerRef.current?.querySelector<HTMLElement>("[data-menu-zone]");
    if (!zone || !isDesktop) return;
    let timer: number | undefined;
    const show = (how: "hover" | "focus") => {
      window.clearTimeout(timer);
      // Hover never downgrades a menu the keyboard already has open.
      setMenu((now) => (now === "focus" ? now : how));
    };
    const onFocusIn = () => {
      if (!returningFocus.current) show("focus");
    };
    const hide = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setMenu(false), MENU_CLOSE_DELAY_MS);
    };
    const onPointerEnter = (event: PointerEvent) => {
      if (event.pointerType !== "touch") show("hover");
    };
    const onPointerLeave = (event: PointerEvent) => {
      if (event.pointerType !== "touch") hide();
    };
    const onFocusOut = (event: FocusEvent) => {
      if (zone.contains(event.relatedTarget as Node | null)) return;
      window.clearTimeout(timer);
      setMenu(false);
    };
    zone.addEventListener("pointerenter", onPointerEnter);
    zone.addEventListener("pointerleave", onPointerLeave);
    zone.addEventListener("focusin", onFocusIn);
    zone.addEventListener("focusout", onFocusOut);
    return () => {
      window.clearTimeout(timer);
      zone.removeEventListener("pointerenter", onPointerEnter);
      zone.removeEventListener("pointerleave", onPointerLeave);
      zone.removeEventListener("focusin", onFocusIn);
      zone.removeEventListener("focusout", onFocusOut);
    };
  }, [isDesktop]);

  // Escape closes the Solutions menu and hands focus back to its button; a
  // tap outside it closes it too, as it does the phone menu.
  useEffect(() => {
    if (!menu) return;
    const zone = headerRef.current?.querySelector<HTMLElement>("[data-menu-zone]");
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenu(false);
      // Focus events are synchronous, so the flag covers exactly this one.
      returningFocus.current = true;
      zone?.querySelector<HTMLElement>(":scope > button")?.focus();
      returningFocus.current = false;
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && zone?.contains(event.target)) return;
      setMenu(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown, { capture: true });
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, { capture: true });
    };
  }, [menu]);

  // A shut panel is out of the tab order and the accessibility tree.
  useEffect(() => {
    const zone = headerRef.current?.querySelector<HTMLElement>("[data-menu-zone]");
    zone?.querySelector("[data-menu-panel]")?.toggleAttribute("inert", !menu);
    zone
      ?.querySelector(":scope > button")
      ?.setAttribute("aria-expanded", String(isDesktop ? Boolean(menu) : sub));
  }, [menu, sub, isDesktop]);

  // Focus follows a move between the links and the solutions on a phone: to
  // Back on the way in, to the Solutions button on the way out.
  useEffect(() => {
    if (!focusAfterSub.current) return;
    focusAfterSub.current = false;
    const target = sub
      ? backRef.current
      : headerRef.current?.querySelector<HTMLElement>("[data-menu-zone] > button");
    // preventScroll: its row has no height yet, and scrolling cut Back in half.
    target?.focus({ preventScroll: true });
    if (sub && target) target.parentElement!.scrollTop = 0;
  }, [sub]);

  // The Solutions button goes nowhere (Shivanshu, 2026-11-30): on a phone it
  // shows the solutions; from lg it only opens the panel, so a second tap
  // leaves it open. A click with detail 0 is the keyboard's.
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element;
      // A link to the open page changes no path, so close the menu here.
      const link = target.closest("a");
      if (link && link.pathname === location.pathname && !link.hash) setOpen(false);
      if (target.closest("[data-menu-panel] a")) {
        setMenu(false);
        return;
      }
      if (!target.closest("[data-menu-zone] > button")) return;
      if (!isDesktop) {
        focusAfterSub.current = true;
        setSubUsed(true);
        setSub(true);
      } else if (!menu) {
        setMenu(event.detail === 0 ? "focus" : "hover");
      }
    };
    header.addEventListener("click", onClick);
    return () => header.removeEventListener("click", onClick);
  }, [isDesktop, menu]);

  // The panel's content height, for the capsule's glass to reach over it.
  useEffect(() => {
    const header = headerRef.current;
    const body = header?.querySelector("[data-menu-panel] > * > *");
    if (!header || !body) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        header.style.setProperty("--nav-menu-block", `${entry.borderBoxSize[0]!.blockSize}px`);
      }
    });
    observer.observe(body);
    return () => observer.disconnect();
  }, []);

  // The light copy, cut to the page's dark boxes (ground.ts), per page.
  useEffect(() => trackGround(headerRef.current!, planeRef.current!), [pathname]);

  // One sheet at once, and for as long as its menu takes to fold.
  const sheet = open || Boolean(menu) || keyed;
  useEffect(() => {
    const timer = window.setTimeout(() => setWhole(sheet), sheet ? 0 : SHEET_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [sheet]);

  // A whole bar keeps its colour while it looks again, or it flashes.
  const sheeted = follows === false || whole;
  useEffect(() => {
    if (!sheeted) return;
    const stop = watchGround(headerRef.current!, setGround);
    return () => {
      stop();
      if (follows) setGround(undefined);
    };
  }, [sheeted, follows, menu, stuck, pathname]);

  // The capsule's geometry uses the widths this platform renders: measure.ts.
  useEffect(() => trackNavWidths(headerRef.current!, linksRef.current!, ctaRef.current!), []);

  return (
    <>
      {/* Marks the top of the page. Once it scrolls out, the nav is "stuck". */}
      <div ref={sentinelRef} className={styles.sentinel} aria-hidden="true" />

      <header
        ref={headerRef}
        className={styles.nav}
        // The solution opening's hook (globals.scss), outside the module.
        data-site-nav
        data-open={open || undefined}
        data-stuck={stuck || undefined}
        data-at-footer={atFooter || undefined}
        data-menu={menu || undefined}
        data-sub={sub || undefined}
        // Also the light focus ring and cursor (globals.scss).
        data-ground={sheeted ? ground : undefined}
        onFocus={(event) => setKeyed(event.target.matches(":focus-visible"))}
        onBlur={() => setKeyed(false)}
        // A faded bar is still focusable; `visibility` waits for the fade, this does not.
        inert={atFooter || undefined}
      >
        {/* Source order is focus order (WCAG 2.4.3); layout is by grid placement. */}
        {/* The capsule's frame in two halves, so the shrink moves nothing in layout. */}
        <span
          className={`${styles.frame} ${styles.frameStart}`}
          data-nav-frame="start"
          aria-hidden="true"
        />
        <span
          className={`${styles.frame} ${styles.frameEnd}`}
          data-nav-frame="end"
          aria-hidden="true"
        />
        <span className={styles.brandMark}>{brandMark}</span>
        <span className={styles.brandFull}>{brandFull}</span>

        {/* Inert when closed: clipping alone leaves its links tabbable. */}
        <div
          id={panelId}
          className={styles.panel}
          inert={(isDesktop === false && !open) || undefined}
          // Back to the links once closed, so the swap is never seen.
          onTransitionEnd={(event) => {
            if (!open && event.target === event.currentTarget) setSub(false);
          }}
        >
          <div className={styles.panelInner}>
            {/* Below lg: solutions and links each have a 0fr/1fr row, so height eases. */}
            <div className={styles.sub} inert={!sub || undefined}>
              <div className={styles.subInner}>
                <button
                  ref={backRef}
                  type="button"
                  className={styles.back}
                  onClick={() => {
                    focusAfterSub.current = true;
                    setSub(false);
                  }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path d="M15 6l-6 6 6 6" />
                  </svg>
                  {t.back}
                </button>
                {subUsed && solutions}
              </div>
            </div>
            <div className={styles.main}>
              <nav
                ref={linksRef}
                className={styles.panelLinks}
                aria-label={t.nav.primary}
                inert={(!isDesktop && sub) || undefined}
              >
                {links}
              </nav>
            </div>
            <div className={styles.panelFooter}>{footer}</div>
          </div>
        </div>

        <div className={styles.bar}>
          <button
            ref={toggleRef}
            type="button"
            className={styles.toggle}
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={open ? t.nav.closeMenu : t.nav.openMenu}
            onClick={() => setOpen((isOpen) => !isOpen)}
          >
            {/* Three lines that rotate into an X. */}
            <svg className={styles.burger} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <line className={styles.burgerTop} x1="4" y1="8" x2="20" y2="8" />
              <line className={styles.burgerMid} x1="4" y1="12" x2="20" y2="12" />
              <line className={styles.burgerBot} x1="4" y1="16" x2="20" y2="16" />
            </svg>
          </button>

          <span ref={ctaRef} className={styles.ctaSlot}>
            {cta}
          </span>
        </div>

        {/* From lg, the bar again in light ink, cut to the page's dark boxes. Drawing only. */}
        <div ref={planeRef} className={styles.plane} data-nav-inverse aria-hidden="true" inert>
          <div className={styles.inverse}>{inverse}</div>
        </div>
      </header>
    </>
  );
}
