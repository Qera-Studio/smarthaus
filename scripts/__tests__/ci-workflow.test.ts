/**
 * @jest-environment node
 */
// The gate guards itself. Branch protection names these jobs as required
// checks, so a renamed or deleted job silently stops being enforced: GitHub
// waits forever for a check that never reports, and an admin clicks through.
// These tests fail first. Read as text on purpose: no YAML dependency, and the
// assertions are about what is written, which is what GitHub runs.
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..", "..");
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");

const workflow = read(".github/workflows/ci.yml");
const prePush = read(".husky/pre-push");
const preCommit = read(".husky/pre-commit");
const pkg = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
const playwright = read("playwright.config.ts");

// Everything under `jobs:` split into one block per job id.
function jobs(): Map<string, string> {
  const body = workflow.slice(workflow.indexOf("\njobs:\n") + 7);
  const out = new Map<string, string>();
  const re = /^ {2}([a-z0-9-]+):\n/gm;
  const starts = [...body.matchAll(re)];
  starts.forEach((m, i) => {
    const end = i + 1 < starts.length ? starts[i + 1]!.index : body.length;
    out.set(m[1]!, body.slice(m.index, end));
  });
  return out;
}

const JOBS = jobs();
const job = (id: string) => {
  const block = JOBS.get(id);
  if (!block) throw new Error(`job ${id} missing from ci.yml`);
  return block;
};
/** Every job but `owner` leaves `secret` out, each job checked on its own. */
function onlyIn(owner: string, secret: string) {
  for (const [id, block] of JOBS) {
    if (id !== owner) expect({ id, hasKey: block.includes(secret) }).toEqual({ id, hasKey: false });
  }
}

// The required checks, as GitHub will display them. AGENTS.md lists the same.
const REQUIRED_CHECKS = [
  "static",
  "unit",
  "e2e (Desktop Chrome)",
  "e2e (iPhone 17)",
  "e2e (Galaxy S24)",
  "e2e-extra",
  "lighthouse",
];

describe("triggers", () => {
  it("runs on pull requests into main, the one branch", () => {
    expect(workflow).toMatch(/pull_request:\n\s+branches: \[main\]/);
  });

  it("runs on pushes to main", () => {
    expect(workflow).toMatch(/push:\n\s+branches: \[main\]/);
  });

  it("holds only read access to the repository", () => {
    expect(workflow).toMatch(/permissions:\n\s+contents: read/);
    expect(workflow).not.toMatch(/contents: write|pull-requests: write/);
  });
});

describe("the required checks exist under the names branch protection uses", () => {
  it("has exactly the five required jobs, plus delivery and workers", () => {
    expect([...JOBS.keys()].sort()).toEqual([
      "delivery",
      "e2e",
      "e2e-extra",
      "lighthouse",
      "static",
      "unit",
      "workers",
    ]);
  });

  it.each(["static", "unit", "e2e-extra", "lighthouse"])("names job %s after itself", (id) => {
    expect(job(id)).toContain(`name: ${id}\n`);
  });

  it("names each e2e matrix leg after its project", () => {
    expect(job("e2e")).toContain("name: e2e (${{ matrix.project }})");
  });

  it("lists every required check in AGENTS.md", () => {
    const agents = read("AGENTS.md");
    for (const check of REQUIRED_CHECKS) expect(agents).toContain(`\`${check}\``);
  });
});

describe("nothing in the gate can be quietly skipped", () => {
  it("never continues on error", () => {
    expect(workflow).not.toContain("continue-on-error");
  });

  it("swallows a failure only in the summary step, which reports and never gates", () => {
    const swallowed = workflow.split("\n").filter((line) => line.includes("|| true"));
    expect(swallowed).toHaveLength(1);
    const summary = job("unit").slice(job("unit").indexOf("name: Ratio summary"));
    expect(summary.split("\n- ")[0]).toContain("|| true");
  });

  it("never skips a job with an always-false condition", () => {
    expect(workflow).not.toMatch(/if:\s*(false|\$\{\{\s*false\s*\}\})/);
  });

  it("keeps e2e legs independent so one failing device does not hide the others", () => {
    expect(job("e2e")).toContain("fail-fast: false");
  });

  it("installs from the lockfile in every job", () => {
    for (const id of JOBS.keys()) expect(job(id)).toContain("pnpm install --frozen-lockfile");
  });
});

