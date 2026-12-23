// A 0.1 token that is not a colour as 0.2's (step 216a): variants beside the base, a `modes` list as the table, `responsive` as `when` entries, a ramp (`ratio`, `step`) as `scale` data, and a font
// size's `algorithm` function as `scale` data where a curve reproduces it, otherwise as steps written out (Q1182). A structured token (a shadow, a container, a keyframe) is left to the copy.
import { clone, isObj } from "../path.js";
import { Acc, childForm, isRef, modeTable, plainValue, whenList } from "./values-shared.js";
import { FIX as UNMIGRATED_FIX, WHAT as UNMIGRATED_WHAT } from "./carry.js";
import type { Handled } from "./values-colour.js";
import type { Dict } from "../types.js";

/** The named ratios of 0.1's typography (and 0.2's `scale`). */
const RATIOS: Readonly<Record<string, number>> = { "minor-second": 1.067, "major-second": 1.125, "minor-third": 1.2, "major-third": 1.25, "perfect-fourth": 1.333, "augmented-fourth": 1.414, "perfect-fifth": 1.5, golden: 1.618 };
/** The step names of 0.1's scales when `steps` is not written. */
const DEFAULT_STEPS = ["xs", "sm", "md", "lg", "xl", "2xl", "3xl", "4xl"];
const KNOWN = ["base", "variants", "responsive", "modes", "ratio", "step", "steps", "precision", "baseFontSize", "algorithm"];

const ratioOf = (v: unknown): number | undefined => (typeof v === "number" ? v : typeof v === "string" ? RATIOS[v] : undefined);
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** A variant: a value, or `{ base }` and nothing else (a variant with more is a structure). */
function variantValue(v: unknown, own: { domain: string; name: string }): unknown {
  if (isObj(v) && !isRef(v)) return Object.keys(v).length === 1 && "base" in v ? plainValue(v["base"], own) : undefined;
  return plainValue(v, own);
}

interface Ladder {
  names: string[];
  /** The index of the step that is the base's own (exponent 0). */
  anchor: number;
}

/** 0.1's step ladder: a font size's names are anchored on `md`; any other ramp starts at its first name. Undefined for a `steps` list this does not read. */
function ladderOf(typo: boolean, steps: unknown): Ladder | undefined {
  const names = steps === undefined ? DEFAULT_STEPS : Array.isArray(steps) && steps.every((s) => typeof s === "string" || typeof s === "number") ? steps.map(String) : undefined;
  if (names === undefined || new Set(names).size !== names.length) return undefined;
  if (!typo) return { names, anchor: 0 };
  const anchor = names.indexOf("md");
  return anchor < 0 ? undefined : { names, anchor };
}

/** 0.2's modular scale for a ratio: the first of the two answers is the data, the second the `at` pins of the authored variants that sit on a step. */
function splitPins(names: readonly string[], kids: Dict): Dict {
  const at: Dict = {};
  for (const n of names) {
    if (n in kids && (typeof kids[n] === "number" || typeof kids[n] === "string")) {
      at[n] = kids[n];
      delete kids[n];
    }
  }
  return at;
}

/** The ramps whose 0.2 kind takes `precision` (a length ramp); the others round by their own rule and refuse it. */
const TAKES_PRECISION = ["typography.fontSize", "layout.spacing", "layout.gutters", "layout.sizes", "borders.radius", "effects.blur"];

/**
 * A modular curve that reproduces a function's steps (Q1182, Q1208): first one that reproduces every step exactly at 0.1's precision (the shortest ratio, written with that precision), else the shortest
 * ratio that reproduces every step to within 0.5 at whole numbers (precision 0). Undefined when there is none.
 */
