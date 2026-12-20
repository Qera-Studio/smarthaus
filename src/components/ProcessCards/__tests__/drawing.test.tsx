import { render } from "@testing-library/react";
import { drawing, propName } from "../drawing";
import DRAWINGS from "../drawings.json";

/**
 * The markup as the HTML serialiser writes it back: double quotes, every
 * element closed by its own tag, and no space between tags, which SVG ignores.
 */
const normal = (svg: string) =>
  svg
    .replace(/'/g, '"')
    .replace(/<([a-z]+)([^>]*?)\s*\/>/gi, "<$1$2></$1>")
    .replace(/>\s+</g, "><")
    .trim();

describe("drawing", () => {
  it.each(Object.keys(DRAWINGS))("draws %s back exactly as written", (name) => {
    const svg = DRAWINGS[name as keyof typeof DRAWINGS];
    const { container } = render(drawing(svg));
    expect(container.innerHTML).toBe(normal(svg));
  });

  // The reason it exists (2026-12-19): a soft navigation renders on the
  // client, and innerHTML is a Trusted Types sink the default policy refuses.
  it("writes nothing through innerHTML, on the client as on the server", () => {
    const sink = jest.spyOn(Element.prototype, "innerHTML", "set");
    for (const svg of Object.values(DRAWINGS)) render(drawing(svg));
    expect(sink).not.toHaveBeenCalled();
    sink.mockRestore();
  });

  it("returns the drawing's own svg, its parts at their depth", () => {
    const { container } = render(
      drawing(
        "<svg viewBox='0 0 4 4'><g data-part='scan'><line x1='0' x2='4'/><circle r='1'/></g><path d='M0 0'/></svg>",
      ),
    );
    const svg = container.firstElementChild!;
    expect(svg.tagName).toBe("svg");
    expect(svg.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(svg.getAttribute("viewBox")).toBe("0 0 4 4");
    expect(Array.from(svg.children, (child) => child.tagName)).toEqual(["g", "path"]);
    const part = svg.querySelector("[data-part=scan]")!;
    expect(Array.from(part.children, (child) => child.tagName)).toEqual(["line", "circle"]);
    expect(part.querySelector("line")!.getAttribute("x2")).toBe("4");
  });

  it("keeps an attribute's value whole, spaces and signs included", () => {
    const { container } = render(
      drawing(
        "<svg><polygon points='1,2 3,-4 5.5,6' stroke-dasharray='0.16 1' stroke-dashoffset='-1'/></svg>",
      ),
    );
    const polygon = container.querySelector("polygon")!;
    expect(polygon.getAttribute("points")).toBe("1,2 3,-4 5.5,6");
    expect(polygon.getAttribute("stroke-dasharray")).toBe("0.16 1");
    expect(polygon.getAttribute("stroke-dashoffset")).toBe("-1");
  });

  it("closes an element by its own tag as well as by a slash", () => {
    const { container } = render(drawing("<svg><g><line x1='1'></line></g><g/></svg>"));
    expect(container.innerHTML).toBe('<svg><g><line x1="1"></line></g><g></g></svg>');
  });

  it("hides the drawing as its source does, from a screen reader and from Tab", () => {
    const { container } = render(drawing(DRAWINGS["01-inspect.svg"]));
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("focusable", "false");
  });
});

describe("propName", () => {
  it.each([
    ["stroke-width", "strokeWidth"],
    ["stroke-linecap", "strokeLinecap"],
    ["stroke-dasharray", "strokeDasharray"],
    ["fill-opacity", "fillOpacity"],
    ["viewBox", "viewBox"],
    ["pathLength", "pathLength"],
    ["x1", "x1"],
    ["data-part", "data-part"],
    ["data-order", "data-order"],
    ["aria-hidden", "aria-hidden"],
  ])("names %s as React does: %s", (name, prop) => {
    expect(propName(name)).toBe(prop);
  });
});
