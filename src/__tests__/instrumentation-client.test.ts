jest.mock("../lib/trusted-types", () => ({ installDefaultPolicy: jest.fn() }));

import { installDefaultPolicy } from "../lib/trusted-types";

it("installs Trusted Types' default policy as Next loads it, before hydration", async () => {
  expect(installDefaultPolicy).not.toHaveBeenCalled();
  await import("../instrumentation-client");
  expect(installDefaultPolicy).toHaveBeenCalledTimes(1);
});

// The stylesheet fades what the router puts in while the mark is there
// (globals.scss, "The page fade"; Shivanshu, 2026-12-19).
describe("as the router starts for another page", () => {
  const marked = () => document.documentElement.hasAttribute("data-page-fade");
  const start = async (type: "push" | "replace" | "traverse") =>
    (await import("../instrumentation-client")).onRouterTransitionStart("/contact", type);

  beforeEach(() => document.documentElement.removeAttribute("data-page-fade"));

  it("carries no mark until then, so a page loaded whole never fades", async () => {
    await import("../instrumentation-client");
    expect(marked()).toBe(false);
  });

  it.each(["push", "replace"] as const)("marks <html> on a %s", async (type) => {
    await start(type);
    expect(marked()).toBe(true);
    // A second page after the first keeps it.
    await start(type);
    expect(marked()).toBe(true);
  });

  it("takes the mark off going back or forward, to a page already seen", async () => {
    await start("push");
    await start("traverse");
    expect(marked()).toBe(false);
  });
});
