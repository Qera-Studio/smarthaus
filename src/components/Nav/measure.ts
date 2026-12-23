/**
 * Writes the link row's and the CTA's rendered widths for the desktop capsule's
 * calc(), since they vary with how each platform renders Manrope (the CSS falls
 * back to macOS's). Border-box sizes from the observer, so transforms do not
 * count.
 */
export function trackNavWidths(
  header: HTMLElement,
  links: HTMLElement,
  cta: HTMLElement,
): () => void {
  const observer = new ResizeObserver((entries) => {
    // Every entry in order, so when one target reports twice the newest wins.
    for (const entry of entries) {
      const property = entry.target === links ? "--nav-links-row" : "--nav-cta-width";
      header.style.setProperty(property, `${entry.borderBoxSize[0]!.inlineSize}px`);
    }
  });
  observer.observe(links);
  observer.observe(cta);
  return () => observer.disconnect();
}
