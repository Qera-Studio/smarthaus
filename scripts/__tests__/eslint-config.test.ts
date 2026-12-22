// The lint config must load for every file ESLint lints. eslint-config-next
// registers jsx-a11y for js, jsx, mjs, ts, tsx, mts and cts, not cjs, and the
// full jsx-a11y rules were spread over every file: the first .cjs in the tree
// stopped `pnpm lint` with "could not find plugin" (exit 2) before it linted
// anything. Code goes in on stdin under the name, so no file is written.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { isolatedEnv } from "../test-support/isolated-env";

const REPO = path.resolve(__dirname, "..", "..");
// The package exports no bin path, so the installed file, as `pnpm lint` runs it.
const ESLINT = path.join(REPO, "node_modules", "eslint", "bin", "eslint.js");

function lint(filename: string, code: string) {
  const run = spawnSync(
    process.execPath,
    [ESLINT, "--stdin", "--stdin-filename", filename, "--format", "json"],
    { cwd: REPO, input: code, encoding: "utf8", env: isolatedEnv() },
  );
  return { status: run.status, stderr: run.stderr, rules: ruleIds(run.stdout) };
}

function ruleIds(json: string): string[] {
  if (!json) return [];
  const [result] = JSON.parse(json) as { messages: { ruleId: string | null }[] }[];
  return result!.messages.map((m) => m.ruleId ?? "");
}

describe("the lint config", () => {
  it("loads for a .cjs file, so one cannot stop the run", () => {
    const run = lint("probe.cjs", "module.exports = {};\n");
    expect(run.stderr).not.toMatch(/could not find plugin/);
    expect(run.status).toBe(0);
  }, 60_000);

  it("still holds a component to the full jsx-a11y rules", () => {
    const run = lint(
      "src/probe.tsx",
      'export const A = () => <div onClick={() => {}} role="button" />;\n',
    );
    expect(run.status).toBe(1);
    // In the recommended set and not in eslint-config-next's subset.
    expect(run.rules).toEqual(
      expect.arrayContaining([
        "jsx-a11y/click-events-have-key-events",
        "jsx-a11y/interactive-supports-focus",
      ]),
    );
  }, 60_000);

  it("refuses `as unknown as` in the site's code, and lets a test force a fake into place", () => {
    const code = "export const n = 1 as unknown as string;\n";
    const site = lint("src/lib/probe.ts", code);
    expect(site.status).toBe(1);
    expect(site.rules).toContain("no-restricted-syntax");
    expect(lint("src/lib/__tests__/probe.test.ts", code).rules).not.toContain(
      "no-restricted-syntax",
    );
    // One cast, which TypeScript checks, is not this.
    expect(lint("src/lib/probe.ts", "export const n = 1 as number;\n").rules).toEqual([]);
  }, 60_000);

  it("refuses an empty catch in the site's code, and takes one that says why it is silent", () => {
    const silent = "export function f(){ try { JSON.parse(''); } catch {} }\n";
    expect(lint("src/lib/probe.ts", silent).rules).toContain("no-empty");
    const said = "export function f(){ try { JSON.parse(''); } catch {\n  // Why.\n} }\n";
    expect(lint("src/lib/probe.ts", said).rules).not.toContain("no-empty");
  }, 60_000);

  // sanity/localize.ts imports lib/safe-href.ts, so safe-href importing it
  // back closes a loop through files on disk.
  it("refuses an import cycle in the site's code, and lets a type-only one pass", () => {
    const back = 'import { localize } from "../sanity/localize";\nexport const f = localize;\n';
    expect(lint("src/lib/safe-href.ts", back).rules).toContain("import/no-cycle");
    const typed =
      'import type { localize } from "../sanity/localize";\nexport type F = typeof localize;\n';
    expect(lint("src/lib/safe-href.ts", typed).rules).not.toContain("import/no-cycle");
  }, 60_000);

  // The patterns gap 83 replaced, as they were. Each took 80 to 520ms on 20,000
  // hostile characters, growing with the square; their replacements take none.
  it("refuses each pattern that backtracked without bound, in the site's code and the scripts", () => {
    const site = [
      String.raw`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`, // visit-check: the email
      String.raw`/<(?=\s*\/?\s*message\b)/gi`, // translate: the visitor's fence
      String.raw`/^(\d+)(.*)$/`, // RollingFigures: a figure and its suffix
      String.raw`/<(\/?)([a-z]+)([^>]*?)(\/?)>/gi`, // drawing: an SVG tag
    ];
    const code = site.map((re, i) => `export const r${i} = ${re};`).join("\n");
    const flagged = (rules: string[]) =>
      rules.filter((rule) => rule === "regexp/no-super-linear-backtracking").length;
    expect(flagged(lint("src/lib/probe.ts", code).rules)).toBe(site.length);
    const layers = String.raw`export const a = /^@layer\s+([^;{]+);/m;
export const b = /@layer\s+([^;{]+)[;{]/g;`; // assert-layer-order
    expect(flagged(lint("scripts/probe.mjs", layers).rules)).toBe(2);
    // A test reads our own files, so it may.
    expect(flagged(lint("src/lib/__tests__/probe.test.ts", code).rules)).toBe(0);
  }, 60_000);
});
