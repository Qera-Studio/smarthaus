import { fireEvent, screen, within } from "@testing-library/react";
import { IDLE_POLL_MS, OPEN_POLL_MS } from "../ChatBox";
import {
  type Answer,
  accept,
  DECLINED,
  EVENING,
  MINUTE,
  MOVED,
  SEEN,
  STORE,
  bubble,
  deferred,
  dialog,
  field,
  gets,
  handOver,
  launcher,
  log,
  mount,
  openBox,
  posts,
  requests,
  resume,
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
 * The chat as it goes on: asking for replies, unread replies, what follows
 * the first reply, out of hours and where the answer should reach the
 * visitor, the new-message pill, and storage the browser refuses.
 */

jest.mock("next/navigation", () => ({ usePathname: () => "/pricing" }));

describe("ChatBox, asking for replies", () => {
  it("asks every 4 seconds while open, for this chat, past any cache", async () => {
    resume(user("u1", "Hello", MINUTE));
    await mount();
    await openBox();
    const before = gets();
    await wait(OPEN_POLL_MS - 1);
    expect(gets()).toBe(before);
    await wait(1);
    expect(gets()).toBe(before + 1);
    await wait(OPEN_POLL_MS);
    expect(gets()).toBe(before + 2);
    // The id goes in a header: an address ends up in request logs.
    expect(global.fetch).toHaveBeenLastCalledWith("/api/chat", {
      cache: "no-store",
      headers: { "x-chat-id": "chat-1" },
    });
  });

  it("asks every 15 seconds while closed, if the chat moved in the last hour", async () => {
    resume(staff("s1", "Hello", 10 * MINUTE));
    await mount();
    const before = gets();
    expect(before).toBeGreaterThan(0);
    await wait(IDLE_POLL_MS - 1);
    expect(gets()).toBe(before);
    await wait(1);
    expect(gets()).toBe(before + 1);
  });

  it("stops asking while closed once the chat has been quiet an hour, and starts again on opening", async () => {
    resume(staff("s1", "Hello", 61 * MINUTE));
    await mount();
    const before = gets();
    await wait(120 * MINUTE);
    expect(gets()).toBe(before);
    await openBox();
    expect(gets()).toBe(before + 1);
    await wait(OPEN_POLL_MS);
    expect(gets()).toBe(before + 2);
  });

  it("never asks while the tab is in the background", async () => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    try {
      resume(staff("s1", "Hello", MINUTE));
      await mount();
      await openBox();
      await wait(OPEN_POLL_MS * 3);
      expect(gets()).toBe(0);
      Object.defineProperty(document, "hidden", { configurable: true, value: false });
      await wait(OPEN_POLL_MS);
      expect(gets()).toBeGreaterThan(0);
      expect(bubble("Hello")).toBeInTheDocument();
    } finally {
      Reflect.deleteProperty(document, "hidden");
    }
  });

  it("forgets a chat the server no longer has: the history and the box's marks go, the next message starts anew", async () => {
    resume(user("u1", "Hello", MINUTE), staff("s1", "Hi there", 0));
    localStorage.setItem(SEEN, "1");
    localStorage.setItem(MOVED, "chat-1");
    localStorage.setItem(DECLINED, "chat-1");
    await mount();
    await openBox();
    expect(bubble("Hi there")).toBeInTheDocument();

    server.poll = { status: 404 };
    await wait(OPEN_POLL_MS);
    expect(within(log()).queryByText("Hi there")).toBeNull();
    expect(within(log()).getByText("Hi, I’m Sara.")).toBeVisible();
    for (const name of [STORE, SEEN, MOVED, DECLINED])
      expect(localStorage.getItem(name)).toBeNull();

    server.poll = null;
    await write("Starting over");
    expect(posts()[0]!.body).not.toHaveProperty("id");
  });

  it.each<[string, Answer]>([
    ["a server error", { status: 500 }],
    ["no network", "offline"],
  ])("keeps the chat as it is through %s", async (_what, answer) => {
    resume(staff("s1", "Hello", MINUTE));
    await mount();
    await openBox();
    server.poll = answer;
    await wait(OPEN_POLL_MS);
    expect(bubble("Hello")).toBeInTheDocument();
    expect(localStorage.getItem(STORE)).toBe("chat-1");
  });
});

