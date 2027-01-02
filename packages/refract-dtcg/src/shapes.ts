// The value shapes of DTCG 2025.10, in one place (Q1116, replacing Q1115): the DTCG adapter prints them, and the JSON adapter follows them (Q779).
// `dtcgValue` returns `{ $type, $value }` or `undefined` when DTCG 2025.10 has no type for the value or the value is not valid for it; `dtcgShape` is the same conversion without the type (the JSON adapter's literal leaves).
import type { Core, EntryValue, Expr } from "@refractkit/core/adapter";
import { converts, toOklch } from "./colour-spaces.js";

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

const raw = (v: EntryValue | undefined): unknown => (v as { value?: unknown } | undefined)?.value;
/** A colour as DTCG 2025.10 holds it: the sRGB components 0-1 read from the mapped 8-bit hex (so they round-trip to it exactly), the alpha as a number, and the opaque hex. A keyword colour is the keyword itself. */
const colour = (core: Core, v: EntryValue): Json => {
  if (typeof raw(v) !== "object" || raw(v) === null) return raw(v);
  const hex = core.spell(v, "hex").slice(0, 7);
  return { colorSpace: "srgb", components: [1, 3, 5].map((i) => round4(parseInt(hex.slice(i, i + 2), 16) / 255)), alpha: (raw(v) as { alpha: number }).alpha, hex };
};

/**
 * A `live` length step's value as the slot holds it: the model keeps a live step as the bare number its expression resolves to (px), so a printer would write `{ value: 6 }` with no unit (R-08). The step as a length in its slot's unit:
 * px, or rem (`rootSize`, 4 places, as the CSS prints it) in a `rem` slot, em in an `em` slot. A step written over a live one (`round()`, `multiply()`)
 * in a `rem` or `em` slot is a bare px number too, though its token is not live. Any other value comes back as it is.
 */
// a non-zero step that rounds to 0 rem keeps its unrounded rem value, never the px number under the unit rem
const inSlot = (unit: string | undefined, px: number, rootSize: number): number => (unit === "rem" ? (round4(px / rootSize) !== 0 || px === 0 ? round4(px / rootSize) : px / rootSize) : px);
/** A live step that grows with the width: its large end in the slot's unit too. */
const fluidIn = (unit: string | undefined, v: EntryValue, rootSize: number): object => {
  const fluid = (v as { fluid?: { max: number } }).fluid;
  return fluid === undefined ? {} : { fluid: { ...fluid, max: inSlot(unit, fluid.max, rootSize) } };
};
export const slotValue = (t: { kind: string; unit?: string; live?: boolean } | undefined, v: EntryValue, rootSize: number): EntryValue =>
  t !== undefined && (t.live === true || t.unit === "rem" || t.unit === "em") && t.kind === "length" && v.kind === "number" && typeof v.value === "number"
    ? ({ kind: "length", value: inSlot(t.unit, v.value, rootSize), unit: t.unit === "rem" || t.unit === "em" ? t.unit : "px", ...fluidIn(t.unit, v, rootSize) } as EntryValue)
    : v;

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

/** The DTCG `$type` each first-party kind maps to; a kind not listed has none (a string, an animation, keyframes, a ratio: no DTCG type). */
export const DTCG_TYPES: Readonly<Record<string, string>> = { color: "color", length: "dimension", number: "number", opacity: "number", lineHeight: "number", fontWeight: "fontWeight", fontFamily: "fontFamily", time: "duration", easing: "cubicBezier", shadow: "shadow", strokeStyle: "strokeStyle", transition: "transition", gradient: "gradient" };

