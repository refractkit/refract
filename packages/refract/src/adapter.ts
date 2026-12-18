// The `./adapter` entry: core's output interface and naming helper. Named re-exports only (C36).
// The model types, the value guards and the condition identity (experimental until M2.1); `parseIf` is the build's, not an adapter's.
export { BANDS, canonicalize, conditionKey, isColor, isLength, isNumber, isString } from "./core/output/index.js";
export type {
  AxisInfo, Band, Breakpoint, CanonicalOptions, Condition, Container, Context, CoreDeriveFn, Declaration, DeriveFn, Env, Expr, LengthUnit, ModeInfo, Override, Owner,
  Range, Rule, SetsRef, Source, StateSet, Subject, ThemeModel, Token, TypedValue, Within,
} from "./core/output/index.js";
// The naming helpers (ADR 0010 decision 6). @experimental: S2 (M1.T4.S2) moves them onto `core`.
/** @experimental */
export type { NameOptions } from "./core/names/index.js";
export {
  anchorName, attributeName, camel, identifier, className, componentVarName, kebab, keyframesName, mixinVarName, modeAttributeName, partVarName, pxSeedName, segments, toggleName, variableName,
} from "./core/names/index.js";