describe("ChatBox, unread replies", () => {
  it("dots the launcher for a reply not yet seen, and remembers it was seen", async () => {
    resume(user("u1", "Hello", 20 * MINUTE), staff("s1", "Hi there", 10 * MINUTE));
    const first = await mount();
    expect(launcher()).toHaveAccessibleName(/New reply$/);

    await openBox();
    expect(localStorage.getItem(SEEN)).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "Close the chat" }));
    await settle();
    expect(launcher()).not.toHaveAccessibleName(/New reply/);

    // Another visit: seen is seen.
    first.unmount();
    await mount();
    expect(launcher()).not.toHaveAccessibleName(/New reply/);

    server.messages.push(staff("s2", "Still there?", 0));
    await wait(IDLE_POLL_MS);
    expect(launcher()).toHaveAccessibleName(/New reply$/);
  });

  it("counts replies that came while open as seen on closing", async () => {
    resume(user("u1", "Hello", MINUTE));
    await mount();
    await openBox();
    expect(localStorage.getItem(SEEN)).toBe("0");
    server.messages.push(staff("s1", "Hi there", 0));
    await wait(OPEN_POLL_MS);
    expect(bubble("Hi there")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    await settle();
    expect(localStorage.getItem(SEEN)).toBe("1");
    expect(launcher()).not.toHaveAccessibleName(/New reply/);
  });
});

describe("ChatBox, a page named in a reply", () => {
  it("shows a card under the reply that opens the page, the chat kept", async () => {
    resume(user("u1", "Prices?", 2 * MINUTE), staff("s1", "All on smarthaus.ae/packages", MINUTE));
    await mount();
    await openBox();
    const card = within(bubble("All on smarthaus.ae/packages")).getByRole("link");
    expect(card).toHaveAccessibleName("Packages and what’s included smarthaus.ae/packages");
    expect(card).toHaveAttribute("href", "/packages");
    expect(card).not.toHaveAttribute("target");
  });

  it.each([
    ["closes on a screen the box covers, so the page opens in sight", touchScreen, false],
    ["stays open beside the page on a wider screen", () => {}, true],
  ])("%s, the chat kept", async (_name, given, stays) => {
    given();
    resume(user("u1", "Prices?", 2 * MINUTE), staff("s1", "All on smarthaus.ae/packages", MINUTE));
    await mount();
    await openBox();
    // The navigation itself is Next's; only the box's part is under test.
    window.addEventListener("click", (event) => event.preventDefault(), {
      capture: true,
      once: true,
    });
    fireEvent.click(within(bubble("All on smarthaus.ae/packages")).getByRole("link"));
    await settle();
    expect(!!screen.queryByRole("dialog")).toBe(stays);
    if (!stays) {
      await openBox();
      expect(bubble("All on smarthaus.ae/packages")).toBeInTheDocument();
    }
  });

  it("shows none for a page it has no card for, or under the visitor's own words", async () => {
    resume(
      user("u1", "Is smarthaus.ae/packages right?", 2 * MINUTE),
      staff("s1", "See smarthaus.ae/privacy", MINUTE),
    );
    await mount();
    await openBox();
    expect(within(bubble("Is smarthaus.ae/packages right?")).queryByRole("link")).toBeNull();
    expect(within(bubble("See smarthaus.ae/privacy")).queryByRole("link")).toBeNull();
  });
});

