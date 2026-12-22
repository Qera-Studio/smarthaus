import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { compile } from "sass";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { FONT_PRELOADS } from "../../lib/fonts";

/**
 * Manrope for the site, Readex Pro for Arabic pages, self-hosted since row 199: next/font/google
 * wrote an @font-face for every subset Google serves, whatever `subsets` said. The faces are
 * globals.scss's own since next/font could not preload by language. What fails quietly is a face
 * coming back, a file the wrong language preloads, a changed font under an old cached name, or
 * fallback metrics that move the text.
 */

const css = compile(join(process.cwd(), "src/styles/globals.scss")).css;
const FONT_DIR = join(process.cwd(), "public/fonts");

/** The declarations of the first rule with exactly this selector. */
const rule = (selector: string) => {
  const at = css.search(new RegExp(`(^|[\\s}])${selector.replace(/[()]/g, "\\$&")}\\s*\\{`));
  if (at < 0) return undefined;
  return css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
};

/** Every face with a file of its own: its family, file, range and weight, in stylesheet order. */
const faces = [...css.matchAll(/@font-face \{([^}]*)\}/g)]
  .map(([, body = ""]) => ({
    body,
    family: body.match(/font-family: ([^;]+);/)?.[1],
    file: body.match(/src: url\("\/fonts\/([^"]+)"\) format\("woff2"\);/)?.[1],
    range: body.match(/unicode-range: ([^;]+);/)?.[1],
    weight: body.match(/font-weight: ([^;]+);/)?.[1],
  }))
  .filter((face) => face.file);
