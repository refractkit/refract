// The token set (ADR 0001 decisions 3 and 10; ADR 0002 decision 5; ADR 0003 decision 3; plan M1.T2.S4): the model's `Token`s from a
// merged, checked raw theme and its `Context`. This is the default walk: the tokens are found by the grammar's own marks (the token
// slots `domainOf` makes, `slotOfToken`; the `settings`, `model` kind and `link:` marks), never by domain names; the per-subsystem
// `tokens` hook is wired in M1.T3.S1.
//
// What it makes: one `Token` per path that has a value (a token, a child beside its `base`, an extra such as `on`), with an `Expr`
// value and `overrides` per mode combination, breakpoint and container. CSS text enters only as the opaque `css` literal kind
// (Q593: a text with a function in it that the build never parses, `clamp(...)`, `cubic-bezier(...)`, a join's text parts).
// What it leaves:
//   - kind conversion: a literal keeps the unit it was written in (a bare number in a length slot is `px`, or `em` in an `em` slot; the slot's
//     `unit` (`rem`) is how it prints, `kinds.ts`); a number in any other kind stays a `number`, so a `time` of 200 is not yet `200ms`
//     (M1.T3.S16); a keyword is a `string`.
//   - the fields of a structured value (M1.T3.S2, S3): a colour or length inside a shadow layer stays a `string`/`number`; the grammar
//     does not mark field kinds yet.
//   - generators (`scale`, `ladder`, `harmony`, `fluid`): recorded unexpanded as `Token.generators` / `Override.generators`
//     (M1.T3.S7, S13, S14 expand them). A colour seed written in `ladder: "#…"` is the token's value.
//   - references, did-you-mean and the implied mode registry: a mode or value the `Context` lacks is an error here; a caller declares
//     it in `modes`, or passes it as `implied` to `buildContext(raw, implied)` (see `ImpliedRegistry`).
//
// Lists have one shape: a list of objects (shadow layers, gradient stops, transitions) is a `struct` with one layer per item, at the
// top and in a field alike; a list of scalars in a field is a `list` literal.
import { deriveShape, parseAlias, VALUE_KEYS } from "../grammar/values.js";
import { slotOfToken } from "../grammar/token.js";
import type { Slot } from "../grammar/token.js";
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { isPlain, nearest, testHolds } from "../schema/builder.js";
import type { AnyNode, ObjNode } from "../schema/index.js";
import type { RawThemeInput } from "../types/index.js";
import { fluidForm } from "../generators/fluid.js";
import { rangePx } from "./range-px.js";
import { canonicalize, conditionKey, ConditionError, parseIf } from "./condition.js";
import type { Condition, Context, Expr, GeneratorUse, LengthUnit, Override, Range, Token, TypedValue, Mut } from "./types.js";

/** Whether an object is one of the value forms (`ref`, `join`, …). */
const hasForm = (x: object): boolean => VALUE_KEYS.some((k) => k in x);

type Raw = RawThemeInput;
type Dict = Record<string, unknown>;
type ModeMap = Record<string, string | true>;

export interface BuildTokensOptions {
  /** The full raw-theme grammar (`RawTheme` or `RawThemeJson`): the walk finds the token slots in it. */
  grammar: AnyNode;
  /** The default unit of a length slot, by `<domain>.<slot>` (`typography.letterSpacing` → `em`): the unit of a number the token writes no `unit` for (`unitDefaults`; `{}` for none). */
  units: Readonly<Record<string, string>>;
}
export interface TokensResult {
  tokens: Token[];
  messages: Message[];
}

const CORE = ["base", "modes", "when", "at", "$description", "$extensions", "$new", "$replace"];
const LENGTH_UNITS: ReadonlySet<string> = new Set<LengthUnit>([
  "px", "rem", "em", "%", "ch", "ex", "lh", "rlh", "cap", "ic", "pt", "pc", "cm", "mm", "in",
  "vw", "vh", "vi", "vb", "vmin", "vmax", "svw", "svh", "lvw", "lvh", "dvw", "dvh", "cqw", "cqh", "cqi", "cqb", "cqmin", "cqmax",
]);
/** What a token's `when` entry may hold in the model: breakpoints and containers. */
const WHEN_KEYS = ["at", "container"];

const pairText = (v: readonly unknown[]): string => `[${v.map((x) => JSON.stringify(x)).join(", ")}]`;
const PAIR_FIX = 'declare the theme mode (modes: { theme: ["light", "dark"] }), or write the two values in a modes table';
const isNone = (v: unknown): boolean => v === undefined || v === null;
const quote = (xs: readonly string[]): string => xs.map((x) => JSON.stringify(x)).join(", ");
const singular = (k: string): string => (k.length > 2 && k.endsWith("s") ? k.slice(0, -1) : k);

function msg(code: Code, path: string, problem: string, fix: string, sources?: { path: string }[]): Message {
  return { code, level: CODES[code].level, path, problem, fix, ...(sources && sources.length > 0 && { sources }) };
}

// ---- the grammar's token slots

interface Found {
  domain: string;
  key: string;
  slot: Slot;
  value: unknown;
}

const unwrap = (n: AnyNode): AnyNode => {
  let x = n;
  while (x.tag === "def") x = x.get();
  return x;
};
/** The node a value takes through defs and choices (a choice by the value's own shape), or undefined. */
function pick(n: AnyNode | undefined, v: unknown): AnyNode | undefined {
  let x = n;
  for (;;) {
    if (!x) return undefined;
    if (x.tag === "def") x = x.get();
    else if (x.tag === "choice") x = x.cases.find(([t]) => testHolds(t, v))?.[1];
    else return x;
  }
}

