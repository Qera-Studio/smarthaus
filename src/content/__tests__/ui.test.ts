// The interface's words in both languages (src/content/ui.ts). TypeScript
// holds the two tables to one shape; these hold what it cannot: that every
// word is said in its own language, in the site's voice, and passes the same
// claims audit the Studio runs over Sanity's copy.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { normalisePhone, UAE_PHONE } from "../../lib/contact-schema";
import { clock, WEEKDAYS } from "../../lib/hours";
import { LOCALES, type Locale } from "../../lib/locale";
import { claimProblem } from "../../sanity/claims";
import { ui, type Ui } from "../ui";

/**
 * Arguments for every phrase that takes some, of the kinds it declares. A new
 * phrase without an entry here fails the first test below, so it is checked
 * too.
 */
const SAMPLES: Readonly<Record<string, readonly unknown[][]>> = {
  pageMessage: [["https://smarthaus.ae/pricing"]],
  thanks: [["Amal"], [undefined]],
  callBack: [["+971 4 000 0000"], [undefined]],
  nameLong: [[120]],
  communityLong: [[80]],
  messageLong: [["2,000"]],
  tooLong: [[120]],
  // The site-visit form's.
  details: [[1], [6]],
  step: [[2, 4]],
  editing: [[4]],
  doneTitle: [["Amal"], [""]],
  doneBody: [["Tuesday 22 December 2026", "in the morning", "9am to 12pm", "We’ll call you."]],
  doneByCall: [["+971 50 123 4567"]],
  doneByEmail: [["amal@example.com"]],
  tab: [["Cameras", "Lighting"]],
  pairs: [
    ["Lighting and Cameras", false],
    ["Lighting", true],
  ],
  said: [["Cameras", "Lights on arrival", "a camera sees a car", "the lights come on", "Body."]],
  explore: [["Garage"]],
  minRead: [[1], [2], [4], [5]],
  moreIncludes: [[3], [5], [7], [11]],
  minutes: [[1], [2], [4], [5]],
  found: [[0], [1], [2], [3], [10], [11]],
  scrollableNamed: [["Providers"]],
  legalSections: [["Privacy policy"]],
  dayRange: [["Monday", "Friday"]],
  hours: [["Monday to Friday", "9am", "6pm"]],
  clock: [
    [9, "", true],
    [6, ":30", false],
  ],
  // The chat box's: the on-duty staff member's alias, times and days.
  online: [["Sara"]],
  awayNow: [["Sara"]],
  title: [["Sara"]],
  status: [["6pm"]],
  statusAway: [["9am tomorrow"]],
  hello: [["Sara"]],
  hereToday: [["6pm"]],
  backAt: [["9am tomorrow"]],
  when: [
    ["9am", 0, "Monday"],
    ["9am", 1, "Monday"],
    ["9am", 3, "Monday"],
  ],
  awayTitle: [["Sara", "9am tomorrow"]],
  awaySub: [["Sara"]],
  sentAt: [["15:03"]],
  seenBy: [["Sara", "15:03"]],
  keep: [["Sara"]],
  waText: [["Sara", "AB12CD"]],
  doneWhatsapp: [["Sara"]],
  doneEmail: [["Sara"]],
  declined: [["Sara"]],
  subject: [["Sara"]],
  body: [["Sara", "Yes, we install there."]],
};

type Leaf = { path: string; value: string };
type Phrase = (...args: unknown[]) => string;

/** Every string in a table, each phrase said with every sample it has. */
function leaves(value: unknown, path = "", samples = SAMPLES): Leaf[] {
  if (typeof value === "string") return [{ path, value }];
  if (typeof value === "function") {
    const name = path.split(".").pop()!;
    return (samples[name] ?? []).flatMap((args, i) =>
      leaves((value as Phrase)(...args), `${path}(${i})`, samples),
    );
  }
  if (Array.isArray(value))
    return value.flatMap((item, i) => leaves(item, `${path}[${i}]`, samples));
  if (value && typeof value === "object")
    return Object.entries(value).flatMap(([key, item]) =>
      leaves(item, path ? `${path}.${key}` : key, samples),
    );
  return [];
}

/** Every key's path and the kind of value it holds. */
function shape(value: unknown, path = ""): string[] {
  if (Array.isArray(value)) return [`${path}: array`];
  if (value && typeof value === "object")
    return Object.entries(value).flatMap(([key, item]) =>
      shape(item, path ? `${path}.${key}` : key),
    );
  return [`${path}: ${typeof value}`];
}

