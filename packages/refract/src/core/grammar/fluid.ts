// The `fluid` key of a scaled length slot (A0002.9, decisions 6 and 9; step 77): a range and the large end's parameters,
//   fluid: { from?, to?, base?, ratio?, follow? }
// and, for one token between two steps (Q486), a reference's own key: { ref, fluid: { to?, from?, follow?, value } }.
// Shape only: that a breakpoint named here exists, that `from` is before `to`, and what the clamp prints are the model's.
import { arr, choice, def, nil, num, obj, oneOf, opt, req, str } from "../schema/builder.js";
import type { AnyNode, DefNode, IssueText, ObjNode, RefineIssue } from "../schema/builder.js";
import { ratio } from "./scale.js";
import { ALIAS, literalText, tokenPath } from "./values.js";
import type { Source, ValueForms } from "./values.js";

const NAME = "[A-Za-z0-9][A-Za-z0-9_-]*";
const EDGE_WHAT = 'a breakpoint name, a width (480, "40rem") or a container size ("@card/md")';
/** A breakpoint name (not a bare length), a px or rem width, or `@<container>/<size>`. */
const EDGE = new RegExp(`^(?:(?![0-9.]+(?:px|rem|em|vw)?$)${NAME}|[0-9]+(?:\\.[0-9]+)?(?:px|rem)|@${NAME}/${NAME})$`);
const PX = /^([0-9]+(?:\.[0-9]+)?)px$/;

const edge = def("FluidEdge", () =>
  choice(
    [
      [{ type: "number" }, num({ gt: 0, rangeMsg: (v) => ({ problem: `a width of ${v} is not above 0`, fix: "write a px width above 0 (480), or a breakpoint name", code: "shape.out-of-range" }) })],
      [
        { type: "string" },
        str({
          pattern: EDGE,
          what: EDGE_WHAT,
          patternMsg: (v) => ({
            problem: `${JSON.stringify(v)} is not a breakpoint name, a width or a container size`,
            fix: `write ${EDGE_WHAT}`,
            code: "shape.wrong-form",
          }),
        }),
      ],
    ],
    { expect: EDGE_WHAT },
  ),
);

const follow = oneOf(["viewport", "container"] as const, {
  msg: (v) => ({ problem: `follow ${JSON.stringify(v)} is not a range to follow`, fix: 'write "viewport" (the default) or "container"' }),
});

const px = (v: unknown): number | undefined => (typeof v === "number" ? v : typeof v === "string" ? Number(PX.exec(v)?.[1]) || undefined : undefined);

const WRONG = (problem: string, fix: string): RefineIssue["text"] => ({ problem, fix, code: "shape.wrong-form" });

/** The rules a range shares (the key form and the one-token form): what `follow` needs, and a range that is a point. */
const rangeRule = (v: Record<string, unknown>): readonly RefineIssue[] => {
  const out: RefineIssue[] = [];
  const container = v["follow"] === "container";
  if (container) {
    if (v["from"] === undefined || v["to"] === undefined)
      out.push({ path: ["follow"], text: WRONG('follow: "container" needs both from and to', 'write the range in px or container sizes (from: "@card/sm", to: "@card/lg"); the breakpoints are the viewport\'s') });
    for (const k of ["from", "to"]) {
      const e = v[k];
      if (typeof e === "string" && !e.startsWith("@") && !PX.test(e))
        out.push({ path: [k], text: WRONG(`${JSON.stringify(e)} is a viewport size, and this range follows a container`, 'write px (480, "480px") or a container size ("@card/md"), or remove follow: "container"') });
    }
  } else {
    for (const k of ["from", "to"]) {
      const e = v[k];
      if (typeof e === "string" && e.startsWith("@")) out.push({ path: [k], text: WRONG(`${JSON.stringify(e)} is a container size, and this range follows the viewport`, 'write follow: "container" beside it, or a breakpoint name or width') });
    }
  }
  const a = px(v["from"]);
  const b = px(v["to"]);
  if (a !== undefined && b !== undefined) {
    if (a === b) out.push({ path: ["to"], text: WRONG(`from and to are both ${a}px: the range is a point`, "write a larger to, or remove fluid") });
    else if (a > b) out.push({ path: ["from"], text: WRONG(`from (${a}px) is after to (${b}px)`, "write the range from the smaller width to the larger") });
  }
  return out;
};
const RULE = { reads: ["from", "to", "follow"], rule: rangeRule } as const;

const SHARED = (k: string): IssueText => ({ problem: `${k} is shared with the small end`, fix: "set it on scale" });
const NO_PAIR_PARAM = (k: string): IssueText => ({ problem: `a fluid between two steps takes no ${k}: its ends are the reference and value`, fix: "remove it, or write fluid on the token with base and scale" });

/** Both ends of one size are tokens: what to write in place of two numbers. */
const TWO_TOKENS = 'give both ends a token and point at them: { ref: "layout.sizes.small", fluid: { value: ref("layout.sizes.large") } }; or write the text yourself: "clamp(40px, 2rem + 2vw, 72px)"';
export const ONE_SIZE: IssueText = { problem: "fluid makes the steps of a scale grow, and this token has none", fix: TWO_TOKENS };
const ONE_TOKEN_ONLY: IssueText = { problem: "value is for one token between two steps", fix: 'write it on a reference: { ref: ref("layout.spacing.md"), fluid: { to: "xl", value: ref("layout.spacing.2xl") } }' };
const rangeKeys = { from: opt(edge), to: opt(edge), follow: opt(follow) };

