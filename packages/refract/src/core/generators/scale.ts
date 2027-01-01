// Core's scale generators (ADR 0008 decision 3 "generators", ADR 0002 decision 9, spec 72 section 2.2; M1.T3.S7): `modular` and `multiples`, shared by every domain that has a scaled slot.
// A generator returns each step as a DERIVATION of the seed through registered functions (`multiply`, `pow`, `round`), never a value: a mode, a child theme or `retheme` that changes
// the seed re-derives it, and a step is evaluated by the one evaluator (`functions/evaluate.ts`), so core's two generators and a subsystem's own go through the same maths.
//   scale: number | "<named ratio>" | { [step]: factor } | { curve?, ratio?, steps?, anchor?, factors?, precision?, at? }
// A leaf module (types only come in), so `core-registry.ts` and the scale grammar can both read it. The shape of `scale` was checked before this runs.
import { message } from "../messages/make.js";
import type { Expr, Override, Token } from "../model/types.js";
import type { FnValue, GeneratorSeed, HookContext } from "../subsystem.js";
import { isObj } from "../is-obj.js";
import { fluidForm, mergeFluid } from "./fluid.js";
import type { FluidForm } from "./fluid.js";
import { ratioOf } from "./scale-ratios.js";

export { ratioOf, SCALE_RATIOS } from "./scale-ratios.js";

/** The steps a scale shorthand (`scale: 1.25`, `scale: "major-third"`, or a modular scale with no `steps`) makes. */
export const DEFAULT_SCALE_STEPS = ["xs", "sm", "md", "lg", "xl", "2xl"] as const;
/** The parameter names of the full form: an object holding any of them is the full form, any other object is a factor map. */
export const SCALE_PARAMS = ["curve", "ratio", "steps", "anchor", "factors", "precision", "at"] as const;
/** The decimal places of a length scale's px value, by curve (spec 72 section 2.2, P7: 0.1's four places for factors, so `1.1 × 3` is `3.3`). */
const DEFAULT_PRECISION = { modular: 0, multiples: 4 } as const;

type Plain = Record<string, unknown>;
const hasParams = (d: Plain): boolean => SCALE_PARAMS.some((k) => k in d);

/** A scale's full form: what every authored form (and a mode entry merged over its parent's) completes to. */
export interface ScaleForm {
  readonly curve: "modular" | "multiples";
  readonly ratio?: number;
  readonly steps?: readonly string[];
  readonly anchor?: string;
  readonly factors?: Readonly<Record<string, number>>;
  /** Written; the default (by curve) applies when absent. */
  readonly precision?: number;
  /** The pins as written: a step → its literal (a number, or a length string); a pinned step is that value in every cell that holds the pin, whatever the seed and the ratio. */
  readonly at?: Readonly<Record<string, number | string>>;
}
/** The pins as written: a step set to `null` is unpinned (a mode entry or a child that takes a parent's pin away). */
type AtWritten = Readonly<Record<string, number | string | null>>;
/** A form with its pins but the steps set to `null`; a scale whose every pin is taken away has none, as one written without `at`. */
const withPins = ({ at: _written, ...form }: ScaleForm, at: AtWritten = {}): ScaleForm => {
  const live = Object.entries(at).filter((e): e is [string, number | string] => e[1] !== null);
  return live.length > 0 ? { ...form, at: Object.fromEntries(live) } : form;
};

function fields(d: Plain, curve: ScaleForm["curve"]): ScaleForm {
  const ratio = ratioOf(d["ratio"]);
  return {
    curve,
    ...(ratio !== undefined && { ratio }),
    ...(Array.isArray(d["steps"]) && { steps: d["steps"].map(String) }),
    ...(typeof d["anchor"] === "string" && { anchor: d["anchor"] }),
    ...(isObj(d["factors"]) && { factors: { ...(d["factors"] as Record<string, number>) } }),
    ...(typeof d["precision"] === "number" && { precision: d["precision"] }),
    ...(isObj(d["at"]) && { at: { ...(d["at"] as Record<string, number | string>) } }),
  };
}

