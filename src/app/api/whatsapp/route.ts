import { chatFromEnv, receive } from "../../../lib/chat";
import { readCapped } from "../../../lib/rate-limit";
import { inbound, sameSecret, signedByMeta } from "../../../lib/whatsapp";

/**
 * Meta's webhook for the chat number: staff replies, visitors writing on
 * WhatsApp, and the delivered and read receipts that turn the box's ticks.
 *
 * GET is Meta's one-time check that the address is ours. POST is believed
 * only with a valid `X-Hub-Signature-256`, and is answered 200 once handled,
 * since Meta retries anything else.
 */
const MAX_BODY = 256 * 1024;

/** Seconds a call may run: a message waits up to 10 on its translation (lib/translate.ts). */
export const maxDuration = 30;

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  const ok =
    !!token &&
    params.get("hub.mode") === "subscribe" &&
    sameSecret(params.get("hub.verify_token") ?? "", token);
  return ok
    ? new Response(params.get("hub.challenge") ?? "", { headers: { "content-type": "text/plain" } })
    : new Response(null, { status: 403 });
}

export async function POST(request: Request): Promise<Response> {
  const chat = chatFromEnv();
  if (!chat) return new Response(null, { status: 404 });
  const raw = await readCapped(request, MAX_BODY);
  if (!raw) return new Response(null, { status: 413 });
  if (!signedByMeta(raw, request.headers.get("x-hub-signature-256"), chat.appSecret)) {
    return new Response(null, { status: 401 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(raw.toString("utf8"));
  } catch {
    return new Response(null, { status: 400 });
  }
  await receive(chat, inbound(payload, process.env.WHATSAPP_PHONE_NUMBER_ID));
  return new Response(null, { status: 200 });
}
