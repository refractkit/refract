// The neutral derivation data (ADR 0008 decision 6, Q261): what the derivations module is printed from, read off the finished model: seeds by raw path, every token's form and `dep`, the resolved colours with
// their source chain per mode cell and ladder parameters (the generator's own derivation, `adjust` of the seed, read back: nothing runs at runtime), the ladders and scales as written and completed, and the functions the data
// uses. No CSS text and no selectors: where a token is declared is the printer's (it knows its blocks). Core names no subsystem: a generated token is found by its `source` (`<seed>.ladder`, `<seed>.scale`), a colour
// function's JS form is the text its subsystem owns (`FunctionSpec.source`).
import { splitOver } from "../functions/expression.js";
import type { ColourValue } from "../colour/convert.js";
import { fluidForm, mergeFluid } from "../generators/fluid.js";
import { mergeScale, scaleForm, scaleSteps } from "../generators/scale.js";
import type { ScaleForm } from "../generators/scale.js";
import { TAPER } from "../colour/ladder-table.js";
import { parseColour } from "../colour/parse.js";
import { isObj } from "../is-obj.js";
import type { DerivationCell, DerivationLadder, DerivationResolved, DerivationScale, DerivationSeed, DerivationStep, DerivationToken, Derivations, Expr, Form, Override, ThemeModel, Token } from "../model/types.js";
import { derivationFunctions } from "./derivation-code.js";
import { rangePx } from "../model/range-px.js";
import { readerOf, registerValues } from "./readers.js";
import { pickOverride } from "./values.js";

/** A number without the binary tail (53.439 / 100 is 0.53439). */
const tidy = (n: number): number => +n.toFixed(10);
const colourOf = (c: unknown): ColourValue | undefined => (isObj(c) && c["kind"] === "color" && isObj(c["value"]) ? (c["value"] as unknown as ColourValue) : undefined);
const same = (a: ColourValue, b: ColourValue): boolean => a.l === b.l && a.c === b.c && a.h === b.h && a.alpha === b.alpha;
const numeric = (e: Expr | undefined): number | undefined => (e !== undefined && e.kind === "literal" && e.value.kind === "number" ? (e.value as { value: number }).value : undefined);
type Combo = Readonly<Record<string, string | boolean>>;
const comboKey = (c: Combo | undefined): string => JSON.stringify(Object.entries(c ?? {}).sort(([x], [y]) => (x < y ? -1 : 1)));
/** Whether an entry is for a combination of modes. */
const inModes = (modes: Combo | undefined) => (o: Override): boolean => comboKey(o.condition.mode) === comboKey(modes);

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
/** The base of a scale as the steps read it: a number (px for a length), or its text: a rem in a px slot, whose steps are in rem, and any other unit or expression, which the build leaves to the browser. */
const growsFrom = (v: Expr, slot: string | undefined, rootSize: number): number | string | undefined => {
  if (v.kind !== "literal") return undefined;
  const { value, unit, text } = v.value as { value?: unknown; unit?: string; text?: string };
  if (typeof value !== "number") return text;
  return unit === "rem" && slot === unit ? value * rootSize : unit === undefined || unit === "px" || unit === "ms" ? value : `${value}${unit}`;
};
/** What a scale is over a base's value: a step is the exponent of the ratio, or the factor; a length scale rounds to its curve's places when it names none. */
const scaleOver = (t: Token, f: ScaleForm, v: Expr, context: ThemeModel["context"], fluid: unknown) => {
  const steps = scaleSteps(f);
  const grown = isObj(fluid) ? fluidForm(fluid, context) : undefined;
  return {
    value: growsFrom(v, t.unit, context.rootSize),
    curve: f.curve,
    ratio: f.ratio,
    steps: "problem" in steps ? {} : Object.fromEntries(steps.map((s) => [s.name, (s.exponent ?? s.factor ?? 0) as number])),
    precision: t.kind === "length" ? (f.precision ?? (f.curve === "modular" ? 0 : 4)) : undefined,
    fluid: grown && !("problem" in grown) ? { ...(grown.base !== undefined && { base: grown.base }), ...(grown.ratio !== undefined && { ratio: grown.ratio }), ...grown.range } : null,
    at: f.at ?? {},
  };
};