/** The full form of a scale's data, in every authored form; undefined when the data is none of them (the shape check says why). The one place the curve is inferred. */
export function scaleForm(data: unknown): ScaleForm | undefined {
  if (typeof data === "number" || typeof data === "string") {
    const ratio = ratioOf(data);
    return ratio === undefined ? undefined : { curve: "modular", ratio };
  }
  if (!isObj(data)) return undefined;
  if (!hasParams(data)) return { curve: "multiples", factors: { ...(data as Record<string, number>) } };
  const f = fields(data, data["curve"] === "multiples" || data["curve"] === "modular" ? data["curve"] : "factors" in data ? "multiples" : "modular"); // a `null` pin has nothing to take away on its own
  return withPins(f, f.at);
}

/**
 * A ratio written over a scale of factors, in a mode entry, a child theme or a brand (one rule, one code): a factor map has no ratio, and replacing the map would drop its steps.
 * `IssueText`-shaped, so the grammar's merge option and the mode-entry merge say the same thing.
 */
export const RATIO_OVER_FACTORS = {
  problem: "a ratio is written over a scale of factors, and a factor map has no ratio: the steps would be dropped",
  fix: 'write the full form, scale: { curve: "modular", ratio: …, steps: […] } to change the curve, or { factors: {…} } to change the factors',
  code: "merge.ratio-over-factors",
} as const;
/** What a bare ratio over the parent's scale gets: the refusal when the parent has no ratio to set (a factor map or the multiples form), else undefined. */
export const refuseRatioOver = (parent: unknown): typeof RATIO_OVER_FACTORS | undefined => (scaleForm(parent)?.curve === "multiples" ? RATIO_OVER_FACTORS : undefined);

/**
 * A scale written in a mode entry, merged into the parent's full form: a name or a number sets `ratio`; an object sets the fields it names;
 * `steps` is replaced whole only when given; a factor map changes the factors. A ratio over a parent's factor map is `RATIO_OVER_FACTORS`.
 */
export function mergeScale(parent: ScaleForm, data: unknown): ScaleForm | typeof RATIO_OVER_FACTORS {
  if (!isObj(data)) return refuseRatioOver(parent) ? RATIO_OVER_FACTORS : { ...parent, ...scaleForm(data) };
  if (!hasParams(data)) {
    // a factor map: step by step over a multiples parent's factors, or the whole of a new multiples scale
    if (parent.curve === "multiples") return { ...parent, factors: { ...parent.factors, ...(data as Record<string, number>) } };
    return { curve: "multiples", factors: { ...(data as Record<string, number>) }, ...(parent.precision !== undefined && { precision: parent.precision }), ...(parent.at !== undefined && { at: parent.at }) };
  }
  const curve = data["curve"] === "multiples" || data["curve"] === "modular" ? data["curve"] : "factors" in data ? "multiples" : parent.curve;
  const child = fields(data, curve);
  // the pins merge step by step over the parent's, in either case
  const at = { ...parent.at, ...child.at };
  if (curve === parent.curve) return withPins({ ...parent, ...child }, at);
  // the curve changes: the parent's own parameters of the other curve go, the shared `precision` and the pins stay
  return withPins({ ...child, ...(child.precision === undefined && parent.precision !== undefined && { precision: parent.precision }) }, at);
}

/** One step of a scale: a modular step's exponent (the ratio's power) or a multiples step's factor. */
export interface ScaleStep {
  readonly name: string;
  readonly exponent?: number;
  readonly factor?: number;
}

/** The steps of a full form, in order; or the problem and fix of why it has none. */
export function scaleSteps(form: ScaleForm): readonly ScaleStep[] | { readonly problem: string; readonly fix: string } {
  if (form.curve === "multiples") return Object.entries(form.factors ?? {}).map(([name, factor]) => ({ name, factor }));
  if (form.ratio === undefined) return { problem: "a modular scale needs a ratio", fix: 'write scale: "major-third" (or a number above 1), or a ratio in the full form' };
  const steps = form.steps ?? DEFAULT_SCALE_STEPS;
  const anchor = form.anchor ?? "md";
  const at = steps.indexOf(anchor);
  if (at < 0) return { problem: form.anchor === undefined ? `the steps ${steps.join(", ")} have no "md", the default anchor` : `the anchor ${JSON.stringify(anchor)} is not in steps`, fix: `write anchor: one of ${steps.join(", ")}` };
  return steps.map((name, i) => ({ name, exponent: i - at }));
}

// ---- expressions (the model's own derive nodes; the evaluator resolves them)

