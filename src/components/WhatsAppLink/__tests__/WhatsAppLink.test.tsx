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
