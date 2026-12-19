// A global element's key as a selector list (ADR 0002 decision 13, Q406; step 149): what the build checks of it. The printer splits the key itself (refract-css `selectorItems`).
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";

const msg = (code: Code, path: string, problem: string, fix: string): Message => ({ code, level: CODES[code].level, path, problem, fix });

/** Pseudo-classes that are not states: kept in a key without a warning. */
const STRUCTURAL = new Set(["root", "not", "is", "where", "has", "host", "lang", "dir", "scope"]);

/**
 * Checks one key: an empty list item, an unbalanced bracket, parenthesis or quote, a `{`, `}` or `;` outside a string (errors, `shape.selector`), a pseudo-class that a state key
 * says better (warning, `shape.selector-state`). A backslash escapes the next character, in or out of a string.
 */
export function checkSelectorKey(key: string, path: string): Message[] {
  const out: Message[] = [];
  const stack: string[] = [];
  let quote = "";
  let item = "";
  const items: string[] = [];
  const pseudo: string[] = [];
  for (let i = 0; i < key.length; i++) {
    const ch = key[i]!;
    if (ch === "\\") {
      item += ch + (key[i + 1] ?? "");
      i++;
      continue;
    }
    if (quote !== "") {
      if (ch === quote) quote = "";
      item += ch;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(" || ch === "[") stack.push(ch);
    else if (ch === ")" || ch === "]") {
      if (stack.pop() !== (ch === ")" ? "(" : "[")) {
        out.push(msg("shape.selector", path, `the selector ${JSON.stringify(key)} has an unbalanced ${ch}`, "balance the brackets and parentheses"));
        return out;
      }
    } else if (ch === "{" || ch === "}" || ch === ";") {
      out.push(msg("shape.selector", path, `the selector ${JSON.stringify(key)} holds ${ch}, which is no part of a selector`, "write the selector only; the declarations go in css"));
      return out;
    } else if (ch === "," && stack.length === 0) {
      items.push(item);
      item = "";
      continue;
    } else if (ch === ":" && stack.length === 0 && key[i + 1] !== ":" && key[i - 1] !== ":") {
      const m = /^[\w-]+/.exec(key.slice(i + 1));
      if (m && !STRUCTURAL.has(m[0])) pseudo.push(m[0]);
    }
    item += ch;
  }
  items.push(item);
  if (quote !== "" || stack.length > 0) {
    out.push(msg("shape.selector", path, `the selector ${JSON.stringify(key)} is not closed (${quote !== "" ? "a string" : `a ${stack[stack.length - 1]}`})`, "close the string, bracket or parenthesis"));
    return out;
  }
  if (items.some((x) => x.trim() === "")) out.push(msg("shape.selector", path, `the selector ${JSON.stringify(key)} has an empty item in its list`, "remove the extra comma"));
  for (const p of new Set(pseudo))
    out.push(msg("shape.selector-state", path, `the key ${JSON.stringify(key)} holds the pseudo-class :${p}, which the element's states say with the state vocabulary`, `write the state under the element (states: { ${p.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())}: { css: { … } } or when: [{ if: { state: … } }]) and leave :${p} out of the key`));
  return out;
}

/** A key item that ends in a pseudo-element (`::selection`, `p::first-line`): the `:where()` of a condition goes before it. */
export const endsInPseudoElement = (item: string): boolean => /::[\w-]+(\([^)]*\))?$/.test(item.trim());

/** A selector list's items, trimmed, split at the commas outside parentheses, brackets and strings (a backslash escapes the next character). An empty item stays: the build reports it. */
export function splitSelector(selector: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < selector.length; i++) {
    const ch = selector[i]!;
    if (ch === "\\") i++;
    else if (quote !== "") {
      if (ch === quote) quote = "";
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    else if (ch === "," && depth === 0) {
      out.push(selector.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(selector.slice(start).trim());
  return out;
}