const lit = (value: number): Expr => ({ kind: "literal", value: { kind: "number", value } });
const ref = (path: string): Expr => ({ kind: "ref", path });
const derive = (fn: string, ...args: Expr[]): Expr => ({ kind: "derive", fn, args });

interface StepParts {
  /** What the step grows from: the seed, a live scale's unitless px, or a large end's own base. */
  readonly source: Expr;
  readonly live: boolean;
  /** The ratio token a live modular step reads. */
  readonly ratioPath: string;
  readonly ratio: number | undefined;
  /** The rounding step (px of a length, units of a number); undefined: no rounding. */
  readonly round: number | undefined;
}

/**
 * One step as a derivation of the seed: `multiply(seed, pow(ratio, n))` (a plain scale holds the ratio as a literal, a live one reads the ratio token) or `multiply(seed, factor)`,
 * then `round(…, step)` when the scale rounds. A live rounded step reads the unitless px seed, so its value is a bare number of px: the model keeps px numbers, and the printer adds
 * the conversion from the slot's unit (`/ 16 * 1rem` for a rem slot); no conversion node is made here.
 */
function stepExpression(step: ScaleStep, p: StepParts): Expr {
  const factor = step.exponent === undefined ? lit(step.factor ?? 1) : derive("pow", p.live ? ref(p.ratioPath) : lit(p.ratio ?? 1), lit(step.exponent));
  const e = derive("multiply", p.source, factor);
  return p.round === undefined ? e : derive("round", e, lit(p.round));
}

const places = (n: number): number => +Math.pow(10, -n).toFixed(n);

/** The px of a seed's literal value (a rem length is converted by `rootSize`), or undefined. */
function pxOf(value: Expr, rootSize: number): number | undefined {
  if (value.kind !== "literal" || value.value.kind !== "length") return undefined;
  const v = value.value as { value: number; unit: string };
  return v.unit === "px" ? v.value : v.unit === "rem" ? v.value * rootSize : undefined;
}
/** A scale grows from a number, or a reference to one: a string seed (`"10em"`, `"0.2s"`) has no number to multiply. */
const stringSeed = (value: Expr): boolean => value.kind === "literal" && ((value.value.kind === "length" && (value.value as { from?: string }).from === "string") || !["length", "number"].includes(value.value.kind));
const asFn = (value: Expr): FnValue | undefined => (value.kind === "literal" ? { kind: value.value.kind, value: (value.value as { value: unknown }).value, ...((value.value as { unit?: string }).unit !== undefined && { unit: (value.value as { unit?: string }).unit }) } : undefined);
const same = (a: Expr, b: Expr): boolean => JSON.stringify(a) === JSON.stringify(b);

/** The entries a generated token needs: those with another value than the base's, and those with the base's value over one of them (it holds too, and has fewer modes or other widths). */
function needed(list: readonly Override[], base: Expr): Override[] {
  const others = list.filter((o) => !same(o.value, base));
  const modes = (o: Override): [string, unknown][] => Object.entries(o.condition.mode ?? {});
  return list.filter((o) => others.includes(o) || others.some((x) => modes(x).every(([m, v]) => o.condition.mode?.[m] === v)));
}

/** A pin's length string: a number with `px`, `rem` or `em` (no function, no keyword, no other unit: a pin is a value). */
export const PIN_LENGTH = /^[+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)(?:px|rem|em)$/;
/** The refusal of a pin that is no number and no such length. */
export const pinProblem = (v: unknown): { readonly problem: string; readonly fix: string } => ({ problem: `${JSON.stringify(v)} is not a length a step can be pinned to: a pin is a number of px or a px/rem/em length`, fix: 'write a number of px (20), or a length in px, rem or em ("1.25rem")' });
/**
 * A pin's literal as the token's own kind holds it (`base` takes the same): a number is px in a length slot (em in an `em` one) and a plain number elsewhere; a length string is a
 * length in its unit. No reference and no function: a pin is a value.
 */
