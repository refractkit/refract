// The scale generator's data (A0002.9, step 72 section 2.2): core ships the curves (ADR 0008 d3), so the node lives here
// and each scale slot takes it through its `token()` options (`keys({ scale: "length" | "other" })`).
//   scale: number | "<named ratio>" | { [step]: number } | { curve?, ratio?, steps?, anchor?, factors?, precision?, at? }
// An object with any parameter key is the parameter form; any other object is a factor map (Q274). What the curves
// produce is M1.T3.S7's; that `anchor` is in the default steps, and that a mode entry's partial form completes into a
// full one (Q356), are the model's.
import { CORE_GENERATORS } from "../core-registry.js";
import { DEFAULT_SCALE_STEPS, PIN_LENGTH, pinProblem, refuseRatioOver, SCALE_PARAMS, SCALE_RATIOS } from "../generators/scale.js";
import { arr, choice, nil, str, def, generates, isPlain, nearest, num, obj, oneOf, opt, rec } from "../schema/builder.js";
import type { DefNode, GeneratedNames, GeneratorFrom, IssueText, RefineIssue } from "../schema/builder.js";
import { name, RESERVED } from "./names.js";

export { DEFAULT_SCALE_STEPS, SCALE_RATIOS };
const RATIO_NAMES = Object.keys(SCALE_RATIOS) as (keyof typeof SCALE_RATIOS)[];
const PARAMS = SCALE_PARAMS;

const ratioName = oneOf(RATIO_NAMES, {
  msg: (v): IssueText => {
    const near = typeof v === "string" ? nearest(v, RATIO_NAMES) : undefined;
    return { problem: `${JSON.stringify(v)} is not a named ratio`, fix: near ? `did you mean "${near}"?` : `use a number above 1, or one of: ${RATIO_NAMES.join(", ")}` };
  },
});
/** A ratio: a number above 1 or a named ratio (the scale's, and a fluid large end's). */
export const ratio = def("ScaleRatio", () => choice([[{ type: "number" }, num({ gt: 1 })], [{ type: "string" }, ratioName]], { expect: "a number above 1 or a named ratio" }));
const step = name({ reserved: [RESERVED.step, RESERVED.scaleStep, RESERVED.scaleAt] });
const steps = def("ScaleSteps", () =>
  arr(step, {
    minItems: { n: 1, msg: { problem: "an empty steps list", fix: "name the steps (steps: [\"sm\", \"md\", \"lg\"]), or remove steps for the default six", code: "shape.empty" } },
    unique: (v) => ({ problem: `the step ${JSON.stringify(v)} is listed twice`, fix: "name each step once" }),
  }),
);
const factors = def("ScaleFactors", () =>
  rec(step, num({ min: 0 }), {
    kebabUnique: true,
    what: "a map of steps to factors",
    refuseShorthand: refuseRatioOver,
    minProps: { n: 1, msg: { problem: "an empty factor map", fix: "write at least one step (scale: { sm: 2, md: 4 })", code: "shape.empty" } },
  }),
);

const other = (curve: string, keys: string): IssueText => ({ problem: `curve ${JSON.stringify(curve)} takes no ${keys}`, fix: `use curve: ${JSON.stringify(curve === "modular" ? "multiples" : "modular")}, or remove ${keys}` });
/** How a kind that is not a length rounds its scale steps: the kind says (`KindSpec.rounding`); `id` names the type (`OpacityScale`). */
export interface Rounding {
  id: string;
  text: string;
  /** The step the kind's scale steps round to (a whole ms: 1; an opacity: 0.01; an integer: 1), read by core's scale generators. */
  step: number;
}

const precisionDenied = (r?: Rounding): IssueText => ({
  problem: "precision is for length scales; this kind rounds by its own rule",
  fix: r ? `remove precision (${r.text})` : "remove precision",
});

const pinLength = def("ScalePinLength", () =>
  str({
    pattern: PIN_LENGTH,
    what: "a pin",
    tsType: "`${number}px` | `${number}rem` | `${number}em`",
    patternMsg: pinProblem,
  }),
);
/** `at`: step → the literal the step is pinned to (a number of px, or a px/rem/em length; any other kind, a number), or `null` to take a parent's pin away. No reference, no function (Q1175, Q1187, Q1188). */
const pins = (length: boolean, r?: Rounding): DefNode =>
  def(length ? "LengthScalePins" : `${r?.id ?? ""}ScalePins`, () =>
    rec(
      step,
      choice([[{ type: "null" }, nil()], [{ type: "number" }, num({})], ...(length ? ([[{ type: "string" }, pinLength]] as const) : [])], { expect: length ? "a number of px, a px/rem/em length, or null" : "a number, or null" }),
      { what: "a map of steps to values" },
    ),
  );

