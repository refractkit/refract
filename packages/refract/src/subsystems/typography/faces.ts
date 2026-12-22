// `typography.fontFaces` (A0002 decisions 6 and 9; step 77): font families and their `@font-face` descriptors, keyed by family.
//   Inter: "/fonts/inter-var.woff2"                               one face, defaults
//   Inter: { src, weight: "100 900", display: "swap", fallback }   a face
//   Inter: [{ src, weight: 400 }, { src, weight: 700 }]            a list of faces (never a mode pair)
//   Inter: { faces: <src | face | list>, fallback: { local, … } }  faces with fallback metrics
// Shape only: that a face names a family some token uses, and that a weight sits in a range, are the model's. A face is
// atomic: a child theme replaces a family's faces whole, or removes the family with `null`.
import { arr, bool, choice, def, num, obj, oneOf, opt, pageWide, req, str } from "../../core/schema/index.js";
import type { IssueText, ObjNode, RefineIssue } from "../../core/schema/index.js";
import { META } from "../../core/grammar/index.js";
import { buildFontFaces } from "./face-data.js";
import type { ReservedRow } from "../../core/grammar/index.js";

const WRONG = (problem: string, fix: string): IssueText => ({ problem, fix, code: "shape.wrong-form" });

const srcMessage = (v: string): IssueText => {
  if (/^url\(/i.test(v)) return { problem: `the src ${JSON.stringify(v)} is written as CSS`, fix: `write the path without url(): ${JSON.stringify(v.replace(/^url\(\s*["']?/i, "").replace(/["']?\s*\)\s*$/, ""))}`, code: "shape.wrong-form" };
  if (/^local\(/i.test(v)) return { problem: `the src ${JSON.stringify(v)} is a local font`, fix: 'local() goes in fallback: { local: "Arial" }; src is a file the page loads', code: "shape.wrong-form" };
  const path = v.replace(/^(?:\.{1,2}\/)+/, "").replace(/^\/+/, "");
  return {
    problem: `the src ${JSON.stringify(v)} is relative, and a face is printed after fontsBase`,
    fix: `write a path from the root (${JSON.stringify(`/${path}`)}), which fontsBase is put in front of, or a full URL (https://…)`,
    code: "value.relative-src",
  };
};
// stretch and unicode-range print bare into a rule: no `;`, braces or control characters (a src and a local() name sit inside a quoted string the printer escapes)
const src = def("FaceSrc", () => str({ pattern: /^(?:\/|https?:\/\/|data:)/, what: "a font file URL", patternMsg: srcMessage }));
const nonEmpty = (what: string, fix: string) => str({ pattern: /\S/, what, patternMsg: () => WRONG(`${what} is not empty`, fix) });
const plain = (what: string, fix: string) => str({ pattern: new RegExp(`^[^;{}${"\\u0000-\\u001f\\u007f"}]+$`), what, patternMsg: (v) => ({ problem: `${JSON.stringify(v)} holds ";", a brace or a control character`, fix, code: "shape.wrong-form" }) });
const srcOrList = def("FaceSrcs", () =>
  choice(
    [
      [{ type: "string" }, src],
      [{ type: "array" }, arr(src, { minItems: { n: 1, msg: { problem: "an empty src list", fix: 'list at least one file ("/fonts/a.woff2"), or write the src as one string', code: "shape.empty" } } })],
    ],
    { expect: 'a font file URL, or a list of them ("/fonts/inter.woff2")' },
  ),
);
const weightRange = (v: number): IssueText => ({ problem: `a face weight of ${v} is not a whole number from 1 to 1000`, fix: 'write a whole number from 1 to 1000 (400), or a variable font\'s range as a string ("100 900")', code: "shape.out-of-range" });
const WEIGHT_PART = "(?:[1-9][0-9]{0,2}|1000)";
const weight = def("FaceWeight", () =>
  choice(
    [
      [{ type: "number" }, num({ int: true, min: 1, max: 1000, rangeMsg: weightRange })],
      [
        { type: "string" },
        str({
          pattern: new RegExp(`^${WEIGHT_PART} ${WEIGHT_PART}$`),
          what: 'a weight range ("100 900")',
          patternMsg: (v) => ({ problem: `the weight ${JSON.stringify(v)} is not a range`, fix: 'write a number from 1 to 1000 (400), or two numbers from 1 to 1000 around a space ("100 900")', code: "shape.wrong-form" }),
        }),
      ],
    ],
    { expect: 'a weight: a number from 1 to 1000, or a range ("100 900")' },
  ),
);
const style = str({
  pattern: /^(?:normal|italic|oblique(?: -?[0-9]+(?:\.[0-9]+)?deg(?: -?[0-9]+(?:\.[0-9]+)?deg)?)?)$/,
  what: "a font style",
  patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not a font style`, fix: 'write normal, italic, or oblique with an angle ("oblique 10deg")', code: "shape.wrong-form" }),
});
const display = oneOf(["auto", "block", "swap", "fallback", "optional"] as const, {
  msg: (v) => ({ problem: `display ${JSON.stringify(v)} is not a font-display value`, fix: "write one of: auto, block, swap, fallback, optional" }),
});
const percent = str({
  pattern: /^[0-9]+(?:\.[0-9]+)?%$/,
  what: 'a percentage ("105%")',
  patternMsg: (v) => ({ problem: `${JSON.stringify(v)} is not a percentage`, fix: 'write the metric as a percentage ("105%")', code: "shape.wrong-form" }),
});
const fallback = def("FaceFallback", () =>
  obj(
    {
      local: req(nonEmpty("a local font name", 'name an installed font ("Arial")')),
      sizeAdjust: opt(percent),
      ascentOverride: opt(percent),
      descentOverride: opt(percent),
      lineGapOverride: opt(percent),
    },
    { what: "fallback metrics", where: "fallback metrics (keys: local, sizeAdjust, ascentOverride, descentOverride, lineGapOverride)" },
  ),
);
const FACE_KEYS = {
  src: req(srcOrList, 'add the font file (src: "/fonts/inter.woff2")'),
  weight: opt(weight),
  style: opt(style),
  stretch: opt(plain("a font stretch", 'write a percentage range or keyword ("75% 125%", "condensed")')),
  display: opt(display),
  unicodeRange: opt(plain("a unicode range", 'write the range ("U+0000-00FF")')),
  preload: opt(bool()),
};
/** A weight range reads low to high (a refine rule: JSON Schema can't compare). */
const weightOrder = {
  reads: ["weight"],
  rule: (v: Record<string, unknown>): readonly RefineIssue[] => {
    const w = v["weight"];
    if (typeof w !== "string") return [];
    const [lo, hi] = w.split(" ").map(Number);
    return lo! > hi! ? [{ path: ["weight"], text: { problem: `the weight range ${JSON.stringify(w)} runs high to low`, fix: `write the range low to high (${JSON.stringify(`${hi} ${lo}`)})`, code: "shape.wrong-form" } }] : [];
  },
} as const;
const FACE_WHERE = "keys: src, weight, style, stretch, display, unicodeRange, preload";
/** A face that may carry the family's fallback (the family is this one face). */
const face: ObjNode = obj({ ...FACE_KEYS, fallback: opt(fallback) }, { what: "a font face", where: `a font face (${FACE_WHERE}, fallback)`, refine: weightOrder });
const FALLBACK_PER_FAMILY: IssueText = { problem: "fallback metrics are per family, not per face", fix: "write { faces: [...], fallback: { local: \"Arial\" } }", code: "shape.wrong-form" };
const FALLBACK_TWICE: IssueText = { problem: "the family has a fallback already", fix: "remove fallback from the face; the family's applies to all its faces", code: "shape.wrong-form" };
/** A face in a list: the fallback is the family's. */
const listFace: ObjNode = obj(FACE_KEYS, { what: "a font face", where: `a font face (${FACE_WHERE})`, deny: { fallback: FALLBACK_PER_FAMILY }, refine: weightOrder });
/** The face of `{ faces, fallback }`: the fallback is already the family's. */
const bareFace: ObjNode = obj(FACE_KEYS, { what: "a font face", where: `a font face (${FACE_WHERE})`, deny: { fallback: FALLBACK_TWICE }, refine: weightOrder });
const faceDef = def("Face", () => face);
const listFaceDef = def("ListFace", () => listFace);
const bareFaceDef = def("BareFace", () => bareFace);
const SEVERAL_FORMATS = 'write { src: ["/a.woff2", "/a.woff"] } for one face in several formats, or one { src } object per face';
const faceList = (item: typeof listFaceDef) =>
  arr(
    choice([[{ type: "object" }, item]], { expect: "a font face { src, … }", typeHint: (v) => (typeof v === "string" || Array.isArray(v) ? SEVERAL_FORMATS : undefined) }),
    { minItems: { n: 1, msg: { problem: "an empty list of faces", fix: "list at least one face, or remove the family", code: "shape.empty" } } },
  );
const listOfFaces = def("FaceList", () => faceList(listFaceDef));
/** `src`, a face, or a list of faces: what `{ faces }` holds (the fallback is beside it). */
const faces = def("Faces", () =>
  choice(
    [
      [{ type: "string" }, src],
      [{ type: "array" }, listOfFaces],
      [{ type: "object" }, bareFaceDef],
    ],
    { expect: "a font file URL, a face { src, … } or a list of faces" },
  ),
);
const withFallback = def("FacesWithFallback", () =>
  obj({ faces: req(faces), fallback: req(fallback, 'add the fallback metrics (fallback: { local: "Arial", sizeAdjust: "105%" }), or write the faces without { faces }') }, { what: "faces with a fallback", where: "faces with a fallback (keys: faces, fallback)" }),
);
const family = def(
  "FamilyFaces",
  () =>
    choice(
      [
        [{ type: "string" }, src],
        [{ type: "array" }, listOfFaces],
        [{ has: ["faces"] }, withFallback],
        [{ type: "object" }, faceDef],
      ],
      { expect: "a font file URL, a face { src, … }, a list of faces, or { faces, fallback }" },
    ),
  { atomic: true },
);
const familyName = str({
  pattern: /^(?=.*\S)[^"']*$/,
  notIn: ["__proto__", "constructor", "prototype"],
  what: "a family name",
  patternMsg: (v) => (/["']/.test(v) ? WRONG(`the family name ${JSON.stringify(v)} has a quote`, 'write the name without quotes (Inter, Playfair Display); the stacks quote it where CSS needs it') : WRONG("a family name is not empty", 'key each family by its name ("Inter")')),
  notInMsg: (v) => ({ problem: `${JSON.stringify(v)} is reserved here`, fix: "rename the family", code: "name.reserved" }),
});

/** `typography.fontFaces`: family name → faces. A child theme removes a family with `null`. */
export const fontFaces = pageWide(
  {
    code: "merge.face-replaced",
    problem: (verb, name) =>
      verb === "replaces"
        ? `replaces the inherited family ${JSON.stringify(name)}: this theme shares the page with its parent and @font-face is page-wide, so the parent's ${JSON.stringify(name)} would change too`
        : `removes the inherited family ${JSON.stringify(name)}, which has no effect: this theme shares the page with its parent and the parent's faces stay on the page`,
    fix: (verb, name) => (verb === "replaces" ? `rename the family (${JSON.stringify(`${name} Nova`)}) and name it in this theme's fontFamily tokens` : "drop the line"),
    // a restatement in another written form (one line against a face object) is the same faces
    same: (a, b) => JSON.stringify(buildFontFaces({ x: a })[0]?.faces) === JSON.stringify(buildFontFaces({ x: b })[0]?.faces) && JSON.stringify(buildFontFaces({ x: a })[0]?.fallback) === JSON.stringify(buildFontFaces({ x: b })[0]?.fallback),
  },
  obj(META, { rest: { key: familyName, value: family }, what: "the font faces (family → faces)", minProps: { n: 1, msg: { problem: "an empty fontFaces map", fix: 'add a family (fontFaces: { Inter: "/fonts/inter.woff2" }), or remove fontFaces', code: "shape.empty" }, inPartial: false } }),
);

/** `fontFaces` is the theme root's: a token's mode entry, `at` entry or child may not be named so (faces are document-wide). */
export const FONT_FACES_ROW: ReservedRow = {
  names: ["fontFaces"],
  why: "the font faces are the theme root's",
  root: true,
  messages: { fontFaces: { problem: '"fontFaces" is set once, at the theme root (typography.fontFaces)', fix: "move the faces to typography.fontFaces; a brand, a mode or a breakpoint changes which family a token names (fontFamily), not which faces exist", code: "shape.face-placement" } },
};
