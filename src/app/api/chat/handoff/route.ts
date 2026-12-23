import { z } from "zod";
import {
  allow,
  chatFromEnv,
  fromElsewhere,
  handOff,
  isChatId,
  replyByEmail,
} from "../../../../lib/chat";
import { normalisePhone, UAE_PHONE } from "../../../../lib/contact-schema";
import { clientIp, clientKey, createLimiter, readCapped } from "../../../../lib/rate-limit";

/**
 * "Want the reply after you close this page?", after hours. On WhatsApp: the
 * chat number writes to them first, a paid message to a number nobody has
 * checked, so this is the tightest limit on the site: three an hour per
 * client, one per chat (lib/chat.ts), and UAE mobiles only, as the forms take.
 * By email: staff's replies go to the address as well.
 */
const handoffLimiter = createLimiter({ capacity: 3, windowMs: 60 * 60_000 });

const id = z.string().refine(isChatId);
const Body = z.union([
  z.object({
    id,
    phone: z
      .string()
      .max(24)
      .transform(normalisePhone)
      .refine((value) => UAE_PHONE.test(value)),
  }),
  z.object({ id, email: z.email().max(254) }),
]);

export async function POST(request: Request): Promise<Response> {
  const chat = chatFromEnv();
  if (!chat) return new Response(null, { status: 404 });
  const refused = fromElsewhere(request);
  if (refused) return refused;
  const raw = await readCapped(request, 1024);
  if (!raw) return new Response(null, { status: 413 });
  let json: unknown;
  try {
    json = JSON.parse(raw.toString("utf8"));
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  // A mistype costs nothing, so it is answered before the limiter.
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  if (
    !handoffLimiter.take(clientKey(request.headers)).ok ||
    // The same three an hour, counted on every server instance.
    !(await allow(chat, `handoff:${clientIp(request.headers)}`, 3, 60 * 60))
  ) {
    return Response.json({ error: "rate" }, { status: 429 });
  }
  const { data } = parsed;
  // Without the forms' email settings no reply could go by email: say so, rather than promise it.
  if ("email" in data && !chat.mail) return Response.json({ error: "failed" }, { status: 502 });
  const result =
    "phone" in data
      ? await handOff(chat, data.id, data.phone)
      : await replyByEmail(chat, data.id, data.email);
  if (result === "missing") return new Response(null, { status: 404 });
  if (result === "failed") return Response.json({ error: "failed" }, { status: 502 });
  return Response.json({ ok: true });
}