/** Every phrase in a table, by its path. */
const phrases = (value: unknown, path = ""): [string, Phrase][] =>
  typeof value === "function"
    ? [[path, value as Phrase]]
    : value && typeof value === "object" && !Array.isArray(value)
      ? Object.entries(value).flatMap(([key, item]) => phrases(item, path ? `${path}.${key}` : key))
      : [];

const ARABIC = /[؀-ۿ]/;
/** The Arabic table's own Latin: the brand's name, and the toggle's English. */
const LATIN_IN_ARABIC = new Set([
  "intl",
  "otherLanguage.name",
  "otherLanguage.locale",
  // How long a day's name is, for Intl: never shown.
  "visit.weekday",
]);
/** Examples of what to type, a number and an address: the same in either language. */
const EXAMPLES = new Set(["chat.capture.placeholderWhatsapp", "chat.capture.placeholderEmail"]);

describe("the interface's words", () => {
  it("has samples for every phrase that takes arguments, so each one is said here", () => {
    for (const locale of LOCALES) {
      for (const [path] of phrases(ui(locale))) {
        const name = path.split(".").pop()!;
        expect([locale, name, name in SAMPLES]).toEqual([locale, name, true]);
      }
    }
  });

  it("has the same keys, of the same kinds, in both languages", () => {
    expect(shape(ui("ar"))).toEqual(shape(ui("en")));
  });

  it("has nothing empty in either language", () => {
    for (const locale of LOCALES) {
      for (const { path, value } of leaves(ui(locale))) {
        expect([locale, path, value.trim().length > 0]).toEqual([locale, path, true]);
      }
    }
  });

  it("says every Arabic word in Arabic, with Latin only for the brand's name", () => {
    for (const { path, value } of leaves(ui("ar"))) {
      if (LATIN_IN_ARABIC.has(path) || EXAMPLES.has(path)) continue;
      expect([path, ARABIC.test(value)]).toEqual([path, true]);
      // A phrase's output carries the English samples it was given.
      if (path.includes("(")) continue;
      expect([path, value.replace(/Smarthaus/g, "")]).not.toEqual([
        path,
        expect.stringMatching(/[A-Za-z]/),
      ]);
    }
  });

  it("leaves no Arabic string the same as its English", () => {
    const en = new Map(leaves(ui("en")).map(({ path, value }) => [path, value]));
    for (const { path, value } of leaves(ui("ar")))
      if (!EXAMPLES.has(path)) expect([path, value]).not.toEqual([path, en.get(path)]);
  });

  it("speaks in the site's voice: no em dash and no exclamation mark", () => {
    for (const locale of LOCALES) {
      for (const { path, value } of leaves(ui(locale))) {
        expect([locale, path, value]).not.toEqual([locale, path, expect.stringMatching(/[—!！]/)]);
      }
    }
  });

  it("passes the claims audit the Studio runs, in both languages", () => {
    for (const locale of LOCALES) {
      for (const { path, value } of leaves(ui(locale)))
        expect([locale, path, claimProblem(value)]).toEqual([locale, path, null]);
    }
  });
});

describe("the toggle's words", () => {
  it.each<[Locale, Locale, RegExp]>([
    ["en", "ar", ARABIC],
    ["ar", "en", /^English$/],
  ])("on a %s page offers %s, named in itself", (locale, other, script) => {
    const { otherLanguage } = ui(locale);
    expect(otherLanguage.locale).toBe(other);
    expect(otherLanguage.name).toMatch(script);
  });
});

