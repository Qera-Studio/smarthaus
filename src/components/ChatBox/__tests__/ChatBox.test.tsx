import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { ui } from "../../../content/ui";
import { HONEYPOT_FIELD } from "../../../lib/contact-fields";
import { OPEN_POLL_MS } from "../ChatBox";
import {
  type Answer,
  CLOSING,
  EVENING,
  MINUTE,
  OPEN,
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
  tickOf,
  user,
  wait,
  write,
} from "./helpers/chat";

/**
 * The chat box as a visitor and a screen reader meet it: where it shows, opening
 * and closing, sending and what goes wrong, and Arabic. The chat as it goes on
 * is in ChatBox.ongoing.test.tsx.
 */

let mockPath = "/pricing";
jest.mock("next/navigation", () => ({ usePathname: () => mockPath }));

beforeEach(() => {
  mockPath = "/pricing";
});

describe("ChatBox, where it shows", () => {
  it("in business hours, is a launcher that promises a real person before it is opened", async () => {
    await mount();
    const button = launcher();
    expect(button).toHaveAccessibleName(/^Sara is online\s*A real person, not a bot$/);
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(within(button).getByText("S")).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("link")).toBeNull();
    // No chat yet, so nothing to ask the server.
    expect(requests).toEqual([]);
  });

  it.each([
    ["after closing", EVENING],
    ["on a day the business is closed", SUNDAY],
  ])("%s, with no chat, is the WhatsApp link", async (_when, now) => {
    jest.setSystemTime(now);
    await mount();
    expect(iconLink().getAttribute("href")).toMatch(/^https:\/\/wa\.me\/971543755150\?text=/);
    expect(iconLink().querySelector("img")).toHaveAttribute("alt", "");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it.each([undefined, ""])(
    "with no alias (the chat is off), is the link even in hours with a chat stored: %p",
    async (alias) => {
      resume(staff("s1", "Hello", MINUTE));
      await mount({ alias });
      expect(iconLink()).toBeInTheDocument();
      expect(screen.queryByRole("button")).toBeNull();
    },
  );

  it("out of hours, brings the launcher back for a chat from an earlier visit", async () => {
    jest.setSystemTime(EVENING);
    resume(user("u1", "Do you do cameras?", 50 * MINUTE), staff("s1", "We do", 40 * MINUTE));
    render(box());
    // The link until the chat has loaded: no messages, no launcher.
    expect(iconLink()).toBeInTheDocument();
    await settle();
    expect(launcher()).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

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

  it("gives the launcher up for the link at closing time", async () => {
    jest.setSystemTime(CLOSING);
    await mount();
    expect(launcher()).toBeInTheDocument();
    await wait(MINUTE);
    expect(iconLink()).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("keeps an open box open at closing time, with what the visitor was typing", async () => {
    jest.setSystemTime(CLOSING);
    await mount();
    await openBox();
    fireEvent.change(field(), { target: { value: "One last question" } });
    await wait(MINUTE);
    expect(dialog()).toBeInTheDocument();
    expect(field()).toHaveValue("One last question");
    expect(within(dialog()).getByText("A real person at Smarthaus, away now")).toBeVisible();
    expect(field()).toBeDisabled();
  });
});

describe("ChatBox, opening and closing", () => {
  it("opens a non-modal dialog named for the person, with focus in the message field", async () => {
    await mount();
    await openBox();
    expect(dialog()).not.toHaveAttribute("aria-modal");
    expect(within(dialog()).getByText("A real person at Smarthaus, here until 6pm")).toBeVisible();
    expect(screen.queryByRole("button", { name: /is online/ })).toBeNull();
    expect(field()).toHaveFocus();
    expect(field()).toHaveAttribute("placeholder", "Type a message");
    expect(field()).toHaveAttribute("maxlength", "800");
    expect(within(log()).getByText(/^Replies here come from Sara in person\./)).toHaveTextContent(
      "You don’t need to give a name, number or email to ask.",
    );
  });

  it("papers the box with a line a screen reader never hears", async () => {
    await mount();
    await openBox();
    const lines = within(dialog()).getAllByText("A real person, not AI");
    expect(lines).toHaveLength(36);
    for (const line of lines) expect(line.closest('[aria-hidden="true"]')).not.toBeNull();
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

describe("ChatBox, sending", () => {
  it("shows a first message at once as Sending, then Sent, and remembers the chat", async () => {
    const { gate, release } = deferred();
    server.send = (body) => gate.then(() => accept(body));
    await mount();
    await openBox();
    await write("Hello");

    expect(field()).toHaveValue("");
    expect(bubble("Hello")).toHaveAttribute("data-from", "user");
    expect(tickOf("Hello")).toBe("Sending");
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
    expect(tickOf("Hello")).toBe("Sent");
    // One grey tick.
    expect(within(bubble("Hello")).getByRole("img").querySelectorAll("path")).toHaveLength(1);
    expect(localStorage.getItem(STORE)).toBe("chat-1");
    expect(screen.queryByRole("alert")).toBeNull();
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

  it("follows WhatsApp's ticks through the polls: delivered, then read", async () => {
    await mount();
    await openBox();
    await write("Hello");
    expect(tickOf("Hello")).toBe("Sent");

    server.messages[0]!.tick = "delivered";
    await wait(OPEN_POLL_MS);
    expect(tickOf("Hello")).toBe("Delivered");
    // Two ticks from here on.
    expect(within(bubble("Hello")).getByRole("img").querySelectorAll("path")).toHaveLength(2);

    server.messages[0]!.tick = "read";
    server.messages.push(staff("s1", "Hi, how can I help?", 0));
    await wait(OPEN_POLL_MS);
    expect(tickOf("Hello")).toBe("Read");
    // A reply has no ticks of its own.
    expect(tickOf("Hi, how can I help?")).toBeUndefined();
  });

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

  it("carries the forms' honeypot out of sight, and sends what a bot put in it", async () => {
    await mount();
    await openBox();
    const trap = document.querySelector<HTMLInputElement>(`input[name="${HONEYPOT_FIELD}"]`)!;
    expect(trap).toHaveAttribute("tabindex", "-1");
    expect(trap).toHaveAttribute("autocomplete", "off");
    expect(trap.closest('[aria-hidden="true"]')).toHaveClass("visually-hidden");
    expect(document.querySelector(`label[for="${trap.id}"]`)).toHaveTextContent("Company");

    fireEvent.change(trap, { target: { value: "Acme" } });
    await write("Hello");
    expect(posts()[0]!.body).toMatchObject({ [HONEYPOT_FIELD]: "Acme" });
  });

  it("shows every message as text, never as HTML", async () => {
    const html = '<img src="x" onerror="alert(1)"> <b>bold</b>';
    resume(staff("s1", '<a href="https://evil.example">Click</a>', MINUTE));
    await mount();
    await openBox();
    await write(html);
    expect(within(log()).getByText(html)).toBeInTheDocument();
    expect(within(log()).getByText('<a href="https://evil.example">Click</a>')).toBeInTheDocument();
    expect(log().querySelector("img, b, a")).toBeNull();
  });

  it("names who wrote each message, out loud once per run of messages", async () => {
    resume(
      user("u1", "First", 9 * MINUTE),
      user("u2", "Second", 8 * MINUTE),
      staff("s1", "Hi, Sara here", 7 * MINUTE),
      staff("s2", "How can I help?", 6 * MINUTE),
      { id: "n0", from: "note", text: "something-new", at: Date.now() - 5 * MINUTE },
      user("u3", "Third", 4 * MINUTE),
    );
    await mount();
    await openBox();
    const nameOf = (text: string) => {
      const name = bubble(text).firstElementChild!;
      return `${name.textContent}, ${name.classList.contains("visually-hidden") ? "hidden" : "shown"}`;
    };
    expect(nameOf("First")).toBe("User, shown");
    expect(nameOf("Second")).toBe("User, hidden");
    expect(nameOf("Hi, Sara here")).toBe("Sara, shown");
    expect(nameOf("How can I help?")).toBe("Sara, hidden");
    // A note the box has no words for is left out, and the next message names itself.
    expect(within(log()).queryByText("something-new")).toBeNull();
    expect(nameOf("Third")).toBe("User, shown");

    const time = bubble("First").querySelector("time")!;
    expect(time).toHaveAttribute("datetime", new Date(OPEN - 9 * MINUTE).toISOString());
    expect(time.textContent).toMatch(/^\d{2}:\d{2}$/);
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
    expect(tickOf("Hello")).toBe("Not sent");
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
    expect(tickOf("Hello")).toBe("Sent");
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
      "the business has closed",
      { status: 409, json: { error: "closed" } },
      "We’re away now. Carry on in WhatsApp and we’ll answer when we’re back.",
      true,
    ],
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
      expect(tickOf("Hello")).toBe("Not sent");
      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent(text);
      const whatsapp = within(alert).queryByRole("link", { name: "WhatsApp (opens in a new tab)" });
      if (link) expect(whatsapp?.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/971543755150/);
      else expect(whatsapp).toBeNull();
      expect(field()).toHaveValue("Hello");
      expect(localStorage.getItem(STORE)).toBeNull();
    },
  );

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
    expect(tickOf("Hello")).toBeDefined();
    expect(within(log()).getAllByRole("img", { name: "Sent" })).toHaveLength(1);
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
    expect(within(panel).getByText("شخص حقيقي من Smarthaus، متاح حتى 6 مساءً")).toBeVisible();
    expect(within(panel).getAllByText(ar.chat.wallpaper)).toHaveLength(36);
    expect(within(panel).getByRole("button", { name: ar.chat.closeChat })).toBeVisible();
    const arLog = within(panel).getByRole("log", { name: ar.chat.messages });
    expect(within(arLog).getByText(ar.chat.intro(alias))).toBeVisible();
    const input = within(panel).getByRole("textbox", { name: ar.chat.field });
    expect(input).toHaveAttribute("placeholder", ar.chat.placeholder);

    const { gate, release } = deferred();
    server.send = (body) => gate.then(() => accept(body));
    fireEvent.change(input, { target: { value: "مرحبا" } });
    fireEvent.click(within(panel).getByRole("button", { name: ar.chat.send }));
    await settle();
    expect(within(arLog).getByRole("img", { name: ar.chat.ticks.pending })).toBeVisible();
    expect(within(arLog).getByText(ar.chat.user)).toBeVisible();
    expect(posts()[0]!.body).toMatchObject({ locale: "ar", page: "/ar/pricing" });
    await release();
    expect(within(arLog).getByRole("img", { name: ar.chat.ticks.sent })).toBeVisible();

    server.messages.push(staff("s1", "أهلًا", 0));
    await wait(OPEN_POLL_MS);
    expect(within(arLog).getByText(alias)).toBeVisible();

    fireEvent.click(within(panel).getByRole("button", { name: ar.chat.handoff.open }));
    expect(within(panel).getByText(ar.chat.handoff.lead(alias))).toBeVisible();
    expect(within(panel).getByRole("textbox", { name: ar.chat.handoff.label })).toBeVisible();
    expect(within(panel).getByRole("link", { name: ar.chat.handoff.privacy })).toHaveAttribute(
      "href",
      "/ar/privacy",
    );
    expect(within(panel).getByRole("button", { name: ar.chat.handoff.cancel })).toBeVisible();
    fireEvent.click(within(panel).getByRole("button", { name: ar.chat.handoff.submit }));
    await settle();
    expect(within(arLog).getByText(ar.chat.handoff.sent(alias))).toBeVisible();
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
    expect(screen.getByRole("img", { name: ar.chat.ticks.failed })).toBeVisible();
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(ar.chat.failed);
    expect(within(alert).getByRole("link", { name: ar.whatsapp + ar.newTab })).toBeVisible();
  });

  it("out of hours, is the Arabic WhatsApp link", async () => {
    mockPath = "/ar/pricing";
    jest.setSystemTime(EVENING);
    await mount({ alias });
    expect(
      screen.getByRole("link", { name: "راسلنا على واتساب (تُفتح في علامة تبويب جديدة)" }),
    ).toBeVisible();
  });
});
