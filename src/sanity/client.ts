// The Content Lake client, unauthenticated: the dataset is public and the site
// reads only published documents. The draft preview adds a Viewer token per
// request (src/sanity/fetch.ts), never here.
import { createClient } from "next-sanity";
import { apiVersion, dataset, projectId } from "./env";

/**
 * How long a read may take: ten seconds, where the library's default is five
 * minutes. A Content Lake that hangs fails the re-render, and Next keeps the
 * last good page, rather than holding it open; at build it fails the build.
 */
export const SANITY_TIMEOUT_MS = 10_000;

export const client = createClient({
  projectId,
  dataset,
  apiVersion,
  // The live API, not the CDN: reads happen only at build and after a
  // publish, a handful a day, and the CDN could hand back the version just
  // replaced.
  useCdn: false,
  perspective: "published",
  timeout: SANITY_TIMEOUT_MS,
});
