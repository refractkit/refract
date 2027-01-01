// Step 7 of ADR 0008 decision 4, the model's values: every token's references and derivations resolve per combination of the modes they depend on (ADR 0003 decision 4), by the one
// evaluator (`evaluateChain`). Each kind's `normalize` runs on a literal before anything derives from it and on each result; `Token.value` is never rewritten, the normalized value is
// `computed` (a colour as its numeric value: a printer spells it). The edges (by value or by reference), `vary`, `dep` and the cycle check are over the union of the theme and every
// brand (one graph); values and forms are each layer's own. Printers read what is here and evaluate nothing: `form` is the table's choice (ADR 0008 decision 3, "Both forms, one
// choice"), `cells` the values per combination of `dep`, and `valueAt` any other combination, on request and memoised (the product of `vary` is never stored).
import { isColourValue } from "../colour/normalize.js";
import { parseColour } from "../colour/parse.js";
import { chainOf } from "../functions/expression.js";
import { evaluateChain } from "../functions/evaluate.js";
import { fluidValue } from "../generators/fluid.js";
import type { FluidEnd } from "../generators/fluid.js";
import type { Tables } from "../functions/tables.js";
import type { FnValue, ValuesQuery } from "../subsystem.js";
import { message } from "../messages/make.js";

import type { Message } from "../messages/index.js";
import { BRAND_MODE } from "../model/brand-name.js";
import { withBrandEntries } from "./brand-mode.js";
import type { Cell, Computed, Context, Expr, Form, Override, Range, Read, Token } from "../model/types.js";
import { pickOverride } from "../model/pick-override.js";
import { rangePx } from "../model/range-px.js";

/** One theme or brand: its full token set and its context. `scope` is "" for the theme and `brands.<name>` for a brand. */
export interface Layer {
  scope: string;
  tokens: readonly Token[];
  context: Context;
}

type V = FnValue;
type Mode = string | boolean;
type Combo = Readonly<Record<string, Mode>>;
type At = (path: string, modes?: Combo, width?: number) => Computed | undefined;
/** The viewport width (px) a value is read at, carried in a combination under a key no mode can have: what reads a width entry follows its references at the same width. */
const W = "\0width";
const withWidth = (c: Combo, px: number): Combo => ({ ...c, [W]: px }) as unknown as Combo;
type Derive = Extract<Expr, { kind: "derive" }>;
export const MAX_ALTERNATIVES = 64;
/** The worst block of a token's alternatives: for each mode it varies with, the product of the value counts of the other modes it depends on; `n` 0 when it depends on none. The size report reads the same figure. */
export function worstAlternatives(dep: readonly string[], varies: readonly string[], count: (mode: string) => number): { n: number; mode: string } {
  let worst = { n: 0, mode: "" };
  if (dep.length > 0)
    for (const a of varies) {
      const n = dep.filter((m) => m !== a).reduce((acc, m) => acc * count(m), 1);
      if (n > worst.n) worst = { n, mode: a };
    }
  return worst;
}

export const exprsOf = (t: Token): Expr[] => [t.value, ...t.overrides.map((o) => o.value)];
/** A `join` is a text of parts, a print form, not a function. */
const isFn = (e: Expr): e is Derive => e.kind === "derive" && e.fn !== "join";
/** A colour literal the colour parser gives no colour for (`currentColor`, `inherit`): a source the build cannot know. */
const keywordColour = (e: Expr): boolean => e.kind === "literal" && e.value.kind === "color" && parseColour(String(e.value.value)).kind !== "colour";

export function walk(e: Expr, f: (e: Expr) => void): void {
  f(e);
  if (e.kind === "derive") e.args.forEach((a) => walk(a, f));
  else if (e.kind === "fluid") [e.small, e.large].forEach((x) => walk(x, f));
  else if (e.kind === "struct") e.layers.forEach((l) => Object.values(l).forEach((x) => walk(x, f)));
  else if (e.kind === "var" && e.fallback) walk(e.fallback, f);
}
export const refsOf = (e: Expr): string[] => {
  const found: string[] = [];
  walk(e, (x) => void (x.kind === "ref" && found.push(x.path)));
  return found;
};
export const isOpen = (e: Expr): boolean => {
  let open = false;
  walk(e, (x) => void (open ||= x.kind === "external" || x.kind === "var" || keywordColour(x)));
  return open;
};
const fnsOf = (e: Expr): string[] => {
  const fns: string[] = [];
  walk(e, (x) => void (isFn(x) && fns.push(x.fn)));
  return fns;
};

