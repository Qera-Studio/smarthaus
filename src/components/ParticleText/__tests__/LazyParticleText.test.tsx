// The particle text reaches a page only when the page shows it: the 404
// boundary sits in every page's tree, and a static import shipped the effect
// with all of them. The effect itself has its own suite (ParticleText.test.tsx);
// here it is stubbed to the heading it renders.
import { render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ElementType } from "react";
import { ParticleText } from "..";

jest.mock("../ParticleText", () => ({
  ParticleText: ({ label, as: Tag = "span" }: { label: string; as?: ElementType }) => (
    <Tag>{label}</Tag>
  ),
}));

const source = readFileSync(join(__dirname, "../LazyParticleText.tsx"), "utf8");

describe("the particle text, loaded where it is shown", () => {
  it("is what the folder exports, so every page that uses it gets it lazily", () => {
    const index = readFileSync(join(__dirname, "../index.ts"), "utf8");
    expect(index.trim()).toBe('export { ParticleText } from "./LazyParticleText";');
  });

  it("imports the effect only on demand, never at the top of the module", () => {
    expect(source).toMatch(/dynamic\(\(\) => import\("\.\/ParticleText"\)/);
    expect(source).not.toMatch(/^import [^\n]*from "\.\/ParticleText"/m);
  });

  it("is a client module, so the import splits into a chunk of its own", () => {
    // next/dynamic splits only from a client component (Next 16's lazy loading guide).
    expect(source.startsWith('"use client";')).toBe(true);
  });

  it("renders the effect with the props it was given, heading and all", async () => {
    render(<ParticleText text="404" label="404" as="h1" />);
    expect(await screen.findByRole("heading", { level: 1, name: "404" })).toBeInTheDocument();
  });

  it("passes a multi-line text and its label through unchanged", async () => {
    render(<ParticleText text={["COMING", "SOON"]} label="Coming soon" as="h1" />);
    expect(await screen.findByRole("heading", { name: "Coming soon" })).toBeInTheDocument();
  });
});
