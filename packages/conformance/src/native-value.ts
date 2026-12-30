// A style value as a target with no cascade holds it (a number of points, a string), as the suite's `ReadValue` (step 156b): what the reader of a React Native style would otherwise write by hand.
import type { ReadValue } from "./compare.js";

/** A shadow layer as React Native's `boxShadow` takes it. @experimental */
export interface NativeShadow { offsetX: number; offsetY: number; blurRadius?: number; spreadDistance?: number; color?: string; inset?: boolean }
const UNITLESS = new Set(["aspectRatio", "columnCount", "fillOpacity", "flex", "flexGrow", "flexShrink", "fontWeight", "lineClamp", "lineHeight", "opacity", "order", "orphans", "scale", "strokeOpacity", "tabSize", "widows", "zIndex", "zoom"]);
/** `rgb()` of whole channels: 8 bits each, so rounded. */
const EIGHT_BIT = /^rgba?\(\s*\d+[\s,]+\d+[\s,]+\d+\s*([,/].*)?\)$/;
/**
 * The CSS value of a native one, by its CSS property: a number is points, or ms on a duration or delay, or a plain number where CSS takes one (`opacity`, a unitless `lineHeight`); text with a unit is a length or a time; a color is a color; a
 * `boxShadow` list is a shadow. Anything else is text. It undoes no conversion of the adapter's: divide a line height in points by the font size first.
 * @experimental
 */
export function nativeValue(property: string, v: string | number | readonly NativeShadow[]): ReadValue {
  if (typeof v === "object")
    return { type: "shadow", layers: v.map(({ offsetX, offsetY, blurRadius = 0, spreadDistance = 0, color = "#000000", inset = false }) => ({ offsetX, offsetY, blur: blurRadius, spread: spreadDistance, color, inset, ...(EIGHT_BIT.test(color) && { lossy: true }) })) };
  const timed = /(Duration|Delay)$/.test(property);
  if (typeof v === "number") return timed ? { type: "time", value: v } : UNITLESS.has(property) ? { type: "number", value: v } : { type: "length", value: v, unit: "px" };
  if (/color$/i.test(property)) return { type: "color", text: v, ...(EIGHT_BIT.test(v) && { lossy: true }) };
  const m = /^(-?\d*\.?\d+)([a-z]+|%)?$/i.exec(v.trim());
  if (m === null) return { type: "text", text: v };
  const n = Number(m[1]), unit = m[2];
  if (timed && (unit === "ms" || unit === "s")) return { type: "time", value: unit === "s" ? n * 1000 : n };
  if (unit !== undefined) return { type: "length", value: n, unit };
  return UNITLESS.has(property) ? { type: "number", value: n } : { type: "text", text: v };
}
