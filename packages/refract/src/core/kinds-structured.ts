// Helpers for the structured kinds (ADR 0008 d3, hook 2; step 72 section 3): a structured value (layers of fields, or a block of steps) is the model's `struct`
// (layers of named fields, each an expression) or the layers as written; `check` reads its shape, `print` returns a `join` (text and token references,
// ADR 0002 d8) that every printer prints its own way. Nothing here names a domain or an interchange format: a kind says what its value is, and the subsystem
// that owns the kind passes its field rows in. `reference: "name"` (a kind's references print its name, not a variable) lives on `KindSpec`.
import { kindProblem, printLength } from "./kinds.js";
import type { PrintSettings } from "./kinds.js";
import type { Expr, TypedValue } from "./model/types.js";
import type { KindProblem, PrintedJoin } from "./subsystem.js";

export type Layer = Readonly<Record<string, Expr>>;
/** A join: the model's `derive` with `fn: "join"` (text parts are opaque CSS, the rest are expressions a printer prints its way). */
export type JoinExpr = PrintedJoin;
export type Part = string | Expr;

/** A plain object (not an array, not null). */
export const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const EXPR_KINDS = ["literal", "ref", "local", "external", "var", "derive", "struct"];
/** The model's expression, as opposed to a value written in a theme. */
export const isExpr = (v: unknown): v is Expr => isObj(v) && typeof v["kind"] === "string" && EXPR_KINDS.includes(v["kind"]);
const literalExpr = (value: TypedValue | { kind: "boolean"; value: boolean }): Expr => ({ kind: "literal", value: value as TypedValue });

/** A field as written, as an expression: a number, a string, a boolean, `{ ref }`, `{ var }`, `{ external }`; the model's expressions pass. Anything else is not a field. */
export function asExpr(x: unknown): Expr | undefined {
  if (isExpr(x)) return x;
  if (typeof x === "number") return literalExpr({ kind: "number", value: x });
  if (typeof x === "string") return literalExpr(x.includes("(") ? { kind: "css", text: x } : { kind: "string", value: x });
  if (typeof x === "boolean") return literalExpr({ kind: "boolean", value: x });
  if (isObj(x) && typeof x["ref"] === "string") return { kind: "ref", path: x["ref"] };
  if (isObj(x) && typeof x["var"] === "string") return { kind: "var", name: x["var"] };
  if (isObj(x) && typeof x["external"] === "string") return { kind: "external", name: x["external"] };
  if (isObj(x) && Array.isArray(x["join"])) {
    const args: Expr[] = [];
    for (const p of x["join"] as unknown[]) {
      const e = typeof p === "string" ? literalExpr({ kind: "css", text: p }) : asExpr(p);
      if (e === undefined) return undefined;
      args.push(e);
    }
    return { kind: "derive", fn: "join", args };
  }
  return undefined;
}

const isNoneText = (v: unknown): boolean =>
  v === "none" || (isObj(v) && (v["kind"] === "string" || v["kind"] === "css") && (v["value"] === "none" || v["text"] === "none")) || (isObj(v) && v["literal"] === "none");

/**
 * A list a field holds, as the model holds it: `"list"` for scalars (a `list` literal of strings and numbers), else the `valueKind` of a `struct` of the items (each an object of fields).
 * Undefined when an item is neither.
 */
function listExpr(items: readonly unknown[], valueKind: string): Expr | undefined {
  if (valueKind === "list") return items.every((i) => typeof i === "string" || typeof i === "number") ? literalExpr({ kind: "list", value: items } as TypedValue) : undefined;
  const layers: Record<string, Expr>[] = [];
  for (const item of items) {
    if (!isObj(item) || isExpr(item)) return undefined;
    const fields: Record<string, Expr> = {};
    for (const [k, x] of Object.entries(item)) {
      const e = asExpr(x);
      if (e === undefined) return undefined;
      fields[k] = e;
    }
    layers.push(fields);
  }
  return layers.length === 0 ? undefined : { kind: "struct", valueKind, layers };
}

/**
 * The layers of a structured value: the model's `struct`, or the layers as written (a layer, a list of layers); `"none"` for the keyword; undefined when it is none of them.
 * `lists` names the fields that hold a list when written (`property: ["opacity", "color"]`, `stops: [{ … }]`), each as `"list"` (scalars) or the `valueKind` of its items, so a written value reads as the model's.
 */
export function layersOf(value: unknown, lists: Readonly<Record<string, string>> = {}): readonly Layer[] | "none" | undefined {
  if (isNoneText(value)) return "none";
  if (isObj(value) && value["kind"] === "struct" && Array.isArray(value["layers"])) return value["layers"] as readonly Layer[];
  const written = Array.isArray(value) ? value : isObj(value) && !isExpr(value) ? [value] : undefined;
  if (!written || written.length === 0) return undefined;
  const out: Layer[] = [];
  for (const l of written) {
    if (!isObj(l)) return undefined;
    const fields: Record<string, Expr> = {};
    for (const [k, x] of Object.entries(l)) {
      const e = Array.isArray(x) && lists[k] !== undefined ? listExpr(x, lists[k]!) : asExpr(x);
      if (e === undefined) return undefined;
      fields[k] = e;
    }
    out.push(fields);
  }
  return out;
}

/** The literal a field holds, or undefined when it is a reference, a derivation or another expression. */
export const literalOfField = (e: Expr | undefined): unknown => (e && e.kind === "literal" ? e.value : undefined);

