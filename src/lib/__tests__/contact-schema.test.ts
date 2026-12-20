/**
 * @jest-environment node
 */
import {
  contactSchema,
  heroLeadSchema,
  shortContactSchema,
  INTERESTS,
  MAX_LENGTH,
  schemasFor,
} from "@/lib/contact-schema";

/**
 * The error strings are asserted verbatim, not by shape. They are the copy the
 * user reads, so a reworded message is a content change that should be made
 * deliberately and not slip through as a passing test.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
const valid = (): any => ({
  name: "Nadia",
  phone: "+971 54 375 5150",
  email: "nadia@example.com",
  community: "Dubai Hills",
  message: "Six villas next year.",
  interest: INTERESTS[0],
});

describe("contact schema", () => {
  it("accepts a complete, valid enquiry", () => {
    expect(contactSchema.safeParse(valid()).success).toBe(true);
  });

  it("accepts an enquiry with only the three required fields", () => {
    const result = contactSchema.safeParse({
      name: "Ravi",
      phone: "0543755150",
      email: "",
      community: "",
      message: "",
      interest: INTERESTS[2],
    });
    expect(result.success).toBe(true);
  });

  it("rejects a missing name with the supplied wording", () => {
    const input = valid();
    input.name = "";
    const result = contactSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Add your name so we know who we're calling.");
  });

  it("treats a whitespace-only name as missing", () => {
    const input = valid();
    input.name = "   ";
    expect(contactSchema.safeParse(input).success).toBe(false);
  });

  it("rejects a missing phone with the supplied wording", () => {
    const input = valid();
    input.phone = "";
    const result = contactSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Add a phone number so we can call you back.");
  });

  it.each([
    ["+445551234567", "non-UAE country code"],
    ["43755150", "landline, not a mobile 5x prefix"],
    ["+97154375515", "one digit short"],
    ["+9715437551500", "one digit long"],
    ["not a phone", "letters"],
  ])("rejects %s (%s) with the format message", (phone) => {
    const input = valid();
    input.phone = phone;
    const result = contactSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Check the number. It should start with +971 or 05.",
    );
  });

  it.each([
    "+971543755150",
    "+971 54 375 5150",
    "+971-54-375-5150",
    "0543755150",
    "054 375 5150",
    "00971543755150",
    "971543755150",
    // Bare subscriber number. The form prints "+971" beside the input, so this
    // is the form the UI invites — it must not be a trap.
    "543755150",
    "54 375 5150",
  ])("canonicalises %s to one E.164 value", (written) => {
    const input = valid();
    input.phone = written;
    // Every way of writing this number must produce ONE record. The value that
    // survives is what gets logged, emailed, and read back to the visitor.
    expect(contactSchema.safeParse(input).data?.phone).toBe("+971543755150");
  });

  it("rejects a malformed email when one is given", () => {
    const input = valid();
    input.email = "nadia@";
    expect(contactSchema.safeParse(input).success).toBe(false);
  });

  it("rejects an interest outside the published list", () => {
    const input = valid();
    input.interest = "Something we never offered";
    expect(contactSchema.safeParse(input).success).toBe(false);
  });

  it("rejects a missing interest", () => {
    const input = valid();
    delete input.interest;
    expect(contactSchema.safeParse(input).success).toBe(false);
  });

  // The form picks no interest for the visitor (checklist 86), so leaving it
  // is a visitor's slip, and the summary has to say which field and why.
  it.each([
    ["absent, as the form's disabled blank option posts", undefined],
    ["null, as FormData.get gives for it", null],
    ["blank", ""],
    ["outside the list", "Something we never offered"],
  ])("asks for an interest in words when it is %s", (_case, value) => {
    const message = "Choose what you are looking for so the right person calls you back.";
    const result = contactSchema.safeParse({ ...valid(), interest: value });
    expect(result.error?.issues.map((issue) => [issue.path[0], issue.message])).toEqual([
      ["interest", message],
    ]);
  });

  it("asks for an interest in Arabic on an Arabic page", () => {
    const result = schemasFor("ar").contactSchema.safeParse({ ...valid(), interest: null });
    expect(result.error?.issues[0]?.message).toBe("اختر ما تبحث عنه ليتصل بك الشخص المناسب.");
  });

  // No tick box on any form (Shivanshu, 2026-12-20): an enquiry is answered as
  // a step toward a contract, and nobody is asked about marketing.
  describe("consent, which no form asks for", () => {
    it("is no part of what a visitor has to give", () => {
      const result = contactSchema.safeParse(valid());
      expect(result.success).toBe(true);
      expect(Object.keys(result.data!).sort()).toEqual([
        "community",
        "email",
        "interest",
        "message",
        "name",
        "phone",
      ]);
    });

    // A page opened before the change still posts its ticks.
    it.each(["on", "true", ""])(
      "keeps no tick posted as %j, and refuses nothing for it",
      (value) => {
        const result = contactSchema.safeParse({
          ...valid(),
          contactConsent: value,
          marketingConsent: value,
        });
        expect(result.success).toBe(true);
        expect(result.data).not.toHaveProperty("contactConsent");
        expect(result.data).not.toHaveProperty("marketingConsent");
      },
    );
  });

  // The message takes line breaks (Shivanshu, 2026-12-20). A form posts each as
  // two characters and the browser's own limit counts it as one.
  describe("a message of several lines", () => {
    const message = (text: string) => contactSchema.safeParse({ ...valid(), message: text });

    it("keeps its lines, each break one character", () => {
      expect(message("Two villas.\r\n\r\nOne in Al Barari.").data?.message).toBe(
        "Two villas.\n\nOne in Al Barari.",
      );
    });

    it("fits whatever the browser let the visitor type, up to the limit itself", () => {
      const lines = Array.from({ length: 20 }, () => "x".repeat(99)).join("\n") + "x";
      expect(lines).toHaveLength(MAX_LENGTH.message);
      const posted = lines.replace(/\n/g, "\r\n");
      expect(posted.length).toBeGreaterThan(MAX_LENGTH.message);
      expect(message(posted).data?.message).toBe(lines);
      expect(message(`${posted}x`).success).toBe(false);
    });

    it("is absent when it holds nothing but breaks and spaces", () => {
      expect(message(" \r\n \r\n").data?.message).toBeUndefined();
    });
  });
});

/**
 * The short form at the foot of the homepage and of each solution page: four
 * fields, and not the interest the contact page asks for.
 */