/**
 * The token slots a raw theme writes, found by the grammar: for each top-level key whose node is an object, each key of it whose node
 * is a token form (`slotOfToken`: a named slot, or the domain's `"*"` rest). Anything else (a setting, `mixins`, a component) is skipped.
 */
export function tokenSlotsOf(raw: object, grammar: AnyNode): Found[] {
  const top = unwrap(grammar);
  if (top.tag !== "obj") return [];
  const out: Found[] = [];
  for (const [domain, dv] of Object.entries(raw)) {
    const dn = top.props[domain]?.node;
    const domainNode = dn && unwrap(dn);
    if (!domainNode || domainNode.tag !== "obj" || !isPlain(dv)) continue;
    const d = domainNode as ObjNode;
    for (const [key, value] of Object.entries(dv)) {
      if (value === undefined) continue;
      const node = d.props[key]?.node ?? d.opts.rest?.value;
      const slot = node && slotOfToken(node);
      if (slot) out.push({ domain, key, slot, value });
    }
  }
  return out;
}

// ---- values

/** The token the walk is in: its slot, domain, and the settings its children and mode entries share. */
interface Tk {
  path: string;
  slot: Slot;
  domain: string;
  /** The model's kind name: the slot's `model` name, else its kind. */
  kind: string;
  unit?: string;
  palette?: string;
}

/** A value the build refuses: reported by the builder with the path of the value. */
export class ValueError extends Error {
  constructor(
    readonly problem: string,
    readonly fix: string,
    readonly code: Code = "shape.wrong-form",
  ) {
    super(problem);
  }
}

const arrayCase = (slot: Slot) => slot.literal?.cases.find(([t]) => "type" in t && t.type === "array");
const pairable = (slot: Slot): boolean => arrayCase(slot) === undefined && slot.literal?.pair !== false;
const structuredHolds = (slot: Slot, v: unknown): boolean => slot.structured?.some(([t]) => testHolds(t, v)) === true;

/** The seed a token form writes under the slot's seed key: a colour, a [light, dark] pair or a reference (a derivation). */
const seedOf = (f: Dict, key: string | undefined): unknown => {
  const v = key === undefined ? undefined : f[key];
  return typeof v === "string" || Array.isArray(v) || (isPlain(v) && "ref" in v) ? v : undefined;
};

/** A value (a literal, a list, `{ ref }` and the other forms, a step, a structured object), or else the token or entry form. */
function isValue(slot: Slot, v: unknown): boolean {
  if (!isPlain(v)) return true;
  if (hasForm(v)) return true;
  if (slot.steps && "step" in v) return true;
  return structuredHolds(slot, v);
}

const css = (text: string): Expr => ({ kind: "literal", value: { kind: "css", text } });
const literal = (value: TypedValue): Expr => ({ kind: "literal", value });
/** A string value of a kind: a colour is a colour, a length with a unit is a length, text with a function in it is opaque CSS, the rest is a string. */
function typedString(tk: Tk, v: string, asWritten = false): Expr {
  if (tk.kind === "color") return literal({ kind: "color", value: v });
  if (tk.kind === "length") {
    const m = /^([+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+))([A-Za-z%]*)$/.exec(v.trim());
    if (m && (m[2] === "" ? Number(m[1]) === 0 : LENGTH_UNITS.has(m[2]!)))
      return literal({ kind: "length", value: Number(m[1]), unit: (m[2] === "" ? "px" : m[2]) as LengthUnit, from: asWritten ? ("literal" as const) : ("string" as const) });
  }
  // `{ literal }` on a length slot keeps its mark, so the length check can read a several-length form (`50% / 10%`) as written
  if (asWritten && tk.kind === "length" && !v.includes("(")) return literal({ kind: "string", value: v, from: "literal" });
  return v.includes("(") ? css(v) : literal({ kind: "string", value: v });
}
/** A number in a length slot is px (F15: `base: 16` under `unit: "rem"` is 16px, printed `1rem` by `rootSize`), except in an `em` slot, where it is em. */
function typedNumber(tk: Tk, v: number): Expr {
  return literal(tk.kind === "length" ? { kind: "length", value: v, unit: tk.unit === "em" ? "em" : "px" } : { kind: "number", value: v });
}
/** A scalar of a structured field: no kind is known for it yet. */
const scalar = (v: unknown): Expr =>
  typeof v === "number" ? literal({ kind: "number", value: v }) : typeof v === "string" ? (v.includes("(") ? css(v) : literal({ kind: "string", value: v })) : literal({ kind: typeof v === "boolean" ? "boolean" : "value", value: v });

/** One operand of a modifier (a number, an alias, a `{ ref }` with its own modifiers, a colour or length text). */
function operand(v: unknown, tk: Tk): Expr {
  if (typeof v === "string") {
    const a = parseAlias(v);
    return a !== undefined ? { kind: "ref", path: a } : typedString(tk, v);
  }
  if (typeof v === "number") return literal({ kind: "number", value: v });
  return expr(v, tk);
}

