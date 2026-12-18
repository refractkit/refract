// The `./adapter` entry: core's output interface, tier 1 (docs/output-interface-0.2.md): `defineAdapter`, the types an adapter writes against, the naming helpers and the value guards. Named
// re-exports only (C36). Experimental until M2.1. The helpers an adapter calls (`values`, `valueAt`, `spell`, `walk`) come through the `core` argument of `print`, never from here (Q725); the model is
// opaque (`ThemeModel`), read only through `core`. The model's own types, `Rule`, `BANDS`, `canonicalize` and `conditionKey` are tier 2 and come back with it (Q747).
export { defineAdapter, FIRST_PARTY_KINDS } from "./core/output/index.js";
export type {
  Adapter, AdapterSpec, AtCondition, Capabilities, Cascade, ColourForm, ColourTyped, ColourValue, ConditionDescriptor, ContainerCondition, Core, EasingValue, EntryValue, File, FirstPartyKind, LengthValue,
  Message, ModeValue, NumberValue, OpaqueModel as ThemeModel, PrintContext, ReportInput, ShadowValue, StringValue, TimeValue, ValueEntry, Visitor, WhenValue,
} from "./core/output/index.js";
export type { CoreDeriveFn, DeriveFn, Expr, LengthUnit, TypedValue } from "./core/output/index.js";
export { isColor, isLength, isNumber, isString } from "./core/output/index.js";
// The naming helpers (ADR 0010 decision 6); also on `core` for an adapter that is handed it.
/** @experimental */
export type { NameOptions } from "./core/names/index.js";
export {
  anchorName, attributeName, camel, identifier, className, componentVarName, kebab, keyframesName, mixinVarName, modeAttributeName, partVarName, pxSeedName, segments, toggleName, variableName,
} from "./core/names/index.js";