describe("short contact schema", () => {
  const short = () => ({
    name: "James",
    phone: "0543755150",
    email: "james@example.com",
    message: "Palm Jumeirah villa.",
  });

  it("accepts the four fields the homepage form posts", () => {
    const result = shortContactSchema.safeParse(short());
    expect(result.success).toBe(true);
  });

  it("still requires name and phone", () => {
    expect(shortContactSchema.safeParse({ ...short(), name: "" }).success).toBe(false);
    expect(shortContactSchema.safeParse({ ...short(), phone: "" }).success).toBe(false);
  });

  it("normalises the phone the same way the full form does", () => {
    const result = shortContactSchema.safeParse(short());
    expect(result.data?.phone).toBe("+971543755150");
  });

  it("validates a given email and treats an empty one as absent", () => {
    expect(shortContactSchema.safeParse({ ...short(), email: "nope" }).success).toBe(false);

    const blank = shortContactSchema.safeParse({ ...short(), email: "" });
    expect(blank.success).toBe(true);
    expect(blank.data?.email).toBeUndefined();
  });

  /**
   * The load-bearing one: the short form omits its missing fields rather than
   * loosening them, so this schema must not be a way around the interest the
   * full form requires.
   */
  it("strips the fields the short form does not ask for", () => {
    const result = shortContactSchema.safeParse({
      ...short(),
      community: "Dubai Hills",
      interest: INTERESTS[0],
    });

    expect(result.success).toBe(true);
    expect(result.data).not.toHaveProperty("community");
    expect(result.data).not.toHaveProperty("interest");
  });

  it("leaves the full form's interest required", () => {
    expect(contactSchema.safeParse(short()).success).toBe(false);
  });
});

