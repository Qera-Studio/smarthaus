/**
 * @jest-environment node
 */
import { lang } from "next/root-params";
import { requestLocale } from "../request-locale";

// jest.setup.ts answers "en" for every page; each case here says otherwise once.
describe("the language of the page being rendered", () => {
  it("is Arabic under /ar", async () => {
    jest.mocked(lang).mockResolvedValueOnce("ar");
    expect(await requestLocale()).toBe("ar");
  });

  it("is English for anything the site has no pages in, never the value as given", async () => {
    for (const value of ["fr", "AR", "", undefined]) {
      jest.mocked(lang).mockResolvedValueOnce(value as string);
      expect([value, await requestLocale()]).toEqual([value, "en"]);
    }
  });
});
