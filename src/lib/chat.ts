import { randomUUID } from "node:crypto";
import {
  GRACE_MS,
  HANDOFF_NOTE,
  MAX_TEXT,
  type ChatView,
  type From,
  type Message,
  type Tick,
} from "./chat-shared";
import { fields, memoryRedis, upstash, type Command, type Redis } from "./chat-store";
import type { Locale } from "./locale";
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

export { GRACE_MS, HANDOFF_NOTE, MAX_TEXT };
export type { ChatView, From, Message, Tick };

export const MAX_MESSAGES = 60;
/** ponytail: retention is still to decide (2.1.0.md); seven days is the example given there. */
const TTL = 7 * 24 * 60 * 60;
/** Meta's customer service window: free text only within 24 hours of their last message. */
const WINDOW_MS = 24 * 60 * 60_000;
/** Two chats sent to staff within this of each other need a swipe to be told apart. */
export const AMBIGUOUS_MS = 30 * 60_000;

/** The approved templates, for when the window is shut. Their wording: docs/runbooks/chat-box.md. */
export const STAFF_TEMPLATE = "website_chat";
export const HANDOFF_TEMPLATE = "chat_handoff";

export type Chat = {
  redis: Redis;
  send: Send;
  /** The on-duty staff member's WhatsApp, digits only. */
  staff: string;
  /** The name the visitor knows them by. Never their own. */
  alias: Record<Locale, string>;
  appSecret: string;
  now: () => number;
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
  /** The chat a reply without a swipe goes to, "id at": the last one sent to staff. */
  staffLast: "staff:last",
  /** The chat sent to staff before it, "id at": while recent, a reply must be swiped. */
  staffOther: "staff:other",
  /** When staff last wrote to the chat number, which opens their window. */
  staffAt: "staff:at",
};

