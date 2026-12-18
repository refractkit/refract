// The derivation functions (M1.T3.S5): the chain evaluator, the format-neutral node of a chain, and core's four.
export { CORE_FUNCTION_SPECS } from "./core-functions.js";
export { evaluateChain, literalOperand, refPath } from "./evaluate.js";
export type { ChainResult, EvalContext, FunctionTable } from "./evaluate.js";
export { chainExpression, evaluateExpr, operandExpr } from "./expression.js";
