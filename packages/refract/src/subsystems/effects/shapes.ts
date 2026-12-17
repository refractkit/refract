// The structured kinds of the effects domain (step 72 section 3): a shadow layer and a gradient. Shapes only: how a
// layer prints, P11's zero-spread rule and the reader checks are T3.S3's and the validation pass's.
import { blurField, colorField, fieldRow, layerList, lengthField, structuredString } from "../../core/grammar/index.js";
import type { LiteralResult, Source } from "../../core/grammar/index.js";
import type { KindSpec } from "../../core/subsystem.js";
import { arr, bool, def, num, obj, oneOf, opt, req } from "../../core/schema/index.js";
import type { Case, DefNode, IssueText, RefineIssue } from "../../core/schema/index.js";

const memo = <T>(make: (s: Source) => T): ((s: Source) => T) => {
  const m = new Map<Source, T>();
  return (s) => {
    let v = m.get(s);
    if (v === undefined) m.set(s, (v = make(s)));
    return v;
  };
};

const SHADOW_EXAMPLE = '{ offsetY: 1, blur: 2, color: ref("colors.ink") }';
const GRADIENT_EXAMPLE = '{ stops: [{ color: ref("colors.a") }, { color: ref("colors.b") }] }';

/** `{ offsetX?, offsetY, blur, spread?, color, inset? }`: atomic (a child theme replaces it whole). */
const shadowLayer = memo(
  (s): DefNode =>
    def(
      "ShadowLayer",
      () =>
        obj(
          {
            offsetX: opt(lengthField(s)),
            offsetY: req(lengthField(s), "a shadow layer has offsetY and blur (offsetY: 1, blur: 2)"),
            blur: req(blurField(s), "a shadow layer has offsetY and blur (offsetY: 1, blur: 2)"),
            spread: opt(lengthField(s)),
            color: req(colorField(s), 'a shadow layer has a colour: color: ref("colors.ink")'),
            inset: opt(bool()),
          },
          { what: "a shadow layer", where: "a shadow layer (keys: offsetX, offsetY, blur, spread, color, inset)" },
        ),
      { atomic: true },
    ),
);

/** A layer is recognised by its required `offsetY` or `blur`: those two are reserved names, the other fields stay free (`inset`). */
export const shadow = {
  structured: (s: Source): readonly Case[] => [[{ has: ["offsetY", "blur"] }, shadowLayer(s)]],
  literal: (s: Source): LiteralResult => {
    const text = structuredString(s, { kind: "shadow", none: true, write: `the layer object (${SHADOW_EXAMPLE})` });
    return { cases: [[{ type: "string" }, text], [{ type: "array" }, layerList(shadowLayer(s), "shadow layers", 'write "none"')]], text };
  },
  reserved: [fieldRow("shadow", ["offsetX", "offsetY", "blur", "spread", "color", "inset"], ["offsetY", "blur"], "offsetY, blur and color", SHADOW_EXAMPLE, "shadow layer")],
} satisfies KindSpec;

const stop = memo((s) =>
  obj(
    {
      color: req(colorField(s), 'a stop has a colour: color: ref("colors.a")'),
      position: opt(num({ min: 0, max: 1, rangeMsg: (v) => ({ problem: `the position ${v} is outside 0–1`, fix: "write a place from 0 (start) to 1 (end): position: 0.5", code: "shape.out-of-range" }) })),
    },
    { what: "a gradient stop", where: "a gradient stop (keys: color, position)" },
  ),
);

const AT_TWO: IssueText = { problem: "at is the centre [x, y] in percent: two numbers", fix: "write both: at: [50, 50]" };

/** The cross-key rules (runtime-only: the JSON Schema and the types can't branch on `type`). */
const gradientRules = (v: Record<string, unknown>): RefineIssue[] => {
  const out: RefineIssue[] = [];
  const type = (v["type"] as string | undefined) ?? "linear";
  if (v["shape"] !== undefined && type !== "radial") out.push({ path: ["shape"], text: { problem: `shape belongs to the radial type, this gradient is ${type}`, fix: 'add type: "radial", or remove shape' } });
  if (v["at"] !== undefined && type === "linear") out.push({ path: ["at"], text: { problem: "a linear gradient has no centre (its angle places it)", fix: 'add type: "radial" or "conic", or remove at' } });
  if (v["angle"] !== undefined && type === "radial") out.push({ path: ["angle"], text: { problem: "a radial gradient has no angle (its shape and centre place it)", fix: "remove angle, or use type: \"linear\" or \"conic\"" } });
  let last = -Infinity;
  ((v["stops"] as { position?: number }[] | undefined) ?? []).forEach((st, i) => {
    if (st.position === undefined) return;
    if (st.position < last) out.push({ path: ["stops", i, "position"], kind: "range", text: { problem: `the position ${st.position} is below the one before it (${last})`, fix: "list the stops in order, positions not decreasing" } });
    last = Math.max(last, st.position);
  });
  return out;
};

const gradientLayer = memo(
  (s): DefNode =>
    def(
      "Gradient",
      () =>
        obj(
          {
            type: opt(oneOf(["linear", "radial", "conic"] as const)),
            angle: opt(num()),
            shape: opt(oneOf(["circle", "ellipse"] as const)),
            at: opt(arr(num(), { minItems: { n: 2, msg: AT_TWO }, maxItems: { n: 2, msg: AT_TWO } })),
            stops: req(arr(stop(s), { minItems: { n: 2, msg: { problem: "a gradient has at least two stops", fix: "list two or more: stops: [{ color: … }, { color: … }]" } } }), "a gradient has stops (at least two)"),
          },
          { what: "a gradient", where: "a gradient (keys: type, angle, shape, at, stops)", refine: gradientRules },
        ),
      { atomic: true },
    ),
);

/** A gradient is recognised by its required `stops`. */
export const gradient = {
  structured: (s: Source): readonly Case[] => [[{ has: ["stops"] }, gradientLayer(s)]],
  literal: (s: Source): LiteralResult => {
    const text = structuredString(s, { kind: "gradient", none: true, write: `the gradient object (${GRADIENT_EXAMPLE})` });
    return { cases: [[{ type: "string" }, text], [{ type: "array" }, layerList(gradientLayer(s), "gradients", 'write "none"')]], text };
  },
  reserved: [fieldRow("gradient", ["type", "angle", "shape", "stops"], ["stops"], "stops", GRADIENT_EXAMPLE)],
} satisfies KindSpec;