const params = (length: boolean, r?: Rounding): DefNode =>
  def(length ? "LengthScaleParams" : `${r?.id ?? ""}ScaleParams`, () =>
    obj(
      {
        curve: opt(oneOf(Object.keys(CORE_GENERATORS).filter((k) => CORE_GENERATORS[k as keyof typeof CORE_GENERATORS].for === "scale") as ["modular", "multiples"])),
        ratio: opt(ratio),
        steps: opt(steps),
        anchor: opt(step),
        factors: opt(factors),
        at: opt(pins(length, r)),
        ...(length && { precision: opt(num({ int: true, min: 0, max: 4, rangeMsg: (v) => ({ problem: `precision ${v} is outside 0–4`, fix: "use a whole number from 0 to 4 (decimal places of the px value)" }) })) }),
      },
      {
        what: "a scale",
        shorthand: "ratio",
        refuseShorthand: refuseRatioOver,
        where: length ? `a scale (keys: ${PARAMS.join(", ")})` : `a scale (keys: ${PARAMS.filter((k) => k !== "precision").join(", ")})`,
        // steps written beside the parameters (`{ sm: 2, md: 4, at: {…} }`): one message, with the form that works
        unknownOnce: (keys, v): IssueText | undefined =>
          keys.every((k) => typeof v[k] === "number")
            ? { problem: `${keys.map((k) => JSON.stringify(k)).join(", ")} written beside a scale's parameters`, fix: `move the steps under \`factors\`: { factors: { ${keys.map((k) => `${k}: ${String(v[k])}`).join(", ")} }, … }` }
            : undefined,
        // `{ at }` (or `{ precision }`) over a parent's factor map keeps the parent's curve and factors
        liftFrom: (parent, child) => (Object.keys(child).every((k) => k === "at" || k === "precision") && !PARAMS.some((k) => k in parent) ? { factors: parent } : undefined),
        ...(!length && { deny: { precision: precisionDenied(r) } }),
        refine: {
          reads: ["curve", "ratio", "steps", "anchor", "factors"],
          rule(v) {
          const modular = ["ratio", "steps", "anchor"].filter((k) => v[k] !== undefined);
          const out: RefineIssue[] = [];
          if (v["curve"] === "modular" && v["factors"] !== undefined) out.push({ path: ["factors"], text: other("modular", "factors") });
          if (v["curve"] === "multiples") for (const k of modular) out.push({ path: [k], text: other("multiples", k) });
          if (v["curve"] === undefined && v["factors"] !== undefined && modular.length > 0)
            out.push({ path: ["factors"], text: { problem: `factors (the multiples curve) and ${modular.join(", ")} (the modular curve) are both written`, fix: "keep one curve's keys: factors, or ratio with steps and anchor" } });
          const list = v["steps"] as readonly string[] | undefined;
          if (list && typeof v["anchor"] === "string" && !list.includes(v["anchor"])) out.push({ path: ["anchor"], text: { problem: `the anchor ${JSON.stringify(v["anchor"])} is not in steps`, fix: `write one of: ${list.join(", ")}` } });
          return out;
          },
        },
      },
    ),
  );

/**
 * The step names a scale makes: a ratio or named ratio makes the default six; a parameter object its `steps` (modular, default six) or the
 * `factors` keys (multiples); any other object is the factor map (A0002.9).
 */
function scaleNames(d: unknown, from: GeneratorFrom): GeneratedNames {
  const steps = ((): string[] => {
    if (!isPlain(d)) return [...DEFAULT_SCALE_STEPS];
    if (!PARAMS.some((k) => k in d)) return Object.keys(d);
    if (d["curve"] === "multiples" || (d["curve"] === undefined && isPlain(d["factors"]))) return isPlain(d["factors"]) ? Object.keys(d["factors"]) : [];
    return Array.isArray(d["steps"]) ? d["steps"].map(String) : [...DEFAULT_SCALE_STEPS];
  })();
  return { paths: steps.map((s) => `${from.path}.${s}`) };
}

const nodes = new Map<string, DefNode>();
/**
 * The scale node of a slot: one per kind of slot, made once, so slots of a kind share the type names (`LengthScale`,
 * `Scale`, `OpacityScale`). Only `length` takes `precision`; another kind's `rounding` words go in its message.
 * `fluid`, `unit` and the rest of a slot's keys are the slot's own.
 */
export const scale = (length: boolean, rounding?: Rounding): DefNode => {
  const id = length ? "length" : (rounding?.id ?? "");
  let n = nodes.get(id);
  if (!n) {
    const p = params(length, length ? undefined : rounding);
    n = generates({ names: scaleNames, hint: "scale: 1.25" }, def(length ? "LengthScale" : `${id}Scale`, () =>
      choice(
        [
          [{ type: "number" }, num({ gt: 1 })],
          [{ type: "string" }, ratioName],
          [{ has: PARAMS }, p],
          [{ type: "object" }, factors],
        ],
        { expect: "a ratio above 1, a named ratio, a factor map or a scale with curve, ratio, steps, anchor, factors or at" },
      ),
    ));
    nodes.set(id, n);
  }
  return n;
};
