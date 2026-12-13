/**
 * @jest-environment node
 */
import { createHmac } from "node:crypto";
import { cloudApi, inbound, oneLine, signedByMeta } from "../whatsapp";

/**
 * Meta's WhatsApp Cloud API as the chat box meets it: what goes out to a
 * phone, how a webhook call is believed, and what is read out of one.
 */

const TOKEN = "EAAG-secret-token";

describe("oneLine", () => {
  it("turns newlines, tabs and runs of spaces into single spaces", () => {
    expect(oneLine("Hi,\n\nwhat\tdoes it    cost?")).toBe("Hi, what does it cost?");
  });

  it("trims both ends", () => {
    expect(oneLine("  \n hello \t ")).toBe("hello");
  });
});

describe("cloudApi", () => {
  let fetchSpy: jest.SpyInstance;

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  const meta = (body: unknown, status = 200) => {
    fetchSpy = jest.spyOn(global, "fetch").mockResolvedValue(Response.json(body, { status }));
  };
  const sentBody = () => JSON.parse(fetchSpy.mock.calls[0][1].body);

  it("gives up on a Meta that does not answer in time", async () => {
    fetchSpy = jest.spyOn(global, "fetch").mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal!.reason));
        }),
    );
    await expect(
      cloudApi(TOKEN, "1234567890", 20)("971500000001", { text: "hi" }),
    ).rejects.toThrow();
  });

  it("waits ten seconds for Meta by default", async () => {
    const timeout = jest.spyOn(AbortSignal, "timeout");
    meta({ messages: [{ id: "wamid.1" }] });
    await cloudApi(TOKEN, "1234567890")("971500000001", { text: "hi" });
    expect(timeout).toHaveBeenCalledWith(10_000);
    expect(fetchSpy.mock.calls[0][1].signal).toBe(timeout.mock.results[0]!.value);
    timeout.mockRestore();
  });

  it("posts to the number's messages endpoint with the token, never cached", async () => {
    meta({ messages: [{ id: "wamid.1" }] });
    await cloudApi(TOKEN, "1234567890")("971500000001", { text: "hi" });
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("https://graph.facebook.com/v24.0/1234567890/messages");
    expect(init).toMatchObject({
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
      cache: "no-store",
    });
  });

  it("sends free text without a link preview, and gives Meta's id back", async () => {
    meta({ messages: [{ id: "wamid.text" }] });
    const id = await cloudApi(TOKEN, "1")("971500000001", { text: "#3F2A\nDo you install?" });
    expect(id).toBe("wamid.text");
    expect(sentBody()).toEqual({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: "971500000001",
      type: "text",
      text: { body: "#3F2A\nDo you install?", preview_url: false },
    });
  });

  it("sends a reply as a swipe-reply to the message it answers", async () => {
    meta({ messages: [{ id: "wamid.reply" }] });
    await cloudApi(TOKEN, "1")("971501234567", { text: "Yes", replyTo: "wamid.original" });
    expect(sentBody().context).toEqual({ message_id: "wamid.original" });
  });

  it("sends a template with its language and each parameter on one line", async () => {
    meta({ messages: [{ id: "wamid.template" }] });
    const id = await cloudApi(TOKEN, "1")("971500000001", {
      template: "website_chat",
      language: "ar",
      params: ["#3F2A · new chat", "first line\nsecond   line"],
    });
    expect(id).toBe("wamid.template");
    expect(sentBody()).toEqual({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: "971500000001",
      type: "template",
      template: {
        name: "website_chat",
        language: { code: "ar" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: "#3F2A · new chat" },
              { type: "text", text: "first line second line" },
            ],
          },
        ],
      },
    });
  });

  it("throws with the status and Meta's error code when Meta refuses", async () => {
    meta({ error: { code: 131047, message: "Re-engagement message" } }, 400);
    await expect(cloudApi(TOKEN, "1")("971500000001", { text: "hi" })).rejects.toThrow(
      "whatsapp refused (400, code 131047)",
    );
  });

  it("never puts the token in the error", async () => {
    meta({ error: { code: 190, message: `Invalid OAuth access token ${TOKEN}` } }, 401);
    const error = await cloudApi(TOKEN, "1")("971500000001", { text: "hi" }).catch((e) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe("whatsapp refused (401, code 190)");
    expect(error.message).not.toContain(TOKEN);
  });

  it("throws when Meta answers 200 without a message id", async () => {
    meta({ messages: [] });
    await expect(cloudApi(TOKEN, "1")("971500000001", { text: "hi" })).rejects.toThrow(
      "whatsapp refused (200, code none)",
    );
  });

  it("throws when Meta answers an error without a code", async () => {
    meta({ error: { message: "Service unavailable" } }, 503);
    await expect(cloudApi(TOKEN, "1")("971500000001", { text: "hi" })).rejects.toThrow(
      "whatsapp refused (503, code none)",
    );
  });

  it("throws, rather than failing to parse, when the answer is not JSON", async () => {
    fetchSpy = jest
      .spyOn(global, "fetch")
      .mockResolvedValue(new Response("<html>Bad Gateway</html>", { status: 502 }));
    await expect(cloudApi(TOKEN, "1")("971500000001", { text: "hi" })).rejects.toThrow(
      "whatsapp refused (502, code none)",
    );
  });

  it("throws on a refusal even when the answer carries an id", async () => {
    meta({ messages: [{ id: "wamid.odd" }] }, 500);
    await expect(cloudApi(TOKEN, "1")("971500000001", { text: "hi" })).rejects.toThrow(
      "whatsapp refused (500, code none)",
    );
  });
});

