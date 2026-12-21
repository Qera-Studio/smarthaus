import { act, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Hours } from "../../../lib/hours";
import { ChatBox } from "..";

/**
 * The chat box reaches a page only while the chat is on. The box itself has
 * its own suites (ChatBox.test.tsx, ChatBox.ongoing.test.tsx); here it is a
 * stub that counts how often its module is loaded.
 */

let mockLoads = 0;
jest.mock("../ChatBox", () => {
  mockLoads++;
  return {
    ChatBox: ({ alias, whatsapp, hours }: { alias: string; whatsapp: string; hours: Hours }) => (
      <p data-testid="box">{`${alias} ${whatsapp} ${hours.opens}-${hours.closes}`}</p>
    ),
  };
});
jest.mock("next/navigation", () => ({ usePathname: () => "/pricing" }));

const HOURS: Hours = { days: ["Monday"], opens: "09:00", closes: "18:00" };
const source = readFileSync(join(__dirname, "../LazyChatBox.tsx"), "utf8");

describe("the chat box, loaded only while the chat is on", () => {
  it("is what the folder exports, so the layout gets it lazily", () => {
    const index = readFileSync(join(__dirname, "../index.ts"), "utf8");
    expect(index.trim()).toBe('export { ChatBox } from "./LazyChatBox";');
  });

  it("imports the box only on demand: at the top of the module, its type alone", () => {
    expect(source).toMatch(/dynamic\(\(\) => import\("\.\/ChatBox"\)/);
    expect(source).not.toMatch(/^import (?!type )[^\n]*from "\.\/ChatBox"/m);
  });

  it("is a client module, so the import splits into a chunk of its own", () => {
    // next/dynamic splits only from a client component (Next 16's lazy loading guide).
    expect(source.startsWith('"use client";')).toBe(true);
  });

  // Before the chat is on below: the box's module is loaded once at most.
  it.each([undefined, ""])(
    "while the chat is off (alias %p), draws the WhatsApp corner and never loads the box",
    async (alias) => {
      render(<ChatBox hours={HOURS} alias={alias} whatsapp="971543755150" />);
      await act(async () => {});
      expect(screen.getByRole("complementary", { name: "Talk to our team" })).toContainElement(
        screen.getByRole("link", { name: "Message us on WhatsApp (opens in a new tab)" }),
      );
      expect(screen.queryByTestId("box")).toBeNull();
      expect(mockLoads).toBe(0);
    },
  );

  it("while the chat is on, renders the box with every prop it was given, and no corner beside it", async () => {
    render(<ChatBox hours={HOURS} alias="Sara" whatsapp="971543755150" />);
    expect(await screen.findByTestId("box")).toHaveTextContent("Sara 971543755150 09:00-18:00");
    expect(mockLoads).toBe(1);
    expect(screen.queryByRole("complementary")).toBeNull();
  });
});
