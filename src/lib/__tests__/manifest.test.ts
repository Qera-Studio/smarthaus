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

  it.each<[string, (m: any) => void]>([
    [
      "rejects a path that does not resolve under public/hero/",
      (m) => (m.landing.still.desktop = "landing/does-not-exist.avif"),
    ],
    ["rejects an absolute path", (m) => (m.landing.still.desktop = "/hero/landing/front.avif")],
    ["rejects a service missing its poster", (m) => delete m.explorer.services[0].poster],
    ["rejects a poster set to null", (m) => (m.explorer.services[0].poster = null)],
    [
      "rejects a mobile composition missing from a responsive asset",
      (m) => delete m.landing.still.mobile,
    ],
    ["rejects a negative parallax value", (m) => (m.landing.parallax.x = -5)],
    ["rejects an empty services list", (m) => (m.explorer.services = [])],
  ])("%s", (_name, mutate) => {
    const m = valid();
    mutate(m);
    expect(() => sceneManifestSchema.parse(m)).toThrow();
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
