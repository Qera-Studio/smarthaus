"use client";

import { ArrowDown, ArrowRight, ArrowUp, Clock, Layers, Moon, X } from "lucide-react";
import {
  Fragment,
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
  EMAIL_NOTE,
  HANDOFF_NOTE,
  MAX_TEXT,
  refOf,
  type ChatView,
  type Message,
  type Tick,
} from "../../lib/chat-shared";
import { HONEYPOT_FIELD } from "../../lib/contact-fields";
import { clock, isOpen, reopens, type Hours } from "../../lib/hours";
import { trackLead } from "../../lib/lead-events";
import { latestEntry } from "../../lib/observer";
import { usePage } from "../../lib/use-page";
import { LocaleLink } from "../LocaleLink";
import { WhatsAppLink } from "../WhatsAppLink";
import styles from "./ChatBox.module.scss";

/**
 * The chat box (docs/updates/2.1.0.md, "A live chat box in business hours";
 * redesigned from Shivanshu's brief, 2026-12-12). The corner holds a launcher
 * that says a real person is there, or when they are back, in Dubai's time;
 * before the script runs, the WhatsApp link.
 *
 * The visitor writes; the server relays to the on-duty staff member's
 * WhatsApp (lib/chat.ts), and the box polls for their reply and its receipt.
 * Out of hours a question still goes, and the visitor may say where the reply
 * should reach them. Nothing is shown that did not happen: "seen" is the staff
 * phone's own read receipt, and WhatsApp gives no typing or online signal, so
 * there is none here. Text only, and every message shown as text, never HTML.
 */

const STORE = "smarthaus-chat";
/** The id prefix of a message the box holds itself: on its way, or not sent. */
const LOCAL = "local-";
const SEEN = "smarthaus-chat-seen";
/** The chat the visitor took to WhatsApp, and the one they asked no reply for. */
const MOVED = "smarthaus-chat-moved";
const DECLINED = "smarthaus-chat-declined";
/** How often the box asks for replies: while open, and while a recent chat waits closed. */
export const OPEN_POLL_MS = 4000;
export const IDLE_POLL_MS = 15_000;
/** A closed box stops asking once the chat has been quiet this long. */
const IDLE_FOR_MS = 60 * 60_000;

type Shown = Omit<Message, "id"> & { id: string; tick?: Tick | "pending"; seenAt?: number };
type Problem = "failed" | "rate" | "full";
type Channel = "whatsapp" | "email";

/**
 * The chat's id and the box's own marks, in localStorage, read through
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

/** The minute it is, ticking once a minute: business hours and "today". */
function subscribeMinute(listener: () => void) {
  const timer = setInterval(listener, 60_000);
  return () => clearInterval(timer);
}
const thisMinute = () => Math.floor(Date.now() / 60_000);

/** A mouse or trackpad: Enter sends, and opening puts the caret in the field. */
const finePointer = () => window.matchMedia?.("(pointer: fine)").matches ?? true;
/** Below md ($bp-md) the box covers the screen, so a page opened from it would open unseen. */
const coversPage = () => !(window.matchMedia?.("(min-width: 768px)").matches ?? true);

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

/**
 * The first page of this site a reply names, as its path without the
 * language, when it is one of `pages`: the card shown under the reply.
 */
