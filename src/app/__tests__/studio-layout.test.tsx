/**
 * @jest-environment node
 */

/**
 * The Studio's own root layout (2.1.0): the site's pages moved under [lang],
 * each language with its own <html>, and the Studio kept one of its own.
 */
import { renderToStaticMarkup } from "react-dom/server";
import StudioLayout from "../studio/layout";

const html = renderToStaticMarkup(
  <StudioLayout params={Promise.resolve({})}>
    <p>the studio</p>
  </StudioLayout>,
);

describe("the Studio's layout", () => {
  it("is English and left to right, whatever language the site's pages are in", () => {
    expect(html).toMatch(/^<html lang="en" dir="ltr">/);
  });

  it("holds the Studio in one main, with none of the site's chrome", () => {
    expect(html).toBe(
      '<html lang="en" dir="ltr"><head></head><body><main><p>the studio</p></main></body></html>',
    );
    for (const chrome of ["<nav", "<footer", "skip-link", "splash", "application/ld+json"]) {
      expect(html).not.toContain(chrome);
    }
  });
});
