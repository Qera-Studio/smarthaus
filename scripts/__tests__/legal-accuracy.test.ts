/**
 * @jest-environment node
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PROCESSORS, PROMISES, evidenceFor, plainText, problems } from "../legal-accuracy.mjs";
import { LEGAL } from "../../sanity/seed/legal";
import { seedDoc } from "../../sanity/seed";

/**
 * The privacy policy's accuracy gate. It runs before every build against the
 * published policy; here it runs against the seed (the policy as published on
 * 2026-11-11) and against a temporary repo, so each rule is proven both ways.
 */

type Evidence = {
  dep: (n: string) => boolean;
  file: (p: string) => boolean;
  text: (p: string) => string;
  env: (n: string) => boolean;
};

/** The seed in the shape the Content Lake returns: bodies as { en }. */
const published = (doc = LEGAL.privacy) => ({
  ...doc,
  intro: { en: doc.intro ?? [] },
  sections: doc.sections.map((s) => ({ ...s, body: { en: s.body } })),
});

type Body = { body: unknown[] };
/** With its Arabic, as the policy is published once 2.1.0's Arabic is in. */
const bilingual = () => {
  const ar = seedDoc("legal-privacy", "ar") as { intro?: unknown[]; sections: Body[] };
  const doc = published();
  return {
    ...doc,
    intro: { ...doc.intro, ar: ar.intro ?? [] },
    sections: doc.sections.map((s, i) => ({ ...s, body: { ...s.body, ar: ar.sections[i]!.body } })),
  };
};
/** The Arabic half of a policy, its English left as it is. */
const editArabic = (doc: ReturnType<typeof bilingual>, edit: (json: string) => string) => ({
  ...doc,
  sections: doc.sections.map((s) => ({
    ...s,
    body: { ...s.body, ar: JSON.parse(edit(JSON.stringify(s.body.ar))) },
  })),
});

const evidence = (
  installed: string[] = [],
  files: string[] = [],
  config = "",
  vars: string[] = [],
): Evidence => ({
  dep: (n) => installed.includes(n),
  file: (p) => files.includes(p),
  text: () => config,
  env: (n) => vars.includes(n),
});

const today: Evidence = evidence(
  ["@opennextjs/cloudflare", "resend", "sanity"],
  ["src/lib/ga4.ts", "src/lib/clarity.ts"],
);

describe("the privacy policy as published", () => {
  it("matches what the code does today", () => {
    expect(problems(published(), today)).toEqual([]);
  });

  it("holds against this repo, as the build will check it", () => {
    expect(problems(published(), evidenceFor(process.cwd()))).toEqual([]);
  });

  it("names every processor in a table the gate can read", () => {
    const text = plainText(published());
    for (const { name } of PROCESSORS) expect(text).toContain(name);
  });
});

