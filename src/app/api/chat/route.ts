import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  allow,
  chatFromEnv,
  fromElsewhere,
  isChatId,
  MAX_TEXT,
  post,
  read,
} from "../../../lib/chat";
import { HONEYPOT_FIELD } from "../../../lib/contact-fields";
import { LOCALES } from "../../../lib/locale";
import { clientIp, clientKey, createLimiter, readCapped } from "../../../lib/rate-limit";

/**
 * The chat box's two calls: GET reads a chat (the box polls it while open),
 * POST sends the visitor's message. Both 404 while the chat is not set up, so
 * the box falls back to the WhatsApp link.
 */

/** One poll every few seconds while the box is open, with room for a reload. */
const pollLimiter = createLimiter({ capacity: 40, windowMs: 60_000 });
/** A person typing; a script reaches it within the minute. */
const sendLimiter = createLimiter({ capacity: 20, windowMs: 10 * 60_000 });

const MAX_BODY = 4096;

/**
 * The ceilings every server instance shares, where the limiters above are
 * each instance's own: a client's hour, and everyone's day, which bounds what
 * staff's phone and the translator can ever be sent.
 */
const PER_CLIENT_HOUR = 60;
const PER_DAY = 500;

/** Seconds a call may run: a message waits up to 10 on its translation (lib/translate.ts). */
export const maxDuration = 30;

const Body = z.object({
  id: z.string().optional(),
  text: z.string().trim().min(1).max(MAX_TEXT),
  // A path on the site, nothing that could pass for more of staff's header line.
  page: z.string().regex(/^\/[\p{L}\p{N}/._~%-]{0,199}$/u),
  locale: z.enum(LOCALES),
  /** The forms' honeypot: a field no person sees. */
  [HONEYPOT_FIELD]: z.string().optional(),
});

const noStore = { "cache-control": "no-store" };

export async function GET(request: Request): Promise<Response> {
  const chat = chatFromEnv();
  if (!chat) return new Response(null, { status: 404 });
  if (!pollLimiter.take(clientKey(request.headers)).ok) return new Response(null, { status: 429 });
  // A header, not the address: request logs keep addresses, and the id is the chat's key.
  const id = request.headers.get("x-chat-id");
  if (!isChatId(id)) return new Response(null, { status: 400 });
  const view = await read(chat, id);
  return view ? Response.json(view, { headers: noStore }) : new Response(null, { status: 404 });
}

export async function POST(request: Request): Promise<Response> {
  const chat = chatFromEnv();
  if (!chat) return new Response(null, { status: 404 });
  const refused = fromElsewhere(request);
  if (refused) return refused;
  if (!sendLimiter.take(clientKey(request.headers)).ok) {
    return Response.json({ error: "rate" }, { status: 429 });
  }
  const raw = await readCapped(request, MAX_BODY);
  if (!raw) return new Response(null, { status: 413 });
  let json: unknown;
  try {
    json = JSON.parse(raw.toString("utf8"));
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  const { [HONEYPOT_FIELD]: trap, ...input } = parsed.data;

  // A bot gets what a person would, and nobody's phone buzzes. Logged as the
  // forms' is (contact/actions.ts): where, and nothing that was sent.
  if (trap) {
    console.info(JSON.stringify({ event: "honeypot", form: "chat" }));
    const message = {
      id: randomUUID(),
      from: "user",
      text: input.text,
      at: chat.now(),
      tick: "sent",
    };
    return Response.json({ id: randomUUID(), message }, { headers: noStore });
  }

  const shared =
    (await allow(chat, `chat:${clientIp(request.headers)}`, PER_CLIENT_HOUR, 60 * 60)) &&
    (await allow(chat, "chat", PER_DAY, 24 * 60 * 60));
  if (!shared) return Response.json({ error: "rate" }, { status: 429 });

  const result = await post(chat, input);
  if (!result.ok) return Response.json({ error: result.error }, { status: 429 });
  return Response.json({ id: result.id, message: result.message }, { headers: noStore });
}
