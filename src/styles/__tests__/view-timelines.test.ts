/**
 * @jest-environment node
 */

// A view timeline's inset defaults to html's scroll padding, which moves: the
// consent banner's height arrives after hydration, and the chat standing aside
// gives room back (globals.scss). So every one states a zero inset, the
// screen's own edges, and none can run early or late with either (2026-12-13).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(process.cwd(), "src");
const sheets = (readdirSync(root, { recursive: true }) as string[])
  .filter((file) => file.endsWith(".scss"))
  .map((file) => ({ file, scss: readFileSync(join(root, file), "utf8") }));

const timelines = sheets.flatMap(({ file, scss }) =>
  [...scss.matchAll(/^\s*(?:animation-timeline|view-timeline(?:-inset)?):\s*([^;]+);/gm)]
    .filter((m) => /view/.test(m[0]))
    .map((m) => ({ file, value: m[1]!.trim() })),
);

describe("view timelines", () => {
  it("finds the three the site runs: the figures' line, Process's pictures and About's photograph", () => {
    expect(timelines.map(({ file }) => file.split("/").pop()).sort()).toEqual([
      "About.module.scss",
      "Process.module.scss",
      "Stats.module.scss",
    ]);
  });

  it.each(timelines)("$file runs on the screen's own edges", ({ value }) => {
    expect(value).toBe("view(block 0px)");
  });
});
