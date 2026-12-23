/**
 * Turns text into particle origins by rasterising it once offscreen in the
 * page's own font and reading back the opaque pixels.
 */

export type Particle = {
  /** Origin, where the particle rests. */
  ox: number;
  oy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Per-particle radius, jittered so the field does not read as a grid. */
  r: number;
  /** Seed for the idle drift, so each particle wanders on its own path. */
  phase: number;
};

type SampleOptions = {
  lines: readonly string[];
  /** Device-pixel width/height of the target canvas. */
  width: number;
  height: number;
  /** Distance in device px between sample points. Lower = denser = slower. */
  gap: number;
  /** CSS font shorthand, e.g. "800 320px Manrope, sans-serif". */
  font: string;
  /** Baseline-to-baseline distance in device px. Required for 2+ lines. */
  lineHeight: number;
};

/**
 * Rasterises `lines` and keeps one particle per `gap`-spaced opaque pixel.
 * Empty when the canvas has no size or no 2D context.
 */
export function sampleText({
  lines,
  width,
  height,
  gap,
  font,
  lineHeight,
}: SampleOptions): Particle[] {
  if (width <= 0 || height <= 0 || lines.length === 0) return [];

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];

  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = font;

  const blockHeight = (lines.length - 1) * lineHeight;
  const firstY = height / 2 - blockHeight / 2;
  lines.forEach((line, index) => {
    ctx.fillText(line, width / 2, firstY + index * lineHeight);
  });

  const { data } = ctx.getImageData(0, 0, width, height);
  const particles: Particle[] = [];

  // Only alpha matters: the paint colour is applied at draw time.
  for (let y = 0; y < height; y += gap) {
    for (let x = 0; x < width; x += gap) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha === undefined || alpha < 128) continue;

      // Jitter, so the field is a swarm rather than a halftone lattice. Modest:
      // with the idle drift on top, more thinned the glyphs.
      const jx = (Math.random() - 0.5) * gap * 0.4;
      const jy = (Math.random() - 0.5) * gap * 0.4;
      const ox = x + jx;
      const oy = y + jy;

      particles.push({
        ox,
        oy,
        x: ox,
        y: oy,
        vx: 0,
        vy: 0,
        // Relative to gap, so dot size keeps in proportion with density.
        r: gap * (0.24 + Math.random() * 0.18),
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  return particles;
}
