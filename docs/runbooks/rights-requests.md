# Requests from people about their data

Someone asks what we hold about them, or asks us to correct it, delete it, send them a copy, or stop a use. The privacy policy, section 7, promises an answer within 30 days of receiving the request, free, once we know who is asking (Legal System §7). This is how that promise is kept across every provider in the policy's "Currently in use" table, section 4. A provider added to that table gets a row below in the same change.

Nothing about a request goes in this repo: no name, address or number, and nothing that was found. Each request is recorded in the private breach and ownership sheet, which holds the names of the people below; its link is in `docs/updates/2.1.0.md`, section 12.

## Who does what

| Role                       | Does                                                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| The privacy mailbox reader | Reads the address the policy names, acknowledges, checks who is asking, keeps the record and sends the answer                   |
| The technical lead         | Searches and deletes in every provider below except the mailbox                                                                 |
| The breach decision owner  | Decides what is not routine: a refusal, a request that looks like an attempt to get someone else's data, a record the law keeps |

## Steps

1. **Acknowledge, within the 6 hours every enquiry gets.** Reply from the mailbox: the request has arrived and the answer will come within 30 days. Start the record (below). The 30 days run from the day it arrived, not the day it was read.
2. **Check who is asking.** Ask only for details we already hold: reply to the address the enquiry came from, or confirm the number the form or the chat gave. Ask for an identity document only when nothing else ties the request to the data. Nothing is sent or deleted before this.
3. **Find what we hold,** provider by provider in the table below, by the email address and the phone number they gave us.
4. **Do what was asked.**
   - **A copy:** what was found, with what we use it for (the policy's sections 3 and 4). For a portable copy, the enquiry's fields as a CSV file.
   - **Correct:** change it where it is held, in practice the mailbox, and reply in the same thread.
   - **Delete:** in every row below that holds something, unless a law keeps part of it (an invoice, say). Then keep only that part, tell them which is which, and delete it when the law lets go (the policy's section 6).
   - **Restrict or object:** stop that use, note it in the record, and tell whoever is handling their enquiry.
   - **Withdraw consent to analytics:** they can do it themselves at `/cookie-preferences`; tell them so. Nothing in Google Analytics or Clarity names them.
5. **Answer within the 30 days.** If it will take longer, tell them before the 30 days are up, with why and when (the policy's section 7).
6. **Close the record.**

An enquiry that became a project is also in the project's own records, outside the website. The decision owner asks whoever keeps them to do the same.

Deleting what is past the policy's periods, with no request, is [Deleting what is past its time](retention.md).

## Provider by provider

| Provider                                                | What it may hold about this person                                            | How to find it                                                                              | To delete or correct                                                                                                                                          | Gone by itself after                                      |
| ------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Google Workspace                                        | Every enquiry they sent through the site, and any email                       | Search the mailbox for their address and their number                                       | Delete the threads, then empty them from Trash. Google completes a deletion within 180 days (`docs/legal/tool-intake.md`)                                     | Never: mail stays until it is deleted                     |
| Resend                                                  | Each enquiry as it was sent, and where it went                                | Not needed: it is a copy of what is in the mailbox                                          | Nothing to do by hand                                                                                                                                         | 30 days                                                   |
| Cloudflare                                              | Requests from their IP address, in the Worker's log and the security samples  | Only by an IP address they give us; no name is held                                         | Nothing to do by hand; tell them how long it lasts                                                                                                            | 7 days for the log; up to 31 for the security samples     |
| Google Analytics                                        | Pages viewed and actions, under a random id kept in a cookie in their browser | No name, email or number is held. Only by the id in their own `_ga` cookie, if they send it | With that id, delete the user in the user explorer                                                                                                            | 14 months for the detail                                  |
| Microsoft Clarity                                       | Clicks, scrolling and pages, with form input masked                           | No name, email or number is held                                                            | Nothing to do by hand. Microsoft also uses this data for itself (the policy's section 4): for that part, they ask Microsoft, whose privacy statement says how | 30 days; a sample, and recordings we save, up to 9 months |
| Sanity                                                  | Nothing about visitors: the site's content, and staff sign-ins                | Not needed                                                                                  | Nothing to do                                                                                                                                                 | Not applicable                                            |
| Meta (WhatsApp), only while the chat box is switched on | Chat messages, and a WhatsApp number if they gave one                         | The answering team member's WhatsApp, by their number                                       | Delete the chat on that phone, unless it became an enquiry, which is kept like any other (the policy's section 6)                                             | Meta publishes no period                                  |
| Upstash, only while the chat box is switched on         | Chats in progress, and a number or email address if they gave one             | Not needed: it holds nothing that outlasts the 30 days                                      | Nothing to do by hand                                                                                                                                         | 7 days after the last message                             |
| Anthropic, only while the chat box is switched on       | The chat messages it translated, and the replies                              | Not needed: it holds nothing that outlasts the 30 days, unless flagged                      | Nothing to do by hand                                                                                                                                         | 30 days; longer only for what its safety checks flag      |

## The record

One row per request, in the private sheet:

| Field     | What to write                                                     |
| --------- | ----------------------------------------------------------------- |
| Received  | The date it arrived, and the date 30 days on                      |
| Asked for | Which right: a copy, correction, deletion, restriction, objection |
| Identity  | How it was checked, never the details used                        |
| Found     | One line per provider: what was there, or nothing                 |
| Done      | What was done in each, and when                                   |
| Kept      | Anything kept, and the law that keeps it                          |
| Answered  | The date the answer went                                          |

How long the record itself is kept: {pending}, for Shivanshu (the sheet's record of processing has it as not set).
