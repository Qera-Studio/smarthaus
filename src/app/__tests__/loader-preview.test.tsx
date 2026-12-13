/**
 * The loader's tuning harness: a page in development, a 404 everywhere a
 * visitor could reach it, and out of search either way.
 */
import { render, screen } from "@testing-library/react";
import { notFound } from "next/navigation";
import LoaderPreviewPage, { metadata } from "../[lang]/loader-preview/page";

jest.mock("next/navigation", () => ({
  notFound: jest.fn(() => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  }),
}));

const env = process.env as Record<string, string | undefined>;
const nodeEnv = env.NODE_ENV;

afterEach(() => {
  env.NODE_ENV = nodeEnv;
});

describe("the loader preview", () => {
  it("is a 404 in production, where previews and the live site run", () => {
    env.NODE_ENV = "production";
    expect(() => LoaderPreviewPage()).toThrow("404");
    expect(notFound).toHaveBeenCalledTimes(1);
  });

  it("asks search engines to leave it out, for the development case the 404 misses", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("shows the loader at three speeds, four sizes and once on ink, in development", () => {
    render(<LoaderPreviewPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Loader preview" })).toBeInTheDocument();
    expect(screen.getAllByRole("status")).toHaveLength(8);
    for (const caption of [
      /^10s/,
      /^4s/,
      /^Production default/,
      "32px at 4s",
      "48px at 4s",
      "64px at 4s",
      "96px at 4s",
      /^On ink, 10s/,
    ]) {
      expect(screen.getByText(caption)).toBeInTheDocument();
    }
  });

  it("leaves the production speed to the stylesheet, so it cannot drift from it", () => {
    const { container } = render(<LoaderPreviewPage />);
    const cycles = Array.from(container.querySelectorAll<HTMLElement>("[style]")).map((el) =>
      el.style.getPropertyValue("--loader-cycle"),
    );
    expect(cycles).toEqual(["10s", "4s", "", "4s", "4s", "4s", "4s", "10s"]);
  });
});
