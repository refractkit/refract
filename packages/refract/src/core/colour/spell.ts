// Colour spelling (ADR 0008 decision 3, "one rule per output class"): a colour fitted into sRGB, written in a format. The maths and the map are core's (`colour/gamut`, `colour/text`); the
// spelling is here, and an adapter reaches it through `core.spell` (Q724). CSS-only helpers (a property's name, a number's unit) are the CSS adapter's, not core's.
import { clipRgb255, fitToSrgb } from "./gamut.js";
import { alphaOf, oklchText } from "./text.js";
import type { ColourValue } from "./convert.js";

const channel = (n: number): number => Math.min(255, Math.max(0, Math.round(n)));
const pair = (n: number): string => channel(n).toString(16).padStart(2, "0");

/** `oklch(L C H)` for CSS-printing outputs: four decimals, lightness 0–1, no trailing zeros, ` / alpha` (four decimals) only when translucent; a colour with no chroma prints hue 0. The colour is fitted first. */
export function formatOklch(colour: ColourValue): string {
  return oklchText(fitToSrgb(colour));
}

/** `#rrggbb` (lower case), or `#rrggbbaa` when translucent (an alpha that rounds to 1 at four decimals is opaque): the colour is fitted, then each channel rounded. */
export function formatHex(colour: ColourValue): string {
  const [r, g, b] = clipRgb255(fitToSrgb(colour));
  const a = alphaOf(colour.alpha);
  return `#${pair(r)}${pair(g)}${pair(b)}${a === undefined ? "" : pair(a * 255)}`;
}

/** `rgb(r g b)`, or `rgb(r g b / a)` with the authored alpha (four decimals) when translucent. */
export function formatRgb(colour: ColourValue): string {
  const [r, g, b] = clipRgb255(fitToSrgb(colour));
  const a = alphaOf(colour.alpha);
  return `rgb(${channel(r)} ${channel(g)} ${channel(b)}${a === undefined ? "" : ` / ${a}`})`;
}