describe("how Arabic is written", () => {
  const ar: Ui = ui("ar");

  it("writes dates and figures in Western digits, as Shivanshu chose", () => {
    expect(ar.intl).toMatch(/-u-nu-latn$/);
    expect(
      new Intl.DateTimeFormat(ar.intl, { day: "numeric", month: "long", year: "numeric" }).format(
        new Date("2026-12-04T12:00:00Z"),
      ),
    ).toMatch(/4 .* 2026/);
  });

  it("keeps a visitor's name and number apart from the sentence round it", () => {
    // A Latin name or a phone number inside Arabic would otherwise take the
    // full stop or the words beside it into its own direction.
    expect(ar.form.thanks("Amal")).toContain("⁨Amal⁩");
    expect(ar.form.callBack("+971 4 000 0000")).toContain("⁨+971 4 000 0000⁩");
    expect(ar.visit.doneByCall("+971 50 123 4567")).toContain("⁨+971 50 123 4567⁩");
    expect(ar.visit.doneByEmail("amal@example.com")).toContain("⁨amal@example.com⁩");
    expect(ar.form.thanks(undefined)).not.toContain("⁨");
    expect(ar.form.callBack(undefined)).not.toContain("⁨");
  });

  it("names the visit it confirms, which after the business hours would read as them", () => {
    for (const said of [ar.visit.doneByCall("1"), ar.visit.doneByEmail("a@b.ae")])
      expect(said).toMatch(/لتأكيد الزيارة\.$/);
  });

  it("counts articles as Arabic counts: none, one, two, a few, many", () => {
    expect([0, 1, 2, 3, 10, 11].map(ar.blog.found)).toEqual([
      "لا توجد مقالات",
      "عُثر على مقال واحد",
      "عُثر على مقالين",
      "عُثر على 3 مقالات",
      "عُثر على 10 مقالات",
      "عُثر على 11 مقالًا",
    ]);
  });

  it("gives two minutes the dual, and three to ten the plural", () => {
    expect([1, 2, 3, 5].map(ar.blog.minutes)).toEqual(["1 دقيقة", "دقيقتان", "3 دقائق", "5 دقائق"]);
    expect([1, 2, 4].map(ar.blog.minRead)).toEqual([
      "قراءة في 1 دقيقة",
      "قراءة في دقيقتين",
      "قراءة في 4 دقائق",
    ]);
  });

  it("tells morning from evening on the clock", () => {
    expect(ar.clock(9, "", true)).toBe("9 صباحًا");
    expect(ar.clock(6, ":30", false)).toBe("6:30 مساءً");
  });

  it("names every day of the week, and every tag and interest the English has", () => {
    const en = ui("en");
    expect(Object.keys(ar.days)).toEqual(Object.keys(en.days));
    expect(Object.keys(ar.tags)).toEqual(Object.keys(en.tags));
    expect(Object.keys(ar.interests)).toEqual(Object.keys(en.interests));
    expect(Object.keys(ar.navLinks)).toEqual(Object.keys(en.navLinks));
  });
});

/**
 * The chat box's words as ChatBox.tsx puts them together: the on-duty alias
 * in the page's language, opening times from clock() in Dubai's time, the day
 * from the days table. A visitor reads each line whole, so each is checked
 * whole, in both languages.
 */
