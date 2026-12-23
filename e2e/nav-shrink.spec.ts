import { test, expect, type Page } from "./fixtures";

/**
 * The desktop nav shrinks into its capsule without moving its contents, measured per
 * frame on a scroll that outruns the observer: the box holds its top edge and never
 * moves (the frame's halves translate, e2e/nav-cls.spec.ts), the links stay put, the
 * gaps round the row stay equal, the mark and CTA keep their inset, and the lockups
 * cross-fade on one centre line. Each was a measured defect: a 24px drop of the bar,
 * a 55px drift of the links, an 8px drop of every item, an 11px offset between the
 * lockups, and 106px of imbalance between the gaps. Below lg none of this holds.
 */

test.skip(({ isMobile }) => Boolean(isMobile), "the capsule is a desktop-only behaviour");
test.use({ viewport: { width: 1512, height: 900 } });

type Frame = {
  top: number;
  stuck: boolean;
  leftGap: number;
  rightGap: number;
  linksX: number;
  linksY: number;
  ctaTop: number;
  leftInset: number;
  rightInset: number;
  boxLeft: number;
  boxWidth: number;
  markMid: number;
  fullMid: number;
  // What the capsule was built from on this frame: the widths NavShell wrote
  // (empty before it measured) against the widths actually rendered.
  widths: string;
};

/**
 * Scroll, then read the bar on every frame until it settles: flipped to the state the
 * scroll implies, with nothing inside it running. A fixed 600ms window failed on CI,
 * still mid-shrink (766 to 969px wide); this covers the whole motion on any machine.
 */
