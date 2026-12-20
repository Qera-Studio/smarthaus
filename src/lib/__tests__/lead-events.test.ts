import {
  aiAskPress,
  isWhatsAppPress,
  trackAiAsk,
  trackLead,
  trackVisitStep,
  trackWhatsApp,
  type LeadSource,
} from "../lead-events";

/**
 * The lead events (2.1.0): what Clarity and GA4 are told when a lead is sent
 * or a WhatsApp link pressed. Whether either tool runs at all is the consent
 * mechanism's (clarity.test.ts, ga4.test.ts); this pins what is said when one
 * does, and that nothing breaks when neither does.
 */

const clarity = jest.fn();
const gtag = jest.fn();

function withTools() {
  window.clarity = clarity;
  window.gtag = gtag;
}

beforeEach(() => {
  clarity.mockReset();
  gtag.mockReset();
});

afterEach(() => {
  delete window.clarity;
  delete window.gtag;
});

describe("trackLead", () => {
  it.each<LeadSource>(["contact_form", "home_form", "hero_email", "visit_form"])(
    "tells Clarity a lead was sent from %s, tagging the session with the form",
    (source) => {
      withTools();
      trackLead(source);
      expect(clarity.mock.calls).toEqual([
        ["set", "lead_source", source],
        ["event", "lead_sent"],
      ]);
    },
  );

  it("tells GA4 in its own recommended event, so it can be marked a key event", () => {
    withTools();
    trackLead("contact_form");
    expect(gtag.mock.calls).toEqual([["event", "generate_lead", { lead_source: "contact_form" }]]);
  });

  it("says nothing about what was typed: every argument is one of a fixed few", () => {
    withTools();
    trackLead("hero_email");
    const said = [...clarity.mock.calls, ...gtag.mock.calls]
      .flat()
      .flatMap((value) => (typeof value === "object" ? Object.values(value as object) : [value]));
    expect(new Set(said)).toEqual(
      new Set(["set", "lead_source", "hero_email", "event", "lead_sent", "generate_lead"]),
    );
  });

  it("does nothing, and throws nothing, when neither tool is loaded", () => {
    expect(() => trackLead("contact_form")).not.toThrow();
    expect(clarity).not.toHaveBeenCalled();
    expect(gtag).not.toHaveBeenCalled();
  });

  it("tells whichever one is loaded: Clarity runs without cookies before a choice, GA4 never does", () => {
    window.clarity = clarity;
    trackLead("home_form");
    expect(clarity).toHaveBeenCalledWith("event", "lead_sent");
    expect(gtag).not.toHaveBeenCalled();
  });
});

describe("trackVisitStep", () => {
  it("names the step in the event, so a funnel can be made of them", () => {
    withTools();
    trackVisitStep(2);
    trackVisitStep(4);
    expect(clarity.mock.calls).toEqual([
      ["event", "visit_step_2"],
      ["event", "visit_step_4"],
    ]);
    expect(gtag.mock.calls).toEqual([
      ["event", "visit_step_2"],
      ["event", "visit_step_4"],
    ]);
  });

  it("is not a lead: nothing has been sent yet", () => {
    withTools();
    trackVisitStep(3);
    const said = JSON.stringify([clarity.mock.calls, gtag.mock.calls]);
    expect(said).not.toMatch(/lead/);
  });

  it("does nothing, and throws nothing, when neither tool is loaded", () => {
    expect(() => trackVisitStep(2)).not.toThrow();
  });
});

describe("trackWhatsApp", () => {
  it("is an event of its own in both tools, not a lead: the enquiry happens off the site", () => {
    withTools();
    trackWhatsApp();
    expect(clarity.mock.calls).toEqual([["event", "whatsapp_click"]]);
    expect(gtag.mock.calls).toEqual([["event", "whatsapp_click"]]);
  });

  it("does nothing, and throws nothing, when neither tool is loaded", () => {
    expect(() => trackWhatsApp()).not.toThrow();
  });
});

describe("isWhatsAppPress", () => {
  const SVG = "http://www.w3.org/2000/svg";

  /** A link as the site draws one: an icon and its words inside a span. */
  function link(href: string) {
    const a = document.createElement("a");
    a.href = href;
    const span = document.createElement("span");
    const svg = document.createElementNS(SVG, "svg");
    svg.append(document.createElementNS(SVG, "path"));
    span.append(svg, "Message us");
    a.append(span);
    document.body.append(a);
    return a;
  }

  afterEach(() => document.body.replaceChildren());

  it("knows a press on the link itself", () => {
    expect(isWhatsAppPress(link("https://wa.me/971501234567"))).toBe(true);
  });

  it("knows a press on its text or its icon, where a press usually lands", () => {
    const a = link("https://wa.me/971501234567?text=Hi");
    expect(isWhatsAppPress(a.querySelector("span"))).toBe(true);
    expect(isWhatsAppPress(a.querySelector("path"))).toBe(true);
  });

  it("ignores every other link, a press on nothing, and what is not an element", () => {
    expect(isWhatsAppPress(link("https://smarthaus.ae/contact"))).toBe(false);
    expect(isWhatsAppPress(link("https://example.com/?u=https://wa.me/1"))).toBe(false);
    expect(isWhatsAppPress(document.body)).toBe(false);
    expect(isWhatsAppPress(null)).toBe(false);
    expect(isWhatsAppPress(document.createTextNode("wa.me"))).toBe(false);
    expect(isWhatsAppPress(window)).toBe(false);
  });
});

describe("trackAiAsk", () => {
  it("tags the session with the assistant in Clarity, then counts the press", () => {
    withTools();
    trackAiAsk("perplexity");
    expect(clarity.mock.calls).toEqual([
      ["set", "ai_assistant", "perplexity"],
      ["event", "ai_ask_click"],
    ]);
  });

  it("is one event in GA4, naming the assistant", () => {
    withTools();
    trackAiAsk("claude");
    expect(gtag.mock.calls).toEqual([["event", "ai_ask_click", { assistant: "claude" }]]);
  });

  it("does nothing, and throws nothing, when neither tool is loaded", () => {
    expect(() => trackAiAsk("chatgpt")).not.toThrow();
  });
});

describe("aiAskPress", () => {
  afterEach(() => document.body.replaceChildren());

  /** An Ask your AI link as the footer draws one: its icon inside. */
  function link(id: string | null) {
    const a = document.createElement("a");
    a.href = "https://chatgpt.com/?q=x";
    if (id !== null) a.dataset.aiAsk = id;
    const img = document.createElement("img");
    a.append(img);
    document.body.append(a);
    return a;
  }

  it("names the assistant of a press on the link or its icon", () => {
    const a = link("chatgpt");
    expect(aiAskPress(a)).toBe("chatgpt");
    expect(aiAskPress(a.querySelector("img"))).toBe("chatgpt");
  });

  it("is null for any other link, even one to an assistant, and for what is not an element", () => {
    expect(aiAskPress(link(null))).toBeNull();
    expect(aiAskPress(document.body)).toBeNull();
    expect(aiAskPress(null)).toBeNull();
    expect(aiAskPress(window)).toBeNull();
  });
});