describe("the rules", () => {
  it("fails when there is no policy at all", () => {
    expect(problems(undefined, today)).toEqual([
      "No published privacy policy (legal-privacy) in this dataset.",
    ]);
  });

  it("fails when no table is marked as the processors in use", () => {
    const doc = published();
    const unmarked = JSON.parse(JSON.stringify(doc).replace(/"processorsActive"/g, '"x"'));
    expect(problems(unmarked, today)).toEqual([
      'The privacy policy has no table marked "processorsActive".',
    ]);
  });

  it("fails when a processor the code installs is not in the in-use table", () => {
    const doc = JSON.parse(JSON.stringify(published()).replace('"Sanity"', '"Someone else"'));
    expect(problems(doc, today)).toEqual([
      'Sanity is in use, but the policy\'s "in use" table does not name it.',
    ]);
  });

  // 2.1.0 runs on Cloudflare: its adapter is the evidence of the host.
  it("asks for Cloudflare as the host while the site builds for it", () => {
    const vercel = JSON.parse(
      JSON.stringify(published()).replace('"Cloudflare, Inc."', '"Vercel Inc."'),
    );
    expect(problems(vercel, today)).toEqual([
      'Cloudflare, Inc. is in use, but the policy\'s "in use" table does not name it.',
    ]);
    expect(
      problems(vercel, evidence(["resend", "sanity"], ["src/lib/ga4.ts", "src/lib/clarity.ts"])),
    ).toEqual([]);
  });

  it("never takes the planned Cloudflare Turnstile for the host", () => {
    expect(JSON.stringify(published())).toContain('"Cloudflare Turnstile"');
    expect(problems(published(), today).join(" ")).not.toContain("planned");
  });

  it("asks for Meta and Upstash once the chat's credentials are set, and not before", () => {
    const on = evidence(["resend", "sanity"], ["src/lib/ga4.ts", "src/lib/clarity.ts"], "", [
      "WHATSAPP_TOKEN",
      "KV_REST_API_URL",
    ]);
    expect(problems(published(), on)).toEqual([]);
    const unnamed = JSON.parse(
      JSON.stringify(published())
        .replace('"Meta (WhatsApp Business Platform)"', '"Someone"')
        .replace('"Upstash"', '"Someone else"'),
    );
    expect(problems(unnamed, today)).toEqual([]);
    expect(problems(unnamed, on)).toEqual([
      'Meta (WhatsApp Business Platform) is in use, but the policy\'s "in use" table does not name it.',
      'Upstash is in use, but the policy\'s "in use" table does not name it.',
    ]);
  });

  it("asks for Anthropic once the chat's translation key is set, and not before", () => {
    const missing = 'Anthropic is in use, but the policy\'s "in use" table does not name it.';
    const keyed = evidence(["resend", "sanity"], ["src/lib/ga4.ts", "src/lib/clarity.ts"], "", [
      "ANTHROPIC_API_KEY",
    ]);
    expect(problems(published(), keyed)).toEqual([]);
    const unnamed = JSON.parse(
      JSON.stringify(published()).replace('"Anthropic (Claude)"', '"Someone"'),
    );
    expect(problems(unnamed, today)).toEqual([]);
    expect(problems(unnamed, keyed)).toEqual([missing]);
  });

  it("fails when an installed processor is still listed as planned", () => {
    const withTurnstile = evidence(
      ["resend", "sanity"],
      ["src/lib/ga4.ts", "src/lib/clarity.ts"],
      "frame-src https://challenges.cloudflare.com",
    );
    expect(problems(published(), withTurnstile)).toEqual([
      'Cloudflare Turnstile is in use, but the policy\'s "in use" table does not name it.',
      "Cloudflare Turnstile is in use, but the policy still lists it as planned.",
    ]);
  });

  it.each(PROMISES.map((p: { while: string; says: string }) => [p.while, p.says]))(
    "fails when %s is wired in and the policy drops %p",
    (_tool, says) => {
      const doc = JSON.parse(JSON.stringify(published()).split(says).join("Something else."));
      expect(problems(doc, today)).toEqual([expect.stringContaining(says)]);
    },
  );

  it("asks nothing of a tool's promises once the tool is gone", () => {
    const doc = JSON.parse(
      JSON.stringify(published())
        .split("Google Analytics runs only if you accept analytics.")
        .join(""),
    );
    const withoutGa = evidence(["resend", "sanity"], ["src/lib/clarity.ts"]);
    expect(problems(doc, withoutGa)).toEqual([]);
  });
});