/** `{ ref, modifiers }`: the base reference, then one `derive` per modifier, in order, the previous one first among the arguments (the function's `argument.form` says how each argument maps). */
function derivation(v: Dict, tk: Tk): Expr {
  let acc: Expr = { kind: "ref", path: String(v["ref"]) };
  const mods = Array.isArray(v["modifiers"]) ? (v["modifiers"] as unknown[]) : [];
  for (const m of mods) {
    if (!isPlain(m)) continue;
    const [fn, arg] = Object.entries(m)[0] ?? [];
    if (fn === undefined) continue;
    const shape = deriveShape(fn);
    if (shape === "params" && isPlain(arg)) acc = { kind: "derive", fn, args: [acc], params: Object.fromEntries(Object.entries(arg).filter((e): e is [string, number] => typeof e[1] === "number")) };
    else if (shape === "candidates") {
      const candidates = Array.isArray(arg) ? arg : isPlain(arg) && Array.isArray(arg["candidates"]) ? (arg["candidates"] as unknown[]) : [];
      const method = isPlain(arg) && typeof arg["method"] === "string" ? arg["method"] : undefined;
      // `over` (Q1056): the backgrounds follow the candidates among the arguments, `params.over` their count, so the reads graph orders and checks them like any operand
      const over = isPlain(arg) && Array.isArray(arg["over"]) ? (arg["over"] as unknown[]) : [];
      const params = { ...(method !== undefined && { method }), ...(over.length > 0 && { over: over.length }) };
      acc = { kind: "derive", fn, args: [acc, ...candidates.map((c) => operand(c, tk)), ...over.map((c) => operand(c, tk))], ...(Object.keys(params).length > 0 && { params }) };
    } else acc = { kind: "derive", fn, args: [acc, operand(arg, tk)] };
  }
  return acc;
}

/** A join's parts, nested joins flattened; text parts are opaque CSS. */
function joinParts(parts: unknown, tk: Tk, out: Expr[] = []): Expr[] {
  for (const p of Array.isArray(parts) ? (parts as unknown[]) : []) {
    // a JSON alias (`"{borders.width.thin}"`) is a reference, as everywhere else; other text is opaque CSS
    if (typeof p === "string") out.push(parseAlias(p) !== undefined ? { kind: "ref", path: parseAlias(p)! } : css(p));
    else if (isPlain(p) && "join" in p) joinParts(p["join"], tk, out);
    else out.push(operand(p, tk));
  }
  return out;
}

/** The node a structured value is checked by: its slot's structured case, or the list case's layer. */
const nodeOfValue = (slot: Slot, v: unknown): AnyNode | undefined => (Array.isArray(v) ? arrayCase(slot)?.[1] : slot.structured?.find(([t]) => testHolds(t, v))?.[1]);

/**
 * A list or object of fields as a structured value: layers of named fields. A nested list of objects or an object is a struct named
 * `<kind>.<field singular>` (`gradient.stop`); a map keyed by selectors (keyframes) is one layer per key, `{ selector, declarations }`,
 * the declarations a struct of `<kind>.stop`. `node` is the grammar node of the value, for the marks on its fields.
 */
function struct(valueKind: string, v: unknown, tk: Tk, node: AnyNode | undefined): Expr {
  const n = pick(node, v);
  if (Array.isArray(v)) {
    const item = n && n.tag === "arr" ? n.item : undefined;
    return { kind: "struct", valueKind, layers: v.map((x) => layer(valueKind, x, tk, item)) };
  }
  if (isPlain(v) && n && n.tag === "obj" && Object.keys(n.props).length === 0 && n.opts.rest) {
    const restNode = n.opts.rest.value;
    return {
      kind: "struct",
      valueKind,
      layers: Object.entries(v).filter(([, x]) => x !== undefined).map(([selector, decl]) => ({ selector: literal({ kind: "string", value: selector }), declarations: struct(`${valueKind}.stop`, decl, tk, restNode) })),
    };
  }
  return { kind: "struct", valueKind, layers: [layer(valueKind, v, tk, n)] };
}
function layer(valueKind: string, x: unknown, tk: Tk, node: AnyNode | undefined): Readonly<Record<string, Expr>> {
  if (!isPlain(x) || hasForm(x)) return { value: field(valueKind, x, tk, undefined) };
  const n = pick(node, x);
  return Object.fromEntries(
    Object.entries(x)
      .filter(([, fx]) => fx !== undefined)
      .map(([k, fx]) => [k, field(`${valueKind}.${singular(k)}`, fx, tk, n && n.tag === "obj" ? (n.props[k]?.node ?? n.opts.rest?.value) : undefined)]),
  );
}
function field(valueKind: string, x: unknown, tk: Tk, node: AnyNode | undefined): Expr {
  if (typeof x === "string") {
    const a = parseAlias(x);
    if (a !== undefined) return { kind: "ref", path: a };
    const reads = pick(node, x)?.reads;
    if (reads !== undefined && reads.startsWith("link:")) return { kind: "ref", path: `${reads.slice(5)}.${x}` };
    return scalar(x);
  }
  if (isPlain(x)) return hasForm(x) ? expr(x, tk) : struct(valueKind, x, tk, node);
  if (Array.isArray(x)) return x.length > 0 && x.every(isPlain) ? struct(valueKind, x, tk, node) : literal({ kind: "list", value: x });
  return scalar(x);
}

