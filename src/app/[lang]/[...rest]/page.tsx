import { notFound } from "next/navigation";

/**
 * Every address no page answers: the rewrite in next.config.ts sends /fr to
 * /en/fr, and this gives it the 404 in its language, inside the site's layout.
 */
export default function Unknown(): never {
  notFound();
}
