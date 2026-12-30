// The `./adapter` entry: core's output interface (docs/output-interface-0.2.md): `defineAdapter`, the model's own types, the types an adapter writes against, the naming helpers and the value guards.
// Named re-exports only (C36). The output interface is frozen at contract level 1 (`AdapterSpec.api`): an export or a member without `@experimental` changes or goes only in a minor 0.x release with a migration note; an optional field or an export may be
// added in any release. What is marked `@experimental` may change in a 0.2.x patch, with a changelog note: the part queries until the React Native adapter, and the derivation data, the browser floor, `ctx.raw` and `ctx.layers` and the tools' queries.
// `print` receives the finished model (Q752): read-only types, frozen objects. `test/api-golden` holds the surface.
// The helpers an adapter may call (`values`, `valueAt`, `spell`, `walk`) come through the `core` argument of `print`, never from here (Q725); they are conveniences over the same model. The tier-2 helpers
// (`compose`, `contexts`, `resolve`) and `canonicalize` and `conditionKey` come with tier 2 (Q747).
export { defineAdapter, FIRST_PARTY_KINDS } from "./core/output/index.js";
export { BANDS, CORE_STATE_MEMBERS } from "./core/output/index.js";
/** The part query types: the functions are on `core`. @experimental Experimental until the React Native adapter: a 0.2.x patch may change it, with a changelog note. */
export type { PartContext, PartEntry, Resolved } from "./core/query/resolve.js";
export type { ColourCheck } from "./core/query/checks.js";
export type { TokenInfo } from "./core/query/library.js";
export type { SurfaceSubjects } from "./core/build/surface.js";
export type { CodeDeclarations } from "./core/messages/declared.js";
export type { Level } from "./core/messages/message.js";
export type {
  Adapter, AdapterFloor, AdapterSpec, AtCondition, BooleanValue, Capabilities, Cascade, ColourForm, ColourTyped, ColourValue, ConditionDescriptor, ContainerCondition, Core, CssValue, EasingValue, EntryValue, File, FirstPartyKind, LengthValue, ListValue,
  Message, ModeValue, NumberValue, OptionsOf, PrintContext, ReportInput, ShadowValue, StringValue, StructuredValue, TimeValue, ValueEntry, Visitor, WhenValue,
} from "./core/output/index.js";
// The model and everything reachable from it, read-only (Q752, Q756, Q762): the source interfaces themselves are `readonly`.
export type {
  AxisInfo, BindInfo, Band, Breakpoint, Cell, Computed, Condition, Container, Context, CoreDeriveFn, Declaration, DerivationCell, DerivationFunction, DerivationLadder, DerivationResolved, DerivationScale, DerivationSeed, DerivationToken, Derivations, DeriveFn, Env, Expr, FontFace, FontFallback, FontFormat, FontFamilyFaces, Form, GeneratorUse, LengthUnit,
  ModeInfo, Override, Owner, Range, Read, ReadForm, Rule, Varying, VaryingLeaf, ScopeCopy, ScopeInfo, SetsRef, Source, StateInfo, StateMember, StateSet, Subject, ThemeModel, Token, TypedValue, Within,
} from "./core/model/types.js";
/** The node types an adapter's `options` schema is made of (build one with `@refractkit/core/options`), and the type a node accepts. */
export type { AnyNode, ArrNode, BoolNode, Infer, LitNode, NumNode, ObjNode, OneOfNode, StrNode, UnknownNode } from "./core/schema/builder.js";
export { isColor, isLength, isNumber, isString } from "./core/output/index.js";
// The naming helpers (ADR 0010 decision 6); also on `core` for an adapter that is handed it.
export type { NameOptions } from "./core/names/index.js";
export {
  anchorName, attributeName, camel, containerAnchorName, identifier, className, componentVarName, kebab, keyframesName, mixinVarName, modeAttributeName, partVarName, segments, toggleName,
} from "./core/names/index.js";
export { layerNames } from "./core/names/layers.js";
/** A range bound (a breakpoint name or a px width) in px, and a range as its px interval: how an adapter reads an `at` range. */
export { boundPx } from "./core/model/bound-px.js";
export { rangePx } from "./core/model/range-px.js";
/** The `within.part` of a utility rule's `group-` prefix: an ancestor marked `data-<prefix>-group`, never a component's part. */
export { GROUP_PART } from "./core/model/types.js";
/** Whether a condition is the env layer's (`refract.env.*`): an accessibility setting; `print` and `dir` stay in their band. */
export { isA11yEnv } from "./core/model/a11y-env.js";
