#!/usr/bin/env node
// Blocking check, run after `opennextjs-cloudflare build` and before any
// deploy (the `cf:build` script, and the deploy workflow).
//
// OpenNext copies every .env file it finds (.env, .env.<mode>, .env.local and
// .env.<mode>.local) into .open-next/cloudflare/next-env.mjs, and that file
// ships inside the Worker. On a machine with .env.local, every server secret
// would go up with the code (found 2026-12-14, on the first local build). CI
// keeps no .env file, and the Worker's secrets are set with
// `wrangler secret put`, so a deploy built in CI embeds nothing. This fails one
// built anywhere else. Only NEXT_PUBLIC_ names may be in it: those are in the
// browser's bundle anyway. It prints names, never values.
//
// Usage: node scripts/worker-env-guard.mjs [--file <path>]

import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const DEFAULT_FILE = ".open-next/cloudflare/next-env.mjs";

/** Every name in any mode's block that is not public, sorted, once each. */
export function secretNames(envModule) {
  const names = new Set();
  for (const block of Object.values(envModule)) {
    for (const name of Object.keys(block ?? {})) {
      if (!name.startsWith("NEXT_PUBLIC_")) names.add(name);
    }
  }
  return [...names].sort();
}

async function main() {
  const argv = process.argv.slice(2);
  let file = DEFAULT_FILE;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--file") file = argv[(i += 1)] ?? "";
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }
  const full = path.resolve(file);
  if (!existsSync(full)) {
    throw new Error(`No Worker build at ${full}. Run \`pnpm cf:build\` first.`);
  }
  const names = secretNames(await import(pathToFileURL(full).href));
  if (names.length > 0) {
    process.stdout.write(
      `Worker env FAIL: the bundle carries server values from a .env file: ${names.join(", ")}.\n` +
        "Build in CI, or move the .env files aside; never deploy this build.\n",
    );
    process.exitCode = 1;
    return;
  }
  process.stdout.write("Worker env PASS: only NEXT_PUBLIC_ names in the bundle.\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 2;
  });
}
