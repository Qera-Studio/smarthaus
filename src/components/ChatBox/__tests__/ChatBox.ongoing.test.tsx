import { fireEvent, screen, within } from "@testing-library/react";
import { IDLE_POLL_MS, OPEN_POLL_MS } from "../ChatBox";
import {
  type Answer,
  accept,
  EVENING,
  MINUTE,
  SEEN,
  STORE,
  bubble,
  carryOn,
  deferred,
  dialog,
  field,
  gets,
  handOver,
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
 * The chat as it goes on: asking for replies, unread replies, out of business
 * hours, carrying on in WhatsApp, focus, and storage the browser refuses.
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
    expect(global.fetch).toHaveBeenLastCalledWith("/api/chat?id=chat-1", { cache: "no-store" });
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

  it("forgets a chat the server no longer has: the history goes, the next message starts anew", async () => {
    resume(user("u1", "Hello", MINUTE), staff("s1", "Hi there", 0));
    localStorage.setItem(SEEN, "1");
    await mount();
    await openBox();
    expect(bubble("Hi there")).toBeInTheDocument();
    expect(carryOn()).toBeInTheDocument();

    server.poll = { status: 404 };
    await wait(OPEN_POLL_MS);
    expect(within(log()).queryByText("Hi there")).toBeNull();
    expect(carryOn()).toBeNull();
    expect(localStorage.getItem(STORE)).toBeNull();
    expect(localStorage.getItem(SEEN)).toBeNull();

    server.poll = null;
    await write("Starting over");
    expect(posts()[0]!.body).not.toHaveProperty("id");
  });

  it("out of hours, a forgotten chat leaves the WhatsApp link", async () => {
    jest.setSystemTime(EVENING);
    resume(staff("s1", "Hello", MINUTE));
    server.poll = { status: 404 };
    await mount();
    expect(iconLink()).toBeInTheDocument();
    expect(localStorage.getItem(STORE)).toBeNull();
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

describe("ChatBox, out of business hours", () => {
  beforeEach(() => jest.setSystemTime(EVENING));

  it("says the person is away, and a reply under 30 minutes old keeps the chat going", async () => {
    resume(user("u1", "Hello", 31 * MINUTE), staff("s1", "Hi there", 29 * MINUTE));
    await mount();
    await openBox();
    expect(within(dialog()).getByText("A real person at Smarthaus, away now")).toBeVisible();
    expect(field()).toBeEnabled();
    fireEvent.change(field(), { target: { value: "One more thing" } });
    expect(sendButton()).toBeEnabled();

    // The half hour runs out.
    await wait(MINUTE);
    expect(field()).toBeDisabled();
    expect(sendButton()).toBeDisabled();
  });

  it("leaves the last word to the server: a message it refuses as closed, the chat around it kept", async () => {
    resume(user("u1", "Hello", 31 * MINUTE), staff("s1", "Hi there", 29 * MINUTE));
    server.send = () => ({ status: 409, json: { error: "closed" } });
    await mount();
    await openBox();
    await write("One more thing");
    expect(tickOf("One more thing")).toBe("Not sent");
    expect(tickOf("Hello")).toBe("Sent");
    expect(bubble("Hi there")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "We’re away now. Carry on in WhatsApp and we’ll answer when we’re back.",
    );
  });

  it.each([
    ["the last reply is over 30 minutes old", [staff("s1", "Hi there", 40 * MINUTE)]],
    ["nobody has replied", [user("u1", "Hi there", 5 * MINUTE)]],
  ])("when %s, shows the chat but nothing can be written", async (_when, messages) => {
    resume(...messages);
    await mount();
    await openBox();
    expect(bubble("Hi there")).toBeInTheDocument();
    expect(field()).toBeDisabled();
    expect(sendButton()).toBeDisabled();
  });
});

describe("ChatBox, carrying on in WhatsApp", () => {
  const phone = () => screen.getByRole("textbox", { name: "Your mobile number" });
  const submit = () => screen.getByRole("button", { name: "Continue" });

  async function openForm() {
    resume(user("u1", "Hello", 2 * MINUTE), staff("s1", "Hi there", MINUTE));
    await mount();
    await openBox();
    fireEvent.click(carryOn()!);
  }

  it("is offered once a chat exists, and not after WhatsApp has it", async () => {
    const first = await mount();
    await openBox();
    expect(carryOn()).toBeNull();
    await write("Hello");
    expect(carryOn()).toBeInTheDocument();
    first.unmount();

    resume(user("u1", "Hello", MINUTE));
    server.whatsapp = true;
    await mount();
    await openBox();
    expect(carryOn()).toBeNull();
  });

  it("asks for a mobile number, says what it is for, and links the privacy policy", async () => {
    await openForm();
    expect(
      screen.getByText("Give us your mobile number and Sara will message you on WhatsApp."),
    ).toBeVisible();
    expect(phone()).toHaveAttribute("type", "tel");
    expect(phone()).toHaveAttribute("autocomplete", "tel");
    expect(phone()).toHaveAttribute("inputmode", "tel");
    expect(phone()).toHaveAttribute("dir", "ltr");
    expect(phone()).toBeRequired();
    expect(phone()).not.toHaveAttribute("aria-invalid");
    expect(phone().closest("form")).toHaveAttribute("novalidate");
    expect(
      screen.getByText(/^We’ll message this number on WhatsApp to carry on this chat\./),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Privacy policy" })).toHaveAttribute(
      "href",
      "/privacy",
    );
    expect(screen.getByRole("button", { name: "Not now" })).toHaveAttribute("type", "button");
    expect(submit()).toHaveAttribute("type", "submit");
    // The form takes the message field's place.
    expect(screen.queryByRole("textbox", { name: "Your message" })).toBeNull();
    expect(carryOn()).toBeNull();
  });

  it("hands the chat over: the form closes and the note says who will write", async () => {
    const { gate, release } = deferred();
    server.handoff = () => gate.then(handOver);
    await openForm();
    fireEvent.change(phone(), { target: { value: "054 375 5150" } });
    fireEvent.click(submit());
    await settle();
    expect(submit()).toBeDisabled();
    expect(posts("/api/chat/handoff")[0]!.body).toEqual({ id: "chat-1", phone: "054 375 5150" });

    await release();
    expect(screen.queryByRole("textbox", { name: "Your mobile number" })).toBeNull();
    expect(carryOn()).toBeNull();
    expect(field()).toBeInTheDocument();
    expect(
      within(log()).getByText("Sara will message you on WhatsApp. You can keep writing here too."),
    ).toBeInTheDocument();
  });

  it("marks a number that is not a UAE mobile, and says why", async () => {
    server.handoff = () => ({ status: 400, json: { error: "phone" } });
    await openForm();
    fireEvent.change(phone(), { target: { value: "12" } });
    fireEvent.click(submit());
    await settle();
    expect(phone()).toHaveAttribute("aria-invalid", "true");
    expect(phone()).toHaveAccessibleDescription("Enter a UAE mobile number, like 054 375 5150.");
    expect(within(screen.getByRole("alert")).queryByRole("link")).toBeNull();
    expect(submit()).toBeEnabled();
  });

  it.each<[string, Answer, string]>([
    [
      "too many numbers",
      { status: 429, json: { error: "rate" } },
      "Several numbers in a short time. Try again later, or use the WhatsApp link.",
    ],
    ["no network", "offline", "That didn’t go through. Try again, or use the WhatsApp link."],
  ])(
    "after %s, says so with the WhatsApp link, and the number is not blamed",
    async (_what, answer, text) => {
      server.handoff = () => answer;
      await openForm();
      fireEvent.change(phone(), { target: { value: "054 375 5150" } });
      fireEvent.click(submit());
      await settle();
      expect(phone()).not.toHaveAttribute("aria-invalid");
      expect(phone()).toHaveAccessibleDescription(new RegExp(`^${text}`));
      expect(
        within(screen.getByRole("alert")).getByRole("link", {
          name: "WhatsApp (opens in a new tab)",
        }),
      ).toBeVisible();
    },
  );

  it("puts the message field back on Not now, and forgets the problem", async () => {
    server.handoff = () => ({ status: 400, json: { error: "phone" } });
    await openForm();
    fireEvent.click(submit());
    await settle();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(field()).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(carryOn()!);
    expect(phone()).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

// BUG: focus goes to the textarea on opening, and nowhere when it cannot take
// it. The launcher is gone by then, so focus falls to <body>.
describe("ChatBox, focus when the message field cannot take it", () => {
  it("out of hours with no recent reply, opening puts focus inside the dialog", async () => {
    jest.setSystemTime(EVENING);
    resume(staff("s1", "Hi there", 40 * MINUTE));
    await mount();
    await openBox();
    expect(dialog()).toContainElement(document.activeElement as HTMLElement);
  });

  it("reopened with the hand-off form up, focus goes inside the dialog", async () => {
    resume(staff("s1", "Hi there", MINUTE));
    await mount();
    await openBox();
    fireEvent.click(carryOn()!);
    fireEvent.keyDown(document, { key: "Escape" });
    await openBox();
    expect(dialog()).toContainElement(document.activeElement as HTMLElement);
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
    expect(requests.some((r) => r.url === "/api/chat?id=chat-1")).toBe(true);
    expect(carryOn()).toBeInTheDocument();
    await wait(1000);
    await write("Again");
    expect(posts()[1]!.body).toMatchObject({ id: "chat-1" });

    server.poll = { status: 404 };
    await wait(OPEN_POLL_MS);
    expect(carryOn()).toBeNull();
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
    expect(tickOf("Are you there?")).toBe("Not sent");
    await wait(OPEN_POLL_MS * 2);
    expect(tickOf("Are you there?")).toBe("Not sent");
    expect(tickOf("Hi")).toBe("Sent");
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
    expect(tickOf("Are you there?")).toBe("Sent");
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
  });
});
