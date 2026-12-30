// The colour slot's generator data (A0002.9, step 72 section 2.1): `ladder` and `harmony`, and the ladder's generators (the `table` and `linear` curves, the anchor, the pins). The shapes
// are the grammar's; the cross-key rules (a label not in the table must be in `at`; the anchor is not pinned) are checked where the ladder expands.
import { arr, choice, def, generates, isPlain, lit, nearest, nil, num, obj, oneOf, opt, rec, req, str } from "../../core/schema/index.js";
import type { AnyNode } from "../../core/schema/index.js";
import type { GeneratedNames, GeneratorFrom, IssueText, RefineIssue } from "../../core/schema/index.js";
import { name, valueForms } from "../../core/grammar/index.js";
import type { Source } from "../../core/grammar/index.js";
import { pairOf } from "../../core/grammar/values.js";
import { normalizeColour, parseColour } from "../../core/colour/index.js";
import type { ColourValue } from "../../core/colour/index.js";
import { oklchText } from "../../core/colour/text.js";
import { LADDER_TABLE_SOURCE, TAPER } from "../../core/colour/ladder-table.js";
import { BASE_KINDS } from "../../core/kinds.js";
import { message } from "../../core/messages/index.js";
import { pickOverride } from "../../core/model/pick-override.js";
import type { AtWidth } from "../../core/model/pick-override.js";
import { rangePx } from "../../core/model/range-px.js";
import type { Expr, Override, Token } from "../../core/model/types.js";
import type { FnValue, GeneratorSeed, HookContext } from "../../core/subsystem.js";

/** The labels of the default (`table`) ladder, and the labels an `anchor` may name. */
/** The key a merge writes into a ladder (the parent's seed); the author never writes it (`internal`). */
export const SEED_KEEP = "anchorFrom" as const;
export const LADDER_LABELS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;

const label = num({ int: true, min: 0, max: 1000, rangeMsg: (v) => ({ problem: `the label ${v} is outside 0–1000`, fix: "write a whole number label (table: 1–999, linear: 0–1000)" }) });
const labelKey = str({
  pattern: /^(?:0|[1-9][0-9]*)$/,
  what: "a label",
  patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not a label`, fix: "write a whole number as the key (at: { 750: … })" }),
});
const colorAt = def("LadderPin", () =>
  choice(
    [
      [
        { type: "string" },
        // a pin is a colour literal, never a reference: a braced string is refused in either form
        str({ what: "a colour", pattern: /^(?!\{[^{}]*\}$)/, patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is a reference, and a pin is a colour`, fix: "write the colour itself, or { l, c?, h? }", code: "shape.pattern" }) }),
      ],
      [{ type: "object" }, obj({ l: req(num({ min: 0, max: 100 }), "a pinned label has its lightness l (0–100)"), c: opt(num({ min: 0 })), h: opt(num()) }, { what: "a pin", where: "a pin (keys: l, c, h)" })],
    ],
    { expect: "a colour or { l, c?, h? }" },
  ),
);

const LIGHTNESS_TWO: IssueText = { problem: "lightness is [hi, lo]: two numbers", fix: "write both: lightness: [96, 10]" };
const curveOf = (v: Record<string, unknown>): string => (v["curve"] as string | undefined) ?? "table";
/** The curve a token's `ladder` selects, in every authored form: `true` and a seed colour use the default `table`; an object names its `curve`. */
export const ladderCurve = (data: unknown): string => (data !== null && typeof data === "object" && !Array.isArray(data) ? curveOf(data as Record<string, unknown>) : "table");
const word = (v: number): string => (v === 0 ? "label 0 is white: use colors.white" : v === 1000 ? "label 1000 is black: use colors.black" : `the label ${v} is outside 1–999`);
const outside = (v: number, curve: string, where: readonly (string | number)[]): RefineIssue[] => {
  if (curve === "table" ? v >= 1 && v <= 999 : v >= 0 && v <= 1000) return [];
  const text: IssueText =
    curve === "table"
      ? { problem: word(v), fix: v === 0 || v === 1000 ? `write the ${v === 0 ? "white" : "black"} as colors.${v === 0 ? "white" : "black"}, or use curve: "linear" (labels 0–1000)` : "write a label from 1 to 999" }
      : { problem: `the label ${v} is outside 0–1000`, fix: "write a label from 0 to 1000" };
  return [{ path: [...where], kind: "range", text }];
};

/**
 * The labels a ladder's data makes: the written `labels` (else the default eleven of the `table` curve), and each `at` label (it adds one).
 * `open`: the `linear` curve with no `labels` makes a default set the grammar does not state (gives it only in examples), so its steps may exist.
 */
function ladderLabels(d: unknown): { labels: string[]; open: boolean } {
  if (!isPlain(d)) return { labels: LADDER_LABELS.map(String), open: false };
  const at = isPlain(d["at"]) ? Object.keys(d["at"]) : [];
  const written = Array.isArray(d["labels"]) ? d["labels"].map(String) : undefined;
  const open = written === undefined && d["curve"] === "linear";
  return { labels: [...new Set([...(written ?? (open ? [] : LADDER_LABELS.map(String))), ...at])], open };
}
const ladderNames = (d: unknown, from: GeneratorFrom): GeneratedNames => {
  const { labels, open } = ladderLabels(d);
  return { paths: labels.map((l) => `${from.path}.${l}`), ...(open && { open: [from.path] }) };
};

const anchorUnderLinear = (v: Record<string, unknown>): RefineIssue[] =>
  curveOf(v) === "linear" && v["anchor"] !== undefined ? [{ path: ["anchor"], text: { problem: "the linear curve has no anchor (the seed stays the unnumbered token)", fix: 'remove anchor, or use curve: "table"' } }] : [];
const lightnessUnderTable = (v: Record<string, unknown>): RefineIssue[] =>
  v["lightness"] !== undefined && curveOf(v) === "table" ? [{ path: ["lightness"], text: { problem: "lightness belongs to the linear curve", fix: 'add curve: "linear", or remove lightness' } }] : [];
