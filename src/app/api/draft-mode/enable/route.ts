import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { defineEnableDraftMode } from "next-sanity/draft-mode";
import { clientKey, createLimiter } from "../../../../lib/rate-limit";
import { client } from "../../../../sanity/client";
import { CLEARED_STAMP, signStamp, STAMP_ATTRIBUTES, STAMP_COOKIE } from "../../../../sanity/draft";

/**
 * Where the Studio's Presentation tool turns preview on. next-sanity checks
 * the secret the Studio sends against Content Lake with the Viewer token, so
 * only a signed-in editor can enter draft mode; anyone else gets a 401 and the
 * published site.
 */
const enable = defineEnableDraftMode({
  client: client.withConfig({ token: process.env.SANITY_API_TOKEN }),
}).GET;

/**
 * Thirty a minute per client (Security System §11): an editor opens the
 * preview a few times a session, and every call, signed or not, costs a
 * Content Lake lookup with the Viewer token.
 */
const limiter = createLimiter({ capacity: 30, windowMs: 60_000 });

/**
 * Stamped before next-sanity runs, since a good entry ends in its redirect(),
 * which throws, and taken back off when the Studio's secret does not check
 * out: the stamp is issued with draft mode or not at all (src/sanity/draft.ts).
 */
export async function GET(request: Request): Promise<Response> {
  if (!limiter.take(clientKey(request.headers)).ok) return new Response(null, { status: 429 });
  const jar = await cookies();
  const stamp = signStamp();
  if (stamp) jar.set({ name: STAMP_COOKIE, value: stamp, ...STAMP_ATTRIBUTES });
  try {
    const response = await enable(request);
    if (response.status >= 400) jar.set(CLEARED_STAMP);
    return response;
  } catch (error) {
    unstable_rethrow(error);
    jar.set(CLEARED_STAMP);
    throw error;
  }
}
