# The chat box

A visitor writes in the box on the site. The site sends each message from the
**Smarthaus chat number** to the on-duty staff member's own WhatsApp. They
reply by swiping the message, and the reply appears in the box. The visitor
sees the staff member's alias, never their name or number. Decided by
Shivanshu on 2026-11-27 and 2026-12-12 (`docs/updates/2.1.0.md`, "A live chat
box in business hours").

```
visitor's box ──POST /api/chat──▶ site ──Meta Cloud API──▶ staff member's WhatsApp
visitor's box ◀─GET /api/chat── site ◀──webhook /api/whatsapp── staff swipe-reply, ticks
```

Code: `src/components/ChatBox/`, `src/lib/chat.ts`, `src/lib/whatsapp.ts`,
`src/lib/chat-store.ts`, `src/app/api/chat/`, `src/app/api/whatsapp/`.

While any setting below is missing, the site shows the WhatsApp button at
every hour and the chat endpoints answer 404. That is the off switch too:
remove `CHAT_ALIAS` and redeploy.

## Turning it on

1. **A number that is not on WhatsApp.** A new SIM, or a landline that can
   take a code by voice call. It becomes the chat number and cannot be used
   in the WhatsApp app at the same time.
2. **Meta Business verification** for Maple Technologies Security Systems LLC
   (business.facebook.com, Security Centre), with the trade licence. Can take
   days.
3. **A WhatsApp Business Account** with the chat number, display name
   "Smarthaus" (Meta reviews the name).
4. **An app** at developers.facebook.com, type Business, with the WhatsApp
   product. A **System User** with a permanent token holding
   `whatsapp_business_messaging` and `whatsapp_business_management`.
5. **Two templates**, category Utility:

   | Name           | Language | Body                                                                                                                       | Sample values                                                                    |
   | -------------- | -------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
   | `website_chat` | English  | New website chat message ({{1}}): {{2}} Swipe this message to reply.                                                       | `#3F2A · new chat on smarthaus.ae/pricing`, `Do you install in Arabian Ranches?` |
   | `chat_handoff` | English  | Hi, this is {{1}} from Smarthaus. You asked to carry on your smarthaus.ae chat on WhatsApp. Reply here and we'll continue. | `Sara`                                                                           |
   | `chat_handoff` | Arabic   | مرحبًا، معك {{1}} من Smarthaus. طلبت متابعة محادثتك على smarthaus.ae عبر واتساب. ردّ هنا وسنكمل.                             | `سارة`                                                                           |

   `website_chat` reaches the staff member when they have not written to the
   chat number in the last 24 hours. Inside those 24 hours, messages go as
   plain text.

6. **The webhook** in the app's WhatsApp settings: callback URL
   `https://smarthaus.ae/api/whatsapp`, verify token = `WHATSAPP_VERIFY_TOKEN`
   below (any long random string), and subscribe to the `messages` field.
7. **Upstash Redis** from the Vercel Marketplace (Storage, Upstash, Redis).
   It sets `KV_REST_API_URL` and `KV_REST_API_TOKEN` for the project. It holds
   chats in progress only, for seven days.
8. **The project's environment variables** on Vercel, Production and Preview:

   | Name                       | What                                                              |
   | -------------------------- | ----------------------------------------------------------------- |
   | `WHATSAPP_TOKEN`           | The System User's token                                           |
   | `WHATSAPP_PHONE_NUMBER_ID` | The chat number's id (WhatsApp, API Setup), not the number itself |
   | `WHATSAPP_APP_SECRET`      | The app's secret (App settings, Basic): checks Meta's signature   |
   | `WHATSAPP_VERIFY_TOKEN`    | The string from step 6                                            |
   | `CHAT_STAFF_NUMBER`        | The on-duty staff member's WhatsApp, digits only: `9715…`         |
   | `CHAT_ALIAS`               | The name the visitor sees, for example `Sara`                     |
   | `CHAT_ALIAS_AR`            | The same name in Arabic, for example `سارة` (optional)            |

   Then redeploy: the pages read the alias when they are built. Check the
   variables by name only (`vercel env ls`); never print a value.

## For the staff member

- Save the chat number as a contact, and keep read receipts on: they turn
  the visitor's ticks blue.
- Each message arrives starting `#3F2A`, the chat's reference. The first
  names the page the visitor was on.
- **Swipe the message and reply**: the reply goes to that visitor. A reply
  without a swipe goes to the chat that wrote last, but only while no other
  chat has written in the last 30 minutes. With two chats open, an unswiped
  reply reaches nobody and you get "Two chats are open, so this reached
  nobody. Swipe the message you are answering and send it again."
- Text only. A photo or voice note gets "Only text reaches the website chat."
- When a visitor gives their number, you get "#3F2A · asked to carry on in
  WhatsApp, +971…". The chat number writes to them as your alias. Their
  answer arrives as a chat of its own, "#7C10 · on WhatsApp, +971…, number
  given in #3F2A, not verified": swipe that one to reply on their WhatsApp.
  Replies to `#3F2A` stay in the box on the site. The two are kept apart, and
  marked not verified, because anyone can type any number: before going on
  from what was said in `#3F2A`, check it is the same person. If more than
  one chat gave the number, all of them are named.
- Anyone who writes to the chat number directly arrives the same way, marked
  "on WhatsApp".
- Out of hours the box is hidden, but a chat you answered in the last 30
  minutes can go on.

## When something goes wrong

| What                          | Where to look                                                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| No chat box in business hours | A variable missing, or Upstash missing on a deployment. The WhatsApp button shows instead, by design                   |
| The visitor sees "Not sent"   | Vercel logs, `[chat] relay to staff failed`: a template not approved, an expired token, or the number's quality rating |
| Ticks stay at one             | The webhook is not subscribed to `messages`, or `WHATSAPP_APP_SECRET` is wrong (the webhook answers 401)               |
| Replies never reach the box   | The reply came from a number other than `CHAT_STAFF_NUMBER`, or the webhook is down                                    |
| A hand-off fails              | `[chat] hand-off failed`: usually the `chat_handoff` template in that language is not approved                         |

## Still to decide

- How long a chat is kept: seven days in the store for now (`TTL` in
  `src/lib/chat.ts`).
- The transcript to the leads mailbox after an hour of silence (the system of
  record, 2026-11-27): not built yet.
- Public holidays: the hours field has none, so they count as open.
- The privacy policy: Meta (WhatsApp Business Platform) and Upstash as
  processors, the chat's id kept in the browser, and how long chats are kept.
  Published before the box is mounted; the accuracy gate checks.
