// What core itself registers (ADR 0008 decisions 1, 3, 5): one hook-shaped record, so the registry's uniqueness check, the generator selection and the scale grammar read
// the same names (`registry.ts` wraps it as the pseudo-subsystem `core`). A leaf module (it imports only the function table, itself a leaf), so the grammar can read it.
// `modular` and `multiples` are built (M1.T3.S7, `generators/scale.ts`); PROVISIONAL: `fluid` is a stub until M1.T3.S15 and their names and the selection are real.
import { kw, rows } from "./catalogue.js";
import { CORE_FUNCTION_SPECS } from "./functions/core-functions.js";
import { expandScale, scaleForm } from "./generators/scale.js";
import type { CatalogueEntry } from "./subsystem.js";

const stub = (): never[] => [];

/** The `curve` a scale's data selects: written, else `multiples` when it has `factors`, else `modular` (spec 72: `scale: 1.25`, `"major-third"`, `{ ratio }`, `{ factors }`); one inference, `scaleForm`'s. */
export const scaleCurve = (data: unknown): string | undefined => scaleForm(data)?.curve ?? "modular";

export const CORE_GENERATORS = {
  modular: { for: "scale", curveOf: scaleCurve, modes: true, expand: expandScale },
  multiples: { for: "scale", curveOf: scaleCurve, modes: true, expand: expandScale },
  fluid: { for: "fluid", curveOf: () => "fluid", expand: stub }, // stub
} as const;

/** Core's four derivation functions (`multiply`, `add`, `pow`, `round`), with their arguments, kind rules and JS forms (M1.T3.S5). */
export const CORE_FUNCTIONS = CORE_FUNCTION_SPECS;

/** The base catalogue: the properties no subsystem is about (ADR 0008 decision 3): keyword-only ones with their classes, and kind-only rows (a number prints px, no default domain). */
const LENGTH = { kind: "length" } as const;
const SELF = (keywords: string, base: CatalogueEntry = {}): CatalogueEntry => ({ ...base, keywords: kw(keywords) });
const OVERFLOW = kw("auto hidden clip visible scroll");
export const CORE_CATALOGUE: Readonly<Record<string, CatalogueEntry>> = {
  display: SELF("block inline-block inline flex inline-flex grid inline-grid hidden=none contents", { family: "layout" }),
  position: SELF("static relative absolute fixed sticky", { family: "layout" }),
  ...rows("overflow:overflow overflowX:overflow-x overflowY:overflow-y", { keywords: OVERFLOW, family: "layout" }),
  cursor: SELF("pointer default not-allowed", { shorts: ["cursor"], family: "interaction" }),
  userSelect: SELF("none text all", { shorts: ["select"], family: "interaction" }),
  pointerEvents: SELF("none auto", { shorts: ["pointer-events"], family: "interaction" }),
  flexDirection: SELF("flex-row=row flex-col=column flex-row-reverse=row-reverse flex-col-reverse=column-reverse", { family: "layout" }),
  flexWrap: SELF("flex-wrap=wrap flex-nowrap=nowrap", { family: "layout" }),
  flex: SELF("flex-1=1_1_0% flex-auto=1_1_auto flex-none=none", { family: "layout" }),
  flexGrow: SELF("grow=1", { kind: "number", family: "layout" }),
  flexShrink: SELF("shrink-0=0", { kind: "number", family: "layout" }),
  order: { kind: "number" },
  alignItems: SELF("items-start=flex-start items-end=flex-end items-center=center items-baseline=baseline items-stretch=stretch", { family: "layout" }),
  justifyContent: SELF("justify-start=flex-start justify-end=flex-end justify-center=center justify-between=space-between justify-around=space-around justify-evenly=space-evenly", { family: "layout" }),
  alignSelf: SELF("self-auto=auto self-start=flex-start self-end=flex-end self-center=center self-stretch=stretch", { family: "layout" }),
  visibility: SELF("visible invisible=hidden collapse", { family: "layout" }),
  objectFit: SELF("object-contain=contain object-cover=cover object-fill=fill object-none=none object-scale-down=scale-down", { family: "layout" }),
  // colour longhands: kind-only (a colour token, no domain)
  ...rows("borderTopColor borderRightColor borderBottomColor borderLeftColor borderInlineColor borderBlockColor borderBlockStartColor borderBlockEndColor borderInlineStartColor borderInlineEndColor columnRuleColor textEmphasisColor", { kind: "colour" }),
  ...rows(
    "flexBasis blockSize inlineSize minBlockSize maxBlockSize minInlineSize maxInlineSize marginBlockStart marginBlockEnd paddingBlockStart paddingBlockEnd insetBlockStart insetBlockEnd " +
      "borderBlockStartWidth borderBlockEndWidth borderInlineStartWidth borderInlineEndWidth borderStartStartRadius borderStartEndRadius borderEndStartRadius borderEndEndRadius " +
      "textIndent textUnderlineOffset textDecorationThickness columnWidth " +
      ["scrollMargin", "scrollPadding"].map((p) => ["", "Top", "Right", "Bottom", "Left", "Block", "BlockStart", "BlockEnd", "Inline", "InlineStart", "InlineEnd"].map((s) => p + s).join(" ")).join(" "),
    LENGTH,
  ),
};
