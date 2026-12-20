// borders (ADR 0008 d1): stroke widths, radii, offsets and styles.
import { colourRow, kw, rows } from "../../core/catalogue.js";
import { keywordString, literalOf } from "../../core/grammar/index.js";
import { keywordProblem, printText } from "../../core/kinds.js";
import { defineSubsystem, keys, token } from "../../core/subsystem.js";

const STYLES = ["none", "hidden", "dotted", "dashed", "solid", "double", "groove", "ridge", "inset", "outset"] as const;
const strokeStyle = literalOf({ string: (s) => keywordString(s, STYLES, "a border style keyword"), anyText: true, numberFix: `write one of: ${STYLES.join(", ")}` });

const TL = "borderTopLeftRadius";
const RADIUS = { kind: "length", domains: ["borders.radius"], family: "radii", keywords: kw("none=0 full=9999px") } as const;
const length = { extras: keys({ scale: "length", unit: ["px", "rem"], live: true, fluid: true }), entryExtras: keys({ scale: "length", fluid: "entry" }) };

export const borders = defineSubsystem({
  key: "borders",
  catalogue: {
    ...rows("borderColor:border outlineColor:outline", colourRow(["colors"])),
    ...rows("borderWidth:border borderTopWidth:border-t borderRightWidth:border-r borderBottomWidth:border-b borderLeftWidth:border-l borderInlineWidth:border-x borderBlockWidth:border-y outlineWidth:outline", {
      kind: "length", domains: ["borders.width"], family: "borders",
    }),
    outlineOffset: { kind: "length", shorts: ["outline-offset"], domains: ["borders.offset"], family: "borders", negative: true },
    borderStyle: { kind: "strokeStyle", domains: ["borders.style"], family: "borders", keywords: kw("border-solid=solid border-dashed=dashed border-dotted=dotted border-none=none") },
    outlineStyle: { kind: "strokeStyle", domains: ["borders.style"], family: "borders" },
    ...rows("borderRadius:rounded", RADIUS),
    // a short that sets two corners is listed on the first (F5)
    borderTopLeftRadius: { ...RADIUS, shorts: ["rounded-tl", { short: "rounded-t", properties: [TL, "borderTopRightRadius"] }, { short: "rounded-l", properties: [TL, "borderBottomLeftRadius"] }] },
    borderTopRightRadius: { ...RADIUS, shorts: ["rounded-tr", { short: "rounded-r", properties: ["borderTopRightRadius", "borderBottomRightRadius"] }] },
    borderBottomRightRadius: { ...RADIUS, shorts: ["rounded-br"] },
    borderBottomLeftRadius: { ...RADIUS, shorts: ["rounded-bl", { short: "rounded-b", properties: ["borderBottomLeftRadius", "borderBottomRightRadius"] }] },
  },
  kinds: { strokeStyle: { literal: strokeStyle, check: (v) => keywordProblem(v, STYLES, "a border style"), print: (v) => printText(v) } },
  schema: {
    width: token("length", { ...length, min: 0, namespace: "border-width" }),
    radius: token("length", { ...length, min: 0, namespace: "radius" }),
    offset: token("length", { ...length, namespace: "outline-offset" }),
    style: token("strokeStyle", { namespace: "border-style" }),
  },
});
