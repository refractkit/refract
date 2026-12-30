// layout (ADR 0008 d1): the length scales, the aspect ratio, and core's structure settings (A0002.13).
import { kw, rows, V023 } from "../../core/catalogue.js";
import { literalOf, ratioString, structures } from "../../core/grammar/index.js";
import { numberOptions, subKind } from "../../core/kinds.js";
import type { SubKindData } from "../../core/kinds.js";
import { defineSubsystem, keys, setting, token } from "../../core/subsystem.js";
import { structures as generate, structureClash } from "./structures.js";

// the row says it once: the grammar's number case and the kind's check read it
const RATIO: SubKindData = { base: "number", what: "an aspect ratio", above: 0, pattern: /^\s*[0-9.]+\s*\/\s*[0-9.]+\s*$/ };
const aspectRatio = literalOf({ string: ratioString, anyText: true, number: numberOptions(RATIO) });

const length = { extras: keys({ scale: "length", unit: ["px", "rem"], live: true, fluid: true }), entryExtras: keys({ scale: "length", fluid: "entry" }) };

const SP = { kind: "length", domains: ["layout.spacing"] } as const;
const AUTO = kw("auto");
// scroll margins and paddings have a family of their own: `utilities: { spacing: true }` prints none
const scroll = (word: string, k: string): string => ["", "Inline:x", "Block:y", "Top:t", "Right:r", "Bottom:b", "Left:l", "InlineStart:s", "InlineEnd:e", "BlockStart:bs", "BlockEnd:be"]
  .map((x) => x.split(":")).map(([side, c = ""]) => `scroll${word}${side}:scroll-${k}${c}`).join(" ");
/** `flex-basis` and `width` write the same fractions. */
const FRACTIONS = "1-2=50% 1-3=33.333333% 2-3=66.666667% 1-4=25% 3-4=75%";
/** width, height and their limits: `screen` follows the axis, a minimum takes `auto`, a maximum `none`. */
const BOX = "full=100% min=min-content max=max-content fit=fit-content";
const sized = (screen: string, short: string, last = "auto", extra = "") => ({
  kind: "length", domains: ["layout.sizes", "layout.spacing"], family: "sizing", shorts: [short], keywords: { ...kw(`${BOX} ${last} ${extra}`.trim()), screen },
}) as const;

export const layout = defineSubsystem({
  key: "layout",
  catalogue: {
    ...rows("padding:p paddingInline:px paddingBlock:py paddingTop:pt paddingRight:pr paddingBottom:pb paddingLeft:pl paddingInlineStart:ps paddingInlineEnd:pe gap:gap columnGap:gap-x rowGap:gap-y", { ...SP, family: "spacing" }),
    ...rows("paddingBlockStart:pbs paddingBlockEnd:pbe", { ...SP, ...V023, family: "spacing" }),
    ...rows("margin:m marginInline:mx marginBlock:my marginTop:mt marginRight:mr marginBottom:mb marginLeft:ml marginInlineStart:ms marginInlineEnd:me", { ...SP, family: "spacing", keywords: AUTO, negative: true }),
    ...rows("marginBlockStart:mbs marginBlockEnd:mbe", { ...SP, ...V023, family: "spacing", keywords: AUTO, negative: true }),
    ...rows("inset:inset insetInline:inset-x insetBlock:inset-y top:top right:right bottom:bottom left:left insetInlineStart:start insetInlineEnd:end", { ...SP, family: "layout", keywords: AUTO, negative: true }),
    ...rows("insetBlockStart:inset-bs insetBlockEnd:inset-be", { ...SP, ...V023, family: "layout", keywords: AUTO, negative: true }),
    ...rows(scroll("Margin", "m"), { ...SP, ...V023, family: "scroll", negative: true }),
    ...rows(scroll("Padding", "p"), { ...SP, ...V023, family: "scroll" }),
    // `size` sets both axes: listed on the first property (F5)
    width: { ...sized("100vw", "w", "auto", FRACTIONS), shorts: ["w", { short: "size", properties: ["width", "height"], keywords: kw(`${BOX} auto`) }] },
    height: sized("100vh", "h"),
    minWidth: sized("100vw", "min-w"),
    maxWidth: sized("100vw", "max-w", "none"),
    minHeight: sized("100vh", "min-h"),
    maxHeight: sized("100vh", "max-h", "none"),
    minInlineSize: { ...sized("100vw", "min-inline"), ...V023 },
    maxInlineSize: { ...sized("100vw", "max-inline", "none"), ...V023 },
    minBlockSize: { ...sized("100vh", "min-block"), ...V023 },
    maxBlockSize: { ...sized("100vh", "max-block", "none"), ...V023 },
    flexBasis: { ...V023, kind: "length", domains: ["layout.sizes", "layout.spacing"], family: "layout", shorts: ["basis"], keywords: kw(`auto full=100% ${FRACTIONS}`) },
    order: { ...V023, kind: "number", family: "layout", shorts: ["order"], keywords: kw("first=-9999 last=9999"), negative: true, bare: "number", bareRange: { int: true } },
    aspectRatio: { kind: "ratio", domains: ["layout.aspectRatio"], family: "layout", shorts: ["aspect"], keywords: kw("auto square=1/1 video=16/9") },
  },
  kinds: { ratio: { literal: aspectRatio, ...subKind(RATIO) } },
  structures: generate,
  checks: { structureClash: { sort: "build", run: structureClash } },
  schema: {
    spacing: token("length", { hints: ["spacing", "spacings", "space", "spaces", "spacer", "spacers", "gap", "padding", "margin", "inset"], ...length, namespace: "spacing" }),
    gutters: token("length", { hints: ["gutter", "gutters"], ...length, namespace: "gutter" }),
    sizes: token("length", { hints: [], weakHints: ["size", "sizes", "width", "height"], ...length, min: 0, namespace: "sizes" }),
    aspectRatio: token("ratio", { hints: ["aspect-ratio", "aspect-ratios", "aspect", "ratio", "ratios"], namespace: "aspect" }),
    columns: setting((s) => structures(s).columns),
    stacks: setting((s) => structures(s).stacks),
    grids: setting((s) => structures(s).grids),
    container: setting((s) => structures(s).container),
  },
});
