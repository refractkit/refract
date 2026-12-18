// The structured kinds of the effects domain (step 72 section 3): a shadow layer and a gradient. Shapes only: how a
// layer prints, P11's zero-spread rule and the reader checks are T3.S3's and the validation pass's.
import { blurField, colorField, fieldRow, layerList, lengthField, structuredString } from "../../core/grammar/index.js";
import type { LiteralResult, Source } from "../../core/grammar/index.js";
import { isExpr, isZero, joined, joinOf, layersOf, lengthFieldProblem, lengthPart, literalOfField, problem, textPart } from "../../core/kinds-structured.js";
import type { JoinExpr, Layer, Part } from "../../core/kinds-structured.js";
import { printNumber } from "../../core/kinds.js";
import type { PrintSettings } from "../../core/kinds.js";
import type { Expr, TypedValue } from "../../core/model/types.js";
import type { KindProblem, KindSpec, NormalizeResult } from "../../core/subsystem.js";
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

/** Why a colour field is a literal colour (A0002.7): a reference, a derivation (alpha and the rest, resolved per mode) or a keyword is the only colour a structured value holds. */
function literalColourProblem(e: Expr | undefined, at: string): KindProblem | undefined {
  const c = literalOfField(e) as { kind?: string; value?: unknown; text?: string } | undefined;
  const shown = c?.text ?? c?.value;
  return c !== undefined && !(typeof shown === "string" && c.kind !== "css" && COLOR_WORDS.includes(shown.toLowerCase()))
    ? problem(`${at} colour ${JSON.stringify(shown)} is a literal colour`, `give it a token and write ref("colors.ink"), or use ${COLOR_NAMES}`)
    : undefined;
}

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
    const badColour = literalColourProblem(layer["color"], at);
    if (badColour) return badColour;
    const inset = layer["inset"];
    if (inset !== undefined) {
      const lit = literalOfField(inset) as { value?: unknown } | undefined;
      if (lit === undefined || typeof lit.value !== "boolean") return problem(`${at} inset is ${lit === undefined ? "a reference" : JSON.stringify(lit.value)}, not true or false`, "write inset: true, or remove it");
    }
  }
  return pairProblem(layers);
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

/** What a layer draws apart from its colour, as one text: a missing `offsetX`, `spread` or `inset` is its default (0, 0, false), and a length is compared as printed (`1` is `"1px"`). */
function drawing(l: Layer): string {
  const field = (k: string, dflt: string): string => {
    const e = l[k];
    if (e === undefined) return dflt;
    const flag = literalOfField(e) as { kind?: string; value?: unknown } | undefined;
    if (flag?.kind === "boolean") return String(flag.value);
    const p = e.kind === "literal" ? lengthPart(e) : undefined;
    return typeof p === "string" ? p : JSON.stringify(e);
  };
  return [field("offsetX", "0"), field("offsetY", ""), field("blur", ""), field("spread", "0"), field("inset", "false")].join("|");
}
const plainColour = (e: Expr | undefined): boolean => e !== undefined && (e.kind === "ref" || e.kind === "literal");

/**
 * The pair warning (Q676, Q687): a two-layer list whose layers differ only in colour, the colours two different references or literals. A list draws both layers; a light and dark pair is a
 * colour pair or a `theme` table. Layers that differ in size, three or more layers, one colour twice, and two derivations of one colour (`alpha` with two amounts) are lists on purpose.
 */
function pairProblem(layers: readonly Layer[]): KindProblem | undefined {
  if (layers.length !== 2) return undefined;
  const [a, b] = layers as [Layer, Layer];
  if (drawing(a) !== drawing(b) || !plainColour(a["color"]) || !plainColour(b["color"]) || JSON.stringify(a["color"]) === JSON.stringify(b["color"])) return undefined;
  return { problem: "this shadow is two layers that differ only in colour: a list draws both, it is not a light and dark pair", fix: "a pair? use a colour pair or a `theme` table", code: "value.shadow-pair" };
}

