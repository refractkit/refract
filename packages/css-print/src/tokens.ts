// The root token block (ADR 0007 decision 6, ADR 0010 decision 6): `@layer refract.tokens { :root { --<prefix>-<path>: …; } }`, every token at its defaults, in the model's path order. What a token prints as
// comes from `core.values()` and its `form` (ADR 0008 decision 3): a plain reference is `var()`, a structured value takes its fields' forms, a value core can't know is its expression, the rest is the resolved
// value. The number rule is the interface's: a length is kept in px and printed in its slot's unit (`entry.unit`, `model.context.rootSize`), a time is ms, a colour is `core.spell(…, "oklch")`.
import type { Core, EntryValue, Expr, ModeInfo, ThemeModel, Token, ValueEntry, WhenValue } from "@refractkit/core/adapter";
import { exprText, literalText, NoForm } from "./expression.js";
import { fluidText } from "./fluid.js";
import { bindingSelector, boundBy, modeSelector, modeSelectors, setsSelectors, unsetCondition, windowText } from "./selectors.js";
import { carriers, rootOf, rootSelector } from "./sheet.js";
import type { Mode } from "./selectors.js";
import { emitFor, oneLine } from "./emit.js";
import type { Emit } from "./emit.js";
import { keyframesPiece, printKeyframes, STRUCTURED_KINDS, structuredText } from "./structured.js";
import type { KeyframesPiece } from "./structured.js";
import { assertTokenSelector } from "./specificity.js";
import type { Names } from "./expression.js";

export { bindingSelector, modeSelector };

const digits = (n: number): string => {
  const s = String(n);
  if (!/e/i.test(s)) return s === "-0" ? "0" : s;
  return n.toFixed(20).replace(/\.?0+$/, "");
};

/** The kinds whose value is a structured block this printer does not write yet: a token of one is left out and reported (`css.not-yet`). */
export class NotYet extends Error {}

/** A resolved value as CSS text: the value carries its unit (a length in its slot's unit, a time in ms), so this adds none. */
export function valueText(v: EntryValue, n: Pick<Names, "core" | "rootSize">): string {
  const { core } = n;
  const x = v as { kind: string; value?: unknown; unit?: string; text?: string; fluid?: unknown };
  switch (x.kind) {
    case "color":
      return core.spell(v, "oklch");
    case "length":
      if (x.fluid !== undefined) return fluidText(v as never, n.rootSize);
    // falls through
    case "time":
      return `${digits(x.value as number)}${x.unit}`;
    case "number":
      return digits(x.value as number);
    case "string":
    case "easing":
      return x.value as string;
    case "css":
      return x.text as string;
    default:
      throw new NotYet(`a ${x.kind} value`);
  }
}

/** A colour keyword (`transparent`, `currentColor`) is a string value, printed as written; a colour with numbers is spelled. */
const keyword = (v: EntryValue): string | undefined => {
  const x = (v as { value?: unknown }).value;
  return typeof x === "string" ? x : undefined;
};

/** A shadow: `[inset] offsetX offsetY blur [spread] color` per layer, zero lengths bare, layers joined by `, `. A field the entry calls an expression prints from the expression. */
function shadowText(e: ValueEntry, n: Names): string {
  const layers = (e.value as { value: readonly Record<string, EntryValue>[] }).value;
  const written = e.derivation?.kind === "struct" ? e.derivation.layers : [];
  const len = (f: EntryValue | undefined): string => {
    const x = f as { kind: string; value: number | string; unit?: string; text?: string } | undefined;
    if (x === undefined || x.value === 0) return "0";
    // a CSS function (`calc()`, `clamp()`) is a `css` value: its text prints as written
    if (x.kind === "css" && typeof x.text === "string") return x.text;
    // a length written as a string (`"0.25rem"`) prints as written
    if (typeof x.value === "string") return x.value;
    return x.kind === "length" ? valueText(f!, n) : `${digits(x.value)}px`;
  };
  return layers
    .map((layer, i) => {
      const own = written[i] ?? {};
      const field = (name: string): string => (e.fields?.[name] === "expression" && own[name] !== undefined ? exprText(own[name]!, n) : name === "color" ? keyword(layer[name]!) ?? n.core.spell(layer[name]!, "oklch") : len(layer[name]));
      const inset = (layer["inset"] as { value?: unknown } | undefined)?.value === true ? "inset " : "";
      const spread = layer["spread"] !== undefined && ((layer["spread"] as { value: number }).value !== 0 || own["spread"]?.kind === "ref") ? ` ${field("spread")}` : "";
      return `${inset}${field("offsetX")} ${field("offsetY")} ${field("blur")}${spread} ${field("color")}`;
    })
    .join(", ");
}

/** A shadow core could not resolve (a field is `{ var }`, so its value is unknown): printed from the fields' expressions. A bare number is px (0 is bare), anything else prints as the expression or literal it is. */
function shadowFromFields(e: ValueEntry, n: Names): string {
  const layers = (e.derivation as { layers: readonly Record<string, Expr>[] }).layers;
  const field = (l: Record<string, Expr>, name: string): string => {
    const f = l[name];
    if (f === undefined) return "0";
    if (f.kind !== "literal") return exprText(f, n);
    const v = f.value as { kind: string; value?: unknown };
    return v.kind === "number" ? (v.value === 0 ? "0" : `${digits(v.value as number)}px`) : literalText(v as never, n);
  };
  return layers
    .map((l) => {
      const inset = ((l["inset"] as { value?: { value?: unknown } } | undefined)?.value?.value) === true ? "inset " : "";
      const spread = l["spread"] !== undefined ? ` ${field(l, "spread")}` : "";
      return `${inset}${field(l, "offsetX")} ${field(l, "offsetY")} ${field(l, "blur")}${spread} ${field(l, "color")}`;
    })
    .join(", ");
}

/** The paths of the tokens whose references print as a name, not `var()` (the keyframes kind, "Reference form"). */
export const nameFormOf = (entries: readonly ValueEntry[]): ReadonlyMap<string, string> => {
  const by = new Map(entries.map((e) => [e.path, e] as const));
  // an alias of a keyframes token is the same animation: its name is the aliased token's (the chain's end), and it prints no `@keyframes` block of its own
  const end = (p: string, depth = 0): string => {
    const a = by.get(p)?.alias;
    return a !== undefined && depth < 16 && by.get(a)?.kind === "keyframes" ? end(a, depth + 1) : p;
  };
  return new Map(entries.filter((e) => e.kind === "keyframes").map((e) => [e.path, end(e.path)] as const));
};

/** An `@layer` block (pretty: closed by a newline, so blocks follow one another after a blank line). */
export const layerText = (out: Emit, name: string, blocks: readonly string[]): string => blocks.length === 0 ? "" : `${out.at(`@layer ${name}`, blocks, 0)}${out.min ? "" : "\n"}`;

/** The unit of the token a scale step hangs under (`layout.sizes.xl` -> `layout.sizes`): `px` or `rem`, or undefined when that token has no length value. */
export function seedUnitOf(model: ThemeModel, core: Core, path: string): string | undefined {
  const parent = path.split(".").slice(0, -1).join(".");
  if (parent === "") return undefined;
  const v = core.valueAt(model, parent) as { kind?: string; unit?: string } | undefined;
  return v?.kind === "length" ? v.unit : undefined;
}

/** What one token's declaration holds: exactly what the entry's `print` says: the derivation's CSS for an expression, the value for a resolved one. */
export function declarationValue(e: ValueEntry, n: Names): string {
  // a live scale step's value is a bare number of px; its slot's unit is its seed's (the scale's parent token), so a rounded step can print it back (ADR 0002 decision 9, Q833)
  const unit = (e.value as { unit?: string } | undefined)?.unit ?? (e.kind === "length" ? n.seedUnit?.(e.path) : undefined);
  const at: Names = { ...n, ...(unit !== undefined && { unit }), ...(e.kind === "time" && { time: true }) };
  // a transition, animation or gradient core cannot resolve (a field over a value it cannot know) still prints from its fields' expressions
  if (e.value === undefined && e.derivation?.kind === "struct" && STRUCTURED_KINDS.has(e.kind)) return structuredText(e, at);
  if (e.value === undefined && e.derivation?.kind === "struct" && e.kind === "shadow") return shadowFromFields(e, at);
  if (e.value === undefined || (e.print === "expression" && e.derivation !== undefined && e.derivation.kind !== "struct")) {
    if (e.derivation === undefined) throw new NoForm("a value core can't know has no expression");
    return exprText(e.derivation, at);
  }
  if (e.value.kind === "shadow") return shadowText(e, at);
  if (STRUCTURED_KINDS.has(e.value.kind)) return structuredText(e, at);
  return valueText(e.value, n);
}

