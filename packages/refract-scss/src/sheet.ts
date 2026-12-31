// A whole CSS text the shared printer gives (the token block, the font faces) made safe for a Sass file: the same shield as the rules', applied to each at-rule, selector and declaration where
// it stands, so the text keeps its shape. It reads what that printer writes: every declaration ends in `;`, and a comment stands on a line of its own.
import { shield, shieldAtRule, shieldText } from "./shield.js";

/** At-rules whose condition Sass would read, do the maths of or round. */
const CONDITIONAL = /^@(media|container|supports)\s/;

/** One piece up to a `{`, `;` or `}`, its surrounding white space kept. */
function piece(text: string, end: string): string {
  const [, before, body, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
  if (body === "") return text;
  if (end === "{") return `${before}${CONDITIONAL.test(body!) ? shieldAtRule(body!) : body!.startsWith("@") ? body : shieldText(body!)}${after}`;
  if (body!.startsWith("@")) return text;
  if (body!.startsWith("--")) return shieldText(text);
  const at = body!.indexOf(":");
  return `${before}${body!.slice(0, at)}: ${shield(body!.slice(at + 1).trim())}${after}`;
}

export function shieldSheet(css: string): string {
  let out = "";
  let from = 0;
  let depth = 0; // inside `(…)` and `[…]`, where `{`, `;` and `}` end nothing
  for (let i = 0; i < css.length; i++) {
    const c = css[i]!;
    if (c === "/" && css[i + 1] === "*") {
      // a comment stays one (Sass reads `#{` in it)
      const end = css.indexOf("*/", i + 2) + 2;
      out += css.slice(from, i) + css.slice(i, end).replace(/#\{/g, "# {");
      from = end;
      i = end - 1;
    } else if (c === "\\") i++;
    else if (c === '"' || c === "'") {
      i++;
      while (i < css.length && css[i] !== c) i += css[i] === "\\" ? 2 : 1;
    } else if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (depth === 0 && (c === "{" || c === ";" || c === "}")) {
      out += piece(css.slice(from, i), c) + c;
      from = i + 1;
    }
  }
  return out + css.slice(from);
}
