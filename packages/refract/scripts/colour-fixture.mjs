// Makes test/fixtures/colour-0.1.json: 0.1's gamut map and sRGB → OKLCH on a fixed grid, so the 0.2 maths is tested against 0.1 without a path outside the repo.
// Run (node 24 reads the .ts file directly):
//   node packages/refract/scripts/colour-fixture.mjs <path to 0.1's packages/refract/src/subsystems/colors/utils.ts> packages/refract/test/fixtures/colour-0.1.json
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const [utilsPath, outPath] = process.argv.slice(2);
if (!utilsPath || !outPath) {
  console.error("usage: node colour-fixture.mjs <0.1 utils.ts> <out.json>");
  process.exit(1);
}
const { oklchToRgb, rgbToOklch } = await import(pathToFileURL(resolve(utilsPath)).href);

const cases = [];
for (const L of [0, 5, 12.5, 20, 30, 40, 50, 60, 70, 80, 90, 97.5, 100])
  for (const C of [0, 0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4])
    for (const h of [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330]) cases.push({ L, C, h });
// Display-P3 primaries and secondaries, and the worked example's seeds, as oklch (L in 0–100)
for (const [L, C, h] of [[64.86, 0.2991, 29.23], [86.64, 0.2948, 142.5], [45.24, 0.3132, 264.1], [96.2, 0.2115, 110.2], [70.2, 0.3225, 328.4], [90.5, 0.1539, 194.7], [51, 0.01, 295], [56, 0.21, 295], [62, 0.18, 245], [60, 0.205, 28], [62, 0.37, 145], [95, 0.37, 10]]) cases.push({ L, C, h });
const map = cases.map(({ L, C, h }) => ({ L, C, h, rgb: oklchToRgb({ L, C, h }) }));
const toOklch = [];
for (const r of [0, 17, 64, 128, 200, 255]) for (const g of [0, 33, 128, 255]) for (const b of [0, 77, 128, 255]) toOklch.push({ rgb: [r, g, b], lch: rgbToOklch([r, g, b]) });
writeFileSync(outPath, JSON.stringify({ source: "0.1 packages/refract/src/subsystems/colors/utils.ts: oklchToRgb (the chroma bisection) and rgbToOklch; made by packages/refract/scripts/colour-fixture.mjs", map, toOklch }));
console.log(map.length, toOklch.length);
