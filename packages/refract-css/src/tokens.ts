// The root token block (ADR 0007 decision 6, ADR 0010 decision 6): `@layer refract.tokens { :root { --<prefix>-<path>: …; } }`, every token at its defaults, in the model's path order. What a token prints as
// comes from `core.values()` and its `form` (ADR 0008 decision 3): a plain reference is `var()`, a structured value takes its fields' forms, a value core can't know is its expression, the rest is the resolved
// value. The number rule is the interface's: a length is kept in px and printed in its slot's unit (`entry.unit`, `model.context.rootSize`), a time is ms, a colour is `core.spell(…, "oklch")`.
import type { Core, EntryValue, ModeInfo, ThemeModel, ValueEntry } from "@theme-registry/refract/adapter";
import { exprText, literalText, NoForm } from "./expression.js";
import { printPartRule } from "./selectors.js";
import { emitFor, oneLine } from "./emit.js";
import type { Emit } from "./emit.js";
import { keyframesBlock, STRUCTURED_KINDS, structuredText } from "./structured.js";
import { assertTokenSelector, selectorItems, specificityOf } from "./specificity.js";
import type { Names } from "./expression.js";

const digits = (n: number): string => {
  const s = String(n);
  if (!/e/i.test(s)) return s === "-0" ? "0" : s;
  return n.toFixed(20).replace(/\.?0+$/, "");
};

/** The kinds whose value is a structured block this printer does not write yet: a token of one is left out and reported (`css.not-yet`). */
export class NotYet extends Error {}

