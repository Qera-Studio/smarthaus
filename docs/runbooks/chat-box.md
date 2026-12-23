# The chat box

A visitor writes in the box on the site. The site sends each message from the
**Smarthaus chat number** to the on-duty staff member's own WhatsApp. They
reply by swiping the message, and the reply appears in the box. The visitor
sees the staff member's alias, never their name or number. Decided by
Shivanshu on 2026-11-27 and 2026-12-12 (`docs/updates/2.1.0.md`, "A live chat
box in business hours"), and redesigned on 2026-12-12: open at every hour,
with an introduction, popular questions, page cards and a way to WhatsApp.

What the visitor sees:

- **The launcher**: the alias, a dot, "Sara is online" in hours or "Sara is
  away" out of them, and a dot for a reply not yet seen.
- **First open**: who answers and until when, in Dubai's time, and four
  popular questions to tap. No name, number or email is asked for.
- **A conversation**: each message's status in words, "Sent · 11:02" or
  "Seen by Sara · 11:09" (the time on the staff phone's read receipt, or of
  the reply that answered it), "Not sent · Tap to retry". A reply that names a
  page on the site, `smarthaus.ae/packages` for example, gets a card that
  opens it. Under Sara's first reply: two quick replies, and once, "Sara's
  replies only show on this page" with **Move to WhatsApp**, which opens the
  visitor's own WhatsApp to the chat number with "continuing from the
  Smarthaus website chat (ref 3F2A)" and their last question.
- **Out of hours**: when Sara is back, and the box still takes the question.
  Under it, an optional form, "Want the reply after you close this page?",
  takes a UAE WhatsApp number or an email. "No thanks" leaves the reply on
  the site.
- **In Arabic**: the visitor writes as they like, and Sara's replies come back
  in Arabic, each run of them marked "مترجمة آليًا من الإنجليزية"
  (machine-translated from English). See "Arabic translation" below.

```
visitor's box ──POST /api/chat──▶ site ──Meta Cloud API──▶ staff member's WhatsApp
visitor's box ◀─GET /api/chat── site ◀──webhook /api/whatsapp── staff swipe-reply, ticks
```

Code: `src/components/ChatBox/`, `src/lib/chat.ts`, `src/lib/whatsapp.ts`,
`src/lib/chat-store.ts`, `src/lib/translate.ts`, `src/app/api/chat/`,
`src/app/api/whatsapp/`.

While any setting below is missing, the site shows the WhatsApp button at
every hour and the chat endpoints answer 404. That is the off switch too:
`pnpm exec wrangler secret delete CHAT_ALIAS`, live at once, and the
alias out of the deploy's build (step 8).

## Turning it on

1. **A number that is not on WhatsApp.** A new SIM, or a landline that can
   take a code by voice call. It becomes the chat number and cannot be used
   in the WhatsApp app at the same time. Not the number on the site today:
   a number already on WhatsApp must be deleted from WhatsApp before it can
   be registered, and Meta offers a number in the Business app and on the
   Cloud API at once ("coexistence") only through a Solution Partner or Tech
   Provider (Meta, "Phone numbers" and "Onboard WhatsApp Business app
   users", read 2026-12-12). Keep a SIM topped up, so the number is never
   recycled.
2. **Meta Business verification** for Maple Technologies Security Systems LLC
   (business.facebook.com, Security Centre), with the trade licence. Can take
   days. Not needed to start: an unverified business portfolio can register
   two numbers and write to 250 people a day outside a reply window, far
   above what the chat sends. Verification raises those to 20 numbers and
   2,000 people (Meta, "Phone numbers" and "Messaging limits", read
   2026-12-12).
3. **A WhatsApp Business Account** with the chat number, display name
   "Smarthaus" (Meta reviews the name). Local storage is on (Decided): Meta
   keeps messages at rest in the UAE only if it is set to `AE` before the
   number is registered. After the code by SMS or call verifies the number,
   set the number's `storage_configuration` (status
   `IN_COUNTRY_STORAGE_ENABLED`, `data_localization_region` `AE`), then
   register it with a six-digit two-step PIN, kept somewhere safe: moving or
   deleting the number needs it. The register call no longer takes the
   region itself. Messages in use can still be processed outside the UAE for
   up to 60 minutes (Meta, "Local storage" and "Registration", read
   2026-12-12). And **a payment method** in WhatsApp Manager: Meta charges
   per delivered message, by the recipient's country, for every template and,
   from 1 October 2026, for service messages past each number's first 1,000
   a month. Without one, service messages past those 1,000 are not delivered
   (Meta, "Pricing", read 2026-12-12).
4. **An app** at developers.facebook.com, type Business, with the WhatsApp
   product, switched to **Live** (App settings, Basic, with
   `https://smarthaus.ae/privacy` as its privacy policy): Meta does not send
   some webhooks to an app in Development mode (Meta, "Webhooks", read
   2026-12-12). A **System User** with a permanent token holding
   `whatsapp_business_messaging` only: the templates and the webhook are set
   up by a person in Meta's dashboards, so the site never needs
   `whatsapp_business_management`, and a leaked token can send messages but
   change nothing.
5. **Three templates**, category Utility:

   | Name                      | Language | Body                                                                                                                                                                            | Sample values                                                                            |
   | ------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
   | `website_chat`            | English  | New website message ({{1}}), two empty lines, {{2}}, two empty lines, Reply here to answer.                                                                                     | `smarthaus.ae/pricing`, `Do you install in Arabian Ranches?`                             |
   | `website_chat_translated` | English  | New website message ({{1}}), two empty lines, "Original text:", a new line, {{2}}, an empty line, "Translated text:", a new line, {{3}}, two empty lines, Reply here to answer. | `smarthaus.ae/ar`, `هل تركبون في المرابع العربية؟`, `Do you install in Arabian Ranches?` |
   | `chat_handoff`            | English  | Hi, this is {{1}} from Smarthaus. You asked to carry on your smarthaus.ae chat on WhatsApp. Reply here and we'll continue. Didn't ask? Ignore this message.                     | `Sara`                                                                                   |
   | `chat_handoff`            | Arabic   | مرحبًا، معك {{1}} من Smarthaus. طلبت متابعة محادثتك على smarthaus.ae عبر واتساب. ردّ هنا وسنكمل. لم تطلب ذلك؟ تجاهل هذه الرسالة.                                                  | `سارة`                                                                                   |

   `website_chat` reaches the staff member when they have not written to the
   chat number in the last 24 hours. Inside those 24 hours, messages go as
   plain text: the same first line, two empty lines, the message, and nothing
   under it. The template needs its last line because Meta refuses a template
   that ends on a parameter (Template review, "Parameter formatting").
   `website_chat_translated` is the same for a message Claude translated
   (step 9). Long messages are cut, ending in "…", to fit Meta's limits:
   `website_chat` at 800 characters, `website_chat_translated` at 400 for the
   original and 400 for the English (a template's body must fit 1024), and
   plain text at 1,900 for each (a text must fit 4,096). The box allows 800,
   but someone writing to the chat number on WhatsApp can send 4,096.

6. **The webhook** in the app's WhatsApp settings: callback URL
   `https://smarthaus.ae/api/whatsapp`, verify token = `WHATSAPP_VERIFY_TOKEN`
   below (any long random string), and subscribe to the `messages` field.
7. **Upstash Redis**, a database of its own at console.upstash.com (Redis,
   the region nearest the UAE). Its REST URL and token are `KV_REST_API_URL`
   and `KV_REST_API_TOKEN`. It holds chats in progress only, for seven days.
8. **The Worker's secrets**, from this Mac, each piped into
   `pnpm exec wrangler secret put` as in `docs/runbooks/deploy-and-rollback.md`
   (step 4), so no value is printed: the two from step 7 and those below. A
   secret cannot be read back, and each is live at once.

   | Name                       | What                                                              |
   | -------------------------- | ----------------------------------------------------------------- |
   | `WHATSAPP_TOKEN`           | The System User's token                                           |
   | `WHATSAPP_PHONE_NUMBER_ID` | The chat number's id (WhatsApp, API Setup), not the number itself |
   | `WHATSAPP_APP_SECRET`      | The app's secret (App settings, Basic): checks Meta's signature   |
   | `WHATSAPP_VERIFY_TOKEN`    | The string from step 6                                            |
   | `CHAT_STAFF_NUMBER`        | The on-duty staff member's WhatsApp, digits only: `9715…`         |
   | `CHAT_ALIAS`               | The name the visitor sees, for example `Sara`                     |
   | `CHAT_ALIAS_AR`            | The same name in Arabic, for example `سارة` (optional)            |
   | `ANTHROPIC_API_KEY`        | The translator's key, step 9 (optional)                           |

   **The build must have them too.** The layout decides when a page is built
   whether it shows the box (`chatFromEnv()`), and the deploy's build
   (`.github/workflows/deploy.yml`) is given none of these, so every page
   keeps the WhatsApp button and only a page re-rendered after a publish
   shows the box. The chat cannot be turned on in production until that
   workflow passes them to its build. Check the secrets by name only
   (`pnpm exec wrangler secret list`); never print a value.

   Replies by email go out with the forms' settings, already set:
   `RESEND_API_KEY` and `LEAD_FROM_EMAIL`, from "Smarthaus", with answers to
   `LEAD_EMAIL`. Without the first two the box refuses an email address
   rather than promise a reply that cannot go.

9. **Arabic translation** (optional): a Claude Console account
   (platform.claude.com, Shivanshu's since 2026-12-12), a workspace for the
   chat with a monthly spend limit, and in it the key `smarthaus-chat` as
   `ANTHROPIC_API_KEY`. Set the key only once the published privacy policy
   names Anthropic: the build's accuracy gate fails without the row. A second
   key, `smarthaus-chat-local`, is for checks on a laptop, in `.env.local`.

10. **A shared limit for polls**, not built while the chat is off (2.1.0): a
    second rate-limit binding beside `FORM_LIMIT` in `wrangler.jsonc`, 60
    requests a minute per address, read in `src/app/api/chat/route.ts` the
    way `sharedLimitAllows` reads `FORM_LIMIT` (`docs/runbooks/rate-limit.md`
    says why it is a binding: the Free plan's one edge rule cannot match a
    method). And in Upstash, the database's monthly **budget**, so a flood
    costs a known amount at most.

## For the staff member

- Save the chat number as a contact, and keep read receipts on: they turn
  the visitor's ticks blue.
- A website message arrives as "New website message (smarthaus.ae/…)", the
  page the visitor was on, then the message under it. **At any hour**: out of
  hours the box tells the visitor when you are back, and the message still
  reaches your phone at once, at night too. Mute the chat number at night if
  you would rather see them in the morning.
- **Swipe the message and reply**: the reply goes to that visitor. A reply
  without a swipe goes to the chat you last answered, as long as no other
  chat has written since; your first answer to a chat goes without a swipe
  only when it is the only chat there is. Answering a new chat, switching
  between chats, or two chats waiting needs a swipe: otherwise the reply
  reaches nobody and you get "Two chats are open, so this reached nobody.
  Swipe the message you are answering and send it again." This is so that
  someone writing "hi" after a real visitor never gets the answer meant for
  them, at any hour.
- A swipe on a message from a chat that has closed, a week after its last
  message, gets "The message you swiped is from no open chat, so this
  reached nobody."
- Text only. A photo or voice note gets "Only text reaches the website chat."
- When a visitor gives their number, you get "#3F2A · asked to carry on in
  WhatsApp, +971…". The chat number writes to them as your alias. Their
  answer arrives as a chat of its own, "#7C10 · on WhatsApp, +971…, number
  given in #3F2A, not verified": swipe that one to reply on their WhatsApp.
  Replies to `#3F2A` stay in the box on the site. The two are kept apart, and
  marked not verified, because anyone can type any number: before going on
  from what was said in `#3F2A`, check it is the same person. If more than
  one chat gave the number, all of them are named. The chat number writes to
  a number once a week at most: a second chat giving the same number within
  the week gets you "We wrote to this number for another chat this week, so
  not again."
- Anyone who writes to the chat number directly arrives the same way, marked
  "on WhatsApp". That includes a visitor who pressed **Move to WhatsApp**:
  their first line says "ref 3F2A", the `#3F2A` of the web chat they came
  from.
- A visitor who asked for the reply **by email** needs nothing from you:
  reply as usual. Each reply shows on the site and is emailed to them as
  your alias, from the forms' address; their answer comes to the leads inbox.
- Mention a page by its address, `smarthaus.ae/packages`, and the visitor
  gets a card that opens it.
- A message with Arabic in it arrives with **Original text:** and
  **Translated text:** under the page. Reply in English as usual: the visitor
  gets it in Arabic. The translation is a machine's, so when it reads oddly,
  check the original before answering.

## Arabic translation

Decided by Shivanshu on 2026-12-12: Claude Opus 5.5 reads **every** visitor
message before it reaches staff, on the site and on WhatsApp, and steps in
only when it finds Arabic: in Arabic script, or typed in Latin letters and
digits ("kam alsi3r"), on either site. Place names and courtesy words inside
English ("Al Barsha", "inshallah") are not translated.

- **Staff** get the page, then "Original text:" with the message as typed,
  then "Translated text:" with the English. English messages arrive as
  before.
- **The visitor** sees their own words as typed. Staff replies go back in
  Arabic script (Modern Standard Arabic, Western digits, names, prices,
  links and references kept), also to someone who typed Arabic in Latin
  letters. The box marks each run of them "مترجمة آليًا من الإنجليزية"
  after its time; on WhatsApp and by email, the same line goes under the
  reply.
- **The reply language follows the visitor's last message** that has one: a
  visitor who switches to English gets English, while a phone number, an
  email address or "ok" leaves it as it was.
- **Every message waits for Claude**, English ones too, so "Sending…" shows a
  little longer; the call gives up after 10 seconds.
- **When Claude fails** (down, slow, the spend limit reached, or a refusal),
  nothing is lost: the message reaches staff as typed. Arabic script then
  arrives under a page line ending "· Arabic, translation failed", and the
  reply still goes back in Arabic if that call works, else in English.
  Latin-letter Arabic arrives as typed.
- Without `ANTHROPIC_API_KEY`, nothing is translated and nothing goes to
  Anthropic.

## Limits

Each in `src/lib/chat.ts` or the chat's routes, counted in the store, so
every server instance shares them; the routes' own per-instance limits sit in
front.

- **Only the site's own pages** can send: a call must be JSON, and a browser
  call must come from smarthaus.ae (`Sec-Fetch-Site`). Another site's page
  driving its visitors' browsers gets 415 or 403.
- **Messages from the site:** 60 an hour from one address, and 500 a day from
  everyone. That bounds what staff's phone and the translator can ever be
  sent; past it the box says to try later or use WhatsApp.
- **Hand-offs:** three an hour from one address, one per chat, one a week per
  number, and 30 new numbers a day. Past the day's 30 the box says it failed
  and offers the WhatsApp link.
- **WhatsApp:** 30 messages an hour from one number reach staff; the rest are
  dropped. A chat of 60 messages starts another.
- **Polls** (`GET /api/chat`, every few seconds while the box is open) are
  limited per instance only, 40 a minute: the shared limit in step 10 caps
  them everywhere.

## When something goes wrong

| What                         | Where to look                                                                                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No chat box                  | A variable missing, or Upstash missing on a deployment. The WhatsApp button shows instead, by design                                                     |
| The visitor sees "Not sent"  | The Worker's logs, `[chat] relay to staff failed`: a template not approved, an expired token, or the number's quality rating                             |
| Ticks stay at one            | The webhook is not subscribed to `messages`, or `WHATSAPP_APP_SECRET` is wrong (the webhook answers 401)                                                 |
| Replies never reach the box  | The reply came from a number other than `CHAT_STAFF_NUMBER`, or the webhook is down                                                                      |
| A hand-off fails             | `[chat] hand-off failed`: usually the `chat_handoff` template in that language is not approved; with `day's cap`, the 30 numbers a day were reached      |
| "Two chats are open"         | By design: swipe the message you are answering (For the staff member)                                                                                    |
| An email reply never arrives | `[chat] reply by email failed`: Resend refused it (Resend dashboard, Logs), or the address was mistyped                                                  |
| Arabic arrives untranslated  | `[chat] translation failed`: the key revoked or mistyped, the workspace's spend limit or credit reached (Console, Usage), or Claude took over 10 seconds |

## Decided

- A chat is kept seven days in the store, from its last message (`TTL` in
  `src/lib/chat.ts`; Shivanshu, 2026-12-12).
- Status in words, not ticks: "Sent", "Seen by Sara", "Not sent · Tap to
  retry". Delivered still reads "Sent" (Shivanshu, 2026-12-12, the redesign).
- Open at every hour; out of hours, the reply by WhatsApp or email is
  optional and asked for after the question, never before (Shivanshu,
  2026-12-12).
- Staff answer only from the business number's WhatsApp on their phone; there
  is no inbox on the site (Shivanshu, 2026-12-12).
- Arabic is translated by Claude Opus 5.5, every message read, staff shown
  the original above the translation (Shivanshu, 2026-12-12).
- Meta keeps the chat's messages at rest in the UAE: `data_localization_region`
  `AE`, set before the number is registered (Shivanshu, 2026-12-12).
- Someone given a reply they never asked for is told to ignore it: the last
  line of the reply email and of `chat_handoff` (Shivanshu, 2026-12-12).
- The privacy policy names the chat box's processors at 1.1.0: Meta,
  Upstash, Anthropic, and Resend for email replies, with chats kept seven
  days (Shivanshu, 2026-12-12). In the seed. The ci dataset belongs to
  `version/2.1.0`, whose e2e compares it with its own seed, so ci gets 1.1.0
  in the same step that lands this work there, and production at the merge,
  before any chat setting is set there: the build's accuracy gate refuses the
  chat without it. The e2e server runs with the chat's settings from then on.

## Still to decide

- The transcript to the leads mailbox after an hour of silence (the system of
  record, 2026-11-27): not built yet.
- Public holidays: the hours field has none, so they count as open.
- The Upstash region: `us-east-1`, beside the functions in `iad1`, or
  Mumbai. My pick: `us-east-1`.
- The Upstash plan: pay-as-you-go, since the free plan deletes a database
  that sits idle. My pick: pay-as-you-go.
- A written commitment from Upstash that it handles chats only on our
  instructions, or accept the gap. My pick: ask.
- The alias staff answer under (`CHAT_ALIAS`, `CHAT_ALIAS_AR`).
- The limits (Limits), from the security review of 2026-12-12: 60 messages an
  hour per address, 500 a day in all, 30 hand-offs a day, 30 WhatsApp
  messages an hour per number. My pick: as set, since Smarthaus sees a few
  chats a day and each limit is far above that.
