// The value shapes of DTCG 2025.10, in one place (Q1116, replacing Q1115): the DTCG adapter prints them, and the JSON adapter follows them (Q779).
// `dtcgValue` returns `{ $type, $value }` or `undefined` when DTCG 2025.10 has no type for the value or the value is not valid for it; `dtcgShape` is the same conversion without the type (the JSON adapter's literal leaves).
import type { Core, EntryValue } from "@theme-registry/refract/adapter";

type Json = unknown;
type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
/** The numeric fields of a shadow are lengths in px (a bare number in the model). */
const PX_FIELDS = new Set(["offsetX", "offsetY", "blur", "spread"]);
/** The numeric time fields of a transition or an animation are milliseconds. */
const MS_FIELDS = new Set(["duration", "delay"]);
const KEYWORD_EASING: Record<string, number[]> = { linear: [0, 0, 1, 1], ease: [0.25, 0.1, 0.25, 1], "ease-in": [0.42, 0, 1, 1], "ease-out": [0, 0, 0.58, 1], "ease-in-out": [0.42, 0, 0.58, 1] };

/** `a, 'B c', d` to `["a", "B c", "d"]`: split at the commas outside quotes and parentheses. */
const families = (text: string): string[] => {
  const out: string[] = [];
  let depth = 0;
  let quote = "";
  let from = 0;
  for (const [i, ch] of [...text].entries()) {
    if (quote) { if (ch === quote) quote = ""; } else if (ch === "'" || ch === '"') quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "," && depth === 0) { out.push(text.slice(from, i)); from = i + 1; }
  }
  out.push(text.slice(from));
  return out.map((s) => s.trim().replace(/^(['"])(.*)\1$/, "$2")).filter((s) => s !== "");
};

const raw = (v: EntryValue): unknown => (v as { value?: unknown }).value;
/** A colour as DTCG 2025.10 holds it: the sRGB components 0-1 read from the mapped 8-bit hex (so they round-trip to it exactly), the alpha as a number, and the opaque hex. A keyword colour is the keyword itself. */
const colour = (core: Core, v: EntryValue): Json => {
  if (typeof raw(v) !== "object" || raw(v) === null) return raw(v);
  const hex = core.spell(v, "hex").slice(0, 7);
  return { colorSpace: "srgb", components: [1, 3, 5].map((i) => round4(parseInt(hex.slice(i, i + 2), 16) / 255)), alpha: (raw(v) as { alpha: number }).alpha, hex };
};

/** A value as plain JSON in DTCG's shapes; a structured value recurses over its fields. */
export const dtcgShape = (core: Core, v: EntryValue, field?: string, kind?: string): Json => {
  if (kind === "fontFamily" && typeof raw(v) === "string") return families(raw(v) as string);
  switch (v.kind) {
    case "color": return colour(core, v);
    case "css": return { css: (v as { text: string }).text }; // opaque CSS text (F1, D4): calc(), clamp(), a join's text part
    case "length": case "time": return { value: v.value, unit: (v as { unit: string }).unit };
    case "number": return field !== undefined && PX_FIELDS.has(field) ? { value: v.value, unit: "px" } : field !== undefined && MS_FIELDS.has(field) ? { value: v.value, unit: "ms" } : v.value;
    case "easing": {
      const text = String(v.value).trim();
      const m = /^cubic-bezier\(([^)]*)\)$/.exec(text);
      if (m) return m[1]!.split(",").map((s) => parseFloat(s));
      return KEYWORD_EASING[text] ?? text;
    }
    default: {
      const x = (v as { value: unknown }).value;
      if (!Array.isArray(x)) return x;
      return x.map((el: unknown) => (el !== null && typeof el === "object" && "kind" in el ? dtcgShape(core, el as EntryValue) : Object.fromEntries(Object.entries(el as Record<string, EntryValue>).map(([k, f]) => [k, dtcgShape(core, f, k)]))));
    }
  }
};

// ---- types

/** The DTCG `$type` each first-party kind maps to; a kind not listed has none (a string, a transition, a gradient, an animation, keyframes, a stroke style, a ratio: the kind-mapping step adds them). */
export const DTCG_TYPES: Readonly<Record<string, string>> = { color: "color", length: "dimension", number: "number", opacity: "number", lineHeight: "number", fontWeight: "fontWeight", fontFamily: "fontFamily", time: "duration", easing: "cubicBezier", shadow: "shadow" };

const isDimension = (v: unknown, units: readonly string[]): boolean => isDict(v) && typeof v["value"] === "number" && Number.isFinite(v["value"]) && typeof v["unit"] === "string" && units.includes(v["unit"]) && Object.keys(v).length === 2;
const isColour = (v: unknown): boolean => isDict(v) && v["colorSpace"] !== undefined && Array.isArray(v["components"]) && typeof v["hex"] === "string";
/** The weight names DTCG 2025.10 lists (the CSS keywords `bolder` and `lighter` are not among them). */
const WEIGHTS = new Set(["thin", "hairline", "extra-light", "ultra-light", "light", "normal", "regular", "book", "medium", "semi-bold", "demi-bold", "bold", "extra-bold", "ultra-bold", "black", "heavy", "extra-black", "ultra-black"]);
const SHADOW_DIMS = ["offsetX", "offsetY", "blur", "spread"];
const layerOk = (l: unknown): boolean => isDict(l) && SHADOW_DIMS.every((k) => isDimension(l[k], ["px", "rem"])) && isColour(l["color"]) && (l["inset"] === undefined || typeof l["inset"] === "boolean");

/** Whether a converted value is valid for the type DTCG 2025.10 gives its kind. */
const valid = (type: string, v: unknown): boolean => {
  switch (type) {
    case "color": return isColour(v);
    case "dimension": return isDimension(v, ["px", "rem"]);
    case "number": return typeof v === "number" && Number.isFinite(v);
    case "fontWeight": return (typeof v === "number" && v >= 1 && v <= 1000) || (typeof v === "string" && WEIGHTS.has(v));
    case "fontFamily": return Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string");
    case "duration": return isDimension(v, ["ms", "s"]);
    case "cubicBezier": return Array.isArray(v) && v.length === 4 && v.every((x) => typeof x === "number") && (v[0] as number) >= 0 && (v[0] as number) <= 1 && (v[2] as number) >= 0 && (v[2] as number) <= 1;
    case "shadow": return Array.isArray(v) ? v.length > 0 && v.every(layerOk) : layerOk(v);
    default: return false;
  }
};

/**
 * A token's value as DTCG 2025.10 writes it: `{ $type, $value }`, or `undefined` when the kind has no DTCG type (`DTCG_TYPES`) or the value is not valid for it (a `%` or `em` dimension, a keyword colour, a shadow with a keyword
 * colour, a weight outside DTCG's list). A length-slot number prints as a `dimension` when it carries a unit.
 */
export const dtcgValue = (core: Core, v: EntryValue, kind: string): { $type: string; $value: unknown } | undefined => {
  const base = DTCG_TYPES[kind];
  if (base === undefined) return undefined;
  const $value = dtcgShape(core, v, undefined, kind);
  const $type = base === "number" && isDimension($value, ["px", "rem"]) ? "dimension" : base;
  return valid($type, $value) ? { $type, $value } : undefined;
};
