// The neutral derivation data (ADR 0008 decision 6, Q261): what the derivations module is printed from, read off the finished model: seeds by raw path, every token's form and `dep`, the resolved colours with
// their source chain per mode cell and ladder parameters (the generator's own derivation, `adjust` of the seed, read back: nothing runs at runtime), the ladders and scales as written and completed, and the functions the data
// uses. No CSS text and no selectors: where a token is declared is the printer's (it knows its blocks). Core names no subsystem: a generated token is found by its `source` (`<seed>.ladder`, `<seed>.scale`), a colour
// function's JS form is the text its subsystem owns (`FunctionSpec.source`).
import { splitOver } from "../functions/expression.js";
import type { ColourValue } from "../colour/convert.js";
import { mergeScale, scaleForm, scaleSteps } from "../generators/scale.js";
import type { ScaleForm } from "../generators/scale.js";
import { TAPER } from "../colour/ladder-table.js";
import { parseColour } from "../colour/parse.js";
import { isObj } from "../is-obj.js";
import type { DerivationCell, DerivationLadder, DerivationResolved, DerivationScale, DerivationSeed, DerivationStep, DerivationToken, Derivations, Expr, Form, Override, ThemeModel, Token } from "../model/types.js";
import { derivationFunctions } from "./derivation-code.js";
import { pickOverride } from "./values.js";

/** A number without the binary tail (53.439 / 100 is 0.53439). */
const tidy = (n: number): number => +n.toFixed(10);
const colourOf = (c: unknown): ColourValue | undefined => (isObj(c) && c["kind"] === "color" && isObj(c["value"]) ? (c["value"] as unknown as ColourValue) : undefined);
const same = (a: ColourValue, b: ColourValue): boolean => a.l === b.l && a.c === b.c && a.h === b.h && a.alpha === b.alpha;
const numeric = (e: Expr | undefined): number | undefined => (e !== undefined && e.kind === "literal" && e.value.kind === "number" ? (e.value as { value: number }).value : undefined);
type Combo = Readonly<Record<string, string | boolean>>;
const comboKey = (c: Combo | undefined): string => JSON.stringify(Object.entries(c ?? {}).sort(([x], [y]) => (x < y ? -1 : 1)));

/** What the data could not say, as a build error: a colour printed resolved with no entry, a function with no source text. */
export interface DerivationProblem {
  code: "build.derivation-missing" | "build.derivation-source-missing";
  path: string;
  problem: string;
  fix: string;
}

/** One application of a function as data: the source goes first in the chain, `v.args[0]`. */
function stepOf(v: Extract<Expr, { kind: "derive" }>): DerivationStep {
  const rest = v.args.slice(1);
  const params = v.params;
  if (v.fn === "adjust") return { fn: v.fn, args: [{ ...(params ?? {}) }] };
  if (v.fn === "contrast") {
    const paths = rest.map((a) => (a.kind === "ref" ? a.path : undefined));
    const method = params?.["method"];
    // the extra backgrounds (Q1056) are a third argument; a literal candidate has no path, so the step is `[null]`, which retheme refuses with its message (a child theme), never a crash
    const { candidates: list, over } = splitOver(paths, params);
    return { fn: v.fn, args: paths.every((x) => x !== undefined) ? [list, method ?? "wcag2", ...(over.length > 0 ? [over] : [])] : [null] };
  }
  return { fn: v.fn, args: rest.map((a) => numeric(a) ?? null) };
}
/** The source token and the functions applied to it, innermost first; undefined when the chain does not start at a reference. */
function chainOf(e: Expr): { source: string; steps: DerivationStep[] } | undefined {
  const steps: DerivationStep[] = [];
  let cur = e;
  while (cur.kind === "derive" && cur.args[0] !== undefined) {
    if (cur.fn === "join") return undefined; // a join is text with the token's variable in it (the browser reads it): no colour chain, as in a dark cell
    steps.unshift(stepOf(cur));
    cur = cur.args[0];
  }
  return cur.kind === "ref" && steps.length > 0 ? { source: cur.path, steps } : undefined;
}