const FLUID_HINT = 'write the range: fluid: { to: "xl", base: 20 } (base or ratio is the large end)';
const LARGE_END = {
  reads: ["base", "ratio"],
  rule: (v: Record<string, unknown>): readonly RefineIssue[] =>
    v["base"] === undefined && v["ratio"] === undefined ? [{ text: WRONG("this fluid sets no large end, so nothing is fluid", 'set the large end: base or ratio (fluid: { to: "xl", base: 20 })') }] : [],
} as const;

/** `root`: a full theme's token says its large end (a mode entry or a child theme may leave it to the parent's). */
const fluidObj = (root: boolean): ObjNode =>
  obj(
    { ...rangeKeys, base: opt(num({ gt: 0, rangeMsg: (v) => ({ problem: `a fluid base of ${v} is not above 0`, fix: "write the large end's seed as a number above 0 (20)", code: "shape.out-of-range" }) })), ratio: opt(ratio) },
    {
      what: "a fluid range",
      where: "a fluid range (keys: from, to, base, ratio, follow)",
      typeHint: () => FLUID_HINT,
      deny: { value: ONE_TOKEN_ONLY, factors: SHARED("factors"), steps: SHARED("steps"), anchor: SHARED("anchor"), precision: SHARED("precision") },
      // Only `value` is a key in the TS type: it keeps `{ base: 16, fluid: { to, value } }` an error there; the others are messages.
      tsDeny: ["value"],
      refine: root ? [RULE, LARGE_END] : RULE,
      // the schema states the large end as well (the runtime message is LARGE_END's)
      ...(root && { jsonRules: [{ anyOf: [{ required: ["base"], properties: { base: true } }, { required: ["ratio"], properties: { ratio: true } }] }] }),
    },
  );

const pairObj = (forms: ValueForms, source: Source): ObjNode => {
  const end = forms.parts.refOnly("FluidEnd", { problem: "the large end is a reference alone", fix: "give a derived end its own token and ref() it", code: "value.derivation-place" }, TWO_TOKENS);
  // In JSON the end is also DTCG's alias string (decision 7).
  const alias = str({
    pattern: ALIAS,
    what: "a reference",
    tsType: "`{${string}}`",
    patternMsg: (v) => (/^\{[^{}]*\}$/.test(v) ? literalText(v, source) : { problem: `${JSON.stringify(v)} is not a reference`, fix: 'write { ref: "layout.spacing.2xl" }' }),
  });
  const value = source === "json" ? def("FluidEndJson", () => choice([[{ type: "string" }, alias], [{ has: ["ref"] }, end]], { expect: "a reference" }), { atomic: true }) : end;
  return obj(
    { ...rangeKeys, value: req(value, 'name the large end (fluid: { to: "xl", value: ref("layout.spacing.2xl") })') },
    {
      what: "a fluid between two steps",
      where: "a fluid between two steps (keys: from, to, follow, value)",
      typeHint: () => 'write the range and its end: fluid: { to: "xl", value: ref("layout.spacing.2xl") }',
      deny: { base: NO_PAIR_PARAM("base"), ratio: NO_PAIR_PARAM("ratio"), factors: SHARED("factors"), steps: SHARED("steps"), anchor: SHARED("anchor"), precision: SHARED("precision") },
      tsDeny: [],
      refine: RULE,
    },
  );
};

/** A def whose partial also takes `null` (a child theme removes the inherited fluid). */
const nullable = (name: string, n: DefNode): DefNode => {
  let part: DefNode | undefined;
  return { ...n, name, partial: () => (part ??= def(`${name}Partial`, () => choice([[{ type: "null" }, nil()], [{ else: true }, n.get().partial?.() ?? n.get()]]))) };
};

/** The `fluid` key of a scaled length slot. In a child theme `null` removes it. */
export const fluid: AnyNode = nullable("Fluid", def("Fluid", () => fluidObj(true)));
/** The `fluid` key of a mode entry: `null` removes the inherited one in a full theme too. */
export const fluidEntry: AnyNode = def("FluidEntry", () => choice([[{ type: "null" }, nil()], [{ else: true }, def("FluidRange", () => fluidObj(false))]], { expect: "a fluid range, or null to remove it", typeHint: () => FLUID_HINT }));

const pairs = new Map<ValueForms, DefNode>();
/**
 * A reference with the `fluid` key, for a scaled slot: `{ ref, modifiers?, fluid?: { to?, value } }`. It takes the
 * place of the plain reference in the slot's values. Atomic, as the reference is.
 */
export const fluidReference = (forms: ValueForms, source: Source): DefNode => {
  let n = pairs.get(forms);
  if (!n) {
    n = def(
      "FluidReference",
      () =>
        obj(
          { ref: req(tokenPath("a token path")), modifiers: opt(arr(forms.parts.modifier)), fluid: opt(def("FluidPair", () => pairObj(forms, source))) },
          { what: "a reference", where: "a reference (keys: ref, modifiers, fluid)" },
        ),
      { atomic: true },
    );
    pairs.set(forms, n);
  }
  return n;
};
