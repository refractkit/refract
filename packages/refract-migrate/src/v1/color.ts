// DTCG colour objects -> the colour strings 0.1's raw theme took (a port of `library/packages/refract/src/dtcg/color.ts`, with the few functions of 0.1's `subsystems/colors/utils.ts` it calls, copied as they were:
// the same rounding and the same gamut rule, so a colour reads back to the string 0.1 read).
import type { DTCGColorObject, DTCGColorSpace } from "./types.js";

type RGBTuple = readonly [number, number, number];

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const roundAlpha = (a: number): number => Math.round(clamp(a, 0, 1) * 1000) / 1000;

const convertHexToRGB = (hex: string): RGBTuple => {
  const sanitized = hex.replace(/^\s*#|\s*$/g, "");
  if (sanitized.length !== 3 && sanitized.length !== 6) throw new Error(`Unsupported hex length: "${sanitized}". Use 3 or 6 digits.`);
  const normalized = sanitized.length === 3 ? sanitized.replace(/(.)/g, "$1$1") : sanitized;
  return [parseInt(normalized.substring(0, 2), 16), parseInt(normalized.substring(2, 4), 16), parseInt(normalized.substring(4, 6), 16)];
};

const convertRgbToHex = (rgb: RGBTuple): string =>
  `#${rgb
    .map((value) => {
      const next = clamp(Math.round(value), 0, 255).toString(16);
      return next.length === 1 ? `0${next}` : next;
    })
    .join("")}`;

const RGB_FN = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i;
const parseColor = (value: string): { rgb: RGBTuple; a: number } => {
  const trimmed = value.trim();
  const fn = RGB_FN.exec(trimmed);
  if (fn) return { rgb: [Number(fn[1]), Number(fn[2]), Number(fn[3])], a: fn[4] === undefined ? 1 : roundAlpha(Number(fn[4])) };
  return { rgb: convertHexToRGB(trimmed), a: 1 };
};

const serializeColor = (rgb: RGBTuple, a = 1): string => {
  const alpha = roundAlpha(a);
  const [R, G, B] = rgb.map((c) => clamp(Math.round(c), 0, 255)) as [number, number, number];
  return alpha >= 1 ? `rgb(${R}, ${G}, ${B})` : `rgba(${R}, ${G}, ${B}, ${alpha})`;
};

const HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const isHexColor = (value: string): boolean => HEX_RE.test(value.trim());

const DEG = 180 / Math.PI;
const GAMUT_EPS = 1e-6;
const GAMUT_ITERATIONS = 24;
const linearToSrgb = (c: number): number => (c >= 0.0031308 ? 1.055 * Math.pow(c, 1 / 2.4) - 0.055 : 12.92 * c);
const oklabToLinearRgb = (L: number, a: number, b: number): [number, number, number] => {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
};
/** OKLCH (`L` 0-100) to sRGB 0-255 floats; a chroma outside sRGB is reduced by a fixed-iteration search, `L` and `h` held. */
const oklchToRgb = (color: { L: number; C: number; h: number }): RGBTuple => {
  const L = clamp(color.L, 0, 100) / 100;
  const hr = color.h / DEG;
  const cosh = Math.cos(hr);
  const sinh = Math.sin(hr);
  const linearAt = (c: number): [number, number, number] => oklabToLinearRgb(L, c * cosh, c * sinh);
  const inGamut = (lin: [number, number, number]): boolean => lin.every((v) => v >= -GAMUT_EPS && v <= 1 + GAMUT_EPS);
  let lin = linearAt(color.C);
  if (!inGamut(lin)) {
    let lo = 0;
    let hi = color.C;
    for (let i = 0; i < GAMUT_ITERATIONS; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(linearAt(mid))) lo = mid;
      else hi = mid;
    }
    lin = linearAt(lo);
  }
  return [linearToSrgb(clamp(lin[0], 0, 1)) * 255, linearToSrgb(clamp(lin[1], 0, 1)) * 255, linearToSrgb(clamp(lin[2], 0, 1)) * 255];
};

