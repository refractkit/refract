// The specificity of a selector as Selectors 4 counts it: `:where()` is 0, `:not()`, `:is()` and `:has()` count their argument, an attribute and a pseudo-class are one class each. The tokens layer asserts every selector it prints
// is exactly (0,1,0) (ADR 0003 decision 4: equal specificity, so source order decides and the invariant keeps values right).
export type Specificity = [number, number, number];

/** `:where(…)` removed at any depth of parentheses (a `:where()` holding a `:has()` holding a `:not()` is three deep). */
function withoutWhere(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; ) {
    if (!s.startsWith(":where(", i)) out += s[i++];
    else {
      let depth = 0;
      for (i += ":where".length; i < s.length; i++) {
        if (s[i] === "(") depth++;
        else if (s[i] === ")" && --depth === 0) { i++; break; }
      }
    }
  }
  return out;
}

/** A selector list's items, split at its top-level commas (a `within` read prints a list). */
export function selectorItems(selector: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i]!;
    if (ch === "\\") i++;
    else if (quote !== "") { if (ch === quote) quote = ""; }
    else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    else if (ch === "," && depth === 0) { out.push(selector.slice(start, i).trim()); start = i + 1; }
  }
  out.push(selector.slice(start).trim());
  return out;
}

/** A selector list counts as its largest item (Selectors 4 gives each item its own; the tokens layer allows no list: `assertTokenSelector`). */
export function specificityOf(selector: string): Specificity {
  const items = selectorItems(selector);
  if (items.length > 1) return items.map(one).reduce((m, x) => (x[0] > m[0] || (x[0] === m[0] && (x[1] > m[1] || (x[1] === m[1] && x[2] > m[2]))) ? x : m));
  return one(selector);
}

function one(selector: string): Specificity {
  // an escaped character is part of its name (`.df-dark\:bg-ink` is one class), so it goes first
  let s = selector.replace(/\\(?:[\da-f]{1,6}\s?|.)/gi, "x").replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""');
  s = withoutWhere(s);
  for (let prev = ""; prev !== s; ) {
    prev = s;
    s = s.replace(/:(?:not|is|has)\(([^()]*)\)/g, " $1 ");
  }
  const ids = (s.match(/#[\w-]+/g) ?? []).length;
  const classes = (s.match(/\[[^\]]*\]|\.[\w-]+|(?<!:):[\w-]+/g) ?? []).length;
  const types = (s.replace(/\[[^\]]*\]/g, "").match(/(?:^|[\s>+~])[a-zA-Z][\w-]*/g) ?? []).length + (s.match(/::[\w-]+/g) ?? []).length; // a pseudo-element counts as a type
  return [ids, classes, types];
}

/** Throws (a bug of the printer or of a mode name, never a message) unless the selector is one compound selector at (0,1,0). */
export function assertTokenSelector(selector: string): string {
  const [a, b, c] = specificityOf(selector);
  if (selector.includes(",") || a !== 0 || b !== 1 || c !== 0) throw new Error(`the tokens layer prints only selectors at specificity (0,1,0), and ${selector} is (${a},${b},${c})${selector.includes(",") ? " and a list" : ""}`);
  return selector;
}
