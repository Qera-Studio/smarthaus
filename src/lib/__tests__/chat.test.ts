/**
 * @jest-environment node
 */
import {
  AMBIGUOUS_MS,
  chatFromEnv,
  GRACE_MS,
  HANDOFF_NOTE,
  HANDOFF_TEMPLATE,
  handOff,
  isChatId,
  MAX_MESSAGES,
  post,
  read,
  receive,
  STAFF_TEMPLATE,
  type Chat,
} from "../chat";
import { memoryRedis } from "../chat-store";
import type { Inbound, Outgoing } from "../whatsapp";

/**
 * The chat box's server side, end to end against the in-process store and a
 * fake of Meta: what reaches the staff member's phone, what the box shows,
 * and the ticks in between.
 */

const STAFF = "971500000001";
const VISITOR = "971501234567";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

function setup() {
  let t = Date.parse("2026-12-14T06:00:00Z");
  const sent: { to: string; message: Outgoing; wamid: string }[] = [];
  let refuse = false;
  const chat: Chat = {
    redis: memoryRedis(() => t),
    send: async (to, message) => {
      if (refuse) throw new Error("meta refused");
      const wamid = `wamid.${sent.length + 1}`;
      sent.push({ to, message, wamid });
      return wamid;
    },
    staff: STAFF,
    alias: { en: "Sara", ar: "سارة" },
    appSecret: "secret",
    now: () => t,
  };
  return {
    chat,
    sent,
    last: () => sent.at(-1)!,
    advance: (ms: number) => {
      t += ms;
    },
    refuse: (on: boolean) => {
      refuse = on;
    },
  };
}

let wamidSeq = 0;
const staffSays = (text: string | undefined, replyTo?: string): Inbound => ({
  messages: [
    {
      id: `in.${++wamidSeq}`,
      from: STAFF,
      ...(text === undefined ? {} : { text }),
      ...(replyTo ? { replyTo } : {}),
    },
  ],
  statuses: [],
});
const visitorSays = (text: string | undefined, from = VISITOR): Inbound => ({
  messages: [{ id: `in.${++wamidSeq}`, from, ...(text === undefined ? {} : { text }) }],
  statuses: [],
});
const status = (id: string, s: string): Inbound => ({
  messages: [],
  statuses: [{ id, status: s }],
});

const input = (text: string, id?: string) => ({
  id,
  text,
  page: "/pricing",
  locale: "en" as const,
});

async function start(s: ReturnType<typeof setup>, text = "Do you install in Arabian Ranches?") {
  const result = await post(s.chat, input(text), true);
  if (!result.ok) throw new Error("expected the post to go through");
  return result;
}

let errors: jest.SpyInstance;
beforeEach(() => {
  errors = jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  errors.mockRestore();
});

describe("isChatId", () => {
  it("accepts the ids the server gives out", () => {
    expect(isChatId(crypto.randomUUID())).toBe(true);
  });

  it.each([
    ["an empty string", ""],
    ["a word", "chat"],
    ["a key with a separator in it", "chat:1:m"],
    ["an upper-case uuid", "3F2A1B4C-1D2E-4F5A-8B6C-7D8E9F0A1B2C"],
    ["a version 1 uuid", "3f2a1b4c-1d2e-1f5a-8b6c-7d8e9f0a1b2c"],
    ["a number", 42],
    ["null", null],
    ["undefined", undefined],
  ])("refuses %s", (_name, value) => {
    expect(isChatId(value)).toBe(false);
  });
});