describe("signedByMeta", () => {
  const SECRET = "app-secret";
  const sign = (raw: Buffer, secret = SECRET) =>
    `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
  const body = Buffer.from('{"object":"whatsapp_business_account"}');

  it("believes a call signed with the app secret", () => {
    expect(signedByMeta(body, sign(body), SECRET)).toBe(true);
  });

  it("believes a signed body with Arabic in it, since the raw bytes are what is signed", () => {
    const arabic = Buffer.from('{"text":"مرحبا، هل تركبون في المرابع العربية؟"}');
    expect(signedByMeta(arabic, sign(arabic), SECRET)).toBe(true);
  });

  it("refuses a call signed with another secret", () => {
    expect(signedByMeta(body, sign(body, "attacker-secret"), SECRET)).toBe(false);
  });

  it("refuses a body changed after it was signed", () => {
    const changed = Buffer.from('{"object":"whatsapp_business_account","x":1}');
    expect(signedByMeta(changed, sign(body), SECRET)).toBe(false);
  });

  it("refuses a call with no signature", () => {
    expect(signedByMeta(body, null, SECRET)).toBe(false);
  });

  it("refuses an empty signature", () => {
    expect(signedByMeta(body, "", SECRET)).toBe(false);
  });

  it("refuses the bare hex without its sha256= prefix", () => {
    expect(signedByMeta(body, sign(body).slice("sha256=".length), SECRET)).toBe(false);
  });

  it("refuses, without throwing, a signature of the wrong length", () => {
    expect(signedByMeta(body, sign(body).slice(0, -1), SECRET)).toBe(false);
    expect(signedByMeta(body, `${sign(body)}0`, SECRET)).toBe(false);
  });

  it("refuses, without throwing, a header as long as a signature in characters but not in bytes", () => {
    const header = `sha256=${"é".repeat(64)}`;
    expect(header.length).toBe(sign(body).length);
    expect(signedByMeta(body, header, SECRET)).toBe(false);
  });
});

describe("inbound", () => {
  const STAFF = "971500000001";
  const VISITOR = "971501234567";

  it("reads a text message, its swipe-reply and a read receipt out of Meta's payload", () => {
    const payload = {
      object: "whatsapp_business_account",
      entry: [
        {
          id: "1",
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "whatsapp",
                metadata: { phone_number_id: "123" },
                messages: [
                  {
                    from: STAFF,
                    id: "wamid.in1",
                    timestamp: "1",
                    type: "text",
                    text: { body: "Yes, we do." },
                    context: { from: "971400000000", id: "wamid.X" },
                  },
                ],
                statuses: [
                  { id: "wamid.X", status: "read", timestamp: "1765695720", recipient_id: STAFF },
                ],
              },
            },
          ],
        },
      ],
    };
    expect(inbound(payload)).toEqual({
      messages: [{ id: "wamid.in1", from: STAFF, text: "Yes, we do.", replyTo: "wamid.X" }],
      // Meta's timestamp is in seconds; the chat counts in milliseconds.
      statuses: [{ id: "wamid.X", status: "read", at: 1_765_695_720_000 }],
    });
  });

  it.each([
    ["no timestamp", {}],
    ["an empty one", { timestamp: "" }],
    ["one that is not a number", { timestamp: "soon" }],
    ["zero", { timestamp: "0" }],
    ["a negative one", { timestamp: "-5" }],
  ])("reads a receipt with %s as having no time", (_name, extra) => {
    const payload = {
      entry: [{ changes: [{ value: { statuses: [{ id: "w", status: "read", ...extra }] } }] }],
    };
    expect(inbound(payload).statuses).toEqual([{ id: "w", status: "read" }]);
  });

  it("skips what was sent to another number, when told which is ours", () => {
    const sentTo = (number: string, from: string) => ({
      metadata: { phone_number_id: number },
      messages: [{ from, id: `wamid.${from}`, type: "text", text: { body: "hi" } }],
    });
    const payload = {
      entry: [{ changes: [{ value: sentTo("123", STAFF) }, { value: sentTo("999", VISITOR) }] }],
    };
    expect(inbound(payload, "123").messages.map((m) => m.from)).toEqual([STAFF]);
    expect(inbound(payload).messages).toHaveLength(2);
  });

  it("reads a message that answers nothing as having no replyTo", () => {
    const payload = {
      entry: [
        {
          changes: [
            {
              value: { messages: [{ id: "m", from: VISITOR, type: "text", text: { body: "hi" } }] },
            },
          ],
        },
      ],
    };
    expect(inbound(payload).messages).toEqual([{ id: "m", from: VISITOR, text: "hi" }]);
  });

  it.each([
    ["a photo", { type: "image", image: { id: "media.1" } }],
    ["a voice note", { type: "audio", audio: { id: "media.2" } }],
    ["a text message with no body", { type: "text", text: {} }],
    ["a text message with an empty body", { type: "text", text: { body: "" } }],
    ["a caption-like text on a non-text type", { type: "image", text: { body: "look" } }],
  ])("gives %s no text, so it is never shown as words", (_name, message) => {
    const payload = {
      entry: [{ changes: [{ value: { messages: [{ id: "m", from: VISITOR, ...message }] } }] }],
    };
    expect(inbound(payload).messages).toEqual([{ id: "m", from: VISITOR }]);
  });

  it("keeps the swipe-reply of a message that is not text", () => {
    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                messages: [{ id: "m", from: STAFF, type: "image", context: { id: "wamid.X" } }],
              },
            },
          ],
        },
      ],
    };
    expect(inbound(payload).messages).toEqual([{ id: "m", from: STAFF, replyTo: "wamid.X" }]);
  });

  it("flattens every entry and change, in order", () => {
    const text = (id: string) => ({ id, from: VISITOR, type: "text", text: { body: id } });
    const payload = {
      entry: [
        {
          changes: [
            { value: { messages: [text("a"), text("b")] } },
            { value: { statuses: [{ id: "s1", status: "delivered" }] } },
          ],
        },
        {
          changes: [{ value: { messages: [text("c")], statuses: [{ id: "s2", status: "read" }] } }],
        },
      ],
    };
    const result = inbound(payload);
    expect(result.messages.map((m) => m.id)).toEqual(["a", "b", "c"]);
    expect(result.statuses).toEqual([
      { id: "s1", status: "delivered" },
      { id: "s2", status: "read" },
    ]);
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["a string", "hello"],
    ["a number", 42],
    ["an empty object", {}],
    ["no entries", { entry: [] }],
    ["an entry without changes", { entry: [{ id: "1" }] }],
    ["a change without a value", { entry: [{ changes: [{ field: "messages" }] }] }],
    ["a value with neither messages nor statuses", { entry: [{ changes: [{ value: {} }] }] }],
  ])("reads nothing from %s", (_name, payload) => {
    expect(inbound(payload)).toEqual({ messages: [], statuses: [] });
  });
});

/**
 * Found by review: a payload Meta signed can still have holes in its lists.
 * The webhook must not answer 500 to one, or Meta retries it for days.
 */
describe("inbound, with holes in Meta's lists", () => {
  const message = { id: "wamid.in1", from: "971500000001", type: "text", text: { body: "hi" } };

  it.each<[string, unknown]>([
    ["an entry that is an object, not a list", { entry: {} }],
    ["a null entry", { entry: [null] }],
    ["a null change", { entry: [{ changes: [null] }] }],
    ["a null value", { entry: [{ changes: [{ value: null }] }] }],
    ["a null message", { entry: [{ changes: [{ value: { messages: [null] } }] }] }],
    ["a null status", { entry: [{ changes: [{ value: { statuses: [null] } }] }] }],
    ["messages that are a string", { entry: [{ changes: [{ value: { messages: "hi" } }] }] }],
  ])("reads %s as nothing, without throwing", (_name, payload) => {
    expect(inbound(payload)).toEqual({ messages: [], statuses: [] });
  });

  it("keeps the good items beside the holes", () => {
    const payload = {
      entry: [
        null,
        {
          changes: [
            null,
            {
              value: {
                messages: [null, message],
                statuses: [undefined, { id: "wamid.out1", status: "read" }],
              },
            },
          ],
        },
      ],
    };
    expect(inbound(payload)).toEqual({
      messages: [{ id: "wamid.in1", from: "971500000001", text: "hi" }],
      statuses: [{ id: "wamid.out1", status: "read" }],
    });
  });
});