describe("ChatBox, a reply Claude translated", () => {
  const translated = (id: string, text: string, ago: number) => ({
    ...staff(id, text, ago),
    translated: true as const,
  });
  const labels = () => within(log()).queryAllByText(/Machine-translated from English/);

  it("says so once, after the time under the run", async () => {
    resume(
      user("u1", "مرحبا", 3 * MINUTE),
      translated("s1", "أهلًا بك", 2 * MINUTE),
      translated("s2", "كيف أساعدك؟", MINUTE),
    );
    await mount();
    await openBox();
    expect(labels()).toHaveLength(1);
    expect(labels()[0]).toHaveTextContent(/^\d{2}:\d{2} · Machine-translated from English$/);
    expect(within(bubble("كيف أساعدك؟")).getByText(/Machine-translated/)).toBeVisible();
  });

  it("keeps the time a time, with the label beside it", async () => {
    resume(user("u1", "مرحبا", 2 * MINUTE), translated("s1", "أهلًا بك", MINUTE));
    await mount();
    await openBox();
    expect(bubble("أهلًا بك").querySelector("time")?.textContent).toMatch(/^\d{2}:\d{2}$/);
  });

  it("says so for a run in which only some replies were translated", async () => {
    resume(
      user("u1", "مرحبا", 3 * MINUTE),
      translated("s1", "أهلًا بك", 2 * MINUTE),
      staff("s2", "Sorry, one moment", MINUTE),
    );
    await mount();
    await openBox();
    expect(labels()).toHaveLength(1);
    expect(within(bubble("Sorry, one moment")).getByText(/Machine-translated/)).toBeVisible();
  });

  it("marks a translated reply as Arabic, so a screen reader on the English site reads it in Arabic", async () => {
    resume(
      user("u1", "مرحبا", 3 * MINUTE),
      translated("s1", "أهلًا بك", 2 * MINUTE),
      staff("s2", "Sorry, one moment", MINUTE),
    );
    await mount();
    await openBox();
    expect(within(log()).getByText("أهلًا بك")).toHaveAttribute("lang", "ar");
    expect(within(log()).getByText("Sorry, one moment")).not.toHaveAttribute("lang");
  });

  it("says nothing under replies written as they are", async () => {
    resume(user("u1", "Hello", 2 * MINUTE), staff("s1", "Hi, how can I help?", MINUTE));
    await mount();
    await openBox();
    expect(labels()).toHaveLength(0);
  });

  it("labels each run on its own", async () => {
    resume(
      user("u1", "مرحبا", 4 * MINUTE),
      translated("s1", "أهلًا بك", 3 * MINUTE),
      user("u2", "Is English fine?", 2 * MINUTE),
      staff("s2", "Of course", MINUTE),
    );
    await mount();
    await openBox();
    expect(labels()).toHaveLength(1);
    expect(within(bubble("أهلًا بك")).getByText(/Machine-translated/)).toBeVisible();
    expect(within(bubble("Of course")).queryByText(/Machine-translated/)).toBeNull();
  });
});

describe("ChatBox, after the first reply", () => {
  const card = () => screen.queryByText("Sara’s replies only show on this page.");
  const move = () => screen.getByRole("link", { name: "Move to WhatsApp (opens in a new tab)" });

  it("offers two quick replies, which send, and go once the visitor writes", async () => {
    resume(user("u1", "Prices?", 2 * MINUTE), staff("s1", "It depends on the villa.", MINUTE));
    await mount();
    await openBox();
    const quick = screen.getByRole("button", { name: "Get a rough estimate" });
    expect(screen.getByRole("button", { name: "Book a site visit" })).toBeVisible();
    fireEvent.click(quick);
    await settle();
    expect(posts()[0]!.body).toMatchObject({ id: "chat-1", text: "Get a rough estimate" });
    expect(screen.queryByRole("button", { name: "Book a site visit" })).toBeNull();
  });

  it("offers WhatsApp once, with the chat's reference and the last question", async () => {
    resume(
      user("u1", "Prices?", 4 * MINUTE),
      staff("s1", "It depends.", 3 * MINUTE),
      staff("s2", "Which villa?", 3 * MINUTE),
      user("u2", "A four bed in Arabian Ranches", 2 * MINUTE),
      staff("s3", "Then Elevate.", MINUTE),
    );
    await mount();
    await openBox();
    expect(card()).toBeVisible();
    expect(screen.getAllByText("Sara’s replies only show on this page.")).toHaveLength(1);
    // Under the first run of replies, not the latest.
    expect(bubble("Which villa?").nextElementSibling).toHaveClass("keep");
    expect(move()).toHaveAttribute("target", "_blank");
    expect(decodeURIComponent(move().getAttribute("href")!)).toBe(
      "https://wa.me/971543755150?text=Hi Sara, continuing from the Smarthaus website chat (ref CHAT).\n\nA four bed in Arabian Ranches",
    );
    // The footer's link says the same.
    expect(
      screen.getByRole("link", { name: "Prefer WhatsApp? Continue there (opens in a new tab)" }),
    ).toHaveAttribute("href", move().getAttribute("href"));
  });

  it("says the chat went on in WhatsApp once the visitor took it there, on this visit and the next", async () => {
    resume(user("u1", "Prices?", 2 * MINUTE), staff("s1", "It depends.", MINUTE));
    const first = await mount();
    await openBox();
    fireEvent.click(move());
    expect(localStorage.getItem(MOVED)).toBe("chat-1");
    expect(card()).toBeNull();
    expect(screen.getByText("Continued on WhatsApp")).toBeVisible();
    first.unmount();
    await mount();
    await openBox();
    expect(screen.getByText("Continued on WhatsApp")).toBeVisible();
  });

  it("is not offered for a newer chat than the one taken to WhatsApp", async () => {
    resume(user("u1", "Prices?", 2 * MINUTE), staff("s1", "It depends.", MINUTE));
    localStorage.setItem(MOVED, "an-older-chat");
    await mount();
    await openBox();
    expect(card()).toBeVisible();
  });

  it.each([
    ["out of hours", () => jest.setSystemTime(EVENING)],
    ["after the visitor asked for the reply on WhatsApp", () => (server.whatsapp = true)],
  ])("is not offered %s", async (_when, given) => {
    given();
    resume(user("u1", "Prices?", 2 * MINUTE), staff("s1", "It depends.", MINUTE));
    await mount();
    await openBox();
    expect(card()).toBeNull();
    expect(screen.queryByText("Continued on WhatsApp")).toBeNull();
  });
});