/** A raw value as an expression (the slot's own structured and list forms included). Throws `ValueError` for a shape that is no value of the slot. */
function expr(v: unknown, tk: Tk): Expr {
  const slot = tk.slot;
  if (typeof v === "string") {
    const a = parseAlias(v);
    return a !== undefined ? { kind: "ref", path: a } : typedString(tk, v);
  }
  if (typeof v === "number") {
    // a number in a slot with palette steps is a step of the token's palette: the reference `<domain>.<palette>.<step>` (S5 resolves it)
    if (slot.steps) {
      if (tk.palette === undefined) throw new ValueError(slot.steps.problem, slot.steps.fix);
      return { kind: "ref", path: `${tk.domain}.${tk.palette}.${v}` };
    }
    return typedNumber(tk, v);
  }
  if (Array.isArray(v)) return struct(slot.kind ?? tk.kind, v, tk, nodeOfValue(slot, v));
  if (!isPlain(v)) return scalar(v);
  if ("ref" in v) return derivation(v, tk);
  if ("external" in v) return { kind: "external", name: String(v["external"]) };
  if ("var" in v) return { kind: "var", name: String(v["var"]), ...(!isNone(v["fallback"]) && { fallback: expr(v["fallback"], tk) }) };
  if ("literal" in v) return typedString(tk, String(v["literal"]), true);
  if ("join" in v) return { kind: "derive", fn: "join", args: joinParts(v["join"], tk) };
  if ("local" in v) throw new ValueError("a component variable is not a token value", "write the value, or ref() a token", "value.local-place");
  if ("step" in v) {
    if (slot.steps && tk.palette === undefined) throw new ValueError(slot.steps.problem, slot.steps.fix);
    if (!slot.steps) throw new ValueError("a step is a palette step, and this token takes none", "write the value");
    return { kind: "ref", path: `${tk.domain}.${tk.palette}.${String(v["step"])}` };
  }
  if (structuredHolds(slot, v)) return struct(slot.kind ?? tk.kind, v, tk, nodeOfValue(slot, v));
  throw new ValueError("this object is not a value of this token", "write a literal, ref(), a derivation, join, external or var");
}

/**
 * A `css` or `vars` value of a part, a mixin or a global element as an expression: the token value forms with no slot. A number stays a
 * number (its print by property is the catalogue's), a string with a length's form is a length, one with a function is opaque CSS, the rest a
 * string; `{ local }` is a component variable, its path qualified by `local` (`line` in `components.button` → `components.button.line`).
 */
export function cssExpr(v: unknown, local: (name: string) => string = (n) => n): Expr {
  if (typeof v === "number") return literal({ kind: "number", value: v });
  if (isPlain(v) && "local" in v) return { kind: "local", path: local(String(v["local"])) };
  // a unitless number written as a string (`"0"`, `"1.5"`) is text as written: its print by property is the catalogue's
  if (typeof v === "string" && /^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(v.trim())) return literal({ kind: "string", value: v });
  if (isPlain(v) && "join" in v) return { kind: "derive", fn: "join", args: (Array.isArray(v["join"]) ? (v["join"] as unknown[]) : []).map((p) => (typeof p === "string" ? (parseAlias(p) !== undefined ? { kind: "ref" as const, path: parseAlias(p)! } : css(p)) : cssExpr(p, local))) };
  return expr(v, { path: "", slot: {} as Slot, domain: "", kind: "length" });
}


// ---- widths and condition text

/** A breakpoint range as the px interval it covers, or undefined when a name is unknown. */
export const widthOf = (at: Range, context: Context): [number, number] | undefined => rangePx(at, context);
const modeText = (m: ModeMap): string => Object.entries(m).map(([k, v]) => `${k} ${v === true ? "on" : v}`).join(" and ");
function condText(c: Condition): string {
  const parts = [...(c.mode ? [modeText(c.mode as ModeMap)] : []), ...(c.at ? [`at ${Object.entries(c.at).map(([k, v]) => `${k} ${v}`).join(" ")}`] : []), ...(c.container ? [`container ${JSON.stringify(c.container)}`] : [])];
  return parts.join(", ") || "the base";
}
const sameModes = (a: ModeMap, b: ModeMap): boolean => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

// ---- the builder

interface Soft {
  condition: Condition;
  value: Expr;
  source: string;
  generators?: readonly GeneratorUse[];
}
/** What a token's overrides collect while its form is read: the identity of each cell, for the twice-written check. */
interface Sink {
  tk: Tk;
  /** The token's own value, when it has one (a generator-only entry takes it). */
  value?: Expr;
  overrides: Override[];
  seen: Map<string, string>;
  /** Cells a light/dark pair gives to the dark values: added after the tables, and only where nothing explicit is written. */
  soft: Soft[];
}
/** How a token's path was written: the path as the theme spells it, and the words for the message. */
interface Origin {
  path: string;
  how: string;
}

class Builder {
  readonly tokens: Token[] = [];
  readonly messages: Message[] = [];
  private readonly byPath = new Map<string, Origin>();
  private readonly sinks = new Map<string, Sink>();

  constructor(private readonly context: Context, private readonly units: Readonly<Record<string, string>>) {}

  private err(code: Code, path: string, problem: string, fix: string, sources?: { path: string }[]): void {
    this.messages.push(msg(code, path, problem, fix, sources));
  }

  /** A value as an expression, or undefined (with the error) when it is no value of the slot. */
  private val(tk: Tk, v: unknown, path: string): Expr | undefined {
    try {
      // one token between two others (`{ ref, fluid: { to, value } }`): the reference is the small end, `value` the large one
      if (isPlain(v) && "ref" in v && isPlain(v["fluid"])) {
        const { fluid, ...small } = v;
        const made = fluidForm(fluid as Dict, this.context);
        if ("problem" in made) throw new ValueError(made.problem, made.fix, "build.generator-invalid");
        if (made.defaulted[0]) this.messages.push(msg("value.fluid-range", `${path}.fluid`, `the range of ${tk.path} is the theme's breakpoints where it names none: ${made.defaulted.join(", ")}; a breakpoint added before or after them moves it`, "write from and to to fix the range"));
        return { kind: "fluid", small: expr(small, tk), large: expr((fluid as Dict)["value"], tk), ...made.range };
      }
      return expr(v, tk);
    } catch (e) {
      if (e instanceof ValueError) {
        this.err(e.code, path, e.problem, e.fix);
        return undefined;
      }
      throw e;
    }
  }