const lightnessOrder = (v: Record<string, unknown>): RefineIssue[] => {
  const light = v["lightness"] as number[] | undefined;
  return light && !(light[1]! < light[0]!) ? [{ path: ["lightness"], kind: "range", text: { problem: `lightness [${light.join(", ")}] has lo not below hi`, fix: "write [hi, lo] with 0 ≤ lo < hi ≤ 100 (lightness: [96, 10])" } }] : [];
};

/** `ladder: true | "<colour>" | { curve?, labels?, at?, anchor?, lightness? }` (keeps `ladder: false` and `ladder: {}` as errors). */
const ladderNode = (entry: boolean, source: Source) => generates({ names: ladderNames, hint: "ladder: true" }, def(entry ? "LadderEntry" : "Ladder", () => {
  // a seed is a colour, or a value that gives one: a reference or a derivation of one (the model resolves it, then the ladder grows from it)
  const seedString = str({ what: "a seed colour" });
  const seedRef = valueForms(source, "token").parts.ref;
  return choice(
    [
      [{ type: "boolean" }, lit(true, { msg: () => ({ problem: "ladder: false is not a setting", fix: "remove ladder (a colour has no ladder until it says so)" }) })],
      [{ type: "string" }, seedString],
      [{ has: ["ref"] }, seedRef],
      // `[light, dark]`: the pair every colour slot takes, here as the seed pair (each seed is laddered; the dark one's steps are the dark cells). Not in a mode entry, whose own cell is one seed.
      ...(entry ? [] : [[{ type: "array" }, pairOf(choice([[{ type: "string" }, seedString], [{ has: ["ref"] }, seedRef]], { expect: "a seed" }))] as const]),
      [
        { type: "object" },
        obj(
          {
            curve: opt(oneOf(["table", "linear"] as const)),
            labels: opt(arr(label, { minItems: { n: 1, msg: { problem: "an empty labels list", fix: "list the labels (labels: [100, 500, 900]), or remove labels for the default eleven", code: "shape.empty" } }, unique: (v) => ({ problem: `the label ${String(v)} is listed twice`, fix: "list each label once" }) })),
            at: opt(rec(labelKey, colorAt, { what: "a map of labels to pins" })),
            anchor: opt(oneOf(LADDER_LABELS)),
            // set by a child merge, not written by hand: the seed the parent's palette had before the child re-seeded it, so the anchor is read from that seed (Q317)
            [SEED_KEEP]: opt(str({ what: "the parent's seed colour" })),
            lightness: opt(arr(num({ min: 0, max: 100 }), { minItems: { n: 2, msg: LIGHTNESS_TWO }, maxItems: { n: 2, msg: LIGHTNESS_TWO } })),
          },
          {
            what: "a ladder",
            internal: [SEED_KEEP],
            where: "a ladder (keys: curve, labels, at, anchor, lightness)",
            minProps: { n: 1, msg: { problem: "an empty ladder", fix: "write ladder: true for the default ladder (50–950)", code: "shape.empty" } },
            // Each rule reads only its own keys, so a bad pin and a bad label are reported in one run.
            refine: [
              // a mode entry has no curve of its own (it takes the token's): the rules that read the curve run on the merged form where the ladder expands
              ...(entry
                ? []
                : [
                    { reads: ["curve", "labels"], rule: (v: Record<string, unknown>) => ((v["labels"] as number[] | undefined) ?? []).flatMap((l, i) => outside(l, curveOf(v), ["labels", i])) },
                    { reads: ["curve", "at"], rule: (v: Record<string, unknown>) => Object.keys((v["at"] as object | undefined) ?? {}).flatMap((k) => outside(Number(k), curveOf(v), ["at", k])) },
                    { reads: ["curve", "anchor"], rule: (v: Record<string, unknown>) => anchorUnderLinear(v) },
                    { reads: ["curve", "lightness"], rule: (v: Record<string, unknown>) => lightnessUnderTable(v) },
                  ]),
              { reads: ["lightness"], rule: (v) => lightnessOrder(v) },
            ],
          },
        ),
      ],
    ],
    { expect: entry ? "true, a seed or a ladder object" : "true, a seed, a [light, dark] pair or a ladder object", ...(entry && { typeHint: (v: unknown) => (Array.isArray(v) ? "a mode entry is one cell: write one seed, or the pair on the token (ladder: [light, dark])" : undefined) }) },
  );
}));
/**
 * A generator key a child theme may remove with `null` (`harmony: null` takes the members away, `ladder: null` the steps; a reader of what goes is the removal rule's error). Only the child
 * form reads `null`: a merged theme has none, and a brand's walk refuses it with the rest.
 */
function removable<T extends AnyNode>(n: T): T {
  const p = n.partial;
  return {
    ...n,
    partial: () => {
      const inner = (p ? p.call(n) : n) as AnyNode;
      const c = choice([[{ type: "null" }, nil()], [{ else: true }, inner]], { expect: "a value, or null to remove it" });
      return n.generates ? generates(n.generates, c) : c;
    },
  } as T;
}
/** `ladder` in a token. */
export const LADDER = (source: Source) => removable(ladderNode(false, source));
/** `ladder` in a mode entry: the same keys, with the rules that read the curve left to the expansion (the entry's curve is the token's). */
export const LADDER_ENTRY = (source: Source) => ladderNode(true, source);

