import { defineEnableDraftMode } from "next-sanity/draft-mode";
import { clientKey, createLimiter } from "../../../../lib/rate-limit";
import { client } from "../../../../sanity/client";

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

export async function GET(request: Request): Promise<Response> {
  if (!limiter.take(clientKey(request.headers)).ok) return new Response(null, { status: 429 });
  return enable(request);
}