function pinLiteral(token: Token, v: unknown): Expr | { readonly problem: string; readonly fix: string } {
  if (typeof v === "number" && Number.isFinite(v)) return { kind: "literal", value: token.kind === "length" ? { kind: "length", value: v, unit: token.unit === "em" ? "em" : "px" } : { kind: "number", value: v } };
  const m = token.kind === "length" && typeof v === "string" && PIN_LENGTH.test(v.trim()) ? /^(.*?)(px|rem|em)$/.exec(v.trim()) : null;
  return m ? { kind: "literal", value: { kind: "length", value: Number(m[1]), unit: m[2] as "px" | "rem" | "em", from: "string" } } : pinProblem(v);
}

/** One place a scale holds: the token's own, or a mode entry's (the entry's seed value and the scale it writes merged over the token's). */
interface Cell {
  readonly override?: Override;
  readonly form: ScaleForm;
  readonly fluid?: FluidForm;
  readonly source: string;
}

/**
 * Expands a seed's `scale` (the `modular` and `multiples` generators). The steps are tokens `<seed>.<step>`; a live scale adds the child tokens `<seed>.ratio` (modular) and `<seed>.px`
 * (a rounded length) that its steps read. A mode entry's own `scale` (`token.overrides[i].generators`) is merged into the full form and gives a step a value for that condition when the
 * derivation differs; a mode that only changes the seed's `base` needs none, the step reads the seed. Every cell's steps are checked by the kind (an opacity stays in 0 to 1).
 */
