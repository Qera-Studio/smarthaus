"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  GRACE_MS,
  HANDOFF_NOTE,
  MAX_TEXT,
  type ChatView,
  type Message,
  type Tick,
} from "../../lib/chat-shared";
import { HONEYPOT_FIELD } from "../../lib/contact-fields";
import { clock, isOpen, type Hours } from "../../lib/hours";
import { trackLead } from "../../lib/lead-events";
import { usePage } from "../../lib/use-page";
import { LocaleLink } from "../LocaleLink";
import { WhatsAppLink } from "../WhatsAppLink";
import styles from "./ChatBox.module.scss";

/**
 * The chat box (docs/updates/2.1.0.md, "A live chat box in business hours").
 * In business hours, in Dubai's time, the corner holds a launcher that says a
 * real person is there before anything is opened; out of them, and before the
 * script runs, the WhatsApp link. A chat from an earlier visit keeps the
 * launcher, so an answer that came later is waiting.
 *
 * The visitor writes; the server relays to the on-duty staff member's
 * WhatsApp (lib/chat.ts), and the box polls for their reply and the ticks.
 * Text only: no attachments, and every message is shown as text, never HTML.
 */

const STORE = "smarthaus-chat";
/** The id prefix of a message the box holds itself: on its way, or not sent. */
const LOCAL = "local-";
const SEEN = "smarthaus-chat-seen";
/** How often the box asks for replies: while open, and while a recent chat waits closed. */
export const OPEN_POLL_MS = 4000;
export const IDLE_POLL_MS = 15_000;
/** A closed box stops asking once the chat has been quiet this long. */
const IDLE_FOR_MS = 60 * 60_000;

type Shown = Omit<Message, "id"> & { id: string; tick?: Tick | "pending" };
type Problem = "failed" | "rate" | "full" | "closed";
type Handoff = "closed" | "form" | "sending";
type HandoffProblem = "invalid" | "failed" | "rate";

/**
 * The chat's id and how many replies were seen, in localStorage, read through
 * useSyncExternalStore: nothing on the server, the stored value once hydrated.
 * Storage can be refused (a locked-down browser); the chat then lasts the page.
 */
