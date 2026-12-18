// The format-neutral node of a chain (ADR 0008 decision 3, Q241): `{ kind: "derive", fn, args, params }`, the model's own node, so no CSS text is made here; the CSS-family adapters
// write it as CSS. One `derive` per modifier, the previous one first among the arguments. Assumes the chain passed `evaluateChain`'s checks.
import type { Expr } from "../model/types.js";
import { evaluateChain, literalOperand, refPath } from "./evaluate.js";
import type { EvalContext, FunctionTable } from "./evaluate.js";
import type { FnValue } from "../subsystem.js";

const isPlain = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/** One operand as a node: a number or a length literal, a reference, a nested derivation, a colour text. */
export function operandExpr(v: unknown, functions: FunctionTable): Expr {
  const path = refPath(v);
  if (path !== undefined) return { kind: "ref", path };
  if (isPlain(v) && typeof v["ref"] === "string") return chainExpression({ kind: "ref", path: v["ref"] }, v["modifiers"], functions);
  const lit = literalOperand(v);
  if (lit?.kind === "number") return { kind: "literal", value: { kind: "number", value: lit.value as number } };
  if (lit?.kind === "length") return { kind: "literal", value: { kind: "length", value: lit.value as number, unit: lit.unit as never, from: "string" } };
  return { kind: "literal", value: { kind: "color", value: String(v) } };
}

/** The chain as nested `derive` nodes over `source`. */
export function chainExpression(source: Expr, modifiers: unknown, functions: FunctionTable): Expr {
  let acc = source;
  for (const m of Array.isArray(modifiers) ? modifiers : []) {
    if (!isPlain(m)) continue;
    const [fn, arg] = Object.entries(m)[0] ?? [];
    if (fn === undefined) continue;
    const spec = Object.prototype.hasOwnProperty.call(functions, fn) ? functions[fn] : undefined;
    const form = spec?.argument?.form ?? "operand";
    let operands: Expr[];
    let params: Record<string, string | number | boolean> | undefined;
    if (form === "keys") {
      operands = [];
      params = Object.fromEntries(Object.entries(isPlain(arg) ? arg : {}).filter((e): e is [string, number] => typeof e[1] === "number"));
    } else if (form === "candidates") {
      const list = Array.isArray(arg) ? arg : isPlain(arg) && Array.isArray(arg["candidates"]) ? (arg["candidates"] as unknown[]) : [];
      operands = list.map((c) => operandExpr(c, functions));
      if (isPlain(arg) && typeof arg["method"] === "string") params = { method: arg["method"] };
    } else operands = [operandExpr(arg, functions)];
    acc = spec?.expression ? spec.expression(acc, operands, params) : { kind: "derive", fn, args: [acc, ...operands], ...(params !== undefined && { params }) };
  }
  return acc;
}

/**
 * The value of an expression of one-operand derivations (`derive` of a source and one operand, as a generator's steps are): each node is the evaluator's chain of one entry over the
 * value of its first argument, the operand's value written as the literal it is. Undefined where a ref has no value or an entry fails (the chain's messages are the evaluator's, not repeated here).
 */
export function evaluateExpr(e: Expr, context: EvalContext): FnValue | undefined {
  if (e.kind === "ref") return context.resolve(e.path);
  if (e.kind === "literal") {
    const v = e.value as { kind: string; value: unknown; unit?: string };
    return { kind: v.kind, value: v.value, ...(v.unit !== undefined && { unit: v.unit }) };
  }
  if (e.kind === "derive" && e.args.length === 1 && e.params !== undefined) {
    // a derivation with keyed arguments (`adjust`): the keys are the entry's argument
    const only = evaluateExpr(e.args[0]!, context);
    return only ? evaluateChain(only, [{ [e.fn]: e.params }], context).value : undefined;
  }
  if (e.kind !== "derive" || e.args.length !== 2) return undefined;
  const source = evaluateExpr(e.args[0]!, context);
  const operand = evaluateExpr(e.args[1]!, context);
  if (!source || !operand) return undefined;
  const arg = operand.kind === "length" ? `${operand.value}${operand.unit ?? "px"}` : operand.value;
  return evaluateChain(source, [{ [e.fn]: arg }], context).value;
}