/** A resolved value as CSS text: the value carries its unit (a length in its slot's unit, a time in ms), so this adds none. */
export function valueText(v: EntryValue, core: Core): string {
  const x = v as { kind: string; value?: unknown; unit?: string; text?: string };
  switch (x.kind) {
    case "color":
      return core.spell(v, "oklch");
    case "length":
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

/** A shadow: `[inset] offsetX offsetY blur [spread] color` per layer, zero lengths bare, layers joined by `, ` (ADR 0008 decision 3). A field the entry calls an expression prints from the expression. */
function shadowText(e: ValueEntry, n: Names): string {
  const layers = (e.value as { value: readonly Record<string, EntryValue>[] }).value;
  const written = e.derivation?.kind === "struct" ? e.derivation.layers : [];
  const len = (f: EntryValue | undefined): string => {
    const x = f as { kind: string; value: number | string; unit?: string } | undefined;
    if (x === undefined || x.value === 0) return "0";
    // a length written as a string (`"0.25rem"`) prints as written
    if (typeof x.value === "string") return x.value;
    return x.kind === "length" ? valueText(f!, n.core) : `${digits(x.value)}px`;
  };
  return layers
    .map((layer, i) => {
      const own = written[i] ?? {};
      const field = (name: string): string => (e.fields?.[name] === "expression" && own[name] !== undefined ? exprText(own[name]!, n) : name === "color" ? n.core.spell(layer[name]!, "oklch") : len(layer[name]));
      const inset = (layer["inset"] as { value?: unknown } | undefined)?.value === true ? "inset " : "";
      const spread = layer["spread"] !== undefined && ((layer["spread"] as { value: number }).value !== 0 || own["spread"]?.kind === "ref") ? ` ${field("spread")}` : "";
      return `${inset}${field("offsetX")} ${field("offsetY")} ${field("blur")}${spread} ${field("color")}`;
    })
    .join(", ");
}

/** The paths of the tokens whose references print as a name, not `var()` (the keyframes kind, ADR 0008 decision 3 "Reference form"). */
export const nameFormOf = (entries: readonly ValueEntry[]): ReadonlySet<string> => new Set(entries.filter((e) => e.kind === "keyframes").map((e) => e.path));

/** An `@layer` block (pretty: closed by a newline, so blocks follow one another after a blank line). */
export const layerText = (out: Emit, name: string, blocks: readonly string[]): string => `${out.at(`@layer ${name}`, blocks, 0)}${out.min ? "" : "\n"}`;

/** The unit of the token a scale step hangs under (`layout.sizes.xl` -> `layout.sizes`): `px` or `rem`, or undefined when that token has no length value. */
export function seedUnitOf(model: ThemeModel, core: Core, path: string): string | undefined {
  const parent = path.split(".").slice(0, -1).join(".");
  if (parent === "") return undefined;
  const v = core.valueAt(model, parent) as { kind?: string; unit?: string } | undefined;
  return v?.kind === "length" ? v.unit : undefined;
}

/** What one token's declaration holds: exactly what the entry's `print` says (Q744): the derivation's CSS for an expression, the value for a resolved one. */
export function declarationValue(e: ValueEntry, n: Names): string {
  // a live scale step's value is a bare number of px; its slot's unit is its seed's (the scale's parent token), so a rounded step can print it back (ADR 0002 decision 9, Q833)
  const unit = (e.value as { unit?: string } | undefined)?.unit ?? (e.kind === "length" ? n.seedUnit?.(e.path) : undefined);
  const at: Names = { ...n, ...(unit !== undefined && { unit }), ...(e.kind === "time" && { time: true }) };
  // a transition, animation or gradient core cannot resolve (a field over a value it cannot know) still prints from its fields' expressions
  if (e.value === undefined && e.derivation?.kind === "struct" && STRUCTURED_KINDS.has(e.kind)) return structuredText(e, at);
  if (e.value === undefined || (e.print === "expression" && e.derivation !== undefined && e.derivation.kind !== "struct")) {
    if (e.derivation === undefined) throw new NoForm("a value core can't know has no expression");
    return exprText(e.derivation, at);
  }
  if (e.value.kind === "shadow") return shadowText(e, at);
  if (STRUCTURED_KINDS.has(e.value.kind)) return structuredText(e, at);
  return valueText(e.value, n.core);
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
/** The `readable` comment after a declaration (ADR 0010 "Readable print", Q1043): after the semicolon, on the same line. A value that is already what is printed (a written `min(100%, 72rem)` string) says nothing more, so it gets none; a value read at component variables names them (` at --x: 6px`, Q1366). */
export const readableNote = (value: string, printed: string, approx = false, inputs: readonly string[] = []): string => (value === printed ? "" : ` /* ${approx ? "≈" : "="} ${value}${inputs.length > 0 ? ` at ${inputs.join(", ")}` : ""} */`);
/** Whether the entry's value is computed from a live seed (a live scale step, a live colour or derivation): its comment reads `≈` (Q1049). */
export const isLive = (e: ValueEntry | undefined): boolean => e?.print === "expression" && e.derivation !== undefined && e.derivation.kind !== "struct";

/** One declaration of a token as the sheets print it, structured (ADR 0008 decision 6): the value text, and where it is declared (the root: no mode; a mode value's block; the media binding of that block; an island's scope). */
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
  /** The brand selectors printed (ADR 0003 decision 7): each brand's own rule repeating its block's declarations, with the rule's bytes. */
  selectors: { brand: string; selector: string; bytes: number }[];
  /** The `sets` rules printed (ADR 0003 decision 6): per mode value, the selectors of the parts that fix it, in the order the rule lists them. */
  sets: { mode: string; value: string | boolean; selectors: string[] }[];
  /** Tokens left out, each with why. */
  notYet: { entry: ValueEntry; why: string; noForm: boolean }[];
}

type Mode = string | boolean;
export type Combo = Readonly<Record<string, Mode>>;
export interface ModeRef {
  name: string;
  info: ModeInfo;
}

/** The query a mode value is bound to: a named value's `bind` entry, an on/off mode's `bind` for `true` (on while the query holds and no attribute is set, Q858). */
const boundBy = (info: ModeInfo, value: Mode): { feature: string; value: string } | undefined => (info.kind === "values" ? (typeof value === "string" ? info.bind?.[value] : undefined) : value === true ? info.bind : undefined);
/** A mode's values in the order a block list uses: the default first, the rest in registry order (the padding ladder's order, ADR 0003 decision 4); an on/off mode is off, then on. */
const blockValues = (info: ModeInfo): Mode[] => (info.kind === "values" ? [info.default, ...info.values.filter((v) => v !== info.default)] : [false, true]);
/** A mode's values in registry order, for toggle lines and toggle expressions; an on/off mode is `on`, `off`. */
const toggleValues = (info: ModeInfo): Mode[] => (info.kind === "values" ? [...info.values] : [true, false]);
export const defaultOf = (info: ModeInfo): Mode => (info.kind === "values" ? info.default : false);
/** The word a mode value is in a toggle variable: kebab, and an on/off mode's `on` / `off`. */
const wordOf = (v: Mode): string => (v === true ? "on" : v === false ? "off" : v);


/** The selector of one mode value's block (ADR 0003 decision 4): `[data-<prefix>-<mode>="<value>"]`, an on/off mode's on block `[data-m]:not(:where([data-m="false"]))` and off block `[data-m="false"]`. Asserts (0,1,0). */
export function modeSelector(core: Core, prefix: string, mode: string, value: Mode): string {
  const attr = core.modeAttributeName(mode, { prefix });
  return assertTokenSelector(value === true ? `[${attr}]:not(:where([${attr}="false"]))` : `[${attr}="${core.kebab(String(value))}"]`);
}
/** A binding's selector: the root with no attribute of the mode. Asserts (0,1,0). */
export function bindingSelector(core: Core, prefix: string, mode: string): string {
  return assertTokenSelector(`:root:not(:where([${core.modeAttributeName(mode, { prefix })}]))`);
}

/**
 * A toggle expression over `rest` (modes in registry order, the first outermost) with the other modes fixed by `combo`: `var(--B-v1, X) var(--B-v2, Y) …`, `leaf` giving the
 * text of a full combination at the innermost (ADR 0003 decision 4). `reads` collects the modes toggled. Shared by tokens and generated part variables (ADR 0003 decision 5).
 */
export function toggleExpression(core: Core, prefix: string, rest: readonly ModeRef[], combo: Combo, leaf: (combo: Combo) => string, reads?: Set<string>): string {
  const [m, ...after] = rest;
  if (m === undefined) return leaf(combo);
  reads?.add(m.name);
  return toggleValues(m.info)
    .map((w) => `var(${core.toggleName(m.name, wordOf(w), { prefix })}, ${toggleExpression(core, prefix, after, { ...combo, [m.name]: w }, leaf, reads)})`)
    .join(" ");
}
/** A token's value as a toggle expression (see `toggleExpression`), the entry of the combination at the innermost. */
function toggled(model: ThemeModel, core: Core, n: Names, prefix: string, path: string, rest: readonly ModeRef[], combo: Combo, reads: Set<string>): string {
  return toggleExpression(core, prefix, rest, combo, (c) => {
    const at = core.entryAt(model, path, c);
    if (at === undefined) throw new NotYet("a value core cannot give under a combination of modes");
    return declarationValue(at, n);
  }, reads);
}

/**
 * The `refract.tokens` layer. Order of blocks and lines (a convention, Q777): modes in registry order; a mode's blocks default value first, then the others in registry order; toggle lines and the legs of a toggle
 * expression in registry order of the values. Planned in full before anything prints: a token that cannot print anywhere (`NotYet`, `NoForm`) is left out of the root and of every block and reported once (Q778), and the
 * toggle lines a mode prints are those of every user-flipped mode a token varies by (Q810, which narrows Q303.1 and Q774: adding an island never changes this file). Only the two typed errors leave a token out; anything else is a bug.
 */
export function tokenBlock(model: ThemeModel, core: Core, prefix: string, rootSize: number, opts: { min?: boolean; untrimmed?: boolean; readable?: boolean } = {}): Block {
  const { min = false, untrimmed = false } = opts;
  const readable = opts.readable === true && !min;
  const out: Emit = emitFor(min);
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
  const plan = new Map<string, { root: Decl; blocks: Map<string, Decl> }>(); // token path -> its root declaration and its declaration in the block of each mode value
  const key = (mode: string, value: Mode): string => `${mode}\0${String(value)}`;
  const frames: ValueEntry[] = []; // keyframes tokens: an `@keyframes` block each, no variable
  // `tokens: "used"` (ADR 0007 decision 8): the paths the instance prints; absent prints every token. Core keeps every keyframes token in it.
  const wanted = untrimmed ? undefined : model.context.tokens;
  for (const e of entries) {
    const t = tokenOf.get(e.path)!;
    if (e.kind === "keyframes") {
      frames.push(e);
      continue;
    }
    if (wanted !== undefined && !wanted.has(e.path)) continue;
    try {
      const rootValue = declarationValue(e, n);
      const root: Decl = { text: `${name(e.path)}: ${rootValue};${note(e.path, undefined, rootValue, false)}`, value: rootValue, reads: new Set() };
      const blocks = new Map<string, Decl>();
      for (const mode of ordered) {
        if (!(t.vary ?? []).includes(mode.name)) continue;
        for (const value of blockValues(mode.info)) blocks.set(key(mode.name, value), blockDecl(e, mode, value));
      }
      plan.set(e.path, { root, blocks });
    } catch (err) {
      if (!(err instanceof NotYet || err instanceof NoForm)) throw err;
      notYet.push({ entry: e, why: err.message, noForm: err instanceof NoForm });
    }
  }
  /** What a token holds in the block of `mode` = `value`: its entry there when it depends on no other mode, else a toggle expression over the modes it also depends on, nested in registry order: `var(--B-v1, X) var(--B-v2, Y) …` (ADR 0003 decision 4). */
  function blockDecl(e: ValueEntry, mode: ModeRef, value: Mode): Decl {
    const t = tokenOf.get(e.path)!;
    const reads = new Set<string>();
    const others = ordered.filter((m) => m.name !== mode.name && (t.dep ?? []).includes(m.name));
    const text = toggled(model, core, n, prefix, e.path, others, { [mode.name]: value }, reads);
    return { text: `${name(e.path)}: ${text};${note(e.path, { name: mode.name, value }, text, reads.size > 0)}`, value: text, reads };
  }

  // every mode of the registry prints its toggle lines, whatever its value count and `flip`, whether or not a token or an island reads them (Q825, which narrows Q810): adding an island never changes this file (goal 6).
  // The generated `brand` mode is the exception: its lines print where a declaration reads them, below.
  const used = new Set<string>();
  for (const m of ordered) if (m.info.generated !== true) used.add(m.name);
  // only a generated mode's toggles are decided by the declarations that read them
  for (const { blocks } of plan.values()) for (const d of blocks.values()) d.reads.forEach((m) => used.add(m));
  const toggles = (m: ModeRef, on: Mode): string[] => (used.has(m.name) ? toggleValues(m.info).map((w) => `${core.toggleName(m.name, wordOf(w), { prefix })}: ${w === on ? "initial" : "var(--_,)"};`) : []);
  const scheme = (mode: ModeRef, value: Mode): string[] => {
    const v = mode === schemeMode ? schemeOf(value) : undefined;
    return v === undefined ? [] : [`color-scheme: ${v};`];
  };
  /** The padding of a value at index k of a padded mode (ADR 0003 decision 4): the comment, then `--<prefix>-_pad-<mode>-1 … -k: 0`; the default (index 0) has none. An on/off mode counts `true` as index 1. */
  const padding = (mode: ModeRef, value: Mode): string[] => {
    const k = mode.info.padded === true ? blockValues(mode.info).indexOf(value) : 0;
    if (k <= 0) return [];
    return ['/* padding: unread on purpose, see refract docs "Mode padding" */', ...Array.from({ length: k }, (_, i) => `${core.padName(mode.name, i + 1, { prefix })}: 0;`)];
  };
  const rule = (selector: string | readonly string[], decls: readonly string[], depth: number): string => out.rule(selector, decls, depth);
  /** A mode value's declarations: the tokens that vary with the mode (its table, or what they read), the toggle lines, the colour scheme. */
  const valueDecls = (mode: ModeRef, value: Mode): string[] => [
    ...[...plan.values()].flatMap((p) => p.blocks.get(key(mode.name, value))?.text ?? []),
    ...toggles(mode, value),
    ...scheme(mode, value),
    ...padding(mode, value),
  ];

  const rootDecls = [...[...plan.values()].map((p) => p.root.text), ...ordered.flatMap((m) => toggles(m, defaultOf(m.info))), ...(schemeMode !== undefined ? scheme(schemeMode, defaultOf(schemeMode.info)) : [])];
  const parts: string[] = [rule(assertTokenSelector(":root"), rootDecls, 1)];
  // the bindings: a bound value's block again, inside its media query, on a root with no attribute of the mode (an attribute always beats a binding)
  for (const mode of ordered)
    for (const value of blockValues(mode.info)) {
      const b = boundBy(mode.info, value);
      const decls = valueDecls(mode, value);
      if (b !== undefined && decls.length > 0) parts.push(out.at(`@media (${b.feature}: ${b.value})`, [rule(bindingSelector(core, prefix, mode.name), decls, 2)], 1));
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
  /**
   * The selectors of the parts whose `sets` fixes `mode` to `value` (ADR 0003 decision 6), in rule order; `conditioned` picks the rules with a condition (printed after the
   * unconditioned ones, Q889). A `within` read prints a list: it is split at its top-level commas and each item must be one selector at (0,1,0) (a comma inside `:where()` is fine).
   */
  const setters = (mode: ModeRef, value: Mode, conditioned: boolean): string[] => {
    const items = new Set<string>();
    for (const r of model.rules) {
      if (r.owner.kind !== "part" || r.sets === undefined) continue;
      const fixed = r.sets[mode.name];
      if (fixed === undefined || String(fixed) !== String(value) || (Object.keys(r.condition).length > 0) !== conditioned) continue;
      const printed = printPartRule(r, model.context, prefix);
      // core refuses every condition on a `sets` that would print no selector or at-rules (state, mode, at, env, aria, data, has)
      if (printed === undefined || printed.some((p) => p.wrappers.length > 0)) throw new Error(`a sets rule of ${r.source} printed no selector or at-rules: core lets only axis and within conditions through`);
      for (const p of printed)
        for (const item of selectorItems(p.selector)) {
          const [a, b, c] = specificityOf(item);
          if (a !== 0 || b !== 1 || c !== 0) throw new Error(`a sets selector prints at (0,1,0), and ${item} is (${a},${b},${c})`);
          items.add(item);
        }
    }
    return [...items];
  };
  for (const mode of ordered) {
    // a brand's configured selector (one class or one attribute, (0,1,0)) is its own rule repeating the brand block's declarations, so the brand applies without its attribute. Equal specificity: the later rule wins, so every
    // selector rule comes before the first block of the mode and the brand attribute on the same element wins over a class (Q804). They are in the mode's `sets` position, before the part `sets` rules (a part never fixes the brand: `sets: { brand }` is an unknown mode).
    if (mode.info.kind === "values" && mode.info.selectors !== undefined)
      for (const value of blockValues(mode.info)) {
        const own = typeof value === "string" ? mode.info.selectors[value] : undefined;
        const decls = valueDecls(mode, value);
        if (own === undefined || decls.length === 0) continue;
        const text = rule(assertTokenSelector(own), decls, 1);
        parts.push(text);
        selectors.push({ brand: String(value), selector: own, bytes: new TextEncoder().encode(text).length });
      }
    // the part `sets` rules: one rule per value on the selector list of every part that sets it, with the value's block declarations (toggle lines, colour scheme, padding), before the mode's blocks
    // the unconditioned rules first, then the conditioned ones, so a part's axis or within `sets` beats its own base `sets` (Q889; two conditioned `sets` that can both hold are core's error)
    for (const conditioned of [false, true])
      for (const value of blockValues(mode.info)) {
        const list = setters(mode, value, conditioned);
        if (list.length === 0) continue;
        const decls = valueDecls(mode, value);
        if (decls.length === 0) continue;
        parts.push(rule(list, decls, 1));
        setsPrinted.push({ mode: mode.name, value, selectors: list });
      }
    for (const value of blockValues(mode.info)) {
      const decls = valueDecls(mode, value);
      if (decls.length > 0) parts.push(rule(modeSelector(core, prefix, mode.name, value), decls, 1));
    }
  }
  // the keyframes last in the layer: a token that cannot print is reported like any other
  for (const f of frames) {
    try {
      parts.push(keyframesBlock(f, n, 1, out));
    } catch (err) {
      if (!(err instanceof NotYet || err instanceof NoForm)) throw err;
      notYet.push({ entry: f, why: err.message, noForm: err instanceof NoForm });
    }
  }
  return { text: layerText(out, "refract.tokens", parts), decls, notYet, selectors, sets: setsPrinted };
}

export interface ScopeFile {
  text: string;
  /** The island's declarations, in the order the file prints them: the root block's, then each copy's. */
  decls: readonly (DeclRecord & { path: string })[];
  notYet: Block["notYet"];
}

/**
 * An island's file body (ADR 0003 decision 7, "Brand islands"): `@layer refract.scopes.dN { … }` holding the block `[data-<prefix>-brand="<name>"]` with every changed token, each as the main sheet prints it, a toggle
 * expression over all of its `dep` (no default to fall back on: the island's block is the only place the token is declared at this element), then a copy of each mode block the changed tokens need, under `:where(…)` so the
 * specificity stays (0,1,0). What is printed is `model.scope` (core decided it, once, for every adapter): this function only spells it.
 */
export function scopeBlock(model: ThemeModel, core: Core, prefix: string, rootSize: number, surface: readonly string[] = [], opts: { min?: boolean; readable?: boolean } = {}): ScopeFile {
  const { min = false } = opts;
  const readable = opts.readable === true && !min;
  const out: Emit = emitFor(min);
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
  const own = assertTokenSelector(`[${attr}="${scope.name}"]`);
  const decl = (path: string, mode?: { name: string; value: Mode }): { text: string; value: string } | undefined => {
    const e = entryOf.get(path);
    const t = tokenOf.get(path);
    if (e === undefined || t === undefined) return undefined; // a kind the instance skips
    if (model.context.tokens !== undefined && !model.context.tokens.has(path)) return undefined; // left out by `tokens: "used"`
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
  const rule = (selector: string, decls: readonly string[]): string => out.rule(selector, decls, 1);
  const parts: string[] = [];
  const records: (DeclRecord & { path: string })[] = [];
  const root = scope.changed.flatMap((p) => {
    const d = decl(p);
    if (d !== undefined) records.push({ path: p, value: d.value, scope: scope.name });
    return d?.text ?? [];
  });
  if (root.length > 0) parts.push(rule(own, root));
  // `globals.themeSurface` on the island's scope element (ADR 0002 decision 13, Q408): the page colour the root and the theme mode's attribute carry in the main sheet; the lines are the rule's, printed by the caller
  if (surface.length > 0) parts.push(out.comment("globals.themeSurface on the island's scope element (ADR 0002 d13, Q408)", rule(own, surface), 1));
  for (const c of scope.copies) {
    const decls = c.tokens.flatMap((p) => {
      const d = decl(p, { name: c.mode, value: c.value });
      if (d !== undefined) records.push({ path: p, value: d.value, mode: c.mode, modeValue: c.value, scope: scope.name });
      return d?.text ?? [];
    });
    if (decls.length > 0) parts.push(rule(assertTokenSelector(`${own} :where(${modeSelector(core, prefix, c.mode, c.value)})`), decls));
  }
  return { text: layerText(out, `refract.scopes.d${scope.depth}`, parts), decls: records, notYet };
}

export { literalText };