describe("post: a visitor's message", () => {
  it("starts a chat and gives its id back, with one tick", async () => {
    const s = setup();
    const result = await start(s);
    expect(isChatId(result.id)).toBe(true);
    expect(result.message).toMatchObject({
      from: "user",
      text: "Do you install in Arabian Ranches?",
      tick: "sent",
    });
  });

  it("reaches staff as the template while their window is shut, naming the chat and the page", async () => {
    const s = setup();
    const { id } = await start(s);
    const ref = `#${id.slice(0, 4).toUpperCase()}`;
    expect(s.sent).toHaveLength(1);
    expect(s.last().to).toBe(STAFF);
    expect(s.last().message).toEqual({
      template: STAFF_TEMPLATE,
      language: "en",
      params: [`${ref} · new chat on smarthaus.ae/pricing`, "Do you install in Arabian Ranches?"],
    });
  });

  it("says when the visitor wrote from the Arabic site", async () => {
    const s = setup();
    await post(s.chat, { text: "مرحبا", page: "/", locale: "ar" }, true);
    const message = s.last().message as { params: string[] };
    expect(message.params[0]).toMatch(/new chat on smarthaus\.ae\/ \(Arabic site\)$/);
    expect(message.params[1]).toBe("مرحبا");
  });

  it("keeps the chat's id for the next message, which names only the chat", async () => {
    const s = setup();
    const { id } = await start(s);
    const next = await post(s.chat, input("And how long does it take?", id), true);
    expect(next).toMatchObject({ ok: true, id });
    expect((s.last().message as { params: string[] }).params).toEqual([
      `#${id.slice(0, 4).toUpperCase()}`,
      "And how long does it take?",
    ]);
  });

  it("starts a fresh chat for an id that is not one of ours", async () => {
    const s = setup();
    const result = await post(s.chat, input("hello", "chat:everyone"), true);
    expect(result.ok && result.id).not.toBe("chat:everyone");
    expect(result.ok && isChatId(result.id)).toBe(true);
  });

  it("sends free text once staff have written to the chat number, inside their 24 hours", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, staffSays("Hi, yes we do."));
    await post(s.chat, input("Great, what does it cost?", id), true);
    expect(s.last().message).toEqual({
      text: `#${id.slice(0, 4).toUpperCase()}\nGreat, what does it cost?`,
    });
  });

  it("goes back to the template once 24 hours pass with nothing from staff", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, staffSays("Hi"));
    s.advance(24 * HOUR + 1);
    await post(s.chat, input("Still there?", id), true);
    expect(s.last().message).toMatchObject({ template: STAFF_TEMPLATE });
  });

  it("marks the message failed, and logs it, when Meta refuses", async () => {
    const s = setup();
    s.refuse(true);
    const result = await post(s.chat, input("hello"), true);
    expect(result.ok && result.message.tick).toBe("failed");
    expect(errors).toHaveBeenCalledWith("[chat] relay to staff failed", expect.any(Error));
    const view = await read(s.chat, (result as { id: string }).id);
    expect(view?.messages[0]?.tick).toBe("failed");
  });

  it("refuses a new chat out of hours, and sends and stores nothing", async () => {
    const s = setup();
    const result = await post(s.chat, input("hello"), false);
    expect(result).toEqual({ ok: false, error: "closed" });
    expect(s.sent).toHaveLength(0);
  });

  it("lets a chat go on past closing while staff answered within the grace period", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, staffSays("Hi there"));
    s.advance(GRACE_MS - MINUTE);
    expect(await post(s.chat, input("One more thing", id), false)).toMatchObject({ ok: true });
  });

  it("closes it once staff have been quiet past the grace period", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, staffSays("Hi there"));
    s.advance(GRACE_MS + MINUTE);
    expect(await post(s.chat, input("One more thing", id), false)).toEqual({
      ok: false,
      error: "closed",
    });
  });

  it("does not count the visitor's own messages as staff being there", async () => {
    const s = setup();
    const { id } = await start(s);
    expect(await post(s.chat, input("hello?", id), false)).toEqual({ ok: false, error: "closed" });
  });

  it(`stops a chat at ${MAX_MESSAGES} messages`, async () => {
    const s = setup();
    const { id } = await start(s);
    for (let i = 1; i < MAX_MESSAGES; i++) await post(s.chat, input(`line ${i}`, id), true);
    const before = s.sent.length;
    expect(await post(s.chat, input("one too many", id), true)).toEqual({
      ok: false,
      error: "full",
    });
    expect(s.sent).toHaveLength(before);
  });
});

