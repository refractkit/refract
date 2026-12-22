// The colour maths `migrate` needs (step 216a): a copy of 0.1's OKLCH functions (`subsystems/colors/utils.ts`, Ottosson's public-domain matrices), which 0.2's `shift`, `adjust` and ladder
// curves also run. It is used for two things only: to tell whether a 0.2 form reproduces a 0.1 value (a ladder's curve, an `algorithm`), and to measure a colour that moved (the report's
// colour table, ΔE in OKLab ×100). Core's own maths is not a public entry, and a tool package may not import a deep path.

export type Rgb = readonly [number, number, number];
/** An OKLCH colour: `L` 0–100, `C` chroma, `h` degrees. */
export interface Oklch {
  L: number;
  C: number;
  h: number;
}
export interface Colour {
  rgb: Rgb;
  a: number;
}

const DEG = 180 / Math.PI;
const EPS = 1e-6;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const toSrgb = (c: number): number => (c >= 0.0031308 ? 1.055 * Math.pow(c, 1 / 2.4) - 0.055 : 12.92 * c);

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGB_FN = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i;

/** A colour a 0.1 theme can hold as a tuple or a string of the forms migrate measures (hex, `rgb()`/`rgba()`); anything else (a keyword, `oklch()`) is undefined: it is kept as written and not measured. */
export function parseColour(v: unknown): Colour | undefined {
  if (Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === "number")) return { rgb: [v[0] as number, v[1] as number, v[2] as number], a: 1 };
  if (typeof v !== "string") return undefined;
  const s = v.trim();
  const h = HEX.exec(s);
  if (h) {
    const x = h[1]!.length === 3 ? h[1]!.replace(/(.)/g, "$1$1") : h[1]!;
    return { rgb: [parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16)], a: 1 };
  }
  const f = RGB_FN.exec(s);
  if (f) return { rgb: [Number(f[1]), Number(f[2]), Number(f[3])], a: f[4] === undefined ? 1 : Number(f[4]) };
  return undefined;
}

/** `#rrggbb`, each channel rounded and clamped. */
export function toHex(rgb: Rgb): string {
  return `#${rgb.map((c) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, "0")).join("")}`;
}

function oklab(rgb: Rgb): { L: number; a: number; b: number } {
  const [lr, lg, lb] = rgb.map((c) => toLinear(c / 255)) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s };
}

export function toOklch(rgb: Rgb): Oklch {
  const lab = oklab(rgb);
  let h = Math.atan2(lab.b, lab.a) * DEG;
  if (h < 0) h += 360;
  return { L: lab.L * 100, C: Math.sqrt(lab.a * lab.a + lab.b * lab.b), h };
}

const linearAt = (L: number, C: number, hr: number): [number, number, number] => {
  const a = C * Math.cos(hr);
  const b = C * Math.sin(hr);
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
};

/** Back to sRGB (unquantized 0–255); an out-of-gamut chroma is lowered by 24 bisections, lightness and hue held, as 0.1 does. */
export function fromOklch(c: Oklch): Rgb {
  const L = clamp(c.L, 0, 100) / 100;
  const hr = c.h / DEG;
  const inside = (lin: readonly number[]): boolean => lin.every((v) => v >= -EPS && v <= 1 + EPS);
  let lin = linearAt(L, c.C, hr);
  if (!inside(lin)) {
    let lo = 0;
    let hi = c.C;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inside(linearAt(L, mid, hr))) lo = mid;
      else hi = mid;
    }
    lin = linearAt(L, lo, hr);
  }
  return lin.map((v) => toSrgb(clamp(v, 0, 1)) * 255) as unknown as Rgb;
}

/** 0.1's `lighten`/`darken` (a signed lightness shift, = 0.2's `shift`): returns the quantized colour as hex. */
export function shiftHex(rgb: Rgb, points: number): string {
  const c = toOklch(rgb);
  return toHex(fromOklch({ ...c, L: clamp(c.L + points, 0, 100) }));
}

/** 0.1's `setL` / 0.2's `adjust: { l }`: an absolute lightness, hue and chroma held. */
export function setLightnessHex(rgb: Rgb, L: number): string {
  const c = toOklch(rgb);
  return toHex(fromOklch({ ...c, L: clamp(L, 0, 100) }));
}

/** The colour difference of two colours: the OKLab distance times 100 (about 1 is a just-noticeable difference). */
export function deltaE(a: Rgb, b: Rgb): number {
  const x = oklab(a);
  const y = oklab(b);
  return 100 * Math.sqrt((x.L - y.L) ** 2 + (x.a - y.a) ** 2 + (x.b - y.b) ** 2);
}

/** The colour as one hex string for the colour table (alpha dropped: the table is about lightness and hue). */
export const hexOf = (v: unknown): string | undefined => {
  const c = parseColour(v);
  return c && toHex(c.rgb);
};

/** A colour with its opacity. */
export type Col = Colour;
const wrap = (h: number): number => ((h % 360) + 360) % 360;
/** 0.2's `shift` (and 0.1's `lighten`/`darken`): lightness points, hue and chroma held. */
export function shiftCol(c: Col, points: number): Col {
  const o = toOklch(c.rgb);
  return { rgb: fromOklch({ ...o, L: clamp(o.L + points, 0, 100) }), a: c.a };
}
/** 0.2's `adjust` (0.1's `adjust`, `setL`, `rotateHue`): an absolute lightness, a chroma multiplier, a hue turn. */
export function adjustCol(c: Col, d: { l?: number; c?: number; h?: number }): Col {
  const o = toOklch(c.rgb);
  return { rgb: fromOklch({ L: d.l === undefined ? o.L : clamp(d.l, 0, 100), C: d.c === undefined ? o.C : Math.max(0, o.C * d.c), h: d.h === undefined ? o.h : wrap(o.h + d.h) }), a: c.a };
}
/** The colour as the `#rrggbb` the colour table shows. */
export const hexCol = (c: Col): string => toHex(c.rgb);
