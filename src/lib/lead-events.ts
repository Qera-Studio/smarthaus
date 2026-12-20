/**
 * Leads, as events in whichever of Clarity and GA4 the visitor's choice has
 * running (2.1.0). Clarity's dashboard of 2026-12-05 showed page views and
 * nothing else: no tool was told a lead was sent, so how many visitors became
 * one, and from where, had no answer.
 *
 * Each call does nothing when its tool is not loaded, and after a decline
 * Clarity is stopped and GA4 disabled (clarity.ts, ga4.ts), so neither sends.
 * Only that it happened and from which form: never what was typed.
 */

/** The contact page's form, the homepage's short one, the hero's email field, the site-visit form, or a chat's first message. */
export type LeadSource = "contact_form" | "home_form" | "hero_email" | "visit_form" | "chat";

/** A form's lead was sent. `generate_lead` is GA4's own name, so it can be a key event. */
export function trackLead(source: LeadSource) {
  window.clarity?.("set", "lead_source", source);
  window.clarity?.("event", "lead_sent");
  window.gtag?.("event", "generate_lead", { lead_source: source });
}

/**
 * A step of the site-visit form, the first time it is shown. Opening /visit is
 * the first, so only the later ones are told; sending it is trackLead's. The
 * number is in the name, since a Clarity funnel is made of pages and events.
 */
export function trackVisitStep(step: number) {
  window.clarity?.("event", `visit_step_${step}`);
  window.gtag?.("event", `visit_step_${step}`);
}

/** A press on a WhatsApp link: the conversation goes on off the site. */
export function trackWhatsApp() {
  window.clarity?.("event", "whatsapp_click");
  window.gtag?.("event", "whatsapp_click");
}

/** Whether a press landed on a WhatsApp link, or on anything inside one. */
export function isWhatsAppPress(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('a[href^="https://wa.me/"]') !== null;
}

/**
 * A press on one of the footer's "Ask your AI" links (Footer/ask-ai.ts): which
 * assistant, so it shows whether anyone uses the block and which they pick.
 */
export function trackAiAsk(assistant: string) {
  window.clarity?.("set", "ai_assistant", assistant);
  window.clarity?.("event", "ai_ask_click");
  window.gtag?.("event", "ai_ask_click", { assistant });
}

/** The assistant a press landed on, by its link's `data-ai-ask`, or null. */
export function aiAskPress(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  return target.closest("a[data-ai-ask]")?.getAttribute("data-ai-ask") ?? null;
}