describe("read: the chat as the box shows it", () => {
  it("is null for a chat that does not exist", async () => {
    expect(await read(setup().chat, crypto.randomUUID())).toBeNull();
  });

  it("is null once the chat has expired, seven days on", async () => {
    const s = setup();
    const { id } = await start(s);
    s.advance(7 * 24 * HOUR + 1);
    expect(await read(s.chat, id)).toBeNull();
  });

  it("keeps a chat alive while it is used", async () => {
    const s = setup();
    const { id } = await start(s);
    s.advance(6 * 24 * HOUR);
    await post(s.chat, input("back again", id), true);
    s.advance(2 * 24 * HOUR);
    expect((await read(s.chat, id))?.messages).toHaveLength(2);
  });

  it("turns one tick into two when Meta says delivered, and blue when read", async () => {
    const s = setup();
    const { id } = await start(s);
    const wamid = s.last().wamid;
    expect((await read(s.chat, id))?.messages[0]?.tick).toBe("sent");
    await receive(s.chat, status(wamid, "delivered"));
    expect((await read(s.chat, id))?.messages[0]?.tick).toBe("delivered");
    await receive(s.chat, status(wamid, "read"));
    expect((await read(s.chat, id))?.messages[0]?.tick).toBe("read");
  });

  it("stays blue when delivered arrives after read, as Meta's receipts can", async () => {
    const s = setup();
    const { id } = await start(s);
    const wamid = s.last().wamid;
    await receive(s.chat, status(wamid, "read"));
    await receive(s.chat, status(wamid, "delivered"));
    expect((await read(s.chat, id))?.messages[0]?.tick).toBe("read");
  });

  it("shows failed when Meta reports a failure after accepting", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, status(s.last().wamid, "failed"));
    expect((await read(s.chat, id))?.messages[0]?.tick).toBe("failed");
  });

  it("ignores receipts for messages that are not a chat's, and the 'sent' receipt", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, status("wamid.unknown", "read"));
    await receive(s.chat, status(s.last().wamid, "sent"));
    expect((await read(s.chat, id))?.messages[0]?.tick).toBe("sent");
  });

  it("marks everything before a staff reply read, and nothing after it", async () => {
    const s = setup();
    const { id } = await start(s, "first");
    await post(s.chat, input("second", id), true);
    await receive(s.chat, staffSays("Hello!"));
    await post(s.chat, input("third", id), true);
    const view = await read(s.chat, id);
    expect(view?.messages.map((m) => [m.from, m.text, m.tick])).toEqual([
      ["user", "first", "read"],
      ["user", "second", "read"],
      ["staff", "Hello!", undefined],
      ["user", "third", "sent"],
    ]);
  });

  it("keeps a failed message failed even after staff reply", async () => {
    const s = setup();
    s.refuse(true);
    const failed = await post(s.chat, input("lost"), true);
    s.refuse(false);
    const id = (failed as { id: string }).id;
    await post(s.chat, input("found", id), true);
    await receive(s.chat, staffSays("Got it"));
    expect((await read(s.chat, id))?.messages.map((m) => m.tick)).toEqual([
      "failed",
      "read",
      undefined,
    ]);
  });

  it("says whether the chat has moved to WhatsApp", async () => {
    const s = setup();
    const { id } = await start(s);
    expect((await read(s.chat, id))?.whatsapp).toBe(false);
    await handOff(s.chat, id, `+${VISITOR}`);
    expect((await read(s.chat, id))?.whatsapp).toBe(true);
  });
});

