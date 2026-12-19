// Colour reading for the parity checks: an engine's computed colour text (`rgb()`, `color(srgb …)`, `oklch()`, `oklab()`) into OKLab, the ΔE between two colours (OKLab distance × 100, the unit of the 0.05 tolerance in ADR 0008
// decision 3) and an 8-bit sRGB reading. The matrices are Ottosson's, as core's (`core/colour/convert.ts`); this file reads no core code, so it is a second implementation of the conversions the test holds the build against.

export interface Lab {
  l: number;
  a: number;
  b: number;
  alpha: number;
}

const srgbToLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const linearToSrgb = (c: number): number => (c >= 0.0031308 ? 1.055 * Math.pow(c, 1 / 2.4) - 0.055 : 12.92 * c);

function linearToLab(r: number, g: number, b: number, alpha: number): Lab {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, alpha };
}

/** Linear-light sRGB of an OKLab colour (outside 0 to 1 when the colour is outside sRGB). */
export function labToLinear(c: { l: number; a: number; b: number }): [number, number, number] {
  const l_ = c.l + 0.3963377774 * c.a + 0.2158037573 * c.b;
  const m_ = c.l - 0.1055613458 * c.a - 0.0638541728 * c.b;
  const s_ = c.l - 0.0894841775 * c.a - 1.291485548 * c.b;
  const L = l_ ** 3;
  const M = m_ ** 3;
  const S = s_ ** 3;
  return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
}

/** A model colour (lightness 0-1, chroma, hue in degrees, alpha) as OKLab. */
export function fromOklch(c: { l: number; c: number; h: number; alpha?: number }): Lab {
  const h = (c.h * Math.PI) / 180;
  return { l: c.l, a: c.c * Math.cos(h), b: c.c * Math.sin(h), alpha: c.alpha ?? 1 };
}

/** ΔE OK × 100: the distance between two colours in OKLab, alpha apart. */
export const deltaE = (x: Lab, y: Lab): number => 100 * Math.hypot(x.l - y.l, x.a - y.a, x.b - y.b);

const NUM = "(-?[\\d.]+(?:e-?\\d+)?%?|none)";
/** A number or percentage; `none` is an error (a missing lightness, chroma or alpha is not a value the checks can compare). Only a hue may be `none` (read as 0). */
const part = (s: string): number => {
  if (s === "none") throw new Error("a computed colour with a missing (none) component other than hue");
  return s.endsWith("%") ? parseFloat(s) / 100 : parseFloat(s);
};
const alphaOf = (s: string | undefined): number => (s === undefined ? 1 : part(s));
const slash = "(?:\\s*/\\s*" + NUM + ")?";

/** An engine's computed colour as OKLab. Throws on a form it does not know, so a new serialisation fails loudly instead of reading as a wrong colour. */
export function parseComputed(text: string): Lab {
  const t = text.trim();
  let m = new RegExp(`^oklch\\(\\s*${NUM}\\s+${NUM}\\s+${NUM}${slash}\\s*\\)$`).exec(t);
  if (m) {
    const h = m[3] === "none" ? 0 : parseFloat(m[3]!);
    return fromOklch({ l: part(m[1]!), c: m[2]!.endsWith("%") ? (parseFloat(m[2]!) / 100) * 0.4 : part(m[2]!), h, alpha: alphaOf(m[4]) });
  }
  m = new RegExp(`^oklab\\(\\s*${NUM}\\s+${NUM}\\s+${NUM}${slash}\\s*\\)$`).exec(t);
  if (m) return { l: part(m[1]!), a: part(m[2]!), b: part(m[3]!), alpha: alphaOf(m[4]) };
  m = new RegExp(`^color\\(\\s*srgb\\s+${NUM}\\s+${NUM}\\s+${NUM}${slash}\\s*\\)$`).exec(t);
  if (m) return linearToLab(srgbToLinear(part(m[1]!)), srgbToLinear(part(m[2]!)), srgbToLinear(part(m[3]!)), alphaOf(m[4]));
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[/,]\s*([\d.]+%?))?\s*\)$/.exec(t);
  if (m) return linearToLab(srgbToLinear(parseFloat(m[1]!) / 255), srgbToLinear(parseFloat(m[2]!) / 255), srgbToLinear(parseFloat(m[3]!) / 255), alphaOf(m[4]));
  throw new Error(`the colour ${JSON.stringify(text)} is in a form the parity reader does not know`);
}

/** The 8-bit sRGB channels a colour paints as: clipped per channel, rounded. */
export function rgb255(c: Lab): [number, number, number] {
  return labToLinear(c).map((v) => Math.round(Math.min(1, Math.max(0, linearToSrgb(Math.min(1, Math.max(0, v))))) * 255)) as [number, number, number];
}

/** The channels of `#rrggbb` or `#rrggbbaa`, and the alpha (0-1). */
export function readHex(hex: string): { rgb: [number, number, number]; alpha: number } {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/.exec(hex);
  if (!m) throw new Error(`not a hex colour: ${hex}`);
  return { rgb: [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)], alpha: m[4] === undefined ? 1 : parseInt(m[4], 16) / 255 };
}

/** The 8-bit channels of a computed `rgb()` or `color(srgb …)` colour, read as the engine wrote them (no conversion of ours): rounded, so a clipped or converted value is what the engine's own sRGB conversion gave. */
export function srgb255(text: string): [number, number, number] {
  const t = text.trim();
  let m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(t);
  if (m) return [Math.round(parseFloat(m[1]!)), Math.round(parseFloat(m[2]!)), Math.round(parseFloat(m[3]!))];
  m = /^color\(\s*srgb\s+([-\d.e]+)\s+([-\d.e]+)\s+([-\d.e]+)/.exec(t);
  if (m) return [parseFloat(m[1]!), parseFloat(m[2]!), parseFloat(m[3]!)].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)) as [number, number, number];
  throw new Error(`the colour ${JSON.stringify(text)} is not an sRGB reading`);
}