/** The stroke styles DTCG 2025.10 names (`none`, `hidden` and `auto` are CSS's own: no DTCG type). */
const STROKE_STYLES = new Set(["solid", "dashed", "dotted", "double", "groove", "ridge", "outset", "inset"]);
/** The curve a transition without a `timingFunction` has (CSS's default): DTCG's transition needs one. */
const EASE = KEYWORD_EASING["ease"]!;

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
    case "strokeStyle": return typeof v === "string" && STROKE_STYLES.has(v);
    case "transition": return isDict(v) && [["duration", "duration"], ["delay", "duration"], ["timingFunction", "cubicBezier"]].every(([k, t]) => valid(t!, v[k!]));
    case "gradient": return Array.isArray(v) && v.length > 0 && v.every((x) => isDict(x) && isColour(x["color"]) && typeof x["position"] === "number" && x["position"] >= 0 && x["position"] <= 1);
    default: return false;
  }
};


// ---- the composite kinds (transition, gradient), forward

type Typed = { $type: string; $value: unknown; profile?: Dict };
/** The conversion of one value: its DTCG type and value (and what rides in the profile), or why it has none: `no $type` (DTCG cannot say it) or `invalid <type>` (it can, and this value is not valid). */
export type DtcgResult = { ok: Typed } | { why: string };
const NO_TYPE: DtcgResult = { why: "no $type" };
const aliasOf = (d: Expr | undefined): string | undefined => (d !== undefined && d.kind === "ref" ? `{${d.path}}` : undefined);

/** The curve of an easing text: four numbers, or the keyword's curve; `undefined` for `steps()`, `linear()` and any other text (no DTCG type). */
const easingCurve = (text: string): number[] | undefined => {
  const t = text.trim();
  const m = /^cubic-bezier\(([^)]*)\)$/.exec(t);
  if (m) {
    const n = m[1]!.split(",").map((x) => Number(x.trim()));
    return n.length === 4 && n.every((x) => Number.isFinite(x)) ? n : undefined;
  }
  return KEYWORD_EASING[t];
};
/** The easing text of a curve: the keyword when the four numbers are a keyword's, else `cubic-bezier(a, b, c, d)`. */
const easingText = (c: readonly number[]): string => Object.entries(KEYWORD_EASING).find(([, k]) => k.every((x, i) => x === c[i]))?.[0] ?? `cubic-bezier(${c.join(", ")})`;

/** A time field of a transition as DTCG's duration: a number or a time, in the unit it carries (ms; the model holds times in ms). */
const timeOf = (f: EntryValue | undefined): Dict | undefined => {
  if (f === undefined) return undefined;
  const x = raw(f);
  if ((f.kind === "number" || f.kind === "time") && typeof x === "number" && Number.isFinite(x)) return { value: x, unit: (f as { unit?: string }).unit === "s" ? "s" : "ms" };
  return undefined;
};

/** `{ property?, duration, timingFunction?, delay? }` as DTCG's `transition` (delay 0 ms and the CSS default curve `ease` when absent), `property` in the profile, a field that reads a token as its alias. One layer only. */
const transition = (core: Core, v: EntryValue, d: Expr | undefined): DtcgResult => {
  void core;
  const layers = raw(v);
  if (!Array.isArray(layers) || layers.length !== 1 || !isDict(layers[0])) return NO_TYPE;
  const l = layers[0] as Record<string, EntryValue>;
  let curve: number[] | undefined = EASE;
  if (l["timingFunction"] !== undefined) {
    curve = easingCurve(String(raw(l["timingFunction"])));
    if (curve === undefined) return NO_TYPE; // steps(), linear(): no DTCG type
  }
  const $value: Dict = { duration: timeOf(l["duration"]), delay: l["delay"] === undefined ? { value: 0, unit: "ms" } : timeOf(l["delay"]), timingFunction: curve };
  if (!valid("transition", $value)) return { why: "invalid transition" };
  const dl = d !== undefined && d.kind === "struct" && d.valueKind === "transition" ? d.layers[0] : undefined;
  for (const k of ["duration", "delay", "timingFunction"]) {
    const a = aliasOf(dl?.[k]);
    if (a !== undefined) $value[k] = a;
  }
  const property = raw(l["property"]);
  return { ok: { $type: "transition", $value, ...(typeof property === "string" && { profile: { property } }) } };
};

