// typography (ADR 0008 d1; slots from step 72 section 1).
import { keywordString, lineHeightString, literalOf, nonEmptyString } from "../../core/grammar/index.js";
import { opt } from "../../core/schema/index.js";
import type { IssueText } from "../../core/schema/index.js";
import { defineSubsystem, keys, setting, token } from "../../core/subsystem.js";
import { FONT_FACES_ROW, fontFaces } from "./faces.js";


const WEIGHTS = ["normal", "bold", "lighter", "bolder"] as const;
const TRANSFORMS = ["none", "capitalize", "uppercase", "lowercase", "full-width", "full-size-kana"] as const;
const weightRange = (v: number): IssueText => ({ problem: `a font weight of ${v} is not a whole number from 1 to 1000`, fix: 'write a whole number from 1 to 1000 (450), or normal, bold, lighter, bolder', code: "shape.out-of-range" });
const lineRange = (v: number): IssueText => ({ problem: `a line height of ${v} is below 0`, fix: "write a number from 0 (1.5, printed bare), or a length string", code: "shape.out-of-range" });

// Literal forms (step 72 section 1); the reference forms stay as the shared ones.
const fontWeight = literalOf({ string: (s) => keywordString(s, WEIGHTS, "a font weight keyword"), anyText: true, number: { int: true, min: 1, max: 1000, rangeMsg: weightRange } });
const textTransform = literalOf({ string: (s) => keywordString(s, TRANSFORMS, "a text-transform keyword"), anyText: true, numberFix: `write one of: ${TRANSFORMS.join(", ")}` });
// A list is not a form (DTCG writes a stack as a list; here it is one string, step 72 P9).
const fontFamily = literalOf({
  string: (s) => nonEmptyString(s, "a font stack", 'write the stack ("Inter, sans-serif")'),
  numberFix: 'write the font stack as a string ("Inter, sans-serif")',
  listFix: 'write the stack as one string ("Inter, sans-serif"), not a list; a light/dark pair of fonts is not a form',
});
// A line height string is a length (or `normal`).
const lineHeight = literalOf({ string: lineHeightString, anyText: true, number: { min: 0, rangeMsg: lineRange } });
// `fontFaces` is the domain's own key: no token, child or entry is named so (faces are the theme root's).
const reserved = [FONT_FACES_ROW];
const length = { extras: keys({ scale: "length", unit: ["px", "rem"], live: true, fluid: true }), entryExtras: keys({ scale: "length", fluid: "entry" }), reserved };

export const typography = defineSubsystem({
  key: "typography",
  kinds: {
    fontFamily: { literal: fontFamily, join: true },
    fontWeight: { literal: fontWeight },
    lineHeight: { literal: lineHeight, join: true },
    textTransform: { literal: textTransform },
  },
  schema: {
    fontFamily: token("fontFamily", { reserved }),
    fontSize: token("length", length),
    fontWeight: token("fontWeight", { reserved }),
    lineHeight: token("lineHeight", { reserved }),
    letterSpacing: token("length", { extras: keys({ unit: ["em", "px"] }), reserved }),
    textTransform: token("textTransform", { reserved }),
    fontFaces: setting(() => opt(fontFaces), { root: true }),
  },
});
