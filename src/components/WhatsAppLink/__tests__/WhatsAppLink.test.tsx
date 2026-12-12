import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { NEW_TAB, pageMessage, SITE_URL } from "../../../lib/contact";
import { WhatsAppLink } from "../WhatsAppLink";

let pathname: string | null = "/solutions/cameras";
jest.mock("next/navigation", () => ({ usePathname: () => pathname }));

const NUMBER = "971543755150";
const href = (path: string) =>
  `https://wa.me/${NUMBER}?text=${encodeURIComponent(pageMessage(path))}`;

describe("pageMessage", () => {
  it("names the page by its full address, so WhatsApp links it", () => {
    expect(pageMessage("/pricing")).toBe(`Hi, I have a question about ${SITE_URL}/pricing`);
  });

  it("gives the homepage as the bare host, without a trailing slash", () => {
    expect(pageMessage("/")).toBe(`Hi, I have a question about ${SITE_URL}`);
  });
});

describe("WhatsAppLink", () => {
  beforeEach(() => {
    pathname = "/solutions/cameras";
  });

  it("starts the message with the page it is on", () => {
    render(<WhatsAppLink number={NUMBER}>WhatsApp us</WhatsAppLink>);
    expect(screen.getByRole("link")).toHaveAttribute("href", href("/solutions/cameras"));
  });

  it("starts with the message it is given instead, line breaks and all", () => {
    render(
      <WhatsAppLink number={NUMBER} text={"Hi Sara (ref AB12)\n\nPrices?"}>
        WhatsApp us
      </WhatsAppLink>,
    );
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      `https://wa.me/${NUMBER}?text=Hi%20Sara%20(ref%20AB12)%0A%0APrices%3F`,
    );
  });

  it("falls back to the page's message when the one given is undefined", () => {
    render(
      <WhatsAppLink number={NUMBER} text={undefined}>
        WhatsApp us
      </WhatsAppLink>,
    );
    expect(screen.getByRole("link")).toHaveAttribute("href", href("/solutions/cameras"));
  });

  it("tells the page it was followed, and still follows it", () => {
    const followed = jest.fn();
    render(
      <WhatsAppLink number={NUMBER} onClick={followed}>
        WhatsApp us
      </WhatsAppLink>,
    );
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    screen.getByRole("link").dispatchEvent(click);
    expect(followed).toHaveBeenCalledTimes(1);
    expect(click.defaultPrevented).toBe(false);
  });

  it("follows the page after a soft navigation", () => {
    const { rerender } = render(<WhatsAppLink number={NUMBER}>WhatsApp us</WhatsAppLink>);
    pathname = "/faq";
    rerender(<WhatsAppLink number={NUMBER}>WhatsApp us</WhatsAppLink>);
    expect(screen.getByRole("link")).toHaveAttribute("href", href("/faq"));
  });

  it("takes the homepage when the path is not known yet", () => {
    pathname = null;
    render(<WhatsAppLink number={NUMBER}>WhatsApp us</WhatsAppLink>);
    expect(screen.getByRole("link")).toHaveAttribute("href", href("/"));
  });

  it("opens a new tab, without handing WhatsApp this page as its opener", () => {
    render(<WhatsAppLink number={NUMBER}>WhatsApp us</WhatsAppLink>);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("says the new tab after its own words, in hidden text", () => {
    render(
      <WhatsAppLink number={NUMBER} className="styled">
        WhatsApp us
      </WhatsAppLink>,
    );
    const link = screen.getByRole("link", { name: "WhatsApp us" + NEW_TAB });
    expect(link).toHaveClass("styled");
    expect(link).not.toHaveAttribute("aria-label");
    expect(link.querySelector(".visually-hidden")).toHaveTextContent(NEW_TAB.trim());
  });

  it("with a label, is named by it and the new tab, with nothing hidden added", () => {
    render(
      <WhatsAppLink number={NUMBER} label="Smarthaus on WhatsApp">
        <svg aria-hidden="true" />
      </WhatsAppLink>,
    );
    const link = screen.getByRole("link", { name: "Smarthaus on WhatsApp" + NEW_TAB });
    expect(link.querySelector(".visually-hidden")).toBeNull();
  });

  it("is in the server's HTML with its message, so it works without JavaScript", () => {
    const html = renderToStaticMarkup(<WhatsAppLink number={NUMBER}>WhatsApp us</WhatsAppLink>);
    expect(html).toContain(`href="${href("/solutions/cameras").replace(/&/g, "&amp;")}"`);
  });
});

describe("WhatsAppLink on a page as it is built and in Arabic", () => {
  const text = () =>
    new URL(screen.getByRole("link").getAttribute("href")!).searchParams.get("text");

  it("never sends the /en a prerendered English page is built at", () => {
    // Found 2026-12-04: the message read smarthaus.ae/en/pricing, a 308.
    pathname = "/en/pricing";
    render(<WhatsAppLink number={NUMBER}>WhatsApp us</WhatsAppLink>);
    expect(text()).toBe(`Hi, I have a question about ${SITE_URL}/pricing`);
  });

  it("sends the homepage, not /en, from the English homepage as it is built", () => {
    pathname = "/en";
    render(<WhatsAppLink number={NUMBER}>WhatsApp us</WhatsAppLink>);
    expect(text()).toBe(`Hi, I have a question about ${SITE_URL}`);
  });

  it("writes the message in Arabic from an Arabic page, with the Arabic page's address", () => {
    pathname = "/ar/pricing";
    render(<WhatsAppLink number={NUMBER}>WhatsApp us</WhatsAppLink>);
    expect(text()).toBe(`مرحبًا، لديّ سؤال عن ${SITE_URL}/ar/pricing`);
  });

  it("gives the Arabic homepage as /ar", () => {
    pathname = "/ar";
    render(<WhatsAppLink number={NUMBER}>WhatsApp us</WhatsAppLink>);
    expect(text()).toBe(`مرحبًا، لديّ سؤال عن ${SITE_URL}/ar`);
  });

  it("says the new tab in Arabic on an Arabic page", () => {
    pathname = "/ar/faq";
    render(<WhatsAppLink number={NUMBER}>واتساب</WhatsAppLink>);
    expect(
      screen.getByRole("link", { name: "واتساب (تُفتح في علامة تبويب جديدة)" }),
    ).toBeInTheDocument();
  });
});

describe("pageMessage in Arabic", () => {
  it("names the Arabic page by its full address", () => {
    expect(pageMessage("/ar/solutions/cameras", "ar")).toBe(
      `مرحبًا، لديّ سؤال عن ${SITE_URL}/ar/solutions/cameras`,
    );
  });
});
