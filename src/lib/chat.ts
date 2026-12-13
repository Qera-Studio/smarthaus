import { createHmac, randomUUID } from "node:crypto";
import { Resend } from "resend";
import { ui } from "../content/ui";
import {
  EMAIL_NOTE,
  HANDOFF_NOTE,
  MAX_TEXT,
  refOf,
  type ChatView,
  type From,
  type Message,
  type Tick,
} from "./chat-shared";
import { fields, memoryRedis, upstash, type Command, type Redis } from "./chat-store";
import type { Locale } from "./locale";
import { isArabic, translatorFromEnv, type Translator } from "./translate";
import { cloudApi, type Inbound, type Send } from "./whatsapp";

/**
 * The chat box's server side (docs/updates/2.1.0.md, "A live chat box in
 * business hours"). A visitor writes on the site; each message goes from the
 * Smarthaus chat number to the on-duty staff member's own WhatsApp; their
 * swipe-reply comes back through Meta's webhook and waits for the box's next
 * poll. After a hand-off, the visitor's WhatsApp is the other end as well.
 *
 * The box promises a person, so nothing here ever writes as the staff member:
 * the only lines it adds itself are notes, which the box shows as its own.
 */

export { EMAIL_NOTE, HANDOFF_NOTE, MAX_TEXT };
export type { ChatView, From, Message, Tick };

export const MAX_MESSAGES = 60;
/** Seven days from a chat's last message (Shivanshu, 2026-12-12), as the privacy policy says. */
const TTL = 7 * 24 * 60 * 60;
/** Meta's customer service window: free text only within 24 hours of their last message. */
const WINDOW_MS = 24 * 60 * 60_000;

/** Numbers the chat number may write to first in a day, across every chat: each one is paid. */
export const HANDOFFS_PER_DAY = 30;
const DAY = 24 * 60 * 60;
/** Messages relayed an hour from one number writing to the chat number. */
export const WHATSAPP_PER_HOUR = 30;

/** The approved templates, for when the window is shut. Their wording: docs/runbooks/chat-box.md. */
export const STAFF_TEMPLATE = "website_chat";
/** The same, for a message Claude translated: the original, then the English. */
export const STAFF_TRANSLATED_TEMPLATE = "website_chat_translated";
export const HANDOFF_TEMPLATE = "chat_handoff";

/** An email to a visitor who asked for the reply that way. */
export type Mail = (to: string, subject: string, text: string) => Promise<void>;

export type Chat = {
  redis: Redis;
  send: Send;
  /** Absent while the forms' email settings are: no reply goes by email then. */
  mail?: Mail;
  /** The on-duty staff member's WhatsApp, digits only. */
  staff: string;
  /** The name the visitor knows them by. Never their own. */
  alias: Record<Locale, string>;
  appSecret: string;
  now: () => number;
  /** Absent without an Anthropic key: nothing is translated then. */
  translator?: Translator;
};

const key = {
  messages: (id: string) => `chat:${id}:m`,
  ticks: (id: string) => `chat:${id}:t`,
  info: (id: string) => `chat:${id}:i`,
  wamid: (wamid: string) => `wamid:${wamid}`,
  /** A WhatsApp number's own chat: someone writing to the chat number. */
  visitor: (phone: string) => `visitor:${phone}`,
  /** The website chat a number was given in, for staff's label only. */
  handoff: (phone: string) => `handoff:${phone}`,
  seen: (wamid: string) => `seen:${wamid}`,
  /** A number the chat number wrote to first, this week. */
  written: (phone: string) => `written:${phone}`,
  /** The chat a reply without a swipe goes to, "id at": the last one sent to staff. */
  staffLast: "staff:last",
  /** The chat sent to staff before it, "id at". */
  staffOther: "staff:other",
  /** When staff last wrote to the chat number, which opens their window. */
  staffAt: "staff:at",
  /** The chat staff last answered, "id at". */
  staffAnswered: "staff:answered",
};

/**
 * One more against a limit every server instance shares, in a window that
 * starts with the first; false once past it. The routes' own limiters are per
 * instance, so they slow one client down but cap nothing.
 */