  // ---- modes

  /** The theme mode: the one that has `scheme`, and the values it gives dark (there must be a light one and a dark one). */
  private theme(): { name: string; dark: string[] } | undefined {
    for (const [name, m] of Object.entries(this.context.modes)) {
      if (m.kind !== "values" || !m.scheme) continue;
      const dark = m.values.filter((v) => m.scheme![v] === "dark");
      return dark.length > 0 && m.values.some((v) => m.scheme![v] === "light") ? { name, dark } : undefined;
    }
    return undefined;
  }

  /** A mode value as the condition holds it, or undefined (with an error) when the registry has no such mode or value. */
  private modeValue(mode: string, value: string, path: string, table: string): string | true | undefined {
    const m = this.context.modes[mode];
    if (!m) {
      this.err("build.mode-unknown", path, `${table} names the mode ${JSON.stringify(mode)}, which the theme does not declare`, `declare it in modes (modes: { ${mode}: ["default", ${JSON.stringify(value)}] })`);
      return undefined;
    }
    if (m.kind === "onOff") {
      if (value === "true") return true;
      this.err("build.mode-value-unknown", path, `${table} writes ${JSON.stringify(value)} for the on/off mode ${JSON.stringify(mode)}, which has only the value true`, "write true");
      return undefined;
    }
    if (m.values.includes(value)) return value;
    const near = nearest(value, m.values);
    this.err("build.mode-value-unknown", path, `${JSON.stringify(value)} in ${table} is not a value of the mode ${JSON.stringify(mode)} (${quote(m.values)})`, near ? `did you mean ${JSON.stringify(near)}? Or add the value to modes.${mode}` : `write one of ${quote(m.values)}, or add the value to modes.${mode}`);
    return undefined;
  }

  // ---- cells

  private cond(mode: ModeMap, rest: Partial<Condition> = {}): Condition {
    return canonicalize({ ...(Object.keys(mode).length > 0 && { mode }), ...rest });
  }

  /** One override, unless its condition was already written for the token (twice, in two places). */
  private add(sink: Sink, condition: Condition, value: Expr, source: string, generators?: readonly GeneratorUse[]): void {
    const key = conditionKey(condition);
    const first = sink.seen.get(key);
    if (first !== undefined) {
      this.err("build.token-cell-twice", source, `${sink.tk.path} has two values for ${condText(condition)}`, `keep one: ${first} or ${source}, and remove the other`, [{ path: first }]);
      return;
    }
    sink.seen.set(key, source);
    sink.overrides.push({ condition, value, source, ...(generators && generators.length > 0 && { generators }) });
  }

  /** The dark half of a light/dark pair: a soft cell for every value whose scheme is dark. */
  private softDark(sink: Sink, mode: ModeMap, rest: Partial<Condition>, second: unknown, source: string, generators: readonly GeneratorUse[]): void {
    const th = this.theme()!;
    const value = this.val(sink.tk, second, source);
    if (!value) return;
    for (const d of th.dark) sink.soft.push({ condition: this.cond({ ...mode, [th.name]: d }, rest), value, source, generators });
  }

  /**
   * The cell of a value under `mode` and `rest` (a breakpoint or container). A light/dark pair is its first value in this cell, and its
   * second in the cell of every value of the theme mode whose scheme is dark, where nothing explicit is written; it needs the theme
   * mode, and no `theme` already in the cell. Generators the value carries go to every cell the pair makes.
   */
  private addValue(sink: Sink, mode: ModeMap, rest: Partial<Condition>, v: unknown, source: string, generators: readonly GeneratorUse[] = []): void {
    if (Array.isArray(v) && pairable(sink.tk.slot) && v.length === 2) {
      const th = this.theme();
      if (!th) {
        this.err("build.token-pair", source, `the light/dark pair ${pairText(v)} needs the theme mode, and no mode declares scheme with a light and a dark value`, PAIR_FIX);
        return;
      }
      if (th.name in mode) {
        this.err("build.token-pair", source, `the light/dark pair ${pairText(v)} sits under the mode ${JSON.stringify(th.name)}, which it sets itself`, "write the one value for this cell, or move the pair out of the theme mode's entry");
        return;
      }
      const gens = generators;
      const first = this.val(sink.tk, v[0], source);
      if (first) this.add(sink, this.cond(mode, rest), first, source, gens);
      this.softDark(sink, mode, rest, v[1], source, gens);
      return;
    }
    const value = this.val(sink.tk, v, source);
    if (value) this.add(sink, this.cond(mode, rest), value, source, generators);
  }

  /** A token's `when` entry: `if` holds a breakpoint or a container, nothing else. */
  private whenCondition(raw: unknown, path: string): Condition | undefined {
    if (!isPlain(raw)) return undefined;
    const ifs = raw["if"];
    if (isPlain(ifs)) {
      const bad = Object.keys(ifs).filter((k) => ifs[k] !== undefined && !WHEN_KEYS.includes(k));
      if (bad.length > 0) {
        this.err("condition.place", `${path}.if.${bad[0]}`, `${bad[0]} is not a condition of a token's when entry, which holds breakpoints and containers only`, "condition the part that reads the token, or write the value in the token's modes table");
        return undefined;
      }
    }
    try {
      return parseIf(ifs as never);
    } catch (e) {
      if (e instanceof ConditionError) {
        this.messages.push({ ...e.info, path: `${path}.${e.info.path}` });
        return undefined;
      }
      throw e;
    }
  }

