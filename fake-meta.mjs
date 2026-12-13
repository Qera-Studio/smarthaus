// DEMO ONLY, never part of the site. Stands in for Meta's WhatsApp Cloud API:
// takes the site's sends on POST /v24.0/:id/messages, and posts signed
// webhooks back to the site for delivered and read ticks and for replies.
// Serves the "phones" at / : what the staff member, and any visitor who
// carried on in WhatsApp, would see on WhatsApp.
import http from "node:http";
import { createHmac, randomUUID } from "node:crypto";

const APP = process.env.APP ?? "http://127.0.0.1:3124";
const SECRET = process.env.SECRET;
if (!SECRET) throw new Error("Set SECRET to the site's WHATSAPP_APP_SECRET for this demo.");
const STAFF = process.env.STAFF ?? "971500000001";
const BUSINESS = "971500000000";
const PORT = Number(process.env.PORT ?? 3299);

const TEMPLATES = {
  website_chat: {
    en: (p) => `New website message (${p[0]})\n\n\n${p[1]}\n\n\nReply here to answer.`,
  },
  website_chat_translated: {
    en: (p) =>
      `New website message (${p[0]})\n\n\nOriginal text:\n${p[1]}\n\nTranslated text:\n${p[2]}\n\n\nReply here to answer.`,
  },
  chat_handoff: {
    en: (p) =>
      `Hi, this is ${p[0]} from Smarthaus. You asked to carry on your smarthaus.ae chat on WhatsApp. Reply here and we'll continue. Didn't ask? Ignore this message.`,
    ar: (p) =>
      `مرحبًا، معك ${p[0]} من Smarthaus. طلبت متابعة محادثتك على smarthaus.ae عبر واتساب. ردّ هنا وسنكمل. لم تطلب ذلك؟ تجاهل هذه الرسالة.`,
  },
};

/** Every message either way: out = sent by the business number, in = sent to it. */
const log = [];
let n = 0;

async function webhook(value) {
  const body = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [
      {
        id: "demo",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: { phone_number_id: "demo" },
              ...value,
            },
          },
        ],
      },
    ],
  });
  const sig = `sha256=${createHmac("sha256", SECRET).update(body).digest("hex")}`;
  try {
    const res = await fetch(`${APP}/api/whatsapp`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-hub-signature-256": sig },
      body,
    });
    if (!res.ok) console.error(`[fake-meta] the site's webhook answered ${res.status}`);
  } catch (error) {
    console.error("[fake-meta] could not reach the site's webhook", error.message);
  }
}

function tick(m, status) {
  m.status = status;
  return webhook({
    statuses: [
      { id: m.id, status, timestamp: String(Math.floor(Date.now() / 1000)), recipient_id: m.to },
    ],
  });
}