/** The harmony schemes and how many colours each takes. */
export const HARMONY = { complement: 1, analogous: 2, "split-complement": 2, triadic: 2, tetradic: 3 } as const;
/** 0.1's members of each scheme, in order, with the hue each turns the source's by (degrees; `HARMONY_SCHEMES` of 0.1's `normalize.ts`). */
export const ROTATIONS: Readonly<Record<keyof typeof HARMONY, readonly { readonly name: string; readonly deg: number }[]>> = {
  complement: [{ name: "complement", deg: 180 }],
  analogous: [{ name: "analogous1", deg: -30 }, { name: "analogous2", deg: 30 }],
  "split-complement": [{ name: "split1", deg: 150 }, { name: "split2", deg: 210 }],
  triadic: [{ name: "triadic1", deg: 120 }, { name: "triadic2", deg: 240 }],
  tetradic: [{ name: "tetradic1", deg: 90 }, { name: "complement", deg: 180 }, { name: "tetradic2", deg: 270 }],
};
const SCHEMES = Object.keys(HARMONY) as (keyof typeof HARMONY)[];
const count = (n: number): string => `${n} colour name${n === 1 ? "" : "s"}`;

const takes = (k: keyof typeof HARMONY): IssueText => ({
  problem: `${k} takes ${count(HARMONY[k])}`,
  fix: `list ${count(HARMONY[k])} (harmony: { ${k}: [${Array.from({ length: HARMONY[k] }, (_, i) => `"name${i + 1}"`).join(", ")}] })`,
});

/**
 * The palettes a harmony makes: `<source>-<member>` beside the source (`colors.brand-complement`), the members named by the scheme (`complement`,
 * `analogous1`, `analogous2`) or by the written list, each with the source's ladder steps (colors/07).
 */
function harmonyNames(d: unknown, from: GeneratorFrom): GeneratedNames {
  const scheme = typeof d === "string" ? d : isPlain(d) ? Object.keys(d)[0] : undefined;
  if (scheme === undefined || !(scheme in HARMONY)) return { paths: [] };
  const written = isPlain(d) ? (d[scheme] as unknown) : undefined;
  const members = Array.isArray(written) ? written.map(String) : ROTATIONS[scheme as keyof typeof HARMONY].map((r) => r.name);
  const ladder = from.generators.find((g) => g.key === "ladder");
  const steps = ladder ? ladderLabels(carriedLadder(ladder.data)) : undefined;
  const paths: string[] = [];
  const open: string[] = [];
  for (const m of members) {
    const at = `${from.path}-${m}`;
    paths.push(at, ...(steps?.labels ?? []).map((l) => `${at}.${l}`));
    if (steps?.open) open.push(at);
  }
  return { paths, ...(open.length > 0 && { open }) };
}

/**
 * The ladder a harmony's member takes from its source: the same data, the plain-colour pins left on the source (the `{ l, c, h }` ones follow the member's own seed).
 * A label that only a plain pin gave (not in the table curve) is not the member's: it has no value to take.
 */
export function carriedLadder(d: unknown, seed?: ColourValue): unknown {
  if (!isPlain(d)) return d === undefined ? undefined : true;
  // the anchor is the source's own, read where the source is defined with its pins (TRACE P3): the member's pins differ (a plain pin stays on the source), and it must not move the anchor
  let anchor = d["anchor"];
  if (anchor === undefined && seed !== undefined && curveOf(d) === "table") {
    const parent = typeof d["anchorFrom"] === "string" ? parseColour(d["anchorFrom"]) : undefined;
    anchor = anchorOf(d, parent?.kind === "colour" ? normalizeColour(parent.colour, { seed: false }).colour : seed).anchor;
  }
  const pins = isPlain(d["at"]) ? d["at"] : {};
  const plain = Object.keys(pins).filter((k) => typeof pins[k] === "string");
  const kept = Object.fromEntries(Object.entries(pins).filter(([k]) => !plain.includes(k)));
  const labels = Array.isArray(d["labels"]) ? (d["labels"] as number[]).filter((l) => !(plain.includes(String(l)) && curveOf(d) === "table" && !(l in TABLE))) : undefined;
  const { at: _at, labels: _labels, ...rest } = d;
  return { ...rest, ...(anchor !== undefined && { anchor }), ...(labels && labels.length > 0 && { labels }), ...(Object.keys(kept).length > 0 && { at: kept }) };
}

/** `harmony: <scheme> | { <scheme>: string[] }`: the list is as long as the scheme's members. */
export const HARMONY_NODE = removable(generates({ names: harmonyNames }, def("Harmony", () =>
  choice(
    [
      [
        { type: "string" },
        oneOf(SCHEMES, {
          msg: (v): IssueText => {
            const near = typeof v === "string" ? nearest(v, SCHEMES) : undefined;
            return { problem: `${JSON.stringify(v)} is not a harmony scheme`, fix: near ? `did you mean "${near}"?` : `use one of: ${SCHEMES.join(", ")}` };
          },
        }),
      ],
      [
        { type: "object" },
        obj(
          Object.fromEntries(
            SCHEMES.map((k) => [
              k,
              opt(arr(name(), { minItems: { n: HARMONY[k], msg: takes(k) }, maxItems: { n: HARMONY[k], msg: takes(k) } })),
            ]),
          ),
          {
            what: "a harmony",
            where: `a harmony (keys: ${SCHEMES.join(", ")})`,
            minProps: { n: 1, msg: { problem: "an empty harmony", fix: `write a scheme (harmony: "triadic"), or { triadic: ["name1", "name2"] }`, code: "shape.empty" } },
            maxProps: { n: 1, msg: { problem: "a harmony has one scheme", fix: "keep one scheme, or write one palette per scheme" } },
          },
        ),
      ],
    ],
    { expect: "a scheme or { scheme: [names] }" },
  ),
)));


// ---- the ladder generators (M1.T3.S7, S14): the registry, the labels, the pins, the anchor and the two curves

