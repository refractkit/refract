// Printing-side helpers for CSS-family printers (ADR 0008 d3: a kind describes its value neutrally, the printer spells it). A property as the theme wrote it (camelCase)
// becomes CSS's, and a number in a declaration gets its unit by the property (step 72 section 5). Not part of core: no kind or subsystem imports this. No entry re-exports it yet: `printCssNumber` sits in core/kinds.ts beside the grammar, which the adapter entry must not pull in (size); the CSS printer (M1.T4) settles where it goes.
import { clipRgb255, fitToSrgb } from "./core/colour/gamut.js";
import { alphaOf, oklchText } from "./core/colour/text.js";
import type { ColourValue } from "./core/colour/convert.js";
import { printCssNumber } from "./core/kinds.js";
import type { PrintSettings } from "./core/kinds.js";
import type { Expr } from "./core/model/types.js";
export { valueAt } from "./core/build/values.js";

/** `backgroundColor` → `background-color`; `WebkitMask` → `-webkit-mask`; `msTransform` → `-ms-transform`. */
export function cssPropertyName(camel: string): string {
  const dashed = camel.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  return /^(Webkit|Moz|O)[A-Z]/.test(camel) || /^ms[A-Z]/.test(camel) ? `-${dashed.replace(/^-/, "")}` : dashed;
}

/** The expression a declaration's value prints as: a literal number by the property's unit rule, other literal text as written, a reference or a join as itself. */
export function cssDeclarationValue(property: string, e: Expr, s: PrintSettings = {}): Expr {
  if (e.kind !== "literal") return e;
  const v = e.value as { kind: string; value?: unknown; text?: string };
  const n = v.kind === "number" ? v.value : undefined;
  if (typeof n === "number") return { kind: "literal", value: { kind: "css", text: printCssNumber(property, n, s) } };
  const t = v.kind === "css" ? v.text : typeof v.value === "string" ? v.value : undefined;
  return t === undefined ? e : { kind: "literal", value: { kind: "css", text: t } };
}

// ---- colour text (ADR 0008 decision 3, "one rule per output class"): a colour fitted into sRGB, printed in a format. The maths and the map are core's (`core/colour`); the spelling is here.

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
