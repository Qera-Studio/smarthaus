# Breach log template

What to write down about a breach of personal data, or a suspected one, so that every clock can be shown to have been met and every decision to have had a reason (Legal System §8, "Breach log maintained"). The clocks themselves are Legal System §8's, tightest first; this template does not restate them.

This is the template only. A real entry goes in the "Breach log" of the private breach and ownership sheet, which also holds who to phone and the steps to take; its link is in `docs/updates/2.1.0.md`, section 12. Never here, in an issue, a pull request, a commit message or a chat: this repo is public.

Start the entry the moment a breach is suspected, not once it is confirmed. The clocks run from when it was noticed. Add to an entry as things happen; never overwrite what was written earlier.

## One entry

| Field                  | What to write                                                                                                                                                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Noticed                | The date and time, Dubai time, and how: an alert, a provider's email, a person                                                                                                                                   |
| Declared               | When the decision owner, or the backup, took it on                                                                                                                                                               |
| Timeline               | Each step below with its time, as it happens                                                                                                                                                                     |
| What happened          | In plain words, as known at the time                                                                                                                                                                             |
| Where                  | The systems and providers involved, by their names in the privacy policy's section 4                                                                                                                             |
| Personal data involved | Which kinds (enquiries, chat messages, logs) and roughly how many people                                                                                                                                         |
| Contained              | What stopped it, who did it (by role) and when. The runbooks: [rotate the Resend key](rotate-resend-key.md), [deploy and roll back](deploy-and-rollback.md), [compromised dependency](compromised-dependency.md) |
| CERT-In                | Whether its clock applies, decided in the first hour, and why                                                                                                                                                    |
| Assessment             | Whether it is likely to harm the people involved, and why. This decides the notices below                                                                                                                        |
| Counsel                | When told                                                                                                                                                                                                        |
| Insurer                | When told, or that no policy covers it                                                                                                                                                                           |
| UAE Data Office        | When notified, or why not                                                                                                                                                                                        |
| People affected        | When and how they were told, or why not                                                                                                                                                                          |
| Other regulators       | Any other duty to report, and what was done                                                                                                                                                                      |
| Providers and clients  | Who was told and when: the provider whose system it was, a client whose data is involved                                                                                                                         |
| Cause and fix          | What caused it, what fixed it, and what changes so it does not happen again                                                                                                                                      |
| Closed                 | The date, and who closed it (by role)                                                                                                                                                                            |

The sheet's log has six columns today. A field above with no column of its own goes in its "What happened" cell until the sheet has one.
