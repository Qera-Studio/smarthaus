import { execFileSync } from "node:child_process";
import { compile } from "sass";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The two faces (2.1.0): Manrope for the site, Readex Pro for Arabic pages.
 * Self-hosted since row 199, as the five faces the site used: next/font/google
 * wrote an @font-face for every subset Google serves, whatever `subsets` said,
 * and five were for scripts the site never writes. What fails quietly is a
 * face coming back, a second file preloaded, or a fallback whose metrics move
 * the text when the face arrives.
 */

const css = compile(join(process.cwd(), "src/styles/globals.scss")).css;
// Both documents wear them from one file: the layout and the global 404.
const fonts = readFileSync(join(process.cwd(), "src/lib/fonts.ts"), "utf8");
const FONT_DIR = join(process.cwd(), "src/fonts");

/** The declarations of the first rule with exactly this selector. */
const rule = (selector: string) => {
  const at = css.search(new RegExp(`(^|[\\s}])${selector.replace(/[()]/g, "\\$&")}\\s*\\{`));
  if (at < 0) return undefined;
  return css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
};

/** Every localFont call in fonts.ts: its constant, and the text of its options. */
const calls = [...fonts.matchAll(/const (\w+) = localFont\(\{([\s\S]*?)\n\}\);/g)].map(
  ([, name, body]) => ({ name: name ?? "", body: body ?? "" }),
);
const call = (name: string) => {
  const found = calls.find((c) => c.name === name);
  if (!found) throw new Error(`no localFont call named ${name}`);
  return found.body;
};
const file = (body: string) => body.match(/src: "\.\.\/fonts\/([^"]+)"/)?.[1];
const range = (body: string) => body.match(/prop: "unicode-range",\s*value:\s*"([^"]+)"/)?.[1];
const family = (body: string) => body.match(/prop: "font-family", value: "([^"]+)"/)?.[1];

/** A unicode-range as [first, last] code points. */
const spans = (value: string) =>
  value.split(",").map((part) => {
    const [from, to] = part.trim().replace(/^U\+/, "").split("-");
    return [parseInt(from ?? "", 16), parseInt(to ?? from ?? "", 16)] as const;
  });

// Google's subsets, as Google Fonts serves them for these two families
// (Manrope v23, Readex Pro v27). The files are Google's own.
const LATIN =
  "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD";
const LATIN_EXT =
  "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF";

describe("the faces the site loads", () => {
  it("are exactly the five it uses, each a file of its own", () => {
    expect(calls.map((c) => [c.name, file(c.body)])).toEqual([
      ["Manrope", "manrope-latin.woff2"],
      ["ManropeLatinExt", "manrope-latin-ext.woff2"],
      ["ReadexPro", "readex-pro-arabic.woff2"],
      ["ReadexProLatinExt", "readex-pro-latin-ext.woff2"],
      ["ReadexProLatin", "readex-pro-latin.woff2"],
    ]);
  });

  it("ship no font file beyond them", () => {
    const files = readdirSync(FONT_DIR).filter((name) => !name.endsWith("-OFL.txt"));
    expect(files.sort()).toEqual(calls.map((c) => file(c.body)).sort());
  });

  it("are WOFF2 files, not a page or a redirect saved under the name", () => {
    for (const c of calls) {
      const head = readFileSync(join(FONT_DIR, file(c.body) ?? "")).subarray(0, 4);
      expect(head.toString("latin1")).toBe("wOF2");
    }
  });

  it("never come from Google at build again, which brings every subset back", () => {
    expect(fonts).not.toMatch(/from "next\/font\/google"/);
  });

  it("each cover their own subset, Google's range for the four Latin files", () => {
    expect(range(call("Manrope"))).toBe(LATIN);
    expect(range(call("ManropeLatinExt"))).toBe(LATIN_EXT);
    expect(range(call("ReadexProLatin"))).toBe(LATIN);
    expect(range(call("ReadexProLatinExt"))).toBe(LATIN_EXT);
  });

  it("list for the Arabic file the blocks it draws, not the fifty it has no glyph for", () => {
    expect(range(call("ReadexPro"))).toBe(
      "U+0600-06FF, U+0750-077F, U+200C-200E, U+2010-2011, U+FB50-FDFF",
    );
  });

  it("leave no Arabic glyph of the file outside its range", () => {
    // Read by the parser next/font/local reads files with, in a Node of its own,
    // since next/jest puts a mock in its place. Below U+0300 are the letters
    // Google puts in every subset file, which the Latin faces draw.
    const points = execFileSync(process.execPath, [
      "-p",
      `const { default: open } = require("next/dist/compiled/@next/font/dist/fontkit");
       JSON.stringify(open(fs.readFileSync("src/fonts/readex-pro-arabic.woff2")).characterSet)`,
    ]).toString();
    const drawn = (JSON.parse(points) as number[]).filter((p) => p >= 0x0300 && p !== 0xffff);
    const listed = spans(range(call("ReadexPro")) ?? "");
    const outside = drawn.filter((point) => !listed.some(([a, b]) => point >= a && point <= b));
    expect(drawn.length).toBeGreaterThan(70);
    expect(outside.map((point) => point.toString(16))).toEqual([]);
  });

  it("reach no Cyrillic, Greek or Vietnamese the five dropped faces held", () => {
    // Greek and Coptic, Cyrillic and its supplements, and the Vietnamese
    // letters Latin Extended leaves out.
    const dropped = [
      [0x0370, 0x03ff],
      [0x0400, 0x052f],
      [0x1c80, 0x1c8a],
      [0x1ea0, 0x1ef1],
      [0x2de0, 0x2dff],
      [0xa640, 0xa69f],
    ] as const;
    for (const c of calls) {
      for (const [from, to] of spans(range(c.body) ?? "")) {
        for (const [a, b] of dropped) expect(from > b || to < a).toBe(true);
      }
    }
  });

  it("add their ranges to the family of the face that names it", () => {
    // A call's family is its constant's name; a face that only adds a range
    // declares that name, or it would be a family nothing asks for.
    expect(family(call("Manrope"))).toBeUndefined();
    expect(family(call("ManropeLatinExt"))).toBe("Manrope");
    expect(family(call("ReadexPro"))).toBeUndefined();
    expect(family(call("ReadexProLatinExt"))).toBe("ReadexPro");
    expect(family(call("ReadexProLatin"))).toBe("ReadexPro");
    expect(fonts).toContain(
      "export const RANGE_FACES = [ManropeLatinExt, ReadexProLatinExt, ReadexProLatin];",
    );
  });

  it("set the two variables, and only the two", () => {
    expect(call("Manrope")).toContain('variable: "--font-sans"');
    expect(call("ReadexPro")).toContain('variable: "--font-arabic"');
    expect(calls.filter((c) => c.body.includes("variable:"))).toHaveLength(2);
    expect(fonts).toContain(
      "export const FONT_VARIABLES = `${Manrope.variable} ${ReadexPro.variable}`;",
    );
  });

  it("preload Manrope's Latin alone, the file every page draws with first", () => {
    const preloaded = calls.filter((c) => !c.body.includes("preload: false"));
    expect(preloaded.map((c) => c.name)).toEqual(["Manrope"]);
  });

  it("carry the weights of the variable files, so nothing is synthesised", () => {
    for (const c of calls) {
      expect(c.body).toContain(
        c.name.startsWith("Manrope") ? 'weight: "200 800"' : 'weight: "160 700"',
      );
    }
  });
});

