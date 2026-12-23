/**
 * What the chat box's browser side and server side (lib/chat.ts) share. Kept
 * apart because the server side imports Node's crypto, which a client bundle
 * cannot carry.
 */

export type From = "user" | "staff" | "note";
export type Message = {
  id: string;
  from: From;
  text: string;
  at: number;
  /** A staff reply put into Arabic by Claude: the box says so. */
  translated?: true;
};
/** WhatsApp's ticks: one grey, two grey, two blue. Or not sent at all. */
export type Tick = "sent" | "delivered" | "read" | "failed";
export type ChatView = {
  /** `seenAt`: when a read message was read, by the receipt or the reply. */
  messages: (Message & { tick?: Tick; seenAt?: number })[];
  /** Whether the visitor asked for the reply on WhatsApp, or by email. */
  whatsapp: boolean;
  email: boolean;
};

/** A note's text: a code the box writes out in the page's language. */
export const HANDOFF_NOTE = "handoff";
export const EMAIL_NOTE = "email";

/**
 * How a chat is named to staff on their phone ("#3F2A") and to the visitor
 * taking it to WhatsApp ("ref 3F2A"): the id's first four characters, the
 * same on both sides so staff can match them.
 */
export const refOf = (id: string) => id.slice(0, 4).toUpperCase();

/** Under Meta's 1,024 characters for a template's body, with the template's own words. */
export const MAX_TEXT = 800;
