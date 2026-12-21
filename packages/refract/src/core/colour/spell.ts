// Colour spelling (ADR 0008 decision 3, "one rule per output class"): a colour fitted into sRGB, written in a format. The maths and the map are core's (`colour/gamut`, `colour/text`); the
// spelling is here, and an adapter reaches it through `core.spell` (Q724). CSS-only helpers (a property's name, a number's unit) are the CSS adapter's, not core's.
import { clipRgb255, fitToSrgb } from "./gamut.js";
import { channel, formatHex } from "./hex.js";
import { alphaOf, oklchText } from "./text.js";

export { formatHex };
import type { ColourValue } from "./convert.js";


/** `oklch(L C H)` for CSS-printing outputs: four decimals, lightness 0–1, no trailing zeros, ` / alpha` (four decimals) only when translucent; a colour with no chroma prints hue 0. The colour is fitted first. */
export function formatOklch(colour: ColourValue): string {
  return oklchText(fitToSrgb(colour));
}

/** `rgb(r g b)`, or `rgb(r g b / a)` with the authored alpha (four decimals) when translucent. */
export function formatRgb(colour: ColourValue): string {
  const [r, g, b] = clipRgb255(fitToSrgb(colour));
  const a = alphaOf(colour.alpha);
  return `rgb(${channel(r)} ${channel(g)} ${channel(b)}${a === undefined ? "" : ` / ${a}`})`;
}
