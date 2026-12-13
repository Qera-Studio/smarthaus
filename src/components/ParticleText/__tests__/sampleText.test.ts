import { sampleText } from "../sampleText";

// The two ways sampling has nothing to give, which the caller treats as an
// empty field rather than an error. The happy path is ParticleText.test.tsx's.

const options = {
  lines: ["404"],
  width: 300,
  height: 120,
  gap: 3,
  font: "800 100px Manrope, sans-serif",
  lineHeight: 92,
};

afterEach(() => {
  jest.restoreAllMocks();
});

describe("sampleText", () => {
  it.each([
    ["no width", { width: 0 }],
    ["no height", { height: 0 }],
    ["no lines", { lines: [] }],
  ])("returns no particles, and rasterises nothing, for %s", (_case, change) => {
    const getContext = jest.spyOn(HTMLCanvasElement.prototype, "getContext");
    expect(sampleText({ ...options, ...change })).toEqual([]);
    expect(getContext).not.toHaveBeenCalled();
  });

  it("returns no particles where the canvas has no 2D context", () => {
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    expect(sampleText(options)).toEqual([]);
  });
});