type Bare = DerivationResolved extends infer R ? (R extends unknown ? Omit<R, "cells"> : never) : never;
/** How a colour is made that is no ladder step: the functions applied to its source (none: a reference), or a colour that reads nothing. */
function madeOf(v: Expr): Bare {
  const chain = v.kind === "ref" ? { source: v.path, steps: [] } : chainOf(v);
  if (chain === undefined) return { fn: "ladder", source: "", pin: "" };
  return chain.steps.length === 1 ? { fn: chain.steps[0]!.fn, source: chain.source, args: chain.steps[0]!.args } : { fn: "chain", source: chain.source, steps: chain.steps };
}
/** The colours a structured value prints worked out (a function in a field whose text is resolved), in the order the text holds them: how each is made, and the colour. */
const foldsOf = (e: Expr | undefined, c: unknown, form?: Form): [Bare, ColourValue][] => {
  const colour = colourOf(c);
  if (e?.kind === "derive") return e.fn !== "join" && colour !== undefined ? [[madeOf(e), colour]] : [];
  return e?.kind !== "struct" ? [] : e.layers.flatMap((l, i) => Object.keys(l).flatMap((k) => (form !== undefined && form.fields?.[k] !== "resolved" ? [] : foldsOf(l[k], (c as { value?: Record<string, unknown>[] } | undefined)?.value?.[i]?.[k]))));
};
const generatorOf = (x: Pick<Override, "generators"> | undefined, key: string): unknown => x?.generators?.find((g) => g.key === key)?.data;
const differs = (x: unknown, y: unknown): boolean => JSON.stringify(x) !== JSON.stringify(y);
/** What a scale is over a base's value: a step is the exponent of the ratio, or the factor; a length scale rounds to its curve's places when it names none. */
const scaleOver = (t: Token, f: ScaleForm, v: Expr) => {
  const steps = scaleSteps(f);
  return {
    value: v.kind === "literal" && typeof (v.value as { value?: unknown }).value === "number" ? (v.value as { value: number }).value : undefined,
    curve: f.curve,
    ratio: f.ratio,
    steps: "problem" in steps ? {} : Object.fromEntries(steps.map((s) => [s.name, (s.exponent ?? s.factor ?? 0) as number])),
    precision: t.kind === "length" ? (f.precision ?? (f.curve === "modular" ? 0 : 4)) : undefined,
    at: f.at ?? {},
  };
};

type Sources = Readonly<Record<string, { readonly source?: string } | undefined>>;
/**
 * The data of a theme. `brands` are the brand-mode brands' own models (each the theme with the brand's values merged over it): `Derivations.brands` holds each with the data read off it, so a printer can say what a token is
 * in a brand (`retheme` for a brand); the functions are one list for the theme and its brands.
 */
export function derivationData(model: ThemeModel, islands: ReadonlyMap<string, ThemeModel>, sources: Sources = {}, seedKeep: readonly string[] = [], brands: ReadonlyMap<string, ThemeModel> = new Map(), rangeOf: RangeOf = () => undefined): { derivations: Derivations; problems: DerivationProblem[] } {
  const own = dataOf(model, islands, seedKeep, rangeOf);
  const ofBrand = [...brands].map(([name, m]) => [name, m, dataOf(m, new Map(), seedKeep, rangeOf)] as const);
  const printed = derivationFunctions([...new Set([...own.used, ...ofBrand.flatMap(([, , d]) => d.used)])], Object.fromEntries(Object.entries(sources).flatMap(([n, f]) => (f?.source === undefined ? [] : [[n, f.source] as const]))));
  // a brand's problem is told once, under the brand, when the theme does not have it itself
  const said = new Set(own.problems.map((p) => p.path));
  const problems = [...own.problems, ...ofBrand.flatMap(([name, , d]) => d.problems.filter((p) => !said.has(p.path)).map((p) => ({ ...p, path: `brands.${name}.${p.path}` })))];
  for (const n of printed.missing) problems.push({ code: "build.derivation-source-missing", path: n, problem: `a colour written with ${n} is one the page can recompute (retheme), and ${n} has no JavaScript text to carry to the page`, fix: `write the colour without ${n}, or give the function a \`source\` (the text of a function declaration named ${n}, with no imports)` });
  const { functions } = printed;
  return {
    derivations: { ...own.data, functions, ...(ofBrand.length > 0 && { brands: Object.fromEntries(ofBrand.map(([name, m, d]) => [name, { ...m, derivations: { ...d.data, functions } }])) }) },
    problems,
  };
}