/** What the sheet prints a token's value as, from the model's resolved value, whatever its form (a reference prints as the value it resolves to). Undefined when core cannot know the value. */
export function resolvedText(e: ValueEntry | undefined, n: Names): string | undefined {
  if (e?.value === undefined) return undefined;
  try {
    const text = oneLine(declarationValue({ ...e, print: "resolved", derivation: undefined, fields: undefined } as ValueEntry, n));
    // a live scale step's value is a bare number of px: it takes its slot's unit (the seed's), as the declaration's own printing does
    if (e.value.kind !== "number" || e.kind !== "length") return text;
    const unit = n.seedUnit?.(e.path);
    return unit === "px" ? `${text}px` : unit === "rem" ? `${digits(Math.round(((e.value.value as number) / n.rootSize) * 1e4) / 1e4)}rem` : text;
  } catch {
    return undefined;
  }
}

/** A printed value that is an expression: a function the adapter writes (`calc`, `round`, `clamp`, `min`, `max`, a colour derivation `oklch(from …)`). A toggle expression is known where it is built. */
export const EXPRESSION = /(?<![\w-])(?:calc|round|pow|clamp|min|max|color-mix)\(|\boklch\(from /;
/** The `readable` comment after a declaration ("Readable print"; a star-slash in the value as star-backslash-slash, so it doesn't end there): after the semicolon, on the same line. A value that is already what is printed (a written `min(100%, 72rem)` string) says nothing more, so it gets none; a value read at component variables names them (` at --x: 6px`). */
export const readableNote = (value: string, printed: string, approx = false, inputs: readonly string[] = []): string => (value === printed ? "" : ` /* ${approx ? "≈" : "="} ${value.replace(/\*\//g, "*\\/")}${inputs.length > 0 ? ` at ${inputs.join(", ")}` : ""} */`);
/** Whether the entry's value is computed from a live seed (a live scale step, a live colour or derivation): its comment reads `≈`. */
export const isLive = (e: ValueEntry | undefined): boolean => e?.print === "expression" && e.derivation !== undefined && e.derivation.kind !== "struct";

/** One declaration of a token as the sheets print it, structured: the value text, and where it is declared (the root: no mode; a mode value's block; the media binding of that block; an island's scope). */
export interface DeclRecord {
  value: string;
  mode?: string;
  modeValue?: string | boolean;
  bind?: true;
  scope?: string;
}

export interface Block {
  text: string;
  /** Every printed token's declarations in the order the sheet prints them: the root, the bindings of every mode, then the mode value blocks. */
  decls: ReadonlyMap<string, readonly DeclRecord[]>;
  /** The brand selectors printed: each brand's own rule repeating its block's declarations, with the rule's bytes. */
  selectors: { brand: string; selector: string; bytes: number }[];
  /** The `sets` rules printed: per mode value, the selectors of the parts that fix it, in the order the rule lists them. */
  sets: { mode: string; value: string | boolean; selectors: readonly string[] }[];
  /** The tokens each mode's blocks leave out because a change of that mode cannot reach them (`pruneInsensitive`): an island's file says them again where its changes reach. */
  pruned: ReadonlyMap<string, ReadonlySet<string>>;
  /** Tokens left out, each with why. */
  notYet: { entry: ValueEntry; why: string; noForm: boolean }[];
}

export type Combo = Readonly<Record<string, Mode>>;
export interface ModeRef {
  name: string;
  info: ModeInfo;
}

/** A mode's values in the order a block list uses: the default first, the rest in registry order (the padding ladder's order); an on/off mode is off, then on. */
const blockValues = (info: ModeInfo): Mode[] => (info.kind === "values" ? [info.default, ...info.values.filter((v) => v !== info.default)] : [false, true]);
/** A mode's values in registry order, for toggle lines and toggle expressions; an on/off mode is `on`, `off`. */
const toggleValues = (info: ModeInfo): Mode[] => (info.kind === "values" ? [...info.values] : [true, false]);
export const defaultOf = (info: ModeInfo): Mode => (info.kind === "values" ? info.default : false);
/** The word a mode value is in a toggle variable: kebab, and an on/off mode's `on` / `off`. */
const wordOf = (v: Mode): string => (v === true ? "on" : v === false ? "off" : v);


/**
 * A toggle expression over `rest` (modes in registry order, the first outermost) with the other modes fixed by `combo`: `var(--B-v1, X) var(--B-v2, Y) …`, `leaf` giving the
 * text of a full combination at the innermost. `reads` collects the modes toggled. Shared by tokens and generated part variables.
 */
export function toggleExpression(core: Core, prefix: string, rest: readonly ModeRef[], combo: Combo, leaf: (combo: Combo) => string, reads?: Set<string>): string {
  const [m, ...after] = rest;
  if (m === undefined) return leaf(combo);
  // every leg's inner text first: legs that are all the same text print that text once, with no toggle around it (exact for any toggle state, Q1377), and the mode is not read
  const legs = toggleValues(m.info).map((w) => {
    const inner = reads === undefined ? undefined : new Set<string>();
    return { w, inner, text: toggleExpression(core, prefix, after, { ...combo, [m.name]: w }, leaf, inner) };
  });
  const same = legs.every((l) => l.text === legs[0]!.text);
  if (same) legs[0]!.inner?.forEach((x) => reads?.add(x));
  else {
    reads?.add(m.name);
    for (const l of legs) l.inner?.forEach((x) => reads?.add(x));
  }
  return same ? legs[0]!.text : legs.map((l) => `var(${core.toggleName(m.name, wordOf(l.w), { prefix })}, ${l.text})`).join(" ");
}
/** A token's value as a toggle expression (see `toggleExpression`), the entry of the combination at the innermost. */
function toggled(model: ThemeModel, core: Core, n: Names, prefix: string, path: string, rest: readonly ModeRef[], combo: Combo, reads: Set<string>): string {
  return toggleExpression(core, prefix, rest, combo, (c) => {
    const at = core.entryAt(model, path, c);
    if (at === undefined) throw new NotYet("a value core cannot give under a combination of modes");
    return declarationValue(at, n);
  }, reads);
}

/** The variable names a printed value reads by reference: `var(--x` gives `--x`. */
export const varNames = (text: string): string[] => [...text.matchAll(/var\((--[A-Za-z0-9_-]+)/g)].map((m) => m[1]!);

/**
 * Mode-sensitive declarations only (read as "can change"). For each mode M a token is *M-sensitive* when its text differs between two of M's value blocks (the default's included), when its text reads
 * by reference (`var(--s)`) an M-sensitive token (closure), when what M's values show at some width differs (`shows`: a value written for M beats the token's own `at`, so an equal text is not enough), or when it is in `keep` (a token that varies by a generated mode, the brand: `retheme` writes no brand text, so its blocks keep it). A token in `vary` for M that is not
 * M-sensitive is left out of every block of M (`plan` entries deleted; the result lists them per mode: an island's file re-declares those its changes reach); the root still declares it. A generated mode's blocks stay complete. Every writer of M's blocks (value blocks, bindings, `sets` rules, brand selector rules) reads `plan`, so they stay in step.
 */
function pruneInsensitive(plan: Map<string, { blocks: Map<string, { value: string }>; windows: readonly { lo: number; hi: number; value: string; combo?: Combo }[] }>, ordered: readonly ModeRef[], key: (mode: string, value: Mode) => string, name: (path: string) => string, keep: ReadonlySet<string>, shows: (path: string, mode: ModeRef, value: Mode) => string): Map<string, Set<string>> {
  const pruned = new Map<string, Set<string>>();
  const byName = new Map<string, string>();
  for (const path of plan.keys()) byName.set(name(path), path);
  const refsOf = (text: string): string[] => varNames(text).flatMap((v) => byName.get(v) ?? []);
  for (const mode of ordered) {
    if (mode.info.generated === true) continue; // `retheme` writes no copy for a generated mode (the brand): its blocks stay complete
    const values = blockValues(mode.info);
    const members = [...plan].filter(([, p]) => p.blocks.has(key(mode.name, values[0]!)));
    const sensitive = new Set<string>();
    const refs = new Map<string, string[]>();
    for (const [path, p] of members) {
      const texts = values.map((v) => p.blocks.get(key(mode.name, v))?.value);
      // the breakpoint values count too, read as the cascade reads them: a window of the token's own is no value of a mode value that has a cell, whatever text the cell has
      const seen = p.windows.length === 0 ? [] : values.map((v) => shows(path, mode, v));
      if (keep.has(path) || texts.some((t) => t !== texts[0]) || seen.some((t) => t !== seen[0])) sensitive.add(path);
      refs.set(path, [...texts.flatMap((t) => (t === undefined ? [] : refsOf(t))), ...p.windows.flatMap((w) => refsOf(w.value))]);
    }
    for (let grew = true; grew; ) {
      grew = false;
      for (const [path] of members) {
        if (sensitive.has(path) || !refs.get(path)!.some((r) => sensitive.has(r))) continue;
        sensitive.add(path);
        grew = true;
      }
    }
    for (const [path, p] of members) {
      if (sensitive.has(path)) continue;
      for (const v of values) p.blocks.delete(key(mode.name, v));
      (pruned.get(mode.name) ?? pruned.set(mode.name, new Set()).get(mode.name)!).add(path);
    }
  }
  return pruned;
}

/** One breakpoint value of a token as a declaration's entry: the window's value, expression and form in place of the token's. */
const whenEntry = (e: ValueEntry, w: WhenValue): ValueEntry => ({ path: e.path, kind: e.kind, modes: [], when: [], source: e.source, print: w.print ?? "resolved", ...(w.value !== undefined && { value: w.value }), ...(w.derivation !== undefined && { derivation: w.derivation }), ...(w.fields !== undefined && { fields: w.fields }) });
/** A breakpoint value of a token (`at`, a `when` on a token): its window's sort key and media text, the modes of its own entry (a mode cell that changes by width), its declaration. */
interface Window {
  lo: number;
  hi: number;
  media: string;
  combo?: Combo;
  /** The value, and the declaration. */
  value: string;
  decl: string;
}
/** A token's breakpoint values (`at` is the shorthand of the `when` entries), each as a declaration; the media text is the parts' for an `at`. A value core can't spell throws as the token's own does. `declared`: the declaration itself changes in a mode (the token's `dep`), not only what it reads. */
function windowsOf(e: ValueEntry, model: ThemeModel, n: Names, name: string, readable: boolean, declared: boolean): Window[] {
  const all = e.when.flatMap((w) => {
    const c = w.condition;
    const range = c.kind === "at" ? mediaOf(model, c.min, c.max) : undefined;
    // `via` its own path: a mode's value that beats a width entry, which the order of the blocks here gives with no rule
    if (c.kind !== "at" || range === undefined || w.via === e.path) return [];
    const text = declarationValue(whenEntry(e, w), n);
    const note = readable && EXPRESSION.test(text) ? readableNote(resolvedText(whenEntry(e, { ...w, derivation: undefined, print: "resolved" }), n) ?? text, text) : "";
    return [{ lo: c.min ?? 0, hi: c.max ?? Infinity, media: range, ...(w.combo && { combo: w.combo }), value: text, decl: `${name}: ${text};${note}`, repeats: w.via !== undefined && (w.print ?? "resolved") === "expression" }];
  });
  // `repeats`: the width of a token it reads, printed as an expression (`var(--x)`): the variable it reads changes at that width itself, a rule here would only repeat it. It is said where another value of the token is said at some of those widths, which would show in its place.
  const meet = (a: (typeof all)[number], b: (typeof all)[number]): boolean => a.lo < b.hi && b.lo < a.hi && Object.entries(a.combo ?? {}).every(([m, v]) => (b.combo?.[m] ?? v) === v);
  const said = new Set(all.filter((w) => !w.repeats));
  for (const x of said) for (const w of all) if (!said.has(w) && meet(w, x)) said.add(w); // a Set visits what is added on the way
  const list = all.filter((w) => said.has(w)).map(({ repeats: _, ...w }): Window => w);
  // a declaration that depends on no mode has one text per width: core gives an entry per combination when what it reads varies, and each is the same `var()`
  return declared ? list : [...new Map(list.map(({ combo: _, ...w }) => [`${w.lo}|${w.hi}`, w] as const)).values()];
}
/** The `@media` text of a width range; undefined for one that is every width. */
function mediaOf(model: ThemeModel, min: number | undefined, max: number | undefined): string | undefined {
  const { queryUnit } = model.context;
  const text = windowText(min, max, (px) => (queryUnit === "px" ? `${px}px` : `${px / 16}${queryUnit}`));
  return text === undefined ? undefined : `@media ${text}`;
}
/**
 * The `@media` blocks of breakpoint values: one block per window (narrowest last, so it wins), the values sharing a window and a selector in one rule; `bind` wraps a block in a mode's media binding. The
 * caller says where the rules go (`selectorsOf`): a token's own come right after the root (before the bindings and the mode blocks, which have the same specificity and come later: a mode value holds at every width), a mode cell's own after every mode block.
 */
function windowBlocks(out: Emit, list: readonly Window[], selectorsOf: (w: Window) => { sel: string | readonly string[]; bind?: string }[]): string[] {
  const groups = new Map<string, { bind?: string; media: string; rules: Map<string | readonly string[], string[]> }>();
  for (const w of [...list].sort((a, b) => a.lo - b.lo || b.hi - a.hi))
    for (const { sel, bind } of selectorsOf(w)) {
      const k = `${bind ?? ""}\0${w.media}`;
      const g = groups.get(k) ?? groups.set(k, { ...(bind !== undefined && { bind }), media: w.media, rules: new Map() }).get(k)!;
      (g.rules.get(sel) ?? g.rules.set(sel, []).get(sel)!).push(w.decl);
    }
  return [...groups.values()].map((g) => {
    const depth = g.bind === undefined ? 2 : 3;
    const inner = out.at(g.media, [...g.rules].map(([sel, decls]) => out.rule(sel, decls, depth)), depth - 1);
    return g.bind === undefined ? inner : out.at(g.bind, [inner], 1);
  });
}
/** The selectors a mode cell's breakpoint value prints under: the cell's modes (the first mode's selector, the rest in `:where()` so the specificity stays (0,1,0)), and again on the binding of a media-bound value. `under` is what the cell sits in (an island's scope element). */
function cellSelectors(core: Core, prefix: string, ordered: readonly ModeRef[], w: Window, under?: string): { sel: string | readonly string[]; bind?: string }[] {
  const pairs = ordered.flatMap((m) => (w.combo![m.name] === undefined ? [] : [{ m, v: w.combo![m.name]! }]));
  const join = (sels: string[]): string => `${under === undefined ? sels[0] : `${under} :where(${sels[0]})`}${sels.slice(1).map((x) => `:where(${x})`).join("")}`;
  const attrs = pairs.map(({ m, v }) => modeSelector(core, prefix, m.name, v));
  const bound = pairs.findIndex(({ m, v }) => boundBy(m.info, v) !== undefined);
  // an island's scope element stands in the tree, so its copies never name the host
  const held = under !== undefined || rootOf(core) !== ":host" ? join(attrs) : [`:host(${attrs.map((x) => `:where(${x})`).join("")})`, join(attrs)];
  if (bound < 0) return [{ sel: held }];
  const b = boundBy(pairs[bound]!.m.info, pairs[bound]!.v)!;
  const unset = bindingSelector(core, prefix, pairs[bound]!.m.name);
  if (unset === undefined) return [{ sel: held }];
  const at = rootOf(core) !== ":host" ? join(attrs.map((x, i) => (i === bound ? unset : x))) : `:host(${attrs.map((x, i) => (i === bound ? unsetCondition(core, prefix, pairs[bound]!.m.name) : `:where(${x})`)).join("")})`;
  return [{ sel: held }, { sel: at, bind: `@media (${b.feature}: ${b.value})` }];
}
/** A token whose declarations read a mode's toggles and that more than one mode's blocks hold (a table on two modes, or a table on one and a `var()` into another's): its breakpoint values print whole, a toggle expression at every selector (`tokenBlock`, `scopeBlock`). */
const dependsOnSeveral = (t: Token): boolean => (t.dep ?? []).length >= 1 && new Set([...(t.vary ?? []), ...(t.dep ?? [])]).size >= 2;
/** A width range a value is printed for. */
type Span = Pick<Window, "lo" | "hi" | "media">;
/** The ranges of a list of windows and what they share where two cross, so that at every width the narrowest range that holds lies inside each window that holds. */
function spansOf(list: readonly Window[], model: ThemeModel): Span[] {
  const out = new Map<string, Span>();
  const add = (lo: number, hi: number, media?: string): void => {
    if (lo < hi && !out.has(`${lo}|${hi}`)) out.set(`${lo}|${hi}`, { lo, hi, media: media ?? mediaOf(model, lo > 0 ? lo : undefined, hi < Infinity ? hi : undefined)! });
  };
  for (const w of list) {
    const before = [...out.values()];
    add(w.lo, w.hi, w.media);
    for (const s of before) add(Math.max(s.lo, w.lo), Math.min(s.hi, w.hi));
  }
  return [...out.values()];
}
/** A range to print a token in, and the range its text is read at. */
type Said = Span & { of: Span };
/**
 * The ranges to print a token at, in the order they print (the last that holds wins): its own, without one that says what the range around it says; or, where those cross and it takes fewer, one from each width where its text changes and up.
 * `says` is the token's whole text at a range, `base` its text without a width.
 */
function saidOnce(spans: readonly Span[], model: ThemeModel, says: (s: Span) => string, base?: string): Said[] {
  const own: Said[] = [];
  for (const s of [...spans].sort((a, b) => a.lo - b.lo || b.hi - a.hi)) {
    const before = [...own].reverse().find((x) => x.lo < s.hi && s.lo < x.hi);
    if (before === undefined ? says(s) === base : before.lo <= s.lo && s.hi <= before.hi && says(before) === says(s)) continue;
    own.push({ ...s, of: s });
  }
  const edges = [...new Set([0, ...own.flatMap((s) => [s.lo, s.hi])])].filter((x) => x < Infinity).sort((a, b) => a - b);
  if (own.length < edges.length) return own;
  const between = (lo: number, hi = Infinity): Span => ({ lo, hi, media: mediaOf(model, lo > 0 ? lo : undefined, hi < Infinity ? hi : undefined)! });
  const cells = edges.map((lo, i) => between(lo, edges[i + 1]));
  const changes = cells.filter((s, i) => i === 0 || says(s) !== says(cells[i - 1]!));
  // a range from 0 px needs an end: without one it is every width, which no media query says (the token's own ranges say it in parts)
  const up = changes.flatMap((of, i): Said[] => (of.lo > 0 ? [{ ...between(of.lo), of }] : says(of) === base || !own.some((s) => s.lo === 0) ? [] : [{ ...between(0, changes[i + 1]?.lo), of }]));
  return up.length < own.length && up.every((s) => s.lo > 0 || s.hi < Infinity) ? up : own;
}
/**
 * The windows the cascade reads for a combination of a token's modes, best first: the entry with the most mode keys wins, and at equal keys an entry with a width (a cell's own `at`, or a top-level one) beats one without, the
 * narrowest (the latest start) first. A mode the combination does not name is at its default: an element with no attribute of a mode has the default's value.
 */
function windowsAt(t: Token, list: readonly Window[], model: ThemeModel, combo: Combo): Window[] {
  const { modes } = model.context;
  const fits = (c: Combo = {}): number => (Object.entries(c).every(([m, v]) => String(combo[m] ?? defaultOf(modes[m]!)) === String(v)) ? Object.keys(c).length : -1);
  const cell = Math.max(0, ...t.overrides.filter((o) => o.condition.at === undefined && o.condition.container === undefined).map((o) => fits(o.condition.mode as Combo)));
  return list
    .map((w) => ({ w, k: fits(w.combo) }))
    .filter((x) => x.k >= cell)
    .sort((a, b) => b.k - a.k || b.w.lo - a.w.lo || a.w.hi - b.w.hi)
    .map((x) => x.w);
}
const over = (s: Span) => (w: Window): boolean => w.lo <= s.lo && s.hi <= w.hi;
/** What the cascade gives a token for a combination of its modes over a range: a window that covers it, or `base`, the value of the cell or the token's base. */
const legOf = (t: Token, list: readonly Window[], model: ThemeModel, span: Span, combo: Combo, base: () => string): string => windowsAt(t, list, model, combo).find(over(span))?.value ?? base();
/** The breakpoint values of a token for one combination, one per range, for a rule that holds that combination alone: under a mode value's selector (`combo`), or on the root (none: the defaults). */
function windowsFor(t: Token, list: readonly Window[], model: ThemeModel, combo?: Combo): (Window & { own: boolean })[] {
  const at = windowsAt(t, list, model, combo ?? {});
  return spansOf(list.filter((w) => at.includes(w)), model).flatMap((s) => {
    const w = at.find(over(s));
    return w === undefined ? [] : [{ ...w, ...s, combo, own: w.combo !== undefined }];
  });
}
/** Those of a mode value's own entries first, then the ones it takes from the token: the order they print in. */
const ownFirst = (list: readonly (Window & { own: boolean })[]): Window[] => [...list.filter((w) => w.own), ...list.filter((w) => !w.own)];

export interface TokenPrint {
  min?: boolean;
  untrimmed?: boolean;
  readable?: boolean;
  /** Writes the blocks in place of the adapter's own CSS (the SCSS adapter's, which shields each line). */
  out?: Emit;
}

/**
 * The `refract.tokens` layer. Order of blocks and lines (a convention): modes in registry order; a mode's blocks default value first, then the others in registry order; toggle lines and the legs of a toggle
 * expression in registry order of the values. Planned in full before anything prints: a token that cannot print anywhere (`NotYet`, `NoForm`) is left out of the root and of every block and reported once, and the
 * toggle lines a mode prints are those of every user-flipped mode a token varies by (adding an island never changes this file). A mode's blocks hold only the tokens a change of that mode can reach (`pruneInsensitive`). Only the two typed errors leave a token out; anything else is a bug.
 */
export function tokenBlock(model: ThemeModel, core: Core, prefix: string, rootSize: number, opts: TokenPrint = {}): Block {
  const { block, parts, keyframes } = tokenParts(model, core, prefix, rootSize, opts);
  const out = opts.out ?? emitFor(opts.min === true);
  // the keyframes last in the layer
  return { ...block, text: layerText(out, "refract.tokens", [...parts, ...keyframes.map((k) => printKeyframes(k, 1, out))]) };
}

/** `tokenBlock` without its `@keyframes`: `text` is the layer with the custom properties alone (`""` when there are none), and the keyframes come as data (`printKeyframes` writes one). */
export function tokenBlockAndKeyframes(model: ThemeModel, core: Core, prefix: string, rootSize: number, opts: TokenPrint = {}): Block & { keyframes: readonly KeyframesPiece[] } {
  const { block, parts, keyframes } = tokenParts(model, core, prefix, rootSize, opts);
  return { ...block, text: layerText(opts.out ?? emitFor(opts.min === true), "refract.tokens", parts), keyframes };
}

function tokenParts(model: ThemeModel, core: Core, prefix: string, rootSize: number, opts: TokenPrint): { block: Omit<Block, "text">; parts: readonly string[]; keyframes: readonly KeyframesPiece[] } {
  const { min = false, untrimmed = false } = opts;
  const readable = opts.readable === true && !min;
  const out: Emit = opts.out ?? emitFor(min);
  const entries = core.values(model);
  const n: Names = { core, prefix, rootSize, seedUnit: (path) => seedUnitOf(model, core, path), nameForm: nameFormOf(entries), ...(model.context.external !== undefined && { externalPrefix: model.context.external.prefix }) };
  const notYet: Block["notYet"] = [];
  const name = (path: string): string => core.variableName(path, { prefix });
  // `readable` (R-BAR-3): after an expression's semicolon, the value the model resolves it to in that block at the other modes' defaults; a minified sheet has no comments
  const note = (path: string, mode: { name: string; value: Mode } | undefined, text: string, toggle: boolean): string => {
    if (!readable || !(toggle || EXPRESSION.test(text))) return "";
    const at = core.entryAt(model, path, mode === undefined ? {} : { [mode.name]: mode.value });
    const v = resolvedText(at, n);
    return v === undefined ? "" : readableNote(v, text, isLive(at));
  };
  const modes = model.context.modes;
  const ordered: ModeRef[] = Object.entries(modes)
    .sort((a, b) => a[1].order - b[1].order)
    .map(([name, info]) => ({ name, info }));
  const schemeMode = ordered.find((m) => m.info.kind === "values" && m.info.scheme !== undefined);
  const schemeOf = (v: Mode): string | undefined => (schemeMode?.info.kind === "values" ? schemeMode.info.scheme?.[String(v)] : undefined);
  const tokenOf = new Map(model.tokens.map((t) => [t.path, t] as const));

  interface Decl {
    text: string;
    /** The declaration's value, without the variable and the `;`. */
    value: string;
    /** The modes whose toggles the declaration reads. */
    reads: Set<string>;
  }
  const plan = new Map<string, { root: Decl; blocks: Map<string, Decl>; windows: Window[] }>(); // token path -> its root declaration, its declaration in the block of each mode value and its breakpoint values
  const key = (mode: string, value: Mode): string => `${mode}\0${String(value)}`;
  const frames: ValueEntry[] = []; // keyframes tokens: an `@keyframes` block each, no variable
  // `tokens: "used"` (ADR 0007 decision 8): the paths the instance prints; absent prints every token. Core keeps every keyframes token in it.
  const wanted = untrimmed ? undefined : model.context.tokens;
  for (const e of entries) {
    const t = tokenOf.get(e.path)!;
    if (e.kind === "keyframes") {
      if (n.nameForm?.get(e.path) === e.path) frames.push(e);
      continue;
    }
    if (wanted !== undefined && !wanted.has(e.path)) continue;
    try {
      let rootValue = declarationValue(e, n);
      // where a mode's default value has a cell, the default combination's entry: a page with no attribute shows what the default values' attributes show
      if (t.overrides.some(({ condition: c }) => c.at === undefined && c.container === undefined && Object.entries(c.mode ?? {}).every(([m, v]) => defaultOf(model.context.modes[m]!) === v))) rootValue = declarationValue(core.entryAt(model, e.path) ?? e, n);
      const root: Decl = { text: `${name(e.path)}: ${rootValue};${note(e.path, undefined, rootValue, false)}`, value: rootValue, reads: new Set() };
      const blocks = new Map<string, Decl>();
      for (const mode of ordered) {
        if (!(t.vary ?? []).includes(mode.name)) continue;
        for (const value of blockValues(mode.info)) blocks.set(key(mode.name, value), blockDecl(e, mode, value));
      }
      const windows = windowsOf(e, model, n, name(e.path), readable, (t.dep ?? []).length > 0);
      plan.set(e.path, { root, blocks, windows });
    } catch (err) {
      if (!(err instanceof NotYet || err instanceof NoForm)) throw err;
      notYet.push({ entry: e, why: err.message, noForm: err instanceof NoForm });
    }
  }
  /** What a token holds in the block of `mode` = `value`: its entry there when it depends on no other mode, else a toggle expression over the modes it also depends on, nested in registry order: `var(--B-v1, X) var(--B-v2, Y) …`. */
  function blockDecl(e: ValueEntry, mode: ModeRef, value: Mode): Decl {
    const t = tokenOf.get(e.path)!;
    const reads = new Set<string>();
    const others = ordered.filter((m) => m.name !== mode.name && (t.dep ?? []).includes(m.name));
    const text = toggled(model, core, n, prefix, e.path, others, { [mode.name]: value }, reads);
    return { text: `${name(e.path)}: ${text};${note(e.path, { name: mode.name, value }, text, reads.size > 0)}`, value: text, reads };
  }

  // Mode-sensitive declarations only (Q1376). An island's file re-declares what this leaves out of a block and its changes reach (`scopeBlock`), so adding an island never changes this file (goal 6).
  const generatedModes = new Set(ordered.filter((m) => m.info.generated === true).map((m) => m.name));
  /** What a token shows under a mode's value at every width range it has, for each combination of the other modes it depends on. */
  const shows = (path: string, mode: ModeRef, value: Mode): string => {
    const t = tokenOf.get(path)!;
    const { windows } = plan.get(path)!;
    const others = ordered.filter((m) => m !== mode && (t.dep ?? []).includes(m.name));
    const combos = others.reduce<Combo[]>((list, m) => list.flatMap((c) => blockValues(m.info).map((v) => ({ ...c, [m.name]: v }))), [{ [mode.name]: value }]);
    return JSON.stringify(combos.map((c) => {
      const cell = core.entryAt(model, path, c)!;
      return spansOf(windows, model).map((span) => legOf(t, windows, model, span, c, () => declarationValue(cell, n)));
    }));
  };
  const pruned = pruneInsensitive(plan, ordered, key, name, new Set(model.tokens.filter((t) => (t.vary ?? []).some((m) => generatedModes.has(m))).map((t) => t.path)), shows);

  // a token that depends on more than one mode prints its windows whole, below: one rule per selector cannot give every combination its value
  const multi = (path: string): boolean => dependsOnSeveral(tokenOf.get(path)!);
  // a token that depends on more than one mode: each of its windows prints as the base does, every block in the base's order inside the `@media`, each declaration a toggle expression over the other modes whose legs are
  // the cascade's value at that width. Every element then finds a rule of its own combination in the last matching window block (a rule per window and selector cannot: they tie at (0,1,0), and a compound
  // selector needs the attributes on one element).
  const modesIn = (path: string): ModeRef[] => ordered.filter((m) => (tokenOf.get(path)!.vary ?? []).includes(m.name));
  const texts = new Map<string, Map<string, string>>(); // a token and a range -> its text at the root ("") and under each mode value
  const textsAt = (path: string, windows: readonly Window[], span: Span): Map<string, string> => {
    const id = `${path}\0${span.media}`;
    const known = texts.get(id);
    if (known !== undefined) return known;
    const made = new Map<string, string>();
    texts.set(id, made);
    const t = tokenOf.get(path)!;
    const dep = ordered.filter((m) => (t.dep ?? []).includes(m.name));
    const leaf = (c: Combo): string =>
      legOf(t, windows, model, span, c, () => {
        const at = core.entryAt(model, path, c);
        if (at === undefined) throw new NotYet("a value core cannot give under a combination of modes");
        return declarationValue(at, n);
      });
    try {
      made.set("", leaf(Object.fromEntries(dep.map((m) => [m.name, defaultOf(m.info)]))));
      for (const m of modesIn(path)) for (const v of blockValues(m.info)) made.set(key(m.name, v), toggleExpression(core, prefix, dep.filter((x) => x !== m), { [m.name]: v }, leaf));
    } catch (err) {
      if (!(err instanceof NotYet || err instanceof NoForm)) throw err;
      notYet.push({ entry: entries.find((x) => x.path === path)!, why: err.message, noForm: err instanceof NoForm });
    }
    return made;
  };
  const wide = [...plan].filter(([path, p]) => multi(path) && p.windows.length > 0).map(([path, p]) => {
    const base = JSON.stringify([["", p.root.value], ...modesIn(path).flatMap((m) => blockValues(m.info).map((v) => [key(m.name, v), p.blocks.get(key(m.name, v))?.value]))]);
    return [path, { ...p, spans: saidOnce(spansOf(p.windows, model), model, (s) => JSON.stringify([...textsAt(path, p.windows, s)]), base) }] as const;
  });

  // every mode of the registry prints its toggle lines, whatever its value count and `flip`, whether or not a token or an island reads them (Q825, which narrows Q810): adding an island never changes this file (goal 6).
  // The generated `brand` mode is the exception: its lines print where a declaration reads them, below.
  const used = new Set<string>();
  for (const m of ordered) if (m.info.generated !== true) used.add(m.name);
  // only a generated mode's toggles are decided by the declarations that read them
  for (const { blocks } of plan.values()) for (const d of blocks.values()) d.reads.forEach((m) => used.add(m));
  const inWide = wide.flatMap(([path, p]) => p.spans.flatMap((w) => [...textsAt(path, p.windows, w.of).values()])).join();
  for (const m of generatedModes) if (inWide.includes(`var(${core.toggleName(m, "default", { prefix })},`) || model.rules.some((r) => r.varying?.some((v) => v.modes.includes(m)))) used.add(m);
  const toggles = (m: ModeRef, on: Mode): string[] => (used.has(m.name) ? toggleValues(m.info).map((w) => `${core.toggleName(m.name, wordOf(w), { prefix })}: ${w === on ? "initial" : "var(--_,)"};`) : []);
  const scheme = (mode: ModeRef, value: Mode): string[] => {
    const v = mode === schemeMode ? schemeOf(value) : undefined;
    return v === undefined ? [] : [`color-scheme: ${v};`];
  };
  /** The padding of a value at index k of a padded mode: the comment, then `--<prefix>-_pad-<mode>-1 … -k: 0`; the default (index 0) has none. An on/off mode counts `true` as index 1. */
  const padding = (mode: ModeRef, value: Mode): string[] => {
    const k = mode.info.padded === true ? blockValues(mode.info).indexOf(value) : 0;
    if (k <= 0) return [];
    return ['/* padding: unread on purpose, see the Refract docs, CSS page "Your CSS and the theme", section "Mode padding" */', ...Array.from({ length: k }, (_, i) => `${core.padName(mode.name, i + 1, { prefix })}: 0;`)];
  };
  const rule = (selector: string | readonly string[], decls: readonly string[], depth: number): string => out.rule(selector, decls, depth);
  /** A mode value's declarations: the tokens the mode can change (its table's, or what reads them: `pruneInsensitive`), the toggle lines, the colour scheme. */
  const valueDecls = (mode: ModeRef, value: Mode): string[] => [
    ...[...plan.values()].flatMap((p) => p.blocks.get(key(mode.name, value))?.text ?? []),
    ...toggles(mode, value),
    ...scheme(mode, value),
    ...padding(mode, value),
  ];

  const rootDecls = [...[...plan.values()].map((p) => p.root.text), ...ordered.flatMap((m) => toggles(m, defaultOf(m.info))), ...(schemeMode !== undefined ? scheme(schemeMode, defaultOf(schemeMode.info)) : [])];
  const root = rootSelector(core); // none in a sheet whose values come from the page around it
  const parts: string[] = root !== undefined && rootDecls.length > 0 ? [rule(assertTokenSelector(root), rootDecls, 1)] : []; // no empty rule for a theme with no tokens
  // the breakpoint values (ADR 0002 decision 5): a token's own right after the root, so every binding and mode block (the same specificity, later) wins over them
  const single = [...plan].filter(([path, p]) => !multi(path) && p.windows.length > 0).map(([path, p]) => ({ t: tokenOf.get(path)!, p }));
  // each mode value's block holds one value for every width, over the root's breakpoint values: they are said again under its selector, the value's own or the token's
  const inValue = ({ t, p }: (typeof single)[number], m: ModeRef, value: Mode) => (p.blocks.has(key(m.name, value)) ? windowsFor(t, p.windows, model, { [m.name]: value }) : []);
  const inModes = single.flatMap((x) => ordered.flatMap((m) => blockValues(m.info).flatMap((value) => inValue(x, m, value))));
  /** A mode value's breakpoint values under another selector than its attribute's (a brand's own, the parts whose `sets` fixes it): right after that rule, so the attribute's block still wins on the same element. */
  const windowsUnder = (sel: string | readonly string[], m: ModeRef, value: Mode): string[] => windowBlocks(out, ownFirst(single.flatMap((x) => inValue(x, m, value))), () => [{ sel }]);
  parts.push(...windowBlocks(out, single.flatMap(({ t, p }) => windowsFor(t, p.windows, model)), () => (root === undefined ? [] : [{ sel: root }])));
  // the bindings: a bound value's block again, inside its media query, on a root with no attribute of the mode (an attribute always beats a binding)
  for (const mode of ordered)
    for (const value of blockValues(mode.info)) {
      const b = boundBy(mode.info, value);
      const decls = valueDecls(mode, value);
      const unset = bindingSelector(core, prefix, mode.name);
      if (b !== undefined && unset !== undefined && decls.length > 0) parts.push(out.at(`@media (${b.feature}: ${b.value})`, [rule(unset, decls, 2)], 1));
    }
  // the structured declarations: the root, the bindings, then the mode value blocks (the brand selectors' repeats are not declarations of their own)
  const decls = new Map<string, DeclRecord[]>();
  for (const [path, p] of plan) {
    const list: DeclRecord[] = [{ value: p.root.value }];
    for (const mode of ordered)
      for (const value of blockValues(mode.info)) {
        const b = boundBy(mode.info, value);
        const d = p.blocks.get(key(mode.name, value));
        if (b !== undefined && d !== undefined) list.push({ value: d.value, mode: mode.name, modeValue: value, bind: true });
      }
    for (const mode of ordered)
      for (const value of blockValues(mode.info)) {
        const d = p.blocks.get(key(mode.name, value));
        if (d !== undefined) list.push({ value: d.value, mode: mode.name, modeValue: value });
      }
    decls.set(path, list);
  }
  const selectors: Block["selectors"] = [];
  const setsPrinted: Block["sets"] = [];
  for (const mode of ordered) {
    // a brand's configured selector (one class or one attribute, (0,1,0)) is its own rule repeating the brand block's declarations, so the brand applies without its attribute. Equal specificity: the later rule wins, so every
    // selector rule comes before the first block of the mode and the brand attribute on the same element wins over a class (Q804). They are in the mode's `sets` position, before the part `sets` rules (a part never fixes the brand: `sets: { brand }` is an unknown mode).
    if (mode.info.kind === "values" && mode.info.selectors !== undefined)
      for (const value of blockValues(mode.info)) {
        const own = typeof value === "string" ? mode.info.selectors[value] : undefined;
        const decls = valueDecls(mode, value);
        if (own === undefined || decls.length === 0) continue;
        const on = carriers(core, own).map(assertTokenSelector);
        const texts = [rule(on, decls, 1), ...windowsUnder(on, mode, value)];
        parts.push(...texts);
        selectors.push({ brand: String(value), selector: own, bytes: new TextEncoder().encode(texts.join("")).length });
      }
    // the part `sets` rules: one rule per value on the selector list of every part that sets it, with the value's block declarations (toggle lines, colour scheme, padding), before the mode's blocks
    // the unconditioned rules first, then the conditioned ones, so a part's axis or within `sets` beats its own base `sets` (Q889; two conditioned `sets` that can both hold are core's error)
    for (const conditioned of [false, true])
      for (const value of blockValues(mode.info)) {
        const list = setsSelectors(model, prefix, mode.name, value, conditioned);
        if (list.length === 0) continue;
        const decls = valueDecls(mode, value);
        if (decls.length === 0) continue;
        parts.push(rule(list, decls, 1), ...windowsUnder(list, mode, value));
        setsPrinted.push({ mode: mode.name, value, selectors: list });
      }
    for (const value of blockValues(mode.info)) {
      const decls = valueDecls(mode, value);
      if (decls.length > 0) parts.push(rule(modeSelectors(core, prefix, mode.name, value), decls, 1));
    }
  }
  // a mode cell's own breakpoint values, after every mode block
  parts.push(...windowBlocks(out, ownFirst(inModes), (w) => cellSelectors(core, prefix, ordered, w)));
  const spans = new Map<string, Span>();
  for (const [, p] of wide) for (const w of p.spans) spans.set(w.media, w);
  for (const span of [...spans.values()].sort((a, b) => a.lo - b.lo || b.hi - a.hi)) {
    const here = wide.filter(([, p]) => p.spans.some((w) => w.media === span.media));
    const decl = (path: string, p: (typeof here)[number][1], id: string): string[] => {
      const text = textsAt(path, p.windows, p.spans.find((w) => w.media === span.media)!.of).get(id);
      return text === undefined ? [] : [`${name(path)}: ${text};`];
    };
    const declsOf = (mode: ModeRef, value: Mode): string[] => here.flatMap(([path, p]) => decl(path, p, key(mode.name, value)));
    const items: { sel: string | readonly string[]; decls: string[]; bind?: string }[] = [];
    const base = here.flatMap(([path, p]) => decl(path, p, ""));
    if (root !== undefined && base.length > 0) items.push({ sel: root, decls: base });
    for (const mode of ordered)
      for (const value of blockValues(mode.info)) {
        const b = boundBy(mode.info, value);
        const d = declsOf(mode, value);
        const unset = bindingSelector(core, prefix, mode.name);
        if (b !== undefined && unset !== undefined && d.length > 0) items.push({ sel: unset, decls: d, bind: `@media (${b.feature}: ${b.value})` });
      }
    for (const mode of ordered) {
      if (mode.info.kind === "values" && mode.info.selectors !== undefined)
        for (const value of blockValues(mode.info)) {
          const own = typeof value === "string" ? mode.info.selectors[value] : undefined;
          const d = declsOf(mode, value);
          if (own !== undefined && d.length > 0) items.push({ sel: carriers(core, own).map(assertTokenSelector), decls: d });
        }
      for (const conditioned of [false, true])
        for (const value of blockValues(mode.info)) {
          const list = setsSelectors(model, prefix, mode.name, value, conditioned);
          const d = declsOf(mode, value);
          if (list.length > 0 && d.length > 0) items.push({ sel: list, decls: d });
        }
      for (const value of blockValues(mode.info)) {
        const d = declsOf(mode, value);
        if (d.length > 0) items.push({ sel: modeSelectors(core, prefix, mode.name, value), decls: d });
      }
    }
    if (items.length > 0) parts.push(out.at(span.media, items.map((i) => (i.bind === undefined ? rule(i.sel, i.decls, 2) : out.at(i.bind, [rule(i.sel, i.decls, 3)], 2))), 1));
  }
  // a keyframes token that cannot print is reported like any other
  const keyframes: KeyframesPiece[] = [];
  for (const f of frames) {
    try {
      keyframes.push(keyframesPiece(f, n));
    } catch (err) {
      if (!(err instanceof NotYet || err instanceof NoForm)) throw err;
      notYet.push({ entry: f, why: err.message, noForm: err instanceof NoForm });
    }
  }
  return { block: { decls, notYet, selectors, sets: setsPrinted, pruned }, parts, keyframes };
}

export interface ScopeFile {
  text: string;
  /** The island's declarations, in the order the file prints them: the root block's, then each copy's. */
  decls: readonly (DeclRecord & { path: string })[];
  notYet: Block["notYet"];
}

/**
 * An island's file body ("Brand islands"): `@layer refract.scopes.dN { … }` holding the block `[data-<prefix>-brand="<name>"]` with every changed token, each as the main sheet prints it, a toggle
 * expression over all of its `dep` (no default to fall back on: the island's block is the only place the token is declared at this element), then a copy of each mode block the changed tokens need, under `:where(…)` so the
 * specificity stays (0,1,0). What is printed is `model.scope` (core decided it, once, for every adapter): this function only spells it.
 */
export function scopeBlock(model: ThemeModel, core: Core, prefix: string, rootSize: number, opts: TokenPrint & { pruned?: Block["pruned"]; tokens?: ReadonlySet<string> } = {}): ScopeFile {
  const pruned = opts.pruned ?? new Map<string, ReadonlySet<string>>();
  const { min = false } = opts;
  const readable = opts.readable === true && !min;
  const out: Emit = opts.out ?? emitFor(min);
  const scope = model.scope;
  if (scope === undefined) throw new Error("scopeBlock needs the model of an island's call");
  const n: Names = { core, prefix, rootSize, seedUnit: (path) => seedUnitOf(model, core, path), nameForm: nameFormOf(core.values(model)), ...(model.context.external !== undefined && { externalPrefix: model.context.external.prefix }) };
  const modes = model.context.modes;
  const ordered: ModeRef[] = Object.entries(modes)
    .sort((a, b) => a[1].order - b[1].order)
    .map(([name, info]) => ({ name, info }));
  const tokenOf = new Map(model.tokens.map((t) => [t.path, t] as const));
  const entryOf = new Map(core.values(model).map((e) => [e.path, e] as const));
  const notYet: Block["notYet"] = [];
  const attr = core.modeAttributeName("brand", { prefix });
  const own = assertTokenSelector(`[${attr}="${core.kebab(scope.name)}"]`);
  const decl = (path: string, mode?: { name: string; value: Mode }): { text: string; value: string } | undefined => {
    const e = entryOf.get(path);
    const t = tokenOf.get(path);
    if (e === undefined || t === undefined) return undefined; // a kind the instance skips
    const wanted = opts.tokens ?? model.context.tokens; // the theme's trim applies to the island's file (its own model carries none)
    if (wanted !== undefined && !wanted.has(path)) return undefined; // left out by `tokens: "used"`
    try {
      const others = ordered.filter((m) => m.name !== mode?.name && (t.dep ?? []).includes(m.name));
      const reads = new Set<string>();
      const value = toggled(model, core, n, prefix, path, others, mode === undefined ? {} : { [mode.name]: mode.value }, reads);
      const at = readable && (reads.size > 0 || EXPRESSION.test(value)) ? core.entryAt(model, path, mode === undefined ? {} : { [mode.name]: mode.value }) : undefined;
      const v = resolvedText(at, n);
      return { text: `${core.variableName(path, { prefix })}: ${value};${v === undefined ? "" : readableNote(v, value, isLive(at))}`, value };
    } catch (err) {
      if (!(err instanceof NotYet || err instanceof NoForm)) throw err;
      notYet.push({ entry: e, why: err.message, noForm: err instanceof NoForm });
      return undefined;
    }
  };
  const rule = (selector: string | readonly string[], decls: readonly string[]): string => out.rule(selector, decls, 1);
  /** The breakpoint values of a token the island prints (its own model's: a brand that writes no `at` hides the parent's). */
  const windowsIn = (path: string): Window[] => {
    const e = entryOf.get(path);
    if (e === undefined) return [];
    try {
      return windowsOf(e, model, n, core.variableName(path, { prefix }), readable, (tokenOf.get(path)?.dep ?? []).length > 0);
    } catch (err) {
      if (!(err instanceof NotYet || err instanceof NoForm)) throw err;
      notYet.push({ entry: e, why: err.message, noForm: err instanceof NoForm });
      return [];
    }
  };
  const parts: string[] = [];
  const records: (DeclRecord & { path: string })[] = [];
  const root = scope.changed.flatMap((p) => {
    const d = decl(p);
    if (d !== undefined) records.push({ path: p, value: d.value, scope: scope.name });
    return d?.text ?? [];
  });
  if (root.length > 0) parts.push(rule(own, root));
  // core's copies are a delta against the main sheet's blocks (the tokens whose text there differs). The main sheet leaves a token out of a mode's blocks when a change of the mode cannot reach it (`pruneInsensitive`); the island's changes can, so
  // a changed token the main sheet left out of mode M is said in every block of M here: under the island root, a nested value of M then resets it (the theme's block no longer does).
  const copies = new Map<string, Set<string>>(); // `mode\0value` -> the tokens its block prints
  const copyKey = (mode: string, value: Mode): string => `${mode}\0${String(value)}`;
  for (const c of scope.copies) copies.set(copyKey(c.mode, c.value), new Set(c.tokens));
  for (const mode of ordered) {
    const left = pruned.get(mode.name);
    if (left === undefined || mode.info.generated === true) continue;
    for (const p of scope.changed) if (left.has(p)) for (const v of blockValues(mode.info)) (copies.get(copyKey(mode.name, v)) ?? copies.set(copyKey(mode.name, v), new Set()).get(copyKey(mode.name, v))!).add(p);
  }
  // a part whose `sets` fixes a value is that value's carrier as the attribute is (ADR 0003 decision 6): a copy under it, before the mode's attribute copies, as the main sheet orders them (`on`: undefined for the attribute's). The copies are in
  // a later layer than the main sheet's blocks, so an attribute on such a part wins only where its own copy says the token too: a mode that parts fix says each of its tokens under every value.
  const lists = new Map<string, readonly string[]>();
  const fixing = (mode: string, value: Mode): (readonly string[])[] =>
    [false, true].map((conditioned) => {
      const key = copyKey(mode, value) + conditioned;
      return lists.get(key) ?? lists.set(key, setsSelectors(model, prefix, mode, value, conditioned).map((x) => assertTokenSelector(`${own} :where(${x})`))).get(key)!;
    });
  for (const mode of ordered) {
    const { name, info } = mode;
    if (info.generated === true) continue;
    const values = blockValues(info).map((value) => ({ value, key: copyKey(name, value), on: fixing(name, value) }));
    const all = new Set(values.some((v) => v.on.flat().length > 0) ? [...values.flatMap((v) => [...(copies.get(v.key) ?? [])]), ...scope.changed.filter((p) => tokenOf.get(p)!.vary?.includes(name) && windowsIn(p).length > 0)] : []);
    const blocks = values.map(({ value, key, on }) => ({
      value,
      on: [...on, [assertTokenSelector(`${own} :where(${modeSelector(core, prefix, name, value)})`)]],
      list: model.tokens.flatMap((t) => {
        const d = all.has(t.path) || copies.get(key)?.has(t.path) ? decl(t.path, { name, value }) : undefined;
        return d === undefined ? [] : [{ t, d }];
      }),
    }));
    for (const k of [0, 1, 2])
      for (const { value, on, list } of blocks) {
        if (list.length === 0 || on[k]!.length === 0) continue;
        parts.push(rule(k < 2 ? on[k]! : on[k]![0]!, list.map((x) => x.d.text)));
        if (k === 2) for (const { t, d } of list) records.push({ path: t.path, value: d.value, mode: name, modeValue: value, scope: scope.name });
        else parts.push(...windowBlocks(out, ownFirst(list.flatMap(({ t }) => (t.vary?.includes(name) && !dependsOnSeveral(t) ? windowsFor(t, windowsIn(t.path), model, { [name]: value }) : []))), () => [{ sel: on[k]! }]));
      }
  }
  // the island's breakpoint values, after its rules: on the scope element for the changed tokens it printed, and under each mode value
  const printed = new Set(records.filter((r) => r.mode === undefined).map((r) => r.path));
  // an island's root has no default to fall back on (its tokens read the modes' toggles), so a token that depends on modes has its breakpoint value as a toggle expression too: each leg is what the cascade gives that combination at that width
  const rooted = (path: string, list: readonly Window[]): Window[] => {
    const t = tokenOf.get(path)!;
    const others = ordered.filter((m) => (t.dep ?? []).includes(m.name));
    if (others.length === 0) return windowsFor(t, list, model);
    return spansOf(list, model).map((span) => {
      const text = toggleExpression(core, prefix, others, {}, (combo) =>
        legOf(t, list, model, span, combo, () => {
          const at = core.entryAt(model, path, combo);
          if (at === undefined) throw new NotYet("a value core cannot give under a combination of modes");
          return declarationValue(at, n);
        }),
      );
      return { ...span, value: text, decl: `${core.variableName(path, { prefix })}: ${text};` };
    });
  };
  const raw = [...printed].map((path) => ({ path, list: windowsIn(path) }));
  const several = (path: string): boolean => dependsOnSeveral(tokenOf.get(path)!);
  // a token several modes' blocks hold prints each of its windows the way the main sheet does (`tokenBlock`): in the window, the island root and a copy of every mode value's block under it, each declaration a toggle
  // expression over the other modes with the cascade's value at that width for its legs. A copy is said in every window of the token, not only where core's copies (the base's) say: the nested element's own mode block
  // in the main sheet (`refract.tokens`) beats what it inherits from the island root, so wherever the island's leg differs from the main sheet's at some width the copy has to be there; it beats the main sheet's by its layer.
  const wide: Window[] = [];
  for (const { path, list } of raw.filter((r) => several(r.path))) {
    const t = tokenOf.get(path)!;
    const dep = ordered.filter((m) => (t.dep ?? []).includes(m.name));
    const var_ = core.variableName(path, { prefix });
    try {
      const text = (span: Span, mode?: ModeRef, value?: Mode): string =>
        toggleExpression(core, prefix, dep.filter((m) => m.name !== mode?.name), mode === undefined ? {} : { [mode.name]: value! }, (combo) =>
          legOf(t, list, model, span, combo, () => {
            const at = core.entryAt(model, path, combo);
            if (at === undefined) throw new NotYet("a value core cannot give under a combination of modes");
            return declarationValue(at, n);
          }),
        );
      const under = ordered.filter((m) => m.info.generated !== true && ((t.vary ?? []).includes(m.name) || dep.includes(m))).flatMap((m) => blockValues(m.info).map((v) => ({ m, v })));
      const said = new Map<string, { combo?: Combo; value: string }[]>();
      const at = (s: Span) => said.get(s.media) ?? said.set(s.media, [{ value: text(s) }, ...under.map(({ m, v }) => ({ combo: { [m.name]: v }, value: text(s, m, v) }))]).get(s.media)!;
      for (const { of, ...span } of saidOnce(spansOf(list, model), model, (s) => JSON.stringify(at(s))))
        for (const { combo, value } of at(of)) wide.push({ ...span, ...(combo && { combo }), value: "", decl: `${var_}: ${value};` });
    } catch (err) {
      if (!(err instanceof NotYet || err instanceof NoForm)) throw err;
      notYet.push({ entry: entryOf.get(path)!, why: err.message, noForm: err instanceof NoForm });
    }
  }
  const one = raw.filter((r) => !several(r.path));
  const windows = one.flatMap(({ path, list }) => {
    try {
      return rooted(path, list);
    } catch (err) {
      if (!(err instanceof NotYet || err instanceof NoForm)) throw err;
      notYet.push({ entry: entryOf.get(path)!, why: err.message, noForm: err instanceof NoForm });
      return [];
    }
  });
  // under every value of a mode the token varies by, a copy of its base there or not: a nested element's own block in the main sheet says the theme's breakpoint values, which may be others where the bases are the same
  const inValues = one.flatMap(({ path, list }) => ordered.flatMap((m) => (m.info.generated !== true && tokenOf.get(path)!.vary?.includes(m.name) ? blockValues(m.info).flatMap((value) => windowsFor(tokenOf.get(path)!, list, model, { [m.name]: value })) : [])));
  // a token several modes' blocks hold says every value in each of its windows, so the parts that fix one say it there too, before the attributes
  const on = new Map<Window, readonly string[]>();
  const fixed = [0, 1].flatMap((k) => wide.flatMap((w) => Object.entries(w.combo ?? {}).flatMap(([m, v]) => {
    const sel = fixing(m, v)[k]!;
    const copy = { ...w };
    on.set(copy, sel);
    return sel.length > 0 ? [copy] : [];
  })));
  parts.push(...windowBlocks(out, [...windows, ...fixed, ...ownFirst(inValues), ...wide], (w) => (on.has(w) ? [{ sel: on.get(w)! }] : w.combo === undefined ? [{ sel: own }] : cellSelectors(core, prefix, ordered, w, own).filter((x) => x.bind === undefined))));
  return { text: layerText(out, `refract.scopes.d${scope.depth}`, parts), decls: records, notYet };
}

export { literalText };
