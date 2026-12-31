// `fonts.css` (ADR 0002 decision 9 "Font faces", ADR 0010 decision 2; plan M1.T6.S21): one `@font-face` per face of `model.context.fontFaces`, in written order, then the family's `"<Family> Fallback"` face over `local()`. The
// document-level file the theme sheet does not hold, so a `:host` root, an island and styled-components all load the faces from the document. The file has no layer statement: it holds no layered rule (Q1138). Present only when the theme has faces. Only the descriptors written print (the
// weight and `font-display` always have a value in the model); the build copies no font file.
import type { ThemeModel } from "@refractkit/core/adapter";
import { emitFor } from "./emit.js";
import type { Emit } from "./emit.js";

/** A string as a CSS string: double-quoted, the quote and the backslash escaped, a line break as its hex escape. */
const quote = (s: string): string => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\a ").replace(/\r/g, "\\d ").replace(/\f/g, "\\c ")}"`;

/** The text of `fonts.css`, or `undefined` when the model has no font faces. */
export function fontsFile(model: ThemeModel, min: boolean, out: Emit = emitFor(min)): string | undefined {
  const blocks: string[] = [];
  for (const fam of model.context.fontFaces) {
    for (const face of fam.faces) {
      const src = face.src.map((s) => `url(${quote(s.url)})${s.format === null ? "" : ` format(${quote(s.format)})`}`).join(min ? "," : ", ");
      const lines = [
        `font-family: ${quote(fam.family)};`,
        `src: ${src};`,
        `font-weight: ${face.weight};`,
        ...(face.style === undefined ? [] : [`font-style: ${face.style};`]),
        ...(face.stretch === undefined ? [] : [`font-stretch: ${face.stretch};`]),
        ...(face.unicodeRange === undefined ? [] : [`unicode-range: ${face.unicodeRange};`]),
        `font-display: ${face.display};`,
      ];
      blocks.push(out.rule("@font-face", lines, 0));
    }
    const fb = fam.fallback;
    if (fb !== undefined) {
      const lines = [
        `font-family: ${quote(fb.family)};`,
        `src: local(${quote(fb.local)});`,
        ...(fb.sizeAdjust === undefined ? [] : [`size-adjust: ${fb.sizeAdjust};`]),
        ...(fb.ascentOverride === undefined ? [] : [`ascent-override: ${fb.ascentOverride};`]),
        ...(fb.descentOverride === undefined ? [] : [`descent-override: ${fb.descentOverride};`]),
        ...(fb.lineGapOverride === undefined ? [] : [`line-gap-override: ${fb.lineGapOverride};`]),
      ];
      blocks.push(out.rule("@font-face", lines, 0));
    }
  }
  return blocks.length === 0 ? undefined : `${out.join(blocks)}${min ? "" : "\n"}`;
}
