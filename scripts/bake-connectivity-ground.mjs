// One-shot: draw the grounds of the standards section and of the contact card
// once each, as a picture.
//
//   node scripts/bake-connectivity-ground.mjs
//
// Each ground is Figma's export, bg.svg in its folder under public/landing/: six
// ellipses under a 100px blur. As an SVG, WebKit redraws the blurs at 3x on a
// phone as the section scrolls in, dropping frames. Half size is enough.
//
// Also the picture turned for the Elevate package's tall card:
// ground-portrait.webp (light corner top left) and ground-portrait-right.webp
// (top right). The card takes the one whose light is away from its words.
//
// Drawn by Chromium, not sharp: librsvg's blur put the mean 6 levels darker and
// single pixels 77 off, where Chromium and WebKit agree with each other.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "@playwright/test";

const require = createRequire(import.meta.url);
const sharp = require(require.resolve("sharp", { paths: [require.resolve("next")] }));

const DIR = "public/landing/connectivity";
const OUT = { width: 600, height: 297 };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: OUT });
// The card's ground is light, where 92 shows its blocks.
for (const [dir, quality] of [
  [DIR, 92],
  ["public/landing/contact", 96],
]) {
  const svg = readFileSync(`${dir}/bg.svg`).toString("base64");
  await page.setContent(
    `<body style="margin:0"><img style="display:block" width="${OUT.width}" height="${OUT.height}" src="data:image/svg+xml;base64,${svg}">`,
  );
  await page.locator("img").evaluate((img) => img.decode());
  const info = await sharp(await page.screenshot())
    .removeAlpha()
    .webp({ quality, smartSubsample: true })
    .toFile(`${dir}/ground.webp`);
  console.log(`${dir}/ground.webp ${info.width}x${info.height}, ${info.size} bytes`);
}
await browser.close();

// A quarter turn takes the light corner to the top right. Turned on its
// diagonal, it is at the top left again: sharp mirrors before it turns,
// whatever the order of the calls, so mirrored, then a quarter turn back.
const ground = () => sharp(`${DIR}/ground.webp`);
for (const [name, turned] of [
  ["ground-portrait.webp", ground().flop().rotate(270)],
  ["ground-portrait-right.webp", ground().rotate(90)],
]) {
  const portrait = await turned
    .webp({ quality: 92, smartSubsample: true })
    .toFile(`${DIR}/${name}`);
  console.log(`${name} ${portrait.width}x${portrait.height}, ${portrait.size} bytes`);
}
