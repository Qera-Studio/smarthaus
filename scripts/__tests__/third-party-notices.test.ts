/**
 * @jest-environment node
 */
// The third-party notices (checklist 101, Legal System §16). The production
// build strips every licence comment, so public/third-party-notices.txt is
// where the notices travel. The rules are proven on a throwaway node_modules
// laid out the way pnpm lays it out. Every build writes the file from the
// node_modules it installed and git never holds it, so it cannot go stale.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  BROWSER_ROOTS,
  FONTS,
  OUTPUT,
  build,
  collect,
  licenceText,
  render,
  resolvePackage,
  NO_TEXT,
  STANDARD_TEXTS,
  authorName,
  standardText,
} from "../third-party-notices.mjs";
import { isolatedEnv } from "../test-support/isolated-env";

const REPO = path.resolve(__dirname, "..", "..");
const SCRIPT = path.resolve(__dirname, "..", "third-party-notices.mjs");

type Pkg = {
  name: string;
  version: string;
  license?: unknown;
  licenses?: unknown;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  files?: Record<string, string>;
};

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "notices-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

/**
 * A package in pnpm's store, `.pnpm/<name>@<version>/node_modules/<name>`, with
 * its dependencies as symlinks beside it. Returns the package's real directory.
 */
function store(pkg: Pkg, links: Record<string, string> = {}) {
  const base = path.join(
    root,
    "node_modules",
    ".pnpm",
    `${pkg.name.replace("/", "+")}@${pkg.version}`,
    "node_modules",
  );
  const dir = path.join(base, pkg.name);
  mkdirSync(dir, { recursive: true });
  const { files = {}, ...json } = pkg;
  writeFileSync(path.join(dir, "package.json"), JSON.stringify(json));
  for (const [name, text] of Object.entries(files)) writeFileSync(path.join(dir, name), text);
  for (const [name, target] of Object.entries(links)) {
    mkdirSync(path.dirname(path.join(base, name)), { recursive: true });
    symlinkSync(target, path.join(base, name));
  }
  return dir;
}

/** A top-level `node_modules/<name>` symlink to a stored package. */
function hoist(name: string, target: string) {
  const link = path.join(root, "node_modules", name);
  mkdirSync(path.dirname(link), { recursive: true });
  symlinkSync(target, link);
}

const MIT = "MIT License\n\nCopyright (c) the authors";
const ids = (roots: string[]) => collect(roots, root).map((p) => `${p.name}@${p.version}`);
const names = (roots: string[]) => collect(roots, root).map((p) => p.name);

describe("resolvePackage: where Node would load a package from", () => {
  it("follows pnpm's symlink to the package's real directory", () => {
    const real = store({ name: "a", version: "1.0.0" });
    hoist("a", real);
    expect(resolvePackage("a", root)).toBe(realpathSync(real));
  });

  it("looks up the tree from a nested directory, as Node does", () => {
    hoist("a", store({ name: "a", version: "1.0.0" }));
    const deep = path.join(root, "src", "lib", "deep");
    mkdirSync(deep, { recursive: true });
    expect(resolvePackage("a", deep)).toMatch(/a@1\.0\.0\/node_modules\/a$/);
  });

  it("resolves a scoped name", () => {
    hoist("@scope/b", store({ name: "@scope/b", version: "2.0.0" }));
    expect(resolvePackage("@scope/b", root)).toMatch(/@scope\+b@2\.0\.0\/node_modules\/@scope\/b$/);
  });

  it("answers null for a package that is nowhere up the tree", () => {
    expect(resolvePackage("not-installed-anywhere-xyz", root)).toBeNull();
  });

  it("passes over a broken link and keeps looking up the tree", () => {
    hoist("a", store({ name: "a", version: "1.0.0" }));
    const nested = path.join(root, "app");
    mkdirSync(path.join(nested, "node_modules"), { recursive: true });
    symlinkSync(path.join(root, "gone"), path.join(nested, "node_modules", "a"));
    expect(resolvePackage("a", nested)).toMatch(/a@1\.0\.0\/node_modules\/a$/);
  });

  it("does not take a directory without a package.json for a package", () => {
    mkdirSync(path.join(root, "node_modules", "half"), { recursive: true });
    expect(resolvePackage("half", root)).toBeNull();
  });
});

