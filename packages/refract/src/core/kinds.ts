// The base kinds core ships (ADR 0008 d3): colour, length, number, string. Declared without naming a domain; a
// subsystem's own `kinds` are looked up first. A kind says what its values are (its literal forms, its reserved
// names, whether a join builds one); a slot adds only its keys. M1.T3.S1 gave the entries `check`, `print`, `fold` and
// `normalize`; M1.T3.S2 fills `check` and `print` for the four base kinds and holds the sub-kinds (a base kind with limits and a
// unit: opacity, letterSpacing) and the unit rules as data below.
import { normalizeColourValue, parseColourValue } from "./colour/normalize.js";
import { parseColour } from "./colour/parse.js";
import { CSS_NO_NUMBER } from "./grammar/css.js";
import { anyString, LENGTH_UNITS, lengthString, literalOf, noString } from "./grammar/literals.js";
import { RESERVED } from "./grammar/names.js";
import type { NumOptions } from "./schema/builder.js";
import type { KindProblem, KindSpec } from "./subsystem.js";
import { isObj, q } from "./is-obj.js";

/** A number in a colour is a palette step: a whole number from 0 to 1000 (the ladder's labels). */
export const STEP_NUMBER: NumOptions = {
  int: true,
  min: 0,
  max: 1000,
  rangeMsg: (v) => ({ problem: `the palette step ${v} is not a whole number from 0 to 1000`, fix: 'write a whole number from 0 to 1000 (400), or a label in a string ({ step: "750a" })', code: "shape.out-of-range" }),
};


// ---- numbers and units (ADR 0002 d6, Q361, Q362, Q370, Q373, Q560; step 72 sections 1 and 5; step 99b)

/** What a kind's `print` is given beside the value: the slot's `unit` setting (absent: px), the theme's `rootSize` (px per rem, 16), and for `css` numbers the unit each property's slot prints in. */
export interface PrintSettings {
  readonly unit?: string;
  readonly rootSize?: number;
  /** A `css` property → the resolved unit of the slot it is (`fontSize` → `px` when `typography.fontSize` says `unit: "px"`). */
  readonly propertyUnits?: Readonly<Record<string, string>>;
}

/**
 * A sub-kind's row (a base kind with limits and a unit): data, owned by the subsystem that has the slot. `subKind(row)` makes its `check` and `print`, and
 * `numberOptions(row)` the grammar's number case from the same row, so one row is one message source.
 */
export interface SubKindData {
  readonly base: "number" | "length";
  /** What the value is, for messages. */
  readonly what: string;
  readonly min?: number;
  readonly max?: number;
  /** The lower bound is not itself allowed (`aspectRatio` above 0). */
  readonly above?: number;
  readonly int?: true;
  /** Keywords a string may be (`fontWeight`: normal, bold…). */
  readonly keywords?: readonly string[];
  /** A string may be a length (`lineHeight: "24px"`). */
  readonly orLength?: true;
  /** A string matching this is a value too (`aspectRatio: "16 / 9"`). */
  readonly pattern?: RegExp;
}

