// Writing Sass literals. `tokens.ts` holds the same three (it was under review when this file was written, so it was left as it is): import them from here when it is free.

/** A quoted Sass string: the quote, the backslash and `#{` escaped. */
export const quoted = (s: string): string => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/#\{/g, "\\#{").replace(/\r\n|[\n\r\f]/g, "\\a ")}"`;

/** A plain number or length Sass reads and prints unchanged: at most 10 decimals. */
const NUMBER = /^-?(\d+(\.\d{1,10})?|\.\d{1,10})([a-zA-Z]+|%)?$/;
/** CSS text as a value Sass neither evaluates nor splits: a plain number bare, anything else an interpolated string. */
export const cssText = (text: string): string => (NUMBER.test(text) ? text : `#{${quoted(text)}}`);

/** A value of a generated map: Sass text, a list, or a map of its own. */
export type Node = string | readonly string[] | ReadonlyMap<string, Node>;

/** A node as Sass: keys quoted; a list of one value ends with a comma (without it Sass reads the value itself); an empty map and an empty list are `()`. */
export function sassValue(node: Node, depth = 0): string {
  if (typeof node === "string") return node;
  if (!(node instanceof Map)) {
    const list = node as readonly string[];
    return list.length === 0 ? "()" : `(${list.join(", ")}${list.length === 1 ? "," : ""})`;
  }
  if (node.size === 0) return "()";
  const pad = "  ".repeat(depth);
  return `(\n${[...node].map(([k, v]) => `${pad}  ${quoted(k)}: ${sassValue(v as Node, depth + 1)}`).join(",\n")}\n${pad})`;
}
