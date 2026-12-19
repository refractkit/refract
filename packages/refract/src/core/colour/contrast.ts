// Contrast, ported from 0.1's audit (0.1 `subsystems/colors/audit.ts`; moved to core for `checks`, step 150b): the WCAG 2 ratio and the APCA Lc (0.98G-4g, constants pinned there), over 8-bit sRGB channels. A colour is
// judged as the mapped colour the build prints (ADR 0008 decision 3, question 74), as a tuple of whole 0–255 channels, as 0.1 judged its quantized strings.
import { fitToSrgb, toRgb255 } from "./gamut.js";
import type { ColourValue } from "./convert.js";

export type Rgb = readonly [number, number, number];

/** The channels the build prints for a colour: mapped into sRGB, whole 0–255. */
export const rgbOf = (c: ColourValue): Rgb => {
  const [r, g, b] = toRgb255(fitToSrgb(c));
  return [Math.round(r), Math.round(g), Math.round(b)];
};

const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const luminance = ([r, g, b]: Rgb): number => 0.2126 * lin(r / 255) + 0.7152 * lin(g / 255) + 0.0722 * lin(b / 255);

/** WCAG 2 contrast ratio (1–21), order-independent. */
export function wcagRatio(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const APCA = {
  mainTRC: 2.4,
  sRco: 0.2126729, sGco: 0.7151522, sBco: 0.072175,
  normBG: 0.56, normTXT: 0.57, revTXT: 0.62, revBG: 0.65,
  blkThrs: 0.022, blkClmp: 1.414,
  scaleBoW: 1.14, loBoWoffset: 0.027,
  scaleWoB: 1.14, loWoBoffset: 0.027,
  deltaYmin: 0.0005, loClip: 0.1,
} as const;
const apcaY = ([r, g, b]: Rgb): number => APCA.sRco * Math.pow(r / 255, APCA.mainTRC) + APCA.sGco * Math.pow(g / 255, APCA.mainTRC) + APCA.sBco * Math.pow(b / 255, APCA.mainTRC);

/** Signed APCA Lc of `text` over `bg`: positive dark on light, negative light on dark. */
export function apcaLc(text: Rgb, bg: Rgb): number {
  const clamp = (y: number): number => (y > APCA.blkThrs ? y : y + Math.pow(APCA.blkThrs - y, APCA.blkClmp));
  const yTxt = clamp(apcaY(text));
  const yBg = clamp(apcaY(bg));
  if (Math.abs(yBg - yTxt) < APCA.deltaYmin) return 0;
  let out: number;
  if (yBg > yTxt) {
    const sapc = (Math.pow(yBg, APCA.normBG) - Math.pow(yTxt, APCA.normTXT)) * APCA.scaleBoW;
    out = sapc < APCA.loClip ? 0 : sapc - APCA.loBoWoffset;
  } else {
    const sapc = (Math.pow(yBg, APCA.revBG) - Math.pow(yTxt, APCA.revTXT)) * APCA.scaleWoB;
    out = sapc > -APCA.loClip ? 0 : sapc + APCA.loWoBoffset;
  }
  return out * 100;
}