function sample(
  page: Page,
  scrollTo: number,
): Promise<{ frames: Frame[]; settled: boolean; why: string }> {
  return page.evaluate(
    (y) =>
      new Promise<{ frames: Frame[]; settled: boolean; why: string }>((resolve) => {
        const header = document.querySelector("header")!;
        const [mark, full] = Array.from(
          header.querySelectorAll<HTMLElement>('span > a[aria-label="Smarthaus, home"]'),
        );
        const links = header.querySelector<HTMLElement>("nav ul")!;
        const cta = header.querySelector<HTMLElement>('a[href="/visit"]')!;
        // The frame's two halves: their outer edges are the capsule's.
        const frameStart = header.querySelector<HTMLElement>('[data-nav-frame="start"]')!;
        const frameEnd = header.querySelector<HTMLElement>('[data-nav-frame="end"]')!;
        const mid = (el: HTMLElement) => {
          const r = el.getBoundingClientRect();
          return r.top + r.height / 2;
        };
        const frames: Frame[] = [];
        const snap = () => {
          const stuck = header.hasAttribute("data-stuck");
          const box = header.getBoundingClientRect();
          const l = links.getBoundingClientRect();
          const c = cta.getBoundingClientRect();
          // Whichever lockup is the visible one in this state.
          const brand = (stuck ? mark! : full!).getBoundingClientRect();
          frames.push({
            top: box.top,
            stuck,
            leftGap: l.left - brand.right,
            rightGap: c.left - l.right,
            linksX: l.left + l.width / 2,
            linksY: l.top + l.height / 2,
            ctaTop: c.top,
            leftInset: brand.left - frameStart.getBoundingClientRect().left,
            rightInset: frameEnd.getBoundingClientRect().right - c.right,
            boxLeft: box.left,
            boxWidth: box.width,
            markMid: mid(mark!),
            fullMid: mid(full!),
            widths: `row ${header.style.getPropertyValue("--nav-links-row") || "unset"} (rendered ${l.width}), cta ${header.style.getPropertyValue("--nav-cta-width") || "unset"} (rendered ${c.width}), box ${box.width}`,
          });
        };
        const wantStuck = y > 0;
        // Those on the clock. The light copy over dark ground moves with the
        // scroll, and an animation on a scroll timeline never stops running.
        const live = () =>
          header
            .getAnimations({ subtree: true })
            .filter((a) => a.playState === "running" && a.timeline instanceof DocumentTimeline);
        // Two quiet frames in a row, so a transition that starts on the frame
        // after the state flip is not mistaken for a finished one.
        let quiet = 0;
        const t0 = performance.now();
        window.scrollTo(0, y);
        const loop = () => {
          snap();
          const elapsed = performance.now() - t0;
          const flipped = header.hasAttribute("data-stuck") === wantStuck;
          quiet = flipped && live().length === 0 ? quiet + 1 : 0;
          if (elapsed >= 600 && quiet >= 2) resolve({ frames, settled: true, why: "" });
          else if (elapsed > 5000) {
            // Say what never settled, so a failure explains itself.
            const names = live().map((a) => {
              const target = (a.effect as KeyframeEffect | null)?.target as Element | null;
              const name =
                (a as CSSTransition).transitionProperty ??
                (a as CSSAnimation).animationName ??
                "animation";
              return `${name} on <${target?.tagName.toLowerCase()} class="${target?.className}">`;
            });
            resolve({
              frames,
              settled: false,
              // The consent region is client-only: present means React hydrated.
              why: `stuck=${header.hasAttribute("data-stuck")} want=${wantStuck} scrollY=${window.scrollY} hydrated=${document.documentElement.hasAttribute("data-consent-ready")} sentinelTop=${(header.previousElementSibling as HTMLElement | null)?.getBoundingClientRect().top} running=[${names.join(", ")}]`,
            });
          } else requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      }),
    scrollTo,
  );
}

async function expandBack(page: Page): Promise<Frame[]> {
  const { frames, settled, why } = await sample(page, 0);
  expect(settled, `expand back finished within 5s: ${why}`).toBe(true);
  return frames;
}

test("the capsule closes around a fixed row with the gaps held equal", async ({ page }) => {
  // /about rather than the homepage: it has content to scroll.
  await page.goto("/about");
  // Scroll only once NavShell has measured: before, the bar has the macOS fallback
  // widths, and CI's Linux Chrome sampled the CTA 3px from the edge instead of 9.
  await expect
    .poll(() =>
      page.evaluate(() =>
        document.querySelector("header")!.style.getPropertyValue("--nav-links-row"),
      ),
    )
    .not.toBe("");

  // The contact bar sits above the nav in flow: at rest the nav is 4px under it
  // (Shivanshu, 2026-10-28); 80px down it has gone and the nav holds the 16px inset.
  const barHeight = (await page
    .getByRole("complementary", { name: "Contact Smarthaus" })
    .boundingBox())!.height;
  expect(barHeight, "the contact bar scrolls away before 80px").toBeLessThan(80);
  const topAt = { shrink: 16, "expand back": 4 + barHeight } as const;

  const { frames: shrink, settled: shrinkSettled, why } = await sample(page, 80);
  expect(shrinkSettled, `shrink finished within 5s: ${why}`).toBe(true);

  // Settled, the capsule hugs mark, gap, links, gap, CTA, with 8px padding and a 1px
  // border. Text widths vary by platform, so the geometry is derived from what this
  // browser rendered (on macOS 520px, gaps 77px): width = 2 * (cta + 24 + 8 + 1) + row,
  // and each gap 24 + (cta - 23) / 2, 23 being the mark the stylesheet assumes.
  const settled = shrink.at(-1)!;
  expect(settled.stuck, "settled in the capsule").toBe(true);
  const geometry = await page.evaluate(() => {
    const header = document.querySelector("header")!;
    const items = header.querySelectorAll("nav ul > li");
    return {
      width:
        header.querySelector('[data-nav-frame="end"]')!.getBoundingClientRect().right -
        header.querySelector('[data-nav-frame="start"]')!.getBoundingClientRect().left,
      row:
        items[items.length - 1]!.getBoundingClientRect().right -
        items[0]!.getBoundingClientRect().left,
      cta: header.querySelector('a[href="/visit"]')!.getBoundingClientRect().width,
    };
  });
  expect(Math.abs(geometry.width - (2 * (geometry.cta + 33) + geometry.row))).toBeLessThan(1);
  const gap = 24 + (geometry.cta - 23) / 2;
  expect(Math.abs(settled.leftGap - gap), `left gap ${settled.leftGap}, want ${gap}`).toBeLessThan(
    1,
  );
  expect(
    Math.abs(settled.rightGap - gap),
    `right gap ${settled.rightGap}, want ${gap}`,
  ).toBeLessThan(1);

  for (const [label, frames] of [
    ["shrink", shrink],
    ["expand back", await expandBack(page)],
  ] as const) {
    expect(frames.length, `${label}: sampled frames`).toBeGreaterThan(10);
    const first = frames[0]!;
    for (const [index, f] of frames.entries()) {
      const at = `frame ${index} of ${frames.length}, stuck=${f.stuck}, ${f.widths}`;
      // The box top is the shared inset on every frame (below the contact
      // bar at the top of the page), never 0.
      expect(Math.round(f.top), `${label}: bar top`).toBe(Math.round(topAt[label]));
      // Nothing in the row moves: the links on either axis, or the CTA's row.
      expect(Math.abs(f.linksX - first.linksX), `${label}: links moved on x`).toBeLessThan(1);
      expect(Math.abs(f.linksY - first.linksY), `${label}: links moved on y`).toBeLessThan(1);
      expect(Math.abs(f.ctaTop - first.ctaTop), `${label}: CTA moved on y`).toBeLessThan(1);
      // The bar's box holds still: only what is drawn in it moves.
      expect(Math.abs(f.boxLeft - first.boxLeft), `${label}: box moved`).toBeLessThan(0.5);
      expect(Math.abs(f.boxWidth - first.boxWidth), `${label}: box resized`).toBeLessThan(0.5);
      // Both ends keep their distance from the frame while it travels.
      expect(Math.round(f.leftInset), `${label}: mark inset at ${at}`).toBe(9);
      expect(Math.round(f.rightInset), `${label}: CTA inset at ${at}`).toBe(9);
      // The lockups cross-fade on one centre line (their heights differ by ~5px).
      expect(Math.abs(f.markMid - f.fullMid), `${label}: lockup centres`).toBeLessThan(3);
      // Equal gaps once the capsule owns the row: the tall bar's wordmark is 133px.
      if (f.stuck) {
        expect(Math.abs(f.leftGap - f.rightGap), `${label}: gaps unequal at ${at}`).toBeLessThan(1);
      }
    }
  }
});
