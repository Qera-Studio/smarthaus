/**
 * @jest-environment node
 */
import manifestJson from "@/content/scene-manifest.json";
import { sceneManifestSchema } from "@/lib/manifest";

// Typed loosely: every case deliberately builds a shape the schema must reject.
/* eslint-disable @typescript-eslint/no-explicit-any */
const valid = (): any => structuredClone(manifestJson);

describe("scene manifest schema", () => {
  it("accepts the committed manifest", () => {
    expect(() => sceneManifestSchema.parse(manifestJson)).not.toThrow();
  });

  // Each case names the issue it must raise, so none passes by failing for another reason.
  const still = ["landing", "still"];
  const poster = ["explorer", "services", 0, "poster"];
  it.each<[string, (m: any) => void, object]>([
    [
      "rejects a path that does not resolve under public/hero/",
      (m) => (m.landing.still.desktop = "landing/does-not-exist.avif"),
      { path: [...still, "desktop"], message: "File does not exist under public/hero/" },
    ],
    [
      "rejects an absolute path",
      (m) => (m.landing.still.desktop = "/hero/landing/front.avif"),
      {
        path: [...still, "desktop"],
        message: "Path must be relative to public/hero/, not absolute",
      },
    ],
    [
      "rejects a service missing its poster",
      (m) => delete m.explorer.services[0].poster,
      { path: poster, code: "invalid_type" },
    ],
    [
      "rejects a poster set to null",
      (m) => (m.explorer.services[0].poster = null),
      { path: poster, code: "invalid_type" },
    ],
    [
      "rejects a mobile composition missing from a responsive asset",
      (m) => delete m.landing.still.mobile,
      { path: [...still, "mobile"], code: "invalid_type" },
    ],
    [
      "rejects a negative parallax value",
      (m) => (m.landing.parallax.x = -5),
      { path: ["landing", "parallax", "x"], code: "too_small" },
    ],
    [
      "rejects an empty services list",
      (m) => (m.explorer.services = []),
      { path: ["explorer", "services"], code: "too_small" },
    ],
  ])("%s", (_name, mutate, issue) => {
    const m = valid();
    mutate(m);
    expect(() => sceneManifestSchema.parse(m)).toThrow();
    expect(sceneManifestSchema.safeParse(m).error?.issues).toContainEqual(
      expect.objectContaining(issue),
    );
  });

  it("rejects a duplicate service id", () => {
    const m = valid();
    m.explorer.services[1].id = m.explorer.services[0].id;
    expect(() => sceneManifestSchema.parse(m)).toThrow(/Duplicate service id/);
  });

  it("allows clips to be null so placeholders degrade to posters", () => {
    const m = valid();
    expect(m.approach.clip).toBeNull();
    expect(() => sceneManifestSchema.parse(m)).not.toThrow();
  });
});