describe("receive: staff replies", () => {
  it("puts a plain reply in the last chat sent to staff", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, staffSays("Yes, we do. Which community?"));
    const view = await read(s.chat, id);
    expect(view?.messages.at(-1)).toMatchObject({
      from: "staff",
      text: "Yes, we do. Which community?",
    });
  });

  it("puts a swipe-reply in the chat it swiped, not the latest one", async () => {
    const s = setup();
    const first = await start(s, "from the first visitor");
    const firstWamid = s.last().wamid;
    const second = await start(s, "from the second visitor");
    await receive(s.chat, staffSays("This is for you, first visitor", firstWamid));
    expect((await read(s.chat, first.id))?.messages.at(-1)?.text).toBe(
      "This is for you, first visitor",
    );
    expect((await read(s.chat, second.id))?.messages).toHaveLength(1);
  });

  it("falls back to the last chat when the swiped message is not a chat's", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, staffSays("hello", "wamid.from-elsewhere"));
    expect((await read(s.chat, id))?.messages.at(-1)?.text).toBe("hello");
  });

  it("drops a reply when there has never been a chat", async () => {
    const s = setup();
    await receive(s.chat, staffSays("anyone?"));
    expect(s.sent).toHaveLength(0);
  });

  it("stores a message Meta delivers twice only once", async () => {
    const s = setup();
    const { id } = await start(s);
    const twice = staffSays("only once please");
    await receive(s.chat, twice);
    await receive(s.chat, twice);
    expect((await read(s.chat, id))?.messages.filter((m) => m.from === "staff")).toHaveLength(1);
  });

  it("tells staff that only text reaches the site, and shows the visitor nothing", async () => {
    const s = setup();
    const { id } = await start(s);
    await receive(s.chat, staffSays(undefined));
    expect(s.last()).toMatchObject({
      to: STAFF,
      message: { text: "Only text reaches the website chat." },
    });
    expect((await read(s.chat, id))?.messages).toHaveLength(1);
  });

  it("does not throw when that notice itself is refused", async () => {
    const s = setup();
    await start(s);
    s.refuse(true);
    await expect(receive(s.chat, staffSays(undefined))).resolves.toBeUndefined();
  });

  it("handles a message Meta sends again after the store failed the first time", async () => {
    const s = setup();
    const { id } = await start(s);
    const store = s.chat.redis;
    let down = true;
    s.chat.redis = async (commands) => {
      if (down && commands.some(([name]) => name === "RPUSH")) {
        down = false;
        throw new Error("store down");
      }
      return store(commands);
    };
    const reply = staffSays("Sorry, here it is");
    await expect(receive(s.chat, reply)).rejects.toThrow("store down");
    await receive(s.chat, reply);
    expect((await read(s.chat, id))?.messages.at(-1)?.text).toBe("Sorry, here it is");
  });

  it("still reports the first failure when unmarking the message fails too", async () => {
    const s = setup();
    await start(s);
    const store = s.chat.redis;
    s.chat.redis = async (commands) => {
      if (commands.some(([name]) => name === "RPUSH")) throw new Error("store down");
      if (commands.some(([name]) => name === "DEL")) throw new Error("still down");
      return store(commands);
    };
    await expect(receive(s.chat, staffSays("Hello"))).rejects.toThrow("store down");
  });

  it("handles receipts and messages in one call", async () => {
    const s = setup();
    const { id } = await start(s);
    const wamid = s.last().wamid;
    await receive(s.chat, {
      statuses: [{ id: wamid, status: "read" }],
      messages: staffSays("Morning!").messages,
    });
    const view = await read(s.chat, id);
    expect(view?.messages.map((m) => m.tick ?? m.text)).toEqual(["read", "Morning!"]);
  });
});