/** What a fluid length holds beside its small end. */
const fluidIn = (v: V | undefined): FluidEnd | undefined => (v as { fluid?: FluidEnd } | undefined)?.fluid;
/** A fluid length at its large end, as a plain one; any other value as it is. */
const largeOf = (v: V | undefined): V | undefined => {
  const f = fluidIn(v);
  return f ? { kind: "length", value: f.max, unit: v!.unit! } : v;
};
/** A value as the model holds a computed one: a colour as its numeric value, a length without how it was written (but `{ literal }`, which prints as written). */
function computedOf(v: V | undefined): Computed | undefined {
  if (v === undefined) return undefined;
  if (v.kind === "colour" || v.kind === "color") return isColourValue(v.value) ? { kind: "color", value: v.value } : undefined;
  const fluid = fluidIn(v);
  return v.kind === "length" ? { kind: "length", value: v.value as number, unit: v.unit as never, ...(fluid && { fluid }), ...((v as { from?: string }).from === "literal" && { from: "literal" as const }) } : (v as Computed);
}

/** The modes of the combinations: the product of each mode's values, the last mode varying fastest. */
function combosOf(modes: readonly string[], valuesOf: (m: string) => readonly Mode[]): Combo[] {
  return modes.reduce<Combo[]>((acc, m) => (valuesOf(m).length === 0 ? acc : acc.flatMap((c) => valuesOf(m).map((v) => ({ ...c, [m]: v })))), [{}]);
}

interface Node {
  own: Set<string>;
  edges: Map<string, "value" | "reference">;
  /** Edge to the scopes that write it (the cycle message names them). */
  where: Map<string, Set<string>>;
}

export { pickOverride };
export { readerOf, registerValues, valueAt, valuesOf } from "./readers.js";

/**
 * Resolves the values of every layer. Returns each layer's tokens with `reads`, `vary`, `dep`, `form`, `cells` and `computed` filled (a token with no value to compute has no `computed`),
 * each layer's messages (the evaluator's errors, `ref.cycle`, `value.alternatives`) and each layer's `valueAt`.
 */
