// How the printer writes a block (step 165, Q950): one set of functions the token printer, the rule printer and the keyframes printer all go through, so `minify` is a way of writing the structure they build, not a
// second pass over their text. Pretty: two-space indentation, one declaration or selector item to a line, a blank line between blocks. Minified: no whitespace the grammar does not need, no comment; a declaration's
// value is untouched (a string or a comment inside it stays as written) except that a line break in it becomes one space.
export interface Emit {
  readonly min: boolean;
  /** A rule: its selector list (one item to a line), its lines (declarations and comments). */
  rule(selectors: string | readonly string[], lines: readonly string[], depth: number, oneLine?: boolean): string;
  /** An at-rule holding blocks (`@media (hover: hover)`, `@layer x`, `@keyframes y`). */
  at(head: string, blocks: readonly string[], depth: number): string;
  /** Blocks one after another. */
  join(blocks: readonly string[]): string;
  /** A comment line before a block (pretty only). */
  comment(text: string, block: string, depth: number): string;
}

/** One declaration as the printer writes it, as data: `property: value;`, `!important` kept apart from the value, and the `readable` comment that follows the semicolon (with its leading space). */
export interface PrintedDeclaration {
  readonly property: string;
  readonly value: string;
  /** Written exactly ` !important`; another spelling (`!IMPORTANT`) stays in the value. */
  readonly important?: true;
  readonly note?: string;
}

/** A printed value as a declaration: a trailing ` !important` (written exactly so) is taken off the value. */
export function printedDeclaration(property: string, value: string, note = ""): PrintedDeclaration {
  const important = /^(.*\S) !important$/s.exec(value);
  return { property, value: important === null ? value : important[1]!, ...(important !== null && { important: true as const }), ...(note !== "" && { note }) };
}

/** How a declaration's text is rewritten on its way out: its value, and its `readable` comment. */
export interface DeclarationRewrite {
  value?: (value: string, declaration: PrintedDeclaration) => string;
  note?: (note: string) => string;
}

/** The declaration's line. */
export const declarationLine = (d: PrintedDeclaration, rewrite: DeclarationRewrite = {}): string =>
  `${d.property}: ${rewrite.value?.(d.value, d) ?? d.value}${d.important === true ? " !important" : ""};${d.note === undefined ? "" : (rewrite.note?.(d.note) ?? d.note)}`;

const pad = (depth: number): string => "  ".repeat(depth);

/** A value with every run of white space holding a line break written as one space; a string and a comment are left as written. */
export function oneLine(value: string): string {
  let out = "";
  for (let i = 0; i < value.length; ) {
    const c = value[i]!;
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < value.length && value[j] !== c) j += value[j] === "\\" ? 2 : 1;
      out += value.slice(i, j + 1);
      i = j + 1;
    } else if (c === "/" && value[i + 1] === "*") {
      const j = value.indexOf("*/", i + 2);
      const end = j < 0 ? value.length : j + 2;
      out += value.slice(i, end);
      i = end;
    } else if (/\s/.test(c)) {
      let j = i;
      while (j < value.length && /\s/.test(value[j]!)) j++;
      out += value.slice(i, j).includes("\n") ? " " : value.slice(i, j);
      i = j;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

/** A declaration line `prop: value;` as `prop:value;` (the property name holds no colon, so the first one splits it); a comment line is dropped. */
const declMin = (line: string): string => {
  if (line.startsWith("/*")) return "";
  const at = line.indexOf(":");
  return at < 0 ? line : `${line.slice(0, at)}:${oneLine(line.slice(at + 1).trimStart())}`;
};

export const pretty: Emit = {
  min: false,
  rule: (selectors, lines, depth, oneLine) => `${pad(depth)}${(typeof selectors === "string" ? [selectors] : selectors).join(oneLine === true ? ", " : `,\n${pad(depth)}`)} {\n${lines.map((l) => `${pad(depth + 1)}${l}`).join("\n")}\n${pad(depth)}}`,
  at: (head, blocks, depth) => `${pad(depth)}${head} {\n${blocks.join("\n\n")}\n${pad(depth)}}`,
  join: (blocks) => blocks.join("\n\n"),
  comment: (text, block, depth) => `${pad(depth)}/* ${text} */\n${block}`,
};

export const minified: Emit = {
  min: true,
  rule: (selectors, lines) => `${(typeof selectors === "string" ? [selectors] : selectors).join(",")}{${lines.map(declMin).join("")}}`,
  at: (head, blocks) => `${head}{${blocks.join("")}}`,
  join: (blocks) => blocks.join(""),
  comment: (_t, block) => block,
};

export const emitFor = (min: boolean): Emit => (min ? minified : pretty);