function fitModular(seed: number, ladder: Ladder, values: Map<string, number>, precision: number): { ratio: number; precision: number } | undefined {
  const anchorName = ladder.names[ladder.anchor]!;
  if (!values.has(anchorName) || Math.abs(values.get(anchorName)! - seed) > 1e-9) return undefined;
  let top = 0;
  let den = 0;
  for (const [name, v] of values) {
    const e = ladder.names.indexOf(name) - ladder.anchor;
    if (v <= 0 || seed <= 0) return undefined;
    top += e * Math.log(v / seed);
    den += e * e;
  }
  if (den === 0) return undefined;
  const fit = Math.exp(top / den);
  const at = (ratio: number, p: number, name: string): number => Number((seed * Math.pow(ratio, ladder.names.indexOf(name) - ladder.anchor)).toFixed(p));
  for (const places of [2, 3, 4, 5, 6]) {
    const ratio = Number(fit.toFixed(places));
    let exact = true;
    for (const [name, v] of values) if (Math.abs(at(ratio, precision, name) - v) > 1e-9) exact = false;
    if (exact) return { ratio, precision };
  }
  for (const places of [2, 3, 4]) {
    const ratio = Number(fit.toFixed(places));
    let ok = true;
    for (const [name, v] of values) if (Math.abs(Math.round(seed * Math.pow(ratio, ladder.names.indexOf(name) - ladder.anchor)) - v) > 0.5) ok = false;
    if (ok) return { ratio, precision: 0 };
  }
  return undefined;
}

const RATIO_FIX = "0.2's aspect-ratio token is a ratio (\"16/9\") or a number; `auto` is a keyword of a part's aspectRatio: write css: { aspectRatio: \"auto\" } where the token was used, and drop the references to it";
/** 0.1 took `"1"` and `"auto"` as aspect ratios (CSS printed them as written). 0.2's token is a ratio (`16/9`) or a number: a numeric string is the number, `auto` has no token form and is listed. */
function ratioPre(v: Dict, acc: Acc, path: readonly string[]): { v: Dict; baseDropped: boolean } {
  const fix = (x: unknown, at: readonly string[]): unknown => {
    if (typeof x !== "string") return x;
    const t = x.trim();
    if (/^[0-9]*\.?[0-9]+$/.test(t) && Number(t) > 0) {
      acc.count("ratio");
      return Number(t);
    }
    if (t === "auto") {
      acc.items.push({ kind: "dropped", path: at, what: "0.1 took \"auto\" as an aspect ratio, and 0.2's aspectRatio token has no keyword form", fix: RATIO_FIX });
      return undefined;
    }
    return x;
  };
  const out: Dict = { ...v };
  let baseDropped = false;
  if (typeof v["base"] === "string") {
    const b = fix(v["base"], [...path, "base"]);
    if (b === undefined) {
      delete out["base"];
      baseDropped = true;
    } else out["base"] = b;
  }
  if (isObj(v["variants"])) {
    const vs: Dict = {};
    for (const [k, x] of Object.entries(v["variants"])) {
      const f = fix(x, [...path, "variants", k]);
      if (f !== undefined) vs[k] = f;
    }
    out["variants"] = vs;
  }
  return { v: out, baseDropped };
}

