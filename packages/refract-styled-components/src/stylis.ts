// What styled-components' CSS processor (stylis) would change in meaning, written another way before it gets there. It takes every `&` of a selector as the rule around, inside a string or an escape too
// (`[title="&"]` would become `[title=""]`, `.a\&b` another class), and a global block has no rule around, so there a bare `&` would just vanish (`&:hover` would hover every element).

/** `&` as a CSS escape; the space ends it. */
const ESCAPED = "\\26 ";

/**
 * A styled component written in a server component gets a `<style>` before it in the page, a sibling that `:first-child` and the others count. These count every sibling but a `<style>`, at the weight they had
 * (the browsers of `of` are the base of the theme's CSS). styled-components has a plugin for it, which a server component can't be given.
 */
const COUNTED = " of :where(:not(style))";
const CHILD = /:(?:(first|last|only)-child(?![\w-])|(nth(?:-last)?-child)\(([^()]*)\))/iy;
const childOf = ([all, end, nth, args]: readonly (string | undefined)[]): string => {
  if (nth !== undefined) return /\sof\s/i.test(args!) ? all! : `:${nth.toLowerCase()}(${args!}${COUNTED})`;
  const first = `:nth-child(1${COUNTED})`;
  const last = `:nth-last-child(1${COUNTED})`;
  const which = end!.toLowerCase();
  return which === "first" ? first : which === "last" ? last : `${first}:where(${last})`;
};

/** A selector as stylis and a server component need it. No `-child` counts a `<style>`, and there is no `&` left: in a string or an escape it is the escape of the same character, and a bare one, which outside any rule is the root of the sheet at no specificity, is `:where(:scope)`. */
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
    if (c === ":" && quote === "") {
      CHILD.lastIndex = i;
      const child = CHILD.exec(selector);
      if (child !== null) {
        out += childOf(child);
        i += child[0].length - 1;
        continue;
      }
    }
    if (c === "&") out += quote === "" ? ":where(:scope)" : ESCAPED;
    else out += c;
    if (quote === "" && (c === '"' || c === "'")) quote = c;
    else if (c === quote) quote = "";
  }
  return out;
}

/**
 * Does a declaration hold `//` outside a string and brackets? CSS keeps it (in a custom property: `--src: https://x.example`), stylis reads a comment to the end of the line, or of the whole minified sheet,
 * and no spelling of the two characters survives it.
 */
export function cutByStylis(text: string): boolean {
  let quote = "";
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === "\\") i++;
    else if (quote !== "") quote = c === quote ? "" : quote;
    else if (c === '"' || c === "'") quote = c;
    else if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "/" && text[i + 1] === "*") i = Math.max(text.indexOf("*/", i + 2), i) + 1;
    else if (c === "/" && text[i + 1] === "/" && depth === 0) return true;
  }
  return false;
}