describe("collect: the packages in the roots' trees", () => {
  it("walks dependencies through pnpm's sibling links", () => {
    const c = store({ name: "c", version: "3.0.0" });
    const b = store({ name: "b", version: "2.0.0", dependencies: { c: "^3" } }, { c });
    hoist("a", store({ name: "a", version: "1.0.0", dependencies: { b: "^2" } }, { b }));
    expect(ids(["a"])).toEqual(["a@1.0.0", "b@2.0.0", "c@3.0.0"]);
  });

  it("lists a package reached by two paths once", () => {
    const c = store({ name: "c", version: "3.0.0" });
    const b = store({ name: "b", version: "2.0.0", dependencies: { c: "^3" } }, { c });
    hoist(
      "a",
      store({ name: "a", version: "1.0.0", dependencies: { b: "^2", c: "^3" } }, { b, c }),
    );
    expect(collect(["a"], root).filter((p) => p.name === "c")).toHaveLength(1);
  });

  it("lists two versions of one package apart, older first", () => {
    const c1 = store({ name: "c", version: "1.0.0" });
    const c2 = store({ name: "c", version: "10.0.0" });
    hoist("a", store({ name: "a", version: "1.0.0", dependencies: { c: "^10" } }, { c: c2 }));
    hoist("b", store({ name: "b", version: "1.0.0", dependencies: { c: "^1" } }, { c: c1 }));
    expect(ids(["a", "b"])).toEqual(["a@1.0.0", "b@1.0.0", "c@1.0.0", "c@10.0.0"]);
  });

  it("takes the version beside the package over the hoisted one, as Node does", () => {
    hoist("c", store({ name: "c", version: "1.0.0" }));
    const c2 = store({ name: "c", version: "2.0.0" });
    hoist("a", store({ name: "a", version: "1.0.0", dependencies: { c: "^2" } }, { c: c2 }));
    expect(ids(["a"])).toEqual(["a@1.0.0", "c@2.0.0"]);
  });

  it("survives a cycle", () => {
    const aDir = store({ name: "a", version: "1.0.0", dependencies: { b: "1" } });
    const bDir = store({ name: "b", version: "1.0.0", dependencies: { a: "1" } }, { a: aDir });
    symlinkSync(bDir, path.join(path.dirname(aDir), "b"));
    hoist("a", aDir);
    expect(names(["a"])).toEqual(["a", "b"]);
  });

  it("does not follow optional or peer dependencies", () => {
    const native = store({ name: "native-tool", version: "1.0.0" });
    const peer = store({ name: "peer", version: "1.0.0" });
    hoist(
      "a",
      store(
        {
          name: "a",
          version: "1.0.0",
          optionalDependencies: { "native-tool": "1" },
          peerDependencies: { peer: "1" },
        },
        { "native-tool": native, peer },
      ),
    );
    expect(names(["a"])).toEqual(["a"]);
  });

  it("skips a dependency the lockfile left out, since no bundle can hold it", () => {
    hoist(
      "a",
      store({ name: "a", version: "1.0.0", dependencies: { "css-to-react-native": "3" } }),
    );
    expect(names(["a"])).toEqual(["a"]);
  });

  it("fails on a root that is not installed", () => {
    expect(() => collect(["missing-root"], root)).toThrow("missing-root is not installed");
  });

  it("names the licence however package.json gives it", () => {
    const forms: Pkg[] = [
      { name: "s", version: "1.0.0", license: "MIT" },
      { name: "o", version: "1.0.0", license: { type: "BSD-3-Clause" } },
      { name: "l", version: "1.0.0", licenses: [{ type: "MIT" }, { type: "Apache-2.0" }] },
      { name: "p", version: "1.0.0", licenses: ["ISC"] },
      { name: "n", version: "1.0.0" },
    ];
    for (const f of forms) hoist(f.name, store(f));
    const by = Object.fromEntries(
      collect(
        forms.map((f) => f.name),
        root,
      ).map((p) => [p.name, p.license]),
    );
    expect(by).toEqual({
      s: "MIT",
      o: "BSD-3-Clause",
      l: "MIT OR Apache-2.0",
      p: "ISC",
      n: "UNKNOWN",
    });
  });

  it("reads the package's own name and version, not the folder's", () => {
    hoist("alias", store({ name: "real-name", version: "4.5.6" }));
    expect(ids(["alias"])).toEqual(["real-name@4.5.6"]);
  });
});