describe("handOff: carrying on in WhatsApp", () => {
  it("is refused for a chat that does not exist, and sends nothing", async () => {
    const s = setup();
    expect(await handOff(s.chat, crypto.randomUUID(), `+${VISITOR}`)).toBe("missing");
    expect(s.sent).toHaveLength(0);
  });

  it("writes to the visitor first, with the template, as the alias", async () => {
    const s = setup();
    const { id } = await start(s);
    expect(await handOff(s.chat, id, `+${VISITOR}`)).toBe("sent");
    const toVisitor = s.sent.find((m) => m.to === VISITOR);
    expect(toVisitor?.message).toEqual({
      template: HANDOFF_TEMPLATE,
      language: "en",
      params: ["Sara"],
    });
  });

  it("writes in Arabic, with the Arabic alias, for a chat from the Arabic site", async () => {
    const s = setup();
    const started = await post(s.chat, { text: "مرحبا", page: "/", locale: "ar" }, true);
    await handOff(s.chat, (started as { id: string }).id, `+${VISITOR}`);
    expect(s.sent.find((m) => m.to === VISITOR)?.message).toEqual({
      template: HANDOFF_TEMPLATE,
      language: "ar",
      params: ["سارة"],
    });
  });

  it("leaves a note in the chat, and tells staff the number", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    expect((await read(s.chat, id))?.messages.at(-1)).toMatchObject({
      from: "note",
      text: HANDOFF_NOTE,
    });
    const toStaff = s.last();
    expect(toStaff.to).toBe(STAFF);
    expect((toStaff.message as { params: string[] }).params[0]).toBe(
      `#${id.slice(0, 4).toUpperCase()} · asked to carry on in WhatsApp, +${VISITOR}`,
    );
  });

  it("happens once per chat: a second request sends nothing more", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    const count = s.sent.length;
    expect(await handOff(s.chat, id, "+971509999999")).toBe("sent");
    expect(s.sent).toHaveLength(count);
  });

  it("reports a refusal, logs it, and leaves the chat as it was", async () => {
    const s = setup();
    const { id } = await start(s);
    s.refuse(true);
    expect(await handOff(s.chat, id, `+${VISITOR}`)).toBe("failed");
    expect(errors).toHaveBeenCalledWith("[chat] hand-off failed", expect.any(Error));
    const view = await read(s.chat, id);
    expect(view?.whatsapp).toBe(false);
    expect(view?.messages).toHaveLength(1);
  });

  it("relays the visitor's WhatsApp answer as a chat of its own, naming the web chat as unverified", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    await receive(s.chat, visitorSays("Hi Sara, it's me from the website"));
    const [lead, text] = (s.last().message as { params: string[] }).params;
    expect(lead).toMatch(
      new RegExp(
        `^#[0-9A-F]{4} · on WhatsApp, \\+${VISITOR}, number given in #${id.slice(0, 4).toUpperCase()}, not verified$`,
      ),
    );
    expect(text).toBe("Hi Sara, it's me from the website");
  });

  it("keeps every web chat that gave the same number, so a later one cannot replace the first", async () => {
    const s = setup();
    const first = await start(s, "from the first visitor");
    const second = await start(s, "from someone else");
    await handOff(s.chat, first.id, `+${VISITOR}`);
    await handOff(s.chat, second.id, `+${VISITOR}`);
    await receive(s.chat, visitorSays("Hi"));
    const [lead] = (s.last().message as { params: string[] }).params;
    const [a, b] = [first.id, second.id].map((id) => id.slice(0, 4).toUpperCase());
    expect(lead).toMatch(new RegExp(`, number given in #${a}, #${b}, not verified$`));
  });

  it("names at most the last three web chats that gave the number", async () => {
    const s = setup();
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) {
      const { id } = await start(s, `visitor ${i}`);
      await handOff(s.chat, id, `+${VISITOR}`);
      ids.push(id.slice(0, 4).toUpperCase());
    }
    await receive(s.chat, visitorSays("Hi"));
    const [lead] = (s.last().message as { params: string[] }).params;
    expect(lead).toMatch(
      new RegExp(`, number given in #${ids.slice(1).join(", #")}, not verified$`),
    );
  });

  it("never shows the web chat what was written from the number it was given", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    await receive(s.chat, visitorSays("Hi Sara, it's me from the website"));
    expect((await read(s.chat, id))?.messages.map((m) => m.from)).toEqual(["user", "note"]);
  });

  it("never sends a web chat's replies to the number it was handed to", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    await receive(s.chat, visitorSays("Hi"));
    await receive(s.chat, staffSays("On the site", s.sent[0]!.wamid));
    expect(s.sent.filter((m) => m.to === VISITOR)).toHaveLength(1); // the template only
    expect((await read(s.chat, id))?.messages.at(-1)?.text).toBe("On the site");
  });

  it("sends a reply swiped on the WhatsApp chat to the visitor's WhatsApp", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    await receive(s.chat, visitorSays("Hi, here now"));
    await receive(s.chat, staffSays("Great, let's continue here.", s.last().wamid));
    expect(s.last()).toMatchObject({
      to: VISITOR,
      message: { text: "Great, let's continue here." },
    });
    expect((await read(s.chat, id))?.messages.at(-1)?.from).toBe("note");
  });

  it("stops sending to the visitor's WhatsApp 24 hours after they last wrote", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    await receive(s.chat, visitorSays("Hi"));
    const relay = s.last().wamid;
    s.advance(24 * HOUR + 1);
    await receive(s.chat, staffSays("Following up", relay));
    expect(s.sent.filter((m) => m.to === VISITOR)).toHaveLength(1);
  });

  it("logs, and does not throw, when a reply to the visitor's WhatsApp is refused", async () => {
    const s = setup();
    const { id } = await start(s);
    await handOff(s.chat, id, `+${VISITOR}`);
    await receive(s.chat, visitorSays("Hi"));
    const relay = s.last().wamid;
    const send = s.chat.send;
    s.chat.send = async (to, message) => {
      if (to === VISITOR) throw new Error("meta refused");
      return send(to, message);
    };
    await expect(receive(s.chat, staffSays("Hello", relay))).resolves.toBeUndefined();
    expect(errors).toHaveBeenCalledWith(
      "[chat] reply to visitor's WhatsApp failed",
      expect.any(Error),
    );
  });
});

