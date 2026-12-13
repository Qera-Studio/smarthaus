/**
 * @jest-environment node
 */
// The guard in front of every Cloudflare deploy. OpenNext copies .env files
// into the Worker (.open-next/cloudflare/next-env.mjs), so a build made beside
// .env.local would ship every server secret with the code (found 2026-12-14).
// Each case runs the real CLI on a bundle written the way OpenNext writes it.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { isolatedEnv } from "../test-support/isolated-env";

const SCRIPT = path.resolve(__dirname, "..", "worker-env-guard.mjs");
const SECRET_VALUE = "re_live_value_that_must_never_print";

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "worker-env-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

// compile-env-files.js in @opennextjs/cloudflare: one export per mode.
function bundle(modes: Partial<Record<"production" | "development" | "test", object>>) {
  const file = path.join(dir, "next-env.mjs");
  writeFileSync(
    file,
    (["production", "development", "test"] as const)
      .map((mode) => `export const ${mode} = ${JSON.stringify(modes[mode] ?? {})};\n`)
      .join(""),
  );
  return file;
}

function run(...args: string[]) {
  const r = spawnSync("node", [SCRIPT, ...args], {
    encoding: "utf8",
    cwd: dir,
    env: isolatedEnv(),
  });
  return { status: r.status, out: r.stdout + r.stderr };
}

describe("a build fit to deploy", () => {
  it("passes the bundle a CI build makes, with no .env file at all", () => {
    const { status, out } = run("--file", bundle({}));
    expect(status).toBe(0);
    expect(out).toContain("Worker env PASS");
  });

  it("passes public names, which the browser's bundle carries anyway", () => {
    const file = bundle({
      production: {
        NEXT_PUBLIC_SANITY_PROJECT_ID: "nqc5m5ls",
        NEXT_PUBLIC_SANITY_DATASET: "production",
      },
    });
    expect(run("--file", file).status).toBe(0);
  });
});

describe("a build that must never deploy", () => {
  it("fails a bundle holding a server secret, and names it", () => {
    const file = bundle({
      production: { NEXT_PUBLIC_SITE_URL: "https://smarthaus.ae", RESEND_API_KEY: SECRET_VALUE },
    });
    const { status, out } = run("--file", file);
    expect(status).toBe(1);
    expect(out).toContain("Worker env FAIL");
    expect(out).toContain("RESEND_API_KEY");
    expect(out).not.toContain("NEXT_PUBLIC_SITE_URL");
  });

  it("never prints a value, only names", () => {
    const { out } = run("--file", bundle({ production: { SANITY_API_TOKEN: SECRET_VALUE } }));
    expect(out).not.toContain(SECRET_VALUE);
  });

  it("checks every mode: all three ship in the Worker, not only production's", () => {
    const { status, out } = run(
      "--file",
      bundle({ development: { ANTHROPIC_API_KEY: SECRET_VALUE } }),
    );
    expect(status).toBe(1);
    expect(out).toContain("ANTHROPIC_API_KEY");
  });

  it("names each secret once, sorted, however many modes repeat it", () => {
    const both = { SANITY_REVALIDATE_SECRET: "a", LEAD_EMAIL: "b" };
    const { out } = run("--file", bundle({ production: both, development: both, test: both }));
    expect(out).toContain("LEAD_EMAIL, SANITY_REVALIDATE_SECRET.");
  });

  it("fails when there is no build, rather than deploying something unchecked", () => {
    const { status, out } = run("--file", path.join(dir, "missing.mjs"));
    expect(status).toBe(2);
    expect(out).toContain("No Worker build");
  });

  it("reads OpenNext's path by default", () => {
    const { status, out } = run();
    expect(status).toBe(2);
    expect(out).toContain(path.join(".open-next", "cloudflare", "next-env.mjs"));
  });

  it("rejects an argument it does not know", () => {
    expect(run("--fiel", "x").status).toBe(2);
  });
});
