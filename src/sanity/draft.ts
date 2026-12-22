import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies, draftMode } from "next/headers";

/**
 * Next's draft cookie is the build's own id, good on any client until the next
 * deploy, so a copy of it would show drafts for weeks. Entering the preview
 * also sets this stamp, the time it was entered and a signature over it, and a
 * preview counts only while the stamp is signed and fresh. A copy stops
 * showing drafts when the stamp runs out, whatever the client does with it.
 */
export const STAMP_COOKIE = "smarthaus_draft_stamp";

/** How long a preview lasts before the editor opens it again from the Studio. */
export const STAMP_TTL_MS = 8 * 60 * 60_000;

/**
 * Next's own draft cookie's attributes (next/dist/server/async-storage/
 * draft-mode-provider.js), so the Studio's frame keeps the stamp whenever it
 * keeps that.
 * ponytail: never Partitioned, since the Studio frames the site from its own
 * origin. A Studio on another origin needs the partitioned cookie next-sanity
 * sets there.
 */
const SECURE = process.env.NODE_ENV !== "development";
export const STAMP_ATTRIBUTES = {
  httpOnly: true,
  secure: SECURE,
  sameSite: SECURE ? "none" : "lax",
  path: "/",
} as const;

/** The stamp, cleared with the attributes it was set with, as Next clears its own. */
export const CLEARED_STAMP = {
  name: STAMP_COOKIE,
  value: "",
  ...STAMP_ATTRIBUTES,
  expires: new Date(0),
} as const;

/**
 * The stamp's own key, derived from the webhook's secret, so neither ever
 * signs what the other checks. None without the secret: no stamp is issued
 * and no preview opens.
 */
function stampKey(): Buffer | null {
  const secret = process.env.SANITY_REVALIDATE_SECRET;
  return secret ? createHmac("sha256", secret).update("draft-mode-stamp/v1").digest() : null;
}

const sign = (key: Buffer, issued: string) =>
  createHmac("sha256", key).update(issued).digest("hex");

/** A stamp for a preview entered now, or none without the secret. */
export function signStamp(now = Date.now()): string | null {
  const key = stampKey();
  return key ? `${now}.${sign(key, String(now))}` : null;
}

/** Whether a stamp is ours and younger than STAMP_TTL_MS. */
export function stampValid(value: string | undefined, now = Date.now()): boolean {
  const key = stampKey();
  const [, issued, signature] = /^(\d+)\.([0-9a-f]{64})$/.exec(value ?? "") ?? [];
  if (!key || !issued || !signature || now - Number(issued) >= STAMP_TTL_MS) return false;
  return timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(sign(key, issued), "hex"));
}

/**
 * Whether this request is an editor's draft preview: Next's draft cookie and a
 * fresh stamp. The cookies are read only once Next has said yes, since
 * reading them would render every published page per request. Outside a
 * request (a build script, a test) there is no preview, rather than an error.
 */
export async function inDraftMode(): Promise<boolean> {
  try {
    if (!(await draftMode()).isEnabled) return false;
    return stampValid((await cookies()).get(STAMP_COOKIE)?.value);
  } catch {
    return false;
  }
}