  private generatorsOf(f: Dict, keys: readonly string[], settings: readonly string[], source: string): GeneratorUse[] {
    return keys.filter((k) => (!isNone(f[k]) || (k === "fluid" && f[k] === null)) && !settings.includes(k)).map((k) => ({ key: k, data: f[k], source: `${source}.${k}` }));
  }

  /**
   * The `at`, `when` and `modes` of a token form or a mode entry, as overrides under the modes already held (`mode`). `group` is the
   * names of the token's children and extras, for the children a mode-first entry carries.
   */
  private cells(f: Dict, tk: Tk, sink: Sink, mode: ModeMap, src: string, group: Set<string> | undefined): void {
    if (isPlain(f["at"])) for (const [bp, x] of Object.entries(f["at"])) if (x !== undefined) this.addValue(sink, mode, { at: { min: bp } }, x, `${src}.at.${bp}`);
    if (Array.isArray(f["when"]))
      f["when"].forEach((w, i) => {
        const p = `${src}.when[${i}]`;
        const c = this.whenCondition(w, p);
        if (c && isPlain(w) && !isNone(w["value"])) this.addValue(sink, mode, c, w["value"], p);
      });
    if (isPlain(f["modes"]))
      for (const [m, values] of Object.entries(f["modes"])) {
        if (!isPlain(values)) continue;
        const table = `${src}.modes.${m}`;
        for (const [v, e] of Object.entries(values)) {
          const mv = this.modeValue(m, v, `${table}.${v}`, table);
          if (mv === undefined) continue;
          if (m in mode) {
            this.err("build.token-cell-twice", `${table}.${v}`, `the mode ${JSON.stringify(m)} is nested under itself`, "a combination names each mode once: move this entry beside the other one");
            continue;
          }
          this.entry(e, tk, sink, { ...mode, [m]: mv }, `${table}.${v}`, group);
        }
      }
  }

  /** The fix of `build.token-mode-adds`: a group whose steps a scale makes follows the base; a group of named steps writes the new group-level table with its steps; else the child first. */
  private addsFix(tk: Tk, mode: ModeMap, k: string, group: Set<string> | undefined): string {
    const [m, v] = Object.entries(mode).pop() ?? [];
    if (this.tokens.find((t) => t.path === tk.path)?.generators?.length) return `the steps follow the base: write ${v}: { base: … }`;
    return `write ${tk.path}.${k} first, then: modes: { ${m}: { ${v}: { ${[...new Set([...(group ?? []), k])].map((x) => `${x}: …`).join(", ")} } } }`;
  }

  /** A seed key and `base` in one form: the seed is the value, so two values. */
  private twice(src: string, key: string): void {
    this.err("build.generator-invalid", `${src}.${key}`, `${key} and base both give the value`, `write ${key}: <seed> alone, or base: <seed> with ${key}: true`);
  }

  /** One mode entry (a value, or the recursive form): its own value, its nested cells, and the children it carries (mode-first). */
  private entry(e: unknown, tk: Tk, sink: Sink, mode: ModeMap, src: string, group: Set<string> | undefined): void {
    const f: Dict = isValue(tk.slot, e) ? { base: e } : (e as Dict);
    const entryKeys = Object.keys(tk.slot.entryExtras ?? {}).filter((k) => !(tk.slot.settings ?? []).includes(k));
    const generators = this.generatorsOf(f, entryKeys, tk.slot.settings ?? [], src);
    // the seed key written as a seed (a colour, a reference) is this cell's seed, the same as at the token: `ladder: "#a78bfa"` under a mode is that mode's seed
    const seed = seedOf(f, tk.slot.seed);
    if (seed !== undefined && !isNone(f["base"])) this.twice(src, tk.slot.seed!);
    const value = isNone(f["base"]) ? seed : f["base"];
    if (!isNone(value)) this.addValue(sink, mode, {}, value, seed === value ? `${src}.${tk.slot.seed}` : isValue(tk.slot, e) ? src : `${src}.base`, generators);
    else if (generators.length > 0) {
      // the cell's own value: the dark half of a pair when the token has one for this cell, else the token's
      const key = conditionKey(this.cond(mode));
      const own = sink.soft.find((x) => conditionKey(x.condition) === key)?.value ?? sink.value;
      if (own) this.add(sink, this.cond(mode), own, src, generators);
      else this.err("build.token-base-missing", src, `${tk.path} writes ${generators.map((g) => g.key).join(", ")} under a mode and has no base of its own`, "give the token a base the generator grows from");
    }
    this.cells(f, tk, sink, mode, src, group);
    // the children (and extras such as `on`) this entry carries: each is an entry of that child's own table
    for (const [k, cv] of Object.entries(f)) {
      if (cv === undefined || CORE.includes(k) || entryKeys.includes(k) || (tk.slot.settings ?? []).includes(k)) continue;
      const target = group?.has(k) ? this.sinks.get(`${tk.path}.${k}`) : undefined;
      if (!target) {
        this.err("build.token-mode-adds", `${src}.${k}`, `${JSON.stringify(k)} is written under a mode, but ${tk.path} has no child ${JSON.stringify(k)}${sink.value ? " beside its base" : ""}: a mode never adds a token`, this.addsFix(tk, mode, k, group), [{ path: `${tk.path}.${k}` }]);
        continue;
      }
      this.entry(cv, target.tk, target, mode, `${src}.${k}`, undefined);
    }
  }