/** A gradient's stops as DTCG's `gradient` (`[{ color, position }]`, position 0-1, a stop with none spread evenly between its neighbours as CSS does); `type`, `angle`, `shape`, `position` in the profile. One layer only. */
const gradient = (core: Core, v: EntryValue, d: Expr | undefined): DtcgResult => {
  const layers = raw(v);
  if (!Array.isArray(layers) || layers.length !== 1 || !isDict(layers[0])) return NO_TYPE;
  const l = layers[0] as Record<string, EntryValue>;
  const stops = l["stops"] === undefined ? undefined : raw(l["stops"]);
  if (!Array.isArray(stops) || stops.length === 0) return { why: "invalid gradient" };
  const at: (number | undefined)[] = stops.map((s: Record<string, EntryValue>) => (typeof raw(s["position"] as EntryValue) === "number" ? (raw(s["position"] as EntryValue) as number) : undefined));
  if (at[0] === undefined) at[0] = 0;
  if (at[at.length - 1] === undefined) at[at.length - 1] = at.length === 1 ? 0 : 1;
  for (let i = 0; i < at.length; i++) {
    if (at[i] !== undefined) continue;
    let j = i;
    while (at[j] === undefined) j++;
    const from = at[i - 1]!;
    const to = at[j]!;
    for (let k = i; k < j; k++) at[k] = round4(from + ((to - from) * (k - i + 1)) / (j - i + 1));
  }
  const $value = stops.map((s: Record<string, EntryValue>, i) => ({ color: colour(core, s["color"] as EntryValue), position: at[i] }));
  if (!valid("gradient", $value)) return { why: "invalid gradient" };
  const ds = d !== undefined && d.kind === "struct" && d.valueKind === "gradient" ? d.layers[0]?.["stops"] : undefined;
  if (ds !== undefined && ds.kind === "struct") ds.layers.forEach((sl, i) => { const a = aliasOf(sl["color"]); if (a !== undefined) ($value[i] as Dict)["color"] = a; });
  const profile: Dict = {};
  for (const k of ["type", "angle", "shape", "position"]) if (l[k] !== undefined) profile[k] = raw(l[k] as EntryValue);
  return { ok: { $type: "gradient", $value, ...(Object.keys(profile).length > 0 && { profile }) } };
};

/** A length a shadow field was written as text (`"0.125rem"`), which the model keeps as a string: the length it says. */
const lengthText = (f: unknown): EntryValue | undefined => {
  const m = isDict(f) && f["kind"] === "string" && typeof f["value"] === "string" ? /^([+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+))(px|rem)$/.exec(f["value"].trim()) : null;
  return m ? ({ kind: "length", value: Number(m[1]), unit: m[2] } as EntryValue) : undefined;
};
/** A shadow layer's `offsetX` and `spread` default to 0 and `inset` to false (the DTCG export writes them), in DTCG's field order. */
const withShadowDefaults = (v: EntryValue): EntryValue => {
  const layers = raw(v);
  if (!Array.isArray(layers)) return v;
  const zero = { kind: "number", value: 0 };
  const off = { kind: "boolean", value: false };
  const order = ["offsetX", "offsetY", "blur", "spread", "color", "inset"];
  return { ...v, value: layers.map((l) => (isDict(l) ? Object.fromEntries([...order, ...Object.keys(l)].filter((k, i, all) => all.indexOf(k) === i && (l[k] !== undefined || k === "offsetX" || k === "spread" || k === "inset")).map((k) => [k, lengthText(l[k]) ?? l[k] ?? (k === "inset" ? off : zero)])) : l)) } as unknown as EntryValue;
};
/** A shadow field that reads a token (the colour, a length) prints as that alias, as a transition's and a gradient's fields do. */
const shadowAliases = ($value: unknown, d: Expr | undefined): void => {
  if (d === undefined || d.kind !== "struct" || d.valueKind !== "shadow" || !Array.isArray($value)) return;
  d.layers.forEach((layer, i) => {
    for (const k of [...SHADOW_DIMS, "color"]) {
      const a = aliasOf(layer[k]);
      if (a !== undefined && isDict($value[i])) $value[i][k] = a;
    }
  });
};

