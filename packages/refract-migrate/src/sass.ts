// What a project on 0.1's SCSS writes in 0.2 (step 185, ADR 0009 decision 5): the lines that load the theme, and where a variable may stay a variable. 0.1's variables were plain values; 0.2's are `var(--…)`, so
// everywhere but a plain CSS declaration's value takes `value()`. The folder is read from the project root, which is on Sass's load paths.

/** What the written theme's SCSS is loaded as: the namespace `refract init` suggests (the prefix) and the folder of the scss instance, from the project root. */
export interface SassNames {
  ns: string;
  base: string;
}
export const sassNames = (prefix: string, base = "refract"): SassNames => ({ ns: /^[A-Za-z_][\w-]*$/.test(prefix) ? prefix : "theme", base });
export const themeUse = (base: string): string => `@use "${base}/scss/theme";`;
export const apiUse = (s: SassNames, base = s.base): string => `@use "${base}/scss/api" as ${s.ns};`;
/** A theme name as a mixin argument: bare when Sass reads it as a string. */
export const sassArg = (name: string): string => (/^[A-Za-z_][\w-]*$/.test(name) ? name : JSON.stringify(name));

// ---- reading a Sass file: what is code, and what each variable stands in

/** A Sass source with what holds no usage blanked out (by spaces, so every offset and line stays). */
export interface SassText {
  /** Comments blanked: where class names are read. */
  code: string;
  /** Comments, quoted strings and unquoted `url()` blanked, `#{…}` in them kept: where variables are read. */
  bare: string;
  /** The offsets inside a `#{…}` that stands in a string or a `url()`. */
  quoted: ReadonlySet<number>;
  /** The indented syntax (`.sass`). */
  indented: boolean;
  /** Where the statement read last starts: a file is read from its start to its end, so the next one is looked for from there. */
  last?: number;
}

const indentOf = (line: string): number => /^[ \t]*/.exec(line)![0].length;