/** The `table` curve's rows and its lightness function: one source text (`core/colour/ladder-table.ts`), which the module printed for `retheme` holds too. */
const FROM_TEXT = new Function(`${LADDER_TABLE_SOURCE}\nreturn { LADDER_TABLE, LADDER_NEUTRAL_END, tableLightness };`)() as { LADDER_TABLE: Record<number, number>; LADDER_NEUTRAL_END: Record<number, number>; tableLightness: (label: number, k: number, L: number, T: Row) => number };
/** The `table` curve's lightness (OKLCH L × 100) of each label (probe `TABLE`). */
const TABLE: Readonly<Record<number, number>> = FROM_TEXT.LADDER_TABLE;
/** A seed with chroma below this uses the darker end. */
const NEUTRAL_BELOW = 0.05;
const NEUTRAL_END: Readonly<Record<number, number>> = FROM_TEXT.LADDER_NEUTRAL_END;
type Row = Readonly<Record<number, number>>;
const rowOf = (chroma: number): Row => (chroma < NEUTRAL_BELOW ? { ...TABLE, ...NEUTRAL_END } : TABLE);
const places = (n: number, d: number): number => Math.round(n * 10 ** d) / 10 ** d;

/** The lightness of step `label` for a seed of lightness `L` anchored at `k`: the table's labels re-spaced between the seed and the table's ends; a seed beyond an end squeezes that side against white or black. */
export const tableLightness: (label: number, k: number, L: number, T: Row) => number = FROM_TEXT.tableLightness;
/** The label of `labels` whose T is nearest the lightness `L`; a tie goes to the darker label. */
export function nearestLabel(labels: readonly number[], T: Row, L: number): number | undefined {
  let best: number | undefined;
  for (const l of labels) {
    if (best === undefined) best = l;
    const [d, bd] = [Math.abs(T[l]! - L), Math.abs(T[best]! - L)];
    if (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && T[l]! < T[best]!)) best = l;
  }
  return best;
}
/** 0.1's `labelToL` for a `lightness: [hi, lo]`: label 0 is hi, 1000 is lo, unclamped, rounded to 2 places (the default is [100, 0]). */
export const linearLightness = (label: number, [hi, lo]: readonly [number, number] = [100, 0]): number => places(hi - (label / 1000) * (hi - lo), 2);

/** What a curve is given for one cell (the token's own, or a mode entry's): the seed's path and what the cell reads of it. */
export interface StepPlace {
  readonly seed: string;
  /** `table`: the seed's lightness (0–100), its anchor label and its row of T; `linear`: the lightness range. */
  readonly lightness?: number;
  readonly anchor?: number;
  readonly row?: Row;
  readonly range?: readonly [number, number];
}
/** A ladder curve: the derivation of the step `label` from the seed (`adjust` of the seed: `l` absolute, `c` the share of its chroma kept; the evaluator maps the result into sRGB once). */
export interface LadderCurve {
  readonly step: (label: number, place: StepPlace) => Expr | undefined;
}
const adjustOf = (seed: string, params: Record<string, number>): Expr => ({ kind: "derive", fn: "adjust", args: [{ kind: "ref", path: seed }], params });
const tableStep = (label: number, p: StepPlace): Expr | undefined => {
  if (label === p.anchor) return { kind: "ref", path: p.seed };
  if (!(label in TABLE)) return undefined;
  const factor = TAPER[label];
  return adjustOf(p.seed, { l: places(tableLightness(label, p.anchor!, p.lightness!, p.row!), 4), ...(factor !== undefined && { c: factor }) });
};
/** One entry per curve name the colours register (`generators.table`, `generators.linear`). */
export const LADDER_CURVES: Readonly<Record<"table" | "linear", LadderCurve>> = {
  table: { step: tableStep },
  linear: { step: (label, p) => adjustOf(p.seed, { l: linearLightness(label, p.range) }) },
};

/** A pin (`at: { 750: pin }`): a colour, kept as written and mapped silently into sRGB (`seed: false`), or `{ l, c?, h? }`: `adjust` of the seed (`l` absolute, `c` multiplies, `h` adds), so the pin follows its seed. */
function pinExpr(pin: unknown, seed: string, at: string, report: (path: string, problem: string, fix: string) => void): Expr | undefined {
  if (typeof pin !== "string") return { kind: "derive", fn: "adjust", args: [{ kind: "ref", path: seed }], params: Object.fromEntries(Object.entries(pin as Record<string, number>).filter(([, v]) => typeof v === "number")) };
  const p = parseColour(pin);
  if (p.kind !== "colour") {
    report(at, `the pin ${JSON.stringify(pin)} ${p.kind === "problem" ? `is not a colour: ${p.problem.problem}` : "has no colour value"}`, p.kind === "problem" ? p.problem.fix : "write a colour literal");
    return undefined;
  }
  const out = BASE_KINDS.colour.normalize!(p.colour, { path: at, seed: false }).value as ColourValue;
  return { kind: "literal", value: { kind: "color", value: out.c === p.colour.c ? pin : oklchText(out) } };
}

/** A ladder's data as a plain object: `true` and a seed colour are the empty ladder. */
const ladderData = (d: unknown): Record<string, unknown> => (isPlain(d) ? d : {});
/** A mode entry's ladder over the token's: the fields it names, its `at` pins added to the token's. */
const overLadder = (base: Record<string, unknown>, over: Record<string, unknown>): Record<string, unknown> => ({ ...base, ...over, ...(isPlain(base["at"]) || isPlain(over["at"]) ? { at: { ...(base["at"] as object), ...(over["at"] as object) } } : {}) });
const labelsOf = (d: Record<string, unknown>): number[] =>
  [...new Set([...(Array.isArray(d["labels"]) ? (d["labels"] as number[]) : LADDER_LABELS), ...(isPlain(d["at"]) ? Object.keys(d["at"]).map(Number) : [])])].sort((a, b) => a - b);

