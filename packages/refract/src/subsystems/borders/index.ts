// borders (ADR 0008 d1): stroke widths, radii, offsets and styles.
import { colourRow, kw, rows, V023 } from "../../core/catalogue.js";
import { keywordString, literalOf } from "../../core/grammar/index.js";
import { keywordProblem, printText } from "../../core/kinds.js";
import { defineSubsystem, keys, token } from "../../core/subsystem.js";

const STYLES = ["none", "hidden", "dotted", "dashed", "solid", "double", "groove", "ridge", "inset", "outset"] as const;
const strokeStyle = literalOf({ string: (s) => keywordString(s, STYLES, "a border style keyword"), anyText: true, numberFix: `write one of: ${STYLES.join(", ")}` });

const TL = "borderTopLeftRadius";
const RADIUS = { kind: "length", domains: ["borders.radius"], family: "radii", keywords: kw("none=0 full=9999px") } as const;
// border-radius and outline-offset take a length, and no keyword but the CSS-wide ones: `thin` is a border-width word
const NO_WORDS = ["auto", "none", "normal", "stretch", "thin", "medium", "thick", "fit-content", "min-content", "max-content"] as const;
/** A stroke width takes a bare number in px. */
const PX = { bare: "px", bareRange: { min: 0 } } as const;
// Tailwind's side names; a side's width owns the short, the side's colour shares it
const SIDES = "Top:t Right:r Bottom:b Left:l Inline:x Block:y InlineStart:s InlineEnd:e BlockStart:bs BlockEnd:be".split(" ").map((x) => x.split(":") as [string, string]);
// the side colours have a family of their own: ten more colour shorts would double what `utilities: { colors: true }` prints
const SIDE_COLOUR = { ...colourRow(["colors"], "borderColors"), ...V023 };
const length = { extras: keys({ scale: "length", unit: ["px", "rem"], live: true, fluid: true }), entryExtras: keys({ scale: "length", fluid: "entry" }) };

export const borders = defineSubsystem({
  key: "borders",
  catalogue: {
    ...rows("borderColor:border outlineColor:outline", colourRow(["colors"])),
    // a border or outline width word also sets the style of its sides to `solid`, unless the part sets one (Q1378: `reset: true` and the browser give `none`); a bare number is px
    // `border` is the width's: its root token is the bare `border` (Tailwind 4.1), the colour's is `border-color`
    borderWidth: { kind: "length", shorts: [{ short: "border", root: true }], domains: ["borders.width"], family: "borders", ...PX, implies: { borderStyle: "solid" } },
    ...Object.fromEntries(SIDES.map(([side, k]) => [
      `border${side}Width`,
      { kind: "length", shorts: [{ short: `border-${k}`, root: true }], domains: ["borders.width"], family: "borders", ...PX, implies: { [`border${side}Style`]: "solid" }, ...(/St|E/.test(side) && V023) } as const,
    ])),
    ...Object.fromEntries(SIDES.map(([side, k]) => [`border${side}Color`, { ...SIDE_COLOUR, shorts: [`border-${k}`] }])),
    outlineWidth: { kind: "length", shorts: [{ short: "outline", root: true }], domains: ["borders.width"], family: "borders", ...PX, implies: { outlineStyle: "solid" },
      wordsHint: "outline reads a colour, a width (outline-2) or a style (-solid -dashed -dotted -double -none)" },
    outlineOffset: { kind: "length", shorts: ["outline-offset"], domains: ["borders.offset"], family: "borders", negative: true, bare: "px" },
    borderStyle: { kind: "strokeStyle", domains: ["borders.style"], family: "borders", keywords: kw("border-solid=solid border-dashed=dashed border-dotted=dotted border-none=none") },
    outlineStyle: { kind: "strokeStyle", domains: ["borders.style"], family: "borders", keywords: kw("outline-solid=solid outline-dashed=dashed outline-dotted=dotted outline-double=double outline-none=none") },
    ...rows("borderRadius:rounded", RADIUS),
    // a short that sets two corners is listed on the first (F5)
    borderTopLeftRadius: { ...RADIUS, shorts: ["rounded-tl", { short: "rounded-t", properties: [TL, "borderTopRightRadius"] }, { short: "rounded-l", properties: [TL, "borderBottomLeftRadius"] }] },
    borderTopRightRadius: { ...RADIUS, shorts: ["rounded-tr", { short: "rounded-r", properties: ["borderTopRightRadius", "borderBottomRightRadius"] }] },
    borderBottomRightRadius: { ...RADIUS, shorts: ["rounded-br"] },
    borderStartStartRadius: { ...RADIUS, ...V023, shorts: ["rounded-ss", { short: "rounded-s", properties: ["borderStartStartRadius", "borderEndStartRadius"] }] },
    borderStartEndRadius: { ...RADIUS, ...V023, shorts: ["rounded-se", { short: "rounded-e", properties: ["borderStartEndRadius", "borderEndEndRadius"] }] },
    borderEndStartRadius: { ...RADIUS, ...V023, shorts: ["rounded-es"] },
    borderEndEndRadius: { ...RADIUS, ...V023, shorts: ["rounded-ee"] },
    borderBottomLeftRadius: { ...RADIUS, shorts: ["rounded-bl", { short: "rounded-b", properties: ["borderBottomLeftRadius", "borderBottomRightRadius"] }] },
  },
  kinds: { strokeStyle: { literal: strokeStyle, check: (v) => keywordProblem(v, STYLES, "a border style"), print: (v) => printText(v) } },
  schema: {
    width: token("length", { hints: ["border-width", "border-widths", "border.width", "stroke-width", "stroke-widths", "stroke.width", "stroke.weight", "stroke-weight", "stroke", "outline-width", "outline.width", "ring-width", "ring.width"], ...length, min: 0, namespace: "border-width" }),
    radius: token("length", { hints: ["radius", "radii", "rounded", "corner", "corners", "border-radius", "border-radii", "border.radius", "border.radii"], ...length, min: 0, refuses: NO_WORDS, multi: true, namespace: "radius" }),
    offset: token("length", { hints: ["outline-offset", "outline.offset", "ring-offset", "ring.offset"], weakHints: ["offset"], ...length, refuses: NO_WORDS, namespace: "outline-offset" }),
    style: token("strokeStyle", { hints: ["border-style", "border-styles", "border.style", "stroke-style", "stroke.style"], weakHints: ["style"], namespace: "border-style" }),
  },
});
