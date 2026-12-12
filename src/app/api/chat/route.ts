import { randomUUID } from "node:crypto";
import { z } from "zod";
import { chatFromEnv, isChatId, MAX_TEXT, post, read } from "../../../lib/chat";
import { HONEYPOT_FIELD } from "../../../lib/contact-fields";
import { isOpen } from "../../../lib/hours";
import { LOCALES } from "../../../lib/locale";
import { clientKey, createLimiter } from "../../../lib/rate-limit";
import { getSettings } from "../../../sanity/content";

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

const Body = z.object({
  id: z.string().optional(),
  text: z.string().trim().min(1).max(MAX_TEXT),
  page: z.string().startsWith("/").max(200),
  locale: z.enum(LOCALES),
  /** The forms' honeypot: a field no person sees. */
  [HONEYPOT_FIELD]: z.string().optional(),
});

const noStore = { "cache-control": "no-store" };

export async function GET(request: Request): Promise<Response> {
  const chat = chatFromEnv();
  if (!chat) return new Response(null, { status: 404 });
  if (!pollLimiter.take(clientKey(request.headers)).ok) return new Response(null, { status: 429 });
  const id = new URL(request.url).searchParams.get("id");
  if (!isChatId(id)) return new Response(null, { status: 400 });
  const view = await read(chat, id);
  return view ? Response.json(view, { headers: noStore }) : new Response(null, { status: 404 });
}

export async function POST(request: Request): Promise<Response> {
  const chat = chatFromEnv();
  if (!chat) return new Response(null, { status: 404 });
  if (!sendLimiter.take(clientKey(request.headers)).ok) {
    return Response.json({ error: "rate" }, { status: 429 });
  }
  const raw = await request.text();
  if (raw.length > MAX_BODY) return new Response(null, { status: 413 });
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  const { [HONEYPOT_FIELD]: trap, ...input } = parsed.data;

  // A bot gets what a person would, and nobody's phone buzzes.
  if (trap) {
    const message = {
      id: randomUUID(),
      from: "user",
      text: input.text,
      at: chat.now(),
      tick: "sent",
    };
    return Response.json({ id: randomUUID(), message }, { headers: noStore });
  }

  // The browser decides when the box shows; the server decides what is sent.
  const { contact } = await getSettings(input.locale);
  const result = await post(chat, input, isOpen(contact.hours, new Date(chat.now())));
  if (!result.ok) {
    return Response.json(
      { error: result.error },
      { status: result.error === "closed" ? 409 : 429 },
    );
  }
  return Response.json({ id: result.id, message: result.message }, { headers: noStore });
}