  // ---- tokens

  /** A token, a child or an extra at `tk.path`; its children are emitted after it. */
  emit(tk: Tk, v: unknown, role: "token" | "child", origin: Origin): void {
    const path = tk.path;
    const earlier = this.byPath.get(path);
    if (earlier !== undefined) {
      this.err("name.clash", origin.path, `${JSON.stringify(path)} is made twice: ${origin.how}, and ${earlier.how}`, "rename one of them", [{ path: earlier.path }]);
      return;
    }
    this.byPath.set(path, origin);
    const slot = tk.slot;
    const settings = slot.settings ?? [];
    const f: Dict = isValue(slot, v) ? { base: v } : (v as Dict);
    const paletteKey = slot.steps?.needs;
    const t: Tk = {
      ...tk,
      ...(role === "token" && (typeof f["unit"] === "string" || this.units[tk.path] !== undefined) && { unit: typeof f["unit"] === "string" ? f["unit"] : this.units[tk.path]! }),
      ...(role === "token" && paletteKey !== undefined && typeof f[paletteKey] === "string" && { palette: f[paletteKey] as string }),
    };

    const extraKeys = role === "token" ? Object.keys(slot.extras ?? {}) : Object.keys(slot.childExtras ?? {});
    const asChild = role === "token" ? (slot.asChild ?? []) : [];
    const own = [...CORE, ...extraKeys, ...asChild];
    const kids = Object.entries(f).filter(([k, x]) => x !== undefined && !own.includes(k));
    const extras = asChild.filter((k) => !isNone(f[k]));
    const groupNames = new Set([...kids.map(([k]) => k), ...extras]);

    // the value: base (a pair gives its first), or the seed a generator grows from
    const sink: Sink = { tk: t, overrides: [], seen: new Map(), soft: [] };
    this.sinks.set(path, sink);
    const seedKey = slot.seed;
    // the seed key holds the token's value when it is a colour, a reference (or a derivation) or a [light, dark] pair, and there is no base
    const seed = seedOf(f, seedKey);
    if (seed !== undefined && !isNone(f["base"])) this.twice(path, seedKey!);
    const written = isValue(slot, v) ? path : `${path}.base`;
    const at = seed !== undefined && isNone(f["base"]) ? `${path}.${seedKey}` : written; // where an error points: the key written
    let base = isNone(f["base"]) ? seed : f["base"];
    let second: unknown;
    let paired = false;
    if (Array.isArray(base) && pairable(slot) && base.length === 2) {
      if (!this.theme()) this.err("build.token-pair", at, `the light/dark pair ${pairText(base)} needs the theme mode, and no mode declares scheme with a light and a dark value`, PAIR_FIX);
      else {
        paired = true;
        second = base[1];
      }
      base = base[0];
    }
    const generators = role === "token" ? this.generatorsOf(f, extraKeys, settings, path) : [];
    const value = !isNone(base) ? this.val(t, base, at) : undefined;
    if (value) {
      sink.value = value;
      const token: Mut<Token> = { path, kind: t.kind, value, overrides: sink.overrides, source: path, rawPath: written };
      if (t.unit !== undefined && t.kind === "length") token.unit = t.unit;
      if (f["live"] === true) token.live = true;
      if (typeof f["$description"] === "string") token.description = f["$description"];
      if (isPlain(f["$extensions"])) token.extensions = f["$extensions"];
      if (generators.length > 0) token.generators = generators;
      this.tokens.push(token);
      // the dark cell carries the generators a mode entry may write (a ladder), not the ones only the token reads (a harmony): it is the token's own harmony that turns both seeds
      if (paired) this.softDark(sink, {}, {}, second, written, generators.filter((g) => !extraKeys.includes(g.key) || g.key in (slot.entryExtras ?? {})));
    }

    // the children and extras, each its own token with its own table; then this token's cells (a mode-first entry spreads into theirs)
    for (const [k, x] of kids) this.emit({ ...t, path: `${path}.${k}` }, x, "child", { path: `${path}.${k}`, how: `as a child of ${path}` });
    for (const k of extras) this.emit({ ...t, path: `${path}.${k}` }, f[k], "child", { path: `${path}.${k}`, how: `as an extra of ${path}` });
    if (!value) {
      // a group of named steps with no base takes its mode table (Q1379): each entry holds children's values, the same cells as each child's own table
      if (groupNames.size > 0 && generators.length === 0 && isPlain(f["modes"]) && isNone(f["when"]) && isNone(f["at"])) {
        if (this.groupTable(f["modes"], t, path)) this.cells(f, t, sink, {}, path, groupNames);
        return;
      }
      if (generators.length > 0 || ["modes", "when", "at"].some((k) => !isNone(f[k])))
        this.err("build.token-base-missing", path, `${path} writes ${generators.length > 0 ? generators.map((g) => g.key).join(", ") : "values for modes or breakpoints"} and has no base`, "write its base (the value the others change); a token of children only has no modes, when or at of its own");
      return;
    }
    this.cells(f, t, sink, {}, path, groupNames);
  }

