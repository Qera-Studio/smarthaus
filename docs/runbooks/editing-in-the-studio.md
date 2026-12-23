# Editing in the Studio

For anyone who publishes in the Studio at `/studio`. Six things an editor can get wrong that the code cannot fix afterwards (Accessibility System §23). The Studio refuses what it can; the rest is here. Each rule's detail is where the link points.

1. **Every picture says what it shows, in both languages.** The Studio will not publish a picture without its words. Say what is in it, as you would to someone on the phone: "A bronze keypad on a travertine wall", not "keypad image" or the file name. No picture is decoration. (CLAUDE.md, "What stays non-negotiable regardless of tier".)
2. **Headings are for structure, never for size.** A page's headings are set by its layout. In an article, use the two heading levels in order: a section, then a part of it, never a level for how it looks. (AGENTS.md, "The blog", what an editor can write.)
3. **A link's words say where it goes, read on their own.** "Read the privacy policy", not "click here" or "this page". A screen reader often lists a page's links without the sentence around them.
4. **Nothing from another company goes on a page.** The Studio has no place for an embed, a widget, a script or a frame, on purpose. A video player, a map, a booking tool or a review badge is a new tool: ask first, so it goes through the new-tool intake (`docs/legal/tool-intake.md`) and its accessibility check before it ships. (AGENTS.md, "CSP and third-party domains".)
5. **Only what Smarthaus can show to be true.** The Studio refuses tiers such as "certified", awards, years of experience, superlatives, exclamation marks and em dashes (`src/sanity/claims.ts`). A claim it lets through still needs a source: a number, a partner, a pairing or a promise is asked about before it is published. (AGENTS.md, "Claims and capability audit".)
6. **English and Arabic go together.** Every field holds both. Change the English and not the Arabic, and the Studio will not publish; every limit on the English holds the Arabic too. (AGENTS.md, "Locale routing", "Words".)

## When to ask for an accessibility check

What is published in the Studio reaches the site without running the tests that every code change runs. The monthly check on the live site looks at what was published that month (`docs/accessibility-records.md`, "Maintenance"). Ask before publishing, rather than waiting for it, when:

- a picture has words in it that are not also in the text beside it;
- a table, a long list or a new kind of article section is needed, which is a code change in any case;
- anything from another company is wanted on a page (point 4).