describe("the fallbacks", () => {
  /** An @font-face of the compiled stylesheet by its family. */
  const face = (name: string) =>
    css.match(new RegExp(`@font-face \\{\\s*font-family: "${name}";([^}]*)\\}`))?.[1];

  it("are written by hand, since next/font/local would measure its own", () => {
    // next/font/local measured Manrope as 106.45%, 29.96% and 100.14%: a
    // different fallback, and a shift when the face arrives.
    for (const c of calls) expect(c.body).toContain("adjustFontFallback: false");
    expect(call("Manrope")).toContain('fallback: ["Manrope Fallback"]');
    expect(call("ReadexPro")).toContain('fallback: ["Readex Pro Fallback"]');
  });

  it("keep Manrope's metrics as next/font/google gave them", () => {
    const manrope = face("Manrope Fallback");
    expect(manrope).toContain("src: local(Arial);");
    expect(manrope).toContain("ascent-override: 103.31%;");
    expect(manrope).toContain("descent-override: 29.07%;");
    expect(manrope).toContain("line-gap-override: 0%;");
    expect(manrope).toContain("size-adjust: 103.19%;");
  });

  it("keep Readex Pro's, which the build had although the call said no", () => {
    const readex = face("Readex Pro Fallback");
    expect(readex).toContain("src: local(Arial);");
    expect(readex).toContain("ascent-override: 92.3%;");
    expect(readex).toContain("descent-override: 23.07%;");
    expect(readex).toContain("line-gap-override: 0%;");
    expect(readex).toContain("size-adjust: 108.34%;");
  });

  it("sit outside every layer, as next/font's own did", () => {
    for (const name of ["Manrope Fallback", "Readex Pro Fallback"]) {
      // Depth 1 at the family: inside its own @font-face and nothing else.
      const before = css.slice(0, css.indexOf(`font-family: "${name}"`));
      const depth = (before.match(/\{/g) ?? []).length - (before.match(/\}/g) ?? []).length;
      expect(before.trimEnd().endsWith("@font-face {")).toBe(true);
      expect(depth).toBe(1);
    }
  });
});

describe("the Arabic face", () => {
  it("sets Arabic pages in Readex Pro, then Manrope", () => {
    expect(rule("body:lang(ar)")).toMatch(
      /font-family:\s*var\(--font-arabic\),\s*var\(--font-sans\),\s*sans-serif;/,
    );
  });

  it("is only where Arabic is written, so an English page never fetches it", () => {
    // An Arabic page's body, and the Arabic half of the 404 for an address no
    // page answers, which is in both languages. Not every :lang(ar): an
    // English page's toggle says العربية, and would fetch the face for it.
    const users = css.match(/[^{}]*\{[^{}]*var\(--font-arabic\)/g) ?? [];
    expect(users.map((block) => block.slice(0, block.indexOf("{")).trim())).toEqual([
      "body:lang(ar)",
      "[data-not-found=ways]:lang(ar)",
    ]);
  });

  it("leaves English pages on Manrope", () => {
    // body has more than one rule; the one that sets its face.
    expect(css).toMatch(/(^|[\s}])body\s*\{[^}]*font-family:\s*var\(--font-sans/);
  });
});
