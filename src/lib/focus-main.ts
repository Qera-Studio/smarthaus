/**
 * Focus in or after <main> moves to <main> itself, so the next Tab starts at
 * the page's content and a screen reader lands there. Taken for the moment
 * only: once focus moves on, a press on the page's text cannot give it back.
 *
 * Safari gives a pressed link no focus, and starts the next Tab from where
 * the press was, so with nothing focused the link pressed decides: a tap in
 * the footer sent the next Tab back to the footer.
 */
export function focusMain(link: HTMLAnchorElement | null) {
  const main = document.querySelector("main");
  const at = document.activeElement === document.body ? link : document.activeElement;
  if (!main || !at || !(main.compareDocumentPosition(at) & Node.DOCUMENT_POSITION_FOLLOWING)) {
    return;
  }
  main.tabIndex = -1;
  main.focus({ preventScroll: true });
  main.addEventListener("blur", () => main.removeAttribute("tabindex"), { once: true });
}