describe("receive: an unswiped reply while two chats are open", () => {
  const TWO_CHATS =
    "Two chats are open, so this reached nobody. Swipe the message you are answering and send it again.";

  it("reaches nobody, and staff are told to swipe", async () => {
    const s = setup();
    const first = await start(s, "from the first visitor");
    const second = await start(s, "from the second visitor");
    await receive(s.chat, staffSays("Which one is this for?"));
    expect(s.last()).toMatchObject({ to: STAFF, message: { text: TWO_CHATS } });
    expect((await read(s.chat, first.id))?.messages).toHaveLength(1);
    expect((await read(s.chat, second.id))?.messages).toHaveLength(1);
  });

  it("still lets a swiped reply through", async () => {
    const s = setup();
    await start(s, "from the first visitor");
    const second = await start(s, "from the second visitor");
    await receive(s.chat, staffSays("For you", s.last().wamid));
    expect((await read(s.chat, second.id))?.messages.at(-1)?.text).toBe("For you");
  });

  it("goes to the latest chat once the other has been quiet for half an hour", async () => {
    const s = setup();
    const first = await start(s, "from the first visitor");
    s.advance(AMBIGUOUS_MS);
    const second = await start(s, "from the second visitor");
    await receive(s.chat, staffSays("Hello"));
    expect((await read(s.chat, second.id))?.messages.at(-1)?.text).toBe("Hello");
    expect((await read(s.chat, first.id))?.messages).toHaveLength(1);
  });

  it("is not set off by the same chat writing twice", async () => {
    const s = setup();
    const { id } = await start(s);
    await post(s.chat, input("and another thing", id), true);
    await receive(s.chat, staffSays("Both noted"));
    expect((await read(s.chat, id))?.messages.at(-1)?.text).toBe("Both noted");
  });
});