/**
 * What `textShadow` and `filter` cannot print of a shadow (P18, Q559 A): they have no spread and no inset, so a layer with a spread that is not a literal 0 (a reference counts) or `inset: true` is a fault, and
 * `filter` takes one layer. Read from the layers as the model holds them, per layer.
 */
function shadowReadBy(value: unknown, property: string): readonly KindProblem[] {
  if (property !== "textShadow" && property !== "filter") return [];
  const layers = layersOf(value);
  if (layers === undefined || layers === "none") return [];
  const out: KindProblem[] = [];
  if (property === "filter" && layers.length > 1) out.push({ problem: `it is a list of ${layers.length} layers, and filter takes one drop-shadow()`, fix: "read a shadow of one layer, or write each drop-shadow() as its own value" });
  for (const [i, layer] of layers.entries()) {
    const has = [layer["spread"] !== undefined && !isZero(layer["spread"]) ? "a spread" : "", (literalOfField(layer["inset"]) as { value?: unknown } | undefined)?.value === true ? "inset: true" : ""].filter(Boolean);
    if (has.length > 0) out.push({ problem: `${layers.length > 1 ? `layer ${i + 1}` : "its layer"} has ${has.join(" and ")}, which ${property} does not print`, fix: `read a shadow with no spread and no inset in ${property}, or read it with boxShadow` });
  }
  return out;
}

/** A layer is recognised by its required `offsetY` or `blur`: those two are reserved names, the other fields stay free (`inset`). */
export const shadow = {
  structured: (s: Source): readonly Case[] => [[{ has: ["offsetY", "blur"] }, shadowLayer(s)]],
  literal: (s: Source): LiteralResult => {
    const text = structuredString(s, { kind: "shadow", none: true, write: `the layer object (${SHADOW_EXAMPLE})` });
    return { cases: [[{ type: "string" }, text], [{ type: "array" }, layerList(shadowLayer(s), "shadow layers", 'write "none"')]], text };
  },
  check: shadowProblem,
  readBy: shadowReadBy,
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

const AT_TWO: IssueText = { problem: "position is the centre [x, y] in percent: two numbers", fix: "write both: position: [50, 50]" };

/** The cross-key rules (runtime-only: the JSON Schema and the types can't branch on `type`). */
const gradientRules = (v: Record<string, unknown>): RefineIssue[] => {
  const out: RefineIssue[] = [];
  const type = (v["type"] as string | undefined) ?? "linear";
  if (v["shape"] !== undefined && type !== "radial") out.push({ path: ["shape"], text: { problem: `shape belongs to the radial type, this gradient is ${type}`, fix: 'add type: "radial", or remove shape' } });
  if (v["position"] !== undefined && type === "linear") out.push({ path: ["position"], text: { problem: "a linear gradient has no centre (its angle places it)", fix: 'add type: "radial" or "conic", or remove position' } });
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
            position: opt(arr(num(), { minItems: { n: 2, msg: AT_TWO }, maxItems: { n: 2, msg: AT_TWO } })),
            stops: req(arr(stop(s), { minItems: { n: 2, msg: { problem: "a gradient has at least two stops", fix: "list two or more: stops: [{ color: … }, { color: … }]" } } }), "a gradient has stops (at least two)"),
          },
          { what: "a gradient", where: "a gradient (keys: type, angle, shape, position, stops)", refine: gradientRules },
        ),
      { atomic: true },
    ),
);

const GRADIENT_LISTS = { position: "list", stops: "gradient.stop" } as const;

/** The number a field holds, or undefined when it is a reference or no number. */
const numberOf = (e: Expr | undefined): number | undefined => {
  const v = literalOfField(e) as { kind?: string; value?: unknown } | undefined;
  return v?.kind === "number" && typeof v.value === "number" ? v.value : undefined;
};
/** The stops of a layer: the model's `struct` of them, or none. */
const stopsOf = (l: Layer): readonly Layer[] | undefined => {
  const e = l["stops"];
  return e && e.kind === "struct" ? (e.layers as readonly Layer[]) : undefined;
};
const plainOfText = (e: Expr): unknown => {
  const v = literalOfField(e) as { value?: unknown; text?: string } | undefined;
  return v?.text ?? v?.value;
};

