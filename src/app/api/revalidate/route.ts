import { revalidateTag } from "next/cache";
import { after, type NextRequest } from "next/server";
import { parseBody } from "next-sanity/webhook";
import { changedSince, notifyIndexNow, RECENT_MS } from "../../../lib/indexnow";
import { SANITY_TAG } from "../../../sanity/env";
import sitemap from "../../sitemap";

/**
 * Sanity's publish webhook: a signed POST expires every cached content fetch.
 * The signature is the only gate, checked before anything happens; an unsigned
 * call changes and learns nothing. Expiry is its only effect, so a replayed
 * valid call costs one re-render and at most one IndexNow notice. No limit
 * per address: Sanity sends everyone's webhooks from the same addresses, so
 * anyone pointing one here could spend ours.
 */
export async function POST(request: NextRequest): Promise<Response> {
  const secret = process.env.SANITY_REVALIDATE_SECRET;
  if (!secret) return new Response(null, { status: 503 });

  // true: wait out Content Lake's eventual consistency, so the re-render reads
  // what was just published rather than the version before it.
  // parseBody reads any body as JSON, signed or not, and throws on one that
  // is not: an answer, not a 500 anyone could cause with a stray header.
  const parsed = await parseBody(request, secret, true).catch(() => null);
  if (!parsed) return new Response(null, { status: 400 });
  if (!parsed.isValidSignature) return new Response(null, { status: 401 });

  // expire: 0, not "max": the editor who just pressed Publish reloads and
  // expects to see it, not the old page once more while the new one renders.
  revalidateTag(SANITY_TAG, { expire: 0 });
  // The changed pages in search go to IndexNow, read after the expiry, so fresh.
  const since = Date.now() - RECENT_MS;
  after(async () => notifyIndexNow(changedSince(await sitemap(), since)));
  return new Response(null, { status: 204 });
}