const json = (res, code, value) => {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(value));
};
const read = (req) =>
  new Promise((resolve) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => resolve(raw ? JSON.parse(raw) : {}));
  });

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    if (req.method === "POST" && /^\/v\d+\.\d+\/[^/]+\/messages$/.test(url.pathname)) {
      const body = await read(req);
      const t = body.template;
      const text =
        body.type === "text"
          ? body.text.body
          : (
              TEMPLATES[t.name]?.[t.language.code] ??
              TEMPLATES[t.name]?.en ??
              ((p) => p.join(" · "))
            )(t.components[0].parameters.map((p) => p.text));
      const m = {
        id: `wamid.demo.${++n}`,
        dir: "out",
        to: body.to,
        text,
        template: t?.name ?? null,
        replyTo: body.context?.message_id ?? null,
        at: Date.now(),
        status: "sent",
      };
      log.push(m);
      setTimeout(() => tick(m, "delivered"), 700);
      return json(res, 200, {
        messaging_product: "whatsapp",
        contacts: [{ input: body.to, wa_id: body.to }],
        messages: [{ id: m.id }],
      });
    }
    if (req.method === "GET" && url.pathname === "/state")
      return json(res, 200, { staff: STAFF, log });
    if (req.method === "POST" && url.pathname === "/seen") {
      // The phone is in someone's hand: what it has been sent is now read.
      const { phone } = await read(req);
      for (const m of log)
        if (m.dir === "out" && m.to === phone && m.status === "delivered") await tick(m, "read");
      return json(res, 200, { ok: true });
    }
    if (req.method === "POST" && url.pathname === "/send") {
      const { from, text, replyTo } = await read(req);
      const m = {
        id: `wamid.in.${randomUUID()}`,
        dir: "in",
        from,
        text,
        replyTo: replyTo ?? null,
        at: Date.now(),
      };
      log.push(m);
      await webhook({
        contacts: [{ wa_id: from, profile: { name: from === STAFF ? "Staff" : "Visitor" } }],
        messages: [
          {
            from,
            id: m.id,
            timestamp: String(Math.floor(Date.now() / 1000)),
            type: "text",
            text: { body: text },
            ...(replyTo ? { context: { from: BUSINESS, id: replyTo } } : {}),
          },
        ],
      });
      return json(res, 200, { ok: true });
    }
    if (req.method === "GET" && url.pathname === "/") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(PAGE);
    }
    res.writeHead(404).end();
  })
  .listen(PORT, "127.0.0.1", () => console.log(`[fake-meta] phones at http://127.0.0.1:${PORT}`));

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Demo phones</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  body{margin:0;font:15px/1.4 system-ui,sans-serif;background:#f2efe9;color:#14110f}
  header{padding:16px 24px;background:#14110f;color:#f7f4ef}
  header h1{margin:0 0 4px;font-size:18px} header p{margin:0;opacity:.8;font-size:13px}
  main{display:flex;gap:24px;padding:24px;align-items:flex-start;flex-wrap:wrap}
  .phone{width:380px;background:#efe7dd;border:8px solid #14110f;border-radius:28px;overflow:hidden;display:flex;flex-direction:column;height:640px}
  .top{background:#075e54;color:#fff;padding:12px 16px}
  .top b{display:block} .top small{opacity:.8}
  .log{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:6px}
  .b{max-width:85%;padding:6px 9px;border-radius:8px;white-space:pre-wrap;word-wrap:break-word;box-shadow:0 1px 1px #0002}
  .b.recv{align-self:flex-start;background:#fff} .b.mine{align-self:flex-end;background:#d9fdd3}
  .b .meta{display:flex;gap:8px;justify-content:flex-end;align-items:center;font-size:11px;color:#667781;margin-top:2px}
  .b button{border:0;background:none;color:#027eb5;cursor:pointer;font-size:12px;padding:0}
  .quote{border-left:3px solid #06cf9c;background:#0000000d;padding:3px 6px;margin-bottom:4px;font-size:12px;color:#54656f;border-radius:4px}
  .compose{background:#f0f2f5;padding:8px;display:flex;flex-direction:column;gap:6px}
  .compose .reply{font-size:12px;background:#fff;border-left:3px solid #06cf9c;padding:4px 8px;display:none;justify-content:space-between;gap:8px}
  .compose .reply.on{display:flex}
  .row{display:flex;gap:6px} .row input{flex:1;padding:9px 12px;border-radius:20px;border:0;font:inherit}
  .row button{border:0;border-radius:20px;background:#00a884;color:#fff;padding:0 14px;font:inherit;cursor:pointer}
  .empty{color:#667781;text-align:center;margin:auto;font-size:13px;padding:24px}
</style></head><body>
<header><h1>Demo phones: what WhatsApp would show</h1>
<p>Stands in for Meta. Messages here are read (the visitor's ticks turn) while this tab is focused. Press "Reply" on a message to swipe-reply to it; a plain reply goes to the chat you last answered while no other chat has written since. A new chat, or a switch to another, needs "Reply" the first time.</p></header>
<main id="phones"></main>
<script>
const STATE = { staff: "", log: [], replyTo: {}, drafts: {} };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const time = (at) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
async function post(path, body) { await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); }

function phones() {
  const nums = [STATE.staff];
  for (const m of STATE.log) { const p = m.dir === "out" ? m.to : m.from; if (!nums.includes(p)) nums.push(p); }
  return nums;
}

function render() {
  const root = document.getElementById("phones");
  for (const phone of phones()) {
    let box = document.getElementById("p" + phone);
    if (!box) {
      box = el("section", "phone"); box.id = "p" + phone;
      const top = el("div", "top");
      top.append(el("b", null, "Smarthaus chat number"), el("small", null, (phone === STATE.staff ? "Staff member's WhatsApp, +" : "Visitor's WhatsApp, +") + phone));
      const log = el("div", "log"); log.dataset.role = "log";
      const compose = el("div", "compose");
      const reply = el("div", "reply"); const rtext = el("span"); const cancel = el("button", null, "✕");
      cancel.type = "button"; cancel.onclick = () => { delete STATE.replyTo[phone]; render(); };
      reply.append(rtext, cancel);
      const form = el("form", "row"); const input = el("input"); input.placeholder = "Message"; input.autocomplete = "off";
      const send = el("button", null, "Send"); form.append(input, send);
      form.onsubmit = async (e) => {
        e.preventDefault(); const text = input.value.trim(); if (!text) return;
        input.value = ""; const replyTo = STATE.replyTo[phone]; delete STATE.replyTo[phone];
        await post("/send", { from: phone, text, replyTo }); refresh();
      };
      compose.append(reply, form); box.append(top, log, compose); root.append(box);
    }
    const log = box.querySelector("[data-role=log]");
    const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    log.replaceChildren();
    const mine = STATE.log.filter((m) => (m.dir === "out" ? m.to : m.from) === phone);
    if (!mine.length) log.append(el("p", "empty", "Nothing yet."));
    for (const m of mine) {
      const b = el("div", "b " + (m.dir === "out" ? "recv" : "mine"));
      if (m.replyTo) { const q = STATE.log.find((x) => x.id === m.replyTo); b.append(el("div", "quote", q ? q.text.slice(0, 90) : "a message")); }
      b.append(el("div", null, m.text));
      const meta = el("div", "meta");
      if (m.dir === "out") { const r = el("button", null, "↩ Reply"); r.type = "button"; r.onclick = () => { STATE.replyTo[phone] = m.id; render(); box.querySelector("input").focus(); }; meta.append(r); }
      meta.append(el("span", null, time(m.at)));
      b.append(meta); log.append(b);
    }
    if (atBottom) log.scrollTop = log.scrollHeight;
    const reply = box.querySelector(".reply"); const target = STATE.log.find((x) => x.id === STATE.replyTo[phone]);
    reply.classList.toggle("on", Boolean(target));
    reply.firstChild.textContent = target ? "Replying to: " + target.text.slice(0, 80) : "";
  }
}

async function refresh() {
  const s = await (await fetch("/state")).json();
  STATE.staff = s.staff; STATE.log = s.log; render();
  if (document.hasFocus()) for (const phone of phones()) await post("/seen", { phone });
}
setInterval(refresh, 1000); refresh();
</script></body></html>`;
