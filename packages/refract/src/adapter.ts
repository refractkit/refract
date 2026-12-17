// The `./adapter` entry: core's output interface and naming helper. Named re-exports only (C36).
// The model types, the value guards and the condition identity (experimental until M2.1); `parseIf` is the build's, not an adapter's.
export { BANDS, canonicalize, conditionKey, isColor, isLength, isNumber, isString } from "./core/output/index.js";
export type {
  AxisInfo, Band, Breakpoint, CanonicalOptions, Condition, Container, Context, CoreDeriveFn, Declaration, DeriveFn, Env, Expr, LengthUnit, ModeInfo, Override, Owner,
  Range, Rule, SetsRef, Source, StateSet, Subject, ThemeModel, Token, TypedValue, Within,
} from "./core/output/index.js";