/** What grows a scale at its base: nothing at a width that gives the base a value of its own. */
const fluidAt = (t: Wide): unknown => (t.moved ? null : generatorOf(t, "fluid"));

type Sources = Readonly<Record<string, { readonly source?: string } | undefined>>;
/** A token at one width, with the combinations of its modes in which its width value is the one that holds. */
type Wide = Token & { readonly kept?: readonly Combo[]; /** Its base is a width's value. */ readonly moved?: boolean };
/** A model as it stands at one viewport width: each token's value and its entry for each combination of modes are the ones that hold there, no entry has a width, and a value is read at that width. */
function atWidth(model: ThemeModel, px: number): ThemeModel {
  const read = readerOf(model);
  const pick = (t: Token, modes: Combo = {}): Override | undefined => pickOverride(t, (m) => modes[m], { px, range: (r) => rangePx(r, model.context) }).override;
  const tokens = model.tokens.map((t): Wide => {
    const same = ({ condition: { mode } }: Override): Override[] => t.overrides.filter(inModes(mode));
    // a width entry is a value alone: the scale or the ladder beside it is the entry's without a width, and its steps do not grow
    const flat = (o: Override, mode: Combo | undefined = o.condition.mode): Override => ({ ...o, condition: { mode: mode as Override["condition"]["mode"] }, form: o.form ?? t.form, generators: o.condition.at ? [...(same(o).find((x) => !x.condition.at)?.generators ?? []).filter((g) => g.key !== "fluid"), { key: "fluid", source: t.path, data: null }] : o.generators });
    const made = t.overrides.filter((o) => pick({ ...t, overrides: same(o) }, o.condition.mode) === o);
    const held = made.map((o) => flat(o));
    // of two entries with as many modes the narrower width won: without its width it is said for the combination
    for (const { modes } of t.cells ?? []) {
      const won = pick(t, modes);
      // a brand is named only where the entry names one: a brand's own model is printed as a theme without it
      if (won && pick({ ...t, overrides: held }, modes)?.value !== won.value) held.push(flat(won, Object.fromEntries(Object.entries(modes).filter(([m]) => (m in model.context.modes && !model.context.modes[m]!.generated) || m in (won.condition.mode ?? {})))));
    }
    const base = held.find((o) => !o.condition.mode);
    const { value, form } = base ?? t;
    const cells = (t.cells ?? [{ modes: {} }]).map(({ modes }) => ({ modes, computed: read(t.path, modes, px) }));
    const kept = cells.map((c) => c.modes).filter((c) => pick(t, c)?.condition.at);
    return { ...t, value, form, computed: read(t.path, undefined, px), overrides: held.filter((o) => o.condition.mode), cells: t.cells && cells, kept: kept[0] && kept, moved: !!base } as Wide;
  });
  const made = { ...model, tokens };
  registerValues(made, (path, modes) => read(path, modes, px));
  return made;
}
/**
 * The data of a theme. `brands` are the brand-mode brands' own models (each the theme with the brand's values merged over it): `Derivations.brands` holds each with the data read off it, so a printer can say what a token is
 * in a brand (`retheme` for a brand); the functions are one list for the theme and its brands.
 */
