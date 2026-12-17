// core's output interface: model types, `defineAdapter`, capabilities, `contexts()`, `resolve()`; public at
// `./adapter`, experimental until M2.1 (ADR 0001 §5, ADR 0010 decision 10).
export { BANDS } from "../model/types.js";
export type {
  AxisInfo, BindInfo, Band, Breakpoint, Condition, Container, Context, CoreDeriveFn, Declaration, DeriveFn, Env, Expr, LengthUnit, ModeInfo, Override, Owner, Range, Rule,
  SetsRef, Source, StateInfo, StateMember, StateSet, Subject, ThemeModel, Token, TypedValue, Within,
} from "../model/types.js";
export { isColor, isLength, isNumber, isString } from "../model/values.js";
export { canonicalize, conditionKey, ConditionError, parseIf } from "../model/condition.js";
export type { CanonicalOptions } from "../model/condition.js";
