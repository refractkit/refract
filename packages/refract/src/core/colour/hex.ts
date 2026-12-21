// A colour as hex (ADR 0008 decision 3), its own leaf (the fit and clip maths only) so a reader of a finished model, the `./query` entry, spells a colour without the `oklch()` speller `spell.ts` also imports.
import type { ColourValue } from "./convert.js";
import { clipRgb255, fitToSrgb } from "./gamut.js";

export const channel = (n: number): number => Math.min(255, Math.max(0, Math.round(n)));
const pair = (n: number): string => channel(n).toString(16).padStart(2, "0");

/** `#rrggbb` (lower case), or `#rrggbbaa` when translucent (an alpha that rounds to 1 at four decimals is opaque): the colour is fitted, then each channel rounded. */
export function formatHex(colour: ColourValue): string {
  const [r, g, b] = clipRgb255(fitToSrgb(colour));
  const a = Math.round(colour.alpha * 10000) / 10000;
  return `#${pair(r)}${pair(g)}${pair(b)}${a >= 1 ? "" : pair(a * 255)}`;
}