const expire = (id: string): Command[] =>
  [key.messages(id), key.ticks(id), key.info(id)].map((k) => ["EXPIRE", k, TTL]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const isChatId = (id: unknown): id is string => typeof id === "string" && UUID.test(id);

/** How staff tell chats apart on their phone: the id's first four characters. */
const ref = (id: string) => `#${id.slice(0, 4).toUpperCase()}`;

const shared = globalThis as { chatMemory?: Redis };

/**
 * The chat from the environment, or null while any of it is missing: the
 * layout then shows the WhatsApp button at every hour. Upstash is required on
 * a deployment, where the in-process store would split chats across instances.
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
  if (!(url && kvToken) && env.VERCEL) return null;
  return {
    redis: url && kvToken ? upstash(url, kvToken) : (shared.chatMemory ??= memoryRedis()),
    send: cloudApi(token, phoneNumberId),
    staff,
    alias: { en: alias, ar: env.CHAT_ALIAS_AR || alias },
    appSecret,
    now: Date.now,
  };
}

const parse = (stored: unknown) =>
  ((stored as string[] | null) ?? []).map((s) => JSON.parse(s) as Message);

/**
 * Relays one line to staff: as text while their window is open, else as the
 * template. Maps Meta's id for it back to the message, for its ticks and for a
 * swipe-reply. A refusal marks the message failed rather than throwing.
 */
async function toStaff(chat: Chat, id: string, messageId: string, lead: string, text: string) {
  const [staffAt, last] = await chat.redis([
    ["GET", key.staffAt],
    ["GET", key.staffLast],
  ]);
  const open = chat.now() - Number(staffAt ?? 0) < WINDOW_MS;
  try {
    const wamid = await chat.send(
      chat.staff,
      open
        ? { text: `${lead}\n${text}` }
        : { template: STAFF_TEMPLATE, language: "en", params: [lead, text] },
    );
    const previous = typeof last === "string" ? last : null;
    await chat.redis([
      ["SET", key.wamid(wamid), `${id} ${messageId}`, "EX", TTL],
      ["SET", key.staffLast, `${id} ${chat.now()}`, "EX", TTL],
      ...(previous && !previous.startsWith(`${id} `)
        ? [["SET", key.staffOther, previous, "EX", TTL]]
        : []),
    ]);
    return true;
  } catch (error) {
    console.error("[chat] relay to staff failed", error);
    await chat.redis([["HSET", key.ticks(id), `${messageId}.failed`, "1"], ...expire(id)]);
    return false;
  }
}

export type Posted =
  | { ok: true; id: string; message: Message & { tick: Tick } }
  | { ok: false; error: "closed" | "full" };

/**
 * A visitor's message from the site. `open` is the business hours; past them
 * a chat goes on only while the staff member is still in it (GRACE_MS).
 */
export async function post(
  chat: Chat,
  input: { id?: string | undefined; text: string; page: string; locale: Locale },
  open: boolean,
): Promise<Posted> {
  const id = isChatId(input.id) ? input.id : randomUUID();
  const [stored] = await chat.redis([["LRANGE", key.messages(id), 0, -1]]);
  const messages = parse(stored);
  const lastStaff = messages.findLast((m) => m.from === "staff")?.at ?? -Infinity;
  if (!open && chat.now() - lastStaff > GRACE_MS) return { ok: false, error: "closed" };
  if (messages.length >= MAX_MESSAGES) return { ok: false, error: "full" };

  const message: Message = { id: randomUUID(), from: "user", text: input.text, at: chat.now() };
  const first = messages.length === 0;
  await chat.redis([
    ...(first ? [["HSET", key.info(id), "page", input.page, "locale", input.locale]] : []),
    ["RPUSH", key.messages(id), JSON.stringify(message)],
    ...expire(id),
  ]);
  const lead = first
    ? `${ref(id)} · new chat on smarthaus.ae${input.page}${input.locale === "ar" ? " (Arabic site)" : ""}`
    : ref(id);
  const sent = await toStaff(chat, id, message.id, lead, input.text);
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
  const lastStaff = messages.findLastIndex((m) => m.from === "staff");
  return {
    whatsapp: Boolean(fields(info).handoff),
    messages: messages.map((m, i) =>
      m.from === "user" ? { ...m, tick: tick(flags, m.id, i < lastStaff) } : m,
    ),
  };
}

/**
 * The visitor asked to carry on in WhatsApp: the chat number writes to them
 * first, with the approved template, as the alias. Once per chat.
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
  const { locale, handoff: already } = fields(info);
  if (already) return "sent";
  const to = phone.replace(/^\+/, "");
  const language: Locale = locale === "ar" ? "ar" : "en";
  try {
    await chat.send(to, { template: HANDOFF_TEMPLATE, language, params: [chat.alias[language]] });
  } catch (error) {
    console.error("[chat] hand-off failed", error);
    return "failed";
  }
  const note: Message = { id: randomUUID(), from: "note", text: HANDOFF_NOTE, at: chat.now() };
  await chat.redis([
    ["HSET", key.info(id), "handoff", "1"],
    ["RPUSH", key.handoff(to), ref(id)],
    ["EXPIRE", key.handoff(to), TTL],
    ["RPUSH", key.messages(id), JSON.stringify(note)],
    ...expire(id),
  ]);
  await toStaff(
    chat,
    id,
    note.id,
    `${ref(id)} · asked to carry on in WhatsApp, +${to}`,
    "We wrote to them from this number as you. Their answer arrives here as a WhatsApp chat of its own.",
  );
  return "sent";
}

/** Said to staff, never to a visitor. Their window is open: they have just written. */
async function tellStaff(chat: Chat, text: string) {
  await chat.send(chat.staff, { text }).catch(() => {});
}

/**
 * A staff member's message: to the chat they swiped, else to the last one
 * sent to them. Unless another chat was sent to them in the last half hour:
 * then an unswiped reply could reach the wrong person, so it reaches nobody
 * and staff are asked to swipe.
 */
async function fromStaff(chat: Chat, m: Inbound["messages"][number]) {
  const [, last, other, swiped] = await chat.redis([
    ["SET", key.staffAt, String(chat.now()), "EX", TTL],
    ["GET", key.staffLast],
    ["GET", key.staffOther],
    ...(m.replyTo ? [["GET", key.wamid(m.replyTo)]] : []),
  ]);
  const swipedId = (swiped as string | null | undefined)?.split(" ")[0];
  const lastId = (last as string | null)?.split(" ")[0];
  if (!swipedId && !lastId) return;
  if (!m.text) return tellStaff(chat, "Only text reaches the website chat.");
  const otherAt = Number((other as string | null)?.split(" ")[1] ?? -Infinity);
  if (!swipedId && chat.now() - otherAt < AMBIGUOUS_MS) {
    return tellStaff(
      chat,
      "Two chats are open, so this reached nobody. Swipe the message you are answering and send it again.",
    );
  }
  const id = (swipedId ?? lastId)!;
  const message: Message = { id: randomUUID(), from: "staff", text: m.text, at: chat.now() };
  const [, info] = await chat.redis([
    ["RPUSH", key.messages(id), JSON.stringify(message)],
    ["HGETALL", key.info(id)],
    ...expire(id),
  ]);
  const { phone, waAt } = fields(info);
  if (phone && chat.now() - Number(waAt ?? 0) < WINDOW_MS) {
    await chat.send(phone, { text: m.text }).catch((error: unknown) => {
      console.error("[chat] reply to visitor's WhatsApp failed", error);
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
  const [known, claims] = await chat.redis([
    ["GET", key.visitor(m.from)],
    ["LRANGE", key.handoff(m.from), 0, -1],
  ]);
  const id = typeof known === "string" ? known : randomUUID();
  const message: Message = { id: randomUUID(), from: "user", text: m.text, at: chat.now() };
  await chat.redis([
    ...(known ? [] : [["HSET", key.info(id), "page", "WhatsApp", "locale", "en", "phone", m.from]]),
    ["HSET", key.info(id), "waAt", String(chat.now())],
    ["SET", key.visitor(m.from), id, "EX", TTL],
    ["RPUSH", key.messages(id), JSON.stringify(message)],
    ...expire(id),
  ]);
  // Anyone can type any number, so this names where it was typed, not who answers.
  const given = (claims as string[]).slice(-3).join(", ");
  const note = given ? `, number given in ${given}, not verified` : "";
  await toStaff(chat, id, message.id, `${ref(id)} · on WhatsApp, +${m.from}${note}`, m.text);
}

const TICKS = new Set(["delivered", "read", "failed"]);

/** One webhook call: ticks first, then messages, each message once. */
export async function receive(chat: Chat, { messages, statuses }: Inbound): Promise<void> {
  for (const { id: wamid, status } of statuses) {
    if (!TICKS.has(status)) continue;
    const [target] = await chat.redis([["GET", key.wamid(wamid)]]);
    if (typeof target !== "string") continue;
    const [id, messageId] = target.split(" ") as [string, string];
    await chat.redis([["HSET", key.ticks(id), `${messageId}.${status}`, "1"], ...expire(id)]);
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
