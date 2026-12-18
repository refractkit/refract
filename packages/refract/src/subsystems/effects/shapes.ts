// The structured kinds of the effects domain (step 72 section 3): a shadow layer and a gradient. Shapes only: how a
// layer prints, P11's zero-spread rule and the reader checks are T3.S3's and the validation pass's.
import { blurField, colorField, fieldRow, layerList, lengthField, structuredString } from "../../core/grammar/index.js";
import type { LiteralResult, Source } from "../../core/grammar/index.js";
import { isZero, joined, joinOf, layersOf, lengthFieldProblem, lengthPart, literalOfField, problem, textPart } from "../../core/kinds-structured.js";
import type { JoinExpr, Part } from "../../core/kinds-structured.js";
import type { PrintSettings } from "../../core/kinds.js";
import type { KindProblem, KindSpec } from "../../core/subsystem.js";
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

const SHADOW_FIELDS = ["offsetX", "offsetY", "blur", "spread", "color", "inset"];
const COLOR_WORDS = ["transparent", "currentcolor", "inherit"];
const COLOR_NAMES = "transparent, currentColor, inherit";

/**
 * Why a value is not a shadow: `"none"`, or a non-empty list of layers (a layer, as the model's `struct` or as written). A layer has `offsetY`, `blur` (from 0) and
 * a colour (a reference, a derivation or a keyword; any other colour text is an error, A0002.7); `offsetX` and `spread` are lengths; `inset` is true or false.
 */
export function shadowProblem(value: unknown): KindProblem | undefined {
  const layers = layersOf(value);
  if (layers === "none") return undefined;
  if (layers === undefined || layers.length === 0)
    return problem(`${JSON.stringify(value)} is not a shadow`, `write a layer (${SHADOW_EXAMPLE}), a list of layers, or "none"`);
  for (const [i, layer] of layers.entries()) {
    const at = layers.length > 1 ? `shadow layer ${i + 1}` : "the shadow layer";
    for (const k of Object.keys(layer)) if (!SHADOW_FIELDS.includes(k)) return problem(`${at} has no field ${JSON.stringify(k)}`, `a layer's fields are ${SHADOW_FIELDS.join(", ")}`);
    for (const k of ["offsetY", "blur", "color"]) if (layer[k] === undefined) return problem(`${at} has no ${k}`, `a layer needs offsetY, blur and color (${SHADOW_EXAMPLE})`);
    for (const k of ["offsetX", "offsetY", "blur", "spread"]) {
      const e = layer[k];
      if (e) {
        const bad = lengthFieldProblem(e, `${at} ${k}`, { percent: false, ...(k === "blur" && { min: 0 }) });
        if (bad) return bad;
      }
    }
    const c = literalOfField(layer["color"]) as { kind?: string; value?: unknown; text?: string } | undefined;
    const shown = c?.text ?? c?.value;
    if (c !== undefined && !(typeof shown === "string" && c.kind !== "css" && COLOR_WORDS.includes(shown.toLowerCase())))
      return problem(`${at} colour ${JSON.stringify(shown)} is a literal colour`, `give it a token and write ref("colors.ink"), or use ${COLOR_NAMES}`);
    const inset = layer["inset"];
    if (inset !== undefined) {
      const lit = literalOfField(inset) as { value?: unknown } | undefined;
      if (lit === undefined || typeof lit.value !== "boolean") return problem(`${at} inset is ${lit === undefined ? "a reference" : JSON.stringify(lit.value)}, not true or false`, "write inset: true, or remove it");
    }
  }
  return undefined;
}

/**
 * Prints a shadow as a join (ADR 0008 d3, Q559): `inset? offsetX offsetY blur spread? color` per layer, layers joined with `, `. `offsetX` is written 0 when it is left out,
 * a number is px (a zero is bare), `spread` prints only when it is not a literal 0, `inset` only when true; a reference prints as the printer prints it.
 */
export function printShadow(value: unknown, settings: Readonly<Record<string, unknown>> = {}): JoinExpr {
  const layers = layersOf(value);
  if (layers === "none") return joinOf(["none"]);
  if (layers === undefined) throw new Error(`printShadow: ${JSON.stringify(value)} is not a shadow`);
  const s = settings as PrintSettings;
  const items: Part[][] = layers.map((l) => {
    const parts: Part[][] = [];
    const inset = literalOfField(l["inset"]) as { value?: unknown } | undefined;
    if (inset?.value === true) parts.push(["inset"]);
    parts.push([l["offsetX"] ? lengthPart(l["offsetX"], s) : "0"], [lengthPart(l["offsetY"]!, s)], [lengthPart(l["blur"]!, s)]);
    if (l["spread"] && !isZero(l["spread"])) parts.push([lengthPart(l["spread"], s)]);
    parts.push([textPart(l["color"]!)]);
    return joined(parts, " ");
  });
  return joinOf(joined(items, ", "));
}

/** A layer is recognised by its required `offsetY` or `blur`: those two are reserved names, the other fields stay free (`inset`). */
export const shadow = {
  structured: (s: Source): readonly Case[] => [[{ has: ["offsetY", "blur"] }, shadowLayer(s)]],
  literal: (s: Source): LiteralResult => {
    const text = structuredString(s, { kind: "shadow", none: true, write: `the layer object (${SHADOW_EXAMPLE})` });
    return { cases: [[{ type: "string" }, text], [{ type: "array" }, layerList(shadowLayer(s), "shadow layers", 'write "none"')]], text };
  },
  check: shadowProblem,
  print: printShadow,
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