/** Where a seed is read: an entry's condition, or a combination of the modes (`false`: an on/off mode that is off, which no condition names). */
type Holds = Omit<Override["condition"], "mode"> & { readonly mode?: Readonly<Record<string, string | boolean>> };
/** The value of a seed's operand for the evaluator: a number or length literal as it is, anything else as the colour it holds. */
function operandValue(e: Expr, from: GeneratorSeed, depth: number, cell?: Holds, width?: AtWidth): FnValue | undefined {
  if (e.kind === "literal" && e.value.kind !== "color") {
    const v = e.value as { kind: string; value: unknown; unit?: string };
    return { kind: v.kind, value: v.value, ...(v.unit !== undefined && { unit: v.unit }) };
  }
  const c = seedColour(e, from, depth + 1, cell, width);
  return c ? { kind: "color", value: c } : undefined;
}
/**
 * A token's value under a cell (an override's condition), picked as the evaluator picks: under a mode-only cell, the mode entry with the most keys whose modes all hold there (a width or
 * container entry is not a mode value), else the token's own value; under a width or container cell, the entry written for that exact condition, else as for its modes. With `at`, the entry
 * that applies at that width under the cell's modes.
 */
function cellValue(t: { value: Expr; overrides: readonly Override[] }, cell: Holds | undefined, at?: AtWidth): Expr {
  if (at !== undefined) return pickOverride(t, (m) => cell?.mode?.[m], at).override?.value ?? t.value;
  if (cell === undefined) return t.value;
  if (cell.at !== undefined || cell.container !== undefined) {
    const key = JSON.stringify(cell);
    const exact = t.overrides.find((o) => JSON.stringify(o.condition) === key);
    if (exact) return exact.value;
  }
  const holds = cell.mode ?? {};
  let best: Expr = t.value;
  let width = 0;
  for (const o of t.overrides) {
    const c = o.condition;
    const keys = Object.entries(c.mode ?? {});
    if (c.at !== undefined || c.container !== undefined || keys.length <= width || !keys.every(([m, v]) => (holds as Record<string, unknown>)[m] === v)) continue;
    width = keys.length;
    best = o.value;
  }
  return best;
}
/**
 * The mapped colour a seed expression holds: a colour literal, a reference followed down to one (the token's own value; its mode values are cells, below), or a derivation
 * (`adjust`, `shift`, `alpha` of a seed, a ref to a generated step) evaluated by the one evaluator over the values of the tokens it reads.
 */
export function seedColour(e: Expr, from: GeneratorSeed, depth = 0, cell?: Holds, width?: AtWidth): ColourValue | undefined {
  if (depth > 16) return undefined;
  if (e.kind === "ref") {
    const t = from.lookup?.(e.path);
    return t ? seedColour(cellValue(t, cell, width), from, depth + 1, cell, width) : undefined;
  }
  if (e.kind === "derive") {
    const values: Record<string, FnValue> = {};
    const reads = (x: Expr): void => {
      if (x.kind === "ref") {
        const t = from.lookup?.(x.path);
        const v = t && operandValue(cellValue(t, cell, width), from, depth + 1, cell, width);
        if (v) values[x.path] = v;
      } else if (x.kind === "derive") x.args.forEach(reads);
    };
    reads(e);
    // a colour written inside the derivation (a harmony member's mode cell: the hue turned of the source's mode value) is a value of its own, read as the colour it is
    let lits = 0;
    const named = (x: Expr): Expr => {
      if (x.kind === "derive") return { ...x, args: x.args.map(named) };
      const c = x.kind === "literal" && x.value.kind === "color" ? seedColour(x, from, depth + 1) : undefined;
      if (!c) return x;
      const path = `#colour${lits++}`;
      values[path] = { kind: "color", value: c };
      return { kind: "ref", path };
    };
    const out = from.evaluate(named(e), values);
    return out && (out.kind === "color" || out.kind === "colour") && isPlain(out.value) ? normalizeColour(out.value as unknown as ColourValue, { seed: false }).colour : undefined;
  }
  if (e.kind !== "literal" || e.value.kind !== "color") return undefined;
  const v = (e.value as { value: unknown }).value;
  const colour = typeof v === "string" ? parseColour(v) : undefined;
  if (colour?.kind === "colour") return normalizeColour(colour.colour, { seed: false }).colour;
  return isPlain(v) && typeof v["l"] === "number" ? normalizeColour(v as unknown as ColourValue, { seed: false }).colour : undefined;
}

/**
 * The ring a ladder's seed makes with its own steps, if any (`colors.a: { ladder: ref("colors.a.500") }`, or two ladders seeded from each other's steps): the paths read, from the seed to the step that closes it.
 * The steps do not exist when the seed is read, so a path that is no written token is a step, read through the token it hangs from.
 */
export function seedRing(seed: string, from: GeneratorSeed): string[] | undefined {
  const go = (e: Expr, t: string[]): string[] | undefined => {
    if (e.kind === "derive") return e.args.map((a) => go(a, t)).find(Boolean);
    const p = e.kind === "ref" ? e.path : undefined;
    const next = p === undefined ? undefined : from.lookup?.(p) ?? from.lookup?.(p.slice(0, p.lastIndexOf(".")));
    return p === undefined ? undefined : p === seed || p.startsWith(`${seed}.`) ? [...t, p] : next && !t.includes(p) ? go(next.value, [...t, p]) : undefined;
  };
  return go(from.token.value, [seed]);
}

/** The anchor of a `table` ladder and the row of T, read on the seed where the palette is defined: `ladder.anchor`, else the unpinned label nearest its lightness (a tie goes to the darker). */
function anchorOf(d: Record<string, unknown>, colour: ColourValue): { anchor: number | undefined; row: Row } {
  const row = rowOf(colour.c);
  const pins = isPlain(d["at"]) ? d["at"] : {};
  const tLabels = labelsOf(d).filter((l) => l in TABLE);
  const free = tLabels.filter((l) => !(String(l) in pins));
  return { row, anchor: typeof d["anchor"] === "number" ? d["anchor"] : nearestLabel(free.length > 0 ? free : tLabels, row, colour.l * 100) };
}
/** What a merge writes beside `anchorFrom`: the parent's anchor label, read on the parent's own ladder and seed, so a child that pins that label or adds labels does not move it. */
export function ladderAnchorFor(settings: unknown, seedText: string): Record<string, unknown> | undefined {
  const d = ladderData(settings);
  if (curveOf(d) !== "table") return undefined;
  const p = parseColour(seedText);
  const anchor = p.kind === "colour" ? anchorOf(d, normalizeColour(p.colour, { seed: false }).colour).anchor : undefined;
  return anchor === undefined ? undefined : { anchor };
}