  /** Whether every entry of a group's mode table (a group with no base) holds children's values, not a value of the group itself; says so when one does not. */
  private groupTable(modes: Dict, tk: Tk, path: string): boolean {
    // an entry holds the children's values: a value for the group itself (a value, `base`, `at`, `when`, a nested `modes`) belongs in a child's own table
    const bad = Object.entries(modes).flatMap(([m, vs]) => Object.entries(isPlain(vs) ? vs : {}).filter(([, e]) => isValue(tk.slot, e) || ["base", "at", "when", "modes"].some((k) => isPlain(e) && !isNone(e[k]))).map(([v]) => `${m}.${v}`));
    for (const x of bad) this.err("build.token-base-missing", `${path}.modes.${x}`, `${path} has no base: ${x} holds children only`, "write it in a child's table");
    return bad.length === 0;
  }

  // ---- after every token: the pair's soft cells, the winner checks

  finish(): void {
    for (const sink of this.sinks.values()) {
      for (const s of sink.soft) {
        const key = conditionKey(s.condition);
        if (sink.seen.has(key)) continue; // an explicit value wins (Q594)
        sink.seen.set(key, s.source);
        sink.overrides.push({ condition: s.condition, value: s.value, source: s.source, ...(s.generators && s.generators.length > 0 && { generators: s.generators }) });
      }
      this.winners(sink);
    }
  }

  /**
   * The winner checks (see `Override`): two cells on different modes that can both hold, with no cell for their combination (at any
   * width), would let the nearer attribute win; and two cells of one mode set whose widths overlap with neither inside the other have no
   * narrower one. Both are errors naming the cells.
   */
  private winners(sink: Sink): void {
    const path = sink.tk.path;
    const all = sink.overrides;
    const modal = all.filter((o) => o.condition.mode !== undefined);
    const widths = (o: Override): [number, number] | undefined => (o.condition.at ? widthOf(o.condition.at, this.context) : [0, Infinity]);
    const overlap = (a: Override, b: Override): boolean => {
      const x = widths(a);
      const y = widths(b);
      return x === undefined || y === undefined || (x[0] < y[1] && y[0] < x[1]);
    };
    const reported = new Set<string>();
    for (let i = 0; i < modal.length; i++)
      for (let j = i + 1; j < modal.length; j++) {
        const a = modal[i]!;
        const b = modal[j]!;
        const am = a.condition.mode as ModeMap;
        const bm = b.condition.mode as ModeMap;
        if (Object.keys(am).some((k) => k in bm && bm[k] !== am[k])) continue;
        if (Object.keys(am).every((k) => k in bm) || Object.keys(bm).every((k) => k in am)) continue;
        if (!overlap(a, b)) continue;
        const union = { ...am, ...bm };
        const key = JSON.stringify(Object.entries(union).sort());
        if (reported.has(key) || modal.some((o) => sameModes(o.condition.mode as ModeMap, union))) continue;
        reported.add(key);
        const order = Object.entries(union).sort(([x], [y]) => (x < y ? -1 : 1));
        const spell = (xs: [string, string | true][]): string => xs.map(([k, v]) => `modes.${k}.${v}`).join(".");
        this.err(
          "build.token-combination",
          path,
          `${path} has a value for ${modeText(am)} and one for ${modeText(bm)}, and none for both together (${modeText(union)}), which can hold on one element`,
          `write the combination once, nested under either entry: ${spell(order)}, or the same with the modes in another order`,
          [{ path: a.source }, { path: b.source }],
        );
      }
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i]!;
        const b = all[j]!;
        if (!a.condition.at || !b.condition.at || a.condition.container || b.condition.container) continue;
        if (!sameModes((a.condition.mode ?? {}) as ModeMap, (b.condition.mode ?? {}) as ModeMap)) continue;
        const x = widths(a);
        const y = widths(b);
        if (!x || !y || !(x[0] < y[1] && y[0] < x[1])) continue;
        const inside = (p: [number, number], q: [number, number]): boolean => q[0] <= p[0] && p[1] <= q[1];
        if (inside(x, y) && inside(y, x)) {
          // the same range written two ways (`only: "md"` and `min: "md", max: "lg"` with lg next to md): neither covers less, so the printed variable would appear twice
          this.err("build.token-width-tie", path, `${path} has values for ${condText(a.condition)} and for ${condText(b.condition)}, whose widths are the same range, so neither covers less than the other`, "write one entry for that range, or change one of the ranges", [{ path: a.source }, { path: b.source }]);
          continue;
        }
        if (inside(x, y) || inside(y, x)) continue;
        this.err("build.token-width-tie", path, `${path} has values for ${condText(a.condition)} and for ${condText(b.condition)}, whose widths overlap and neither covers less than the other`, "end one range where the other starts (min and max at the same breakpoint), or write the value for the overlap", [{ path: a.source }, { path: b.source }]);
      }
  }
}

/**
 * The model's tokens from a merged, checked raw theme: the default walk. `context` is `buildContext`'s (its mode registry names the
 * modes and values a table may use); `grammar` is the raw-theme grammar the token slots are found in. Collect-all: every message is
 * returned, with the tokens it could still make. Names, ranges and kinds are the checker's and the kind pass's.
 */
export function buildTokens(raw: Raw, context: Context, options: BuildTokensOptions): TokensResult {
  const b = new Builder(context, options.units);
  for (const { domain, key, slot, value } of tokenSlotsOf(raw, options.grammar)) {
    // a key spelt with a dot would meet a child of that path: say how it was written
    const path = `${domain}.${key}`;
    const spelt = key.includes(".") ? `${domain}[${JSON.stringify(key)}]` : path;
    b.emit({ path, slot, domain, kind: slot.model ?? slot.kind ?? "string" }, value, "token", { path: spelt, how: key.includes(".") ? `as the key ${spelt}` : `as ${path}` });
  }
  b.finish();
  return { tokens: b.tokens, messages: b.messages };
}