describe("licenceText: the package's own licence", () => {
  const dirWith = (files: Record<string, string>) => {
    const dir = mkdtempSync(path.join(root, "pkg-"));
    for (const [name, text] of Object.entries(files)) writeFileSync(path.join(dir, name), text);
    return dir;
  };

  it.each(["LICENSE", "LICENCE", "license", "LICENSE.md", "LICENSE.txt", "LICENSE-MIT", "COPYING"])(
    "finds %s",
    (name) => {
      expect(licenceText(dirWith({ [name]: MIT, "index.js": "" }))).toBe(MIT);
    },
  );

  it("ignores files that only start with the word", () => {
    expect(licenceText(dirWith({ "licensed.js": "x", "copyingHelper.js": "y" }))).toBeNull();
  });

  it("answers null for a package with no licence file", () => {
    expect(licenceText(dirWith({ "package.json": "{}" }))).toBeNull();
  });

  it("puts the NOTICE file after the licence, as Apache-2.0 asks", () => {
    expect(licenceText(dirWith({ NOTICE: "Notice text", LICENSE: "Apache License" }))).toBe(
      "Apache License\n\nNotice text",
    );
  });

  it("gives a NOTICE alone when that is all the package ships", () => {
    expect(licenceText(dirWith({ NOTICE: "Notice only" }))).toBe("Notice only");
  });

  it("takes one licence file when there are several, by name", () => {
    expect(licenceText(dirWith({ "LICENSE.md": "md", LICENSE: "plain" }))).toBe("plain");
  });

  it("turns Windows line ends into plain ones and trims the ends", () => {
    expect(licenceText(dirWith({ LICENSE: "\r\nMIT\r\nline two\r\n\r\n" }))).toBe("MIT\nline two");
  });
});

describe("authorName: who holds the copyright, from package.json", () => {
  it.each([
    ["Sanity.io", "Sanity.io"],
    ["Felix Boehm <me@feedic.com>", "Felix Boehm"],
    ["Devon Govett <devongovett@gmail.com> (http://badassjs.com/)", "Devon Govett"],
    ["  Mux, Inc.  ", "Mux, Inc."],
    ["Bjørge Næss", "Bjørge Næss"],
  ])("reads %j as %j", (author, name) => {
    expect(authorName(author)).toBe(name);
  });

  it("reads the name from an author object", () => {
    expect(authorName({ name: "Julian Gruber", email: "mail@juliangruber.com" })).toBe(
      "Julian Gruber",
    );
  });

  it.each([undefined, null, "", "<only@an.email>", { email: "x@y.z" }, {}])(
    "finds no name in %j",
    (author) => {
      expect(authorName(author)).toBeNull();
    },
  );
});

describe("standardText: a licence's text for a package that ships none", () => {
  const bare = (license: string, author: string | null = null) => ({
    name: "pkg",
    license,
    author,
  });

  it.each(STANDARD_TEXTS)("keeps %s's text beside the script", (id) => {
    expect(existsSync(path.join(REPO, "scripts", "notices", `${id}.txt`))).toBe(true);
  });

  it("puts the author in MIT's copyright line, with no year", () => {
    const text = standardText(bare("MIT", "Sanity.io"))!;
    expect(
      text.startsWith("MIT License\n\nCopyright (c) Sanity.io\n\nPermission is hereby granted"),
    ).toBe(true);
    expect(text).not.toMatch(/<year>|<copyright holders>|\b(19|20)\d\d\b/);
  });

  it("puts the author in ISC's copyright line too, whose template differs", () => {
    const text = standardText(bare("ISC", "Felix Boehm"))!;
    expect(text.startsWith("ISC License\n\nCopyright (c) Felix Boehm\n\nPermission to use")).toBe(
      true,
    );
    expect(text).not.toMatch(/<year>|<owner>/);
  });

  it("names the package's authors where package.json names nobody", () => {
    expect(standardText({ name: "client-only", license: "MIT", author: null })).toContain(
      "Copyright (c) the client-only authors\n",
    );
  });

  it("gives Apache-2.0 whole, to its end of terms, without the appendix", () => {
    const text = standardText(bare("Apache-2.0", "AWS SDK for JavaScript Team"))!;
    expect(text.startsWith("Apache License\nVersion 2.0, January 2004")).toBe(true);
    expect(text.endsWith("END OF TERMS AND CONDITIONS")).toBe(true);
    expect(text).not.toContain("APPENDIX");
    expect(text).not.toContain("[yyyy]");
  });

  it.each(["Public Domain", "BSD-3-Clause", "UNKNOWN", "(MIT OR CC0-1.0)"])(
    "has no text for %j",
    (id) => {
      expect(standardText(bare(id, "Someone"))).toBeNull();
    },
  );
});