export function derivationData(model: ThemeModel, islands: ReadonlyMap<string, ThemeModel>, sources: Sources = {}, seedKeep: readonly string[] = [], brands: ReadonlyMap<string, ThemeModel> = new Map(), rangeOf: RangeOf = () => undefined): { derivations: Derivations; problems: DerivationProblem[] } {
  const own = dataOf(model, islands, seedKeep, rangeOf);
  const ofBrand = [...brands].map(([name, m]) => [name, m, dataOf(m, new Map(), seedKeep, rangeOf)] as const);
  // the theme at each width a token's value changes at; what it can't say there is what it can't say at the base
  const edges = [...new Set(model.tokens.flatMap((t) => t.overrides).flatMap((o) => (o.condition.at && rangePx(o.condition.at, model.context)) || []))].filter((x) => x < Infinity).sort((a, b) => a - b);
  const widths = edges.map((px) => {
    const at = atWidth(model, px);
    return { px, model: Object.assign(at, { derivations: derivationData(at, new Map(), sources, seedKeep, new Map([...brands].map(([name, m]) => [name, atWidth(m, px)])), rangeOf).derivations }) };
  });
  const printed = derivationFunctions([...own.used, ...ofBrand.flatMap(([, , d]) => [...d.used]), ...widths.flatMap((w) => w.model.derivations!.functions.map((f) => f.name))], sources);
  // a brand's problem is told once, under the brand, when the theme does not have it itself
  const problems = [...own.problems, ...ofBrand.flatMap(([name, , d]) => d.problems.filter((p) => !own.problems.some((q) => q.path === p.path)).map((p) => ({ ...p, path: `brands.${name}.${p.path}` })))];
  for (const n of printed.missing) problems.push({ code: "build.derivation-source-missing", path: n, problem: `a colour written with ${n} is one the page can recompute (retheme), and ${n} has no JavaScript text to carry to the page`, fix: `write the colour without ${n}, or give the function a \`source\` (the text of a function declaration named ${n}, with no imports)` });
  const { functions } = printed;
  return {
    derivations: {
      ...own.data,
      functions,
      ...(ofBrand[0] && { brands: Object.fromEntries(ofBrand.map(([name, m, d]) => [name, Object.assign(m, { derivations: { ...d.data, functions } })])) }),
      ...(widths[0] && { widths }),
    },
    problems,
  };
}