export type { KindProblem } from "./subsystem.js";

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** `{ literal: "text" }`: the escape every kind takes; the text prints as written. */
export const escaped = (v: unknown): v is { literal: string } => isObj(v) && typeof v["literal"] === "string" && Object.keys(v).length === 1;
/** The model's literal (`{ kind, value, unit?, from? }`). */
type Typed = { kind: string; value?: unknown; unit?: string; text?: string; from?: "string" | "literal" };
const typed = (v: unknown): Typed | undefined => (isObj(v) && typeof v["kind"] === "string" ? (v as unknown as Typed) : undefined);
const passes = (node: { check: (v: unknown, p: never[], e: never[]) => void }, v: unknown): boolean => {
  const issues: never[] = [];
  node.check(v, [], issues);
  return issues.length === 0;
};
const LENGTH_NODE = lengthString("ts");
const LENGTH_UNIT_SET: ReadonlySet<string> = new Set(LENGTH_UNITS);
const NUMBER_IN_QUOTES = /^[+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/;
const MIN_ZERO = (what: string, v: unknown): KindProblem => ({ problem: `${q(v)} is below 0: ${what} cannot be negative in CSS`, fix: "write 0 or more" });

/** The plain value of a model literal or a written one: a number, a string, or `"css"` for opaque CSS text (never checked: the browser's). */
function plain(v: unknown): { n?: number; s?: string; opaque?: true; length?: Typed; written?: true } {
  const t = typed(v);
  if (!t) return typeof v === "number" ? { n: v } : typeof v === "string" ? { s: v } : {};
  if (t.kind === "css") return { opaque: true };
  if (t.kind === "length") return { length: t };
  if (t.kind === "number") return typeof t.value === "number" ? { n: t.value } : {};
  return typeof t.value === "string" ? { s: t.value, ...(t.from === "literal" && { written: true as const }) } : {};
}

/** The number case of a row, with its message: for `check` and the grammar alike. */
function numberProblem(v: unknown, d: SubKindData): KindProblem | undefined {
  if (!isNum(v)) return { problem: `${q(v)} is not ${d.what}: this slot takes a number`, fix: 'write a number, or { literal: "…" } to print text as written' };
  const range = d.min !== undefined && d.max !== undefined ? `from ${d.min} to ${d.max}` : d.min !== undefined ? `from ${d.min}` : d.max !== undefined ? `to ${d.max}` : "";
  const alt = [...(d.keywords ? [d.keywords.join(", ")] : []), ...(d.orLength ? ["a length string"] : []), ...(d.pattern ? ['a ratio string ("16 / 9")'] : [])];
  const or = alt.length > 0 ? `, or ${alt.join(" or ")}` : "";
  if (d.int && !Number.isInteger(v)) return { problem: `${what(d)} of ${v} is not a whole number${range ? ` ${range}` : ""}`, fix: `write a whole number${range ? ` ${range}` : ""}${or}` };
  if ((d.min !== undefined && v < d.min) || (d.max !== undefined && v > d.max)) return { problem: `${what(d)} of ${v} is outside ${d.min ?? "-∞"}–${d.max ?? "∞"}`, fix: `write a number${range ? ` ${range}` : ""}${or}` };
  if (d.above !== undefined && v <= d.above) return { problem: `${what(d)} of ${v} is not above ${d.above}`, fix: `write a number above ${d.above}${or}` };
  return undefined;
}
const what = (d: SubKindData): string => d.what.replace(/^an? /, "");

/** The grammar's number case from a row: the same range and message `check` gives (one message source). */
export function numberOptions(d: SubKindData): NumOptions {
  return {
    ...(d.int && { int: true }),
    ...(d.min !== undefined && { min: d.min }),
    ...(d.max !== undefined && { max: d.max }),
    ...(d.above !== undefined && { gt: d.above }),
    rangeMsg: (v) => ({ ...numberProblem(v, d)!, code: "shape.out-of-range" }),
  };
}

/** Why a value is not a length (a number, a length string, a function, a keyword, CSS text, or the model's length), or undefined. `min` is the slot's lower bound for a bare number. */
export const REFUSED = (w: string): KindProblem => ({ problem: `${q(w)} is a keyword this value cannot be`, fix: 'write a length, or { var: "--x" } for a value set elsewhere' });
/** The words of a written literal that holds up to four lengths, a slash and up to four more (`"50% / 10%"`): each is a length and none a refused keyword; the first problem, or undefined. */
function multiProblem(text: string, refuses: readonly string[] | undefined): KindProblem | undefined | "no" {
  const sides = text.split("/");
  if (sides.length > 2) return "no";
  for (const side of sides) {
    const words = side.trim().split(/\s+/);
    if (words.length > 4 || words[0] === "") return "no";
    for (const w of words) {
      if (refuses?.includes(w)) return REFUSED(w);
      if (!passes(LENGTH_NODE, w)) return "no";
    }
  }
  return undefined;
}

function lengthProblem(v: unknown, d: SubKindData | undefined, min?: number, refuses?: readonly string[], multi?: boolean): KindProblem | undefined {
  const p = plain(v);
  if (p.opaque) return undefined;
  const label = d?.what ?? "a length";
  if (p.length) {
    const t = p.length;
    if (!isNum(t.value) || typeof t.unit !== "string" || !LENGTH_UNIT_SET.has(t.unit)) return { problem: `${q(t.value)}${t.unit ?? ""} is not a length`, fix: "write a number with a CSS length unit" };
    return t.from === undefined && min !== undefined && t.value < min ? MIN_ZERO(label, t.value) : undefined;
  }
  if (p.n !== undefined) return !isNum(p.n) ? { problem: `${q(p.n)} is not ${label}`, fix: "write a finite number" } : min !== undefined && p.n < min ? MIN_ZERO(label, p.n) : undefined;
  if (p.s !== undefined) {
    if (refuses?.includes(p.s.trim())) return REFUSED(p.s.trim());
    if (passes(LENGTH_NODE, p.s)) return undefined;
    if (p.written && multi) {
      const m = multiProblem(p.s, refuses);
      if (m !== "no") return m;
    }
    if (NUMBER_IN_QUOTES.test(p.s.trim())) return { problem: `${q(p.s)} is a number in quotes, not ${label}`, fix: `write the number ${p.s.trim()}, or "${p.s.trim()}px" with a unit` };
  }
  if (p.written) return { problem: `{ literal: ${q(p.s)} } is not ${label}`, fix: `a literal on a length is one length or a CSS function, written as CSS${multi ? ' (or up to four lengths, a slash and up to four more: "50% / 10%")' : ""}; for a value set elsewhere write { var: "--x" }` };
  return { problem: `${q(v)} is not ${label}`, fix: 'write a number (px), a string with a unit ("1.5rem"), a function (calc(), clamp()), or { literal: "…" } to print it as written' };
}

/** Why a value is not of the base kind `kind` or its sub-kind row, or undefined when it is. Every kind takes `{ literal }`. `min` is the slot's own lower bound. */
export function kindProblem(kind: "colour" | "length" | "number" | "string", v: unknown, sub?: SubKindData, min?: number, refuses?: readonly string[], multi?: boolean): KindProblem | undefined {
  if (escaped(v)) return undefined;
  const p = plain(v);
  if (kind === "colour") {
    if (p.opaque) return undefined;
    if (p.s !== undefined) {
      const r = parseColour(p.s);
      return r.kind === "problem" ? r.problem : undefined;
    }
    return { problem: `${q(v)} is not a colour`, fix: 'write a colour string ("#0a5", "oklch(51% 0.1 295)"), a reference or a derivation' };
  }
  if (kind === "string") return p.opaque || p.s !== undefined ? undefined : { problem: `${q(v)} is not a string`, fix: "write a string" };
  if (kind === "number") {
    const d: SubKindData = sub ?? { base: "number", what: "a number" };
    if (p.s !== undefined && (d.keywords?.includes(p.s) || (d.orLength && passes(LENGTH_NODE, p.s)) || d.pattern?.test(p.s))) return undefined;
    if (p.opaque && d.orLength) return undefined;
    return numberProblem(p.n, d);
  }
  return lengthProblem(v, sub, min, refuses, multi);
}

/** A number as digits only: never `1e-7` or `1e+21`, never zeroed (F11). */
function digits(n: number): string {
  const s = String(n);
  if (!/e/i.test(s)) return s === "-0" ? "0" : s;
  const [m, e] = s.toLowerCase().split("e") as [string, string];
  const neg = m.startsWith("-");
  const body = neg ? m.slice(1) : m;
  const dot = body.indexOf(".");
  const ds = body.replace(".", "");
  const at = (dot < 0 ? body.length : dot) + Number(e);
  const out = at <= 0 ? `0.${"0".repeat(-at)}${ds}` : at >= ds.length ? ds + "0".repeat(at - ds.length) : `${ds.slice(0, at)}.${ds.slice(at)}`;
  return (neg ? "-" : "") + out;
}
/** A converted number (px over `rootSize`): 4 places, and never zeroed when it is not 0. Only converted numbers round. */
const converted = (n: number): string => digits(Math.round(n * 1e4) / 1e4 || n);

/** A length number from `unit`: a px number converts to rem by `rootSize`; a zero keeps its unit (`0px`, as the borders example says). */
function lengthText(n: number, from: string, s: PrintSettings): string {
  if (from === "px" && s.unit === "rem") return `${converted(n / (s.rootSize ?? 16))}rem`;
  return `${digits(n)}${from}`;
}

/**
 * Prints a length: a bare number is px (or em in an em slot), converted to rem by `rootSize` in a `rem` slot (`base: 16` is `1rem`; with `rootSize: 10` it is
 * `1.6rem`); anything that came from a string (`from: "string"`), CSS text and `{ literal }` print as written, so only bare numbers convert.
 */
export function printLength(v: unknown, s: PrintSettings = {}): string {
  if (escaped(v)) return v.literal;
  if (typeof v === "string") return v;
  if (isNum(v)) return lengthText(v, s.unit === "em" ? "em" : "px", s);
  const t = typed(v);
  if (t?.kind === "length" && isNum(t.value)) return t.from !== undefined ? `${digits(t.value)}${t.unit ?? "px"}` : lengthText(t.value, t.unit ?? "px", s);
  if (t?.kind === "css" && typeof t.text === "string") return t.text;
  if (t?.kind === "string" && typeof t.value === "string") return t.value;
  throw new Error(`printLength: ${q(v)} is not a length`);
}

/** Prints a number bare (opacity, z-index, line height, font weight), without exponent and without rounding. */
export function printNumber(v: unknown): string {
  if (escaped(v)) return v.literal;
  const t = typed(v);
  const n = t?.kind === "number" ? t.value : v;
  if (typeof n === "string") return n;
  if (isNum(n)) return digits(n);
  if (t?.kind === "string" && typeof t.value === "string") return t.value;
  if (t?.kind === "css" && typeof t.text === "string") return t.text;
  throw new Error(`printNumber: ${q(v)} is not a number`);
}

/** Prints text as written (a string, a colour string, a keyword). */
export function printText(v: unknown): string {
  if (escaped(v)) return v.literal;
  const t = typed(v);
  const x = t ? (t.kind === "css" ? t.text : t.value) : v;
  if (typeof x === "string") return x;
  throw new Error(`printText: ${q(v)} is not text`);
}

/**
 * The `check`, `range` and `print` of a sub-kind's row, to be spread into a subsystem's kind (`{ literal, ...subKind(row) }`). `check` returns the problem (the build
 * reports its text); `print` is not called by the build yet (prints through it).
 */
export function subKind(d: SubKindData): Pick<KindSpec, "base" | "range" | "check" | "print"> {
  return {
    base: d.base,
    range: { ...(d.min !== undefined && { min: d.min }), ...(d.max !== undefined && { max: d.max }) },
    check: (v, s) => kindProblem(d.base, v, d, s?.min),
    print: d.base === "length" ? (v, s) => printLength(v, s as PrintSettings) : (v) => printNumber(v),
  };
}

/** Why a value is not one of the keywords of a keyword kind (`strokeStyle`), or undefined. Every kind takes `{ literal }`. */
export function keywordProblem(v: unknown, words: readonly string[], what: string): KindProblem | undefined {
  if (escaped(v)) return undefined;
  const p = plain(v);
  if (p.opaque) return undefined;
  if (p.s !== undefined && words.includes(p.s)) return undefined;
  return { problem: `${q(v)} is not ${what}`, fix: `write one of: ${words.join(", ")}` };
}

const IDENT = /^-?[A-Za-z_][A-Za-z0-9_-]*$/;
/** Names that are CSS-wide keywords or `default`: no name may be one when nothing prefixes it. */
const KEYWORD_NAMES = ["none", "inherit", "initial", "unset", "default", "revert", "revert-layer"];

/** Why the name a reference prints (no prefix) is not usable: a CSS keyword or not an identifier. Nothing is escaped: the fix is a rename. */
function nameProblem(name: string, tokenPath: string): KindProblem | undefined {
  if (KEYWORD_NAMES.includes(name.toLowerCase())) return { problem: `${tokenPath} would print the name "${name}", a CSS keyword, with no prefix to set it apart`, fix: `rename the token (not ${KEYWORD_NAMES.join(", ")}), or set a prefix` };
  if (!IDENT.test(name)) return { problem: `${tokenPath} would print the name "${name}", which is not a CSS identifier, with no prefix before it`, fix: "rename the token to start with a letter, or set a prefix" };
  return undefined;
}

/** The name a token of a `reference: "name"` kind prints (`<prefix>-<name>`): a slot holding one token uses the slot's name (`animation.keyframes` is `keyframes`), else the path after the slot. */
export function referenceNameProblem(tokenPath: string, prefix = ""): KindProblem | undefined {
  return prefix === "" ? nameProblem(nameOf(tokenPath), tokenPath) : undefined;
}
const nameOf = (tokenPath: string): string => {
  const segs = tokenPath.split(".");
  return segs.length <= 2 ? (segs[1] ?? segs[0]!) : segs.slice(2).join("-");
};
/**
 * The name a reference to the token prints: `df-fade-in` for `animation.keyframes.fade-in` with prefix `df`. With `tokens`, an alias (a token whose value is a reference to
 * another) prints its target's name, so no second block exists. With no prefix a name that is a CSS keyword or no identifier throws, naming the rename (nothing is escaped).
 */
export function referenceName(tokenPath: string, prefix = "", tokens?: readonly { path: string; value: { kind: string; path?: string } }[]): string {
  let at = tokenPath;
  for (const seen = new Set<string>(); tokens && !seen.has(at); ) {
    seen.add(at);
    const t = tokens.find((x) => x.path === at);
    if (!t || t.value.kind !== "ref" || typeof t.value.path !== "string") break;
    at = t.value.path;
  }
  const bad = referenceNameProblem(at, prefix);
  if (bad) throw new Error(`${bad.problem}; ${bad.fix}`);
  return prefix === "" ? nameOf(at) : `${prefix}-${nameOf(at)}`;
}

// ---- numbers in a rule's `css` (Q560: React's rule; Q629, Q630)

/** React's unitless names (its list, whole): a number on one prints bare. */
const UNITLESS_BASE = [
  "animationIterationCount", "aspectRatio", "borderImageOutset", "borderImageSlice", "borderImageWidth", "boxFlex", "boxFlexGroup", "boxOrdinalGroup", "columnCount", "columns",
  "flex", "flexGrow", "flexPositive", "flexShrink", "flexNegative", "flexOrder", "gridArea", "gridRow", "gridRowEnd", "gridRowSpan", "gridRowStart", "gridColumn", "gridColumnEnd",
  "gridColumnSpan", "gridColumnStart", "msGridRow", "msGridRowSpan", "msGridColumn", "msGridColumnSpan", "fontWeight", "lineClamp", "lineHeight", "opacity", "order", "orphans",
  "scale", "tabSize", "widows", "zIndex", "zoom", "WebkitLineClamp", "fillOpacity", "floodOpacity", "stopOpacity", "strokeDasharray", "strokeDashoffset", "strokeMiterlimit",
  "strokeOpacity", "strokeWidth", "fontSizeAdjust",
];
/** Properties whose numbers print bare: React's list and, as React makes it, each name with the `Webkit`, `ms`, `Moz` and `O` prefix. */
export const UNITLESS: ReadonlySet<string> = new Set([
  ...UNITLESS_BASE,
  ...UNITLESS_BASE.flatMap((p) => ["Webkit", "ms", "Moz", "O"].map((x) => x + p.charAt(0).toUpperCase() + p.slice(1))),
]);
/** Angle properties: a bare number is an error (`rotate: 45` is not px); `hue-rotate()` is a function inside `filter`, not a property; write the unit. */
export const CSS_ANGLE = { rotate: "45deg", offsetRotate: "45deg" } as const;
/** Why a number may not be written in `css` for `property`: a function-valued property takes none (`filter: "blur(4px)"`), nor does an angle one (`rotate: "45deg"`). */
export function cssNumberProblem(property: string): KindProblem | undefined {
  const fn = (CSS_NO_NUMBER as Record<string, string>)[property];
  if (fn !== undefined) return { problem: `${property} takes a function, not a number`, fix: `write ${property}: ${JSON.stringify(fn)}` };
  const angle = (CSS_ANGLE as Record<string, string>)[property];
  return angle === undefined ? undefined : { problem: `${property} takes an angle with its unit, not a number`, fix: `write ${property}: ${JSON.stringify(angle)}` };
}

/**
 * A number in `css` for `property`: bare when the property is unitless, else in the unit `s.propertyUnits` gives it (the build reads it from the catalogue: a time is ms, a length its slot's unit; px by
 * default), rem converted by `rootSize`, rounded to 4 places when converted.
 */
export function printCssNumber(property: string, n: number, s: PrintSettings = {}): string {
  const bad = cssNumberProblem(property);
  if (bad) throw new Error(`${bad.problem}; ${bad.fix}`);
  if (UNITLESS.has(property)) return digits(n);
  const unit = s.propertyUnits?.[property] ?? "px";
  if (unit === "rem") return `${converted(n / (s.rootSize ?? 16))}rem`;
  return `${converted(n)}${unit}`;
}

export const BASE_KINDS = {
  // A colour is a string (its patterns are M1.T1.S15's), a reference or a derivation. A number is a palette step, which
  // only a token form with `palette` holds (`{ palette: "violet", base: 400 }`): as a whole token it is an error.
  colour: {
    model: "color",
    literal: literalOf({
      string: anyString,
      anyText: true,
      number: STEP_NUMBER,
      bareNumber: {
        what: "a colour",
        fix: 'write a string ("#0a5", "oklch(51% 0.1 295)"), a reference or a derivation; a number is a palette step, written in a token that names its palette ({ palette: "violet", base: 400 })',
      },
    }),
    join: true,
    // a colour's derivations print resolved outside a live tree (ADR 0008 decision 3, `fold`)
    fold: true,
    reserved: [RESERVED.colorToken],
    childReserved: [RESERVED.colorChild],
    check: (v) => kindProblem("colour", v),
    print: (v) => printText(v),
    normalize: (v, c) => normalizeColourValue(v, c),
    parse: parseColourValue,
  },
  // A length string is a number with a CSS unit, 0, a function form or a keyword (M1.T1.S15); a number is px (or the slot's unit).
  length: { literal: literalOf({ string: lengthString, anyText: true, number: {} }), join: true, check: (v, s) => kindProblem("length", v, undefined, s?.min, s?.refuses, s?.multi), print: (v, s) => printLength(v, s as PrintSettings) },
  number: { literal: literalOf({ string: (s) => noString(s, "a number", "write a number"), number: {} }), check: (v) => kindProblem("number", v), print: (v) => printNumber(v) },
  string: { join: true, check: (v) => kindProblem("string", v), print: (v) => printText(v) },
} as const satisfies Record<string, KindSpec>;
