// What styled-components' CSS processor (stylis) would change in meaning, written another way before it gets there. It takes every `&` of a selector as the rule around, inside a string or an escape too
// (`[title="&"]` would become `[title=""]`, `.a\&b` another class), and a global block has no rule around, so there a bare `&` would just vanish (`&:hover` would hover every element).

/** `&` as a CSS escape; the space ends it. */
const ESCAPED = "\\26 ";

/** A selector with no `&` left: in a string or an escape it is the escape of the same character, and a bare one, which outside any rule is the root of the sheet at no specificity, is `:where(:scope)`. */
export function safeSelector(selector: string): string {
  let out = "";
  let quote = "";
  for (let i = 0; i < selector.length; i++) {
    const c = selector[i]!;
    if (c === "\\") {
      const next = selector[++i] ?? "";
      out += next === "&" ? ESCAPED : c + next;
      continue;
    }
    if (c === "&") out += quote === "" ? ":where(:scope)" : ESCAPED;
    else out += c;
    if (quote === "" && (c === '"' || c === "'")) quote = c;
    else if (c === quote) quote = "";
  }
  return out;
}