describe("static", () => {
  it.each(["pnpm lint", "pnpm typecheck", "pnpm build", "node scripts/assert-layer-order.mjs"])(
    "runs %s",
    (cmd) => {
      expect(job("static")).toContain(cmd);
    },
  );

  it("asserts layer order after the build, not before", () => {
    const s = job("static");
    expect(s.indexOf("pnpm build")).toBeLessThan(s.indexOf("assert-layer-order"));
  });

  it("keeps a CycloneDX bill of materials of what it installed, before anything can fail", () => {
    const s = job("static");
    const sbom = s.indexOf("pnpm sbom --sbom-format cyclonedx");
    expect(sbom).toBeGreaterThan(s.indexOf("pnpm install --frozen-lockfile"));
    expect(sbom).toBeLessThan(s.indexOf("pnpm audit"));
    // The installed tree, not --lockfile-only, which has no licences.
    expect(s).not.toContain("--lockfile-only");
    const upload = s.slice(s.indexOf("upload-artifact", sbom));
    expect(upload).toMatch(/name: sbom\n\s+path: \$\{\{ runner\.temp \}\}\/sbom\.cdx\.json/);
  });

  it("holds both budgets to the build, the JS one raw", () => {
    const s = job("static");
    for (const cmd of ["node scripts/css-budget.mjs", "node scripts/js-budget.mjs"]) {
      expect(s).toContain(cmd);
      expect(s.indexOf("pnpm build")).toBeLessThan(s.indexOf(cmd));
    }
  });
});

