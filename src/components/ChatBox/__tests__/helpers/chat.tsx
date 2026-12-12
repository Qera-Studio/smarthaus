import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { HANDOFF_NOTE, type Message, type Tick } from "../../../../lib/chat-shared";
import type { Hours } from "../../../../lib/hours";
import { ChatBox } from "../../ChatBox";

/**
 * The chat box's two suites' shared setup. The server is a fake fetch that
 * keeps the chat as lib/chat.ts does: a message is stored when it is sent, and
 * every poll reads the whole chat back with its ticks. Each suite mocks
 * next/navigation itself, since jest.mock is per file.
 */

export const NUMBER = "971543755150";
export const STORE = "smarthaus-chat";
export const SEEN = "smarthaus-chat-seen";
export const MINUTE = 60_000;
export const HOURS: Hours = {
  days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  opens: "09:00",
  closes: "18:00",
};
/** Monday noon in Dubai (UTC+4). */
export const OPEN = Date.parse("2026-12-14T08:00:00Z");
/** The same Monday at 7pm, after closing. */
export const EVENING = Date.parse("2026-12-14T15:00:00Z");
/** Sunday noon, a day the business is closed. */
export const SUNDAY = Date.parse("2026-12-20T08:00:00Z");
/** 5:59pm, a minute before closing. */
export const CLOSING = Date.parse("2026-12-14T13:59:00Z");

export type Shown = Message & { tick?: Tick };
export type Body = Record<string, unknown>;
export type Answer = { status?: number; json?: unknown } | "offline";

type Handler = (body: Body) => Answer | Promise<Answer>;
export const server = {
  messages: [] as Shown[],
  whatsapp: false,
  /** Answers every poll instead of the chat, while set. */
  poll: null as Answer | null,
  send: accept as Handler,
  handoff: handOver as Handler,
};
export const requests: { method: string; url: string; body?: Body; init?: RequestInit }[] = [];
let count = 0;

/** What lib/chat.ts does with a message: stores it, then answers with it. */
export function accept(body: Body): Answer {
  const message: Shown = {
    id: `m${++count}`,
    from: "user",
    text: String(body.text),
    at: Date.now(),
    tick: "sent",
  };
  server.messages.push(message);
  return { json: { id: body.id ?? "chat-1", message } };
}

export function handOver(): Answer {
  server.whatsapp = true;
  server.messages.push({ id: "note", from: "note", text: HANDOFF_NOTE, at: Date.now() });
  return { json: { ok: true } };
}

function respond(answer: Answer): Response {
  if (answer === "offline") throw new TypeError("Failed to fetch");
  const status = answer.status ?? 200;
  return {
    ok: status < 300,
    status,
    json: async () => {
      if (answer.json === undefined) throw new SyntaxError("Unexpected end of JSON input");
      return answer.json;
    },
  } as Response;
}

const chat = () => ({
  json: JSON.parse(JSON.stringify({ messages: server.messages, whatsapp: server.whatsapp })),
});

beforeEach(() => {
  jest.useFakeTimers({ now: OPEN });
  localStorage.clear();
  server.messages = [];
  server.whatsapp = false;
  server.poll = null;
  server.send = accept;
  server.handoff = handOver;
  requests.length = 0;
  count = 0;
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body = init?.body ? (JSON.parse(String(init.body)) as Body) : undefined;
    requests.push({ method, url, body, init });
    if (method === "GET") return respond(server.poll ?? chat());
    return respond(await (url === "/api/chat" ? server.send(body!) : server.handoff(body!)));
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  Reflect.deleteProperty(global, "fetch");
});

export function deferred() {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  return { gate, release: () => act(async () => release()) };
}

export const user = (id: string, text: string, ago: number, tick: Tick = "sent"): Shown => ({
  id,
  from: "user",
  text,
  at: Date.now() - ago,
  tick,
});
export const staff = (id: string, text: string, ago: number): Shown => ({
  id,
  from: "staff",
  text,
  at: Date.now() - ago,
});

/** A chat from an earlier visit: its id stored, its messages on the server. */
export function resume(...messages: Shown[]) {
  localStorage.setItem(STORE, "chat-1");
  server.messages = messages;
}

export type Props = Parameters<typeof ChatBox>[0];
export const box = (props: Partial<Props> = {}) => (
  <ChatBox hours={HOURS} alias="Sara" whatsapp={NUMBER} {...props} />
);
export async function mount(props: Partial<Props> = {}) {
  const utils = render(box(props));
  await settle();
  return utils;
}

export const settle = () => act(async () => {});
export const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

export const launcher = () => screen.getByRole("button", { name: /Sara is online/ });
export const iconLink = () =>
  screen.getByRole("link", { name: "Message us on WhatsApp (opens in a new tab)" });
export const dialog = () => screen.getByRole("dialog", { name: "You’re talking to Sara" });
export const field = () => screen.getByRole("textbox", { name: "Your message" });
export const sendButton = () => screen.getByRole("button", { name: "Send" });
export const log = () => screen.getByRole("log", { name: "Messages" });
export const carryOn = () => screen.queryByRole("button", { name: "Carry on in WhatsApp" });
export const gets = () => requests.filter((r) => r.method === "GET").length;
export const posts = (url = "/api/chat") =>
  requests.filter((r) => r.method === "POST" && r.url === url);
export const bubble = (text: string) =>
  within(log()).getByText(text).closest<HTMLElement>("[data-from]")!;
export const tickOf = (text: string) =>
  within(bubble(text)).queryByRole("img")?.getAttribute("aria-label");

export async function openBox() {
  fireEvent.click(launcher());
  await settle();
}
export async function write(text: string) {
  fireEvent.change(field(), { target: { value: text } });
  fireEvent.keyDown(field(), { key: "Enter" });
  await settle();
}