export async function allow(chat: Chat, name: string, limit: number, seconds: number) {
  // Keyed, as what it counts is often an address, and four billion of those are quickly tried.
  const counter = `rate:${createHmac("sha256", chat.appSecret).update(name).digest("hex").slice(0, 32)}`;
  const [count] = await chat.redis([
    ["INCR", counter],
    ["EXPIRE", counter, seconds, "NX"],
  ]);
  return Number(count) <= limit;
}

/**
 * A call from a page on another site, which the chat's routes refuse. Its
 * page can send JSON only after asking first, which nothing here answers, and
 * a browser says where a call came from; anything else is not a browser, and
 * the limits are for that.
 */
export function fromElsewhere(request: Request): Response | null {
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) {
    return new Response(null, { status: 415 });
  }
  const site = request.headers.get("sec-fetch-site");
  return site && site !== "same-origin" ? new Response(null, { status: 403 }) : null;
}

const expire = (id: string): Command[] =>
  [key.messages(id), key.ticks(id), key.info(id)].map((k) => ["EXPIRE", k, TTL]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const isChatId = (id: unknown): id is string => typeof id === "string" && UUID.test(id);

/** How staff tell chats apart on their phone. */
const ref = (id: string) => `#${refOf(id)}`;

const shared = globalThis as { chatMemory?: Redis };

/**
 * The chat from the environment, or null while any of it is missing: the
 * layout then shows the WhatsApp button at every hour. Upstash is required on
 * a deployment (DEPLOY_ENV set), where the in-process store would split chats
 * across instances.
 */
export function chatFromEnv(env: NodeJS.ProcessEnv = process.env): Chat | null {
  const token = env.WHATSAPP_TOKEN;
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID;
  const appSecret = env.WHATSAPP_APP_SECRET;
  const staff = env.CHAT_STAFF_NUMBER;
  const alias = env.CHAT_ALIAS;
  if (!token || !phoneNumberId || !appSecret || !staff || !alias) return null;
  const url = env.KV_REST_API_URL;
  const kvToken = env.KV_REST_API_TOKEN;
  if (!(url && kvToken) && env.DEPLOY_ENV) return null;
  const translator = translatorFromEnv(env);
  return {
    redis: url && kvToken ? upstash(url, kvToken) : (shared.chatMemory ??= memoryRedis()),
    send: cloudApi(token, phoneNumberId),
    staff,
    alias: { en: alias, ar: env.CHAT_ALIAS_AR || alias },
    appSecret,
    now: Date.now,
    ...(env.RESEND_API_KEY && env.LEAD_FROM_EMAIL
      ? { mail: resendMail(env.RESEND_API_KEY, env.LEAD_FROM_EMAIL, env.LEAD_EMAIL) }
      : {}),
    ...(translator ? { translator } : {}),
  };
}

/** From the forms' send-only address; an answer to it reaches the leads inbox. */
const resendMail =
  (apiKey: string, from: string, replyTo: string | undefined): Mail =>
  async (to, subject, text) => {
    const { error } = await new Resend(apiKey).emails.send({
      from: `Smarthaus <${from}>`,
      to,
      subject,
      text,
      ...(replyTo ? { replyTo } : {}),
    });
    // The SDK answers a refusal instead of throwing it.
    if (error) throw new Error(`${error.name}: ${error.message}`);
  };

const parse = (stored: unknown) =>
  ((stored as string[] | null) ?? []).map((s) => JSON.parse(s) as Message);

/** What staff need of a visitor's message: its English, and the language to answer in. */
type Understood = { english: string | null; speaks: Locale | null; lead: string };

/**
 * Every visitor message goes past Claude, which alone can tell Arabic typed in
 * Latin letters. When that fails, the script is the only clue left. A message
 * that says nothing of its language (a number, an address, a failed reading
 * of Latin letters) leaves `speaks` as it was.
 */
async function understand(chat: Chat, text: string): Promise<Understood> {
  if (!chat.translator) return { english: null, speaks: null, lead: "" };
  const reading = await chat.translator.read(text);
  if (reading) {
    return { english: reading.english, speaks: reading.replyIn, lead: "" };
  }
  const arabic = isArabic(text);
  return {
    english: null,
    speaks: arabic ? "ar" : null,
    lead: arabic ? " · Arabic, translation failed" : "",
  };
}

/**
 * How much of a message each way to staff carries. A template's whole body
 * must fit Meta's 1024, its own words and the lead included; a text,
 * WhatsApp's 4096. A WhatsApp visitor can send 4096 on their own.
 */
const PART = { translated: 400, template: 800, text: 1900 };
/** Controls that reorder text, which could show staff a number backwards. */
const plain = (text: string) => text.replace(/[\u202A-\u202E\u2066-\u2069]/g, "");
const clip = (text: string, size: number) => {
  const chars = Array.from(text);
  return chars.length > size ? `${chars.slice(0, size - 1).join("")}…` : text;
};

/**
 * Relays one line to staff: as text while their window is open, else as the
 * template. Both read "New website message (lead)", two empty lines, then the
 * text, or for a translated message the original and the English, each under
 * its label; the template adds a closing line, since Meta refuses one that
 * ends on a parameter. Maps Meta's id for it back to the message, for its
 * ticks and for a swipe-reply. A refusal marks the message failed rather than
 * throwing.
 */
async function toStaff(
  chat: Chat,
  id: string,
  messageId: string,
  lead: string,
  text: string,
  english: string | null = null,
) {
  [lead, text, english] = [plain(lead), plain(text), english && plain(english)];
  const [staffAt, last] = await chat.redis([
    ["GET", key.staffAt],
    ["GET", key.staffLast],
  ]);
  const open = chat.now() - Number(staffAt ?? 0) < WINDOW_MS;
  let wamid: string;
  try {
    wamid = await chat.send(
      chat.staff,
      open
        ? {
            text: `New website message (${lead})\n\n\n${
              english
                ? `Original text:\n${clip(text, PART.text)}\n\nTranslated text:\n${clip(english, PART.text)}`
                : clip(text, PART.text)
            }`,
          }
        : english
          ? {
              template: STAFF_TRANSLATED_TEMPLATE,
              language: "en",
              params: [lead, clip(text, PART.translated), clip(english, PART.translated)],
            }
          : { template: STAFF_TEMPLATE, language: "en", params: [lead, clip(text, PART.template)] },
    );
  } catch (error) {
    console.error("[chat] relay to staff failed", error);
    await chat.redis([["HSET", key.ticks(id), `${messageId}.failed`, "1"], ...expire(id)]);
    return false;
  }
  // Staff have it now: a store failure costs its ticks and its swipe, never a second copy.
  const previous = typeof last === "string" ? last : null;
  await chat
    .redis([
      ["SET", key.wamid(wamid), `${id} ${messageId}`, "EX", TTL],
      ["SET", key.staffLast, `${id} ${chat.now()}`, "EX", TTL],
      ...(previous && !previous.startsWith(`${id} `)
        ? [["SET", key.staffOther, previous, "EX", TTL]]
        : []),
    ])
    .catch((error: unknown) => console.error("[chat] recording a relay failed", error));
  return true;
}

export type Posted =
  { ok: true; id: string; message: Message & { tick: Tick } } | { ok: false; error: "full" };

/**
 * A visitor's message from the site, at any hour: out of hours it waits on
 * staff's phone for the morning, and the box says when that is.
 */
export async function post(
  chat: Chat,
  input: { id?: string | undefined; text: string; page: string; locale: Locale },
): Promise<Posted> {
  const given = isChatId(input.id) ? input.id : null;
  const [stored] = given ? await chat.redis([["LRANGE", key.messages(given), 0, -1]]) : [null];
  const messages = parse(stored);
  // Only a chat that exists is carried on: an id from elsewhere would let its chooser read along.
  const id = given && messages.length ? given : randomUUID();
  if (messages.length >= MAX_MESSAGES) return { ok: false, error: "full" };

  const message: Message = { id: randomUUID(), from: "user", text: input.text, at: chat.now() };
  const first = messages.length === 0;
  const { english, speaks, lead } = await understand(chat, input.text);
  await chat.redis([
    ...(first ? [["HSET", key.info(id), "page", input.page, "locale", input.locale]] : []),
    ...(speaks ? [["HSET", key.info(id), "speaks", speaks]] : []),
    ["RPUSH", key.messages(id), JSON.stringify(message)],
    ...expire(id),
  ]);
  const sent = await toStaff(
    chat,
    id,
    message.id,
    `smarthaus.ae${input.page}${lead}`,
    input.text,
    english,
  );
  return { ok: true, id, message: { ...message, tick: sent ? "sent" : "failed" } };
}

function tick(flags: Record<string, string>, id: string, answered: boolean): Tick {
  if (flags[`${id}.failed`]) return "failed";
  // A reply means they read what came before it, as WhatsApp shows it.
  if (answered || flags[`${id}.read`]) return "read";
  return flags[`${id}.delivered`] ? "delivered" : "sent";
}

/** The chat as the box shows it, or null once it has expired. */
export async function read(chat: Chat, id: string): Promise<ChatView | null> {
  const [stored, ticks, info] = await chat.redis([
    ["LRANGE", key.messages(id), 0, -1],
    ["HGETALL", key.ticks(id)],
    ["HGETALL", key.info(id)],
  ]);
  const messages = parse(stored);
  if (!messages.length) return null;
  const flags = fields(ticks);
  return {
    whatsapp: Boolean(fields(info).handoff),
    email: Boolean(fields(info).email),
    messages: messages.map((m, i) => {
      if (m.from !== "user") return m;
      const answer = messages.find((n, j) => j > i && n.from === "staff");
      const shown = tick(flags, m.id, answer !== undefined);
      if (shown !== "read") return { ...m, tick: shown };
      // Seen when the receipt says, or by the time of the reply that answered it.
      return { ...m, tick: shown, seenAt: Number(flags[`${m.id}.read`]) || answer!.at };
    }),
  };
}

/**
 * The visitor asked to carry on in WhatsApp: the chat number writes to them
 * first, with the approved template, as the alias. Once per chat, once a week
 * per number, and at most HANDOFFS_PER_DAY numbers a day.
 *
 * The number is never joined to this chat: nobody has shown it is theirs, and
 * joined, a stranger's reply to our message would appear in the box of
 * whoever typed the number in. Their reply arrives as a WhatsApp chat of its
 * own, which staff's label ties to this one.
 */
export async function handOff(
  chat: Chat,
  id: string,
  phone: string,
): Promise<"sent" | "missing" | "failed"> {
  const [stored, info] = await chat.redis([
    ["LRANGE", key.messages(id), 0, -1],
    ["HGETALL", key.info(id)],
  ]);
  if (!parse(stored).length) return "missing";
  // Claimed before sending, so two taps at once send one message.
  const [claimed] = await chat.redis([["HSETNX", key.info(id), "handoff", "1"]]);
  if (!claimed) return "sent";
  const to = phone.replace(/^\+/, "");
  const language: Locale = fields(info).locale === "ar" ? "ar" : "en";
  const [fresh] = await chat.redis([["SET", key.written(to), "1", "NX", "EX", TTL]]);
  const unclaim = (): Command[] => [
    ["HDEL", key.info(id), "handoff"],
    ...(fresh === null ? [] : [["DEL", key.written(to)]]),
  ];
  if (fresh !== null) {
    try {
      if (!(await allow(chat, "handoffs", HANDOFFS_PER_DAY, DAY))) throw new Error("day's cap");
      await chat.send(to, {
        template: HANDOFF_TEMPLATE,
        language,
        params: [chat.alias[language]],
      });
    } catch (error) {
      console.error("[chat] hand-off failed", error);
      await chat.redis(unclaim());
      return "failed";
    }
  }
  const note: Message = { id: randomUUID(), from: "note", text: HANDOFF_NOTE, at: chat.now() };
  // Sent now: a store failure costs the note and staff's label, never a second message.
  await chat
    .redis([
      ["RPUSH", key.handoff(to), ref(id)],
      ["EXPIRE", key.handoff(to), TTL],
      ["RPUSH", key.messages(id), JSON.stringify(note)],
      ...expire(id),
    ])
    .catch((error: unknown) => console.error("[chat] recording a hand-off failed", error));
  await toStaff(
    chat,
    id,
    note.id,
    `${ref(id)} · asked to carry on in WhatsApp, +${to}`,
    fresh === null
      ? "We wrote to this number for another chat this week, so not again. Their answer arrives here as a WhatsApp chat of its own."
      : "We wrote to them from this number as you. Their answer arrives here as a WhatsApp chat of its own.",
  );
  return "sent";
}

/**
 * The visitor wants the reply by email, after hours: each staff reply to this
 * chat then goes to the address as well. Once per chat. Nobody has shown the
 * address is theirs, as with a number, but only staff's answer to what was
 * asked goes there, as from any contact form.
 */
export async function replyByEmail(
  chat: Chat,
  id: string,
  email: string,
): Promise<"sent" | "missing"> {
  const [stored, info] = await chat.redis([
    ["LRANGE", key.messages(id), 0, -1],
    ["HGETALL", key.info(id)],
  ]);
  if (!parse(stored).length) return "missing";
  if (fields(info).email) return "sent";
  const note: Message = { id: randomUUID(), from: "note", text: EMAIL_NOTE, at: chat.now() };
  await chat.redis([
    ["HSET", key.info(id), "email", email],
    ["RPUSH", key.messages(id), JSON.stringify(note)],
    ...expire(id),
  ]);
  return "sent";
}

/** Said to staff, never to a visitor. Their window is open: they have just written. */
async function tellStaff(chat: Chat, text: string) {
  await chat.send(chat.staff, { text }).catch(() => {});
}

/**
 * A staff member's message: to the chat they swiped. Unswiped, to the chat
 * they last answered, while it is the only one to have written since they
 * last did; the first answer to a chat, while it is the only one at all.
 * Anything else could be the wrong person, so it reaches nobody and staff are
 * asked to swipe: someone writing "hi" after a real visitor must never get
 * the answer meant for them.
 */
async function fromStaff(chat: Chat, m: Inbound["messages"][number]) {
  const [, last, other, answered, swiped] = await chat.redis([
    ["SET", key.staffAt, String(chat.now()), "EX", TTL],
    ["GET", key.staffLast],
    ["GET", key.staffOther],
    ["GET", key.staffAnswered],
    ...(m.replyTo ? [["GET", key.wamid(m.replyTo)]] : []),
  ]);
  const swipedId = (swiped as string | null | undefined)?.split(" ")[0];
  const lastId = (last as string | null)?.split(" ")[0];
  if (!swipedId && !lastId) return;
  if (!m.text) return tellStaff(chat, "Only text reaches the website chat.");
  if (m.replyTo && !swipedId) {
    return tellStaff(
      chat,
      "The message you swiped is from no open chat, so this reached nobody. A chat closes a week after its last message.",
    );
  }
  const [answeredId, answeredAt] = ((answered as string | null) ?? "").split(" ");
  const otherAt = Number((other as string | null)?.split(" ")[1] ?? 0);
  const clear = otherAt <= Number(answeredAt ?? 0) && (answeredId === lastId || !answeredId);
  if (!swipedId && !clear) {
    return tellStaff(
      chat,
      "Two chats are open, so this reached nobody. Swipe the message you are answering and send it again.",
    );
  }
  const id = (swipedId ?? lastId)!;
  const [info] = await chat.redis([["HGETALL", key.info(id)]]);
  const { phone, waAt, email, locale, speaks } = fields(info);
  const arabic = speaks === "ar" && chat.translator ? await chat.translator.toArabic(m.text) : null;
  const message: Message = {
    id: randomUUID(),
    from: "staff",
    text: arabic ?? m.text,
    at: chat.now(),
    ...(arabic ? { translated: true as const } : {}),
  };
  await chat.redis([
    ["RPUSH", key.messages(id), JSON.stringify(message)],
    ["SET", key.staffAnswered, `${id} ${chat.now()}`, "EX", TTL],
    ...expire(id),
  ]);
  // Away from the box, the label travels inside the text.
  const out = arabic ? `${arabic}\n\n${ui("ar").chat.translated}` : m.text;
  if (phone && chat.now() - Number(waAt ?? 0) < WINDOW_MS) {
    await chat.send(phone, { text: out }).catch((error: unknown) => {
      console.error("[chat] reply to visitor's WhatsApp failed", error);
    });
  }
  if (email && chat.mail) {
    const language: Locale = arabic || locale === "ar" ? "ar" : "en";
    const words = ui(language).chat.email;
    const alias = chat.alias[language];
    await chat.mail(email, words.subject(alias), words.body(alias, out)).catch((error: unknown) => {
      console.error("[chat] reply by email failed", error);
    });
  }
}

/**
 * Anyone else writing to the chat number: a visitor after a hand-off, or
 * someone who found the number. Either way a chat of its own, relayed to
 * staff, with the website chats the number was typed into, if any.
 */
async function fromVisitor(chat: Chat, m: Inbound["messages"][number]) {
  if (!m.text) return;
  // ponytail: past the limit a message is dropped, not kept; a person never writes this much.
  if (!(await allow(chat, `whatsapp:${m.from}`, WHATSAPP_PER_HOUR, 60 * 60))) return;
  const [chatOf, claims] = await chat.redis([
    ["GET", key.visitor(m.from)],
    ["LRANGE", key.handoff(m.from), 0, -1],
  ]);
  const [held] =
    typeof chatOf === "string" ? await chat.redis([["LLEN", key.messages(chatOf)]]) : [0];
  // A full chat starts another, as the box does.
  const known = typeof chatOf === "string" && Number(held) < MAX_MESSAGES ? chatOf : null;
  const id = known ?? randomUUID();
  const message: Message = { id: randomUUID(), from: "user", text: m.text, at: chat.now() };
  const { english, speaks, lead } = await understand(chat, m.text);
  await chat.redis([
    ...(known ? [] : [["HSET", key.info(id), "page", "WhatsApp", "locale", "en", "phone", m.from]]),
    ["HSET", key.info(id), "waAt", String(chat.now())],
    ...(speaks ? [["HSET", key.info(id), "speaks", speaks]] : []),
    ["SET", key.visitor(m.from), id, "EX", TTL],
    ["RPUSH", key.messages(id), JSON.stringify(message)],
    ...expire(id),
  ]);
  // Anyone can type any number, so this names where it was typed, not who answers.
  const given = (claims as string[]).slice(-3).join(", ");
  const note = given ? `, number given in ${given}, not verified` : "";
  await toStaff(
    chat,
    id,
    message.id,
    `${ref(id)} · on WhatsApp, +${m.from}${note}${lead}`,
    m.text,
    english,
  );
}

const TICKS = new Set(["delivered", "read", "failed"]);

/** One webhook call: ticks first, then messages, each message once. */
export async function receive(chat: Chat, { messages, statuses }: Inbound): Promise<void> {
  for (const { id: wamid, status, at } of statuses) {
    if (!TICKS.has(status)) continue;
    const [target] = await chat.redis([["GET", key.wamid(wamid)]]);
    if (typeof target !== "string") continue;
    const [id, messageId] = target.split(" ") as [string, string];
    // When it happened, so the box can say when it was seen.
    const when = String(at ?? chat.now());
    await chat.redis([["HSET", key.ticks(id), `${messageId}.${status}`, when], ...expire(id)]);
  }
  for (const m of messages) {
    // Meta delivers at least once, so a retry is answered and dropped.
    const [fresh] = await chat.redis([["SET", key.seen(m.id), "1", "NX", "EX", TTL]]);
    if (fresh === null) continue;
    try {
      await (m.from === chat.staff ? fromStaff(chat, m) : fromVisitor(chat, m));
    } catch (error) {
      // Unmark it, so the retry Meta sends after our 500 is handled, not dropped.
      // ponytail: a half-handled message may then show twice; twice beats never.
      await chat.redis([["DEL", key.seen(m.id)]]).catch(() => {});
      throw error;
    }
  }
}