describe("the rules, in the Arabic", () => {
  it("hold for the seed's Arabic as they do for its English", () => {
    expect(problems(bilingual(), today)).toEqual([]);
    expect(problems(bilingual(), evidenceFor(process.cwd()))).toEqual([]);
  });

  it("fail when the Arabic table leaves out a processor the English names", () => {
    const doc = editArabic(bilingual(), (json) =>
      json.replace('"Microsoft (Clarity)"', '"شخص آخر"'),
    );
    expect(problems(doc, today)).toEqual([
      'In the Arabic: Microsoft (Clarity) is in use, but the policy\'s "in use" table does not name it.',
    ]);
  });

  it.each(PROMISES.map((p: { while: string; ar: string }) => [p.while, p.ar]))(
    "fail when %s is wired in and the Arabic drops %p",
    (_tool, says) => {
      const doc = editArabic(bilingual(), (json) => json.split(says).join("شيء آخر."));
      expect(problems(doc, today)).toEqual([
        `In the Arabic: ${_tool} is wired in, but the policy no longer says: "${says}"`,
      ]);
    },
  );

  it("fail in both languages when a planned processor is installed", () => {
    const withTurnstile = evidence(
      ["resend", "sanity"],
      ["src/lib/ga4.ts", "src/lib/clarity.ts"],
      "frame-src https://challenges.cloudflare.com",
    );
    expect(problems(bilingual(), withTurnstile)).toEqual([
      'Cloudflare Turnstile is in use, but the policy\'s "in use" table does not name it.',
      "Cloudflare Turnstile is in use, but the policy still lists it as planned.",
      'In the Arabic: Cloudflare Turnstile is in use, but the policy\'s "in use" table does not name it.',
      "In the Arabic: Cloudflare Turnstile is in use, but the policy still lists it as planned.",
    ]);
  });

  it("read the Arabic's own text and tables", () => {
    expect(plainText(bilingual(), "ar")).toContain("سجلات الخادم");
    expect(plainText(bilingual(), "ar")).not.toContain("Anything you type");
  });
});

describe("evidenceFor, reading a repo", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "legal-accuracy-"));
    writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({ dependencies: { resend: "1" }, devDependencies: { sanity: "6" } }),
    );
    mkdirSync(path.join(root, "src/lib"), { recursive: true });
    writeFileSync(path.join(root, "src/lib/clarity.ts"), "");
    writeFileSync(path.join(root, "next.config.ts"), "challenges.cloudflare.com");
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("sees dependencies of both kinds, files, and file text", () => {
    const ev = evidenceFor(root);
    expect(ev.dep("resend")).toBe(true);
    expect(ev.dep("sanity")).toBe(true);
    expect(ev.dep("three")).toBe(false);
    expect(ev.file("src/lib/clarity.ts")).toBe(true);
    expect(ev.file("src/lib/ga4.ts")).toBe(false);
    expect(ev.text("next.config.ts")).toBe("challenges.cloudflare.com");
    expect(ev.text("missing.ts")).toBe("");
  });

  it("sees a setting only when it has a value", () => {
    const ev = evidenceFor(root, { WHATSAPP_TOKEN: "set", KV_REST_API_URL: "" });
    expect(ev.env("WHATSAPP_TOKEN")).toBe(true);
    expect(ev.env("KV_REST_API_URL")).toBe(false);
    expect(ev.env("CHAT_ALIAS")).toBe(false);
  });

  it("reads the process's own settings when given none", () => {
    process.env.LEGAL_ACCURACY_PROBE = "1";
    try {
      expect(evidenceFor(root).env("LEGAL_ACCURACY_PROBE")).toBe(true);
    } finally {
      delete process.env.LEGAL_ACCURACY_PROBE;
    }
  });

  it("reads a package.json with no dependency lists at all", () => {
    writeFileSync(path.join(root, "package.json"), "{}");
    expect(evidenceFor(root).dep("resend")).toBe(false);
  });
});

describe("plainText", () => {
  it("reads spans and table cells, one space between words", () => {
    const doc = {
      sections: [
        {
          body: {
            en: [{ children: [{ text: "One\n two" }, {}] }, { rows: [{ cells: ["A", "B"] }, {}] }],
          },
        },
        {},
      ],
    };
    expect(plainText(doc)).toBe("One two A B");
  });
});
