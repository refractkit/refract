// Colour conversions: sRGB ↔ linear light ↔ OKLab ↔ OKLCH (ADR 0008 decision 3). Ported from 0.1 (Björn Ottosson's public-domain matrices, which differ from
// colorjs.io's in the 6th decimal: the golden and Diffract were made with these, so they stay). Dependency-free: nothing here imports another module.

/** A colour in OKLCH: lightness `l` 0–1, chroma `c` ≥ 0, hue `h` in degrees, `alpha` 0–1. The one form the colour kind carries. */
export interface ColourValue {
  readonly l: number;
  readonly c: number;
  readonly h: number;
  readonly alpha: number;
}
/** Linear-light sRGB, each 0–1 (outside 0–1 when the colour is outside sRGB). */
export type Linear = readonly [number, number, number];

export const DEG = 180 / Math.PI;

/** sRGB channel (0–1) → linear light. */
export const srgbToLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
/** Linear light → sRGB channel (0–1). */
export const linearToSrgb = (c: number): number => (c >= 0.0031308 ? 1.055 * Math.pow(c, 1 / 2.4) - 0.055 : 12.92 * c);

/** Linear sRGB → OKLab (`l` 0–1). */
export function linearToOklab(r: number, g: number, b: number): { l: number; a: number; b: number } {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

/** OKLab → linear sRGB (outside 0–1 when the colour is outside sRGB). */
export function oklabToLinear(l: number, a: number, b: number): Linear {
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const L = l_ * l_ * l_;
  const M = m_ * m_ * m_;
  const S = s_ * s_ * s_;
  return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
}

/** sRGB channels (0–1, not 0–255) → OKLCH. The hue is 0–360. */
export function srgbToOklch(r: number, g: number, b: number): { l: number; c: number; h: number } {
  const lab = linearToOklab(srgbToLinear(r), srgbToLinear(g), srgbToLinear(b));
  let h = Math.atan2(lab.b, lab.a) * DEG;
  if (h < 0) h += 360;
  return { l: lab.l, c: Math.sqrt(lab.a * lab.a + lab.b * lab.b), h };
}

/** OKLCH → linear sRGB at a chroma (no mapping): the value may be outside 0–1. */
export function oklchToLinear(l: number, c: number, h: number): Linear {
  const hr = h / DEG;
  return oklabToLinear(l, c * Math.cos(hr), c * Math.sin(hr));
}

/** OKLCH → sRGB channels (0–1, unclamped, no mapping). */
export function oklchToSrgb(l: number, c: number, h: number): [number, number, number] {
  const [r, g, b] = oklchToLinear(l, c, h);
  return [linearToSrgb(r), linearToSrgb(g), linearToSrgb(b)];
}

/** The distance of two colours in OKLab, on the ×100 scale the colour module uses (lightness 0–100): alpha is not part of it. */
export function oklabDistance(a: ColourValue, b: ColourValue): number {
  const ab = (c: ColourValue): [number, number] => [c.c * Math.cos(c.h / DEG), c.c * Math.sin(c.h / DEG)];
  const [a1, b1] = ab(a);
  const [a2, b2] = ab(b);
  return 100 * Math.sqrt((a.l - b.l) ** 2 + (a1 - a2) ** 2 + (b1 - b2) ** 2);
}