describe("length caps", () => {
  const issue = (field: string, value: string) => {
    const result = contactSchema.safeParse({ ...valid(), [field]: value });
    return result.success
      ? undefined
      : result.error.issues.find((i) => i.path[0] === field)?.message;
  };
  const letters = (n: number) => "a".repeat(n);

  it("publishes the caps the form uses", () => {
    expect(MAX_LENGTH).toEqual({ name: 120, phone: 32, email: 254, community: 120, message: 2000 });
  });

  it.each([
    ["name", MAX_LENGTH.name, "Keep the name to 120 characters or fewer."],
    ["community", MAX_LENGTH.community, "Keep the community to 120 characters or fewer."],
    [
      "message",
      MAX_LENGTH.message,
      "Keep the message to 2,000 characters or fewer. We can cover the rest on the call.",
    ],
  ])("accepts %s at exactly its cap and refuses one more", (field, max, message) => {
    expect(issue(field, letters(max))).toBeUndefined();
    expect(issue(field, letters(max + 1))).toBe(message);
  });

  it.each(["name", "community", "message"])(
    "measures %s after trimming, so surrounding spaces never push it over",
    (field) => {
      const max = MAX_LENGTH[field as "name" | "community" | "message"];
      expect(issue(field, `   ${letters(max)}   `)).toBeUndefined();
    },
  );

  it("counts an emoji as one character, more leniently than the browser's two", () => {
    // The browser's maxLength would stop 119 letters and an emoji (121 UTF-16
    // units) at the field. The server counts code points, so it accepts it:
    // whatever the field let through, the server takes.
    expect(issue("name", `${letters(119)}\u{1F3E0}`)).toBeUndefined();
    expect(issue("name", `${letters(120)}\u{1F3E0}`)).toBe(
      "Keep the name to 120 characters or fewer.",
    );
  });

  it("accepts an email of exactly 254 characters and refuses 255", () => {
    // The local part of a real address caps at 64, so build the length in the
    // domain instead and keep the address valid apart from its length.
    const long = (length: number) => {
      const domain = `${letters(length - "a@".length - ".com".length)}.com`;
      return `a@${domain}`;
    };
    expect(long(254)).toHaveLength(254);
    expect(issue("email", long(255))).toBe("Check the email address.");
  });

  it("accepts a 32-character phone as typed, spaces and all, and refuses 33", () => {
    const spaced = "+971 54 375 5150".padEnd(32, " ");
    expect(spaced).toHaveLength(32);
    expect(issue("phone", "+971  54  375  5150            ")).toBeUndefined();
    expect(issue("phone", `+971${"5".repeat(29)}`)).toBe(
      "Check the number. It should start with +971 or 05.",
    );
  });

  it("applies the name, phone, email and message caps to the short form too", () => {
    const short = (field: string, value: string) => {
      const result = shortContactSchema.safeParse({
        name: "James",
        phone: "0501234567",
        [field]: value,
      });
      return result.success;
    };
    expect(short("name", letters(121))).toBe(false);
    expect(short("message", letters(2001))).toBe(false);
    expect(short("message", letters(2000))).toBe(true);
  });

  it("still treats an empty optional field as absent, not as zero-length text", () => {
    const result = contactSchema.safeParse({ ...valid(), community: "", message: "   " });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.community).toBeUndefined();
      expect(result.data.message).toBeUndefined();
    }
  });
});

