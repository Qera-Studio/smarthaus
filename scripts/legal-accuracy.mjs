#!/usr/bin/env node
// The privacy policy's accuracy gate, run before every build.
//
// The policy is written in Sanity, so a test in the repo can no longer read it.
// This reads the published policy from the dataset the build uses and fails
// the build when it no longer matches what the site actually does:
//
//   1. every processor the code installs is named in the "in use" table;
//   2. no processor in the "planned" table is installed yet;
//   3. the promises the policy makes about Clarity and Google Analytics are
//      still there, word for word, while either is wired in.
//
// The same three in the Arabic (2.1.0), once the policy has one: a visitor on
// /ar reads only that. Processors keep their names in Arabic, but for one.
//
// A failure blocks the deploy until the policy is corrected in the Studio (or
// the code is). That is the point: the policy must never fall behind the code.
//
// Usage: node scripts/legal-accuracy.mjs [--root <dir>]
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/** What the site sends data to, and the evidence in the code that it does. */
export const PROCESSORS = [
  { name: "Vercel Inc.", evidence: () => true },
  { name: "Resend", evidence: ({ dep }) => dep("resend") },
  // Hosts the smarthaus.ae mailboxes, where every enquiry lands (the MX record
  // is smtp.google.com). Nothing in the code installs it, so it is always on.
  { name: "Google Workspace", evidence: () => true },
  {
    name: "Vercel Web Analytics and Speed Insights",
    ar: "Vercel Web Analytics وSpeed Insights",
    evidence: ({ dep }) => dep("@vercel/analytics") || dep("@vercel/speed-insights"),
  },
  { name: "Google (Analytics 4)", evidence: ({ file }) => file("src/lib/ga4.ts") },
  { name: "Microsoft (Clarity)", evidence: ({ file }) => file("src/lib/clarity.ts") },
  { name: "Sanity", evidence: ({ dep }) => dep("sanity") },
  {
    name: "Cloudflare Turnstile",
    evidence: ({ text }) => text("next.config.ts").includes("challenges.cloudflare.com"),
  },
  // The chat box (src/lib/chat.ts) is always mounted, but sends nothing to
  // either until its credentials are set, so they are the evidence: setting
  // them in Vercel before the policy names both fails that deploy.
  { name: "Meta (WhatsApp Business Platform)", evidence: ({ env }) => env("WHATSAPP_TOKEN") },
  { name: "Upstash", evidence: ({ env }) => env("KV_REST_API_URL") },
  // Its translator (src/lib/translate.ts) sends every chat message to Claude
  // once the key is set.
  { name: "Anthropic", evidence: ({ env }) => env("ANTHROPIC_API_KEY") },
];

/** Sentences the policy promises while a tool is wired in. */
export const PROMISES = [
  {
    while: "Microsoft (Clarity)",
    says: "Microsoft Clarity runs without cookies until you choose.",
    ar: "يعمل Microsoft Clarity دون ملفات تعريف الارتباط إلى أن تختار.",
  },
  {
    while: "Microsoft (Clarity)",
    says: "Anything you type into a form is masked and never recorded.",
    ar: "كل ما تكتبه في أي نموذج يُحجب ولا يُسجَّل أبدًا.",
  },
  {
    while: "Google (Analytics 4)",
    says: "Google Analytics runs only if you accept analytics.",
    ar: "لا يعمل Google Analytics إلا إذا وافقت على التحليلات.",
  },
];

/**
 * What the repo at `root` installs, and which settings the build has.
 * @param {string} root
 * @param {Record<string, string | undefined>} [vars]
 */
export function evidenceFor(root, vars = process.env) {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  return {
    dep: (name) => Object.hasOwn(deps, name),
    file: (rel) => existsSync(path.join(root, rel)),
    text: (rel) => {
      const full = path.join(root, rel);
      return existsSync(full) ? readFileSync(full, "utf8") : "";
    },
    env: (name) => Boolean(vars[name]),
  };
}

function nodesOf(doc, lang = "en") {
  return [
    ...(doc.intro?.[lang] ?? []),
    ...(doc.sections ?? []).flatMap((s) => s.body?.[lang] ?? []),
  ];
}

/** All the policy's running text in a language, one space between words. */
export function plainText(doc, lang = "en") {
  return nodesOf(doc, lang)
    .flatMap((n) => [
      ...(n.children ?? []).map((c) => c.text ?? ""),
      ...(n.rows ?? []).flatMap((r) => r.cells ?? []),
    ])
    .join(" ")
    .replace(/\s+/g, " ");
}

function rowNames(doc, role, lang) {
  return nodesOf(doc, lang)
    .filter((n) => n._type === "legalTable" && n.role === role)
    .flatMap((n) => (n.rows ?? []).map((r) => r.cells?.[0] ?? ""));
}

/** The problems with a published policy, as sentences. Empty means it holds. */
export function problems(doc, evidence) {
  if (!doc) return ["No published privacy policy (legal-privacy) in this dataset."];
  const installed = PROCESSORS.filter((p) => p.evidence(evidence));
  const out = inLanguage(doc, installed, "en");
  if (nodesOf(doc, "ar").length > 0) out.push(...inLanguage(doc, installed, "ar"));
  return out;
}

function inLanguage(doc, installed, lang) {
  const where = lang === "ar" ? "In the Arabic: " : "";
  const active = rowNames(doc, "processorsActive", lang);
  const planned = rowNames(doc, "processorsPlanned", lang);
  if (active.length === 0) {
    return [`${where}The privacy policy has no table marked "processorsActive".`];
  }
  const out = [];
  for (const p of installed) {
    const own = lang === "ar" ? (p.ar ?? p.name) : p.name;
    if (!active.some((name) => name.includes(own))) {
      out.push(`${where}${p.name} is in use, but the policy's "in use" table does not name it.`);
    }
    if (planned.some((name) => name.includes(own))) {
      out.push(`${where}${p.name} is in use, but the policy still lists it as planned.`);
    }
  }
  const text = plainText(doc, lang);
  for (const promise of PROMISES) {
    const says = lang === "ar" ? promise.ar : promise.says;
    if (installed.some((p) => p.name === promise.while) && !text.includes(says)) {
      out.push(`${where}${promise.while} is wired in, but the policy no longer says: "${says}"`);
    }
  }
  return out;
}

async function fetchPolicy() {
  const project = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ?? "nqc5m5ls";
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET ?? "production";
  const query = encodeURIComponent('*[_id == "legal-privacy"][0]');
  const url = `https://${project}.api.sanity.io/v2026-11-01/data/query/${dataset}?query=${query}&perspective=published`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Sanity answered ${res.status} for the privacy policy`);
  return (await res.json()).result;
}

async function main() {
  const at = process.argv.indexOf("--root");
  const root = at >= 0 ? path.resolve(process.argv[at + 1]) : process.cwd();
  const found = problems(await fetchPolicy(), evidenceFor(root));
  if (found.length > 0) {
    console.error("The privacy policy does not match the code:");
    for (const p of found) console.error(`  - ${p}`);
    console.error("Correct it in the Studio (Legal > Privacy Policy), then build again.");
    process.exit(1);
  }
  console.log("Privacy policy matches the code.");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