describe("render: the file's text", () => {
  const font = (name: string, text: string) => {
    const file = path.join(root, `${name}.txt`);
    writeFileSync(file, `${text}\n\n`);
    return { name, file };
  };
  const pkg = (
    name: string,
    version: string,
    files: Record<string, string>,
    license = "MIT",
    author: string | null = null,
  ) => ({ name, version, license, author, dir: store({ name, version, files }) });

  it("lists each font with the OFL text given for it", () => {
    const text = render([], [font("Face One", "Copyright one"), font("Face Two", "Copyright two")]);
    expect(text).toContain("Face One (SIL Open Font License 1.1)\n\nCopyright one\n");
    expect(text).toContain("Face Two (SIL Open Font License 1.1)\n\nCopyright two\n");
  });

  it("claims only that the list holds what reaches the browser, since it holds more", () => {
    const text = render([], []);
    expect(text.startsWith("Third-party notices for smarthaus.ae\n")).toBe(true);
    expect(text.replace(/\s+/g, " ")).toContain(
      "Everything the site sends to your browser is among the fonts, icons and packages below",
    );
    expect(text.replace(/\s+/g, " ")).toContain("some packages here run only on the server");
  });

  it("names Lucide and the two folders of its drawings", () => {
    const text = render([], []);
    expect(text).toContain("Lucide (ISC)");
    expect(text).toContain("/about/icons/");
    expect(text).toContain("/hero/hardware/icons/");
  });

  it("lists packages with one licence text together, once", () => {
    const text = render(
      [
        pkg("a", "1.0.0", { LICENSE: MIT }),
        pkg("b", "2.0.0", { LICENSE: MIT }),
        pkg("c", "1.0.0", { LICENSE: "Other" }),
      ],
      [],
    );
    expect(text).toContain(`a@1.0.0, b@2.0.0\n\n${MIT}\n`);
    expect(text.split(MIT)).toHaveLength(2);
    expect(text).toContain("c@1.0.0\n\nOther\n");
  });

  it("gives a package with no licence file its licence's text, grouped by holder", () => {
    const text = render(
      [
        pkg("one", "1.0.0", {}, "MIT", "Sanity.io"),
        pkg("two", "1.0.0", {}, "MIT", "Sanity.io"),
        pkg("three", "1.0.0", {}, "MIT"),
      ],
      [],
    );
    expect(text).toContain("one@1.0.0, two@1.0.0\n\nMIT License\n\nCopyright (c) Sanity.io\n");
    expect(text).toContain("three@1.0.0\n\nMIT License\n\nCopyright (c) the three authors\n");
    expect(text).not.toContain("ship no licence file");
  });

  it("names, without a text, a package whose licence has none to give", () => {
    const text = render(
      [pkg("jsonify", "0.0.1", {}, "Public Domain"), pkg("odd", "1.0.0", {}, "SEE LICENSE IN x")],
      [],
    );
    expect(text).toContain("These packages ship no licence file");
    expect(text).toContain("jsonify@0.0.1 (Public Domain)\n");
    expect(text).toContain("odd@1.0.0 (SEE LICENSE IN x)\n");
    expect(text).not.toContain("https://spdx.org");
  });

  it("prefers the package's own licence file to the standard text", () => {
    const text = render([pkg("own", "1.0.0", { LICENSE: "Own words" }, "MIT", "Someone")], []);
    expect(text).toContain("own@1.0.0\n\nOwn words\n");
    expect(text).not.toContain("Copyright (c) Someone");
  });

  it("leaves out the no-licence part when every package has one", () => {
    expect(render([pkg("a", "1.0.0", { LICENSE: MIT })], [])).not.toContain("ship no licence file");
  });

  it("ends with one line end and carries no path from the machine it ran on", () => {
    const text = render([pkg("a", "1.0.0", { LICENSE: MIT })], [font("F", "OFL")]);
    expect(text.endsWith("\n")).toBe(true);
    expect(text.endsWith("\n\n")).toBe(false);
    expect(text).not.toContain(root);
  });

  it("is the same text however often it runs", () => {
    const pkgs = [pkg("a", "1.0.0", { LICENSE: MIT })];
    expect(render(pkgs, [])).toBe(render(pkgs, []));
  });
});

