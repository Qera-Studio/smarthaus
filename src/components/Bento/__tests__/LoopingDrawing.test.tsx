import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";

import { stubBrowser, type FakeBrowser } from "../../../__tests__/helpers/browser";
import { LoopingDrawing } from "../LoopingDrawing";

/**
 * Which of a drawing's two files is shown, and when there is a button: still
 * first, the loop once a script is there to stop it, still again on a press
 * (WCAG 2.2.2). The files themselves are read in drawings.test.ts.
 */

const LOOP = "/bento/privacy.svg";
const STILL = "/bento/privacy-still.svg";

let browser: FakeBrowser;
beforeEach(() => {
  browser = stubBrowser();
});

const villa = (props: Partial<Parameters<typeof LoopingDrawing>[0]> = {}) => (
  <LoopingDrawing
    src={LOOP}
    width={480}
    height={440}
    alt="A villa"
    stop="Stop the villa moving"
    start="Let the villa move"
    {...props}
  />
);

const picture = (alt = "A villa") => screen.getByAltText<HTMLImageElement>(alt);
const shown = (alt?: string) => picture(alt).getAttribute("src");
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("with a script to stop it", () => {
  it("loops, under a button that says a press stops it", () => {
    render(villa());
    expect(shown()).toBe(LOOP);
    expect(screen.getByRole("button")).toHaveAccessibleName("Stop the villa moving");
  });

  it("shows the still on a press, and the button says a press starts it", () => {
    render(villa());
    press("Stop the villa moving");
    expect(shown()).toBe(STILL);
    expect(screen.getByRole("button")).toHaveAccessibleName("Let the villa move");
  });

  it("starts again on the next press, and stops again on the one after", () => {
    render(villa());
    press("Stop the villa moving");
    press("Let the villa move");
    expect(shown()).toBe(LOOP);
    press("Stop the villa moving");
    expect(shown()).toBe(STILL);
  });

  it("changes the file of one <img>, so the last stays up until the next is in", () => {
    render(villa());
    const before = picture();
    press("Stop the villa moving");
    expect(picture()).toBe(before);
    expect(screen.getAllByRole("img")).toHaveLength(1);
  });

  it("keeps the button that was pressed, so the keyboard's focus stays on it", () => {
    render(villa());
    const button = screen.getByRole("button");
    button.focus();
    press("Stop the villa moving");
    expect(screen.getByRole("button")).toBe(button);
    expect(button).toHaveFocus();
  });

  it("lays the button after the picture, over it, and leaves the picture its own alt", () => {
    render(villa());
    const button = screen.getByRole("button");
    expect(picture().nextElementSibling).toBe(button);
    expect(button).not.toContainElement(picture());
    expect(button).toBeEmptyDOMElement();
    // It is no form's submit.
    expect(button).toHaveAttribute("type", "button");
  });

  it("stops one drawing and not the other, on a page with two", () => {
    render(
      <>
        {villa()}
        {villa({
          src: "/bento/encrypted-link.svg",
          alt: "A padlock",
          stop: "Stop the rings moving",
          start: "Let the rings move",
        })}
      </>,
    );
    press("Stop the rings moving");
    expect(shown("A padlock")).toBe("/bento/encrypted-link-still.svg");
    expect(shown("A villa")).toBe(LOOP);
    press("Stop the villa moving");
    press("Let the rings move");
    expect(shown("A padlock")).toBe("/bento/encrypted-link.svg");
    expect(shown("A villa")).toBe(STILL);
  });

  it("says the words it is given, in Arabic too", () => {
    render(villa({ stop: "أوقف حركة الفيلا", start: "دع الفيلا تتحرّك" }));
    press("أوقف حركة الفيلا");
    expect(screen.getByRole("button")).toHaveAccessibleName("دع الفيلا تتحرّك");
  });
});

describe("the picture", () => {
  it("has its size, its words and a lazy load whichever file it shows", () => {
    render(villa());
    const check = () => {
      expect(picture()).toHaveAttribute("width", "480");
      expect(picture()).toHaveAttribute("height", "440");
      expect(picture()).toHaveAttribute("loading", "lazy");
      expect(picture()).toHaveAccessibleName("A villa");
    };
    check();
    press("Stop the villa moving");
    check();
  });

  it("sits in one box, with the caller's class beside its own", () => {
    const { container, rerender } = render(villa());
    const box = container.firstElementChild!;
    expect(container.children).toHaveLength(1);
    const own = box.className;
    expect(own).toMatch(/^\S+$/);
    rerender(villa({ className: "sized" }));
    expect(box.className).toBe(`${own} sized`);
  });
});

describe("the still, with nothing to press", () => {
  it("is what the server sends, for a visitor without JavaScript", () => {
    const html = renderToString(villa());
    expect(html).toContain(`src="${STILL}"`);
    expect(html).not.toContain(LOOP);
    expect(html).not.toContain("<button");
    expect(html).not.toContain("Stop the villa moving");
  });

  it("is what reduced motion has", () => {
    browser.reduced = true;
    render(villa());
    expect(shown()).toBe(STILL);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("follows the setting while the page is open, a stop outlasting it, and lets go after", () => {
    let still = false;
    const heard = new Set<() => void>();
    const asked: string[] = [];
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: (query: string) => {
        asked.push(query);
        return {
          get matches() {
            return still;
          },
          addEventListener: (_: string, listener: () => void) => heard.add(listener),
          removeEventListener: (_: string, listener: () => void) => heard.delete(listener),
        };
      },
    });
    const change = (to: boolean) =>
      act(() => {
        still = to;
        heard.forEach((listener) => listener());
      });

    const { unmount } = render(villa());
    expect(asked).toEqual(["(prefers-reduced-motion: reduce)"]);
    expect(shown()).toBe(LOOP);
    change(true);
    expect(shown()).toBe(STILL);
    expect(screen.queryByRole("button")).toBeNull();
    change(false);
    expect(shown()).toBe(LOOP);

    press("Stop the villa moving");
    change(true);
    change(false);
    expect(shown()).toBe(STILL);
    expect(screen.getByRole("button")).toHaveAccessibleName("Let the villa move");
    unmount();
    expect(heard.size).toBe(0);
  });
});