const ZERO = /^[+-]?(?:0+(?:\.0*)?|\.0+)[a-z%]*$/i;
/** A literal that is zero: the number 0, a length of 0, or text such as `"0"`, `"0px"`. A reference is never zero (Q559: by value). */
export function isZero(e: Expr | undefined): boolean {
  const v = literalOfField(e) as { kind?: string; value?: unknown; text?: string } | undefined;
  if (!v) return false;
  if ((v.kind === "number" || v.kind === "length") && typeof v.value === "number") return v.value === 0;
  const text = v.kind === "css" ? v.text : v.kind === "string" ? v.value : undefined;
  return typeof text === "string" && ZERO.test(text.trim());
}

/** A join of parts: adjacent text merges, an expression stays one part, so a printer prints each reference its own way. */
export function joinOf(parts: readonly Part[]): JoinExpr {
  const args: Expr[] = [];
  let text = "";
  const flush = (): void => {
    if (text !== "") args.push({ kind: "literal", value: { kind: "css", text } });
    text = "";
  };
  for (const p of parts) {
    if (typeof p === "string") text += p;
    else {
      flush();
      args.push(p);
    }
  }
  flush();
  return { kind: "derive", fn: "join", args };
}
/** `a b c` (spaces) or `a, b, c` between parts that exist. */
export const joined = (items: readonly (readonly Part[])[], sep: string): Part[] => items.flatMap((it, i) => (i === 0 ? [...it] : [sep, ...it]));

const textOf = (v: unknown): string | undefined => {
  if (typeof v === "string") return v;
  if (isObj(v)) {
    if (typeof v["text"] === "string") return v["text"];
    if (typeof v["value"] === "string") return v["value"];
    if (typeof v["literal"] === "string") return v["literal"];
  }
  return undefined;
};

/**
 * A length field as a part: a number is px (rem by the slot's unit and `rootSize`), text as written, any other expression as itself. A zero prints bare (`0`, not `0px`):
 * the one place a zero loses its unit is a structured layer, where spec 72's golden writes `0 0 0 3px`; a base length prints `0px` (`printLength`).
 */
export function lengthPart(e: Expr, s: PrintSettings = {}): Part {
  const v = literalOfField(e);
  if (v === undefined) return e;
  if (isZero(e)) return "0";
  const n = isObj(v) && v["kind"] === "number" ? v["value"] : v;
  if (typeof n === "number") return printLength(n, s);
  if (isObj(v) && v["kind"] === "length") return printLength(v, s);
  return textOf(v) ?? e;
}
/** A field printed as text when it is a literal (a keyword, a colour keyword), else as itself. */
export function textPart(e: Expr): Part {
  const v = literalOfField(e);
  return v === undefined ? e : (textOf(v) ?? (typeof v === "number" ? String(v) : e));
}

/** A problem about a layer, in the words of a message. */
export const problem = (problemText: string, fix: string): KindProblem => ({ problem: problemText, fix });

const LENGTH_TEXT = /^([+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+))([A-Za-z%]*)$/;

/**
 * Why a value is not a length field, or undefined: a literal is checked as a length (a string too: its number may not be below `min`), anything else is an expression a later
 * pass reads. `percent: false` refuses a percentage, which a field printed in a shorthand cannot take.
 */
export function lengthFieldProblem(e: Expr, label: string, o: { min?: number; percent?: boolean } = {}): KindProblem | undefined {
  const v = literalOfField(e);
  if (v === undefined) return e.kind === "literal" ? problem(`${label} is not a length`, "write a number (px) or a length string") : undefined;
  const inner = isObj(v) && v["kind"] === "number" ? v["value"] : isObj(v) && v["kind"] === "string" ? v["value"] : v;
  const bad = kindProblem("length", inner, undefined, o.min);
  if (bad) return { problem: `${label}: ${bad.problem}`, fix: bad.fix };
  const m = typeof inner === "string" ? LENGTH_TEXT.exec(inner.trim()) : null;
  if (m && o.percent === false && m[2] === "%") return problem(`${label} ${JSON.stringify(inner)} is a percentage`, "write a length (px, rem) or a number");
  if (m && o.min !== undefined && Number(m[1]) < o.min) return problem(`${label} ${JSON.stringify(inner)} is below ${o.min}`, `write ${o.min} or more`);
  return undefined;
}

/**
 * Why text may not be written into a declaration, a list or a name: it ends or opens one (`;`, `{`, `}`), sets the importance (`!`), or has a parenthesis, bracket or quote
 * with no partner, outside quotes. Undefined when it is safe. A reference in text is written as a placeholder before the call.
 */
export function unsafeTextProblem(text: string): KindProblem | undefined {
  let quote = "";
  let depth = 0;
  for (const c of text) {
    if (quote) {
      if (c === quote) quote = "";
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    else if (c === ";" || c === "{" || c === "}" || c === "!") return problem(`${JSON.stringify(text)} has a "${c}", which ends or changes the declaration it is printed in`, `remove the "${c}"; write one plain value`);
    else if (c === "(") depth++;
    else if (c === ")" && --depth < 0) return problem(`${JSON.stringify(text)} has a ")" with no "("`, 'remove it, or write the "(" it closes');
  }
  if (quote) return problem(`${JSON.stringify(text)} has an unclosed ${quote} quote`, `close the ${quote} quote`);
  if (depth > 0) return problem(`${JSON.stringify(text)} has a "(" with no ")"`, 'close it with ")"');
  return undefined;
}