describe("the CLI", () => {
  function run(cwd: string, ...args: string[]) {
    const r = spawnSync("node", [SCRIPT, ...args], { encoding: "utf8", cwd, env: isolatedEnv() });
    return { status: r.status, out: r.stdout + r.stderr };
  }

  it("refuses an argument it does not know, with exit 2", () => {
    const { status, out } = run(REPO, "--write");
    expect(status).toBe(2);
    expect(out).toContain("Unknown argument: --write");
  });

  it("fails with exit 2, and writes nothing, where the roots are not installed", () => {
    mkdirSync(path.join(root, "public"), { recursive: true });
    const { status, out } = run(root);
    expect(status).toBe(2);
    expect(out).toMatch(/is not installed/);
    expect(existsSync(path.join(root, OUTPUT))).toBe(false);
  });

  it("writes what build() makes, over a stale file", () => {
    const tree = path.join(root, "repo");
    mkdirSync(path.join(tree, "public"), { recursive: true });
    symlinkSync(path.join(REPO, "node_modules"), path.join(tree, "node_modules"));
    writeFileSync(path.join(tree, OUTPUT), "stale\n");
    const { status, out } = run(tree);
    expect(status).toBe(0);
    expect(out).toContain(`Wrote ${OUTPUT}.`);
    expect(readFileSync(path.join(tree, OUTPUT), "utf8")).toBe(build(REPO));
  });
});

describe("where the file is made", () => {
  // It is made by every build and never committed, so it always lists the
  // node_modules that build installed. e2e/notices.spec.ts reads it back from
  // the built site, and CI's workers job from the Worker.
  const read = (file: string) => readFileSync(path.join(REPO, file), "utf8");

  it("is in public/, so it is served at /third-party-notices.txt", () => {
    expect(OUTPUT).toBe("public/third-party-notices.txt");
  });

  it("is written by `pnpm build` after the policy check and before `next build`", () => {
    const { scripts } = JSON.parse(read("package.json"));
    // The Studio's static build (checklist 264) sits between: the notices name its packages too.
    expect(scripts.build).toBe(
      "node scripts/legal-accuracy.mjs && node scripts/third-party-notices.mjs && pnpm build:studio && next build",
    );
  });

  it("is ignored by git, so no stale copy can be committed", () => {
    expect(read(".gitignore").split("\n")).toContain(`/${OUTPUT}`);
    const tracked = spawnSync("git", ["ls-files", "--", OUTPUT], {
      cwd: REPO,
      encoding: "utf8",
      env: isolatedEnv(),
    });
    expect(tracked.status).toBe(0);
    expect(tracked.stdout).toBe("");
  });

  it("is built by every path that builds the site: each runs `pnpm build`", () => {
    const ci = read(".github/workflows/ci.yml");
    // static and lighthouse directly; e2e through Playwright's web server;
    // workers and the deploy through OpenNext, which runs the build script.
    expect(ci.match(/run: pnpm build$/gm)).toHaveLength(2);
    expect(read("playwright.config.ts")).toMatch(/PLAYWRIGHT=1 pnpm build &&/);
    expect(ci).toContain("run: pnpm cf:build");
    expect(read(".github/workflows/deploy.yml")).toContain("run: pnpm cf:build");
    expect(JSON.parse(read("package.json")).scripts["cf:build"]).toBe(
      "opennextjs-cloudflare build",
    );
    expect(read("open-next.config.ts")).not.toMatch(/buildCommand/);
  });
});

