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
});
