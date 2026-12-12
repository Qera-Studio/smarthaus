import { z } from "zod";
import { chatFromEnv, handOff, isChatId } from "../../../../lib/chat";
import { normalisePhone, UAE_PHONE } from "../../../../lib/contact-schema";
import { clientKey, createLimiter } from "../../../../lib/rate-limit";

/**
 * "Carry on in WhatsApp": the visitor gives their number and the chat number
 * writes to them first. Each one is a paid message to a number nobody has
 * checked, so this is the tightest limit on the site: three an hour per
 * client, one per chat (lib/chat.ts), and UAE mobiles only, as the forms take.
 */
const handoffLimiter = createLimiter({ capacity: 3, windowMs: 60 * 60_000 });

const Body = z.object({
  id: z.string().refine(isChatId),
  phone: z
    .string()
    .max(24)
    .transform(normalisePhone)
    .refine((value) => UAE_PHONE.test(value)),
});

export async function POST(request: Request): Promise<Response> {
  const chat = chatFromEnv();
  if (!chat) return new Response(null, { status: 404 });
  const raw = await request.text();
  if (raw.length > 1024) return new Response(null, { status: 413 });
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  // A mistyped number costs nothing, so it is answered before the limiter.
  if (!parsed.success) return Response.json({ error: "phone" }, { status: 400 });
  if (!handoffLimiter.take(clientKey(request.headers)).ok) {
    return Response.json({ error: "rate" }, { status: 429 });
  }
  const result = await handOff(chat, parsed.data.id, parsed.data.phone);
  if (result === "missing") return new Response(null, { status: 404 });
  if (result === "failed") return Response.json({ error: "failed" }, { status: 502 });
  return Response.json({ ok: true });
}
