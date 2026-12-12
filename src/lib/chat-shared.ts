/**
 * What the chat box's browser side and server side (lib/chat.ts) share. Kept
 * apart because the server side imports Node's crypto, which a client bundle
 * cannot carry.
 */

export type From = "user" | "staff" | "note";
export type Message = { id: string; from: From; text: string; at: number };
/** WhatsApp's ticks: one grey, two grey, two blue. Or not sent at all. */
export type Tick = "sent" | "delivered" | "read" | "failed";
export type ChatView = { messages: (Message & { tick?: Tick })[]; whatsapp: boolean };

/** The note's text: a code the box writes out in the page's language. */
export const HANDOFF_NOTE = "handoff";

/** Under Meta's 1,024 characters for a template's body, with the template's own words. */
export const MAX_TEXT = 800;

/** After closing time, a chat the staff member answered this recently can go on. */
export const GRACE_MS = 30 * 60_000;
