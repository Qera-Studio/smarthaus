/**
 * @jest-environment node
 */
// How the site runs on Cloudflare (2.1.0): wrangler.jsonc, open-next.config.ts,
// the cf: scripts and the deploy workflow. Read as written, since that is what
// wrangler and GitHub run.
import { readFileSync } from "node:fs";
import path from "node:path";
import { parseConfigFileTextToJson } from "typescript";

const ROOT = path.resolve(__dirname, "..", "..");
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");

type Wrangler = {
  name: string;
  main: string;
  compatibility_flags: string[];
  assets: { directory: string; binding: string };
  services: { binding: string; service: string }[];
  r2_buckets: { binding: string; bucket_name: string }[];
  d1_databases: { binding: string; database_name: string; database_id?: string }[];
  images: { binding: string };
  ratelimits: { name: string; namespace_id: string; simple: { limit: number; period: number } }[];
  vars: Record<string, string>;
  observability: { enabled: boolean };
  routes: unknown;
  workers_dev: boolean;
  preview_urls: boolean;
};

// wrangler.jsonc carries comments and a trailing comma; TypeScript's own
// tsconfig reader takes both.
const parsed = parseConfigFileTextToJson("wrangler.jsonc", read("wrangler.jsonc"));
const wrangler = parsed.config as Wrangler;
const scripts = (JSON.parse(read("package.json")) as { scripts: Record<string, string> }).scripts;
const deploy = read(".github/workflows/deploy.yml");