describe("receive: someone writing to the chat number directly", () => {
  it("opens a chat for them and relays it to staff", async () => {
    const s = setup();
    await receive(s.chat, visitorSays("Saw your van, do you do CCTV?", "971555555555"));
    const relayed = s.last();
    expect(relayed.to).toBe(STAFF);
    const [lead, text] = (relayed.message as { params: string[] }).params;
    expect(lead).toMatch(/^#[0-9A-F]{4} · on WhatsApp, \+971555555555$/);
    expect(text).toBe("Saw your van, do you do CCTV?");
  });

  it("keeps their later messages in the same chat", async () => {
    const s = setup();
    await receive(s.chat, visitorSays("one", "971555555555"));
    const firstLead = (s.last().message as { params: string[] }).params[0]!;
    await receive(s.chat, visitorSays("two", "971555555555"));
    const secondLead = (s.last().message as { params: string[] }).params[0]!;
    expect(secondLead.slice(0, 5)).toBe(firstLead.slice(0, 5));
  });

  it("answers their reply on WhatsApp, inside the window they opened", async () => {
    const s = setup();
    await receive(s.chat, visitorSays("Hello?", "971555555555"));
    await receive(s.chat, staffSays("Hi! How can we help?"));
    expect(s.last()).toMatchObject({
      to: "971555555555",
      message: { text: "Hi! How can we help?" },
    });
  });

  it("ignores a photo or voice note from them", async () => {
    const s = setup();
    await receive(s.chat, visitorSays(undefined, "971555555555"));
    expect(s.sent).toHaveLength(0);
  });
});

describe("chatFromEnv", () => {
  const complete = {
    WHATSAPP_TOKEN: "token",
    WHATSAPP_PHONE_NUMBER_ID: "123",
    WHATSAPP_APP_SECRET: "secret",
    CHAT_STAFF_NUMBER: STAFF,
    CHAT_ALIAS: "Sara",
  } as unknown as NodeJS.ProcessEnv;

  it("is set up with everything present", () => {
    const chat = chatFromEnv(complete);
    expect(chat).toMatchObject({
      staff: STAFF,
      appSecret: "secret",
      alias: { en: "Sara", ar: "Sara" },
    });
  });

  it.each([
    "WHATSAPP_TOKEN",
    "WHATSAPP_PHONE_NUMBER_ID",
    "WHATSAPP_APP_SECRET",
    "CHAT_STAFF_NUMBER",
    "CHAT_ALIAS",
  ])("is off without %s, so the site shows the WhatsApp link", (name) => {
    expect(chatFromEnv({ ...complete, [name]: "" })).toBeNull();
  });

  it("takes the Arabic alias when there is one", () => {
    expect(chatFromEnv({ ...complete, CHAT_ALIAS_AR: "سارة" })?.alias).toEqual({
      en: "Sara",
      ar: "سارة",
    });
  });

  it("is off on a deployment without Upstash, where chats would split across instances", () => {
    expect(chatFromEnv({ ...complete, VERCEL: "1" })).toBeNull();
  });

  it("shares one in-process store between calls, as two route files would", async () => {
    const a = chatFromEnv(complete)!;
    const b = chatFromEnv(complete)!;
    await a.redis([["SET", "probe", "1"]]);
    expect(await b.redis([["GET", "probe"]])).toEqual(["1"]);
  });

  it("uses Upstash when its address and token are set, on a deployment too", async () => {
    const fetched = jest
      .spyOn(global, "fetch")
      .mockResolvedValue(Response.json([{ result: "OK" }]));
    const chat = chatFromEnv({
      ...complete,
      VERCEL: "1",
      KV_REST_API_URL: "https://kv.example",
      KV_REST_API_TOKEN: "kv-token",
    })!;
    await chat.redis([["SET", "k", "v"]]);
    expect(fetched).toHaveBeenCalledWith("https://kv.example/pipeline", expect.anything());
    fetched.mockRestore();
  });
});
