import "@testing-library/jest-dom";

// jsdom has no Element.scrollTo, which HardwareStage calls on mount. A no-op:
// a test that cares spies on it. Node-environment suites have no Element.
if (typeof Element !== "undefined" && typeof Element.prototype.scrollTo !== "function") {
  Element.prototype.scrollTo = function scrollTo() {};
}

// Nor has it Element.getAnimations: nothing animates, so there are none. A test
// that cares gives its element its own.
if (typeof Element !== "undefined" && typeof Element.prototype.getAnimations !== "function") {
  Element.prototype.getAnimations = () => [];
}

// jsdom has no CSS.supports. Most browsers can follow the scroll in CSS, which
// is what the nav asks, so the answer is yes; a test of one that cannot says no.
if (typeof CSS !== "undefined" && typeof CSS.supports !== "function") {
  CSS.supports = () => true;
}

// Console guard: a React warning in a test is a bug, so it fails the test that
// caused it. A test that expects a log says so, and asserts on it:
//   const spy = jest.spyOn(console, "error").mockImplementation(() => {});
//   ...
//   expect(spy).toHaveBeenCalledWith(...);
// A spy installed by the test replaces the guard for that test only.

type Level = "error" | "warn";
const LEVELS: Level[] = ["error", "warn"];
const originals = new Map<Level, (...args: unknown[]) => void>();
let captured: string[] = [];

beforeEach(() => {
  captured = [];
  for (const level of LEVELS) {
    originals.set(level, console[level]);
    console[level] = (...args: unknown[]) => {
      captured.push(`console.${level}: ${args.map(String).join(" ")}`);
    };
  }
});

afterEach(() => {
  const leaked = captured;
  captured = [];
  for (const level of LEVELS) {
    const original = originals.get(level);
    if (original) console[level] = original;
  }
  if (leaked.length > 0) {
    throw new Error(
      `Unexpected console output. Fix the cause, or spy on console and assert on it:\n${leaked.join("\n")}`,
    );
  }
});

// Every suite reads the seed instead of Sanity (ESM Jest cannot load, and no
// network in a unit test): the ci dataset's content, in getDoc's shape.
// src/sanity/__tests__/fetch.test.ts unmocks it.
jest.mock("./src/sanity/fetch", () => {
  const { seedDoc, seedDocs } = jest.requireActual("./sanity/seed");
  return {
    getDoc: jest.fn(async (id: string, locale?: string) => seedDoc(id, locale)),
    getDocs: jest.fn(async (type: string, locale?: string) => seedDocs(type, locale)),
  };
});

// The page's language, which Next generates from the [lang] route at build:
// English, unless a test sets jest.mocked(lang).mockResolvedValue("ar").
jest.mock("next/root-params", () => ({ lang: jest.fn(async () => "en") }), { virtual: true });

// The app router, which only Next's own tree provides: a push that goes
// nowhere. One object, as Next's is, so an effect that names it runs once. A
// test that cares where it was sent mocks its own.
jest.mock("next/navigation", () => {
  const router = { push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() };
  return { ...jest.requireActual("next/navigation"), useRouter: () => router };
});

// The Studio's click-to-edit overlay, mounted by the root layout in draft
// mode only. ESM that Jest cannot load; e2e/preview.spec.ts covers the real one.
jest.mock("next-sanity/visual-editing", () => ({ VisualEditing: () => null }));
