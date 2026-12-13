jest.mock("../lib/trusted-types", () => ({ installDefaultPolicy: jest.fn() }));

import { installDefaultPolicy } from "../lib/trusted-types";

it("installs Trusted Types' default policy as Next loads it, before hydration", async () => {
  expect(installDefaultPolicy).not.toHaveBeenCalled();
  await import("../instrumentation-client");
  expect(installDefaultPolicy).toHaveBeenCalledTimes(1);
});