/** The numbers a token's slot takes. */
type RangeOf = (t: Token) => { readonly min?: number; readonly max?: number } | undefined;
/** The data read off one model, without the functions: their names, in the order the data first uses them. */
function dataOf(model: ThemeModel, islands: ReadonlyMap<string, ThemeModel>, seedKeep: readonly string[], rangeOf: RangeOf): { data: Omit<Derivations, "functions" | "brands">; used: string[]; problems: DerivationProblem[] } {
  const tokens = model.tokens;
  const tokenOf = new Map(tokens.map((t) => [t.path, t] as const));
  /** The seed token a generated token comes from, and which generator made it: the token's `source` is the generator's (`colors.violet.ladder`). */
  const madeBy = (t: Token): { parent: Token; key: string } | undefined => {
    const m = /^(.*)\.(ladder|scale)$/.exec(t.source ?? "");
    // a harmony member carries its source's ladder (and its `source`): its steps are the member's, whose path they extend, not the source's
    const own = m === null || m[2] !== "ladder" ? undefined : tokenOf.get(t.path.slice(0, t.path.lastIndexOf(".")));
    const parent = m === null ? undefined : own !== undefined && own !== t && (own.generators ?? []).some((g) => g.key === "ladder" && g.source === t.source) ? own : tokenOf.get(m[1]!);
    return m === null || parent === undefined || parent === t || !(parent.generators ?? []).some((g) => g.key === m[2]) ? undefined : { parent, key: m[2]! };
  };
  const seedPath = (t: Token): string => t.rawPath;

  /**
   * The mode cells of a scale: what each entry changes (the base's number, the ratio, the curve, the precision, the pins that hold there), the entry with the most modes first and two alike in the theme's order, as the build picks.
   * `steps` holds the steps the entry makes another way: of two modes that hold together, one may move the base and the other the ratio, so the base and each step are read from the first cell that has them.
   */
  const scaleCells = (t: Token, form: ScaleForm): NonNullable<DerivationScale["cells"]>[number][] => {
    const base = scaleOver(t, form, t.value);
    const made = tokens.filter((x) => x !== t && madeBy(x)?.parent === t);
    const cells = t.overrides
      .flatMap(({ condition: { mode, at, container }, generators, value }) => {
        const f = generators?.some((g) => g.key === "scale") ? mergeScale(form, generatorOf({ generators }, "scale")) : form;
        if ("problem" in f || mode === undefined || at !== undefined || container !== undefined) return [];
        const { steps, ...over } = scaleOver(t, f, value);
        const own = made.filter((x) => x.overrides.some((o) => comboKey(o.condition.mode) === comboKey(mode))).map((x) => x.path.slice(t.path.length + 1)).filter((n) => n !== "px");
        return [{ modes: { ...mode } as Record<string, string>, ...Object.fromEntries(Object.entries(over).filter(([k, x]) => x !== undefined && differs(x, base[k as "at"]))), ...(own.length > 0 && { steps: Object.fromEntries(own.map((n) => [n, steps[n] ?? 0])) }), at: f.at ?? {} }];
      })
      .sort((a, b) => Object.keys(b.modes).length - Object.keys(a.modes).length);
    return cells.some((c) => Object.keys(c).length > 2 || differs(c.at, base.at)) ? cells : [];
  };

  const seeds: Record<string, DerivationSeed> = {};
  const seedOf = new Map<string, string>(); // token path -> raw path
  const scales: Record<string, DerivationScale> = {};
  const ladders: Record<string, DerivationLadder> = {};
  for (const t of tokens) {
    if (t.value.kind === "literal" && madeBy(t) === undefined) {
      const lit = t.value.value as { kind: string; value?: unknown; text?: string; unit?: string; from?: string };
      const raw = seedPath(t);
      seedOf.set(t.path, raw);
      const value = lit.kind === "css" ? lit.text! : (lit.value as string | number);
      // a length written with a unit of its own (`100%`, `2rem`) is text: the unit is what a plain number written over it gets
      const own = lit.kind === "length" && lit.unit !== "px" && lit.from !== undefined;
      seeds[raw] = {
        token: t.path,
        ...(t.kind === "length" && typeof value === "number"
          ? own ? { value: `${value}${lit.unit}`, unit: t.unit ?? "px" } : { px: value, unit: t.unit ?? "px" }
          : { value, ...(t.kind !== "color" && { unit: t.kind === "time" ? "ms" : null }), ...(t.kind !== "length" && typeof value === "number" && rangeOf(t)) }),
        ...(t.live === true && { live: true as const }),
      };
    }
    for (const g of t.generators ?? []) {
      if (g.key === "scale") {
        const form = scaleForm(g.data);
        if (form === undefined || "problem" in scaleSteps(form)) continue;
        const base = seedOf.get(t.path) ?? seedPath(t);
        const ratio = `${t.path}.scale.ratio`;
        if (form.curve === "modular" && form.ratio !== undefined) seeds[ratio] = { token: null, value: form.ratio, unit: null, ...(t.live === true && { live: true as const }) };
        // a scale over a reference has no seed: its unit is the token's
        const unit = t.kind === "length" ? (seeds[base]?.unit ?? t.unit ?? "px") : t.kind === "time" ? "ms" : null;
        // a kind that rounds its steps itself (whole ms, two places of an opacity) says so in the steps' own expression
        const round = tokens.flatMap((x) => (x.source === g.source && x.value.kind === "derive" && x.value.fn === "round" ? [numeric(x.value.args[1]) ?? 1] : []))[0];
        const { steps, precision = round && (-Math.round(Math.log10(round)) || 0) } = scaleOver(t, form, t.value);
        const cells = scaleCells(t, form);
        scales[t.path] = {
          curve: form.curve,
          base,
          ...(form.curve === "modular" && form.ratio !== undefined && { ratio }),
          unit,
          ...(unit === "rem" && { px: model.context.rootSize }),
          ...(precision !== undefined && { precision }),
          steps,
          ...(form.at !== undefined && { at: form.at }),
          ...(cells.length > 0 && { cells }),
        };
      } else if (g.key === "ladder") {
        const d = isObj(g.data) ? g.data : {};
        const generated = tokens.filter((x) => x.source === g.source && x !== t && x.path.startsWith(`${t.path}.`)).map((x) => Number(x.path.slice(t.path.length + 1))).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
        ladders[t.path] = { curve: typeof d["curve"] === "string" ? d["curve"] : "table", labels: Array.isArray(d["labels"]) ? (d["labels"] as number[]) : generated, at: isObj(d["at"]) ? (d["at"] as Record<string, unknown>) : {} };
      }
    }
  }

  // resolved colours: a ladder step (the parameters of the generator's `adjust`), the anchor (the seed as a step), a step pinned to a plain colour, and a chain of colour functions from a source
  const problems: DerivationProblem[] = [];
  const resolved: Record<string, Bare> = {};
  /** The colours that are derived in some mode only: elsewhere a value or a reference, as the token prints. */
  const partly = new Set<string>();
  /** How a value of a colour is made: its own, or a mode entry's. */
  const bareOf = (t: Token, v: Expr, o?: Override): Bare | undefined => {
    const made = madeBy(t);
    if (made?.key !== "ladder") return madeOf(v);
    const source = made.parent.path;
    const label = t.path.slice(source.length + 1);
    // the pins and the anchor of the mode entry the step's own comes from, over the ladder's
    const entry = o && generatorOf(made.parent.overrides.find((x) => comboKey(x.condition.mode) === comboKey(o.condition.mode)), "ladder");
    const over = isObj(entry) ? entry : {};
    const anchor = typeof over["anchor"] === "number" && { anchor: over["anchor"] };
    const step = { fn: "ladder" as const, source, label: Number(label) };
    // the seed itself: at the ladder's anchor, or at the mode entry's own (`c`: what the step keeps should the anchor move)
    if (v.kind === "ref") return { ...step, ...(TAPER[+label] && { c: TAPER[+label]! }), anchor: true, ...anchor };
    if (v.kind === "derive" && v.fn === "adjust") {
      const p = (v.params ?? {}) as { l?: number; c?: number; h?: number };
      const pinned = label in { ...ladders[source]?.at, ...(over["at"] as object | undefined) };
      const table = !pinned && ladders[source]?.curve === "table";
      // a table step follows its seed: its lightness is the curve's, computed for the cell's seed (Q839); a linear or pinned step is absolute
      return { ...step, ...(!table && { l: tidy((p.l ?? 0) / 100) }), c: p.c ?? 1, h: p.h ?? 0, ...(pinned && { pin: true as const }), ...(table && anchor) };
    }
    return v.kind === "literal" && v.value.kind === "color" && typeof v.value.value === "string" ? { fn: "ladder", source, pin: v.value.value } : undefined;
  };
  for (const t of tokens) {
    if (t.kind !== "color") continue;
    const v = t.value;
    const own = madeBy(t)?.key === "ladder" || chainOf(v);
    if (!own && t.overrides.some((o) => o.condition.mode && chainOf(o.value))) partly.add(t.path);
    const bare = own || partly.has(t.path) ? bareOf(t, v) : undefined;
    if (bare !== undefined) resolved[t.path] = bare;
    if (seedOf.has(t.path)) continue;
    // a join of literals only (tokens`Canvas`, a system colour) is text the pair's cell holds, as the dark cell does: nothing derives from a token, so there is nothing for the module to compute
    const text = v.kind === "derive" && v.fn === "join" && v.args.every((a) => a.kind === "literal");
    if (!(t.path in resolved) && !text && v.kind !== "literal" && v.kind !== "ref" && t.form?.css === "resolved" && (t.dep ?? []).length > 0)
      problems.push({ code: "build.derivation-missing", path: t.source ?? t.path, problem: `${t.path} prints as a resolved colour and the derivations module has no entry for it (its chain does not start at a token)`, fix: "start the derivation at a token reference, or set the token live so the browser computes it" });
  }

  // a table ladder's curve inputs: the anchor (the step that is the seed) and the row of the table, read where the palette is defined (the seed, or the parent's seed a child names, kept under the slot's `seedKeep` key)
  for (const [path, l] of Object.entries(ladders)) {
    if (l.curve !== "table") continue;
    const anchor = tokens.find((x) => madeBy(x)?.parent.path === path && resolved[x.path] !== undefined && (resolved[x.path] as { anchor?: unknown }).anchor === true);
    const from = generatorOf(tokenOf.get(path), "ladder");
    const keptKey = isObj(from) ? seedKeep.find((k) => typeof from[k] === "string") : undefined;
    const named = isObj(from) && keptKey !== undefined ? parseColour(from[keptKey] as string) : undefined;
    const chroma = named?.kind === "colour" ? named.colour.c : colourOf(tokenOf.get(path)?.computed)?.c ?? 1;
    ladders[path] = { ...l, ...(anchor !== undefined && { anchor: Number(anchor.path.slice(path.length + 1)) }), row: chroma < 0.05 ? "neutral" : "chromatic" };
  }
  const modeDefault = (m: string): string | boolean | undefined => {
    const info = model.context.modes[m];
    return info === undefined ? undefined : info.kind === "values" ? info.default : false;
  };
  /** The chain from a source through aliases to the first resolved or seed token, in the tokens of one model, under one combination of modes (the other modes at their defaults). */
  const chainIn = (of: ReadonlyMap<string, Token>, source: string, combo: Combo | undefined): string[] => {
    const out = [source];
    for (let cur = of.get(source); cur !== undefined && out.length < 64 && !(cur.path in resolved); ) {
      const e = overrideIn(cur, combo)?.value ?? cur.value;
      if (e.kind !== "ref") break;
      out.push(e.path);
      cur = of.get(e.path);
    }
    return out;
  };
  /** A token's cells: one per combination of the modes it varies by (the combination named), or the one base cell. */
  const cellsOf = (t: Token | undefined): { modes?: Combo; colour: ColourValue }[] => {
    if (t === undefined) return [];
    const cells = (t.vary ?? []).length > 0 ? t.cells ?? [] : [];
    if (cells.length > 0) return cells.flatMap((c) => (colourOf(c.computed) === undefined ? [] : [{ modes: c.modes, colour: colourOf(c.computed)! }]));
    return colourOf(t.computed) === undefined ? [] : [{ colour: colourOf(t.computed)! }];
  };
  const islandTokens = [...islands].map(([name, m]) => [name, new Map(m.tokens.map((t) => [t.path, t] as const))] as const);
  const withCells: Record<string, DerivationResolved> = {};
  const overrideIn = (t: Token, modes: Combo | undefined): Override | undefined => pickOverride(t, (m) => modes?.[m] ?? modeDefault(m)).override;
  /** A cell of an entry: `own` where the colour is made another way there. */
  const cellOf = (base: Bare, own: Bare, modes: Combo | undefined, colour: ColourValue): DerivationCell => ({ ...(modes !== undefined && { modes }), chain: chainIn(tokenOf, own.source, modes), colour, ...(differs(own, base) && { own }) });
  for (const [path, r] of Object.entries(resolved)) {
    const t = tokenOf.get(path)!;
    const root = cellsOf(t);
    const rootBy = new Map(root.map((c) => [comboKey(c.modes), c] as const));
    // the function, its arguments or its source may be another in a mode
    const cells = root.map((c) => {
      const o = overrideIn(t, c.modes);
      return cellOf(r, (o && bareOf(t, o.value, o)) ?? r, c.modes, c.colour);
    });
    // an island's cells: every cell, compared with the theme's cell of the same modes (chain and colour)
    for (const [name, of] of islandTokens) {
      for (const c of cellsOf(of.get(path))) {
        const own = rootBy.get(comboKey(c.modes)) ?? root[0];
        const chain = chainIn(of, r.source, c.modes);
        if (own === undefined || chainIn(tokenOf, r.source, c.modes).join() !== chain.join() || !same(own.colour, c.colour)) cells.push({ scope: name, ...(c.modes !== undefined && { modes: c.modes }), chain, colour: c.colour });
      }
    }
    withCells[path] = { ...r, cells } as DerivationResolved;
  }

  // the colours inside a structured value (a shadow's `alpha(…)`), each an entry of its own, `<token>#<n>`: the n-th the text holds
  for (const t of tokens) {
    if (t.kind === "color") continue;
    for (const c of t.vary?.length && t.cells ? t.cells : [{ modes: undefined, computed: t.computed }]) {
      const { value, form } = overrideIn(t, c.modes) ?? t;
      foldsOf(value, c.computed, form ?? t.form ?? ({} as Form)).forEach(([own, colour], i) => {
        const { cells, ...base } = (withCells[`${t.path}#${i}`] ??= { ...own, cells: [] } as DerivationResolved);
        (cells as DerivationCell[]).push(cellOf(base as Bare, own, c.modes, colour));
      });
    }
  }

  const tokenData: Record<string, DerivationToken> = {};
  for (const t of tokens) {
    const made = madeBy(t);
    const raw = seedOf.get(t.path);
    const form = t.path in withCells && !partly.has(t.path) ? "value" : t.value.kind === "literal" ? "seed" : t.form?.css === "resolved" ? "value" : "expression";
    tokenData[t.path] = { ...(raw !== undefined && { seed: raw }), form, dep: [...((made?.key === "scale" && t.path === `${made.parent.path}.px` ? made.parent.dep : t.dep) ?? [])], ...(made?.key === "scale" && { scale: made.parent.path }) };
  }

  const used: string[] = [];
  const use = (n: string): void => void (used.includes(n) || used.push(n));
  // a colour seed is read from text by `retheme`: the parser, and the map that brings the seed into sRGB
  const colourSeed = Object.values(seeds).some((x) => x.token !== null && x.unit === undefined && typeof x.value === "string");
  if (Object.keys(withCells).length > 0 || colourSeed) use("color.normalize");
  if (colourSeed) use("color.parse");
  const ways = Object.values(withCells).flatMap((r): Bare[] => [r, ...r.cells.flatMap((c) => c.own ?? [])]);
  if (ways.some((r) => r.fn === "ladder" && "label" in r && !("l" in r) && (r as { anchor?: unknown }).anchor !== true)) use("ladder.table");
  for (const r of ways) {
    if (r.fn === "chain") (r as { steps: readonly DerivationStep[] }).steps.forEach((x) => use(x.fn));
    else if (!("pin" in r && typeof r.pin === "string")) use(r.fn);
  }
  for (const [p, s] of Object.entries(scales)) if (tokenOf.get(p)?.live !== true) for (const c of [s, ...(s.cells ?? [])]) if (c.curve !== undefined) use(`scale.${c.curve}`); // a live scale is the browser's: no function
  return { data: { seeds, tokens: tokenData, resolved: withCells, ladders, scales }, used, problems };
}
