import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { ui } from "../../../content/ui";
import { HONEYPOT_FIELD } from "../../../lib/contact-fields";
import { OPEN_POLL_MS, siteLink } from "../ChatBox";
import {
  type Answer,
  CLOSING,
  EVENING,
  MINUTE,
  OPEN,
  SATURDAY_EVENING,
  STORE,
  SUNDAY,
  type Shown,
  accept,
  box,
  bubble,
  deferred,
  dialog,
  field,
  iconLink,
  launcher,
  log,
  mount,
  openBox,
  posts,
  requests,
  resume,
  sendButton,
  server,
  settle,
  staff,
  statusOf,
  touchScreen,
  user,
  wait,
  write,
} from "./helpers/chat";

/**
 * The chat box as a visitor and a screen reader meet it: where it shows, its
 * header, the first open, opening and closing, sending and what goes wrong,
 * and Arabic. The chat as it goes on is in ChatBox.ongoing.test.tsx.
 */

let mockPath = "/pricing";
jest.mock("next/navigation", () => ({ usePathname: () => mockPath }));

beforeEach(() => {
  mockPath = "/pricing";
});

const header = () => dialog().firstElementChild as HTMLElement;

describe("ChatBox, where it shows", () => {
  it("in business hours, is a launcher that promises a real person before it is opened", async () => {
    await mount();
    const button = launcher();
    expect(button).toHaveAccessibleName(/^Sara is online\s*A real person, not a bot$/);
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(within(button).getByText("S")).toHaveAttribute("aria-hidden", "true");
    expect(button.querySelector('[data-live="true"]')).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
    // No chat yet, so nothing to ask the server.
    expect(requests).toEqual([]);
  });

  it.each([
    ["after closing", EVENING],
    ["on a day the business is closed", SUNDAY],
  ])("%s, is still the launcher, saying the person is away", async (_when, now) => {
    jest.setSystemTime(now);
    await mount();
    expect(launcher()).toHaveAccessibleName(/^Sara is away\s*Leave a question$/);
    expect(launcher().querySelector('[data-live="false"]')).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("sits in a landmark of its own, since it floats outside main and the footer", async () => {
    await mount();
    const region = () => screen.getByRole("complementary", { name: "Talk to our team" });
    expect(region()).toContainElement(launcher());
    await openBox();
    expect(region()).toContainElement(dialog());
  });

  it.each([undefined, ""])(
    "with no alias (the chat is off), is the WhatsApp link, in its landmark: %p",
    async (alias) => {
      resume(staff("s1", "Hello", MINUTE));
      await mount({ alias });
      expect(iconLink().getAttribute("href")).toMatch(/^https:\/\/wa\.me\/971543755150\?text=/);
      expect(iconLink().querySelector("img")).toHaveAttribute("alt", "WhatsApp");
      expect(iconLink().querySelector("img")).toHaveAttribute("loading", "lazy");
      expect(screen.getByRole("complementary", { name: "Talk to our team" })).toContainElement(
        iconLink(),
      );
      expect(screen.queryByRole("button")).toBeNull();
    },
  );

  it("ships the WhatsApp link in the server's HTML, and hydrates into the launcher", async () => {
    const html = renderToString(box());
    expect(html).toContain('aria-label="Message us on WhatsApp (opens in a new tab)"');
    expect(html).not.toContain("is online");

    const container = document.body.appendChild(document.createElement("div"));
    container.innerHTML = html;
    // A mismatch would log, and the console guard fails the test.
    render(box(), { container, hydrate: true });
    await settle();
    expect(launcher()).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("says the person is away from closing time on", async () => {
    jest.setSystemTime(CLOSING);
    await mount();
    expect(launcher()).toHaveAccessibleName(/^Sara is online/);
    await wait(MINUTE);
    expect(launcher()).toHaveAccessibleName(/^Sara is away/);
  });

  it("keeps an open box open at closing time, with what the visitor was typing", async () => {
    jest.setSystemTime(CLOSING);
    await mount();
    await openBox();
    fireEvent.change(field(), { target: { value: "One last question" } });
    await wait(MINUTE);
    expect(dialog()).toBeInTheDocument();
    expect(field()).toHaveValue("One last question");
    expect(field()).toBeEnabled();
    expect(within(header()).getByText("Away · back at 9am tomorrow, Dubai time")).toBeVisible();
  });
});

describe("ChatBox, beside the hero's pause button", () => {
  // jsdom has no IntersectionObserver: a stand-in the test drives.
  let watched: {
    callback: (entries: { isIntersecting: boolean }[]) => void;
    options?: IntersectionObserverInit | undefined;
    target?: Element;
  }[];
  const real = window.IntersectionObserver;
  beforeEach(() => {
    watched = [];
    window.IntersectionObserver = class {
      record: (typeof watched)[number];
      constructor(
        callback: (typeof watched)[number]["callback"],
        options?: IntersectionObserverInit,
      ) {
        this.record = { callback, options };
        watched.push(this.record);
      }
      observe(target: Element) {
        this.record.target = target;
      }
      disconnect() {}
      unobserve() {}
      takeRecords() {
        return [];
      }
    } as unknown as typeof IntersectionObserver;
    document.body.insertAdjacentHTML(
      "afterbegin",
      '<section data-hero><button type="button" data-pause>Pause</button></section>',
    );
  });
  afterEach(() => {
    window.IntersectionObserver = real;
    document.querySelector("[data-hero], [data-keep-clear]")?.remove();
  });

  const region = () => screen.getByRole("complementary", { name: "Talk to our team" });
  const inView = (on: boolean) =>
    act(() => watched.at(-1)!.callback([{ isIntersecting: !on }, { isIntersecting: on }]));

  it("stands aside, out of the tab order, while the pause button is on screen", async () => {
    await mount();
    expect(watched.at(-1)!.target).toHaveAttribute("data-pause");
    inView(true);
    expect(region()).toHaveAttribute("data-shy");
    expect(region()).toHaveAttribute("inert");
    inView(false);
    expect(region()).not.toHaveAttribute("data-shy");
    expect(region()).not.toHaveAttribute("inert");
  });

  it("stands aside as the WhatsApp link too, when the chat is off", async () => {
    await mount({ alias: undefined });
    inView(true);
    expect(region()).toContainElement(iconLink());
    expect(region()).toHaveAttribute("inert");
  });

  it("is marked to stand aside in the server's HTML, before anything is known", () => {
    expect(renderToString(box())).toMatch(/<aside[^>]*data-shy/);
    expect(renderToString(box())).not.toMatch(/<aside[^>]*inert/);
  });

  it("gets focus back from a box closed over the pause button, and stands aside once it lets go", async () => {
    await mount();
    inView(false);
    await openBox();
    inView(true);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(launcher()).toHaveFocus();
    expect(region()).not.toHaveAttribute("inert");
    fireEvent.blur(launcher());
    expect(region()).toHaveAttribute("inert");
  });

  it("leaves the pause button the whole screen to be seen in", async () => {
    await mount();
    expect(watched.at(-1)!.options).toEqual({ rootMargin: "0px" });
  });

  // The site-visit form's Next stands where the launcher floats. On a phone
  // the cookie banner moves the launcher up, so there it is never in the way
  // of a button that is on the screen at all.
  describe.each([
    ["from lg, only while they are down where it floats", true, "-70% 0px 0px"],
    ["on a phone, wherever on the screen they are", false, "0px"],
  ])("a form's own buttons, %s", (_, wide, rootMargin) => {
    beforeEach(() => {
      document.querySelector("[data-hero]")!.remove();
      document.body.insertAdjacentHTML(
        "afterbegin",
        "<div data-keep-clear><button>Next</button></div>",
      );
      window.matchMedia = ((query: string) => ({
        matches: wide && query === "(min-width: 1024px)",
        media: query,
      })) as never;
    });

    it("has the launcher stand aside, and come back", async () => {
      await mount();
      expect(watched.at(-1)!.target).toHaveAttribute("data-keep-clear");
      expect(watched.at(-1)!.options).toEqual({ rootMargin });
      inView(true);
      expect(region()).toHaveAttribute("inert");
      inView(false);
      expect(region()).not.toHaveAttribute("inert");
    });
  });
});

describe("ChatBox, with no hero on the page", () => {
  // jsdom has no IntersectionObserver either: making one here would throw.
  it("watches nothing and is never out of reach", async () => {
    await mount();
    expect(screen.getByRole("complementary", { name: "Talk to our team" })).not.toHaveAttribute(
      "inert",
    );
    await openBox();
    fireEvent.keyDown(document.body, { key: "Escape" });
    fireEvent.blur(launcher());
    expect(screen.getByRole("complementary", { name: "Talk to our team" })).not.toHaveAttribute(
      "inert",
    );
  });
});

describe("ChatBox, its header", () => {
  it("shows the initial and the name, says until when in Dubai's time, and has one way out", async () => {
    await mount();
    await openBox();
    expect(within(header()).getByText("S")).toHaveAttribute("aria-hidden", "true");
    expect(header().querySelector('[data-live="true"]')).toBeInTheDocument();
    expect(within(header()).getByRole("heading", { level: 2 })).toHaveTextContent(/^Sara$/);
    expect(within(header()).getByText("Here until 6pm, Dubai time")).toBeVisible();
    expect(within(header()).getByRole("button")).toHaveAccessibleName("Close the chat");
    // WhatsApp is offered in the footer and once in the chat, not up here.
    expect(within(header()).queryByRole("link")).toBeNull();
  });

  it.each([
    ["after closing", EVENING, "9am tomorrow"],
    ["on Sunday, shut, with Monday next", SUNDAY, "9am tomorrow"],
    ["on Saturday evening, with Sunday shut", SATURDAY_EVENING, "9am on Monday"],
    ["early on a working day, before opening", Date.parse("2026-12-14T03:00:00Z"), "9am"],
  ])("%s, says when the person is back", async (_when, now, back) => {
    jest.setSystemTime(now);
    await mount();
    await openBox();
    expect(within(header()).getByText(`Away · back at ${back}, Dubai time`)).toBeVisible();
    expect(header().querySelector('[data-live="false"]')).toBeInTheDocument();
  });

  it("comes online at opening while open: the night's notice and form give way to the hours", async () => {
    // Monday 8:59am in Dubai, a question left overnight and not yet answered.
    jest.setSystemTime(Date.parse("2026-12-14T04:59:00Z"));
    resume(user("u1", "Do you do cinema rooms?", 9 * 60 * MINUTE));
    await mount();
    await openBox();
    expect(within(log()).getByText("Sara is back at 9am", { selector: "strong" })).toBeVisible();
    expect(
      screen.getByRole("form", { name: "Want the reply after you close this page?" }),
    ).toBeVisible();
    await wait(MINUTE);
    expect(within(header()).getByText("Here until 6pm, Dubai time")).toBeVisible();
    expect(header().querySelector('[data-live="true"]')).toBeInTheDocument();
    expect(within(log()).queryByText(/^Sara is back at/)).toBeNull();
    expect(screen.queryByRole("form")).toBeNull();
    // The question waits for her answer, as it did.
    expect(bubble("Do you do cinema rooms?")).toBeInTheDocument();
  });

  it("says only Away when no day is open at all", async () => {
    await mount({ hours: { days: [], opens: "09:00", closes: "18:00" } });
    await openBox();
    expect(within(header()).getByText("Away")).toBeVisible();
    expect(within(log()).getByText("Away", { selector: "strong" })).toBeVisible();
  });
});

describe("ChatBox, the first open", () => {
  it("introduces the person, asks nothing of the visitor, and says the hours", async () => {
    await mount();
    await openBox();
    expect(within(log()).getByText("Hi, I’m Sara.")).toBeVisible();
    expect(within(log()).getByText("I answer new enquiries for Smarthaus.")).toBeVisible();
    expect(
      within(log()).getByText(
        "Ask about pricing, timelines or what we can automate in your villa. No name, number or email needed.",
      ),
    ).toBeVisible();
    expect(within(log()).getByText("Here until 6pm today, Dubai time.")).toBeVisible();
    // No away notice in hours.
    expect(within(log()).queryByText(/Leave your question/)).toBeNull();
  });

  it("offers the popular questions as buttons in a named list", async () => {
    await mount();
    await openBox();
    const list = within(log()).getByRole("list", { name: "Popular questions" });
    expect(
      within(list)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual([
      "What does a smart villa cost?",
      "Book a site visit",
      "What can you automate?",
      "I’m an interior designer",
    ]);
  });

  it("sends a question as the visitor's first message, and the introduction gives way", async () => {
    await mount();
    await openBox();
    fireEvent.click(screen.getByRole("button", { name: "What can you automate?" }));
    await settle();
    expect(posts()[0]!.body).toMatchObject({ text: "What can you automate?", page: "/pricing" });
    expect(bubble("What can you automate?")).toHaveAttribute("data-from", "user");
    expect(within(log()).queryByText("Hi, I’m Sara.")).toBeNull();
    expect(screen.queryByRole("list", { name: "Popular questions" })).toBeNull();
    expect(within(log()).getByText("Today")).toBeVisible();
  });

  it("out of hours, says when the person is back, and still takes a question", async () => {
    jest.setSystemTime(EVENING);
    await mount();
    await openBox();
    expect(within(log()).getByText("Sara is back at 9am tomorrow")).toBeVisible();
    expect(
      within(log()).getByText(
        "Dubai time. Leave your question and Sara will answer it first thing.",
      ),
    ).toBeVisible();
    expect(within(log()).getByText("Back at 9am tomorrow, Dubai time.")).toBeVisible();
    expect(field()).toBeEnabled();
    expect(field()).toHaveAttribute("placeholder", "Ask about your villa…");
    await write("Do you install in Arabian Ranches 3?");
    expect(posts()).toHaveLength(1);
    expect(field()).toHaveAttribute("placeholder", "Leave another question…");
  });
});

describe("ChatBox, opening and closing", () => {
  it("opens a non-modal dialog named for the person, with focus in the message field", async () => {
    await mount();
    await openBox();
    expect(dialog()).not.toHaveAttribute("aria-modal");
    expect(screen.queryByRole("button", { name: /is online/ })).toBeNull();
    expect(field()).toHaveFocus();
    expect(field()).toHaveAttribute("placeholder", "Ask about your villa…");
    expect(field()).toHaveAttribute("maxlength", "800");
  });

  it("on a touch screen, puts focus on the name, so the keyboard does not cover the box", async () => {
    touchScreen();
    await mount();
    await openBox();
    expect(screen.getByRole("heading", { name: "Sara" })).toHaveFocus();
  });

  it("closes with its button, and focus goes back to the launcher", async () => {
    await mount();
    await openBox();
    fireEvent.click(screen.getByRole("button", { name: "Close the chat" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(launcher()).toHaveFocus();
  });

  it("closes with Escape from anywhere on the page; other keys leave it open", async () => {
    await mount();
    await openBox();
    fireEvent.keyDown(document.body, { key: "a" });
    expect(dialog()).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(launcher()).toHaveFocus();
    // Closed, Escape is the page's again.
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(launcher()).toHaveFocus();
  });

  it("keeps the newest message in view", async () => {
    const scrolled = jest.spyOn(Element.prototype, "scrollTop", "set");
    jest.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(640);
    await mount();
    expect(scrolled).not.toHaveBeenCalled();
    await openBox();
    expect(scrolled).toHaveBeenLastCalledWith(640);
    scrolled.mockClear();
    await write("Hello");
    expect(scrolled).toHaveBeenCalledWith(640);
  });
});

describe("ChatBox, the message field", () => {
  it("sends on Enter; Shift+Enter, a composing IME and other keys are left to the field", async () => {
    await mount();
    await openBox();
    fireEvent.change(field(), { target: { value: "Hello" } });
    // fireEvent says whether the default went ahead: a new line, a letter.
    expect(fireEvent.keyDown(field(), { key: "Enter", shiftKey: true })).toBe(true);
    expect(fireEvent.keyDown(field(), { key: "Enter", isComposing: true })).toBe(true);
    expect(fireEvent.keyDown(field(), { key: "a" })).toBe(true);
    await settle();
    expect(posts()).toHaveLength(0);

    expect(fireEvent.keyDown(field(), { key: "Enter" })).toBe(false);
    await settle();
    expect(posts()).toHaveLength(1);
  });

  it("on a touch screen, leaves Enter to make a new line: the button sends", async () => {
    touchScreen();
    await mount();
    await openBox();
    fireEvent.change(field(), { target: { value: "Hello" } });
    expect(fireEvent.keyDown(field(), { key: "Enter" })).toBe(true);
    await settle();
    expect(posts()).toHaveLength(0);
    fireEvent.click(sendButton());
    await settle();
    expect(posts()).toHaveLength(1);
  });

  it("sends with the Send button, which is off while the field is blank", async () => {
    await mount();
    await openBox();
    expect(sendButton()).toBeDisabled();
    fireEvent.change(field(), { target: { value: "   " } });
    expect(sendButton()).toBeDisabled();
    // Enter on nothing but spaces sends nothing.
    fireEvent.keyDown(field(), { key: "Enter" });
    await settle();
    expect(posts()).toHaveLength(0);

    fireEvent.change(field(), { target: { value: "  Hello  " } });
    expect(sendButton()).toBeEnabled();
    fireEvent.click(sendButton());
    await settle();
    expect(posts()[0]!.body).toMatchObject({ text: "Hello" });
    expect(bubble("Hello")).toBeInTheDocument();
  });

  it("grows with what is typed, from the height of what is in it", async () => {
    jest.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(72);
    await mount();
    await openBox();
    fireEvent.change(field(), { target: { value: "One\nTwo\nThree" } });
    expect(field().style.blockSize).toBe("74px");
  });

  it("says the chat is private under the field, with WhatsApp beside it", async () => {
    await mount();
    await openBox();
    const footer = screen.getByText("Private. No sign-up.").parentElement!;
    const link = within(footer).getByRole("link", {
      name: "Prefer WhatsApp? Continue there (opens in a new tab)",
    });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    // Before a chat, WhatsApp starts with the page, as every WhatsApp link does.
    expect(decodeURIComponent(link.getAttribute("href")!)).toBe(
      "https://wa.me/971543755150?text=Hi, I have a question about https://smarthaus.ae/pricing",
    );
  });

  it("carries the forms' honeypot out of sight, and sends what a bot put in it", async () => {
    await mount();
    await openBox();
    const trap = document.querySelector<HTMLInputElement>(`input[name="${HONEYPOT_FIELD}"]`)!;
    expect(trap).toHaveAttribute("tabindex", "-1");
    expect(trap).toHaveAttribute("autocomplete", "off");
    expect(trap.closest('[aria-hidden="true"]')).toHaveClass("visually-hidden");
    expect(document.querySelector(`label[for="${trap.id}"]`)).toHaveTextContent("Leave this empty");

    fireEvent.change(trap, { target: { value: "Acme" } });
    await write("Hello");
    expect(posts()[0]!.body).toMatchObject({ [HONEYPOT_FIELD]: "Acme" });
  });
});

describe("ChatBox, sending", () => {
  it("sends a second message only once the first is answered, into the chat that answer started", async () => {
    const { gate, release } = deferred();
    server.send = (body) => (posts().length === 1 ? gate.then(() => accept(body)) : accept(body));
    await mount();
    await openBox();
    await write("Hi");
    await write("How much is it?");
    expect(statusOf("How much is it?")).toBe("Sending…");
    expect(posts()).toHaveLength(1);

    await release();
    await settle();
    expect(posts()).toHaveLength(2);
    expect(posts()[1]!.body).toMatchObject({ id: "chat-1", text: "How much is it?" });
    expect(statusOf("How much is it?")).toMatch(/^Sent · /);
  });

  it("still sends a waiting message when the one before it fails, as the chat's first", async () => {
    const { gate, release } = deferred();
    server.send = (body) =>
      posts().length === 1 ? gate.then((): Answer => "offline") : accept(body);
    await mount();
    await openBox();
    await write("Hi");
    await write("How much is it?");
    expect(posts()).toHaveLength(1);

    await release();
    await settle();
    expect(statusOf("Hi")).toBe("Not sent · Tap to retry");
    expect(posts()).toHaveLength(2);
    expect(posts()[1]!.body).not.toHaveProperty("id");
    expect(localStorage.getItem(STORE)).toBe("chat-1");
  });

  it("shows a first message at once as Sending…, then Sent with its time, and remembers the chat", async () => {
    const { gate, release } = deferred();
    server.send = (body) => gate.then(() => accept(body));
    await mount();
    await openBox();
    await write("Hello");

    expect(field()).toHaveValue("");
    expect(bubble("Hello")).toHaveAttribute("data-from", "user");
    expect(statusOf("Hello")).toBe("Sending…");
    expect(global.fetch).toHaveBeenCalledWith("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: expect.any(String),
    });
    expect(posts()[0]!.body).toEqual({
      text: "Hello",
      page: "/pricing",
      locale: "en",
      [HONEYPOT_FIELD]: "",
    });
    expect(localStorage.getItem(STORE)).toBeNull();

    await release();
    expect(statusOf("Hello")).toMatch(/^Sent · \d{2}:\d{2}$/);
    expect(localStorage.getItem(STORE)).toBe("chat-1");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps the whole box out of session recordings, messages and staff's replies alike", async () => {
    // Names, numbers and addresses get typed here, as in the contact form, which is masked too.
    await mount();
    await openBox();
    expect(screen.getByRole("complementary")).toHaveAttribute("data-clarity-mask", "true");
    expect(screen.getByRole("complementary")).toContainElement(dialog());
  });

  it("carries on in the chat the server starts when the one it remembered has gone", async () => {
    localStorage.setItem(STORE, "chat-gone");
    server.poll = { status: 503 };
    server.send = (body) => {
      const answer = accept(body) as { json: { message: unknown } };
      return { json: { id: "chat-2", message: answer.json.message } };
    };
    await mount();
    await openBox();
    await write("Hello again");
    expect(posts()[0]!.body).toMatchObject({ id: "chat-gone" });
    expect(localStorage.getItem(STORE)).toBe("chat-2");
    await wait(1000);
    await write("Still there?");
    expect(posts()[1]!.body).toMatchObject({ id: "chat-2" });
  });

  it("counts a chat's first message as a lead, and only the first", async () => {
    window.gtag = jest.fn();
    window.clarity = jest.fn();
    try {
      await mount();
      await openBox();
      await write("Hello");
      await wait(1000);
      await write("Are you there?");
      expect(window.gtag).toHaveBeenCalledTimes(1);
      expect(window.gtag).toHaveBeenCalledWith("event", "generate_lead", { lead_source: "chat" });
      expect(window.clarity).toHaveBeenCalledWith("set", "lead_source", "chat");
      expect(window.clarity).toHaveBeenCalledWith("event", "lead_sent");
      expect(window.clarity).toHaveBeenCalledTimes(2);
      expect(posts()[1]!.body).toMatchObject({ id: "chat-1", text: "Are you there?" });
    } finally {
      delete window.gtag;
      delete window.clarity;
    }
  });

  it("says Seen only when the staff phone's receipt says read; delivered is still Sent", async () => {
    await mount();
    await openBox();
    await write("Hello");
    expect(statusOf("Hello")).toMatch(/^Sent · /);

    server.messages[0]!.tick = "delivered";
    await wait(OPEN_POLL_MS);
    expect(statusOf("Hello")).toMatch(/^Sent · /);

    server.messages[0]!.tick = "read";
    await wait(OPEN_POLL_MS);
    expect(statusOf("Hello")).toMatch(/^Seen by Sara · \d{2}:\d{2}$/);
  });

  it("says when the message was seen, not when it was sent", async () => {
    const hhmm = (at: number) =>
      new Intl.DateTimeFormat(ui("en").intl, { hour: "2-digit", minute: "2-digit" }).format(at);
    await mount();
    await openBox();
    await write("Hello");
    const sent = server.messages[0]!.at;
    const seen = sent + 47 * MINUTE;
    expect(hhmm(seen)).not.toBe(hhmm(sent));
    Object.assign(server.messages[0]!, { tick: "read", seenAt: seen });
    await wait(OPEN_POLL_MS);
    expect(statusOf("Hello")).toBe(`Seen by Sara · ${hhmm(seen)}`);
  });

  it("puts the status under the last of a run only, and the time under the person's run", async () => {
    resume(
      user("u1", "First", 9 * MINUTE),
      user("u2", "Second", 8 * MINUTE, "read"),
      staff("s1", "Hi, Sara here", 7 * MINUTE),
      staff("s2", "How can I help?", 6 * MINUTE),
    );
    await mount();
    await openBox();
    expect(statusOf("First")).toBeUndefined();
    expect(statusOf("Second")).toMatch(/^Seen by Sara · /);
    expect(statusOf("Hi, Sara here")).toBeUndefined();
    const time = bubble("How can I help?").querySelector("time")!;
    expect(time).toHaveAttribute("datetime", new Date(OPEN - 6 * MINUTE).toISOString());
    expect(time.textContent).toMatch(/^\d{2}:\d{2}$/);
  });

  it("names the person over each run of theirs, and never labels the visitor User", async () => {
    resume(
      user("u1", "First", 9 * MINUTE),
      user("u2", "Second", 8 * MINUTE),
      staff("s1", "Hi, Sara here", 7 * MINUTE),
      staff("s2", "How can I help?", 6 * MINUTE),
      { id: "n0", from: "note", text: "something-new", at: Date.now() - 5 * MINUTE },
      staff("s3", "Still here", 4 * MINUTE),
    );
    await mount();
    await openBox();
    const nameOf = (text: string) => {
      const name = bubble(text).firstElementChild!;
      return `${name.textContent}, ${name.classList.contains("visually-hidden") ? "hidden" : "shown"}`;
    };
    // Said to a screen reader, never shown: the right side is the visitor's.
    expect(nameOf("First")).toBe("You, hidden");
    expect(nameOf("Second")).toBe("You, hidden");
    expect(nameOf("Hi, Sara here")).toBe("Sara, shown");
    expect(nameOf("How can I help?")).toBe("Sara, hidden");
    // A note the box has no words for is left out; the run goes on past it.
    expect(within(log()).queryByText("something-new")).toBeNull();
    expect(nameOf("Still here")).toBe("Sara, hidden");
    expect(within(dialog()).queryByText("User")).toBeNull();
  });

  it("marks the day each message was sent: Today, Yesterday, then the date", async () => {
    resume(
      user("u1", "Last week", 6 * 24 * 60 * MINUTE),
      user("u2", "Yesterday's", 24 * 60 * MINUTE),
      user("u3", "Today's", MINUTE),
    );
    await mount();
    await openBox();
    const days = Array.from(log().querySelectorAll(".day"), (d) => d.textContent);
    expect(days).toHaveLength(3);
    expect(days[0]).toMatch(/^\d{1,2} Dec$/);
    expect(days.slice(1)).toEqual(["Yesterday", "Today"]);
  });

  it("shows every message as text, never as HTML", async () => {
    const html = '<img src="x" onerror="alert(1)"> <b>bold</b>';
    resume(staff("s1", '<a href="https://evil.example">Click</a>', MINUTE));
    await mount();
    await openBox();
    await write(html);
    expect(within(log()).getByText(html)).toBeInTheDocument();
    expect(within(log()).getByText('<a href="https://evil.example">Click</a>')).toBeInTheDocument();
    for (const bubble of log().querySelectorAll(".bubble"))
      expect(bubble.querySelector("*")).toBeNull();
  });

  it("marks a message the server took but WhatsApp refused as not sent", async () => {
    server.send = (body) => {
      const answer = accept(body) as { json: { message: Shown } };
      answer.json.message.tick = "failed";
      return answer;
    };
    await mount();
    await openBox();
    await write("Hello");
    expect(statusOf("Hello")).toBe("Not sent · Tap to retry");
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("That didn’t send. Try again, or carry on in WhatsApp.");
    expect(
      within(alert).getByRole("link", { name: "WhatsApp (opens in a new tab)" }),
    ).toBeVisible();
    // The chat exists all the same.
    expect(localStorage.getItem(STORE)).toBe("chat-1");
  });

  it("does not add a message again that a poll brought before the send returned", async () => {
    resume(staff("s1", "Ask away", MINUTE));
    const { gate, release } = deferred();
    server.send = (body) => {
      const answer = accept(body);
      return gate.then(() => answer);
    };
    await mount();
    await openBox();
    await write("Hello");
    await release();
    expect(within(log()).getAllByText("Hello")).toHaveLength(1);
    expect(statusOf("Hello")).toMatch(/^Sent · /);
  });

  // BUG: lib/chat.ts stores a message before it relays it to WhatsApp, and a
  // send restarts the poll at once (lastAt changes), so while the relay is out
  // the poll's copy and the pending one are both shown.
  it("shows a message once while it is relayed", async () => {
    resume(staff("s1", "Ask away", MINUTE));
    const { gate, release } = deferred();
    server.send = (body) => {
      const answer = accept(body);
      return gate.then(() => answer);
    };
    await mount();
    await openBox();
    await write("Hello");
    try {
      expect(within(log()).getAllByText("Hello")).toHaveLength(1);
    } finally {
      await release();
    }
  });
});

describe("ChatBox, when a message does not send", () => {
  const failed = "That didn’t send. Try again, or carry on in WhatsApp.";
  it.each<[string, Answer, string, boolean]>([
    [
      "the chat is full",
      { status: 429, json: { error: "full" } },
      "This chat is full. Carry on in WhatsApp and we’ll pick it up there.",
      true,
    ],
    [
      "too many were sent",
      { status: 429, json: { error: "rate" } },
      "That’s a lot of messages in a short time. Wait a minute, then try again.",
      false,
    ],
    ["the network is down", "offline", failed, true],
    ["the server fails with no body", { status: 500 }, failed, true],
    [
      "the server refuses it for a reason the box has no words for",
      { status: 400, json: { error: "invalid" } },
      failed,
      true,
    ],
  ])(
    "when %s: marked not sent, said aloud, and the words back in the field",
    async (_when, answer, text, link) => {
      server.send = () => answer;
      await mount();
      await openBox();
      await write("Hello");
      expect(statusOf("Hello")).toBe("Not sent · Tap to retry");
      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent(text);
      const whatsapp = within(alert).queryByRole("link", { name: "WhatsApp (opens in a new tab)" });
      if (link) expect(whatsapp?.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/971543755150/);
      else expect(whatsapp).toBeNull();
      expect(field()).toHaveValue("Hello");
      expect(localStorage.getItem(STORE)).toBeNull();
    },
  );

  it("sends a not-sent message again from its own line, in its place", async () => {
    server.send = () => "offline";
    await mount();
    await openBox();
    await write("Hello");
    fireEvent.change(field(), { target: { value: "" } });
    server.send = accept;
    fireEvent.click(screen.getByRole("button", { name: "Not sent · Tap to retry" }));
    await settle();
    expect(posts()).toHaveLength(2);
    expect(posts()[1]!.body).toMatchObject({ text: "Hello" });
    expect(within(log()).getAllByText("Hello")).toHaveLength(1);
    expect(statusOf("Hello")).toMatch(/^Sent · /);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps what was typed since, rather than putting the failed words back", async () => {
    const { gate, release } = deferred();
    server.send = () => gate.then((): Answer => "offline");
    await mount();
    await openBox();
    await write("Hello");
    fireEvent.change(field(), { target: { value: "Also this" } });
    await release();
    expect(screen.getByRole("alert")).toHaveTextContent(failed);
    expect(field()).toHaveValue("Also this");
  });

  it("clears the problem once a message goes through", async () => {
    server.send = () => "offline";
    await mount();
    await openBox();
    await write("Hello");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    server.send = accept;
    await wait(1000);
    fireEvent.keyDown(field(), { key: "Enter" });
    await settle();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(statusOf("Hello")).toMatch(/^Sent · /);
  });
});

describe("siteLink", () => {
  const pages = ui("en").chat.links;
  it.each([
    ["smarthaus.ae/packages", "/packages"],
    ["See https://smarthaus.ae/packages.", "/packages"],
    ["See https://www.smarthaus.ae/solutions/ for more", "/solutions"],
    ["(smarthaus.ae/faq)", "/faq"],
    ["In Arabic: smarthaus.ae/ar/packages", "/packages"],
    ["The page smarthaus.ae/packages?tier=aura#compare", "/packages"],
    ["SMARTHAUS.AE/ABOUT", null],
    // As Claude's Arabic puts them: Arabic punctuation right after the address.
    ["باقاتنا على smarthaus.ae/packages، وتبدأ من AED 4,500", "/packages"],
    ["هل رأيت smarthaus.ae/faq؟", "/faq"],
    ["انظر smarthaus.ae/about؛ ثم اتصل بنا", "/about"],
  ])("reads %p as %p", (text, path) => {
    expect(siteLink(text, pages)).toBe(path);
  });

  it.each([
    ["no link at all", "We install in every community."],
    ["a page it has no card for", "smarthaus.ae/privacy"],
    ["the homepage, which has no card", "smarthaus.ae"],
    ["another site", "https://example.com/packages"],
    ["another site ending in the name", "https://notsmarthaus.ae/packages"],
  ])("gives no card for %s", (_what, text) => {
    expect(siteLink(text, pages)).toBeNull();
  });
});

describe("ChatBox, in Arabic", () => {
  const ar = ui("ar");
  const alias = "سارة";

  it("speaks Arabic throughout, with the alias as it is given", async () => {
    mockPath = "/ar/pricing";
    await mount({ alias });
    const button = screen.getByRole("button", { name: new RegExp(ar.chat.online(alias)) });
    expect(button).toHaveAccessibleName(new RegExp(`${ar.chat.person}$`));
    expect(ar.chat.online(alias)).toBe("سارة هنا الآن");

    fireEvent.click(button);
    await settle();
    const panel = screen.getByRole("dialog", { name: ar.chat.title(alias) });
    expect(within(panel).getByText("هنا حتى 6 مساءً، بتوقيت دبي")).toBeVisible();
    expect(within(panel).getByRole("button", { name: ar.chat.closeChat })).toBeVisible();
    const arLog = within(panel).getByRole("log", { name: ar.chat.messages });
    expect(within(arLog).getByText(ar.chat.hello(alias))).toBeVisible();
    expect(within(arLog).getByRole("list", { name: ar.chat.popular })).toBeVisible();
    const input = within(panel).getByRole("textbox", { name: ar.chat.field });
    expect(input).toHaveAttribute("placeholder", ar.chat.placeholder);
    expect(within(panel).getByText(ar.chat.private)).toBeVisible();

    const { gate, release } = deferred();
    server.send = (body) => gate.then(() => accept(body));
    fireEvent.change(input, { target: { value: "مرحبا" } });
    fireEvent.click(within(panel).getByRole("button", { name: ar.chat.send }));
    await settle();
    expect(within(arLog).getByText(ar.chat.sending)).toBeVisible();
    expect(within(arLog).getByText(ar.chat.you)).toHaveClass("visually-hidden");
    expect(within(arLog).getByText(ar.chat.today)).toBeVisible();
    expect(posts()[0]!.body).toMatchObject({ locale: "ar", page: "/ar/pricing" });
    await release();
    expect(within(arLog).getByText(/^أُرسلت · /)).toBeVisible();

    server.messages.push(staff("s1", "التفاصيل في smarthaus.ae/ar/packages", 0));
    await wait(OPEN_POLL_MS);
    expect(within(arLog).getByText(alias)).toBeVisible();
    expect(within(arLog).getByRole("link", { name: /الباقات وما تشمله/ })).toHaveAttribute(
      "href",
      "/ar/packages",
    );
    expect(within(arLog).getByText(ar.chat.keep(alias))).toBeVisible();
  });

  it("out of hours, says when the person is back in Arabic", async () => {
    mockPath = "/ar/pricing";
    jest.setSystemTime(SATURDAY_EVENING);
    await mount({ alias });
    expect(
      screen.getByRole("button", { name: new RegExp(ar.chat.awayNow(alias)) }),
    ).toHaveAccessibleName(new RegExp(`${ar.chat.leave}$`));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(ar.chat.awayNow(alias)) }));
    await settle();
    expect(
      screen.getByText("خارج الدوام · العودة يوم الاثنين الساعة 9 صباحًا، بتوقيت دبي"),
    ).toBeVisible();
    expect(screen.getByText("يمكنك التحدث مع سارة يوم الاثنين الساعة 9 صباحًا")).toBeVisible();
  });

  it("says a send failed in Arabic, with the Arabic WhatsApp link", async () => {
    mockPath = "/ar";
    server.send = () => "offline";
    await mount({ alias });
    fireEvent.click(screen.getByRole("button", { name: new RegExp(ar.chat.online(alias)) }));
    await settle();
    const input = screen.getByRole("textbox", { name: ar.chat.field });
    fireEvent.change(input, { target: { value: "مرحبا" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await settle();
    expect(screen.getByRole("button", { name: ar.chat.notSent })).toBeVisible();
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(ar.chat.failed);
    expect(within(alert).getByRole("link", { name: ar.whatsapp + ar.newTab })).toBeVisible();
  });

  it("with the chat off, is the Arabic WhatsApp link", async () => {
    mockPath = "/ar/pricing";
    await mount({ alias: undefined });
    expect(
      screen.getByRole("link", { name: "راسلنا على واتساب (تُفتح في علامة تبويب جديدة)" }),
    ).toBeVisible();
  });

  it("says in Arabic that a reply was machine-translated from English", async () => {
    mockPath = "/ar/pricing";
    resume(user("u1", "مرحبا", 2 * MINUTE), {
      ...staff("s1", "أهلًا بك", MINUTE),
      translated: true,
    });
    await mount({ alias });
    fireEvent.click(screen.getByRole("button", { name: new RegExp(ar.chat.online(alias)) }));
    await settle();
    expect(ar.chat.translated).toBe("مترجمة آليًا من الإنجليزية");
    const reply = within(screen.getByRole("log", { name: ar.chat.messages }))
      .getByText("أهلًا بك")
      .closest<HTMLElement>("[data-from]")!;
    expect(within(reply).getByText(/مترجمة آليًا من الإنجليزية$/)).toBeVisible();
  });
});