/**
 * A token's value as DTCG 2025.10 writes it, or why it has none (`DtcgResult`). `d` is the token's derivation: a field of a transition or a gradient stop that reads a token prints as that alias.
 */
export const dtcgConvert = (core: Core, v: EntryValue, kind: string, d?: Expr): DtcgResult => {
  const base = Object.hasOwn(DTCG_TYPES, kind) ? DTCG_TYPES[kind] : undefined;
  if (base === undefined) return NO_TYPE; // a kind DTCG has no type for, a third-party kind included
  if (kind === "transition") return transition(core, v, d);
  if (kind === "gradient") return gradient(core, v, d);
  if (kind === "easing" && easingCurve(String(raw(v))) === undefined) return NO_TYPE;
  if (kind === "strokeStyle" && !(typeof raw(v) === "string" && STROKE_STYLES.has(raw(v) as string))) return NO_TYPE;
  const $value = dtcgShape(core, kind === "shadow" ? withShadowDefaults(v) : v, undefined, kind);
  const $type = base === "number" && isDimension($value, ["px", "rem"]) ? "dimension" : base;
  if (!valid($type, $value)) return { why: `invalid ${$type}` };
  if (kind === "shadow") shadowAliases($value, d);
  return { ok: { $type, $value } };
};

/**
 * A token's value as DTCG 2025.10 writes it: `{ $type, $value }`, or `undefined` when the kind has no DTCG type (`DTCG_TYPES`) or the value is not valid for it (a `%` or `em` dimension, a keyword colour, a shadow with a keyword
 * colour, a weight outside DTCG's list). A length-slot number prints as a `dimension` when it carries a unit. `profile` is what rides in the profile (a transition's `property`, a gradient's `type`, `angle`, `shape`, `position`).
 */
export const dtcgValue = (core: Core, v: EntryValue, kind: string, d?: Expr): Typed | undefined => {
  const r = dtcgConvert(core, v, kind, d);
  return "ok" in r ? r.ok : undefined;
};

// ---- the way back: a DTCG value to the raw-theme value an importer writes (steps S3 to S5)

