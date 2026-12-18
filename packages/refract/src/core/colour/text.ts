// The one speller of `oklch()` text (ADR 0008 decision 3) and of alpha: a leaf, importing the maths only, so a printer can take it without the parser. Two users: CSS-printing
// outputs (through `adapter-kit.ts`: four decimals, lightness 0–1) and the seed warning's paste text. The paste text is raw-theme grammar (a seed an author writes back),
// which is why the same speller serves both: it is a spelling of the colour, not a CSS-only one.
import type { ColourValue } from "./convert.js";
import { mappedChroma } from "./gamut.js";

/** A number at `places` decimals, as a number (no exponent, never `-0`). */
export const round = (n: number, places: number): number => Math.round(n * 10 ** places) / 10 ** places || 0;
/** A number rounded down at `places` decimals. */
export const floor = (n: number, places: number): number => Math.floor(n * 10 ** places) / 10 ** places || 0;

/** Alpha at four decimals, trailing zeros dropped; undefined when it rounds to 1 (the colour is opaque: no ` / 1`, no `ff`). */
export function alphaOf(alpha: number): number | undefined {
  const a = round(alpha, 4);
  return a >= 1 ? undefined : a;
}

/** Hue in 0–359.9999 after rounding (359.99996 is 0, not 360). */
const hueOf = (h: number): number => {
  const r = round(h, 4);
  return r >= 360 ? round(r - 360, 4) : r < 0 ? round(r + 360, 4) : r;
};

/** The four-decimal parts of a colour: lightness 0–1, chroma, hue. A colour with no chroma, or whose lightness rounds to 0 or 1, has hue 0 (and at 0 or 1 chroma 0 too). */
function parts(c: ColourValue, chroma: number): { l: number; c: number; h: number } {
  const l = round(c.l, 4);
  const ch = l <= 0 || l >= 1 ? 0 : chroma;
  return { l, c: ch, h: ch === 0 ? 0 : hueOf(c.h) };
}

/** `oklch(L C H)` at four decimals, ` / alpha` when translucent. The colour should be inside sRGB already (the printers fit it first). */
export function oklchText(c: ColourValue): string {
  const p = parts(c, round(c.c, 4));
  const a = alphaOf(c.alpha);
  return `oklch(${p.l} ${p.c} ${p.h}${a === undefined ? "" : ` / ${a}`})`;
}

/**
 * The text a seed is pasted as: lightness and hue rounded first, the chroma mapped at those and rounded down, so the written value is inside sRGB and the build
 * reads it as it stands (a chroma mapped at the unrounded lightness can sit outside after the rounding).
 */
export function oklchPaste(c: ColourValue): string {
  const l = round(c.l, 4);
  const h = hueOf(c.h);
  const p = parts(c, floor(mappedChroma(l, c.c, h), 4));
  const a = alphaOf(c.alpha);
  return `oklch(${p.l} ${p.c} ${p.h}${a === undefined ? "" : ` / ${a}`})`;
}
