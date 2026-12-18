// The sRGB gamut and 0.1's map (ADR 0008 decision 3): a colour outside sRGB keeps its lightness and hue and loses chroma, found by bisection with a fixed
// number of steps and no early exit, so every build gives the same value. Not CSS Color 4's map. Ported from 0.1's `oklchToRgb`; same epsilon and iterations.
import { linearToSrgb, oklchToLinear } from "./convert.js";
import type { ColourValue, Linear } from "./convert.js";

/** How far past 0 or 1 a linear channel may be and still count as inside sRGB (0.1's). */
export const GAMUT_EPSILON = 1e-6;
/** Bisection steps (0.1's). */
export const GAMUT_ITERATIONS = 24;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Whether a linear sRGB triple is inside the gamut. */
export const inGamut = (lin: Linear): boolean => lin.every((v) => v >= -GAMUT_EPSILON && v <= 1 + GAMUT_EPSILON);

/** The chroma a colour keeps in sRGB: its own when it fits, else the bisection's (lightness and hue held). Lightness is clamped to 0–1 first, as 0.1 does. */
export function mappedChroma(l: number, c: number, h: number): number {
  const L = clamp(l, 0, 1);
  if (inGamut(oklchToLinear(L, c, h))) return c;
  let lo = 0; // chroma 0 is a grey at this lightness: always inside
  let hi = c;
  for (let i = 0; i < GAMUT_ITERATIONS; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(oklchToLinear(L, mid, h))) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** The colour mapped into sRGB: chroma lowered when it must be, lightness (clamped to 0–1), hue and alpha kept. */
export function mapToSrgb(colour: ColourValue): ColourValue {
  const l = clamp(colour.l, 0, 1);
  return { l, c: mappedChroma(l, colour.c, colour.h), h: colour.h, alpha: colour.alpha };
}

/** A colour's sRGB channels, each 0–255 unrounded, after the map (what 0.1's `oklchToRgb` returns). */
export function toRgb255(colour: ColourValue): [number, number, number] {
  const m = mapToSrgb(colour);
  const [r, g, b] = oklchToLinear(m.l, m.c, m.h);
  return [linearToSrgb(clamp(r, 0, 1)) * 255, linearToSrgb(clamp(g, 0, 1)) * 255, linearToSrgb(clamp(b, 0, 1)) * 255];
}

/** How far a channel (gamma-encoded, 0–1) may be outside 0–1 and the colour still count as inside sRGB: under half an 8-bit level (1/510), what the 8-bit value cannot show. */
export const CLIP_TOLERANCE = 1 / 510;

/** The largest distance of a gamma-encoded sRGB channel from 0–1 (0 when the colour is inside). */
export function clipDistance(colour: ColourValue): number {
  const [r, g, b] = oklchToLinear(clamp(colour.l, 0, 1), colour.c, colour.h);
  return Math.max(...[r, g, b].map((v) => { const s = linearToSrgb(v); return Math.max(0, -s, s - 1); }));
}

/**
 * The colour as every output reads it: unchanged when its per-channel clip is under half an 8-bit level (a literal such as `rgb(0 0 250)`, whose four-decimal text sits a
 * hair outside sRGB, is not mapped), else mapped as 0.1 does (`mapToSrgb`). The 0.1 map itself stays exact; the tolerance is here.
 */
export function fitToSrgb(colour: ColourValue): ColourValue {
  const l = clamp(colour.l, 0, 1);
  return clipDistance({ ...colour, l }) < CLIP_TOLERANCE ? { ...colour, l } : mapToSrgb(colour);
}

/** A colour's sRGB channels, each 0–255 unrounded, clipped (not mapped): for a colour `fitToSrgb` has fitted. */
export function clipRgb255(colour: ColourValue): [number, number, number] {
  const [r, g, b] = oklchToLinear(clamp(colour.l, 0, 1), colour.c, colour.h);
  return [linearToSrgb(clamp(r, 0, 1)) * 255, linearToSrgb(clamp(g, 0, 1)) * 255, linearToSrgb(clamp(b, 0, 1)) * 255];
}