/** A 0.1 token (not a colour) as 0.2's, or undefined when it needs no rewrite or is a structure. */
export function plainToken(domain: string, name: string, v0: unknown, child = false): Handled | undefined {
  if (!isObj(v0) || isRef(v0)) return undefined;
  const own = { domain, name };
  const acc = new Acc();
  const ratioFix = domain === "layout" && name === "aspectRatio" ? ratioPre(v0, acc, [domain, name]) : undefined;
  const v = ratioFix?.v ?? v0;
  const base = ratioFix?.baseDropped === true ? undefined : plainValue(v["base"], own);
  if (base === undefined && ratioFix?.baseDropped !== true) {
    // a child's patch of a token's variants alone (no base): each variant is a child key of the token, and a null removes it
    if (v["base"] !== undefined || !isObj(v["variants"]) || Object.keys(v["variants"]).length === 0 || Object.keys(v).some((k) => k !== "variants")) return undefined;
    const only: Dict = {};
    for (const [k, x] of Object.entries(v["variants"])) {
      if (x === null) only[k] = null;
      else {
        const value = variantValue(x, own);
        if (value === undefined) return undefined;
        only[k] = value;
        acc.count("variant");
      }
    }
    return { value: only, left: [], acc };
  }
  const left = new Set<string>();
  const kids: Dict = {};
  const out: Dict = ratioFix?.baseDropped === true ? {} : { base };
  let changed = ratioFix !== undefined && (ratioFix.baseDropped || acc.items.length > 0 || acc.counts["ratio"] !== undefined);
  if (v["variants"] !== undefined && !isObj(v["variants"])) return undefined;
  const variants: Dict = isObj(v["variants"]) ? v["variants"] : {};
  for (const [k, x] of Object.entries(variants)) {
    if (x === null) {
      kids[k] = null;
      changed = true;
      continue;
    }
    const value = variantValue(x, own);
    if (value === undefined) return undefined;
    kids[k] = value;
    acc.count("variant");
    changed = true;
  }
  const extras: Dict = {};
  for (const [k, x] of Object.entries(v)) {
    if (KNOWN.includes(k)) continue;
    const value = plainValue(x, own);
    if (value === undefined || k in kids) return undefined;
    extras[k] = value;
  }
  Object.assign(kids, extras);

  // 0.1 forces a `none` of 0 onto spacing and gutters (an authored one is replaced)
  if (child) {
    // a child writes what its patch says: the parent already carries 0.1's forced `none` (Q1278)
  } else if (domain === "layout" && (name === "spacing" || name === "gutters") && !("none" in kids)) {
    kids["none"] = 0;
    acc.count("variant");
    changed = true;
  } else if (domain === "layout" && (name === "spacing" || name === "gutters") && kids["none"] !== 0) {
    kids["none"] = 0;
    changed = true;
  }

  // a ramp: `ratio` (geometric) or `step` (linear), and a font size's `algorithm`
  const typo = domain === "typography" && name === "fontSize";
  const ratio = ratioOf(v["ratio"]);
  const alg = v["algorithm"];
  let scale: Dict | undefined;
  const hasRamp = v["ratio"] !== undefined || v["step"] !== undefined;
  if (hasRamp || alg !== undefined) {
    const seed = typo && num(v["baseFontSize"]) ? v["baseFontSize"] : base;
    const precision = typo && num(v["precision"]) ? v["precision"] : 4;
    if (v["ratio"] !== undefined && v["step"] !== undefined) return undefined;
    if (v["ratio"] !== undefined) {
      const ladder = ladderOf(typo, v["steps"]);
      if (ratio === undefined || ladder === undefined || !num(seed) || !num(base)) return undefined;
      const names = ladder.names;
      if (typo && seed !== base) {
        // the steps are measured from a size other than the base: they are written out
        for (const [i, n] of names.entries()) if (!(n in kids)) kids[n] = Number((seed * Math.pow(ratio, i - ladder.anchor)).toFixed(precision));
        acc.items.push({ kind: "no-curve", path: [domain, name], what: "the steps are measured from baseFontSize, which is not the base, so the scale has no curve of its own", fix: "the steps are written out: set the base to the size the steps are measured from, and write the scale if you want one" });
      } else if (typeof alg === "function" && typo) {
        const values = new Map<string, number>();
        let prev: number | null = null;
        try {
          for (const [i, n] of names.entries()) {
            if (n in kids) {
              prev = typeof kids[n] === "number" ? kids[n] : null;
              continue;
            }
            const r = Number((alg as (b: number, k: string, s: number, p: number | null) => number)(seed, n, i - ladder.anchor, prev).toFixed(precision));
            if (!Number.isFinite(r)) throw new Error("not a number");
            values.set(n, r);
            prev = r;
          }
        } catch {
          acc.items.push({ kind: "unmigrated", path: [domain, name, "algorithm"], what: "this 0.1 function could not be run to read its steps", fix: "write the steps by hand, or a scale: { curve: \"modular\", ratio, steps, anchor }" });
          values.clear();
        }
        const fit = values.size > 0 ? fitModular(seed, ladder, values, precision) : undefined;
        if (fit !== undefined) {
          const at = splitPins(names, kids);
          scale = { curve: "modular", ratio: fit.ratio, steps: names, anchor: names[ladder.anchor], precision: fit.precision, ...(Object.keys(at).length > 0 && { at }) };
        } else if (values.size > 0) {
          for (const [n, r] of values) kids[n] = r;
          acc.items.push({ kind: "no-curve", path: [domain, name], what: "no modular curve reproduces this algorithm within half a pixel at every step", fix: `the ${values.size} steps are written out as numbers: keep them, or write a scale (ratio, steps, anchor) that is close enough` });
        }
        acc.count("algorithm");
      } else {
        const at = splitPins(names, kids);
        scale = { curve: "modular", ratio: v["ratio"], steps: names, anchor: names[ladder.anchor], ...(TAKES_PRECISION.includes(`${domain}.${name}`) && { precision }), ...(Object.keys(at).length > 0 && { at }) };
        acc.count("ramp");
      }
      changed = true;
    } else if (v["step"] !== undefined) {
      const mult = v["steps"];
      const step = v["step"];
      const names = mult === undefined ? DEFAULT_STEPS.map((n, i) => [n, i + 1] as const) : isObj(mult) && Object.values(mult).every(num) ? Object.entries(mult as Record<string, number>) : undefined;
      if (!num(step) || !num(base) || base <= 0 || names === undefined) return undefined;
      const factors: Record<string, number> = {};
      for (const [n, m] of names) factors[n] = Number(((step * m) / base).toFixed(8));
      const at = splitPins(names.map(([n]) => n), kids);
      scale = { curve: "multiples", factors, ...(Object.keys(at).length > 0 && { at }) };
      acc.count("ramp");
      changed = true;
    } else if (typeof alg === "function") {
      // an algorithm with no ratio is never run by 0.1
      changed = true;
    }
    if (typo && num(v["baseFontSize"]) && v["baseFontSize"] !== 16)
      acc.items.push({ kind: "unmigrated", path: [domain, name, "baseFontSize"], what: `the rem size ${v["baseFontSize"]} is a top-level setting in 0.2 (rootSize)`, fix: `write rootSize: ${v["baseFontSize"]} at the top of the theme` });
  } else if (v["steps"] !== undefined || v["precision"] !== undefined || v["baseFontSize"] !== undefined) {
    for (const k of ["steps", "precision", "baseFontSize"]) if (v[k] !== undefined) left.add(k);
  }

  // a mode's values and a breakpoint's values
  const valueOf = (x: unknown): unknown => plainValue(x, own);
  const modes = v["modes"] === undefined ? undefined : modeTable(v["modes"], valueOf, domain, name, acc, () => false);
  if (v["modes"] !== undefined && modes === undefined) left.add("modes");
  const whens = v["responsive"] === undefined ? undefined : whenList(v["responsive"], valueOf, domain, name, acc);
  if (v["responsive"] !== undefined && whens === undefined) left.add("responsive");
  for (const t of modes?.targeted.keys() ?? []) if (!(t in kids)) left.add("modes");
  for (const t of whens?.targeted.keys() ?? []) if (!(t in kids)) left.add("responsive");
  // a ramp inside `responsive` regenerated the whole named scale at the breakpoint (0.1's `scale.ts`, D6); 0.2's token has no scale per breakpoint, so the list is listed and not copied (a copy only fails the check)
  const rampList = Array.isArray(v["responsive"]) && v["responsive"].some((e) => isObj(e) && ["ratio", "step", "steps"].some((k) => k in e));
  if (rampList) {
    left.delete("responsive");
    changed = true;
    acc.items.push({ kind: "dropped", path: [domain, name, "responsive"], what: "a responsive entry with a ratio or step regenerated the whole named scale at its breakpoint in 0.1, and 0.2's token has no scale per breakpoint", fix: `write each step's value per breakpoint as a \`when\` entry on the step (${domain}.${name}.<step>: { base: 16, when: [{ if: { at: "md" }, value: 24 }] }), or use a fluid scale; the list is not written` });
  }
  const useModes = modes !== undefined && !left.has("modes");
  const useWhens = whens !== undefined && !left.has("responsive");
  if (useModes || useWhens) changed = true;
  if (!changed) return undefined;

  if (scale !== undefined) out["scale"] = scale;
  for (const [k, kid] of Object.entries(kids)) out[k] = childForm(kid, useModes ? modes!.targeted.get(k) : undefined, useWhens ? whens!.targeted.get(k) : undefined);
  if (useModes && Object.keys(modes!.table).length > 0) out["modes"] = modes!.table;
  if (useWhens && whens!.when.length > 0) out["when"] = whens!.when;
  for (const k of left) out[k] = clone(v[k]);
  for (const k of left) acc.items.push({ kind: "unmigrated", path: [domain, name, k], what: UNMIGRATED_WHAT, fix: UNMIGRATED_FIX });
  return { value: out, left: [...left], acc };
}