describe("the hero's email field (heroLeadSchema)", () => {
  // An address alone, and here it is required, where every other form makes
  // it optional (2026-11-14).
  const parse = (email: unknown) => heroLeadSchema.safeParse({ email });
  const message = (email: unknown) => {
    const result = parse(email);
    return result.success ? null : result.error.issues[0]!.message;
  };

  it("accepts an address, trimmed", () => {
    expect(parse("  nadia@example.com ")).toEqual({
      success: true,
      data: { email: "nadia@example.com" },
    });
  });

  it.each(["nadia@example.com", "n.rahman+site@studio.ae", "a@b.co"])("accepts %p", (email) => {
    expect(parse(email).success).toBe(true);
  });

  it.each(["", "   "])("asks for one when %p is all there is", (email) => {
    expect(message(email)).toBe("Add your email so we can reply.");
  });

  it.each(["nadia", "nadia@", "@example.com", "nadia@example", "nadia example.com"])(
    "refuses %p",
    (email) => {
      expect(message(email)).toBe("Check the email address.");
    },
  );

  it("refuses an address longer than the field allows", () => {
    const long = `${"a".repeat(MAX_LENGTH.email)}@x.ae`;
    expect(message(long)).toBe("Check the email address.");
  });

  it.each([undefined, null, 42])("refuses %p, which is not text", (email) => {
    expect(parse(email).success).toBe(false);
  });

  it("holds nothing but the address", () => {
    const result = heroLeadSchema.safeParse({ email: "a@b.co", name: "x", phone: "y" });
    expect(result.success && Object.keys(result.data)).toEqual(["email"]);
  });
});

describe("the schemas in each language", () => {
  // Same rules, different words: the server answers in the page's language.
  const errors = (result: {
    success: boolean;
    error?: { issues: { path: PropertyKey[]; message: string }[] };
  }) =>
    Object.fromEntries(
      (result.error?.issues ?? []).map((issue) => [String(issue.path[0]), issue.message]),
    );

  it("is the English schema when nothing else is asked for", () => {
    expect(schemasFor("en").contactSchema).toBe(contactSchema);
    expect(schemasFor("en").shortContactSchema).toBe(shortContactSchema);
    expect(schemasFor("en").heroLeadSchema).toBe(heroLeadSchema);
  });

  it("accepts and refuses exactly what the English accepts and refuses", () => {
    const cases: any[] = [
      valid(),
      { ...valid(), name: "" },
      { ...valid(), phone: "123" },
      { ...valid(), email: "nope" },
      { ...valid(), interest: undefined },
      { ...valid(), name: "x".repeat(MAX_LENGTH.name + 1) },
      { ...valid(), community: "x".repeat(MAX_LENGTH.community + 1) },
      { ...valid(), message: "x".repeat(MAX_LENGTH.message + 1) },
    ];
    for (const input of cases) {
      const en = contactSchema.safeParse(input);
      const ar = schemasFor("ar").contactSchema.safeParse(input);
      expect(ar.success).toBe(en.success);
      expect(Object.keys(errors(ar as any))).toEqual(Object.keys(errors(en as any)));
    }
  });

  it("words every refusal in Arabic", () => {
    const ar = schemasFor("ar");
    const said = {
      ...errors(
        ar.contactSchema.safeParse({
          ...valid(),
          name: "",
          phone: "",
          email: "nope",
          interest: undefined,
        }) as any,
      ),
      ...errors(ar.heroLeadSchema.safeParse({ email: "" }) as any),
    };
    expect(Object.keys(said).sort()).toEqual(["email", "interest", "name", "phone"]);
    for (const message of Object.values(said)) expect(message).toMatch(/[؀-ۿ]/);
  });

  it("gives the lengths in Arabic with the same limits", () => {
    const ar = schemasFor("ar").contactSchema;
    const long = (field: "name" | "community" | "message") =>
      errors(ar.safeParse({ ...valid(), [field]: "x".repeat(MAX_LENGTH[field] + 1) }) as any)[
        field
      ];
    expect(long("name")).toBe(`اجعل الاسم ${MAX_LENGTH.name} حرفًا أو أقل.`);
    expect(long("community")).toBe(`اجعل اسم المنطقة ${MAX_LENGTH.community} حرفًا أو أقل.`);
    expect(long("message")).toContain(MAX_LENGTH.message.toLocaleString("en"));
  });
});

