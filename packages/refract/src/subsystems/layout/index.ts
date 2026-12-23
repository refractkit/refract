// layout (ADR 0008 d1): the length scales, the aspect ratio, and core's structure settings (A0002.13).
import { kw, rows } from "../../core/catalogue.js";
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
/** width, height and their limits: `screen` follows the axis, a minimum takes `auto`, a maximum `none`. */
const BOX = "full=100% min=min-content max=max-content fit=fit-content";
const sized = (screen: string, short: string, last = "auto", extra = "") => ({
  kind: "length", domains: ["layout.sizes", "layout.spacing"], family: "sizing", shorts: [short], keywords: { ...kw(`${BOX} ${last} ${extra}`.trim()), screen },
}) as const;

export const layout = defineSubsystem({
  key: "layout",
  catalogue: {
    ...rows("padding:p paddingInline:px paddingBlock:py paddingTop:pt paddingRight:pr paddingBottom:pb paddingLeft:pl paddingInlineStart:ps paddingInlineEnd:pe gap:gap columnGap:gap-x rowGap:gap-y", { ...SP, family: "spacing" }),
    ...rows("margin:m marginInline:mx marginBlock:my marginTop:mt marginRight:mr marginBottom:mb marginLeft:ml marginInlineStart:ms marginInlineEnd:me", { ...SP, family: "spacing", keywords: AUTO, negative: true }),
    ...rows("inset:inset insetInline:inset-x insetBlock:inset-y top:top right:right bottom:bottom left:left insetInlineStart:start insetInlineEnd:end", { ...SP, family: "layout", keywords: AUTO, negative: true }),
    // `size` sets both axes: listed on the first property (F5)
    width: { ...sized("100vw", "w", "auto", "1-2=50% 1-3=33.333333% 2-3=66.666667% 1-4=25% 3-4=75%"), shorts: ["w", { short: "size", properties: ["width", "height"], keywords: kw(`${BOX} auto`) }] },
    height: sized("100vh", "h"),
    minWidth: sized("100vw", "min-w"),
    maxWidth: sized("100vw", "max-w", "none"),
    minHeight: sized("100vh", "min-h"),
    maxHeight: sized("100vh", "max-h", "none"),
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
