// typography (ADR 0008 d1; slots from step 72 section 1).
import { colourRow, kw, V023 } from "../../core/catalogue.js";
import { keywordString, lineHeightString, literalOf, nonEmptyString } from "../../core/grammar/index.js";
import { numberOptions, printText, subKind } from "../../core/kinds.js";
import type { SubKindData } from "../../core/kinds.js";
import { opt } from "../../core/schema/index.js";
import { defineSubsystem, keys, setting, token } from "../../core/subsystem.js";
import { FONT_FACES_ROW, fontFaces } from "./faces.js";
import { buildFontFaces } from "./face-data.js";
import { fontFamilyTokens, typographyChecks } from "./face-model.js";
import { fluidZoom } from "./fluid-check.js";
import { fontStackProblem } from "./fonts.js";


const WEIGHTS = ["normal", "bold", "lighter", "bolder"] as const;
const TRANSFORMS = ["none", "capitalize", "uppercase", "lowercase", "full-width", "full-size-kana"] as const;
// The rows say their limits once: the grammar's number case and the kind's check read them (one message source, Q628).
const FONT_WEIGHT: SubKindData = { base: "number", what: "a font weight", int: true, min: 1, max: 1000, keywords: WEIGHTS };
const LINE_HEIGHT: SubKindData = { base: "number", what: "a line height", min: 0, orLength: true, keywords: ["normal"] };

// Literal forms (step 72 section 1); the reference forms stay as the shared ones.
const fontWeight = literalOf({ string: (s) => keywordString(s, WEIGHTS, "a font weight keyword"), anyText: true, number: numberOptions(FONT_WEIGHT) });
const textTransform = literalOf({ string: (s) => keywordString(s, TRANSFORMS, "a text-transform keyword"), anyText: true, numberFix: `write one of: ${TRANSFORMS.join(", ")}` });
// A list is not a form (DTCG writes a stack as a list; here it is one string, step 72 P9).
const fontFamily = literalOf({
  string: (s) => nonEmptyString(s, "a font stack", 'write the stack ("Inter, sans-serif")'),
  numberFix: 'write the font stack as a string ("Inter, sans-serif")',
  listFix: 'write the stack as one string ("Inter, sans-serif"), not a list; a light/dark pair of fonts is not a form',
});
// A line height string is a length (or `normal`).
const lineHeight = literalOf({ string: lineHeightString, anyText: true, number: numberOptions(LINE_HEIGHT) });
// `fontFaces` is the domain's own key: no token, child or entry is named so (faces are the theme root's).
const reserved = [FONT_FACES_ROW];
// fontSize prints rem by default (Q362) and is never negative (Q631)
const length = { unit: "rem", min: 0, extras: keys({ scale: "length", unit: ["px", "rem"], live: true, fluid: true }), entryExtras: keys({ scale: "length", fluid: "entry" }), reserved };

const font = { family: "typography" } as const;
export const typography = defineSubsystem({
  key: "typography",
  catalogue: {
    fontSize: { ...font, kind: "length", shorts: [{ short: "text", root: true }], domains: ["typography.fontSize"] },
    fontFamily: { ...font, kind: "fontFamily", shorts: ["font"], domains: ["typography.fontFamily"] },
    fontWeight: { ...font, kind: "fontWeight", shorts: [{ short: "font", root: true }], domains: ["typography.fontWeight"], bare: "number", bareRange: { min: 1, max: 1000, int: true } },
    lineHeight: { ...font, kind: "lineHeight", shorts: ["leading"], domains: ["typography.lineHeight"] },
    letterSpacing: { ...font, kind: "length", shorts: ["tracking"], domains: ["typography.letterSpacing"], negative: true },
    textTransform: { ...font, kind: "textTransform", domains: ["typography.textTransform"], keywords: kw("uppercase lowercase capitalize normal-case=none") },
    textAlign: { ...font, keywords: kw("text-left=left text-center=center text-right=right text-start=start text-end=end text-justify=justify") },
    fontStyle: { ...font, keywords: kw("italic not-italic=normal") },
    textDecorationLine: { ...font, keywords: kw("underline overline line-through no-underline=none") },
    whiteSpace: { ...font, keywords: kw("whitespace-normal=normal whitespace-nowrap=nowrap whitespace-pre=pre whitespace-pre-line=pre-line whitespace-pre-wrap=pre-wrap whitespace-break-spaces=break-spaces") },
    textIndent: { ...font, ...V023, kind: "length", shorts: ["indent"], domains: ["layout.spacing"], negative: true },
    textUnderlineOffset: { ...font, ...V023, kind: "length", shorts: ["underline-offset"], keywords: kw("auto"), negative: true, bare: "px" },
    textDecorationThickness: { ...font, ...V023, kind: "length", shorts: [{ short: "decoration", root: true }], keywords: kw("auto from-font"), bare: "px", bareRange: { min: 0 } },
    textDecorationColor: { ...colourRow(["colors"]), shorts: ["decoration"] },
  },
  kinds: {
    fontFamily: { literal: fontFamily, join: true, check: (v) => fontStackProblem(v), print: (v) => printText(v) },
    fontWeight: { literal: fontWeight, ...subKind(FONT_WEIGHT) },
    lineHeight: { literal: lineHeight, join: true, ...subKind(LINE_HEIGHT) },
    textTransform: { literal: textTransform },
  },
  // the fallback face joins the stacks that name its family (Q675); C55 and C56 read the faces against the tokens and the declarations that use them
  tokens: fontFamilyTokens,
  checks: { ...typographyChecks, fluidZoom },
  schema: {
    fontFamily: token("fontFamily", { hints: ["font-family", "font-families", "font.family", "fonts", "typeface", "typefaces", "family"], reserved, namespace: "font" }),
    fontSize: token("length", { hints: ["font-size", "font-sizes", "font.size", "font.sizes", "text-size", "text-sizes", "text.size", "size.font", "type.size"], ...length, namespace: "text" }),
    fontWeight: token("fontWeight", { hints: ["font-weight", "font-weights", "font.weight"], weakHints: ["weight"], reserved, namespace: "font-weight" }),
    lineHeight: token("lineHeight", { hints: ["line-height", "line-heights", "line.height", "font.line-height", "leading"], reserved, namespace: "leading" }),
    letterSpacing: token("length", { hints: ["letter-spacing", "letter-spacings", "letter.spacing", "tracking"], unit: "em", extras: keys({ unit: ["em", "px"] }), reserved, namespace: "tracking" }), // em by default, negatives allowed
    textTransform: token("textTransform", { hints: ["text-transform", "text-transforms"], reserved, namespace: "text-transform" }),
    fontFaces: setting(() => opt(fontFaces), { root: true, placement: "shape.face-placement", context: { key: "fontFaces", build: buildFontFaces } }),
  },
});