/** Every colour space the DTCG 2025.10 Color module defines. */
export const DTCG_COLOR_SPACES: ReadonlySet<DTCGColorSpace> = new Set<DTCGColorSpace>(["srgb", "srgb-linear", "hsl", "hwb", "lab", "lch", "oklab", "oklch", "display-p3", "a98-rgb", "prophoto-rgb", "rec2020", "xyz-d65", "xyz-d50"]);

/** The spaces 0.1 converted natively; a colour in any other space is read through its `hex` fallback, or rejected when it has none. */
export const NATIVE_COLOR_SPACES: ReadonlySet<DTCGColorSpace> = new Set<DTCGColorSpace>(["srgb", "srgb-linear", "hsl", "hwb", "oklab", "oklch"]);

/** HSL (h in degrees, s/l 0-100) -> sRGB 0-1. */
const hslToSrgb = (h: number, s: number, l: number): [number, number, number] => {
  const S = s / 100;
  const L = l / 100;
  const f = (n: number): number => {
    const k = (n + h / 30) % 12;
    const a = S * Math.min(L, 1 - L);
    return L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
};

/** HWB (h in degrees, w/b 0-100) -> sRGB 0-1. */
const hwbToSrgb = (h: number, w: number, b: number): [number, number, number] => {
  const W = w / 100;
  const B = b / 100;
  if (W + B >= 1) {
    const grey = W / (W + B);
    return [grey, grey, grey];
  }
  return hslToSrgb(h, 100, 50).map((c) => c * (1 - W - B) + W) as [number, number, number];
};

/** A DTCG colour object in a native space to an sRGB `[r, g, b]` (0-255); undefined for any other space. A `"none"` component reads as 0. */
export const colorObjectToRgb = (color: DTCGColorObject): RGBTuple | undefined => {
  const [c0, c1, c2] = color.components.map((c) => (c === "none" ? 0 : c)) as [number, number, number];
  const to255 = (rgb: [number, number, number]): RGBTuple => rgb.map((c) => Math.min(1, Math.max(0, c)) * 255) as unknown as RGBTuple;
  switch (color.colorSpace) {
    case "srgb":
      return to255([c0, c1, c2]);
    case "srgb-linear":
      return to255([linearToSrgb(c0), linearToSrgb(c1), linearToSrgb(c2)]);
    case "hsl":
      return to255(hslToSrgb(c0, c1, c2));
    case "hwb":
      return to255(hwbToSrgb(c0, c1, c2));
    case "oklch":
      return oklchToRgb({ L: c0 * 100, C: c1, h: c2 });
    case "oklab": {
      let h = (Math.atan2(c2, c1) * 180) / Math.PI;
      if (h < 0) h += 360;
      return oklchToRgb({ L: c0 * 100, C: Math.sqrt(c1 * c1 + c2 * c2), h });
    }
    default:
      return undefined;
  }
};

/** A 2024-draft colour string (`#hex` / `rgb()` / `rgba()`) -> a 2025.10 sRGB colour object, or undefined for any other CSS colour syntax (kept as a string). */
export const colorStringToObject = (value: string): DTCGColorObject | undefined => {
  let parsed: { rgb: RGBTuple; a: number };
  try {
    parsed = parseColor(value);
  } catch {
    return undefined;
  }
  const [r, g, b] = parsed.rgb;
  const round = (c: number): number => Math.round((c / 255) * 10000) / 10000;
  return { colorSpace: "srgb", components: [round(r), round(g), round(b)], ...(parsed.a < 1 ? { alpha: parsed.a } : {}), hex: convertRgbToHex(parsed.rgb) };
};

/** The sRGB value 0.1 read for a colour object: its native conversion, else its `hex` fallback. */
export const colorObjectRgb = (color: DTCGColorObject): RGBTuple | undefined => colorObjectToRgb(color) ?? (typeof color.hex === "string" && isHexColor(color.hex) ? convertHexToRGB(color.hex) : undefined);

/** A colour object as the colour string 0.1's raw theme took: `#hex` when opaque, `rgba()` when not. */
export const colorObjectToString = (color: DTCGColorObject, rgb: RGBTuple): string => {
  const a = color.alpha ?? 1;
  if (a < 1) return serializeColor(rgb, a);
  return color.colorSpace === "srgb" && typeof color.hex === "string" && isHexColor(color.hex) ? color.hex : convertRgbToHex(rgb);
};
