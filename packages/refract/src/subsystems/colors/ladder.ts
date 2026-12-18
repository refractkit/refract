// The colour slot's generator data (A0002.9, step 72 section 2.1): `ladder` and `harmony`. Shapes only; what a curve
// produces is M1.T3.S7/S14's, and the cross-key rules (a label not in the table must be in `at`; the anchor is not
// pinned) are the model's (M1.T3.S14).
import { arr, choice, def, generates, isPlain, lit, nearest, num, obj, oneOf, opt, rec, req, str } from "../../core/schema/index.js";
import type { GeneratedNames, GeneratorFrom, IssueText, RefineIssue } from "../../core/schema/index.js";
import { name } from "../../core/grammar/index.js";

/** The labels of the default (`table`) ladder, and the labels an `anchor` may name. */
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
 * `open`: the `linear` curve with no `labels` makes a default set the grammar does not state (ADR 0002 decision 9 gives it only in examples), so its steps may exist.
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

/** `ladder: true | "<colour>" | { curve?, labels?, at?, anchor?, lightness? }` (A0006.5 keeps `ladder: false` and `ladder: {}` as errors). */
export const LADDER = generates({ names: ladderNames, hint: "ladder: true" }, def("Ladder", () =>
  choice(
    [
      [{ type: "boolean" }, lit(true, { msg: () => ({ problem: "ladder: false is not a setting", fix: "remove ladder (a colour has no ladder until it says so)" }) })],
      [{ type: "string" }, str({ what: "a seed colour" })],
      [
        { type: "object" },
        obj(
          {
            curve: opt(oneOf(["table", "linear"] as const)),
            labels: opt(arr(label, { minItems: { n: 1, msg: { problem: "an empty labels list", fix: "list the labels (labels: [100, 500, 900]), or remove labels for the default eleven", code: "shape.empty" } }, unique: (v) => ({ problem: `the label ${String(v)} is listed twice`, fix: "list each label once" }) })),
            at: opt(rec(labelKey, colorAt, { what: "a map of labels to pins" })),
            anchor: opt(oneOf(LADDER_LABELS)),
            // set by a child merge, not written by hand: the seed the parent's palette had before the child re-seeded it, so the anchor is read from that seed (Q317)
            anchorFrom: opt(str({ what: "the parent's seed colour" })),
            lightness: opt(arr(num({ min: 0, max: 100 }), { minItems: { n: 2, msg: LIGHTNESS_TWO }, maxItems: { n: 2, msg: LIGHTNESS_TWO } })),
          },
          {
            what: "a ladder",
            where: "a ladder (keys: curve, labels, at, anchor, anchorFrom, lightness)",
            minProps: { n: 1, msg: { problem: "an empty ladder", fix: "write ladder: true for the default ladder (50–950)", code: "shape.empty" } },
            // Each rule reads only its own keys, so a bad pin and a bad label are reported in one run.
            refine: [
              { reads: ["curve", "labels"], rule: (v) => ((v["labels"] as number[] | undefined) ?? []).flatMap((l, i) => outside(l, curveOf(v), ["labels", i])) },
              { reads: ["curve", "at"], rule: (v) => Object.keys((v["at"] as object | undefined) ?? {}).flatMap((k) => outside(Number(k), curveOf(v), ["at", k])) },
              {
                reads: ["curve", "anchor"],
                rule: (v) => (curveOf(v) === "linear" && v["anchor"] !== undefined ? [{ path: ["anchor"], text: { problem: "the linear curve has no anchor (the seed stays the unnumbered token)", fix: 'remove anchor, or use curve: "table"' } }] : []),
              },
              {
                reads: ["curve", "lightness"],
                rule: (v) => {
                  const light = v["lightness"] as number[] | undefined;
                  if (!light) return [];
                  const out: RefineIssue[] = [];
                  if (curveOf(v) === "table") out.push({ path: ["lightness"], text: { problem: "lightness belongs to the linear curve", fix: 'add curve: "linear", or remove lightness' } });
                  if (!(light[1]! < light[0]!)) out.push({ path: ["lightness"], kind: "range", text: { problem: `lightness [${light.join(", ")}] has lo not below hi`, fix: "write [hi, lo] with 0 ≤ lo < hi ≤ 100 (lightness: [96, 10])" } });
                  return out;
                },
              },
            ],
          },
        ),
      ],
    ],
    { expect: "true, a seed colour or a ladder object" },
  ),
));

/** The harmony schemes and how many colours each takes (0.1's schemes; M1.T3.S13 rotates them). */
export const HARMONY = { complement: 1, analogous: 2, "split-complement": 2, triadic: 2, tetradic: 3 } as const;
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
  const count = HARMONY[scheme as keyof typeof HARMONY];
  const members = Array.isArray(written) ? written.map(String) : count === 1 ? [scheme] : Array.from({ length: count }, (_, i) => `${scheme}${i + 1}`);
  const ladder = from.generators.find((g) => g.key === "ladder");
  const steps = ladder ? ladderLabels(ladder.data) : undefined;
  const paths: string[] = [];
  const open: string[] = [];
  for (const m of members) {
    const at = `${from.path}-${m}`;
    paths.push(at, ...(steps?.labels ?? []).map((l) => `${at}.${l}`));
    if (steps?.open) open.push(at);
  }
  return { paths, ...(open.length > 0 && { open }) };
}

/** `harmony: <scheme> | { <scheme>: string[] }`: the list is as long as the scheme's members. */
export const HARMONY_NODE = generates({ names: harmonyNames }, def("Harmony", () =>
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
));
