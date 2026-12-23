/**
 * Writes the seed as NDJSON for `sanity dataset import`. Run under Jest, which
 * already compiles the schema's TypeScript:
 *
 *   pnpm sanity:seed            # writes sanity/seed/out/seed.ndjson
 *   pnpm exec sanity dataset import sanity/seed/out/seed.ndjson ci --replace
 *
 * Never into production, whose source of truth is the Studio: an import
 * would overwrite every edit made there.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { BLOG_SEED, SEED, SOLUTION_SEED } from ".";
import { toDocument, type SeedEntry } from "./to-documents";
import { arabicCopy, arabicFile } from "./ar";

/** A document with its Arabic beside its English, as the ci dataset holds it. */
const bilingual = (entry: SeedEntry) => toDocument(entry, arabicCopy(entry, arabicFile(entry.id)));

it("writes the seed as NDJSON", () => {
  const out = path.join(__dirname, "out");
  mkdirSync(out, { recursive: true });
  const docs = SEED.map(bilingual);
  writeFileSync(
    path.join(out, "seed.ndjson"),
    `${docs.map((d) => JSON.stringify(d)).join("\n")}\n`,
  );
  expect(docs).toHaveLength(SEED.length);
});

// The blog's documents alone, for production's one blog import: new documents
// only, without --replace, so nothing that exists there can be touched.
//
//   pnpm exec sanity dataset import sanity/seed/out/blog.ndjson production
it("writes the blog's documents on their own", () => {
  const out = path.join(__dirname, "out");
  mkdirSync(out, { recursive: true });
  const docs = BLOG_SEED.map((entry) => toDocument(entry));
  writeFileSync(
    path.join(out, "blog.ndjson"),
    `${docs.map((d) => JSON.stringify(d)).join("\n")}\n`,
  );
  expect(docs.every((d) => d._type === "post" || d._type === "blogPage")).toBe(true);
});

it("writes the solution pages on their own", () => {
  const out = path.join(__dirname, "out");
  mkdirSync(out, { recursive: true });
  const docs = SOLUTION_SEED.map((entry) => toDocument(entry));
  writeFileSync(
    path.join(out, "solutions.ndjson"),
    `${docs.map((d) => JSON.stringify(d)).join("\n")}\n`,
  );
  expect(docs.length).toBeGreaterThan(0);
  expect(docs.every((d) => d._type === "solutionPage")).toBe(true);
});