describe("the file the build writes", () => {
  const text = build(REPO);

  it.each(["Manrope", "Readex Pro"])("gives %s's OFL with its copyright line", (name) => {
    expect(text).toContain(`${name} (SIL Open Font License 1.1)`);
    expect(text).toMatch(new RegExp(`Copyright \\d{4} The ${name} Project Authors`));
    expect(text).toContain("SIL OPEN FONT LICENSE Version 1.1");
  });

  it("names Lucide, and gives lucide-react's ISC licence", () => {
    expect(text).toContain("Lucide (ISC)");
    expect(text).toMatch(/lucide-react@[\d.]+/);
    expect(text).toMatch(/ISC License/);
  });

  it.each(BROWSER_ROOTS)("lists %s, a root of what reaches the browser", (name) => {
    expect(text).toMatch(new RegExp(`(^|[\\s,])${name.replace("/", "\\/")}@\\d`, "m"));
  });

  it("leaves no package without a licence's text unless its licence has none", () => {
    const allowed = [...STANDARD_TEXTS, ...NO_TEXT];
    const bare = collect(BROWSER_ROOTS, REPO).filter((p) => licenceText(p.dir) === null);
    expect(
      bare.filter((p) => !allowed.includes(p.license)).map((p) => `${p.name} (${p.license})`),
    ).toEqual([]);
  });

  it("gives every MIT, ISC and Apache-2.0 package without a file its copyright holder", () => {
    // SPDX's placeholders. A package's own Apache LICENSE may keep the
    // appendix's [yyyy]: that is the package's text, given as it ships.
    expect(text).not.toMatch(/<year>|<copyright holders>|<owner>/);
    expect(text).toContain("Copyright (c) the client-only authors\n");
    expect(text).toContain("Copyright (c) Sanity.io\n");
  });

  it("carries no path from the machine it was made on", () => {
    // Some licences mention node_modules in their own words; a path would
    // carry the store's folder, `.pnpm/`, or a home directory.
    expect(text).not.toMatch(/\/Users\/|\/home\/|\.pnpm\//);
    expect(text).not.toContain(REPO);
  });
});

describe("what the file says about the site", () => {
  it("names a licence for each family the site serves, and no other, in src/fonts/", () => {
    // public/fonts/ holds each family's subsets as <family>-<subset>.<hash>.woff2.
    const dir = path.join(REPO, "src", "fonts");
    const families = new Set(
      readdirSync(path.join(REPO, "public", "fonts"))
        .filter((name) => name.endsWith(".woff2"))
        .map((name) => name.replace(/-(latin|latin-ext|arabic)\.[0-9a-f]{8}\.woff2$/, "")),
    );
    expect(families.size).toBe(2);
    const slug = (name: string) => name.toLowerCase().replace(/ /g, "-");
    expect(FONTS.map((f) => slug(f.name)).sort()).toEqual([...families].sort());
    for (const f of FONTS) {
      expect(f.file).toBe(path.join(dir, `${slug(f.name)}-OFL.txt`));
      expect(readFileSync(f.file, "utf8")).toContain("SIL Open Font License, Version 1.1");
    }
  });

  it("puts every Lucide drawing in public/ under one of the two folders it names", () => {
    const svgs: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith(".svg") && /lucide/i.test(readFileSync(full, "utf8")))
          svgs.push(full);
      }
    };
    walk(path.join(REPO, "public"));
    expect(svgs.length).toBeGreaterThan(0);
    for (const svg of svgs) {
      expect(path.relative(path.join(REPO, "public"), svg)).toMatch(
        /^(about\/icons|hero\/hardware\/icons)\//,
      );
    }
  });

  it("takes every root from package.json's dependencies", () => {
    const pkg = JSON.parse(readFileSync(path.join(REPO, "package.json"), "utf8"));
    for (const name of BROWSER_ROOTS) expect(Object.keys(pkg.dependencies)).toContain(name);
  });
});