export function readSass(text: string, indented: boolean): SassText {
  const code = text.split("");
  const bare = text.split("");
  const quoted = new Set<number>();
  const blank = (to: string[], from: number, end: number): void => {
    for (let k = from; k < end && k < to.length; k++) if (to[k] !== "\n") to[k] = " ";
  };
  const comment = (from: number, end: number): number => {
    blank(code, from, end);
    blank(bare, from, end);
    return end;
  };
  const lineEnd = (at: number): number => {
    const k = text.indexOf("\n", at);
    return k === -1 ? text.length : k;
  };
  /** A `//` in a custom property's value is text (`--site: https://…`). */
  const customValue = (at: number): boolean => /(?:^|[;{\n])[ \t]*--[\w-]+[ \t]*:[^;{}\n]*$/.test(text.slice(Math.max(0, at - 500), at));
  /** Code from `at`; `inner` is an interpolation, which ends at its `}`. */
  const read = (at: number, inner: boolean, inString: boolean): number => {
    let braces = 0;
    for (let i = at; i < text.length; ) {
      const c = text[i]!;
      if (inString) quoted.add(i);
      if (c === "/" && (text[i + 1] === "*" || (text[i + 1] === "/" && !customValue(i)))) {
        const start = text.lastIndexOf("\n", i) + 1;
        if (indented && text.slice(start, i).trim() === "") {
          // in the indented syntax a comment that opens a line goes on over the lines indented deeper
          let end = lineEnd(i);
          while (end < text.length) {
            const line = text.slice(end + 1, lineEnd(end + 1));
            if (line.trim() !== "" && indentOf(line) <= i - start) break;
            end = lineEnd(end + 1);
          }
          i = comment(i, end);
        } else if (text[i + 1] === "/") i = comment(i, lineEnd(i));
        else {
          const close = text.indexOf("*/", i + 2);
          i = comment(i, close === -1 ? (indented ? lineEnd(i) : text.length) : close + 2);
        }
      } else if (c === '"' || c === "'") i = string(i);
      else if (c === "\\") i += 2;
      else if (c === "#" && text[i + 1] === "{") i = read(i + 2, true, inString);
      else if (/^url\(\s*(?![\s"'$])/i.test(text.slice(i, i + 200)) && !/[\w-]/.test(text[i - 1] ?? "")) i = url(i + 4);
      else if (c === "{") {
        braces++;
        i++;
      } else if (c === "}") {
        if (inner && braces === 0) return i + 1;
        braces--;
        i++;
      } else i++;
    }
    return text.length;
  };
  const string = (at: number): number => {
    const q = text[at]!;
    let from = at + 1;
    let i = from;
    while (i < text.length && text[i] !== q && text[i] !== "\n") {
      if (text[i] === "\\") i += 2;
      else if (text[i] === "#" && text[i + 1] === "{") {
        blank(bare, from, i);
        i = from = read(i + 2, true, true);
      } else i++;
    }
    blank(bare, from, i);
    return i + 1;
  };
  const url = (at: number): number => {
    let from = at;
    let i = at;
    while (i < text.length && text[i] !== ")" && text[i] !== "\n") {
      if (text[i] === "#" && text[i + 1] === "{") {
        blank(bare, from, i);
        i = from = read(i + 2, true, true);
      } else i++;
    }
    blank(bare, from, i);
    return i + 1;
  };
  read(0, false, false);
  return { code: code.join(""), bare: bare.join(""), quoted, indented };
}

/** The Sass of a file: the file itself, or in a Vue, Svelte or Astro file its `<style lang="scss|sass">` blocks (`from` is each one's offset). */
export function sassBlocks(file: string, text: string): { from: number; text: string; indented: boolean }[] {
  if (/\.s[ac]ss$/.test(file)) return [{ from: 0, text, indented: file.endsWith(".sass") }];
  return [...text.matchAll(/(<style\b[^>]*\blang\s*=\s*["'](scss|sass)["'][^>]*>)([\s\S]*?)<\/style>/g)].map((m) => ({ from: m.index! + m[1]!.length, text: m[3]!, indented: m[2] === "sass" }));
}

/** One statement: from the `;`, `{` or `}` before it (a line, in the indented syntax) to the one after it. */
interface Statement {
  from: number;
  to: number;
  /** It opens a block: a selector, an at-rule, a nested property. */
  opens: boolean;
}

function statementAt(s: SassText, at: number): Statement {
  const t = s.bare;
  let from = s.last !== undefined && s.last <= at ? s.last : 0;
  let parens = 0;
  let interp = 0;
  for (let i = from; i <= t.length; i++) {
    const c = t[i];
    let end = c === undefined;
    if (c === "#" && t[i + 1] === "{") {
      interp++;
      i++;
      continue;
    }
    if (c === "(" || c === "[") parens++;
    else if (c === ")" || c === "]") parens = Math.max(0, parens - 1);
    else if (c === "}" && interp > 0) interp--;
    else if (interp === 0 && (c === "{" || c === "}" || (c === ";" && parens === 0))) end = true;
    else if (s.indented && c === "\n" && parens === 0 && interp === 0) end = !/,[ \t\r]*$/.test(t.slice(from, i));
    if (!end) continue;
    if (i >= at) {
      let opens = c === "{";
      if (s.indented && c === "\n") {
        const next = /\n([ \t]*)\S/.exec(t.slice(i));
        opens = next !== null && next[1]!.length > indentOf(t.slice(from, i).replace(/^\n+/, ""));
      }
      s.last = from;
      return { from, to: i, opens };
    }
    from = i + 1;
    parens = 0;
  }
  return { from, to: t.length, opens: false };
}

/** The blocks whose declarations take no `var()`: the browser drops it there, and `:export` hands its text to JavaScript. */
const NO_VAR = /^\s*(?::export|@(?:property|font-face|counter-style|font-palette-values|font-feature-values|page))\b/;
/** The header of the block a statement stands in, `""` at the top level. */
function blockOf(s: SassText, st: Statement): string {
  const t = s.bare;
  if (s.indented) {
    const depth = indentOf(t.slice(st.from).replace(/^\n+/, ""));
    const above = t.slice(0, st.from).split("\n");
    for (let k = above.length - 1; k >= 0; k--) if (above[k]!.trim() !== "" && indentOf(above[k]!) < depth) return above[k]!;
    return "";
  }
  let depth = 0;
  for (let i = st.from - 1; i >= 0; i--) {
    if (t[i] === "}") depth++;
    else if (t[i] === "{" && depth > 0) depth--;
    else if (t[i] === "{") return t.slice(Math.max(t.lastIndexOf(";", i - 1), t.lastIndexOf("{", i - 1), t.lastIndexOf("}", i - 1)) + 1, i);
  }
  return "";
}

/** The functions the browser computes, so `var(--…)` can stand in them. Anything else (Sass's own, the app's) reads the value, and so do `min()` and `max()`: Sass computes them, and takes a bare number beside a length, which CSS refuses. */
const CSS_FN = /^(?:calc|clamp|var|env|repeat|minmax|fit-content|translate(?:[XYZ]|3d)?|rotate(?:[XYZ]|3d)?|scale(?:[XYZ]|3d)?|skew[XY]?|matrix(?:3d)?|perspective|drop-shadow|blur|(?:repeating-)?(?:linear|radial|conic)-gradient|cubic-bezier|steps)$/;
const CSS_CALC = /^(?:calc|clamp)$/;

/**
 * What the variable at `start..end` stands in. `plain`: directly in a CSS declaration's value (also in `calc()`, `clamp()`, `var()` and as `#{$x}` there, with no operator next to it), where `var(--…)` can stand.
 * `value`: everywhere else, and whatever can't be told. `set`: the file gives it a value there. `text`: the value of a custom property, which Sass does not read.
 */
export type SassUse = "plain" | "value" | "set" | "text";

export function sassUse(s: SassText, start: number, end: number): SassUse {
  const t = s.bare;
  const ns = /(?<![\w-])[A-Za-z_][\w-]*\.$/.exec(t.slice(Math.max(0, start - 80), start));
  let from = start - (ns === null ? 0 : ns[0].length);
  const st = statementAt(s, start);
  const head = t.slice(st.from, from);
  if (/^\s*:/.test(t.slice(end)) && (head.trim() === "" || (/^\s*@(?:use|forward|include)\b[\s\S]*\bwith\s*\(/.test(head) && /[(,]\s*$/.test(head)))) return "set";
  const whole = t.slice(st.from, st.to);
  const prop = /^\s*(\*?-{0,2}(?:[A-Za-z_]|#\{[^{}]*\})(?:[\w-]|#\{[^{}]*\})*)[ \t]*:(?!:)/.exec(whole);
  if (s.quoted.has(start)) return "value";
  if (prop === null || st.opens || (s.indented && !/^\s/.test(whole.slice(prop[0].length)))) return "value";
  if (NO_VAR.test(blockOf(s, st))) return "value";
  const valueFrom = st.from + prop[0].length;
  if (from < valueFrom) return "value";
  if (t.slice(valueFrom, st.to).trim().includes("\n")) return "value";
  // the parentheses and interpolations open where the variable stands
  const open: { name: string; interp: boolean; at: number }[] = [];
  for (let i = valueFrom; i < from; i++) {
    if (t[i] === "#" && t[i + 1] === "{") {
      open.push({ name: "", interp: true, at: i });
      i++;
    } else if (t[i] === "(" || t[i] === "[") open.push({ name: t[i] === "[" ? "[" : /[\w.$-]*$/.exec(t.slice(valueFrom, i))![0], interp: false, at: i });
    else if (t[i] === ")" || t[i] === "]" || t[i] === "}") open.pop();
  }
  const calcAt = open.findIndex((o) => !o.interp && CSS_CALC.test(o.name));
  // a bare parenthesis groups inside calc() and clamp() only
  if (open.some((o, k) => !o.interp && !(CSS_FN.test(o.name) || (o.name === "" && calcAt !== -1 && k > calcAt)))) return "value";
  if (prop[1]!.startsWith("--") && !open.some((o) => o.interp)) return "text";
  // Sass divides a length by a length in calc(); browsers at the build's floor don't
  if (calcAt !== -1 && t.slice(open[calcAt]!.at, st.to).includes("/")) return "value";
  let to = end;
  let calc = calcAt !== -1;
  const inner = open.map((o) => o.interp).lastIndexOf(true);
  if (inner !== -1) {
    const close = t.indexOf("}", to);
    // the parentheses inside the interpolation are Sass's, so calc() outside it does not cover an operator in it
    if (close === -1 || operator(t.slice(open[inner]!.at + 2, from), t.slice(to, close), false)) return "value";
    from = open[inner]!.at;
    to = close + 1;
    calc = open.slice(0, inner).some((o) => !o.interp && CSS_CALC.test(o.name));
  }
  return operator(t.slice(valueFrom, from), t.slice(to, st.to), calc) ? "value" : "plain";
}

/** Whether Sass would calculate with, compare or join the operand between these two texts. Inside `calc()` and `clamp()` the maths is the browser's, all but a sign glued to the operand. */
function operator(before: string, after: string, calc: boolean): boolean {
  const b = before.trimEnd();
  const a = after.trimStart();
  const glued = (c: string, allowed: RegExp): boolean => c !== "" && !allowed.test(c);
  if (glued(before.slice(-1), calc ? /[\s(,*/]/ : /[\s(,:]/) || glued(after.slice(0, 1), calc ? /[\s),;!*/]/ : /[\s),;!]/)) return true;
  if (calc) return false;
  if (/(?:[+\-*/=<>]|(?<![\d.])%|(?<![\w-])(?:and|or|not))$/.test(b)) return true;
  return /^(?:[+*/%=<>]|!=|-(?![\d.])|(?:and|or)(?![\w-]))/.test(a);
}
