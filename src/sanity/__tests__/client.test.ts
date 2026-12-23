// The Content Lake client's own settings. next-sanity is ESM, which Jest
// cannot load, so createClient hands back the config it was given.
import { createClient } from "next-sanity";
import { SANITY_TIMEOUT_MS, client } from "../client";

jest.mock("next-sanity", () => ({ createClient: jest.fn((config: unknown) => config) }));

describe("the Sanity client", () => {
  it("gives a read ten seconds, not the library's five minutes", () => {
    expect(SANITY_TIMEOUT_MS).toBe(10_000);
    expect(client).toMatchObject({ timeout: SANITY_TIMEOUT_MS });
  });

  it("reads the live API's published documents, with no token", () => {
    expect(client).toMatchObject({ useCdn: false, perspective: "published" });
    expect(client).not.toHaveProperty("token");
    expect(jest.mocked(createClient)).toHaveBeenCalledTimes(1);
  });
});