describe("wrangler.jsonc", () => {
  it("parses", () => {
    expect(parsed.error).toBeUndefined();
  });

  // The security review of 2026-12-14: the chat's store check and IndexNow
  // read DEPLOY_ENV, and an unset value would let the chat run without its
  // limit store. The Worker's config sets it, so no deploy can leave it out.
  it("tells the Worker it is production", () => {
    expect(wrangler.vars.DEPLOY_ENV).toBe("production");
  });

  it("keeps secrets out of vars: they are set with wrangler secret put", () => {
    expect(Object.keys(wrangler.vars)).toEqual(["DEPLOY_ENV"]);
  });

  it("runs OpenNext's worker through ours, and serves its assets", () => {
    expect(wrangler.main).toBe("worker.js");
    expect(wrangler.assets).toEqual({ directory: ".open-next/assets", binding: "ASSETS" });
  });

  it("wraps OpenNext's built worker with the image cache and the Studio's routes, and nothing else", () => {
    const code = read("worker.js")
      .split("\n")
      .filter((line) => line.trim() && !line.trimStart().startsWith("//"));
    expect(code).toEqual([
      'import openNext from "./.open-next/worker.js";',
      'import { withImageCache } from "./src/lib/image-cache";',
      'import { withStudio } from "./src/lib/studio-assets";',
      "export default withStudio(withImageCache(openNext, () => caches.default));",
    ]);
  });

  it("re-exports no Durable Object, since no binding names one", () => {
    expect(read("worker.js")).not.toMatch(/export \{/);
    expect(read("wrangler.jsonc")).not.toMatch(/durable_objects/);
  });

  it("gives the assets their headers from public/, which the build copies into the assets folder", () => {
    expect(read("public/_headers")).toMatch(/^\/\*$/m);
  });

  it("turns on Node's APIs, which Next needs on workerd", () => {
    expect(wrangler.compatibility_flags).toContain("nodejs_compat");
  });

  it("names its bindings the way OpenNext reads them", () => {
    expect(wrangler.r2_buckets.map((b) => b.binding)).toEqual(["NEXT_INC_CACHE_R2_BUCKET"]);
    expect(wrangler.d1_databases.map((d) => d.binding)).toEqual(["NEXT_TAG_CACHE_D1"]);
    expect(wrangler.images.binding).toBe("IMAGES");
  });

  it("binds the enquiry ceiling the code reads: ten sends a minute", () => {
    expect(wrangler.ratelimits).toEqual([
      { name: "FORM_LIMIT", namespace_id: "1001", simple: { limit: 10, period: 60 } },
    ]);
    expect(read("src/lib/rate-limit.ts")).toContain("env?.FORM_LIMIT");
  });

  it("points the self-reference at this Worker, not another", () => {
    expect(wrangler.services).toEqual([
      { binding: "WORKER_SELF_REFERENCE", service: wrangler.name },
    ]);
  });

  it("names the tag database rather than pinning an id from one account", () => {
    expect(wrangler.d1_databases[0]!.database_name).toBe("smarthaus-tags");
    expect(wrangler.d1_databases[0]!.database_id).toBeUndefined();
  });

  it("keeps its logs, which the runbook reads", () => {
    expect(wrangler.observability.enabled).toBe(true);
  });

  it("answers on smarthaus.ae, and nowhere the zone's rules do not cover", () => {
    expect(wrangler.routes).toEqual([{ pattern: "smarthaus.ae", custom_domain: true }]);
    expect(wrangler.workers_dev).toBe(false);
    expect(wrangler.preview_urls).toBe(false);
  });
});

describe("open-next.config.ts", () => {
  const config = read("open-next.config.ts");

  it("uses the R2 cache and the D1 tag cache that wrangler.jsonc binds", () => {
    expect(config).toContain("incrementalCache: r2IncrementalCache");
    expect(config).toContain("tagCache: d1NextTagCache");
  });

  it("has no queue: nothing revalidates on a timer", () => {
    expect(config).not.toMatch(/^\s*queue\s*:/m);
  });
});

describe("the cf: scripts", () => {
  it("guards a deploy: the env check runs first, and stops it on failure", () => {
    expect(scripts["cf:deploy"]).toBe(
      "node scripts/worker-env-guard.mjs && opennextjs-cloudflare deploy",
    );
  });

  it("previews as something other than production, so nothing local reaches IndexNow", () => {
    expect(scripts["cf:preview"]).toMatch(/--var DEPLOY_ENV:(?!production)\w+/);
  });

  it("builds through OpenNext, which runs the build script, its legal check, the notices and the Studio", () => {
    expect(scripts["cf:build"]).toBe("opennextjs-cloudflare build");
    expect(scripts["build"]).toMatch(
      /^node scripts\/legal-accuracy\.mjs && node scripts\/third-party-notices\.mjs && pnpm build:studio && next build$/,
    );
  });

  // Into public/ before `next build`, so OpenNext copies it into the assets
  // (checklist 264); its page fixed before anything serves it.
  it("builds the Studio as static files into public/studio, then fixes its page", () => {
    expect(scripts["build:studio"]).toBe(
      "sanity build public/studio --yes && node scripts/studio-page.mjs",
    );
  });

  it("deploys through no other script", () => {
    const deployers = Object.entries(scripts).filter(([, cmd]) =>
      /opennextjs-cloudflare deploy|wrangler (deploy|versions)/.test(cmd),
    );
    expect(deployers.map(([name]) => name)).toEqual(["cf:deploy"]);
  });
});

describe("the deploy workflow", () => {
  const runs = deploy
    .split("\n")
    .map((line) => line.trim().replace(/^- /, ""))
    .filter((line) => line.startsWith("run:"));

  it("runs on pushes to main and by hand, nothing else", () => {
    expect(deploy).toMatch(/on:\n {2}push:\n {4}branches: \[main\]\n {2}workflow_dispatch:\n\n/);
  });

  it("deploys main only, even by hand, and only once the account exists", () => {
    expect(deploy).toContain(
      "if: vars.CLOUDFLARE_ACCOUNT_ID != '' && github.ref == 'refs/heads/main'",
    );
  });

  it("never cancels a deploy halfway", () => {
    expect(deploy).toContain("cancel-in-progress: false");
  });

  it("builds from production content", () => {
    expect(deploy).toContain("NEXT_PUBLIC_SANITY_DATASET: production");
  });

  it("builds, then deploys through the guarded script, and nothing else", () => {
    expect(runs).toEqual([
      "run: pnpm install --frozen-lockfile",
      "run: pnpm cf:build",
      "run: pnpm cf:deploy",
    ]);
  });

  it("holds only Cloudflare's token: the Worker's secrets never pass through it", () => {
    expect(deploy.match(/secrets\.\w+/g)).toEqual(["secrets.CLOUDFLARE_API_TOKEN"]);
  });

  // Design's security review, 2026-12-14: in the job's env, every install
  // script and the whole build could read the token.
  it("gives the token to the deploy step alone", () => {
    const token = "CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}";
    expect(deploy.split(token)).toHaveLength(2);
    expect(deploy.indexOf(token)).toBeGreaterThan(deploy.indexOf("- name: Deploy"));
  });

  it("pins every action outside GitHub's own to a commit", () => {
    const thirdParty = [...deploy.matchAll(/uses: ([^\s]+)/g)]
      .map((m) => m[1]!)
      .filter((ref) => !ref.startsWith("actions/"));
    expect(thirdParty.length).toBeGreaterThan(0);
    for (const ref of thirdParty) expect(ref).toMatch(/@[0-9a-f]{40}$/);
  });

  it("holds only read access to the repository", () => {
    expect(deploy).toMatch(/permissions:\n {2}contents: read\n/);
  });
});
