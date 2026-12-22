// Older DTCG drafts and other token formats (M1.T7.S4 fix round): what a file written before 2025.10 holds is read as 2025.10 where it can be.
import { type Json, isObj } from "./util.js";

const r4 = (n: number): number => Math.round(n * 10000) / 10000;
/** A hex string colour (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`) as a 2025.10 colour object. */
export const hexColour = (s: string): Json | undefined => {
  const m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(s.trim());
  if (m === null) return undefined;
  const d = m[1]!.length <= 4 ? [...m[1]!].map((c) => c + c).join("") : m[1]!;
  const rgb = [0, 2, 4].map((i) => parseInt(d.slice(i, i + 2), 16));
  const alpha = d.length === 8 ? r4(parseInt(d.slice(6, 8), 16) / 255) : 1;
  return { colorSpace: "srgb", components: rgb.map((c) => r4(c / 255)), alpha, hex: `#${d.slice(0, 6).toLowerCase()}` };
};
/** `"16px"`, `"1rem"` as `{ value, unit }`; `"200ms"`, `"0.2s"` likewise. */
export const unitText = (s: string, units: string[]): Json | undefined => {
  const m = /^(-?(?:\d+\.?\d*|\.\d+))([a-z]+)$/.exec(s.trim());
  return m !== null && units.includes(m[2]!) ? { value: Number(m[1]), unit: m[2]! } : undefined;
};

const DIM_MEMBERS = new Set(["fontSize", "letterSpacing", "lineHeight", "width", "offsetX", "offsetY", "blur", "spread"]);
/**
 * A value of `type` as 2025.10 writes it, from the older draft's text forms: a hex colour string, a `"16px"` dimension, a `"200ms"` duration, also inside a
 * composite's members. `changed` is set when something was converted. An alias, or anything it cannot read, is left as it is.
 */
export function lenient(type: string, value: unknown, changed: { value: boolean }, member?: string): unknown {
  if (typeof value === "string") {
    if (value.startsWith("{")) return value;
    const colourWanted = type === "color" || member === "color" || member === "borderColor";
    if (colourWanted) {
      const c = hexColour(value);
      if (c !== undefined) return (changed.value = true), c;
    }
    if (type === "dimension" || (member !== undefined && DIM_MEMBERS.has(member))) {
      const d = unitText(value, ["px", "rem"]);
      if (d !== undefined) return (changed.value = true), d;
    }
    if (type === "duration" || member === "duration" || member === "delay") {
      const d = unitText(value, ["ms", "s"]);
      if (d !== undefined) return (changed.value = true), d;
    }
    return value;
  }
  if (Array.isArray(value)) return value.map((x) => lenient(type, x, changed, member));
  if (isObj(value) && /^(typography|border|shadow|transition)$/.test(type)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, lenient(type, v, changed, k)]));
  return value;
}

/** Tokens Studio's own `$type`s: they are not DTCG types (its sd-transforms package maps them). */
export const TOKENS_STUDIO_TYPES = new Set(["spacing", "sizing", "borderRadius", "borderWidth", "fontSizes", "fontFamilies", "fontWeights", "lineHeights", "letterSpacing", "paragraphSpacing", "paragraphIndent", "boxShadow", "opacity", "textCase", "textDecoration", "composition", "other", "asset", "dimension-legacy"]);

const LEGACY_KEYS = new Set(["value", "type", "description", "comment", "attributes", "name", "original", "filePath", "isSource", "path", "$extensions"]);
/** The paths of the tokens of `doc` that are written `{ value, type }` (Style Dictionary's own format, an older draft, Tokens Studio's), not `{ $value, $type }`. */
export function legacyPaths(doc: Json, prefix = "", out: string[] = []): string[] {
  for (const [k, v] of Object.entries(doc)) {
    if (!isObj(v) || k.startsWith("$")) continue;
    if ("value" in v && !("$value" in v) && Object.keys(v).every((x) => LEGACY_KEYS.has(x))) out.push(`${prefix}${k}`);
    else legacyPaths(v, `${prefix}${k}.`, out);
  }
  return out;
}