/** A cell worked out: its settings, where they are written and what the curve reads of the seed there; `skip` when it has no colour. */
interface LadderCell {
  readonly o: { readonly condition: Override["condition"]; readonly source: string };
  readonly d: Record<string, unknown>;
  readonly source: string;
  readonly place: StepPlace;
  readonly skip: boolean;
  /** The cell that would apply here without this one. */
  readonly was?: Omit<LadderCell, "o">;
}
/** One place a ladder's steps hold besides the token's own: a mode value of the token, or of the token its seed refers to. */
interface InCell {
  readonly o: { readonly condition: Override["condition"]; readonly value: Expr; readonly source: string };
  readonly u?: { readonly data: unknown; readonly source: string };
  /** A cell of the token this one's seed reads, not written here: `ladder` when that token is a ladder (it says its own far-seed), `plain` otherwise. */
  readonly inherited?: "ladder" | "plain";
}

/**
 * The ladder's cells hold one lightness of the seed each, and the seed's colour can change where no cell does: at a width or in a mode of a token that a cell's value (or a seed made by a function) reads. Every combination
 * of the modes and width ranges of the tokens read is checked against the cell that applies there (`pickOverride`), and one that has another lightness or other settings is a cell of its own.
 */
function missingCells(from: GeneratorSeed, context: HookContext, cells: readonly LadderCell[], base: Omit<LadderCell, "o">): LadderCell[] {
  const read = [from.token as Pick<Token, "path" | "value" | "overrides">];
  const follow = (e: Expr): void => {
    if (e.kind === "derive") e.args.forEach(follow);
    const t = e.kind === "ref" ? from.lookup?.(e.path) : undefined;
    if (t && !read.some((x) => x.path === t.path)) read.push(t);
  };
  for (const t of read) [t.value, ...t.overrides.map((o) => o.value)].forEach(follow);
  if (read.slice(1).every((t) => t.overrides.length === 0)) return [];
  const conditions = read.flatMap((t) => t.overrides.map((o) => o.condition));
  const range: AtWidth["range"] = (at) => rangePx(at, context);
  const edges = [...new Set([0, ...conditions.flatMap((c) => (c.at && range(c.at)) ?? [])])].filter((x) => x < Infinity).sort((a, b) => a - b);
  const name = (px: number): string => context.breakpoints.find((b) => b.px === px)?.name ?? `${px}px`;
  const combos = [...new Set(conditions.flatMap((c) => Object.keys(c.mode ?? {})))].reduce<Record<string, string | boolean>[]>((list, m) => {
    const info = context.modes[m];
    return list.flatMap((c) => (info?.kind === "values" ? info.values : [false, true]).map((v) => ({ ...c, [m]: v })));
  }, [{}]);
  const conditioned = cells.filter((c) => !c.skip).map((cell) => ({ condition: cell.o.condition, cell }));
  return combos.flatMap((mode) =>
    edges.flatMap((px, i): LadderCell[] => {
      const width: AtWidth = { px, range };
      const own = pickOverride(from.token, (m) => mode[m], width).override;
      const mine = cells.find((c) => c.o === own) ?? base;
      const was = pickOverride({ overrides: conditioned }, (m) => mode[m], width).override?.cell ?? base;
      const colour = seedColour(own?.value ?? from.token.value, from, 0, { mode }, width);
      if (!colour || (was.d === mine.d && was.place.anchor === mine.place.anchor && Math.abs(colour.l * 100 - was.place.lightness!) < 1e-9)) return [];
      const at = { ...(px > 0 && { min: name(px) }), ...(edges[i + 1] !== undefined && { max: name(edges[i + 1]!) }) };
      const on = Object.fromEntries(Object.entries(mode).filter((e): e is [string, string | true] => e[1] !== false));
      const condition = { ...(Object.keys(on).length > 0 && { mode: on }), ...(Object.keys(at).length > 0 && { at }) };
      return [{ o: { condition, source: mine.source }, d: mine.d, source: mine.source, place: { ...mine.place, lightness: colour.l * 100 }, skip: false, was }];
    }),
  );
}
/** Whether leaving out the entry `b` would let `a` apply in its place: both can hold, and `b` wins where they do (`first`: `a` is written before `b`, which decides a tie). */
function hides(a: Override["condition"], b: Override["condition"], range: AtWidth["range"], first: boolean): boolean {
  const of = (c: Override["condition"]) => ({ keys: Object.keys(c.mode ?? {}).length, w: (c.at && range(c.at)) ?? ([0, Infinity] as const) });
  const [x, y] = [of(a), of(b)];
  if (Object.entries(a.mode ?? {}).some(([m, v]) => b.mode?.[m] !== undefined && b.mode[m] !== v) || Math.max(x.w[0], y.w[0]) >= Math.min(x.w[1], y.w[1])) return false;
  const order = y.keys - x.keys || y.w[0] - x.w[0] || x.w[1] - y.w[1];
  return order > 0 || (order === 0 && !first);
}

/**
 * The generator of one curve (`table`, `linear`): a token `<seed>.<label>` for each label (the written `labels`, else the default eleven, and every `at` label), in ascending order, right
 * after the seed. A pinned label is its pin; under `table` the anchor label is the seed itself and any other is the curve's derivation of it; under `linear` every label is. The anchor is
 * fixed per palette: `ladder.anchor` (a merge writes the parent's), else the unpinned label nearest the lightness of the seed where the palette is defined (the first seed a child
 * or brand re-seeded: `anchorFrom`); the row of T for a neutral is read there too (P2). Each mode value of the token, and of the token its seed refers to, is a cell: the steps are
 * derived from that cell's seed, and a mode entry's `ladder` is merged over the token's. A cell whose seed lies far from the anchor says so (`value.far-seed`, C44).
 */