describe("ChatBox, out of hours, where the answer should reach them", () => {
  const form = () =>
    screen.queryByRole("form", { name: "Want the reply after you close this page?" });
  const reach = () => within(form()!).getByRole("textbox");
  const submit = () => within(form()!).getByRole("button", { name: "Send me the reply" });

  async function ask() {
    jest.setSystemTime(EVENING);
    await mount();
    await openBox();
    await write("Do you install in Arabian Ranches 3?");
  }

  it("is asked after a question, optionally, saying what it is for, with the privacy policy", async () => {
    await ask();
    expect(form()).toBeVisible();
    expect(
      within(form()!).getByText(/^Optional\. Used only to answer this question\./),
    ).toBeVisible();
    expect(within(form()!).getByRole("link", { name: "Privacy policy" })).toHaveAttribute(
      "href",
      "/privacy",
    );
    const group = within(form()!).getByRole("group", { name: "Send the reply by" });
    expect(within(group).getByRole("radio", { name: "WhatsApp" })).toBeChecked();
    expect(within(group).getByRole("radio", { name: "Email" })).not.toBeChecked();
    expect(reach()).toHaveAccessibleName("WhatsApp number");
    expect(reach()).toHaveAttribute("type", "tel");
    expect(reach()).toHaveAttribute("autocomplete", "tel");
    expect(reach()).toHaveAttribute("inputmode", "tel");
    expect(reach()).toHaveAttribute("dir", "ltr");
    expect(reach()).toHaveAttribute("placeholder", "+971 5X XXX XXXX");
    expect(form()).toHaveAttribute("novalidate");
    // The question can still be added to.
    expect(field()).toBeEnabled();
  });

  it("is not asked in hours, nor out of them before a question", async () => {
    await mount();
    await openBox();
    await write("Hello");
    expect(form()).toBeNull();
    jest.setSystemTime(EVENING);
    await wait(MINUTE);
    // A question is waiting now that it is after hours.
    expect(form()).toBeVisible();
  });

  it("goes once the person has answered", async () => {
    jest.setSystemTime(EVENING);
    resume(user("u1", "Hello", MINUTE));
    await mount();
    await openBox();
    expect(form()).toBeVisible();
    server.messages.push(staff("s1", "Morning, yes we do", 0));
    await wait(OPEN_POLL_MS);
    expect(form()).toBeNull();
  });

  it("takes a WhatsApp number, and says Smarthaus has written there", async () => {
    const { gate, release } = deferred();
    server.handoff = (body) => gate.then(() => handOver(body));
    await ask();
    fireEvent.change(reach(), { target: { value: "054 375 5150" } });
    fireEvent.click(submit());
    await settle();
    expect(submit()).toBeDisabled();
    expect(posts("/api/chat/handoff")[0]!.body).toEqual({ id: "chat-1", phone: "054 375 5150" });
    await release();
    expect(form()).toBeNull();
    expect(
      within(log()).getByText(
        "Thanks. We’ve messaged you on WhatsApp. Reply there and Sara will answer.",
      ),
    ).toBeVisible();
  });

  it("takes an email instead, and says the reply will come by email", async () => {
    await ask();
    fireEvent.click(within(form()!).getByRole("radio", { name: "Email" }));
    expect(reach()).toHaveAccessibleName("Email");
    expect(reach()).toHaveAttribute("type", "email");
    expect(reach()).toHaveAttribute("autocomplete", "email");
    expect(reach()).toHaveAttribute("placeholder", "you@example.com");
    fireEvent.change(reach(), { target: { value: "amal@example.com" } });
    fireEvent.click(submit());
    await settle();
    expect(posts("/api/chat/handoff")[0]!.body).toEqual({
      id: "chat-1",
      email: "amal@example.com",
    });
    expect(form()).toBeNull();
    expect(within(log()).getByText("Thanks. Sara will reply by email.")).toBeVisible();
  });

  it.each([
    ["WhatsApp", "12", "Enter a UAE mobile number, like 054 375 5150."],
    ["Email", "amal@", "Enter an email address, like you@example.com."],
  ])(
    "marks a %s it cannot use, says why aloud, and lets them fix it",
    async (channel, value, why) => {
      server.handoff = () => ({ status: 400, json: { error: "invalid" } });
      await ask();
      fireEvent.click(within(form()!).getByRole("radio", { name: channel }));
      fireEvent.change(reach(), { target: { value } });
      fireEvent.click(submit());
      await settle();
      expect(reach()).toHaveAttribute("aria-invalid", "true");
      expect(reach()).toHaveAccessibleDescription(why);
      expect(screen.getByRole("alert")).toHaveTextContent(why);
      expect(submit()).toBeEnabled();
      // Another way to be reached starts without the complaint.
      fireEvent.click(
        within(form()!).getByRole("radio", { name: channel === "Email" ? "WhatsApp" : "Email" }),
      );
      expect(reach()).not.toHaveAttribute("aria-invalid");
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );

  it.each<[string, Answer, string]>([
    [
      "too many tries",
      { status: 429, json: { error: "rate" } },
      "Several tries in a short time. Try again later, or use the WhatsApp link.",
    ],
    ["no network", "offline", "That didn’t go through. Try again, or use the WhatsApp link."],
  ])("after %s, says so, and what was typed is not blamed", async (_what, answer, text) => {
    server.handoff = () => answer;
    await ask();
    fireEvent.change(reach(), { target: { value: "054 375 5150" } });
    fireEvent.click(submit());
    await settle();
    expect(reach()).not.toHaveAttribute("aria-invalid");
    expect(reach()).toHaveAccessibleDescription(text);
    expect(form()).toBeVisible();
  });

  it("on No thanks, says where the reply will be, and remembers it for the chat", async () => {
    await ask();
    fireEvent.click(screen.getByRole("button", { name: "No thanks, I’ll check back here" }));
    expect(form()).toBeNull();
    expect(
      screen.getByText("Sara’s reply will show here when you come back to the site."),
    ).toBeVisible();
    expect(localStorage.getItem(DECLINED)).toBe("chat-1");
    expect(posts("/api/chat/handoff")).toHaveLength(0);
  });

  it("sends what was typed without the spaces around it", async () => {
    await ask();
    fireEvent.click(within(form()!).getByRole("radio", { name: "Email" }));
    fireEvent.change(reach(), { target: { value: "  amal@example.com \n" } });
    fireEvent.click(submit());
    await settle();
    expect(posts("/api/chat/handoff")[0]!.body).toEqual({
      id: "chat-1",
      email: "amal@example.com",
    });
  });

  it("is sent by Enter in its field, as any form is", async () => {
    await ask();
    fireEvent.change(reach(), { target: { value: "054 375 5150" } });
    fireEvent.submit(reach().closest("form")!);
    await settle();
    expect(posts("/api/chat/handoff")).toHaveLength(1);
  });

  it("sends once for a second press while the first is on its way", async () => {
    const { gate, release } = deferred();
    server.handoff = (body) => gate.then(() => handOver(body));
    await ask();
    fireEvent.change(reach(), { target: { value: "054 375 5150" } });
    fireEvent.click(submit());
    fireEvent.click(submit());
    fireEvent.submit(reach().closest("form")!);
    await settle();
    await release();
    expect(posts("/api/chat/handoff")).toHaveLength(1);
  });

  it("starts the other channel's field empty: a number is no use as an email", async () => {
    await ask();
    fireEvent.change(reach(), { target: { value: "054 375 5150" } });
    fireEvent.click(within(form()!).getByRole("radio", { name: "Email" }));
    expect(reach()).toHaveValue("");
    fireEvent.click(within(form()!).getByRole("radio", { name: "WhatsApp" }));
    expect(reach()).toHaveValue("");
  });

  it("is not asked again once given, after a reload", async () => {
    jest.setSystemTime(EVENING);
    resume(user("u1", "Hello", MINUTE));
    server.email = true;
    await mount();
    await openBox();
    expect(form()).toBeNull();
  });
});

describe("ChatBox, a new message while the visitor reads back", () => {
  it("says one came, rather than pulling them down, and takes them there on a press", async () => {
    const scrolled = jest.spyOn(Element.prototype, "scrollTop", "set");
    resume(user("u1", "Hello", 2 * MINUTE), staff("s1", "Hi", MINUTE));
    await mount();
    await openBox();
    // They scroll up: 600 tall, 200 seen, at the top.
    jest.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(600);
    jest.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(200);
    jest.spyOn(Element.prototype, "scrollTop", "get").mockReturnValue(0);
    fireEvent.scroll(log());
    scrolled.mockClear();

    server.messages.push(staff("s2", "Are you still there?", 0));
    await wait(OPEN_POLL_MS);
    expect(scrolled).not.toHaveBeenCalled();
    const pill = screen.getByRole("button", { name: "New message" });
    fireEvent.click(pill);
    expect(scrolled).toHaveBeenLastCalledWith(600);
    expect(screen.queryByRole("button", { name: "New message" })).toBeNull();
  });

  it("drops the pill when they scroll back down themselves, and their own message always scrolls", async () => {
    const scrolled = jest.spyOn(Element.prototype, "scrollTop", "set");
    resume(user("u1", "Hello", 2 * MINUTE));
    await mount();
    await openBox();
    jest.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(600);
    jest.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(200);
    const top = jest.spyOn(Element.prototype, "scrollTop", "get").mockReturnValue(0);
    fireEvent.scroll(log());
    server.messages.push(staff("s1", "Hi", 0));
    await wait(OPEN_POLL_MS);
    expect(screen.getByRole("button", { name: "New message" })).toBeVisible();

    top.mockReturnValue(400);
    fireEvent.scroll(log());
    expect(screen.queryByRole("button", { name: "New message" })).toBeNull();

    top.mockReturnValue(0);
    fireEvent.scroll(log());
    scrolled.mockClear();
    await write("Thanks");
    expect(scrolled).toHaveBeenCalledWith(600);
  });
});

describe("ChatBox, when the browser refuses storage", () => {
  it("keeps the chat for the page in memory, and forgets it there too", async () => {
    const refuse = () => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    };
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(refuse);
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);
    jest.spyOn(Storage.prototype, "removeItem").mockImplementation(refuse);

    await mount();
    await openBox();
    await write("Hello");
    expect(posts()[0]!.body).not.toHaveProperty("id");
    // The id lives on in memory: the box asks for this chat and sends to it.
    expect(
      requests.some(
        (r) =>
          r.method === "GET" &&
          (r.init?.headers as Record<string, string>)["x-chat-id"] === "chat-1",
      ),
    ).toBe(true);
    await wait(1000);
    await write("Again");
    expect(posts()[1]!.body).toMatchObject({ id: "chat-1" });

    server.poll = { status: 404 };
    await wait(OPEN_POLL_MS);
    expect(within(log()).queryByText("Hello")).toBeNull();
    server.poll = null;
    await write("Anew");
    expect(posts()[2]!.body).not.toHaveProperty("id");
  });
});

