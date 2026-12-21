import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Meta's WhatsApp Business Platform (Cloud API), by fetch: what the chat box
 * sends to staff and, after a hand-off, to the visitor. Each Graph version
 * lasts about two years; check it when the number is set up.
 */
const GRAPH = "https://graph.facebook.com/v24.0";

export type Outgoing =
  /** Free text: only inside the 24 hours after the recipient last wrote to us. */
  | { text: string; replyTo?: string }
  /** An approved template: any time. */
  | { template: string; language: string; params: string[] };

export type Send = (to: string, message: Outgoing) => Promise<string>;

/** Meta's template parameters refuse newlines, tabs and runs of spaces. */
export const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** Sends one message and returns Meta's id for it (`wamid...`). Throws on any refusal. */
export function cloudApi(token: string, phoneNumberId: string, waitMs = 10_000): Send {
  return async (to, message) => {
    const body =
      "text" in message
        ? {
            type: "text",
            text: { body: message.text, preview_url: false },
            ...(message.replyTo ? { context: { message_id: message.replyTo } } : {}),
          }
        : {
            type: "template",
            template: {
              name: message.template,
              language: { code: message.language },
              components: [
                {
                  type: "body",
                  parameters: message.params.map((text) => ({ type: "text", text: oneLine(text) })),
                },
              ],
            },
          };
    const response = await fetch(`${GRAPH}/${phoneNumberId}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        ...body,
      }),
      cache: "no-store",
      // A Meta that hangs fails the message, rather than holding the visitor's send open.
      signal: AbortSignal.timeout(waitMs),
    });
    const answer = (await response.json().catch(() => ({}))) as {
      messages?: { id: string }[];
      error?: { code?: number; message?: string };
    };
    const id = answer.messages?.[0]?.id;
    if (!response.ok || !id) {
      throw new Error(
        `whatsapp refused (${response.status}, code ${answer.error?.code ?? "none"})`,
      );
    }
    return id;
  };
}

/**
 * Whether a caller's string is the secret, in a time that does not depend on
 * where they differ, so it cannot be guessed a character at a time. Only the
 * length can be learnt.
 */
export function sameSecret(given: string, secret: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Whether a webhook call is Meta's: `X-Hub-Signature-256` is the app secret's
 * HMAC of the raw bytes.
 */
export function signedByMeta(raw: Buffer, header: string | null, appSecret: string): boolean {
  return sameSecret(
    header ?? "",
    `sha256=${createHmac("sha256", appSecret).update(raw).digest("hex")}`,
  );
}

/** What one webhook call carries that the chat box reads. */
export type Inbound = {
  messages: { id: string; from: string; text?: string; replyTo?: string }[];
  /** `at`: when it happened, in ms, from Meta's timestamp, when there is one. */
  statuses: { id: string; status: string; at?: number }[];
};

type Payload = {
  entry?: {
    changes?: {
      value?: {
        metadata?: { phone_number_id?: string };
        messages?: {
          id: string;
          from: string;
          type: string;
          text?: { body?: string };
          context?: { id?: string };
        }[];
        statuses?: { id: string; status: string; timestamp?: string }[];
      };
    }[];
  }[];
};

/** Each item of a list that is one, skipping holes: a signed payload can still be odd. */
const each = <T>(list: T[] | undefined): NonNullable<T>[] =>
  Array.isArray(list) ? list.filter((item): item is NonNullable<T> => item != null) : [];

/**
 * Flattens Meta's entry/changes/value nesting. Anything not text has no
 * `text`. Given `ours`, what was sent to any other of the app's numbers (Meta's
 * test number, a second line) is skipped.
 */
export function inbound(payload: unknown, ours?: string): Inbound {
  const values = each((payload as Payload | null)?.entry)
    .flatMap((e) => each(e.changes).map((c) => c.value ?? {}))
    .filter((v) => ours === undefined || v.metadata?.phone_number_id === ours);
  return {
    messages: values.flatMap((v) =>
      each(v.messages).map((m) => ({
        id: m.id,
        from: m.from,
        ...(m.type === "text" && m.text?.body ? { text: m.text.body } : {}),
        ...(m.context?.id ? { replyTo: m.context.id } : {}),
      })),
    ),
    statuses: values.flatMap((v) =>
      each(v.statuses).map(({ id, status, timestamp }) => ({
        id,
        status,
        ...(Number(timestamp) > 0 ? { at: Number(timestamp) * 1000 } : {}),
      })),
    ),
  };
}