export const expandLadder =
  (curve: "table" | "linear") =>
  (data: unknown, seed: string, context: HookContext, from: GeneratorSeed): readonly Token[] => {
    const where = from.token.generators?.find((g) => g.key === "ladder")?.source ?? `${seed}.ladder`;
    const report = (path: string, problem: string, fix: string, code: "build.generator-invalid" | "build.token-mode-adds" = "build.generator-invalid"): void => context.report(message(code, path, problem, fix));
    const base = ladderData(data);
    const labels = labelsOf(base);
    const pinsOf = (d: Record<string, unknown>): Record<string, unknown> => (isPlain(d["at"]) ? d["at"] : {});
    /** The seed's colour for a cell, or undefined with the error said once (`table` reads it; `linear` does not). */
    const said = new Set<string>();
    const px: AtWidth["range"] = (at) => rangePx(at, context);
    const defaults = Object.fromEntries(Object.entries(context.modes).map(([m, info]) => [m, info.kind === "values" ? info.default : false]));
    const colourAt = (e: Expr, source: string, cell?: Override["condition"]): ColourValue | undefined => {
      // a width entry's value is read at the width's lower edge, the modes it does not name at their defaults
      const edge = cell?.at && px(cell.at);
      const c = edge ? seedColour(e, from, 0, { mode: { ...defaults, ...cell!.mode } }, { px: edge[0], range: px }) : seedColour(e, from, 0, cell);
      if (!c && !said.has(source)) {
        said.add(source);
        const ring = seedRing(seed, from);
        report(
          source,
          ring ? `${seed}'s seed reads its own steps: ${ring.join(" → ")}` : `the table curve reads the lightness of ${seed}, which has no colour here`,
          ring ? "seed it from a colour" : 'write the seed as a colour, a reference to one or a function of one, or use curve: "linear"',
        );
      }
      return c;
    };
    /** An explicit anchor is one of the labels the cell makes, and is not pinned there (a pinned label is never the anchor); one a merge carried may be pinned: the pin wins. */
    const checkAnchor = (a: unknown, d: Record<string, unknown>, path: string, carried: boolean): void => {
      if (typeof a !== "number") return;
      if (!labelsOf(d).includes(a)) report(path, `the anchor ${a} is not one of the ladder's labels`, "anchor a label the ladder makes");
      else if (!carried && String(a) in pinsOf(d)) report(path, `the anchor ${a} is a pinned label, and a pinned label is never the anchor`, "anchor a label that is not in at, or remove the pin");
    };

    // the palette's anchor: where the palette is defined (Q317), and the row of T read there (P2)
    let anchor: number | undefined;
    let row: Row = TABLE;
    if (curve === "table") {
      const parent = typeof base["anchorFrom"] === "string" ? parseColour(base["anchorFrom"]) : undefined;
      if (parent && parent.kind !== "colour") report(`${where}.anchorFrom`, `anchorFrom ${JSON.stringify(base["anchorFrom"])} is not a colour`, "remove it: Refract sets this key itself when a child theme changes a parent's seed");
      const defined = parent?.kind === "colour" ? normalizeColour(parent.colour, { seed: false }).colour : colourAt(from.token.value, where);
      if (!defined) return [];
      ({ anchor, row } = anchorOf(base, defined));
      for (const l of labels) if (!(l in TABLE) && !(String(l) in pinsOf(base))) report(`${where}.labels`, `the label ${l} is not in the table curve (${Object.keys(TABLE).join(", ")}) and has no pin`, `pin it in at (at: { ${l}: "#…" }), or use curve: "linear"`);
      checkAnchor(base["anchor"], base, `${where}.anchor`, base["anchorFrom"] !== undefined);
    }

    /** One cell's step: its pin, the seed at the anchor, or the curve's derivation. */
    const stepOf = (label: number, d: Record<string, unknown>, source: string, place: StepPlace): Expr | undefined => {
      const pin = pinsOf(d)[String(label)];
      if (pin !== undefined) return pinExpr(pin, seed, `${source}.at.${label}`, report);
      return LADDER_CURVES[curve].step(label, place);
    };
    const range = (d: Record<string, unknown>): readonly [number, number] | undefined => (Array.isArray(d["lightness"]) ? (d["lightness"] as [number, number]) : undefined);
    const placeOf = (d: Record<string, unknown>, colour: ColourValue | undefined, cellAnchor: number | undefined): StepPlace => ({ seed, ...(curve === "table" ? { ...(colour && { lightness: colour.l * 100 }), anchor: cellAnchor, row } : { range: range(d) }) });
    /**
     * C44: a seed nearer a label two or more own labels from the anchor, or past the end of the table on a side where labels sit between it and white (black): the steps there get squeezed
     *. The row's own values are printed. A re-seed or a first seed warns; a mode value is a note.
     */
    const farSeed = (colour: ColourValue, k: number, path: string, level: "warning" | "note", cell = "here"): void => {
      const tLabels = labels.filter((l) => l in TABLE);
      const [L, j, ki] = [colour.l * 100, nearestLabel(tLabels, row, colour.l * 100), tLabels.indexOf(k)];
      if (j === undefined || ki < 0) return;
      const [first, last] = [tLabels[0]!, tLabels[tLabels.length - 1]!];
      const past = L > row[first]! + 1e-9 && ki > 0 ? "lighter" : L < row[last]! - 1e-9 && ki < tLabels.length - 1 ? "darker" : undefined;
      const far = Math.abs(tLabels.indexOf(j) - ki) >= 2;
      if (!far && !past) return;
      const lighter = far ? row[j]! > row[k]! : past === "lighter";
      const squeezed = tLabels.filter((l) => (lighter ? row[l]! > row[k]! : row[l]! < row[k]!));
      const span = `${squeezed[0]}–${squeezed[squeezed.length - 1]}`;
      const side = lighter ? "white" : "black";
      const end = lighter ? first : last;
      const problem = far
        ? `this seed (lightness ${places(L, 1)}) is much ${lighter ? "lighter" : "darker"} than the step it replaces (${k}, lightness ${row[k]}): it is nearest ${j}, and roles that read steps ${span} get squeezed between it and ${side}`
        : `this seed (lightness ${places(L, 1)}) is ${lighter ? "lighter" : "darker"} than the ${lighter ? "lightest" : "darkest"} step of the table (${end}, lightness ${row[end]}), and roles that read steps ${span} get squeezed between it and ${side}`;
      const fix = far && j !== k ? `fine if intended; to have the roles follow it, set ladder: { anchor: ${j} } ${cell} (the step this colour should be)` : "fine if intended; a seed inside the table's lightness range keeps the table's spacing";
      context.report({ ...message("value.far-seed", path, problem, fix), level });
    };

    const own = curve === "table" ? colourAt(from.token.value, where) : undefined;
    const ownPlace = placeOf(base, own, anchor);
    // a harmony member's seed is its source's turned: the far-seed finding is the source's, said once there (the member names it as its origin in `extensions`)
    const member = isPlain(from.token.extensions?.["com.refractkit.profile"]) && "source" in (from.token.extensions["com.refractkit.profile"] as object);
    if (curve === "table" && own && !member) farSeed(own, anchor!, from.token.source ?? where, "warning");
    // the cells: the token's mode values, then those of the token its seed refers to that the token does not write itself (Q663)
    const inCells: InCell[] = from.token.overrides.map((o) => ({ o, u: o.generators?.find((g) => g.key === "ladder") }));
    const seen = new Set(inCells.map((c) => JSON.stringify(c.o.condition)));
    for (let e = from.token.value, depth = 0; e.kind === "ref" && depth < 16; depth++) {
      const t = from.lookup?.(e.path);
      if (!t) break;
      for (const o of t.overrides) {
        const key = JSON.stringify(o.condition);
        if (seen.has(key)) continue;
        seen.add(key);
        inCells.push({ o: { condition: o.condition, value: o.value, source: o.source }, inherited: t.generators?.some((g) => g.key === "ladder") ? "ladder" : "plain" });
      }
      e = t.value;
    }
    const cells = inCells.map(({ o, u, inherited }): LadderCell => {
      const source = u?.source ?? o.source;
      const entry = u ? ladderData(u.data) : {};
      if (u && "curve" in entry && ladderCurve(u.data) !== curve) report(u.source, `a mode entry cannot change the ladder's curve (${curve})`, "write the curve on the token");
      if (u) {
        // the rules that read the curve, on the merged form: the entry takes the token's curve
        const v = { ...entry, curve };
        for (const i of [...anchorUnderLinear(v), ...lightnessUnderTable(v), ...Object.keys(isPlain(entry["at"]) ? entry["at"] : {}).flatMap((k) => outside(Number(k), curve, ["at", k]))]) report(`${u.source}.${(i.path ?? []).join(".")}`, i.text!.problem, i.text!.fix ?? "");
      }
      const d = u ? overLadder(base, entry) : base;
      if (u) for (const l of labelsOf(d)) if (!labels.includes(l)) report(u.source, `${l} is a label the entry adds, and a mode never adds a token`, `write ${seed}.ladder with ${l} first, then its pin for this mode`, "build.token-mode-adds");
      const explicit = typeof entry["anchor"] === "number" ? entry["anchor"] : undefined;
      if (curve === "table") checkAnchor(explicit, d, `${source}.anchor`, false);
      const colour = curve === "table" ? colourAt(o.value, source, o.condition) : undefined;
      const k = explicit ?? anchor;
      // said once, at the key written: an inherited cell of a seed that is a ladder is that ladder's to say, one of a plain seed is said at this ladder (not at the seed's own `.base`)
      if (curve === "table" && colour && k !== undefined && !member && inherited !== "ladder") farSeed(colour, k, inherited === undefined ? source : where, "note", "in this mode's entry (modes.<mode>.<value>.ladder)");
      return { o, d, source, place: placeOf(d, colour, k), skip: curve === "table" && !colour };
    });
    const atBase = { d: base, source: where, place: ownPlace, skip: false };
    // again until none is missing: a cell where an on/off mode is off can't name it, so it can take a place where the mode is on
    for (let more = curve === "table" && own ? 3 : 0; more > 0; more--) {
      const found = missingCells(from, context, cells, atBase);
      cells.push(...found);
      if (found.length === 0) break;
    }
    const made: Token[] = [];
    for (const label of labels) {
      const value = stepOf(label, base, where, ownPlace);
      if (!value) continue;
      const text = JSON.stringify(value);
      const at = (c: Omit<LadderCell, "o">): Expr | undefined => (c.skip || !labelsOf(c.d).includes(label) ? undefined : stepOf(label, c.d, c.source, c.place));
      const all = cells.flatMap((c) => {
        const e = at(c);
        // a cell worked out for the seed's sake says nothing where the step is the one it would hide
        return e && !(c.was && JSON.stringify(e) === JSON.stringify(at(c.was) ?? value)) ? [{ condition: c.o.condition, value: e, source: c.source }] : [];
      });
      // an entry equal to the base is left out, but where another one would apply in its place
      const says = all.map((o) => JSON.stringify(o.value) !== text);
      const overrides: Override[] = all.filter((o, i) => says[i] || all.some((x, j) => says[j] && hides(x.condition, o.condition, px, j < i)));
      made.push({ path: `${seed}.${label}`, kind: from.token.kind, value, overrides, source: where, rawPath: where });
    }
    return made;
  };
