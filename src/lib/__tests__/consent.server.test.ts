/**
 * @jest-environment node
 */
import { hasOptOutSignal } from "../consent";

// Node 21 and later give the server a navigator, so the "no navigator" guard
// no longer covers a server render: what does is the window check after it.
describe("the browser's opt-out signal, on a server", () => {
  it("reads as none where there is a navigator but no window", () => {
    expect(typeof navigator).toBe("object");
    expect(typeof window).toBe("undefined");
    expect(hasOptOutSignal()).toBe(false);
  });
});
