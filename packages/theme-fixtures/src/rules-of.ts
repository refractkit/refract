// A compiled sheet and a printed one read as rules, to compare them: per rule its layer, the at-rules round it, its selector list and its declarations in order.

export interface Rule {
  layer: string;
  wrappers: string[];
  selector: string;
  declarations: [property: string, value: string][];
}

export interface Sheet {
  /** The `@layer a, b;` statements. */
  statements: string[];
  /** The rules, `@font-face` blocks and keyframe stops, in order. */
  rules: Rule[];
}

/** A change to what stands outside strings: a string is compared as written. */
const outside = (s: string, change: (text: string) => string): string =>
  s
    .split(/("(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*')/)
    .map((x, i) => (i % 2 === 1 ? x : change(x)))
    .join("");
const space = (s: string): string => outside(s, (x) => x.replace(/\s+/g, " ")).trim();
const slash = (s: string): string => outside(s, (x) => x.replace(/ ?\/ ?/g, "/"));

/**
 * The sheet's rules. What Sass may write differently from the CSS adapter is made the same, and nothing else: white space, the quotes of attribute selectors, nested media queries (one `and` list),
 * the quotes of a custom property's strings, the spaces round a slash.
 */
export function sheetOf(text: string): Sheet {
  const out: Sheet = { statements: [], rules: [] };
  const stack: { head: string; rule: Rule | undefined }[] = [];
  let chunk = "";
  let depth = 0;
  const end = (): void => {
    const rule = stack[stack.length - 1]?.rule;
    const at = chunk.indexOf(":");
    if (rule !== undefined && at > 0) {
      const property = chunk.slice(0, at).trim();
      const value = slash(space(chunk.slice(at + 1)));
      rule.declarations.push([property, property.startsWith("--") ? value.replace(/'/g, '"') : value]);
    } else if (chunk.trim().startsWith("@layer")) out.statements.push(space(chunk));
    chunk = "";
  };
  const open = (): void => {
    const head = space(chunk);
    chunk = "";
    if (head.startsWith("@") && head !== "@font-face") {
      stack.push({ head, rule: undefined });
      return;
    }
    const heads = stack.map((s) => s.head);
    const media = heads.filter((h) => h.startsWith("@media ")).map((h) => slash(h.slice(7)));
    const rule: Rule = {
      layer: heads.filter((h) => h.startsWith("@layer ")).map((h) => h.slice(7)).join("."),
      wrappers: [...(media.length > 0 ? [`@media ${media.join(" and ")}`] : []), ...heads.filter((h) => !h.startsWith("@media ") && !h.startsWith("@layer "))],
      selector: head.replace(/\[([\w-]+)=(["'])(-?[A-Za-z_][\w-]*)\2\]/g, "[$1=$3]").replace(/ ?, ?/g, ", "),
      declarations: [],
    };
    out.rules.push(rule);
    stack.push({ head, rule });
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === "\\") chunk += c + (text[++i] ?? "");
    else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== c) j += text[j] === "\\" ? 2 : 1;
      chunk += text.slice(i, j + 1);
      i = j;
    } else if (c === "/" && text[i + 1] === "*") i = text.indexOf("*/", i + 2) + 1;
    else if (c === "(" || c === "[") { depth++; chunk += c; }
    else if (c === ")" || c === "]") { depth--; chunk += c; }
    else if (depth > 0) chunk += c;
    else if (c === "{") open();
    else if (c === "}") {
      end();
      stack.pop();
    } else if (c === ";") end();
    else chunk += c;
  }
  return out;
}

/**
 * The rules layer by layer, each layer's in their order. The order between layers is the statement's and nothing else's, so where one layer's block stands among another's says nothing: the
 * partials print one kind after another, the CSS adapter one layer after another.
 */
export const byLayer = (rules: readonly Rule[]): Rule[] => [...rules].sort((a, b) => (a.layer < b.layer ? -1 : a.layer > b.layer ? 1 : 0));