export function resolveValues(given: readonly Layer[], tables: Tables, rootSize: number): { tokens: Token[][]; messages: Message[][]; at: At[]; query: ValuesQuery[] } {
  const layers = withBrandEntries(given);
  const messages: Message[][] = layers.map(() => []);
  const maps = layers.map((l) => new Map(l.tokens.map((t) => [t.path, t] as const)));
  const modeInfo = (li: number, m: string) => layers[li]!.context.modes[m] ?? layers.find((l) => l.context.modes[m])?.context.modes[m];
  const valuesOf = (li: number) => (m: string): readonly Mode[] => {
    const info = modeInfo(li, m);
    return info === undefined ? [] : info.kind === "values" ? info.values : [false, true];
  };
  const defOf = (li: number, m: string): Mode | undefined => {
    const info = modeInfo(li, m);
    return info === undefined ? undefined : info.kind === "values" ? info.default : false;
  };
  const order = (m: string): number => modeInfo(0, m)?.order ?? Infinity;
  const sorted = (s: Iterable<string>): string[] => [...s].sort((a, b) => order(a) - order(b) || (a < b ? -1 : 1));

  // ---- what is open (an `{ external }`, a `{ var }`, a keyword with no colour) or live, per layer, through what a token reads
  const flag = (li: number, own: (t: Token) => boolean): ((path: string) => boolean) => {
    const memo = new Map<string, boolean>();
    const f = (path: string): boolean => {
      const t = maps[li]!.get(path);
      if (!t) return false;
      if (memo.has(path)) return memo.get(path)!;
      memo.set(path, false); // a cycle reads as false (it is an error of its own)
      const r = own(t) || exprsOf(t).some((e) => refsOf(e).some(f));
      memo.set(path, r);
      return r;
    };
    return f;
  };
  const open = layers.map((_, li) => flag(li, (t) => exprsOf(t).some(isOpen)));
  const live = layers.map((_, li) => flag(li, (t) => t.live === true));
  /** A token whose value can change with the width: a width entry of its own or in what it reads. */
  const wide = layers.map((_, li) => flag(li, (t) => t.overrides.some((o) => o.condition.at !== undefined)));
  const unknown = (li: number, e: Expr): boolean => isOpen(e) || refsOf(e).some(open[li]!);

  // ---- the form of an expression (the table of ADR 0008 decision 3)
  /** A derivation prints resolved when its kind folds outside a live tree, or a function on it has no live form. */
  /** A step a generator made (a scale step, a ladder step, a pin; its `source` is the generator's key, not its own path) prints its computed value outside a live tree: a bare reference to its seed included. */
  const stepResolved = (li: number, t: Token, e: Expr): boolean => t.source !== undefined && t.source !== t.path && t.live !== true && !unknown(li, e) && !refsOf(e).some(live[li]!);
  const deriveCss = (li: number, t: Token, e: Derive): Form["css"] => {
    if (unknown(li, e)) return "expression";
    if (stepResolved(li, t, e)) return "resolved";
    const spec = tables.functions[e.fn];
    const kind = spec === undefined || spec.returns === "same" ? t.kind : spec.returns;
    const expression = tables.kindOf(kind)?.fold ? refsOf(e).some(live[li]!) : fnsOf(e).every((f) => tables.functions[f]?.live !== false);
    return expression ? "expression" : "resolved";
  };
  const cssOf = (li: number, t: Token, e: Expr): Form["css"] => {
    if (unknown(li, e)) return "expression";
    if (isFn(e)) return deriveCss(li, t, e);
    if (stepResolved(li, t, e)) return "resolved";
    if (e.kind === "fluid") return refsOf(e).some(live[li]!) ? "expression" : "resolved";
    if (e.kind === "struct") return e.layers.every((l) => Object.values(l).every((x) => cssOf(li, t, x) === "resolved")) ? "resolved" : "expression";
    return e.kind === "literal" || refsOf(e).length === 0 ? "resolved" : "expression";
  };
  const formOf = (li: number, t: Token, e: Expr): Form => {
    const fields: Record<string, Form["css"]> = {};
    if (e.kind === "struct") for (const l of e.layers) for (const [k, x] of Object.entries(l)) if (fields[k] !== "expression") fields[k] = cssOf(li, t, x);
    return { css: cssOf(li, t, e), values: unknown(li, e) ? "derivation" : "resolved", ...(e.kind === "struct" && { fields }) };
  };
  /** The edges of an expression: by value from any derivation that prints resolved (a shadow's `alpha(...)` field too), by reference from the rest. */
  const edgesOf = (li: number, t: Token, e: Expr, into: Map<string, "value" | "reference">): void => {
    const add = (p: string, by: "value" | "reference"): void => void (by === "value" || !into.has(p) ? into.set(p, by) : into);
    const go = (x: Expr): void => {
      if (isFn(x) && deriveCss(li, t, x) === "resolved") refsOf(x).forEach((p) => add(p, "value"));
      else if (x.kind === "ref") add(x.path, stepResolved(li, t, x) ? "value" : "reference");
      else if (x.kind === "fluid") refsOf(x).forEach((p) => add(p, cssOf(li, t, x) === "resolved" ? "value" : "reference"));
      else if (x.kind === "derive") x.args.forEach(go);
      else if (x.kind === "struct") x.layers.forEach((l) => Object.values(l).forEach(go));
      else if (x.kind === "var" && x.fallback) go(x.fallback);
    };
    go(e);
  };

  // ---- the union graph
  const nodes = new Map<string, Node>();
  layers.forEach((l, li) => {
    for (const t of l.tokens) {
      const n = nodes.get(t.path) ?? { own: new Set(), edges: new Map(), where: new Map() };
      nodes.set(t.path, n);
      for (const o of t.overrides) for (const m of Object.keys(o.condition.mode ?? {})) n.own.add(m);
      // an entry on the generated `brand` mode holds a brand's own expression: its reads are the brand's (`brands.<name>`), not the theme's
      const scoped: [Expr, string][] = [[t.value, l.scope], ...t.overrides.map((o): [Expr, string] => [o.value, typeof o.condition.mode?.["brand"] === "string" && l.scope === "" ? `brands.${o.condition.mode["brand"]}` : l.scope])];
      for (const [e, scope] of scoped) {
        edgesOf(li, t, e, n.edges);
        for (const p of refsOf(e)) n.where.set(p, (n.where.get(p) ?? new Set()).add(scope === "" ? "the theme" : scope));
      }
    }
  });
  const vary = new Map<string, string[]>();
  const dep = new Map<string, string[]>();
  const state = new Map<string, 1 | 2>();
  const stack: string[] = [];
  const seen = new Set<string>();
  const visit = (p: string): void => {
    state.set(p, 1);
    stack.push(p);
    const n = nodes.get(p)!;
    const v = new Set(n.own);
    const d = new Set(n.own);
    for (const [s, by] of n.edges) {
      if (!nodes.has(s)) continue;
      if (state.get(s) === 1) {
        const ring = stack.slice(stack.indexOf(s));
        const id = [...ring].sort().join("\0");
        if (seen.has(id)) continue;
        seen.add(id);
        const li = Math.max(0, layers.findIndex((l) => l.tokens.some((t) => t.path === ring[0])));
        const next = (i: number): string => ring[(i + 1) % ring.length]!;
        const edge = (a: string, b: string): string => `${a} reads ${b} in ${[...nodes.get(a)!.where.get(b)!].join(" and ")}`;
        const written = new Set(ring.flatMap((a, i) => [...nodes.get(a)!.where.get(next(i))!]));
        const why = written.size > 1 ? "the theme and its brands together hold a cycle, though each alone may not" : "the graph over all modes holds a cycle, though each mode combination may not";
        messages[li]!.push(message("ref.cycle", ring[0]!, `${ring.map((a, i) => edge(a, next(i))).join("; ")}: ${why}`, `break it: one of ${ring.join(", ")} must stop reading the next`));
        continue;
      }
      if (!state.has(s)) visit(s);
      for (const m of vary.get(s) ?? []) {
        v.add(m);
        if (by === "value") d.add(m);
      }
    }
    vary.set(p, sorted(v));
    dep.set(p, sorted(d));
    stack.pop();
    state.set(p, 2);
  };
  for (const p of nodes.keys()) if (!state.has(p)) visit(p);

  // ---- the values of each layer
  const ats: At[] = [];
  const queries: ValuesQuery[] = [];
  const outTokens = layers.map((layer, li): Token[] => {
    const map = maps[li]!;
    const found = new Set<string>();
    // the theme's layer evaluates a brand's entries on the generated `brand` mode too, but what the evaluation sees under a brand is the brand layer's to report (its own run, with the brand's paths): it is not recorded twice
    let quiet = 0;
    const quietAt = (combo: Combo): boolean => li === 0 && typeof combo[BRAND_MODE] === "string" && combo[BRAND_MODE] !== defOf(li, BRAND_MODE);
    const report = (m: Message): void => {
      if (quiet > 0) return;
      const key = `${m.code}|${m.path}|${m.problem}`;
      if (found.has(key)) return;
      found.add(key);
      messages[li]!.push(m);
    };
    const modeValues = valuesOf(li);
    // what the evaluator saw, for the build reports: the tokens it lowered into range, and the functions' data (once per token, path and data)
    const mapped = new Set<string>();
    const cells: { token: string; modes: Combo }[] = [];
    const cellSeen = new Set<string>();
    /** The map happened in this cell of the token (`check --list` shows which cell). */
    const markCell = (t: Token, combo: Combo): void => {
      const modes: Record<string, string | boolean> = {};
      for (const m of vary.get(t.path) ?? []) {
        const v = at(combo, m);
        if (v !== undefined) modes[m] = v;
      }
      const key = `${t.path}|${JSON.stringify(modes)}`;
      if (cellSeen.has(key)) return;
      cellSeen.add(key);
      cells.push({ token: t.path, modes });
    };
    const data: { token: string; path: string; data: unknown; modes?: Combo }[] = [];
    const dataSeen = new Set<string>();
    const ends: { token: string; mapped: Computed; unmapped: Computed }[] = [];
    const at = (combo: Combo, m: string): Mode | undefined => combo[m] ?? defOf(li, m);
    const memo = new Map<string, V | null>();
    const busy = new Set<string>();
    const range = (r: Range) => rangePx(r, layer.context);
    /** The lower edge of the breakpoint interval a width is in (every width in it reads the same), so the memo holds one entry per interval, not per width. */
    let edges: number[] | undefined;
    const snap = (px: number): number => {
      edges ??= [...new Set(layer.tokens.flatMap((t) => t.overrides.flatMap((o) => (o.condition.at === undefined ? [] : (range(o.condition.at) ?? []).filter((n) => Number.isFinite(n))))))];
      return edges.reduce((best, e) => (e <= px && e > best ? e : best), -Infinity);
    };
    const keyOf = (path: string, combo: Combo): string => `${quietAt(combo) ? "q|" : ""}${path}|${(vary.get(path) ?? []).map((m) => String(at(combo, m))).join(",")}${typeof combo[W] === "number" && wide[li]!(path) ? `@${snap(combo[W] as unknown as number)}` : ""}`;
    /** An entry's combination with the width it holds at (its lower edge) when it has one: the value of a width entry follows its references there. */
    const within = (o: Override, c: Combo): Combo => (o.condition.at === undefined ? c : withWidth(c, range(o.condition.at)?.[0] ?? 0));

    const pick = (t: Token, combo: Combo): { index: number; value: Expr; source: string } => {
      const px = combo[W] as unknown;
      const { index, override } = pickOverride(t, (m) => at(combo, m), typeof px === "number" ? { px, range } : undefined);
      return override === undefined ? { index, value: t.value, source: t.source ?? t.path } : { index, value: override.value, source: override.source };
    };

    const val = (path: string, combo: Combo): V | undefined => {
      const t = map.get(path);
      if (!t) return undefined;
      const key = keyOf(path, combo);
      if (memo.has(key)) return memo.get(key) ?? undefined;
      if (busy.has(key)) return undefined;
      busy.add(key);
      const p = pick(t, combo);
      const r = evaluate(t, p.value, combo, p.source);
      busy.delete(key);
      memo.set(key, r ?? null);
      return r;
    };

    const literal = (t: Token, e: Extract<Expr, { kind: "literal" }>, path: string, combo: Combo): V | undefined => {
      const v = e.value;
      if (v.kind === "css") return v as unknown as V;
      if (keywordColour(e)) return undefined;
      const fitted = tables.kindOf(t.kind)?.normalize?.(v, { path, seed: false });
      if (fitted?.mapped && quiet === 0) {
        mapped.add(t.path);
        markCell(t, combo);
      }
      const n = fitted?.value ?? v;
      return v.kind === "color" && isColourValue(n) ? { kind: "color", value: n } : (n as V);
    };

    /** A source the build cannot know, named for the message: the first `{ external }`, `{ var }` or keyword found in the expression or in what it reads. */
    const unknownText = (e: Expr, depth = 0): { what: string; fix: string } | undefined => {
      let found: { what: string; fix: string } | undefined;
      const fixed = "write the pick as a literal or a ref() to a fixed colour, or give the source a value the build knows";
      walk(e, (x) => {
        if (found !== undefined) return;
        if (x.kind === "external") found = { what: `the source is { external: ${JSON.stringify(x.name)} }, a variable a parent theme owns`, fix: fixed };
        else if (x.kind === "var") found = { what: `the source is { var: ${JSON.stringify(x.name)} }, a variable the build does not own`, fix: fixed };
        else if (keywordColour(x)) found = { what: `the source ${JSON.stringify((x as { value: { value: unknown } }).value.value)} is a keyword with no colour value`, fix: "write a colour literal (hex, rgb(), hsl(), oklch(), a name) as the source" };
        else if (x.kind === "ref" && open[li]!(x.path) && depth < 16) for (const y of exprsOf(map.get(x.path)!)) found ??= unknownText(y, depth + 1);
      });
      return found;
    };

    function evaluate(t: Token, e: Expr, combo: Combo, path: string): V | undefined {
      const q = quietAt(combo);
      if (q) quiet++;
      try {
        return evaluateAt(t, e, combo, path);
      } finally {
        if (q) quiet--;
      }
    }
    function evaluateAt(t: Token, e: Expr, combo: Combo, path: string): V | undefined {
      if (e.kind === "literal") return literal(t, e, path, combo);
      if (e.kind === "ref") return val(e.path, combo);
      if (e.kind === "struct") {
        // a structured kind's own normalize first (a transition's times in ms), then each field's value; one that has none leaves the whole value out
        const s = (tables.kindOf(t.kind)?.normalize?.(e, { path, seed: false }).value as Expr | undefined) ?? e;
        if (s.kind !== "struct") return undefined;
        const layersOut: Record<string, Computed>[] = [];
        for (const l of s.layers) {
          const one: Record<string, Computed> = {};
          for (const [f, x] of Object.entries(l)) {
            const v = computedOf(evaluate(t, x, combo, path));
            if (v === undefined) return undefined;
            one[f] = v;
          }
          layersOut.push(one);
        }
        return { kind: s.valueKind, value: layersOut };
      }
      if (e.kind === "fluid") {
        if (unknown(li, e)) {
          const u = unknownText(e)!;
          report(message("value.function-live", path, `a fluid size needs both its ends as numbers, and ${u.what}`, "give the source a length the build knows, or remove fluid"));
          return undefined;
        }
        const ends = [e.small, e.large].map((x) => evaluateAt(t, x, combo, path));
        if (!ends[0] || !ends[1]) return undefined;
        const made = fluidValue(ends[0], ends[1], e, rootSize) as V | undefined;
        if (!made) report(message("value.function-kind", path, `a fluid size runs between two lengths in px or rem, and ${ends.map((v, i) => [["small", "large"][i], v!] as const).filter(([, v]) => !["number", "length"].includes(v.kind) || (v.unit !== undefined && v.unit !== "px" && v.unit !== "rem")).map(([side, v]) => `the ${side} end of ${t.path} is ${typeof v.value === "number" ? `${v.value}${v.unit}` : v.kind === "color" ? "a colour" : "a text the build does not work out"}`).join(", and ")}`, "point ref and value at tokens in px or rem"));
        else if ((fluidIn(made)?.max ?? Infinity) < (made.value as number) && !messages[0]!.some((m) => li > 0 && m.code === "value.fluid-shrinks" && m.path === t.path)) report(message("value.fluid-shrinks", t.path, `${t.path} is larger at its small end than at its large one, so it gets smaller as the ${e.follow ?? "window"} grows`, t.source === t.path || t.source === undefined ? "swap ref and value if it should grow" : "raise the large end (fluid: { base }), or lower the token's base, if it should grow"));
        return made;
      }
      if (!isFn(e)) return undefined;
      const refs = refsOf(e);
      if (refs.some((p) => !map.has(p))) return undefined; // an unknown token is `ref.unknown-token`'s, once
      const context = { path, functions: tables.functions, kinds: tables.kinds, rootSize, resolve: (p: string) => val(p, combo), live: refs.some(live[li]!), sourceKind: t.kind, kindOf: (p: string) => map.get(p)?.kind };
      const { root, entries, problem } = chainOf(e, tables.functions, context);
      if (problem !== undefined) {
        report(message("value.function-entry", path, problem, "write the operands the function takes: one for an operand, none for keys, a list for candidates"));
        return undefined;
      }
      const source = root.kind === "literal" ? literal(t, root, path, combo) : root.kind === "ref" ? val(root.path, combo) : undefined;
      if (source === undefined || refs.some((p) => val(p, combo) === undefined)) {
        // a source the build cannot know: only a function with no live form objects (`contrast` over it is an error); the rest print as expressions. A referent that failed has its own message.
        const i = entries.findIndex((en) => tables.functions[Object.keys(en)[0]!]?.live === false);
        if (i >= 0 && unknown(li, e)) {
          const fn = Object.keys(entries[i]!)[0]!;
          const u = unknownText(e) ?? { what: "the source is one the build cannot know", fix: "give the source a value the build knows" };
          report(message("value.function-live", `${path}.modifiers[${i}].${fn}`, `${fn} needs the colour of its source to judge, and ${u.what}`, u.fix));
        }
        return undefined;
      }
      const r = evaluateChain(source, entries, context);
      for (const m of r.messages) if (m.level === "error") report(m);
      for (const d of r.data) {
        const key = `${t.path}|${d.path}|${JSON.stringify(d.data)}`;
        if (!dataSeen.has(key) && quiet === 0) {
          dataSeen.add(key);
          // the modes the token varies by, each at its value here (a default named too), so a note can say where (Q1056)
          const modes = Object.fromEntries((vary.get(t.path) ?? []).map((m) => [m, at(combo, m)]).filter((e) => e[1] !== undefined)) as Combo;
          data.push({ token: t.path, path: d.path, data: d.data, ...(Object.keys(modes).length > 0 && { modes }) });
        }
      }
      if (r.mapped && quiet === 0) {
        mapped.add(t.path);
        markCell(t, combo);
        const [was, now] = [computedOf(r.unmapped), computedOf(r.value)];
        const key = `${t.path}|${JSON.stringify(was)}|${JSON.stringify(now)}`;
        if (was && now && !dataSeen.has(key)) {
          dataSeen.add(key);
          ends.push({ token: t.path, mapped: now, unmapped: was });
        }
      }
      // over a fluid length the result is fluid too: the same chain at the large end
      const grown = refs.flatMap((p) => fluidIn(val(p, combo)) ?? []);
      if (grown.length === 0 || r.value?.kind !== "length") return r.value;
      const [{ max: _, ...range }] = grown as [FluidEnd];
      if (grown.some((g) => g.from !== range.from || g.to !== range.to || g.follow !== range.follow)) {
        if (cssOf(li, t, e) === "resolved") report(message("value.function-argument", path, `${t.path} is worked out from fluid sizes with different ranges, and one size can't follow both`, "give the sizes it reads the same range (from, to, follow)"));
        return r.value;
      }
      const big = { ...context, resolve: (p: string) => largeOf(val(p, combo)) };
      const end = evaluateChain(largeOf(source)!, chainOf(e, tables.functions, big).entries, big).value;
      return end && end.value !== r.value.value ? ({ ...r.value, fluid: { max: end.value as number, ...range } } as V) : r.value;
    }

    ats.push((path, modes = {}, width) => {
      const { [W]: _, ...plain } = modes as Record<string, Mode>; // the width key is not a mode: a caller's cannot set it
      return computedOf(val(path, width === undefined ? plain : withWidth(plain, width)));
    });
    queries.push({ mapped, cells, data, ends, live: live[li]!, ...(li > 0 && { theme: queries[0]! }) });
    return layer.tokens.map((t): Token => {
      const modes = dep.get(t.path) ?? [];
      const combos = modes.length === 0 ? [] : combosOf(modes, modeValues);
      const form = formOf(li, t, t.value);
      const holds = (o: Override) => (c: Combo): boolean => Object.entries(o.condition.mode ?? {}).every(([m, v]) => at(c, m) === v);
      const cell = (c: Combo, v: Computed | undefined): Cell => ({ modes: c, ...(v && { computed: v }) });
      const overrides = t.overrides.map((o): Override => {
        const computed = computedOf(evaluate(t, o.value, within(o, { ...o.condition.mode }), o.source));
        const f = formOf(li, t, o.value);
        const wide = o.condition.at !== undefined || o.condition.container !== undefined;
        return {
          ...o,
          ...(computed && { computed }),
          ...(wide && combos.length > 0 && { cells: combos.filter(holds(o)).map((c) => cell(c, computedOf(evaluate(t, o.value, within(o, c), o.source)))) }),
          ...(JSON.stringify(f) !== JSON.stringify(form) && { form: f }),
        };
      });
      // the alternatives a declaration prints in a block (ADR 0003 decision 4, Q775): in the block of mode A it is a toggle expression with one leg per combination of the values of the other modes it depends on,
      // so the product of their value counts over `dep \ {A}`; the worst block of the modes the value varies with is the count (the root prints the defaults, no legs)
      const worst = worstAlternatives(modes, vary.get(t.path) ?? [], (m) => modeValues(m).length);
      if (worst.n > MAX_ALTERNATIVES)
        messages[li]!.push(message("value.alternatives", t.source ?? t.path, `${t.path} prints ${worst.n} alternatives in the block of ${worst.mode} (one for each combination of the values of ${modes.filter((m) => m !== worst.mode).join(", ")}), above ${MAX_ALTERNATIVES}`, `make it depend on fewer modes, or fewer values of ${modes.filter((m) => m !== worst.mode).join(", ")}: every mode it depends on multiplies the alternatives printed in the blocks of the others`));
      const reads: Read[] = [...(nodes.get(t.path)?.edges ?? [])].filter(([p]) => nodes.has(p)).map(([path, by]) => ({ path, by }));
      const computed = computedOf(val(t.path, {}));
      // a live tree prints expressions (`dep` holds no mode of its seed), but the browser computes one value per mode of it: the drift report reads each (`ends`)
      if (live[li]!(t.path)) for (const c of combosOf(vary.get(t.path) ?? [], modeValues)) val(t.path, c);
      return {
        ...t,
        overrides,
        reads,
        vary: vary.get(t.path) ?? [],
        dep: modes,
        form,
        ...(combos.length > 0 && { cells: combos.map((c) => cell(c, computedOf(val(t.path, c)))) }),
        ...(computed && { computed }),
      };
    });
  });
  return { tokens: outTokens, messages, at: ats, query: queries };
}