const memory = new Map<string, string>();
const listeners = new Set<() => void>();
function stored(name: string): string | null {
  try {
    return localStorage.getItem(name);
  } catch {
    return memory.get(name) ?? null;
  }
}
function store(name: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(name);
    else localStorage.setItem(name, value);
  } catch {
    if (value === null) memory.delete(name);
    else memory.set(name, value);
  }
  for (const listener of listeners) listener();
}
function subscribeStorage(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
const nothing = () => null;

/** The minute it is, ticking once a minute: business hours and the grace period. */
function subscribeMinute(listener: () => void) {
  const timer = setInterval(listener, 60_000);
  return () => clearInterval(timer);
}
const thisMinute = () => Math.floor(Date.now() / 60_000);

async function postJson(url: string, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  const answer = response
    ? ((await response.json().catch(() => ({}))) as Record<string, unknown>)
    : {};
  return { ok: response?.ok ?? false, answer };
}

function TickMark({ tick, label }: { tick: Tick | "pending"; label: string }) {
  return (
    <svg
      className={styles.tick}
      data-tick={tick}
      viewBox="0 0 18 12"
      width="18"
      height="12"
      role="img"
      aria-label={label}
    >
      {tick === "pending" || tick === "failed" ? (
        <>
          <circle cx="9" cy="6" r="4.5" />
          <path d={tick === "pending" ? "M9 3.5V6l1.75 1" : "M9 3.5v3m0 1.75v.25"} />
        </>
      ) : (
        <>
          <path d="M1.5 6.5 5 10l6.5-7.5" />
          {tick !== "sent" && <path d="M7.5 9.5 8 10l6.5-7.5" />}
        </>
      )}
    </svg>
  );
}

export function ChatBox({
  hours,
  alias,
  whatsapp,
}: {
  /** The site settings' opening hours, the footer's source. */
  hours: Hours;
  /** The on-duty staff member's alias, in the page's language; absent while the chat is off. */
  alias?: string | undefined;
  /** The business's WhatsApp, digits only: the fallback. */
  whatsapp: string;
}) {
  const { locale, href, t } = usePage();
  const c = t.chat;
  // Null on the server and while hydrating, so the link is what ships.
  const minute = useSyncExternalStore(subscribeMinute, thisMinute, nothing);
  const live = minute !== null && isOpen(hours, new Date(minute * 60_000));
  const id = useSyncExternalStore(subscribeStorage, () => stored(STORE), nothing);
  const seen = Number(useSyncExternalStore(subscribeStorage, () => stored(SEEN), nothing) ?? 0);
  const [messages, setMessages] = useState<Shown[]>([]);
  const [moved, setMoved] = useState(false);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [handoff, setHandoff] = useState<Handoff>("closed");
  const [handoffProblem, setHandoffProblem] = useState<HandoffProblem | null>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  /** Sends in flight. A poll then waits: it could hold the message being sent twice. */
  const sending = useRef(0);
  const ids = useId();
  const panelId = `${ids}-panel`;
  const titleId = `${ids}-title`;

  const forget = useCallback(() => {
    store(STORE, null);
    store(SEEN, null);
    setMessages([]);
    setMoved(false);
  }, []);

  const refresh = useCallback(async () => {
    if (!id || sending.current) return;
    const response = await fetch(`/api/chat?id=${id}`, { cache: "no-store" }).catch(() => null);
    if (response?.status === 404) return forget();
    if (!response?.ok) return;
    // Not JSON despite the 200: a captive portal's page, say.
    const view = (await response.json().catch(() => null)) as ChatView | null;
    if (!view || sending.current) return;
    setMoved(view.whatsapp);
    // Keep the box's own: on its way, or not sent, so the server never had it.
    setMessages((current) => [...view.messages, ...current.filter((m) => m.id.startsWith(LOCAL))]);
  }, [id, forget]);

  const lastAt = messages.at(-1)?.at ?? 0;
  useEffect(() => {
    if (!id) return;
    // Not while the tab is in the background: nobody is reading it.
    const poll = () => {
      if (!document.hidden) void refresh();
    };
    poll();
    const recent = Date.now() - lastAt < IDLE_FOR_MS;
    if (!open && !recent) return;
    const timer = setInterval(poll, open ? OPEN_POLL_MS : IDLE_POLL_MS);
    return () => clearInterval(timer);
    // lastAt is read once per (re)start: a new message restarts the clock.
  }, [id, open, refresh, lastAt]);

  // Replies count as seen when the box opens, and again when it closes, for
  // those that came while it was open.
  const replies = messages.filter((m) => m.from === "staff").length;
  const toggle = useCallback(
    (next: boolean) => {
      store(SEEN, String(replies));
      setOpen(next);
    },
    [replies],
  );

  useEffect(() => {
    if (!open) return;
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") toggle(false);
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [open, toggle]);

  // Focus goes into the box on opening, to the field or, when it cannot take
  // it (disabled out of hours, or the hand-off form up), to the box itself;
  // and back to the launcher on closing.
  useEffect(() => {
    if (open) (field.current && !field.current.disabled ? field.current : panel.current)?.focus();
    else if (wasOpen.current) launcher.current?.focus();
    wasOpen.current = open;
  }, [open]);

  useEffect(() => {
    if (open && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, messages.length]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const trap = new FormData(event.currentTarget).get(HONEYPOT_FIELD) ?? "";
    const pending: Shown = {
      id: `${LOCAL}${Date.now()}`,
      from: "user",
      text,
      at: Date.now(),
      tick: "pending",
    };
    setDraft("");
    setProblem(null);
    // Sending the words of a message that did not send is its retry: it takes that one's place.
    setMessages((current) => [
      ...current.filter((m) => !(m.tick === "failed" && m.id.startsWith(LOCAL) && m.text === text)),
      pending,
    ]);
    sending.current++;
    const { ok, answer } = await postJson("/api/chat", {
      ...(id ? { id } : {}),
      text,
      page: href,
      locale,
      [HONEYPOT_FIELD]: trap,
    });
    sending.current--;
    if (ok) {
      const message = answer.message as Shown;
      if (!id) {
        store(STORE, answer.id as string);
        trackLead("chat");
      }
      setMessages((current) => {
        const rest = current.filter((m) => m.id !== pending.id);
        return rest.some((m) => m.id === message.id) ? rest : [...rest, message];
      });
      if (message.tick === "failed") setProblem("failed");
      return;
    }
    setMessages((current) =>
      current.map((m) => (m.id === pending.id ? { ...m, tick: "failed" } : m)),
    );
    // Their words back in the field, so trying again is one press.
    setDraft((now) => now || text);
    const error = answer.error;
    setProblem(error === "closed" || error === "rate" || error === "full" ? error : "failed");
  }

  function enter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  async function handOff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const phone = new FormData(event.currentTarget).get("phone");
    setHandoff("sending");
    setHandoffProblem(null);
    const { ok, answer } = await postJson("/api/chat/handoff", { id, phone });
    if (ok) {
      setHandoff("closed");
      setMoved(true);
      void refresh();
      return;
    }
    setHandoff("form");
    setHandoffProblem(
      answer.error === "phone" ? "invalid" : answer.error === "rate" ? "rate" : "failed",
    );
  }

  // An open box stays open at closing time, with what the visitor was typing.
  if (!alias || (!live && messages.length === 0 && !open)) {
    return (
      <WhatsAppLink number={whatsapp} className={styles.whatsapp} label={t.messageWhatsApp}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/whatsapp.svg" alt="" width={24} height={24} />
      </WhatsAppLink>
    );
  }

  const lastStaff = messages.findLast((m) => m.from === "staff")?.at ?? -Infinity;
  const canWrite = live || (minute ?? 0) * 60_000 - lastStaff < GRACE_MS;
  const time = new Intl.DateTimeFormat(t.intl, { hour: "2-digit", minute: "2-digit" });
  const initial = alias.slice(0, 1);
  const fallback = (
    <WhatsAppLink number={whatsapp} className={styles.link}>
      {t.whatsapp}
    </WhatsAppLink>
  );

  return (
    <>
      {!open && (
        <button
          ref={launcher}
          type="button"
          className={styles.launcher}
          aria-expanded={false}
          aria-controls={panelId}
          onClick={() => toggle(true)}
        >
          <span className={styles.avatar} aria-hidden="true">
            {initial}
          </span>
          <span className={styles.launcherText}>
            <span className={styles.online}>{c.online(alias)}</span>
            <span className={styles.person}>{c.person}</span>
          </span>
          {replies > seen && (
            <span className={styles.unread}>
              <span className="visually-hidden">{c.unread}</span>
            </span>
          )}
        </button>
      )}

      {open && (
        <div
          ref={panel}
          id={panelId}
          role="dialog"
          aria-labelledby={titleId}
          tabIndex={-1}
          className={styles.panel}
        >
          <div className={styles.header}>
            <span className={styles.avatar} aria-hidden="true">
              {initial}
            </span>
            <div className={styles.heading}>
              <h2 id={titleId} className={styles.title}>
                {c.title(alias)}
              </h2>
              <p className={styles.status}>{live ? c.here(clock(hours.closes, locale)) : c.away}</p>
            </div>
            <button
              type="button"
              className={styles.close}
              aria-label={c.closeChat}
              onClick={() => toggle(false)}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>

          {id && !moved && handoff === "closed" && (
            <button type="button" className={styles.carryOn} onClick={() => setHandoff("form")}>
              {c.handoff.open}
            </button>
          )}

          <div className={styles.body}>
            <div className={styles.wallpaper} aria-hidden="true">
              {Array.from({ length: 36 }, (_, i) => (
                <span key={i}>{c.wallpaper}</span>
              ))}
            </div>
            <div ref={log} className={styles.log} role="log" aria-label={c.messages}>
              <p className={styles.note}>{c.intro(alias)}</p>
              {messages.map((m, i) => {
                if (m.from === "note") {
                  return m.text === HANDOFF_NOTE ? (
                    <p key={m.id} className={styles.note}>
                      {c.handoff.sent(alias)}
                    </p>
                  ) : null;
                }
                const name = m.from === "user" ? c.user : alias;
                return (
                  <div key={m.id} className={styles.message} data-from={m.from}>
                    {messages[i - 1]?.from === m.from ? (
                      <span className="visually-hidden">{name}</span>
                    ) : (
                      <p className={styles.sender}>{name}</p>
                    )}
                    <p className={styles.bubble}>
                      <span className={styles.text} dir="auto">
                        {m.text}
                      </span>
                      <span className={styles.meta}>
                        <time dateTime={new Date(m.at).toISOString()}>{time.format(m.at)}</time>
                        {m.tick && <TickMark tick={m.tick} label={c.ticks[m.tick]} />}
                      </span>
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {problem && (
            <p className={styles.problem} role="alert">
              {c[problem]} {problem !== "rate" && fallback}
            </p>
          )}

          {handoff === "closed" ? (
            <form className={styles.composer} onSubmit={send}>
              <label htmlFor={`${ids}-field`} className="visually-hidden">
                {c.field}
              </label>
              <textarea
                ref={field}
                id={`${ids}-field`}
                className={styles.field}
                rows={1}
                maxLength={MAX_TEXT}
                dir="auto"
                placeholder={c.placeholder}
                value={draft}
                disabled={!canWrite}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={enter}
              />
              {/* The forms' honeypot: out of sight, the tree and the tab order. */}
              <div className="visually-hidden" aria-hidden="true">
                <label htmlFor={`${ids}-company`}>{t.form.company}</label>
                <input
                  id={`${ids}-company`}
                  name={HONEYPOT_FIELD}
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>
              <button
                type="submit"
                className={styles.send}
                aria-label={c.send}
                disabled={!canWrite || !draft.trim()}
              >
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </button>
            </form>
          ) : (
            <form className={styles.handoff} onSubmit={handOff} noValidate>
              <p className={styles.handoffLead}>{c.handoff.lead(alias)}</p>
              <label htmlFor={`${ids}-phone`} className={styles.label}>
                {c.handoff.label}
              </label>
              <input
                id={`${ids}-phone`}
                className={styles.phone}
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                dir="ltr"
                required
                aria-invalid={handoffProblem === "invalid" || undefined}
                aria-describedby={handoffProblem ? `${ids}-phone-problem` : undefined}
              />
              {handoffProblem && (
                <p id={`${ids}-phone-problem`} className={styles.problem} role="alert">
                  {c.handoff[handoffProblem]} {handoffProblem !== "invalid" && fallback}
                </p>
              )}
              <p className={styles.notice}>
                {c.handoff.notice}{" "}
                <LocaleLink href="/privacy" className={styles.link}>
                  {c.handoff.privacy}
                </LocaleLink>
              </p>
              <div className={styles.actions}>
                <button type="submit" className={styles.primary} disabled={handoff === "sending"}>
                  {c.handoff.submit}
                </button>
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => {
                    setHandoff("closed");
                    setHandoffProblem(null);
                  }}
                >
                  {c.handoff.cancel}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </>
  );
}