export function siteLink(text: string, pages: Record<string, string>): string | null {
  const match = /(?:^|[\s(])(?:https?:\/\/)?(?:www\.)?smarthaus\.ae(\/[^\s?#),.،؛؟]*)?/i.exec(text);
  if (!match) return null;
  const path = (match[1] ?? "").replace(/^\/ar(?=\/|$)/, "").replace(/\/$/, "") || "/";
  return path in pages ? path : null;
}

let sent = 0;
/** The box's own copy of a message on its way, until the server answers. */
const waiting = (text: string): Shown => ({
  // Counted, not timed: two can be on their way at once.
  id: `${LOCAL}${++sent}`,
  from: "user",
  text,
  at: Date.now(),
  tick: "pending",
});

/** The visitor's calendar day, for the "Today" line between days. */
const dayOf = (at: number) => new Date(at).toDateString();

export function ChatBox({
  hours,
  alias,
  whatsapp,
}: {
  /** The site settings' opening hours, the footer's source. */
  hours: Hours;
  /** The on-duty staff member's alias, in the page's language; absent while the chat is off. */
  alias?: string | undefined;
  /** The business's WhatsApp, digits only. */
  whatsapp: string;
}) {
  const { locale, href, t } = usePage();
  const c = t.chat;
  // Null on the server and while hydrating, so the link is what ships.
  const minute = useSyncExternalStore(subscribeMinute, thisMinute, nothing);
  const id = useSyncExternalStore(subscribeStorage, () => stored(STORE), nothing);
  const seen = Number(useSyncExternalStore(subscribeStorage, () => stored(SEEN), nothing) ?? 0);
  const moved = useSyncExternalStore(subscribeStorage, () => stored(MOVED), nothing);
  const declined = useSyncExternalStore(subscribeStorage, () => stored(DECLINED), nothing);
  const [messages, setMessages] = useState<Shown[]>([]);
  const [asked, setAsked] = useState({ whatsapp: false, email: false });
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [below, setBelow] = useState(false);
  const [pauseAt, setPauseAt] = useState<{ href: string; shown: boolean } | null>(null);
  const [held, setHeld] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const wasOpen = useRef(false);
  /** Sends in flight. A poll then waits: it could hold the message being sent twice. */
  const sending = useRef(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const ids = useId();
  const panelId = `${ids}-panel`;

  const forget = useCallback(() => {
    for (const name of [STORE, SEEN, MOVED, DECLINED]) store(name, null);
    setMessages([]);
    setAsked({ whatsapp: false, email: false });
  }, []);

  const refresh = useCallback(async () => {
    if (!id || sending.current) return;
    const response = await fetch("/api/chat", {
      cache: "no-store",
      headers: { "x-chat-id": id },
    }).catch(() => null);
    if (response?.status === 404) return forget();
    if (!response?.ok) return;
    // Not JSON despite the 200: a captive portal's page, say.
    const view = (await response.json().catch(() => null)) as ChatView | null;
    if (!view || sending.current) return;
    setAsked({ whatsapp: view.whatsapp, email: view.email });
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
      // Closing gives the launcher focus, so it shows even over the pause.
      if (!next) setHeld(true);
    },
    [replies],
  );

  // The hero's pause button (HomeHero) sits in this corner on the home page's
  // first screen, so the launcher, or the WhatsApp link in its place, stands
  // aside while that button is on screen: faded, and inert, out of the tab
  // order (Design, 2026-12-13, after CI found the launcher over it). Until
  // the observer answers for this page it is unknown, and the box stands
  // aside only if the page has a hero (the stylesheet), so the server's HTML
  // shows nothing over the button before hydration. Shown while it holds the
  // focus closing the box gave it. The site-visit form's own buttons
  // (data-keep-clear) get the same; from lg only while they are down where the
  // launcher floats, since they are on screen most of the time there. Below lg
  // it floats higher while the cookie banner is up, so anywhere is in the way.
  useEffect(() => {
    const pause = document.querySelector("[data-hero] [data-pause], [data-keep-clear]");
    if (!pause) return;
    const io = new IntersectionObserver(
      (entries) => {
        setPauseAt({ href, shown: latestEntry(entries)?.isIntersecting ?? false });
      },
      {
        rootMargin:
          pause.matches("[data-keep-clear]") && matchMedia("(min-width: 1024px)").matches
            ? "-70% 0px 0px"
            : "0px",
      },
    );
    io.observe(pause);
    return () => io.disconnect();
  }, [href]);
  const hero = pauseAt?.href === href ? pauseAt.shown : null;
  const aside = {
    "data-shy": (hero !== false && !held) || undefined,
    inert: (hero === true && !held) || undefined,
  };

  useEffect(() => {
    if (!open) return;
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") toggle(false);
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [open, toggle]);

  // Focus goes into the box on opening: to the field, or on a touch screen to
  // the heading, so the keyboard does not cover the box; and back to the
  // launcher on closing.
  useEffect(() => {
    if (open) (finePointer() ? field.current : heading.current)?.focus();
    else if (wasOpen.current) launcher.current?.focus();
    wasOpen.current = open;
  }, [open]);

  // A new message scrolls the log down, unless the visitor scrolled up to
  // read: then a pill says one came. Their own always scrolls.
  const count = messages.length;
  const mine = messages.at(-1)?.from === "user";
  useEffect(() => {
    const box = log.current;
    if (!open || !box) return;
    if (atBottom.current || mine) {
      box.scrollTop = box.scrollHeight;
      atBottom.current = true;
      setBelow(false);
    } else setBelow(true);
  }, [open, count, mine]);

  // The field grows with what is typed, to four lines (the stylesheet's cap).
  useEffect(() => {
    const box = field.current;
    if (!box) return;
    box.style.blockSize = "auto";
    box.style.blockSize = `${box.scrollHeight + 2}px`;
  }, [draft, open]);

  /**
   * Sends one message; true when it went. Sending a not-sent one's words again
   * is its retry. One at a time: a message waits for the one before it to be
   * answered, so it joins the chat that answer started, and arrives after it.
   */
  function deliver(text: string, trap: FormDataEntryValue = ""): Promise<boolean> {
    const pending = waiting(text);
    setProblem(null);
    setMessages((current) => [
      ...current.filter((m) => !(m.tick === "failed" && m.id.startsWith(LOCAL) && m.text === text)),
      pending,
    ]);
    sending.current++;
    const turn = queue.current.then(() => post(text, trap, pending));
    queue.current = turn.catch(() => {});
    return turn;
  }

  async function post(text: string, trap: FormDataEntryValue, pending: Shown): Promise<boolean> {
    // Read now, not when the message was typed: the message before may have started the chat.
    const chat = stored(STORE);
    const { ok, answer } = await postJson("/api/chat", {
      ...(chat ? { id: chat } : {}),
      text,
      page: href,
      locale,
      [HONEYPOT_FIELD]: trap,
    });
    sending.current--;
    if (ok) {
      const message = answer.message as Shown;
      // A new chat, or one the server started afresh when the remembered one had gone.
      if (answer.id !== chat) {
        store(STORE, answer.id as string);
        trackLead("chat");
      }
      setMessages((current) => {
        const rest = current.filter((m) => m.id !== pending.id);
        return rest.some((m) => m.id === message.id) ? rest : [...rest, message];
      });
      if (message.tick === "failed") setProblem("failed");
      return true;
    }
    setMessages((current) =>
      current.map((m) => (m.id === pending.id ? { ...m, tick: "failed" } : m)),
    );
    const error = answer.error;
    setProblem(error === "rate" || error === "full" ? error : "failed");
    return false;
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const trap = new FormData(event.currentTarget).get(HONEYPOT_FIELD) ?? "";
    setDraft("");
    // Their words back in the field, so trying again is one press.
    if (!(await deliver(text, trap))) setDraft((now) => now || text);
  }

  function enter(event: KeyboardEvent<HTMLTextAreaElement>) {
    // On a phone Enter is a new line, and the button sends.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    if (!finePointer()) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  function toBottom() {
    const box = log.current;
    if (box) box.scrollTop = box.scrollHeight;
    atBottom.current = true;
    setBelow(false);
  }

  if (!alias || minute === null) {
    return (
      // Masked in Clarity, as the contact form is: what is typed here names people.
      <aside aria-label={c.region} data-clarity-mask="true" data-chat {...aside}>
        <WhatsAppLink number={whatsapp} className={styles.whatsapp} label={t.messageWhatsApp}>
          {/* Named, as every picture on the site is; lazy, so React does not
              preload it in the head of every page. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/whatsapp.svg" alt="WhatsApp" width={24} height={24} loading="lazy" />
        </WhatsAppLink>
      </aside>
    );
  }

  const now = new Date(minute * 60_000);
  const live = isOpen(hours, now);
  const next = reopens(hours, now);
  const back = next && c.when(clock(hours.opens, locale), next.inDays, t.days[next.day]);
  const until = clock(hours.closes, locale);
  const time = new Intl.DateTimeFormat(t.intl, { hour: "2-digit", minute: "2-digit" });
  const date = new Intl.DateTimeFormat(t.intl, { day: "numeric", month: "short" });
  const today = dayOf(now.getTime());
  const yesterday = dayOf(now.getTime() - 24 * 60 * 60_000);
  const dayLabel = (at: number) =>
    dayOf(at) === today ? c.today : dayOf(at) === yesterday ? c.yesterday : date.format(at);
  const initial = alias.slice(0, 1);

  const notes: Record<string, string> = {
    [HANDOFF_NOTE]: c.capture.doneWhatsapp(alias),
    [EMAIL_NOTE]: c.capture.doneEmail(alias),
  };
  // A note the box has no words for is left out, as if it were not there.
  const shown = messages.filter((m) => m.from !== "note" || m.text in notes);
  const asking = messages.findLast((m) => m.from !== "note")?.from === "user";
  const question = messages.findLast((m) => m.from === "user")?.text;
  const waText = id ? c.waText(alias, refOf(id)) + (question ? `\n\n${question}` : "") : undefined;
  // Sara's first reply, and the end of that run of hers: the follow-ups and
  // the WhatsApp offer sit under it.
  const firstReply = shown.findIndex((m) => m.from === "staff");
  let firstRun = firstReply;
  while (firstRun >= 0 && shown[firstRun + 1]?.from === "staff") firstRun++;
  const followUps = firstReply >= 0 && !shown.slice(firstReply).some((m) => m.from === "user");
  const capture = !live && id !== null && asking && !asked.whatsapp && !asked.email;

  /** Whether Claude translated any reply in the run of Sara's that ends at `i`. */
  const translatedRun = (i: number) => {
    for (
      let j = i;
      shown[j]?.from === "staff" && dayOf(shown[j]!.at) === dayOf(shown[i]!.at);
      j--
    ) {
      if (shown[j]!.translated) return true;
    }
    return false;
  };

  const meta = (m: Shown, translated: boolean) => {
    if (m.from === "staff") {
      const at = (
        <time
          className={translated ? undefined : styles.meta}
          dateTime={new Date(m.at).toISOString()}
        >
          {time.format(m.at)}
        </time>
      );
      return translated ? (
        <p className={styles.meta}>
          {at} · {c.translated}
        </p>
      ) : (
        at
      );
    }
    if (m.tick === "failed") {
      return (
        <button type="button" className={styles.retry} onClick={() => void deliver(m.text)}>
          {c.notSent}
        </button>
      );
    }
    return (
      <p className={styles.meta}>
        {m.tick === "pending"
          ? c.sending
          : m.tick === "read"
            ? c.seenBy(alias, time.format(m.seenAt ?? m.at))
            : c.sentAt(time.format(m.at))}
      </p>
    );
  };

  const chips = (list: readonly string[], labelledBy?: string) => (
    <ul className={styles.chips} aria-labelledby={labelledBy}>
      {list.map((chip) => (
        <li key={chip}>
          <button type="button" className={styles.chip} onClick={() => void deliver(chip)}>
            {chip}
          </button>
        </li>
      ))}
    </ul>
  );

  // A landmark of its own: it floats over every page, outside main and footer.
  return (
    // Masked in Clarity, as the contact form is: what is typed here names people.
    <aside aria-label={c.region} data-clarity-mask="true" data-chat {...aside}>
      {!open && (
        <button
          ref={launcher}
          type="button"
          className={styles.launcher}
          aria-expanded={false}
          aria-controls={panelId}
          onClick={() => toggle(true)}
          onBlur={() => setHeld(false)}
        >
          <span className={styles.avatar} aria-hidden="true">
            {initial}
            <span className={styles.dot} data-live={live} />
          </span>
          <span className={styles.launcherText}>
            <span className={styles.online}>{live ? c.online(alias) : c.awayNow(alias)}</span>
            <span className={styles.person}>{live ? c.person : c.leave}</span>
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
          id={panelId}
          role="dialog"
          // The header shows the name alone; the dialog is still announced
          // as "You're talking to Sara".
          aria-label={c.title(alias)}
          className={styles.panel}
        >
          <div className={styles.header}>
            <span className={styles.avatar} aria-hidden="true">
              {initial}
              <span className={styles.dot} data-live={live} />
            </span>
            <div className={styles.who}>
              <h2 ref={heading} className={styles.title} tabIndex={-1}>
                {alias}
              </h2>
              <p className={styles.status}>
                {live ? c.status(until) : back ? c.statusAway(back) : c.away}
              </p>
            </div>
            <button
              type="button"
              className={styles.icon}
              aria-label={c.closeChat}
              onClick={() => toggle(false)}
            >
              <X aria-hidden="true" size={20} />
            </button>
          </div>

          <div className={styles.body}>
            <div
              ref={log}
              className={styles.log}
              role="log"
              aria-label={c.messages}
              onScroll={(event) => {
                const box = event.currentTarget;
                atBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
                if (atBottom.current) setBelow(false);
              }}
            >
              {!live && (
                <div className={styles.away}>
                  <Moon aria-hidden="true" size={20} />
                  <p>
                    <strong>{back ? c.awayTitle(alias, back) : c.away}</strong>
                    <span>{c.awaySub(alias)}</span>
                  </p>
                </div>
              )}

              {messages.length === 0 && (
                <>
                  <div className={styles.intro}>
                    <div className={styles.introTop}>
                      <span className={styles.portrait} aria-hidden="true">
                        {initial}
                      </span>
                      <p className={styles.hello}>
                        <strong>{c.hello(alias)}</strong>
                        <span>{c.who}</span>
                      </p>
                    </div>
                    <p>{c.ask}</p>
                    <p className={styles.hours}>
                      <Clock aria-hidden="true" size={16} />
                      {live ? c.hereToday(until) : back ? c.backAt(back) : c.away}
                    </p>
                  </div>
                  <p className={styles.popular} id={`${ids}-popular`}>
                    {c.popular}
                  </p>
                  {chips(c.starters, `${ids}-popular`)}
                </>
              )}

              {shown.map((m, i) => {
                const before = shown[i - 1];
                const after = shown[i + 1];
                const newDay = !before || dayOf(before.at) !== dayOf(m.at);
                const runs = (other?: Shown) =>
                  other && other.from === m.from && dayOf(other.at) === dayOf(m.at);
                const path = m.from === "staff" ? siteLink(m.text, c.links) : null;
                return (
                  <Fragment key={m.id}>
                    {newDay && <p className={styles.day}>{dayLabel(m.at)}</p>}
                    {m.from === "note" ? (
                      <p className={styles.line}>{notes[m.text]}</p>
                    ) : (
                      <div className={styles.message} data-from={m.from}>
                        {/* "Sara" over each run of hers; the visitor's side needs no name. */}
                        {m.from === "staff" && !runs(before) ? (
                          <p className={styles.sender}>{alias}</p>
                        ) : (
                          <span className="visually-hidden">
                            {m.from === "user" ? c.you : alias}
                          </span>
                        )}
                        <p
                          className={styles.bubble}
                          dir="auto"
                          lang={m.translated ? "ar" : undefined}
                        >
                          {m.text}
                        </p>
                        {path && (
                          <LocaleLink
                            href={path}
                            className={styles.card}
                            onClick={() => coversPage() && toggle(false)}
                          >
                            <span className={styles.tile} aria-hidden="true">
                              <Layers size={20} />
                            </span>
                            <span className={styles.cardText}>
                              <span className={styles.cardTitle}>{c.links[path]}</span>
                              <span dir="ltr">smarthaus.ae{path}</span>
                            </span>
                            <ArrowRight className={styles.arrow} aria-hidden="true" size={20} />
                          </LocaleLink>
                        )}
                        {(!runs(after) || m.tick === "failed") && meta(m, translatedRun(i))}
                      </div>
                    )}
                    {i === firstRun && followUps && chips(c.followUps)}
                    {i === firstRun &&
                      (moved === id ? (
                        <p className={styles.line}>{c.moved}</p>
                      ) : (
                        live &&
                        !asked.whatsapp && (
                          <div className={styles.keep}>
                            <p>{c.keep(alias)}</p>
                            <WhatsAppLink
                              number={whatsapp}
                              text={waText}
                              className={styles.move}
                              onClick={() => store(MOVED, id)}
                            >
                              {c.move}
                            </WhatsAppLink>
                          </div>
                        )
                      ))}
                  </Fragment>
                );
              })}

              {capture &&
                (declined === id ? (
                  <p className={styles.line}>{c.capture.declined(alias)}</p>
                ) : (
                  <Capture
                    id={id}
                    onDone={(channel) => {
                      setAsked((now) => ({ ...now, [channel]: true }));
                      void refresh();
                    }}
                    onDecline={() => store(DECLINED, id)}
                  />
                ))}
            </div>
            {below && (
              <button type="button" className={styles.pill} onClick={toBottom}>
                {c.newMessage}
                <ArrowDown aria-hidden="true" size={16} />
              </button>
            )}
          </div>

          {problem && (
            <p className={styles.problem} role="alert">
              {c[problem]}{" "}
              {problem !== "rate" && (
                <WhatsAppLink number={whatsapp} text={waText} className={styles.link}>
                  {t.whatsapp}
                </WhatsAppLink>
              )}
            </p>
          )}

          <form className={styles.composer} onSubmit={send}>
            <div className={styles.box}>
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
                placeholder={!live && question ? c.placeholderAway : c.placeholder}
                value={draft}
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
                disabled={!draft.trim()}
              >
                <ArrowUp aria-hidden="true" size={20} />
              </button>
            </div>
            <p className={styles.footer}>
              <span>{c.private}</span>
              <WhatsAppLink number={whatsapp} text={waText} className={styles.link}>
                {c.preferWhatsApp}
              </WhatsAppLink>
            </p>
          </form>
        </div>
      )}
    </aside>
  );
}

/**
 * After hours, under the visitor's question: where the answer should reach
 * them once they have gone. Optional; the server checks what was typed.
 */
function Capture({
  id,
  onDone,
  onDecline,
}: {
  id: string;
  onDone: (channel: Channel) => void;
  onDecline: () => void;
}) {
  const { t } = usePage();
  const c = t.chat.capture;
  const ids = useId();
  const [channel, setChannel] = useState<Channel>("whatsapp");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<"invalid" | "failed" | "rate" | null>(null);
  const onWhatsApp = channel === "whatsapp";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Enter in the field still submits while the button is off.
    if (busy) return;
    const value = String(new FormData(event.currentTarget).get("reach") ?? "").trim();
    setBusy(true);
    setProblem(null);
    const { ok, answer } = await postJson("/api/chat/handoff", {
      id,
      [onWhatsApp ? "phone" : "email"]: value,
    });
    setBusy(false);
    if (ok) return onDone(channel);
    setProblem(
      answer.error === "invalid" ? "invalid" : answer.error === "rate" ? "rate" : "failed",
    );
  }

  const error =
    problem === "invalid"
      ? onWhatsApp
        ? c.invalidWhatsapp
        : c.invalidEmail
      : problem && c[problem];
  return (
    <form className={styles.capture} onSubmit={submit} noValidate aria-label={c.title}>
      <p className={styles.captureTitle}>{c.title}</p>
      <p className={styles.captureSub}>
        {c.sub}{" "}
        <LocaleLink href="/privacy" className={styles.link}>
          {c.privacy}
        </LocaleLink>
      </p>
      <fieldset className={styles.switch}>
        <legend className="visually-hidden">{c.legend}</legend>
        {(["whatsapp", "email"] as const).map((option) => (
          <label key={option} className={styles.option}>
            <input
              type="radio"
              name="channel"
              value={option}
              checked={channel === option}
              onChange={() => {
                setChannel(option);
                setProblem(null);
              }}
            />
            {c[option]}
          </label>
        ))}
      </fieldset>
      <label htmlFor={`${ids}-reach`} className={styles.label}>
        {onWhatsApp ? c.labelWhatsapp : c.labelEmail}
      </label>
      <input
        key={channel}
        id={`${ids}-reach`}
        className={styles.input}
        name="reach"
        type={onWhatsApp ? "tel" : "email"}
        inputMode={onWhatsApp ? "tel" : "email"}
        autoComplete={onWhatsApp ? "tel" : "email"}
        dir="ltr"
        required
        placeholder={onWhatsApp ? c.placeholderWhatsapp : c.placeholderEmail}
        aria-invalid={problem === "invalid" || undefined}
        aria-describedby={error ? `${ids}-problem` : undefined}
      />
      {error && (
        <p id={`${ids}-problem`} className={styles.error} role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={styles.primary} disabled={busy}>
        {c.submit}
      </button>
      <button type="button" className={styles.decline} onClick={onDecline}>
        {c.decline}
      </button>
    </form>
  );
}
