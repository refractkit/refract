// The font family kind's check (step 72 section 3, P9): one string as CSS writes a stack. No empty entry, balanced quotes, nothing that ends or changes a declaration, and an
// unquoted family is identifiers (`Inter`, `Playfair Display`); a name with anything else is written in quotes.
import { unsafeTextProblem } from "../../core/kinds-structured.js";
import type { KindProblem } from "../../core/subsystem.js";

const IDENT = /^-?[A-Za-z_][A-Za-z0-9_-]*$/;
const FIX = 'write the stack as one string ("Inter, system-ui, sans-serif"), a family with a space or a digit in quotes ("\'Playfair Display\', serif")';
const q = (v: unknown): string => (typeof v === "string" ? JSON.stringify(v) : String(v));
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/** Why a value is not a font stack, or undefined. Takes the model's value or the written one; `{ literal }` and CSS text are the author's. */
export function fontStackProblem(v: unknown): KindProblem | undefined {
  if (isObj(v) && typeof v["literal"] === "string" && Object.keys(v).length === 1) return undefined;
  if (isObj(v) && v["kind"] === "css") return undefined;
  const text = typeof v === "string" ? v : isObj(v) && v["kind"] === "string" && typeof v["value"] === "string" ? v["value"] : undefined;
  if (text === undefined) return { problem: `${q(v)} is not a font stack`, fix: FIX };
  if (text.trim() === "") return { problem: "the font stack is empty", fix: FIX };
  const unsafe = unsafeTextProblem(text);
  if (unsafe) return { problem: `the font stack ${unsafe.problem}`, fix: unsafe.fix };
  const items: string[] = [];
  let cur = "";
  let quote = "";
  for (const c of text) {
    if (quote) {
      if (c === quote) quote = "";
      cur += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      cur += c;
    } else if (c === ",") {
      items.push(cur);
      cur = "";
    } else cur += c;
  }
  items.push(cur);
  if (items.some((i) => i.trim() === "")) return { problem: `the font stack ${q(text)} has an empty entry (a comma with no family)`, fix: FIX };
  for (const item of items.map((i) => i.trim())) {
    if (/^["']/.test(item) || item.includes("(")) continue; // a quoted family, or a function (`var(--f)`) the browser reads
    const bad = item.split(/\s+/).find((w) => !IDENT.test(w));
    if (bad !== undefined) return { problem: `the family ${q(item)} has "${bad}", which is not an identifier, so it needs quotes`, fix: `write ${JSON.stringify(`'${item}'`)} in quotes` };
  }
  return undefined;
}
