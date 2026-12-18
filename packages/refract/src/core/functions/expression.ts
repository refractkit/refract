// The format-neutral node of a chain (ADR 0008 decision 3, Q241): `{ kind: "derive", fn, args, params }`, the model's own node, so no CSS text is made here; the CSS-family adapters
// write it as CSS. One `derive` per modifier, the previous one first among the arguments. Assumes the chain passed `evaluateChain`'s checks.
import type { Expr } from "../model/types.js";
import { literalOperand, refPath } from "./evaluate.js";
import type { FunctionTable } from "./evaluate.js";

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