const face = (file: string) => {
  const found = faces.find((f) => f.file?.startsWith(`${file}.`));
  if (!found) throw new Error(`no face draws from ${file}`);
  return found;
};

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
  it("are exactly the five it uses, each a file of its own, as next/font declared them", () => {
    expect(faces.map((f) => [f.family, f.file?.replace(/\.[0-9a-f]{8}\.woff2$/, "")])).toEqual([
      ["Manrope", "manrope-latin"],
      ["Manrope", "manrope-latin-ext"],
      ["ReadexPro", "readex-pro-arabic"],
      ["ReadexPro", "readex-pro-latin-ext"],
      ["ReadexPro", "readex-pro-latin"],
    ]);
    for (const f of faces) {
      expect(f.body).toContain("font-display: swap;");
      expect(f.body).not.toContain("font-style");
    }
  });

  it("ship no font file beyond them", () => {
    expect(readdirSync(FONT_DIR).sort()).toEqual(faces.map((f) => f.file).sort());
  });

  it("are each named by their content's hash, so a changed font is never served under an old one", () => {
    for (const name of readdirSync(FONT_DIR)) {
      const hash = createHash("sha256")
        .update(readFileSync(join(FONT_DIR, name)))
        .digest("hex");
      expect(name).toBe(name.replace(/\.[0-9a-f]{8}\.woff2$/, `.${hash.slice(0, 8)}.woff2`));
      expect(name).toMatch(/\.[0-9a-f]{8}\.woff2$/);
    }
  });

  it("are WOFF2 files, not a page or a redirect saved under the name", () => {
    for (const f of faces) {
      const head = readFileSync(join(FONT_DIR, f.file ?? "")).subarray(0, 4);
      expect(head.toString("latin1")).toBe("wOF2");
    }
  });

  it("never come from next/font again, whose preload cannot follow the page's language", () => {
    // git grep exits 1, and throws, when nothing outside the tests imports it.
    const importers = () =>
      execFileSync("git", ["grep", "-l", 'from "next/font', "--", "src", ":!**/__tests__/**"]);
    expect(importers).toThrow();
  });

  it("each cover their own subset, Google's range for the four Latin files", () => {
    expect(face("manrope-latin").range).toBe(LATIN);
    expect(face("manrope-latin-ext").range).toBe(LATIN_EXT);
    expect(face("readex-pro-latin").range).toBe(LATIN);
    expect(face("readex-pro-latin-ext").range).toBe(LATIN_EXT);
  });

  it("list for the Arabic file the blocks it draws, not the fifty it has no glyph for", () => {
    expect(face("readex-pro-arabic").range).toBe(
      "U+0600-06FF, U+0750-077F, U+200C-200E, U+2010-2011, U+FB50-FDFF",
    );
  });

  it("leave no Arabic glyph of the file outside its range", () => {
    // next/font's own parser, in a Node of its own since next/jest mocks it. Below U+0300
    // are the letters Google puts in every subset file, which the Latin faces draw.
    const points = execFileSync(process.execPath, [
      "-p",
      `const { default: open } = require("next/dist/compiled/@next/font/dist/fontkit");
       JSON.stringify(open(fs.readFileSync(${JSON.stringify(join(FONT_DIR, face("readex-pro-arabic").file ?? ""))})).characterSet)`,
    ]).toString();
    const drawn = (JSON.parse(points) as number[]).filter((p) => p >= 0x0300 && p !== 0xffff);
    const listed = spans(face("readex-pro-arabic").range ?? "");
    const outside = drawn.filter((point) => !listed.some(([a, b]) => point >= a && point <= b));
    expect(drawn.length).toBeGreaterThan(70);
    expect(outside.map((point) => point.toString(16))).toEqual([]);
  });

  it("reach no Cyrillic, Greek or Vietnamese the five dropped faces held", () => {
    // Greek and Coptic, Cyrillic and its supplements, and Vietnamese beyond Latin Extended.
    const dropped = [
      [0x0370, 0x03ff],
      [0x0400, 0x052f],
      [0x1c80, 0x1c8a],
      [0x1ea0, 0x1ef1],
      [0x2de0, 0x2dff],
      [0xa640, 0xa69f],
    ] as const;
    for (const f of faces) {
      for (const [from, to] of spans(f.range ?? "")) {
        for (const [a, b] of dropped) expect(from > b || to < a).toBe(true);
      }
    }
  });

  it("set the two variables on the root, each with its fallback, as next/font's classes did", () => {
    expect(css).toMatch(
      /(^|\n):root \{\s*--font-sans: Manrope, "Manrope Fallback";\s*--font-arabic: ReadexPro, "Readex Pro Fallback";\s*\}/,
    );
  });

  it("carry the weights of the variable files, so nothing is synthesised", () => {
    for (const f of faces) {
      expect(f.weight).toBe(f.family === "Manrope" ? "200 800" : "160 700");
    }
  });
});

describe("what each language preloads", () => {
  const file = (name: string) => `/fonts/${face(name).file}`;

  it("is Manrope's Latin on an English page, the file its first screen draws with", () => {
    expect(FONT_PRELOADS.en).toEqual([file("manrope-latin")]);
  });

  it("is Readex Pro's Arabic and Latin on an Arabic page, and never Manrope", () => {
    // Found only through the stylesheet, they swapped in late and moved /ar's text (0.13).
    expect(FONT_PRELOADS.ar).toEqual([file("readex-pro-arabic"), file("readex-pro-latin")]);
  });
});

describe("the fallbacks", () => {
  /** An @font-face of the compiled stylesheet by its family. */
  const face = (name: string) =>
    css.match(new RegExp(`@font-face \\{\\s*font-family: "${name}";([^}]*)\\}`))?.[1];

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

  it("sit outside every layer with the faces, as next/font's own did", () => {
    for (const name of ['"Manrope Fallback"', '"Readex Pro Fallback"', "Manrope", "ReadexPro"]) {
      // Depth 1 at the family: inside its own @font-face and nothing else.
      const before = css.slice(0, css.indexOf(`font-family: ${name};`));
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
    // Not every :lang(ar): an English page's toggle says العربية, and would fetch the face for it.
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
