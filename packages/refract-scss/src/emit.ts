// The shared printer's way of writing blocks, for a Sass file: the CSS adapter's layout, each selector, at-rule and declaration shielded where it is written.
import { emitFor } from "@refractkit/css-print";
import type { Emit } from "@refractkit/css-print";
import { shield, shieldAtRule, shieldText } from "./shield.js";

/** At-rules whose condition Sass would read, do the maths of or round. */
const CONDITIONAL = /^@(media|container|supports)\s/;
const css = emitFor(false);

/** A declaration's value as a Sass file holds it. */
export const shieldValue = (property: string, value: string): string => (property.startsWith("--") ? shieldText(value) : shield(value));

/** A printed line: `property: value;` with the `readable` comment that may follow it, or a comment. */
function line(text: string): string {
  if (text.startsWith("/*")) return shieldText(text);
  const [, body, note] = /^([\s\S]*?);( \/\* [=≈] [\s\S]*\*\/)?$/.exec(text)!;
  const at = body!.indexOf(":");
  return `${body!.slice(0, at)}: ${shieldValue(body!, body!.slice(at + 1).trim())};${note === undefined ? "" : shieldText(note)}`;
}

export const sassEmit: Emit = {
  min: false,
  rule: (selectors, lines, depth, oneLine) => css.rule((typeof selectors === "string" ? [selectors] : selectors).map(shieldText), lines.map(line), depth, oneLine),
  at: (head, blocks, depth) => css.at(CONDITIONAL.test(head) ? shieldAtRule(head) : head, blocks, depth),
  join: css.join,
  comment: (text, block, depth) => css.comment(shieldText(text), block, depth),
};