describe("unit", () => {
  it("fetches full history so the base commit exists", () => {
    expect(job("unit")).toContain("fetch-depth: 0");
  });

  it("runs Jest with coverage, then the coverage gate, then the ratio", () => {
    const u = job("unit");
    const order = ["pnpm test:coverage", "scripts/coverage-gate.mjs", "scripts/test-ratio.mjs"].map(
      (c) => u.indexOf(c),
    );
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("compares pull requests against their target branch", () => {
    expect(job("unit")).toContain('echo "ref=origin/${{ github.base_ref }}"');
  });

  it("compares pushes against the previous commit, and treats a new branch as having no base", () => {
    const u = job("unit");
    expect(u).toContain("github.event.before");
    expect(u).toContain("0000000000000000000000000000000000000000");
  });

  it("passes the base to both gates", () => {
    const u = job("unit");
    expect(u).toContain('coverage-gate.mjs --base "${{ steps.base.outputs.ref }}"');
    expect(u).toContain('test-ratio.mjs --base "${{ steps.base.outputs.ref }}"');
  });
});

describe("e2e", () => {
  function projectNames() {
    return [...playwright.matchAll(/name: "([^"]+)"/g)].map((m) => m[1]);
  }

  it("covers every device project in playwright.config.ts, and only those", () => {
    // Every project except the tagged ones, which have their own jobs.
    const devices = projectNames().filter(
      (n) => n !== "forced-colors" && n !== "zoom-200" && n !== "delivery",
    );
    expect(job("e2e")).toContain(`project: [${devices.map((d) => `"${d}"`).join(", ")}]`);
  });

  it("runs the two extra projects in e2e-extra", () => {
    expect(projectNames()).toEqual(expect.arrayContaining(["forced-colors", "zoom-200"]));
    expect(job("e2e-extra")).toContain("--project forced-colors --project zoom-200");
  });

  // Production keeps the chat off, so the footer's checks also run on the
  // WhatsApp square that holds the chat's corner then (2.1.0 item 23).
  describe("with the chat off", () => {
    const step = () => {
      const extra = job("e2e-extra");
      return extra.slice(extra.indexOf("- name: The footer with the chat off"));
    };

    it("runs both chat-off projects in e2e-extra, on a build without the chat", () => {
      expect(step()).toContain(
        'playwright test --project "chat-off Desktop Chrome" --project "chat-off Galaxy S24"',
      );
      expect(step()).toMatch(/env:\n\s+E2E_CHAT: "off"/);
    });

    it("runs them after the extra projects, whose chat tests need the chat on", () => {
      const extra = job("e2e-extra");
      expect(extra.indexOf("--project forced-colors")).toBeLessThan(
        extra.indexOf("The footer with the chat off"),
      );
    });

    it("builds without the chat's settings only when asked", () => {
      expect(playwright).toContain('const CHAT_OFF = process.env.E2E_CHAT === "off";');
      expect(playwright).toContain('${CHAT_OFF ? "" : CHAT_ENV}');
    });

    it("has the chat-off projects only on a chat-off build, running the footer's checks alone", () => {
      expect(playwright).toMatch(
        /\.\.\.\(CHAT_OFF\s*\?\s*\["Desktop Chrome", "Galaxy S24"\]\.map\(\(device\) => \(\{\s*name: `chat-off \$\{device\}`/,
      );
      expect(playwright).toContain("testMatch: /footer-banner\\.spec\\.ts/,");
    });

    it("installs only Chromium, which both chat-off devices run", () => {
      expect(job("e2e-extra")).toContain("playwright install --with-deps chromium");
    });
  });

  it.each(["RESEND_API_KEY", "LEAD_EMAIL", "LEAD_FROM_EMAIL"])(
    "does not hand the device jobs the %s secret: their emails go to the sink",
    (name) => {
      expect(job("e2e")).not.toContain(`secrets.${name}`);
    },
  );

  it("installs WebKit, which the iPhone project needs", () => {
    expect(job("e2e")).toContain("playwright install --with-deps chromium webkit");
  });

  it("uploads the report and traces when a leg fails", () => {
    expect(job("e2e")).toContain("if: failure()");
    expect(job("e2e")).toContain("playwright-report/");
  });

  it("sets CI so Playwright forbids .only", () => {
    expect(job("e2e")).toContain('CI: "true"');
    expect(playwright).toContain("forbidOnly: CI");
  });

  it("fails the build on a flaky test, not only on a failing one", () => {
    // Decided 2026-09-26: a pass on retry is still a failure.
    expect(playwright).toContain("failOnFlakyTests: CI");
  });
});

describe("lighthouse", () => {
  it("uploads the reports, which v4 skips as a hidden folder unless told", () => {
    expect(job("lighthouse")).toContain("path: .lighthouseci/");
    expect(job("lighthouse")).toContain("include-hidden-files: true");
  });

  it("runs the calibrated script, so every runner emulates the same phone", () => {
    expect(pkg.scripts["test:lhci"]).toBe("node scripts/lighthouse-calibrated.mjs");
  });

  it("builds before auditing, because lhci starts the built server", () => {
    const l = job("lighthouse");
    expect(l.indexOf("pnpm build")).toBeGreaterThan(0);
    expect(l.indexOf("pnpm build")).toBeLessThan(l.indexOf("pnpm test:lhci"));
  });
});

describe("every command the workflow calls exists", () => {
  it.each(["lint", "typecheck", "build", "test:coverage", "test:lhci"])(
    "package.json has %s",
    (name) => {
      expect(pkg.scripts[name]).toBeTruthy();
    },
  );

  it.each(["test-ratio.mjs", "coverage-gate.mjs", "assert-layer-order.mjs"])(
    "scripts/%s exists",
    (file) => {
      expect(existsSync(path.join(ROOT, "scripts", file))).toBe(true);
    },
  );

  it("generates Next's route types before type-checking, so a fresh clone passes", () => {
    // PageProps and LayoutProps are globals Next writes into .next/types. CI
    // clones have no .next; without typegen, tsc failed there and passed
    // locally on a stale build (first CI run, 2026-09-26).
    expect(pkg.scripts["typecheck"]).toBe("next typegen && tsc --noEmit");
  });

  it("pre-commit type-checks through the same script", () => {
    const staged = (
      JSON.parse(read("package.json")) as { "lint-staged": Record<string, string[]> }
    )["lint-staged"];
    expect(staged["*.{ts,tsx}"]).toEqual(["bash -c 'pnpm typecheck'"]);
  });

  it("measures coverage with the reporter the gate reads", () => {
    expect(read("jest.config.ts")).toContain('"json-summary"');
  });

  it("keeps a coverage baseline for the floor", () => {
    const baseline = JSON.parse(read("coverage-baseline.json"));
    for (const metric of ["lines", "statements", "functions", "branches"]) {
      expect(typeof baseline[metric]).toBe("number");
    }
  });
});

describe("local hooks", () => {
  it("pre-push runs the fast half of the gate against the base", () => {
    for (const cmd of [
      "pnpm typecheck",
      "pnpm test:coverage",
      'coverage-gate.mjs --base "$BASE"',
      'test-ratio.mjs --base "$BASE"',
    ]) {
      expect(prePush).toContain(cmd);
    }
  });

  it("pre-push stops at the first failure", () => {
    expect(prePush).toMatch(/^set -e$/m);
  });

  it("pre-push is executable, or git ignores it", () => {
    expect(statSync(path.join(ROOT, ".husky/pre-push")).mode & 0o111).not.toBe(0);
  });

  it("pre-commit still runs lint-staged", () => {
    expect(preCommit.trim()).toBe("pnpm lint-staged");
  });
});

describe("dependency monitoring", () => {
  const dependabot = read(".github/dependabot.yml");

  it("watches npm and GitHub Actions", () => {
    expect(dependabot).toContain("package-ecosystem: npm");
    expect(dependabot).toContain("package-ecosystem: github-actions");
  });

  it("names no target branch, so anything it opens goes to main, the one branch", () => {
    expect(dependabot).not.toMatch(/target-branch/);
  });

  it("opens no branches, for either ecosystem, so the repo keeps its one", () => {
    expect(dependabot.match(/open-pull-requests-limit: 0/g)).toHaveLength(2);
    expect(dependabot).not.toMatch(/open-pull-requests-limit: [1-9]/);
  });
});

describe("the delivery job", () => {
  it.each(["RESEND_API_KEY", "LEAD_EMAIL", "LEAD_FROM_EMAIL"])(
    "gives the %s secret to the step that sends and to no other",
    (name) => {
      // Split at each step's dash, so the job's own env (before the first) is left out.
      const holding = job("delivery")
        .split(/^ {6}- /m)
        .slice(1)
        .filter((step) => step.includes(`secrets.${name}`));
      expect(holding).toHaveLength(1);
      expect(holding[0]).toMatch(/^name: One real email through Resend\n/);
      expect(holding[0]).toContain(`\n        env:\n`);
      expect(holding[0]).toContain(`\n          ${name}: \${{ secrets.${name} }}\n`);
    },
  );

  it("turns the mail sink off, so its one email is sent for real", () => {
    expect(job("delivery")).toContain('E2E_REAL_MAIL: "1"');
  });

  it("runs only the delivery project", () => {
    expect(job("delivery")).toContain("playwright test --project delivery");
  });

  it("is named delivery and is not one of the required checks", () => {
    expect(job("delivery")).toContain("name: delivery\n");
    expect(REQUIRED_CHECKS).not.toContain("delivery");
  });

  it("is not allowed to fail quietly either", () => {
    expect(job("delivery")).not.toContain("continue-on-error");
  });

  it("is the only job holding the Resend key", () => {
    onlyIn("delivery", "RESEND_API_KEY");
  });
});

describe("the workers job (2.1.0 runs on Cloudflare)", () => {
  it("builds the Worker the way the deploy does", () => {
    expect(job("workers")).toContain("run: pnpm cf:build");
  });

  it("runs the deploy's env guard on that build", () => {
    expect(job("workers")).toContain("run: node scripts/worker-env-guard.mjs");
  });

  it("serves the build as a local preview, never as production", () => {
    expect(job("workers")).toContain("pnpm cf:preview --port 8787");
    expect(job("workers")).not.toMatch(/cf:deploy|wrangler deploy|CLOUDFLARE_API_TOKEN/);
  });

  it("checks pages, the redirect, a 404 and the webhook", () => {
    for (const line of ["check / 200", "check /pricing 308", "check /nothing-here 404"]) {
      expect(job("workers")).toContain(line);
    }
    expect(job("workers")).toContain("-X POST http://localhost:8787/api/revalidate");
  });

  // Checklist 84: headers() in next.config.ts reaches only the pages there.
  it("checks the pages' security headers, the CSP among them, on / and /ar", () => {
    expect(job("workers")).toContain("for page in / /ar; do");
    for (const name of [
      "strict-transport-security",
      "x-content-type-options",
      "x-frame-options",
      "cross-origin-opener-policy",
      "cross-origin-resource-policy",
      "content-security-policy",
      "content-security-policy-report-only",
    ]) {
      expect(job("workers")).toMatch(new RegExp(`for name in [^\\n]*\\b${name}( |;)`));
    }
  });

  // Checklist 264: the Studio is static files, so the Worker's assets and
  // src/lib/studio-assets.ts serve it, never next.config.ts.
  it("checks the static Studio: its redirect, its page, a route, a missing file and their headers", () => {
    for (const line of [
      "check /studio 307",
      "check /studio/ 200",
      "check /studio/structure 200",
      "check /studio/static/not-there.js 404",
      "for page in /studio/ /studio/structure; do",
      'want "$page" content-security-policy sanity-cdn.com',
      'want "$page" x-robots-tag noindex',
    ]) {
      expect(job("workers")).toContain(line);
    }
    for (const name of ["referrer-policy", "permissions-policy", "reporting-endpoints"]) {
      expect(job("workers")).toMatch(new RegExp(`for name in [^\\n]*\\b${name}( |;)`));
    }
  });

  it("checks the files public/_headers covers: a chunk and a hero picture", () => {
    expect(job("workers")).toContain('want "$chunk" cache-control immutable');
    expect(job("workers")).toContain('want "$chunk" x-content-type-options nosniff');
    expect(job("workers")).toContain("want /hero/glass/ground.webp cache-control max-age=86400");
    expect(job("workers")).toContain(
      "want /hero/glass/ground.webp strict-transport-security max-age=63072000",
    );
  });

  it("checks /_next/image's headers, and refuses a Sanity picture with a query string", () => {
    expect(job("workers")).toContain(
      'want "/_next/image?url=%2Fcontact-dubai-skyline.jpg&w=640&q=75" x-content-type-options nosniff',
    );
    expect(job("workers")).toContain('check "/_next/image?url=$sanity&w=640&q=75" 200');
    expect(job("workers")).toContain('check "/_next/image?url=$sanity%3Fw%3D11&w=640&q=75" 400');
  });

  it("marks a missing header as a failure without stopping the run", () => {
    expect(job("workers")).toMatch(/want\(\) \{[\s\S]*?fail=1[\s\S]*?\n {10}\}/);
  });

  it("fails after reporting every check, not at the first", () => {
    expect(job("workers")).toContain("exit $fail");
  });

  it("is named workers and is not a required check until the cutover", () => {
    expect(job("workers")).toContain("name: workers\n");
    expect(REQUIRED_CHECKS).not.toContain("workers");
  });
});

describe("the qera-system checkout", () => {
  it("fetches the submodule in the unit job, which the docs-consistency test reads", () => {
    expect(job("unit")).toContain("submodules: true");
    expect(job("unit")).toContain("ssh-key: ${{ secrets.QERA_SYSTEM_DEPLOY_KEY }}");
  });

  it("gives the deploy key to the unit job alone", () => {
    onlyIn("unit", "QERA_SYSTEM_DEPLOY_KEY");
  });
});

describe("the mail sink in playwright.config.ts", () => {
  it("hands the web server the sink unless real mail is asked for", () => {
    expect(playwright).toContain('const REAL_MAIL = process.env.E2E_REAL_MAIL === "1";');
    expect(playwright).toContain("E2E_MAIL_SINK=${MAIL_SINK}");
    expect(playwright).toContain("${SINK_ENV}pnpm start");
  });

  it("clears the sink before each run", () => {
    expect(playwright).toContain("rm -rf ${MAIL_SINK} &&");
  });

  it("keeps @delivery out of the device projects and in its own project", () => {
    expect(playwright).toMatch(/const EXTRA_TAGS = \/[^/]*@delivery[^/]*\//);
    expect(playwright).toMatch(/name: "delivery",[\s\S]*?grep: \/@delivery\//);
    // Only when real mail is on, so a plain local run never includes it.
    expect(playwright).toMatch(/\.\.\.\(REAL_MAIL\s*\?\s*\[\s*\{\s*name: "delivery"/);
  });
});

describe("supply chain (Security System §12)", () => {
  const workspace = read("pnpm-workspace.yaml");
  const dependabot = read(".github/dependabot.yml");

  it("audits the shipped dependencies for high and critical advisories", () => {
    expect(job("static")).toContain("pnpm audit --prod --audit-level high");
  });

  it("audits before building, so a flagged tree fails fast", () => {
    expect(job("static").indexOf("pnpm audit")).toBeLessThan(job("static").indexOf("pnpm build"));
  });

  it("never resolves a release younger than three days", () => {
    expect(workspace).toMatch(/^minimumReleaseAge: 4320$/m);
  });

  // esbuild and workerd came with wrangler (2026-12-14): both ship their
  // binaries as platform packages, and the Worker builds and runs without
  // their scripts.
  it("keeps the install-script allowlist to the five reviewed entries", () => {
    const entries = workspace.match(/^ {2}'?[@\w/.-]+'?: (true|false)$/gm) ?? [];
    expect(entries.map((e) => e.trim())).toEqual([
      "'@parcel/watcher': true",
      "esbuild: false",
      "sharp: false",
      "unrs-resolver: false",
      "workerd: false",
    ]);
  });

  it("makes Dependabot wait the same three days, for both ecosystems", () => {
    expect(dependabot.match(/cooldown:\n\s+default-days: 3/g)).toHaveLength(2);
  });

  it("installs from the lockfile everywhere, never resolving afresh in CI", () => {
    for (const [id, block] of JOBS) {
      if (block.includes("pnpm install")) {
        expect({ id, frozen: block.includes("pnpm install --frozen-lockfile") }).toEqual({
          id,
          frozen: true,
        });
      }
    }
  });
});

describe("the nightly backup", () => {
  const backup = read(".github/workflows/backup.yml");

  it("runs every night and on demand", () => {
    expect(backup).toMatch(/schedule:\n\s+- cron: "30 23 \* \* \*"/);
    expect(backup).toContain("workflow_dispatch:");
  });

  it("exports production without a token, refuses a draft, and keeps the files 30 days", () => {
    expect(backup).toContain("api.sanity.io/v2025-02-19/data/export/production");
    expect(backup).not.toMatch(/secrets\./);
    expect(backup).toMatch(/grep -q '"_id":"drafts\\\.'.*exit 1/);
    expect(backup).toContain("retention-days: 30");
  });

  it("reads the repository and nothing else", () => {
    expect(backup).toMatch(/^permissions:\n {2}contents: read\n/m);
  });

  it("has a script for the full backup taken by hand before a production write", () => {
    const script = read("scripts/backup-sanity.sh");
    expect(script).toContain("sanity dataset export production");
    expect(statSync(path.join(ROOT, "scripts/backup-sanity.sh")).mode & 0o111).not.toBe(0);
  });
});