/** The model's `struct` with `type` set to linear where a layer leaves it out (the kind's default). Not run by the tokens stage (the token keeps what was written): step 7 (M1.T3.S8) runs it; the print reads a missing type as linear. */
export function normalizeGradient(value: unknown): NormalizeResult {
  if (!isExpr(value) || value.kind !== "struct" || value.valueKind !== "gradient" || value.layers.every((l) => l["type"] !== undefined)) return { value };
  const linear: Expr = { kind: "literal", value: { kind: "string", value: "linear" } as TypedValue };
  return { value: { ...value, layers: value.layers.map((l) => (l["type"] === undefined ? { type: linear, ...l } : l)) } };
}

/** A position from 0 to 1 as a percentage, without floating-point noise (`0.35` is `35%`). */
const percent = (p: number): string => `${printNumber(Math.round(p * 100 * 1e4) / 1e4)}%`;
/** A number field as parts: a literal number with its unit, a reference as itself followed by the unit (so an angle that reads a token still prints). */
const numberParts = (e: Expr, unit: string): Part[] => {
  const n = numberOf(e);
  return n === undefined ? [e, unit] : [`${printNumber(n)}${unit}`];
};

/**
 * Prints a gradient as a join (ADR 0008 d3): `linear-gradient(135deg, <stop>, …)`, `radial-gradient(circle at 50% 50%, …)` or `conic-gradient(from 90deg at 50% 50%, …)` per layer, layers joined with
 * `, `. A stop is its colour and its position as a percentage; a colour reference prints as the printer prints it. A layer without `type` is linear.
 */
export function printGradient(value: unknown): JoinExpr {
  const layers = layersOf(value, GRADIENT_LISTS);
  if (layers === "none") return joinOf(["none"]);
  if (layers === undefined) throw new Error(`printGradient: ${JSON.stringify(value)} is not a gradient`);
  const items: Part[][] = layers.map((l) => {
    const type = (plainOfText(l["type"]!) as string | undefined) ?? "linear";
    const centre = (literalOfField(l["position"]) as { value?: number[] } | undefined)?.value;
    const place: Part[] = centre ? ["at ", centre.map((n) => `${printNumber(n)}%`).join(" ")] : [];
    const head: Part[] = [];
    if (type === "linear" && l["angle"]) head.push(...numberParts(l["angle"], "deg"));
    if (type === "radial") {
      const shape = l["shape"] && plainOfText(l["shape"]);
      head.push(...joined([...(typeof shape === "string" ? [[shape]] : []), ...(place.length > 0 ? [place] : [])], " "));
    }
    if (type === "conic") head.push(...joined([...(l["angle"] ? [["from ", ...numberParts(l["angle"], "deg")]] : []), ...(place.length > 0 ? [place] : [])], " "));
    const args: Part[][] = [...(head.length > 0 ? [head] : []), ...(stopsOf(l) ?? []).map((st) => {
      const p = st["position"];
      const n = numberOf(p);
      return p === undefined ? [textPart(st["color"]!)] : [textPart(st["color"]!), " ", n === undefined ? p : percent(n)];
    })];
    return [`${type}-gradient(`, ...joined(args, ", "), ")"];
  });
  return joinOf(joined(items, ", "));
}

/** A gradient is recognised by its required `stops`. */
export const gradient = {
  structured: (s: Source): readonly Case[] => [[{ has: ["stops"] }, gradientLayer(s)]],
  literal: (s: Source): LiteralResult => {
    const text = structuredString(s, { kind: "gradient", none: true, write: `the gradient object (${GRADIENT_EXAMPLE})` });
    return { cases: [[{ type: "string" }, text], [{ type: "array" }, layerList(gradientLayer(s), "gradients", 'write "none"')]], text };
  },
  normalize: normalizeGradient,
  print: printGradient,
  reserved: [fieldRow("gradient", ["type", "angle", "shape", "position", "stops"], ["stops"], "stops", GRADIENT_EXAMPLE)],
} satisfies KindSpec;