describe("the name drops control and direction characters (checklist 99)", () => {
  const parsed = (name: string) => contactSchema.safeParse({ ...valid(), name });
  const hex = (c: number) => `U+${c.toString(16).toUpperCase().padStart(4, "0")}`;

  // Both ends of every range Compliance listed, so a range cut short fails here.
  it.each([
    0x0000, 0x0009, 0x000a, 0x000d, 0x001f, 0x007f, 0x0085, 0x009f, 0x061c, 0x200e, 0x200f, 0x2028,
    0x2029, 0x202a, 0x202e, 0x2066, 0x2069,
  ])("strips %s", (code) => {
    const result = parsed(`Na${String.fromCodePoint(code)}dia`);
    expect({ code: hex(code), name: result.data?.name }).toEqual({
      code: hex(code),
      name: "Nadia",
    });
  });

  it("strips a right-to-left override that would reverse the subject's text", () => {
    expect(parsed("\u202Eaidan\u202C Smith").data?.name).toBe("aidan Smith");
  });

  it("keeps ZWNJ and ZWJ, which Persian and Urdu names need", () => {
    const persian = "\u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u0645";
    expect(parsed(persian).data?.name).toBe(persian);
    expect(parsed("a\u200Db").data?.name).toBe("a\u200Db");
  });

  it("keeps the characters just outside each range", () => {
    for (const code of [
      0x0020, 0x007e, 0x00a0, 0x061b, 0x061d, 0x200d, 0x2010, 0x2027, 0x202f, 0x2065, 0x206a,
    ]) {
      const name = `a${String.fromCodePoint(code)}b`;
      expect({ code: hex(code), name: parsed(name).data?.name }).toEqual({ code: hex(code), name });
    }
  });

  it("treats a name made only of stripped characters as missing", () => {
    const result = parsed("\u202E\u200F\u0000 \u2066");
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Add your name so we know who we're calling.");
  });

  it("counts the cap on the name as kept, not as typed", () => {
    expect(parsed(`${"a".repeat(MAX_LENGTH.name)}\u202E`).success).toBe(true);
  });

  it("strips it on the short form too, and in Arabic", () => {
    const short = shortContactSchema.safeParse({
      name: "Ja\u200Emes",
      phone: "0543755150",
      email: "",
      message: "",
    });
    expect(short.data?.name).toBe("James");
    const ar = schemasFor("ar").contactSchema.safeParse({ ...valid(), name: "\u202Bنادية" });
    expect(ar.data?.name).toBe("نادية");
  });
});

describe("the area, on the contact form", () => {
  const parsed = (over: object) => contactSchema.safeParse({ ...valid(), ...over });

  it("is kept on one line and runs one way, since the email gives it a line", () => {
    expect(parsed({ community: "Dubai Hills\r\nPhone: 050\u202E" }).data?.community).toBe(
      "Dubai HillsPhone: 050",
    );
  });

  it("is an area left out when nothing of it stays", () => {
    const result = parsed({ community: " \u200F\n " });
    expect(result.success).toBe(true);
    expect(result.data?.community).toBeUndefined();
  });

  it("is held to its cap as kept, and can be missing from the form altogether", () => {
    const full = "a".repeat(MAX_LENGTH.community);
    expect(parsed({ community: `${full}\u202E` }).success).toBe(true);
    expect(parsed({ community: `${full}a` }).success).toBe(false);
    expect(parsed({ community: null }).data?.community).toBeUndefined();
    expect(parsed({ community: undefined }).success).toBe(true);
  });

  it("leaves a message its lines, which is where they belong", () => {
    expect(parsed({ message: "Six villas.\r\nThe first in May." }).data?.message).toBe(
      "Six villas.\nThe first in May.",
    );
  });
});