describe("the chat box's words", () => {
  const ALIAS = { en: "Sara", ar: "سارة" } as const;
  const DUBAI = { en: "Dubai time", ar: "بتوقيت دبي" } as const;
  const REPLY = {
    en: "Yes, we install there.\nShall I call you?",
    ar: "نعم، نركّب هناك.\nهل أتصل بك؟",
  } as const;
  /** A chat's reference, as refOf() takes it from the id. */
  const REF = "3F2A";

  /** What the box gives each chat phrase on a page in `locale`. */
  function given(locale: Locale): Record<string, unknown[][]> {
    const t = ui(locale);
    const alias = ALIAS[locale];
    const until = clock("18:00", locale);
    const back = t.chat.when(clock("09:00", locale), 1, t.days.Monday);
    return {
      online: [[alias]],
      awayNow: [[alias]],
      title: [[alias]],
      status: [[until]],
      statusAway: [[back]],
      hello: [[alias]],
      hereToday: [[until]],
      backAt: [[back]],
      when: [0, 1, 2].map((inDays) => [clock("09:00", locale), inDays, t.days.Monday]),
      awayTitle: [[alias, back]],
      awaySub: [[alias]],
      sentAt: [["15:03"]],
      seenBy: [[alias, "15:03"]],
      keep: [[alias]],
      waText: [[alias, REF]],
      doneWhatsapp: [[alias]],
      doneEmail: [[alias]],
      declined: [[alias]],
      subject: [[alias]],
      body: [[alias, REPLY[locale]]],
    };
  }

  /** Every line of the chat box in `locale`, each phrase said as the box says it. */
  const lines = (locale: Locale) => leaves(ui(locale).chat, "chat", given(locale));

  it("takes the same arguments for every phrase in both languages, and says each chat phrase here", () => {
    // TypeScript lets an Arabic phrase take fewer arguments than its English, and drop the rest.
    const arity = (locale: Locale) =>
      phrases(ui(locale)).map(([path, phrase]) => `${path}: ${phrase.length}`);
    expect(arity("ar")).toEqual(arity("en"));
    for (const locale of LOCALES) {
      const missing = phrases(ui(locale).chat, "chat").filter(
        ([path]) => !(path.split(".").pop()! in given(locale)),
      );
      expect([locale, missing]).toEqual([locale, []]);
    }
  });

  it("says each argument once, exactly as given: nothing escaped, nothing dropped, nothing twice", () => {
    // Markup and entities, as a name or a reply could hold. React and a
    // plain-text email show them as typed, so a phrase must not escape them.
    const mark = (i: number) => `<b>&amp;${i}"'</b>`;
    for (const locale of LOCALES) {
      for (const [path, phrase] of phrases(ui(locale).chat, "chat")) {
        // A count and a day, said only on some days: checked by name below.
        if (path === "chat.when") continue;
        const said = phrase(...Array.from({ length: phrase.length }, (_, i) => mark(i)));
        const counts = Array.from(
          { length: phrase.length },
          (_, i) => said.split(mark(i)).length - 1,
        );
        expect([locale, path, counts]).toEqual([locale, path, counts.map(() => 1)]);
      }
    }
  });

  it("says when the alias is back in English: the time alone today, then tomorrow, then the day", () => {
    const { chat, days } = ui("en");
    expect([0, 1, 2, 6, 7].map((inDays) => chat.when("9am", inDays, days.Monday))).toEqual([
      "9am",
      "9am tomorrow",
      "9am on Monday",
      "9am on Monday",
      "9am on Monday",
    ]);
    // Midnight and noon, as clock() writes them.
    expect(chat.when(clock("00:00"), 1, days.Tuesday)).toBe("12am tomorrow");
    expect(chat.when(clock("12:00"), 0, days.Monday)).toBe("12pm");
  });

  it("says when the alias is back in Arabic: at the hour today, tomorrow at the hour, on the day at the hour", () => {
    const { chat, days } = ui("ar");
    const at9 = clock("09:00", "ar");
    expect([0, 1, 2, 6].map((inDays) => chat.when(at9, inDays, days.Monday))).toEqual([
      "الساعة 9 صباحًا",
      "غدًا الساعة 9 صباحًا",
      "يوم الاثنين الساعة 9 صباحًا",
      "يوم الاثنين الساعة 9 صباحًا",
    ]);
    expect(chat.when(clock("00:00", "ar"), 1, days.Tuesday)).toBe("غدًا الساعة 12 صباحًا");
    expect(chat.when(clock("12:00", "ar"), 0, days.Monday)).toBe("الساعة 12 مساءً");
  });

  it("names every day of the week in the header's away line, in both languages", () => {
    const away = (locale: Locale) => {
      const t = ui(locale);
      const at9 = clock("09:00", locale);
      return WEEKDAYS.map((day) => t.chat.statusAway(t.chat.when(at9, 2, t.days[day])));
    };
    expect(away("en")).toEqual(WEEKDAYS.map((day) => `Away · back at 9am on ${day}, Dubai time`));
    expect(away("ar")).toEqual([
      "خارج الدوام · العودة يوم الاثنين الساعة 9 صباحًا، بتوقيت دبي",
      "خارج الدوام · العودة يوم الثلاثاء الساعة 9 صباحًا، بتوقيت دبي",
      "خارج الدوام · العودة يوم الأربعاء الساعة 9 صباحًا، بتوقيت دبي",
      "خارج الدوام · العودة يوم الخميس الساعة 9 صباحًا، بتوقيت دبي",
      "خارج الدوام · العودة يوم الجمعة الساعة 9 صباحًا، بتوقيت دبي",
      "خارج الدوام · العودة يوم السبت الساعة 9 صباحًا، بتوقيت دبي",
      "خارج الدوام · العودة يوم الأحد الساعة 9 صباحًا، بتوقيت دبي",
    ]);
  });

  it.each(LOCALES)(
    "in %s, names Dubai's time on every opening time, and not on a message's own time",
    (locale) => {
      const { chat, days } = ui(locale);
      const until = clock("18:00", locale);
      const back = chat.when(clock("09:00", locale), 1, days.Monday);
      const opening = [chat.status(until), chat.statusAway(back), chat.hereToday(until)];
      opening.push(chat.backAt(back));
      expect(opening.filter((line) => !line.includes(DUBAI[locale]))).toEqual([]);
      // The away card's title gives the time; the line under it says whose.
      expect(chat.awaySub(ALIAS[locale]).startsWith(`${DUBAI[locale]}.`)).toBe(true);
      // A message's time is the reader's own clock.
      expect(chat.sentAt("15:03")).not.toContain(DUBAI[locale]);
      expect(chat.seenBy(ALIAS[locale], "15:03")).not.toContain(DUBAI[locale]);
    },
  );

  it("writes the Arabic chat in Arabic script, with Latin only for the brand, the site and a chat's reference", () => {
    const latin = lines("ar").filter(
      ({ path, value }) =>
        !EXAMPLES.has(path) &&
        /[A-Za-z]/.test(value.replace(/smarthaus(\.ae)?/gi, "").replace(REF, "")),
    );
    expect(latin).toEqual([]);
  });

  it("punctuates the Arabic chat with the Arabic comma and question mark", () => {
    expect(lines("ar").filter(({ value }) => /[,?;]/.test(value))).toEqual([]);
  });

  it("sets the chat in the site's type: curly apostrophes, one ellipsis character, a spaced middle dot", () => {
    expect(lines("en").filter(({ value }) => value.includes("'"))).toEqual([]);
    for (const locale of LOCALES) {
      const loose = lines(locale).filter(({ value }) => /\.\.\.|\S·|·\S/.test(value));
      expect([locale, loose]).toEqual([locale, []]);
    }
  });

  it("offers as many starters and follow-ups in Arabic as in English, none twice in a list", () => {
    // A chip is keyed by its words, and sent as the visitor's message.
    const en = ui("en").chat;
    const ar = ui("ar").chat;
    for (const list of ["starters", "followUps"] as const) {
      expect([list, ar[list].length]).toEqual([list, en[list].length]);
      for (const chat of [en, ar]) expect(new Set(chat[list]).size).toBe(chat[list].length);
    }
  });

  it("opens WhatsApp with a greeting to the alias and the chat's reference, in the page's language", () => {
    expect(ui("en").chat.waText("Sara", REF)).toBe(
      "Hi Sara, continuing from the Smarthaus website chat (ref 3F2A).",
    );
    expect(ui("ar").chat.waText("سارة", REF)).toBe(
      "مرحبًا سارة، أتابع محادثة موقع Smarthaus (المرجع 3F2A).",
    );
  });

  it("emails a reply under a subject naming the alias, the reply a paragraph of its own", () => {
    const en = ui("en").chat.email;
    expect(en.subject("Sara")).toBe("Sara from Smarthaus answered your question");
    expect(en.body("Sara", REPLY.en)).toBe(
      "Sara from Smarthaus replied to your question on smarthaus.ae:\n\nYes, we install there.\nShall I call you?\n\nReply to this email to carry on.\n\nDidn’t ask this on smarthaus.ae? Someone may have typed your address by mistake, so you can ignore this email.",
    );
    // A reply Claude translated carries its label inside the text (lib/chat.ts).
    const ar = ui("ar").chat;
    expect(ar.email.subject("سارة")).toBe("ردّ سارة من Smarthaus على سؤالك");
    expect(ar.email.body("سارة", `نعم، نركّب هناك.\n\n${ar.translated}`)).toBe(
      "ردّ سارة من Smarthaus على سؤالك في smarthaus.ae:\n\nنعم، نركّب هناك.\n\nمترجمة آليًا من الإنجليزية\n\nرُدّ على هذه الرسالة للمتابعة.\n\nلم تسأل هذا في smarthaus.ae؟ ربما كتب أحدهم عنوانك عن طريق الخطأ، فيمكنك تجاهل هذه الرسالة.",
    );
  });

  it("points to WhatsApp in the problems shown with a WhatsApp link, and not in the one shown without", () => {
    // ChatBox.tsx puts the link after "failed" and "full", and none after "rate".
    for (const locale of LOCALES) {
      const { chat, whatsapp } = ui(locale);
      const named = [chat.failed, chat.full, chat.rate].map((line) => line.includes(whatsapp));
      expect([locale, named]).toEqual([locale, [true, true, false]]);
    }
  });

  it("gives an example number the hand-off accepts, the same in both languages", () => {
    const example = (locale: Locale) =>
      /\d[\d ]+\d/.exec(ui(locale).chat.capture.invalidWhatsapp)?.[0] ?? "";
    expect(example("ar")).toBe(example("en"));
    expect(UAE_PHONE.test(normalisePhone(example("en")))).toBe(true);
  });

  it("links a reply only to pages the site has", () => {
    for (const locale of LOCALES) {
      for (const path of Object.keys(ui(locale).chat.links)) {
        const page = join(__dirname, "../../app/[lang]", path, "page.tsx");
        expect([locale, path, existsSync(page)]).toEqual([locale, path, true]);
      }
    }
  });

  it("says nothing in Arabic that takes the alias's gender, which the code cannot know", () => {
    // ui.ts's own rule for the Arabic chat. An adjective after the name, or a
    // verb before it, agrees with a man or with a woman, and is wrong for the other.
    const alias = ALIAS.ar;
    const gendered = new RegExp(
      `${alias} (?:غير )?(?:متاح|متصل|موجود|مشغول)|(?:قرأ|كتب|شاهد|أرسل|أجاب)ت?(?:ها|ه)? ${alias}`,
    );
    expect(lines("ar").filter(({ value }) => gendered.test(value))).toEqual([]);
  });
});