/** What `fromDTCGValue` gives: the raw-theme value (what the grammar accepts: `"#336699"`, `{ ref: "colors.x" }` for an alias, a shadow layer `{ offsetY: 2, blur: 4, color: … }`, a mixin `{ css: { … } }`), what to keep in the token's `$extensions`, and notes on what it changed; or why there is none. */
export type FromDtcg = { value: unknown; extensions?: Record<string, unknown>; notes?: string[]; converted?: string[] } | { value: undefined; reason: string };
const PROFILE = "com.refractkit.profile";
class Bad extends Error {}
const fail = (reason: string): never => {
  throw new Bad(reason);
};
const unescapePointer = (s: string): string => s.replace(/~1/g, "/").replace(/~0/g, "~");
/** The token an alias reads: `{a.b}` (a `.$root` read is the token itself) or `{ $ref: "#/a/b" }`; `undefined` when the value is no alias. */
const aliasPath = (v: unknown): string | undefined => {
  if (typeof v === "string") return /^\{.+\}$/.test(v) ? v.slice(1, -1).replace(/\.\$root$/, "") : undefined;
  if (isDict(v) && typeof v["$ref"] === "string" && Object.keys(v).length === 1) return v["$ref"].replace(/^#\/?/, "").split("/").map(unescapePointer).join(".").replace(/\.\$root$/, "");
  return undefined;
};
const hex2 = (n: number): string => Math.round(n * 255).toString(16).padStart(2, "0");
/** The spaces of the colour module core's colour syntax takes, written as they are (`srgb` apart, which is hex): each the text without its closing parenthesis, `none` kept. */
const CSS_FUNCTIONS: Record<string, (c: (number | "none")[]) => string> = {
  hsl: (c) => `hsl(${c[0]} ${c.slice(1).map((x) => (x === "none" ? x : `${x}%`)).join(" ")}`,
  oklch: (c) => `oklch(${c.join(" ")}`,
};
/** The colour spaces `fromDTCGValue` converted while it read one value (it reads synchronously, and empties this first). */
const converted = new Set<string>();

/** A DTCG colour as the raw theme's colour text: `#rrggbb` (an sRGB colour, `rgb(r g b / a)` when translucent), `hsl()` or `oklch()` as written, and any other space of the colour module converted to `oklch()` (no clipping; the space is noted). */
const colourRaw = (v: unknown, where: string): string => {
  if (!isDict(v)) return fail(`invalid ${where}`);
  const space = v["colorSpace"];
  const alpha = typeof v["alpha"] === "number" ? v["alpha"] : 1;
  if (alpha < 0 || alpha > 1) return fail(`invalid ${where}`);
  const comps = Array.isArray(v["components"]) ? (v["components"] as unknown[]) : undefined;
  const words = comps?.length === 3 && comps.every((c) => (typeof c === "number" && Number.isFinite(c)) || c === "none") ? (comps as (number | "none")[]) : undefined;
  const tail = alpha === 1 ? ")" : ` / ${alpha})`;
  if (space === "srgb") {
    const hex = typeof v["hex"] === "string" && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v["hex"]) ? v["hex"].slice(0, 7).toLowerCase() : words?.every((c) => c === "none" || (c >= 0 && c <= 1)) ? `#${words.map((c) => hex2(c === "none" ? 0 : c)).join("")}` : undefined;
    if (hex === undefined) return fail(`invalid ${where}`);
    return alpha === 1 ? hex : `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(" ")} / ${alpha})`;
  }
  if (words === undefined || typeof space !== "string") return fail(`invalid ${where}`);
  if (space === "oklch" && typeof words[0] === "number" && (words[0] < 0 || words[0] > 1)) return fail(`invalid ${where}`);
  if (Object.prototype.hasOwnProperty.call(CSS_FUNCTIONS, space)) return `${CSS_FUNCTIONS[space]!(words)}${tail}`;
  if (!converts(space)) return fail(`invalid ${where}`);
  const out = toOklch(space, words);
  if ("why" in out) return fail(`invalid ${where}`);
  converted.add(space);
  return `${out.text}${tail}`;
};
/** A length as the raw theme writes it: `"1.5rem"`, `"16px"`. */
/** A length as the raw theme writes it: px as a number (the grammar's own form), a `rem` length the string it was (the export writes the entry in the profile when the author wrote `"12px"`). */
const dimensionRaw = (v: unknown, where: string): string | number => (isDimension(v, ["px"]) ? ((v as Dict)["value"] as number) : isDimension(v, ["rem"]) ? `${(v as Dict)["value"]}rem` : fail(`invalid ${where}`));
const shadowDimRaw = dimensionRaw;
/** A time as the raw theme writes it: milliseconds as a number, seconds as the string they were. */
const timeRaw = (v: unknown, where: string): number | string => (isDimension(v, ["ms"]) ? ((v as Dict)["value"] as number) : isDimension(v, ["s"]) ? `${(v as Dict)["value"]}s` : fail(`invalid ${where}`));
/** A family list as the raw theme's string: a name with a space or a leading digit quoted, in double quotes when it holds an apostrophe; a name already in quotes stays. */
const quoted = (n: string): string => (/^(['"]).*\1$/.test(n) ? n : !n.includes("'") ? `'${n}'` : `"${n.replace(/"/g, '\\"')}"`);
const familyText = (names: readonly string[]): string => names.map((n) => (/^[A-Za-z_-][A-Za-z0-9_-]*$/.test(n) ? n : quoted(n))).join(", ");
const familyRaw = (v: unknown, where: string): string => (typeof v === "string" && v.trim() !== "" ? v : Array.isArray(v) && v.length > 0 && v.every((n) => typeof n === "string") ? familyText(v as string[]) : fail(`invalid ${where}`));
/** DTCG's named weights as numbers (2025.10, fontWeight), except `normal` and `bold`, which CSS and the raw theme also take as keywords (so a Refract export round-trips as written). */
export const WEIGHT_NUMBERS: Readonly<Record<string, number>> = { thin: 100, hairline: 100, "extra-light": 200, "ultra-light": 200, light: 300, regular: 400, book: 400, medium: 500, "semi-bold": 600, "demi-bold": 600, "extra-bold": 800, "ultra-bold": 800, black: 900, heavy: 900, "extra-black": 950, "ultra-black": 950 };
const weightRaw = (v: unknown, where: string): number | string => (valid("fontWeight", v) ? (typeof v === "string" && Object.prototype.hasOwnProperty.call(WEIGHT_NUMBERS, v) ? WEIGHT_NUMBERS[v]! : (v as number | string)) : fail(`invalid ${where}`));
const numberRaw = (v: unknown, where: string): number => (typeof v === "number" && Number.isFinite(v) ? v : fail(`invalid ${where}`));
const curveRaw = (v: unknown, where: string): string => (valid("cubicBezier", v) ? easingText(v as number[]) : fail(`invalid ${where}`));
const LINE_CAPS = new Set(["round", "butt", "square"]);
/** A stroke style: a keyword, or DTCG's `{ dashArray, lineCap }` object (checked), which imports as `dashed`, the object kept in the extensions. */
const strokeRaw = (v: unknown, where: string, keep: (o: Dict) => void): string => {
  if (typeof v === "string") return STROKE_STYLES.has(v) ? v : fail(`invalid ${where}`);
  if (isDict(v) && Array.isArray(v["dashArray"]) && v["dashArray"].length > 0 && v["dashArray"].every((d) => isDimension(d, ["px", "rem"])) && typeof v["lineCap"] === "string" && LINE_CAPS.has(v["lineCap"])) {
    keep(v);
    return "dashed";
  }
  return fail(`invalid ${where}`);
};
/** An alias is `{ ref }`; anything else is read by `convert`. */
const fieldRaw = (v: unknown, where: string, convert: (x: unknown, w: string) => unknown): unknown => {
  const a = aliasPath(v);
  return a !== undefined ? { ref: a } : convert(v, where);
};

const MEMBERS: Record<string, Record<string, { member: string; convert: (x: unknown, w: string) => unknown }>> = {
  typography: {
    fontFamily: { member: "fontFamily", convert: familyRaw },
    fontSize: { member: "fontSize", convert: dimensionRaw },
    fontWeight: { member: "fontWeight", convert: weightRaw },
    lineHeight: { member: "lineHeight", convert: numberRaw },
    letterSpacing: { member: "letterSpacing", convert: dimensionRaw },
  },
  border: {
    borderColor: { member: "color", convert: colourRaw },
    borderWidth: { member: "width", convert: dimensionRaw },
    borderStyle: { member: "style", convert: () => undefined }, // read by `strokeRaw` below
  },
};

/**
 * A DTCG token's `{ $type, $value, $extensions? }` as the raw-theme value an importer writes, the inverse of `dtcgValue` for every kind it maps, or `{ value: undefined, reason }` for a type Refract has no kind for or a value invalid for it
 * (the reason names the member: `invalid typography.fontSize`). `converted` lists the colour spaces it converted to `oklch()`. Import is lenient where DTCG tools are (a family as one string, a stroke style object, a position outside 0 to 1 clamped with a note, a composite with members missing) and never
 * guesses a colour space: a colour of a space core has no syntax for comes back converted to `oklch(…)`. An alias (`{a.b}`, or `{ $ref }`) is `{ ref: "a.b" }`.
 * A zero `offsetX` or `spread`, a false `inset`, a zero `delay`, the default curve `ease` and a `linear` gradient `type` are the grammar's defaults and come back left out. `$extensions` restores what rides in the profile (a transition's `property`,
 * a gradient's `type`, `angle`, `shape`, `position`). A `typography` or `border` composite is the mixin `{ css: { … } }`, without the members the profile marks `filled`.
 */
export const fromDTCGValue = (t: { $type: string; $value: unknown; $extensions?: Record<string, unknown> }): FromDtcg => {
  const { $type, $value: v } = t;
  const profile = isDict(t.$extensions?.[PROFILE]) ? (t.$extensions![PROFILE] as Dict) : {};
  const extensions: Record<string, unknown> = {};
  const notes: string[] = [];
  const keep = (key: string) => (o: Dict): void => {
    extensions[PROFILE] = { ...(extensions[PROFILE] as Dict | undefined), [key]: o };
  };
  converted.clear();
  try {
    const alias = aliasPath(v);
    if (alias !== undefined) return { value: { ref: alias } };
    const value = ((): unknown => {
      switch ($type) {
        case "color": return colourRaw(v, "color");
        case "dimension": return dimensionRaw(v, "dimension");
        case "number": return numberRaw(v, "number");
        case "fontWeight": return weightRaw(v, "fontWeight");
        case "fontFamily": return familyRaw(v, "fontFamily");
        case "duration": return timeRaw(v, "duration");
        case "cubicBezier": return curveRaw(v, "cubicBezier");
        case "strokeStyle": return strokeRaw(v, "strokeStyle", keep("strokeStyle"));
        case "shadow": {
          const layer = (x: unknown): Dict => {
            if (!isDict(x)) return fail("invalid shadow");
            const out: Dict = {};
            const dim = (k: string, zeroOk: boolean): void => {
              const f = fieldRaw(x[k], `shadow.${k}`, shadowDimRaw);
              if (!(zeroOk && f === 0)) out[k] = f;
            };
            dim("offsetX", true);
            dim("offsetY", false);
            dim("blur", false);
            dim("spread", true);
            out["color"] = fieldRaw(x["color"], "shadow.color", colourRaw);
            if (x["inset"] !== undefined && typeof x["inset"] !== "boolean") fail("invalid shadow.inset");
            if (x["inset"] === true) out["inset"] = true;
            return out;
          };
          if (Array.isArray(v) && v.length === 0) return fail("invalid shadow");
          const layers = (Array.isArray(v) ? v : [v]).map(layer);
          return layers.length === 1 ? layers[0] : layers;
        }
        case "transition": {
          if (!isDict(v)) return fail("invalid transition");
          const out: Dict = {};
          if (typeof profile["property"] === "string") out["property"] = profile["property"];
          out["duration"] = fieldRaw(v["duration"], "transition.duration", timeRaw);
          if (v["delay"] !== undefined) {
            const d = fieldRaw(v["delay"], "transition.delay", timeRaw);
            if (d !== 0) out["delay"] = d;
          }
          if (v["timingFunction"] !== undefined) {
            const f = fieldRaw(v["timingFunction"], "transition.timingFunction", curveRaw);
            if (f !== "ease") out["timingFunction"] = f;
          }
          return out;
        }
        case "gradient": {
          if (!Array.isArray(v) || v.length === 0) return fail("invalid gradient");
          const stops = v.map((s, i) => {
            if (!isDict(s)) return fail(`invalid gradient.stops[${i}]`);
            const stop: Dict = { color: fieldRaw(s["color"], `gradient.stops[${i}].color`, colourRaw) };
            if (s["position"] !== undefined) {
              const p = numberRaw(s["position"], `gradient.stops[${i}].position`);
              if (p < 0 || p > 1) notes.push(`gradient.stops[${i}].position ${p} is outside 0 to 1: clamped`);
              stop["position"] = Math.min(1, Math.max(0, p));
            }
            return stop;
          });
          const out: Dict = {};
          if (typeof profile["type"] === "string" && profile["type"] !== "linear") out["type"] = profile["type"];
          for (const k of ["angle", "shape", "position"]) if (profile[k] !== undefined) out[k] = profile[k];
          out["stops"] = stops;
          return out;
        }
        default: {
          const members = Object.hasOwn(MEMBERS, $type) ? MEMBERS[$type] : undefined;
          if (members === undefined) return fail(`no Refract kind for $type ${$type}`);
          if (!isDict(v)) return fail(`invalid ${$type}`);
          const filled = Array.isArray(profile["filled"]) ? (profile["filled"] as unknown[]) : [];
          const css: Dict = {};
          for (const [prop, m] of Object.entries(members)) {
            if (filled.includes(prop) || v[m.member] === undefined) continue;
            const where = `${$type}.${m.member}`;
            css[prop] = prop === "borderStyle" ? fieldRaw(v[m.member], where, (x, w) => strokeRaw(x, w, keep("borderStyle"))) : fieldRaw(v[m.member], where, m.convert);
          }
          return { css };
        }
      }
    })();
    return { value, ...(Object.keys(extensions).length > 0 && { extensions }), ...(notes.length > 0 && { notes }), ...(converted.size > 0 && { converted: [...converted] }) };
  } catch (e) {
    if (e instanceof Bad) return { value: undefined, reason: e.message };
    throw e;
  }
};

/** A literal colour as a DTCG colour object: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()` and `rgba()` (commas or spaces, an alpha after `/` or a fourth number). No other form: the adapter reaches no colour parser. */
const colourText = (x: string): Dict | undefined => {
  let rgb: number[] | undefined;
  let alpha = 1;
  const t = x.trim();
  const h = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(t);
  if (h) {
    const d = h[1]!.length <= 4 ? [...h[1]!].map((c) => c + c).join("") : h[1]!;
    rgb = [0, 2, 4].map((i) => parseInt(d.slice(i, i + 2), 16));
    if (d.length === 8) alpha = round4(parseInt(d.slice(6, 8), 16) / 255);
  } else {
    const f = /^rgba?\(\s*([^)]*)\)$/i.exec(t);
    const parts = f?.[1]!.split(/[\s,/]+/).filter(Boolean);
    if (parts !== undefined && (parts.length === 3 || parts.length === 4) && parts.every((p) => /^[+-]?(\d+\.?\d*|\.\d+)%?$/.test(p))) {
      const n = parts.map((p) => (p.endsWith("%") ? (parseFloat(p) / 100) : parseFloat(p)));
      rgb = n.slice(0, 3).map((c, i) => Math.round(parts[i]!.endsWith("%") ? c * 255 : c));
      if (n[3] !== undefined) alpha = parts[3]!.endsWith("%") ? n[3] : n[3];
      if (rgb.some((c) => c < 0 || c > 255) || alpha < 0 || alpha > 1) rgb = undefined;
    }
  }
  if (rgb === undefined) return undefined;
  return { colorSpace: "srgb", components: rgb.map((c) => round4(c / 255)), alpha, hex: `#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}` };
};

/** A literal a composite's member holds (a mixin's `css` value written inline) as the DTCG value of the member's type, or `undefined` when DTCG cannot hold it (an `em` length, a named colour, `none`, `bolder`). */
export const dtcgLiteral = (type: string, t: { kind: string; value?: unknown; unit?: string; text?: string }): unknown => {
  const x = t.value;
  let out: unknown;
  switch (type) {
    case "fontFamily": out = t.kind === "string" && typeof x === "string" ? families(x) : undefined; break;
    case "dimension": out = t.kind === "length" && typeof x === "number" ? { value: x, unit: t.unit } : t.kind === "number" && x === 0 ? { value: 0, unit: "px" } : undefined; break;
    case "fontWeight": out = t.kind === "number" || t.kind === "string" ? x : undefined; break;
    case "number": out = t.kind === "number" ? x : undefined; break;
    case "strokeStyle": out = t.kind === "string" ? x : undefined; break;
    case "color": {
      const text = t.kind === "css" ? t.text : t.kind === "string" ? x : undefined; // a colour written as CSS (`rgb(…)`) is opaque text to the model
      const c = typeof text === "string" ? colourText(text) : undefined;
      out = c;
      break;
    }
    default: out = undefined;
  }
  return out !== undefined && valid(type, out) ? out : undefined;
};
