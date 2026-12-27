// The format-neutral node of a chain (ADR 0008 decision 3, Q241): `{ kind: "derive", fn, args, params }`, the model's own node, so no CSS text is made here; the CSS-family adapters
// write it as CSS. One `derive` per modifier, the previous one first among the arguments. Assumes the chain passed `evaluateChain`'s checks.
import type { Expr } from "../model/types.js";
import { evaluateChain, literalOperand, refPath } from "./evaluate.js";
import type { EvalContext, FunctionTable, KindTable } from "./evaluate.js";
import type { FnValue } from "../subsystem.js";
import { hasOwn, isObj } from "../is-obj.js";


/** One operand as a node: a number or a length literal, a reference, a nested derivation, a colour text. */
export function operandExpr(v: unknown, functions: FunctionTable, kinds?: KindTable): Expr {
  const path = refPath(v);
  if (path !== undefined) return { kind: "ref", path };
  if (isObj(v) && typeof v["ref"] === "string") return chainExpression({ kind: "ref", path: v["ref"] }, v["modifiers"], functions, kinds);
  const lit = literalOperand(v, kinds);
  if (lit?.kind === "number") return { kind: "literal", value: { kind: "number", value: lit.value as number } };
  if (lit !== undefined && kinds?.[lit.kind]?.units !== undefined) return { kind: "literal", value: { kind: "css", text: String(v).trim() } };
  if (lit?.kind === "length") return { kind: "literal", value: { kind: "length", value: lit.value as number, unit: lit.unit as never, from: "string" } };
  return { kind: "literal", value: { kind: "color", value: String(v) } };
}

/** The chain as nested `derive` nodes over `source`. */
export function chainExpression(source: Expr, modifiers: unknown, functions: FunctionTable, kinds?: KindTable): Expr {
  let acc = source;
  for (const m of Array.isArray(modifiers) ? modifiers : []) {
    if (!isObj(m)) continue;
    const [fn, arg] = Object.entries(m)[0] ?? [];
    if (fn === undefined) continue;
    const spec = hasOwn(functions, fn) ? functions[fn] : undefined;
    const form = spec?.argument?.form ?? "operand";
    let operands: Expr[];
    let params: Record<string, string | number | boolean> | undefined;
    if (form === "keys") {
      operands = [];
      params = Object.fromEntries(Object.entries(isObj(arg) ? arg : {}).filter((e): e is [string, number] => typeof e[1] === "number"));
    } else if (form === "candidates") {
      const list = Array.isArray(arg) ? arg : isObj(arg) && Array.isArray(arg["candidates"]) ? (arg["candidates"] as unknown[]) : [];
      const over = isObj(arg) && Array.isArray(arg["over"]) ? (arg["over"] as unknown[]) : [];
      operands = [...list, ...over].map((c) => operandExpr(c, functions, kinds));
      if (isObj(arg) && typeof arg["method"] === "string") params = { method: arg["method"] };
      if (over.length > 0) params = { ...params, over: over.length };
    } else operands = [operandExpr(arg, functions, kinds)];
    acc = spec?.expression ? spec.expression(acc, operands, params) : { kind: "derive", fn, args: [acc, ...operands], ...(params !== undefined && { params }) };
  }
  return acc;
}

/**
 * A `candidates`-form node's operands, split (Q1056): the candidates, then `params.over` trailing operands, the extra backgrounds `contrast` judges on. The model keeps them as operands so
 * the reads graph orders and checks them; every reader splits here.
 */
export function splitOver<T>(operands: readonly T[], params: Readonly<Record<string, unknown>> | undefined): { candidates: T[]; over: T[] } {
  const n = typeof params?.["over"] === "number" ? params["over"] : 0;
  return { candidates: operands.slice(0, operands.length - n), over: operands.slice(operands.length - n) };
}

/** An operand as the evaluator reads it in an argument: a number, a length string, a colour text, `{ ref }`, or `{ ref, modifiers }` for a nested derivation. Undefined where the node has no such form. */
function rawOf(e: Expr | undefined, functions: FunctionTable, context?: EvalContext): unknown {
  if (e === undefined) return undefined;
  if (e.kind === "ref") return { ref: e.path };
  if (e.kind === "literal") {
    const v = e.value as { kind: string; value: unknown; unit?: string; text?: string };
    return v.kind === "length" ? `${v.value}${v.unit ?? "px"}` : v.kind === "css" ? v.text : v.value;
  }
  if (e.kind !== "derive") return undefined;
  const c = chainOf(e, functions, context);
  if (c.root.kind === "ref") return { ref: c.root.path, modifiers: c.entries };
  // a derivation over a literal (`pow(1.25, -2)`) has no `{ ref }` form: its value is the operand
  const v = context && evaluateExpr(e, context);
  return v && (v.kind === "length" ? `${v.value}${v.unit ?? "px"}` : v.value);
}

/**
 * A derivation as the evaluator's chain: its first source (the innermost first argument) and one entry per node, outermost last, so the result is mapped once at the end (Q667). The
 * argument of an entry is read by the function's own form (`argument.form`): keyed (the params), candidates (`{ candidates, method? }`), or one operand. A node whose operands do not
 * fit the form is a `problem`, never guessed at.
 */
export function chainOf(e: Expr, functions: FunctionTable, context?: EvalContext): { root: Expr; entries: Record<string, unknown>[]; problem?: string } {
  const entries: Record<string, unknown>[] = [];
  let problem: string | undefined;
  let root = e;
  while (root.kind === "derive") {
    const [, ...operands] = root.args;
    const spec = hasOwn(functions, root.fn) ? functions[root.fn] : undefined;
    const form = spec?.argument?.form ?? "operand";
    const raw = (o: Expr): unknown => rawOf(o, functions, context);
    let arg: unknown;
    if (form === "keys") arg = root.params;
    else if (form === "candidates") {
      const { candidates, over } = splitOver(operands, root.params);
      arg = { candidates: candidates.map(raw), ...(root.params?.["method"] !== undefined && { method: root.params["method"] }), ...(over.length > 0 && { over: over.map(raw) }) };
    }
    else arg = raw(operands[0]);
    if ((form === "keys" ? operands.length > 0 : form === "candidates" ? operands.length === 0 : operands.length !== (spec?.argument ? 1 : 0)) && spec) problem ??= `${root.fn} was given ${operands.length} operand${operands.length === 1 ? "" : "s"}, which its argument form (${form}) does not take`;
    entries.unshift({ [root.fn]: arg });
    root = root.args[0]!;
  }
  return { root, entries, ...(problem !== undefined && { problem }) };
}

/**
 * The value of a derivation over the values of the tokens it reads (`context.resolve`), by the one evaluator: the chain of `chainOf`. A literal root is read as written; undefined where a
 * ref has no value, the chain has a problem, or an entry fails (the chain's messages are the evaluator's, not repeated here).
 */
export function evaluateExpr(e: Expr, context: EvalContext): FnValue | undefined {
  if (e.kind === "ref") return context.resolve(e.path);
  if (e.kind === "literal") {
    const v = e.value as { kind: string; value: unknown; unit?: string };
    return { kind: v.kind, value: v.value, ...(v.unit !== undefined && { unit: v.unit }) };
  }
  if (e.kind !== "derive") return undefined;
  const { root, entries, problem } = chainOf(e, context.functions, context);
  const source = problem === undefined ? evaluateExpr(root, context) : undefined;
  return source && evaluateChain(source, entries, context).value;
}