/** The numbers a token's slot takes. */
type RangeOf = (t: Token) => { readonly min?: number; readonly max?: number } | undefined;
/** The data read off one model, without the functions: their names, in the order the data first uses them. */
function dataOf(model: ThemeModel, islands: ReadonlyMap<string, ThemeModel>, seedKeep: readonly string[], rangeOf: RangeOf): { data: Omit<Derivations, "functions" | "brands">; used: ReadonlySet<string>; problems: DerivationProblem[] } {
  const tokens = model.tokens;
  const tokenOf = new Map(tokens.map((t) => [t.path, t] as const));
  /** The seed token a generated token comes from, and which generator made it: the token's `source` is the generator's (`colors.violet.ladder`). */
  const madeBy = (t: Token): { parent: Token; key: string } | undefined => {
    const m = /^(.*)\.(ladder|scale)$/.exec(t.source ?? "");
    // a harmony member carries its source's ladder (and its `source`): its steps are the member's, whose path they extend, not the source's
    const own = m?.[2] === "ladder" ? tokenOf.get(t.path.slice(0, t.path.lastIndexOf("."))) : undefined;
    const parent = own !== t && own?.generators?.some((g) => g.key === "ladder" && g.source === t.source) ? own : tokenOf.get(m?.[1] ?? "");
    return parent && parent !== t && parent.generators?.some((g) => g.key === m![2]) ? { parent, key: m![2]! } : undefined;
  };
  const seedPath = (t: Token): string => t.rawPath;

  /**
   * The mode cells of a scale: what each entry changes (the base's number, the ratio, the curve, the precision, the pins that hold there), the entry with the most modes first and two alike in the theme's order, as the build picks.
   * `steps` holds the steps the entry makes another way: of two modes that hold together, one may move the base and the other the ratio, so the base and each step are read from the first cell that has them.
   */
  const scaleCells = (t: Token, form: ScaleForm): NonNullable<DerivationScale["cells"]>[number][] => {
    const written = generatorOf(t, "fluid");
    const base = scaleOver(t, form, t.value, model.context, fluidAt(t));
    const made = tokens.filter((x) => x !== t && madeBy(x)?.parent === t);
    const cells = t.overrides
      .flatMap(({ condition: { mode, at, container }, generators, value }) => {
        const f = generators?.some((g) => g.key === "scale") ? mergeScale(form, generatorOf({ generators }, "scale")) : form;
        if ("problem" in f || mode === undefined || at !== undefined || container !== undefined) return [];
        const grown = generators?.find((g) => g.key === "fluid");
        const { steps, ...over } = scaleOver(t, f, value, model.context, grown ? mergeFluid(written, grown.data) : written);
        const own = made.filter((x) => x.overrides.some(inModes(mode))).map((x) => x.path.slice(t.path.length + 1)).filter((n) => n !== "px");
        return [{ modes: { ...mode } as Record<string, string>, ...Object.fromEntries(Object.entries(over).filter(([k, x]) => x !== undefined && differs(x, base[k as "at"]))), ...(own[0] && { steps: Object.fromEntries(own.map((n) => [n, steps[n] ?? 0])) }), at: f.at ?? {} }];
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
        ...(t.live && { live: true as const }),
      };
    }
    for (const g of t.generators ?? []) {
      if (g.key === "scale") {
        const form = scaleForm(g.data);
        if (form === undefined || "problem" in scaleSteps(form)) continue;
        const base = seedOf.get(t.path) ?? seedPath(t);
        const ratio = `${t.path}.scale.ratio`;
        if (form.curve === "modular" && form.ratio !== undefined) seeds[ratio] = { token: null, value: form.ratio, unit: null, ...(t.live && { live: true as const }) };
        // a scale over a reference has no seed: its unit is the token's
        const unit = t.kind === "length" ? (seeds[base]?.unit ?? t.unit ?? "px") : t.kind === "time" ? "ms" : null;
        // a kind that rounds its steps itself (whole ms, two places of an opacity) says so in the steps' own expression
        const round = tokens.flatMap((x) => (x.source === g.source && x.value.kind === "derive" && x.value.fn === "round" ? [numeric(x.value.args[1]) ?? 1] : []))[0];
        const { value, steps, fluid, precision = round && (-Math.round(Math.log10(round)) || 0) } = scaleOver(t, form, t.value, model.context, fluidAt(t));
        const cells = scaleCells(t, form);
        scales[t.path] = {
          curve: form.curve,
          base,
          ...(ratio in seeds && { ratio }),
          unit,
          ...(unit === "rem" && { px: model.context.rootSize }),
          ...(precision !== undefined && { precision }),
          ...(((t as Wide).kept || (t as Wide).moved) && { value }),
          steps,
          ...(fluid && { fluid }),
          ...(form.at !== undefined && { at: form.at }),
          ...(cells[0] && { cells }),
        };
      } else if (g.key === "ladder") {
        const d = isObj(g.data) ? g.data : {};
        const generated = tokens.filter((x) => x.source === g.source && x !== t && x.path.startsWith(`${t.path}.`)).map((x) => Number(x.path.slice(t.path.length + 1))).filter(Number.isFinite).sort((a, b) => a - b);
        ladders[t.path] = { curve: typeof d["curve"] === "string" ? d["curve"] : "table", labels: Array.isArray(d["labels"]) ? (d["labels"] as number[]) : generated, at: isObj(d["at"]) ? (d["at"] as Record<string, unknown>) : {} };
      }
    }
  }

  // resolved colours: a ladder step (the parameters of the generator's `adjust`), the anchor (the seed as a step), a step pinned to a plain colour, and a chain of colour functions from a source
  const problems: DerivationProblem[] = [];
  const resolved: Record<string, Bare> = {};
  /** The colours that are derived in some mode only: elsewhere a value or a reference, as the token prints. */
  const partly = new Set<string>();
  /** How a value of a colour is made: its own, or the one that holds in a combination of modes. */
  const bareOf = (t: Token, v: Expr, modes?: Combo): Bare | undefined => {
    const made = madeBy(t);
    if (made?.key !== "ladder") return madeOf(v);
    const source = made.parent.path;
    const label = t.path.slice(source.length + 1);
    // the pins and the anchor of the seed's entry that holds there, over the ladder's (a step's own entry may name other modes than the seed's does)
    const entry = modes && generatorOf(overrideIn(made.parent, modes), "ladder");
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
    if (bare) resolved[t.path] = bare;
    if (seedOf.has(t.path)) continue;
    // a join of literals only (tokens`Canvas`, a system colour) is text the pair's cell holds, as the dark cell does: nothing derives from a token, so there is nothing for the module to compute
    const text = v.kind === "derive" && v.fn === "join" && v.args.every((a) => a.kind === "literal");
    if (!(t.path in resolved) && !text && v.kind !== "literal" && v.kind !== "ref" && t.form?.css === "resolved" && (t.dep ?? []).length > 0)
      problems.push({ code: "build.derivation-missing", path: t.source ?? t.path, problem: `${t.path} prints as a resolved colour and the derivations module has no entry for it (its chain does not start at a token)`, fix: "start the derivation at a token reference, or set the token live so the browser computes it" });
  }

  /** Modes with no value in force: a token is read at its base there, also where it writes a value for a mode's default. */
  const unset: Combo = Object.fromEntries(Object.entries(model.context.modes).flatMap(([m, info]) => (info.generated ? [] : [[m, ""]])));
  // what a ladder over another colour reads at its base: its anchor and its row are picked there
  const atBase = new Set<string>();
  const readAtBase = (e: Expr): void => {
    if (e.kind === "derive") e.args.forEach(readAtBase);
    if (e.kind !== "ref" || atBase.has(e.path)) return;
    atBase.add(e.path);
    const t = tokenOf.get(e.path);
    if (t) readAtBase(t.value);
  };
  for (const path of Object.keys(ladders)) readAtBase({ kind: "ref", path });
  // a table ladder's curve inputs: the anchor (the step that is the seed) and the row of the table, read where the palette is defined (the seed, or the parent's seed a child names, kept under the slot's `seedKeep` key)
  for (const [path, l] of Object.entries(ladders)) {
    if (l.curve !== "table") continue;
    const anchor = tokens.find((x) => madeBy(x)?.parent.path === path && (resolved[x.path] as { anchor?: unknown } | undefined)?.anchor === true);
    const from = generatorOf(tokenOf.get(path), "ladder");
    const seed = isObj(from) && seedKeep.map((k) => from[k]).find((x) => typeof x === "string");
    const named = typeof seed === "string" ? parseColour(seed) : undefined;
    const chroma = named?.kind === "colour" ? named.colour.c : colourOf(readerOf(model)(path, unset))?.c ?? 1;
    ladders[path] = { ...l, ...(anchor && { anchor: Number(anchor.path.slice(path.length + 1)) }), row: chroma < 0.05 ? "neutral" : "chromatic" };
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
  /** A token's values: one per combination of the modes it varies by (the combination named), or the one base value. */
  const valuesAt = (t: Token): readonly { modes?: Combo; computed?: unknown }[] => (t.vary?.length && t.cells?.length ? t.cells : [{ computed: t.computed }]);
  /** The same of a colour: the values that are one. */
  const cellsOf = (t: Token | undefined): { modes: Combo | undefined; colour: ColourValue }[] =>
    (t ? valuesAt(t) : []).flatMap(({ modes, computed }) => {
      const colour = colourOf(computed);
      return colour ? [{ modes, colour }] : [];
    });
  const islandTokens = [...islands].map(([name, m]) => [name, new Map(m.tokens.map((t) => [t.path, t] as const))] as const);
  const withCells: Record<string, DerivationResolved> = {};
  const overrideIn = (t: Token, modes: Combo | undefined): Override | undefined => pickOverride(t, (m) => modes?.[m] ?? modeDefault(m)).override;
  /** A cell of an entry: `own` where the colour is made another way there. */
  const cellOf = (base: Bare, own: Bare, modes: Combo | undefined, colour: ColourValue): DerivationCell => ({ ...(modes && { modes }), chain: chainIn(tokenOf, own.source, modes), colour, ...(differs(own, base) && { own }) });
  const readAt = readerOf(model);
  /** The same with a cell for each value of a mode that only another colour it reads varies by, where the colour differs in it: `retheme` reads one that no call moves from its cell. */
  const splitOf = (t: Token): ReturnType<typeof cellsOf> =>
    cellsOf(t).flatMap((c) => {
      let combos: Combo[] = [c.modes ?? {}];
      for (const m of c.modes ? (t.vary ?? []) : []) {
        const info = model.context.modes[m];
        if (info && !(m in c.modes!)) combos = combos.flatMap((x) => (info.kind === "values" ? info.values : [false, true]).map((v) => ({ ...x, [m]: v })));
      }
      const all = combos.flatMap((modes) => (combos[1] ? cellsOf({ ...t, vary: ["*"], cells: [{ modes, computed: readAt(t.path, modes) }] } as Token) : []));
      return all.some((x) => !same(x.colour, c.colour)) ? all : [c];
    });
  for (const [path, r] of Object.entries(resolved)) {
    const t = tokenOf.get(path)!;
    const root = splitOf(t);
    // the function, its arguments or its source may be another in a mode
    const cells = root.map((c) => cellOf(r, bareOf(t, (overrideIn(t, c.modes) ?? t).value, c.modes) ?? r, c.modes, c.colour));
    // the base of one that writes a value for a mode's default, or reads one that does, which no combination shows
    const base = atBase.has(path) && colourOf(readAt(path, unset));
    if (base && (overrideIn(t, undefined) || !same(base, colourOf(readAt(path, {})) ?? base))) cells.push(cellOf(r, bareOf(t, t.value) ?? r, unset, base));
    // an island's cells: every cell, compared with the theme's cell of the same modes (chain and colour)
    for (const [name, of] of islandTokens) {
      for (const c of cellsOf(of.get(path))) {
        const own = root.find((x) => comboKey(x.modes) === comboKey(c.modes)) ?? root[0];
        const chain = chainIn(of, r.source, c.modes);
        if (own === undefined || chainIn(tokenOf, r.source, c.modes).join() !== chain.join() || !same(own.colour, c.colour)) cells.push({ scope: name, ...(c.modes && { modes: c.modes }), chain, colour: c.colour });
      }
    }
    withCells[path] = { ...r, cells } as DerivationResolved;
  }

  // the colours inside a structured value (a shadow's `alpha(…)`), each an entry of its own, `<token>#<n>`: the n-th the text holds
  for (const t of tokens) {
    if (t.kind === "color") continue;
    for (const c of valuesAt(t)) {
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
    const scale = made?.key === "scale" ? made.parent : undefined;
    const raw = seedOf.get(t.path);
    const { kept } = t as Wide;
    const form = t.path in withCells && !partly.has(t.path) ? "value" : t.value.kind === "literal" ? "seed" : t.form?.css === "resolved" ? "value" : "expression";
    tokenData[t.path] = { ...(raw && { seed: raw }), form, dep: [...((t.path === `${scale?.path}.px` ? scale!.dep : t.dep) ?? [])], ...(scale && { scale: scale.path }), ...(kept && { kept }) };
  }

  const used = new Set<string>();
  const use = (n: string): unknown => used.add(n);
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