export function expandScale(data: unknown, seed: string, context: HookContext, from: GeneratorSeed): readonly Token[] {
  const token = from.token;
  const where = token.generators?.find((g) => g.key === "scale")?.source ?? `${seed}.scale`;
  const report = (path: string, problem: string, fix: string, code: "build.generator-invalid" | "build.token-mode-adds" | "merge.ratio-over-factors" = "build.generator-invalid"): void => context.report(message(code, path, problem, fix));
  const form = scaleForm(data);
  if (!form) return [];
  if (stringSeed(token.value)) {
    report(where, `a scale grows from a number, and the base of ${seed} is text`, "write the base as a number (base: 200), or a reference to a number token");
    return [];
  }
  const steps = scaleSteps(form);
  if ("problem" in steps) {
    report(where, steps.problem, steps.fix);
    return [];
  }
  const length = token.kind === "length";
  const live = token.live === true;
  const roundOf = (f: ScaleForm): number | undefined => (length ? places(f.precision ?? DEFAULT_PRECISION[f.curve]) : from.roundTo);
  /** A live multiples scale rounds only when `precision` is written, a modular one always, a number kind by its own rule. */
  const roundFor = (f: ScaleForm): number | undefined => (live && length && f.curve === "multiples" && f.precision === undefined ? undefined : roundOf(f));
  const names = new Set(steps.map((s) => s.name));

  /** The completed `fluid` of a place, or nothing where it has none or is wrong (reported where it is written). */
  const fluidOf = (written: unknown, f: ScaleForm, source: string): FluidForm | undefined => {
    if (!isObj(written)) return undefined;
    const made = fluidForm(written, context);
    const bad = "problem" in made ? made : made.ratio !== undefined && f.curve === "multiples" ? { problem: "fluid sets a ratio, and this scale is made of factors, which both ends share", fix: "set base, the large end's seed, and remove ratio" } : undefined;
    if (bad) return void report(source, bad.problem, bad.fix);
    return made as FluidForm;
  };
  const grows = token.generators?.find((g) => g.key === "fluid");
  const fluid = fluidOf(grows?.data, form, grows?.source ?? where);
  if (fluid?.defaulted[0]) context.report(message("value.fluid-range", grows!.source, `the range of ${seed} is the theme's breakpoints where it names none: ${fluid.defaulted.join(", ")}; a breakpoint added before or after them moves it`, "write from and to to fix the range"));

  /** The `at` an author wrote, checked: a step the scale has, a literal of the token's kind. Reported once, where it is written (a cell's merged `at` is read quietly). */
  const checkAt = (written: unknown, source: string): void => {
    if (!isObj(written)) return;
    for (const [step, v] of Object.entries(written)) {
      if (!names.has(step)) {
        report(`${source}.at`, `${JSON.stringify(step)} is not a step of ${seed}.scale, and a pin adds none (steps: ${[...names].join(", ")})`, `pin one of ${[...names].join(", ")}`);
        continue;
      }
      if (v === null) continue;
      const p = pinLiteral(token, v);
      if ("problem" in p) report(`${source}.at.${step}`, p.problem, p.fix);
    }
  };
  /** The valid pins of a form, step → literal. */
  const pinsOf = (f: ScaleForm): Map<string, Expr> => {
    const out = new Map<string, Expr>();
    for (const [step, v] of Object.entries(f.at ?? {})) {
      const p = pinLiteral(token, v);
      if (names.has(step) && !("problem" in p)) out.set(step, p);
    }
    return out;
  };
  checkAt(isObj(data) ? data["at"] : undefined, where);

  const cells: Cell[] = [];
  for (const o of token.overrides) {
    const u = o.generators?.find((g) => g.key === "scale");
    const m = u ? mergeScale(form, u.data) : form;
    if ("problem" in m) {
      report(u!.source, m.problem, m.fix, m.code);
      continue;
    }
    checkAt(u !== undefined && isObj(u.data) ? u.data["at"] : undefined, u?.source ?? o.source);
    const more = scaleSteps(m);
    if ("problem" in more) {
      report(u!.source, more.problem, more.fix);
      continue;
    }
    for (const s of more) if (!names.has(s.name)) report(u!.source, `${JSON.stringify(s.name)} is a step the entry adds, and a mode never adds a token`, `write ${seed}.scale with ${JSON.stringify(s.name)} first, then its value for this mode`, "build.token-mode-adds");
    // a width entry takes the place of the clamp: its steps are plain
    const fu = o.generators?.find((g) => g.key === "fluid");
    if (fu?.data === null && !grows) context.report(message("merge.null-missing", fu.source, `fluid: null removes an inherited fluid, and ${seed} has none`, "remove it"));
    const written = o.condition.at ?? o.condition.container ? undefined : fu ? mergeFluid(grows?.data, fu.data) : grows?.data;
    const f = written === undefined ? undefined : fu || !fluid ? fluidOf(written, m, fu?.source ?? o.source) : fluid;
    cells.push({ override: o, form: m, source: u?.source ?? fu?.source ?? o.source, ...(f && { fluid: f }) });
  }

  const ratioPath = `${seed}.ratio`;
  const pxPath = `${seed}.px`;
  const all = [form, ...cells.map((c) => c.form)];
  const fluids = [fluid, ...cells.map((c) => c.fluid)];
  const withPx = live && length && (all.some((f) => roundFor(f) !== undefined) || fluids.some(Boolean));
  const parts = (f: ScaleForm, bare = false): StepParts => ({ source: ref(withPx && (bare || roundFor(f) !== undefined) ? pxPath : seed), live, ratioPath, ratio: f.ratio, round: roundFor(f) });
  /** In a live tree the large end's own fields are tokens, where some place writes them; elsewhere a field left out is the small end's. */
  const endPath = (key: "base" | "ratio"): string | undefined => (live && fluids.some((f) => f?.[key] !== undefined) ? `${seed}.fluid.${key}` : undefined);
  const [endBase, endRatio] = [endPath("base"), endPath("ratio")];
  /** A step at a place: the plain one, or the line between its two ends. */
  const stepAt = (s: ScaleStep, f: ScaleForm, grow: FluidForm | undefined): Expr => {
    const small = parts(f, grow !== undefined);
    if (!grow) return stepExpression(s, small);
    const source = endBase !== undefined ? ref(endBase) : grow.base !== undefined ? ({ kind: "literal", value: { kind: "length", value: grow.base, unit: "px" } } as const) : small.source;
    return { kind: "fluid", small: stepExpression(s, small), large: stepExpression(s, { ...small, source, ratioPath: endRatio ?? ratioPath, ratio: grow.ratio ?? f.ratio }), ...grow.range };
  };
  const made: Token[] = [];
  const seedPx = pxOf(token.value, context.rootSize);
  if (live && form.curve === "modular") {
    made.push({
      path: ratioPath,
      kind: "number",
      value: lit(form.ratio!),
      overrides: needed(cells.filter((c) => c.override?.generators?.some((g) => g.key === "scale") && c.form.ratio !== undefined).map((c) => ({ condition: c.override!.condition, value: lit(c.form.ratio!), source: c.source })), lit(form.ratio!)),
      live: true,
      source: where,
      rawPath: where,
    });
  }
  if (withPx) {
    // the seed's px as a number; a reference (or any non-literal) seed has no number at build, so px is a derivation of it, and the printer reads its px (Q662)
    const readsSeed = derive("multiply", ref(seed), lit(1));
    const overrides = token.overrides.map((o) => {
      const v = pxOf(o.value, context.rootSize);
      return { condition: o.condition, value: v !== undefined ? lit(v) : readsSeed, source: o.source };
    });
    made.push({ path: pxPath, kind: "number", value: seedPx !== undefined ? lit(seedPx) : readsSeed, overrides: needed(overrides, seedPx !== undefined ? lit(seedPx) : readsSeed), live: true, source: where, rawPath: where });
  }

  for (const [key, path, own] of [["base", endBase, pxPath], ["ratio", endRatio, ratioPath]] as const) {
    if (path === undefined) continue;
    const valueIn = (f: FluidForm | undefined): Expr => (f?.[key] !== undefined ? lit(f[key]!) : ref(own));
    made.push({ path, kind: "number", value: valueIn(fluid), overrides: needed(cells.filter((c) => c.fluid).map((c) => ({ condition: c.override!.condition, value: valueIn(c.fluid), source: c.source })), valueIn(fluid)), live: true, source: grows?.source ?? where, rawPath: path});
  }

  /** The kind's check of a step in one cell, through the evaluator: the problem text, or undefined. */
  const problemOf = (step: ScaleStep, whole: Expr, f: ScaleForm, seedValue: Expr): { text: string; problem: string; fix: string; value: unknown } | undefined => {
    const expr = whole.kind === "fluid" ? whole.small : whole;
    const sv = asFn(seedValue);
    if (!sv || !from.check) return undefined;
    const values: Record<string, FnValue> = { [seed]: sv };
    if (live) values[ratioPath] = { kind: "number", value: f.ratio };
    const px = pxOf(seedValue, context.rootSize);
    if (px !== undefined) values[pxPath] = { kind: "number", value: px };
    const r = from.evaluate(expr, values);
    if (!r) return undefined;
    const bad = from.check({ kind: r.kind, value: r.value, ...(r.unit !== undefined && { unit: r.unit }) });
    return bad ? { text: `the step ${step.name} is ${r.value} (${bad.problem})`, problem: bad.problem, fix: bad.fix, value: r.value } : undefined;
  };

  const basePins = pinsOf(form);
  for (const s of steps) {
    const value = basePins.get(s.name) ?? stepAt(s, form, fluid);
    const own = problemOf(s, value, form, token.value);
    if (own) {
      if (basePins.has(s.name)) report(`${where}.at.${s.name}`, `the pin of ${s.name} is ${own.value}: ${own.problem}`, own.fix);
      else report(where, own.text, `lower the factor of ${s.name}, or change the seed ${seed}`);
      continue;
    }
    const overrides: Override[] = [];
    for (const c of cells) {
      const pin = pinsOf(c.form).get(s.name);
      // a pin is read before the cell's own steps: a cell that writes `factors` and `at` may name fewer steps than the base, and the pin still holds
      const cs = (scaleSteps(c.form) as readonly ScaleStep[]).find((x) => x.name === s.name) ?? (pin !== undefined ? s : undefined);
      if (!cs) continue;
      const e = pin ?? stepAt(cs, c.form, c.fluid);
      const bad = problemOf(cs, e, c.form, c.override!.value);
      if (bad) {
        const under = JSON.stringify(c.override!.condition.mode ?? c.override!.condition);
        // an inherited pin that held in the base holds here too: a bad pin is this entry's own
        if (pin === undefined) report(c.source, `${bad.text}, under ${under}`, `lower the factor of ${s.name} for this mode, or change its base`);
        else report(`${c.source}.at.${s.name}`, `the pin of ${s.name} is ${bad.value}: ${bad.problem}, under ${under}`, bad.fix);
        continue;
      }
      // a scale of the entry's own is said also where it gives the base's step: an entry with fewer modes may give another
      if (!same(e, value) || c.override!.generators?.some((g) => g.key === "scale" || g.key === "fluid")) overrides.push({ condition: c.override!.condition, value: e, source: c.source });
    }
    made.push({ path: `${seed}.${s.name}`, kind: token.kind, ...(token.unit !== undefined && token.kind === "length" && { unit: token.unit }), value, overrides: needed(overrides, value), ...(live && { live: true as const }), source: where, rawPath: where });
  }
  return made;
}