describe("ChatBox, what a poll keeps", () => {
  it("keeps a message that did not send on screen through the polls after it", async () => {
    resume(user("earlier", "Hi", 2 * MINUTE));
    await mount();
    await openBox();
    server.send = () => ({ status: 429, json: { error: "rate" } });
    await write("Are you there?");
    expect(statusOf("Are you there?")).toBe("Not sent · Tap to retry");
    await wait(OPEN_POLL_MS * 2);
    expect(statusOf("Are you there?")).toBe("Not sent · Tap to retry");
    expect(statusOf("Hi")).toBeUndefined();
  });

  it("puts a retry in the failed message's place, so it shows once", async () => {
    resume(user("earlier", "Hi", 2 * MINUTE));
    await mount();
    await openBox();
    server.send = () => "offline";
    await write("Are you there?");
    server.send = accept;
    fireEvent.keyDown(field(), { key: "Enter" });
    await settle();
    expect(within(log()).getAllByText("Are you there?")).toHaveLength(1);
    expect(statusOf("Are you there?")).toMatch(/^Sent · /);
  });

  it("ignores a poll answered 200 with something that is not JSON, and keeps polling", async () => {
    resume(user("earlier", "Hi", 2 * MINUTE));
    await mount();
    await openBox();
    server.poll = { status: 200 };
    await wait(OPEN_POLL_MS);
    expect(within(log()).getByText("Hi")).toBeInTheDocument();
    server.poll = null;
    server.messages.push(staff("reply", "Yes, here", 0));
    await wait(OPEN_POLL_MS);
    expect(within(log()).getByText("Yes, here")).toBeInTheDocument();
    expect(dialog()).toBeInTheDocument();
  });
});
