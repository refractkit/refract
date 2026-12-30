// core's output interface: model types, `defineAdapter`, capabilities, `contexts()`, `resolve()`; public at
// `./adapter`, frozen at contract level 1 (ADR 0001 §5, ADR 0010 decision 10).
export { BANDS } from "../model/types.js";
export type {
  AxisInfo, BindInfo, Band, Breakpoint, Condition, Container, Context, CoreDeriveFn, Declaration, DeriveFn, Env, Expr, LengthUnit, ModeInfo, Override, Owner, Range, Rule,
  SetsRef, Source, StateInfo, StateMember, StateSet, Subject, ThemeModel, Token, TypedValue, Within,
} from "../model/types.js";
export { CORE_STATE_MEMBERS } from "../model/state-members.js";
export { isColor, isLength, isNumber, isString } from "../model/values.js";
export { canonicalize, conditionKey, ConditionError, parseIf } from "../model/condition.js";
export type { CanonicalOptions } from "../model/condition.js";
export { ADAPTER, defineAdapter, FIRST_PARTY_KINDS } from "./adapter.js";
export type {
  Adapter, AdapterFloor, AdapterSpec, AtCondition, Capabilities, Cascade, ColourForm, ColourTyped, ColourValue, ConditionDescriptor, BooleanValue, CssValue, ListValue, StructuredValue, ContainerCondition, Core, EasingValue, EntryValue, File, FirstPartyKind, TimeValue, LengthValue, Message, ModeValue, OptionsOf,
  NumberValue, PrintContext, ReportInput, ShadowValue, StringValue, ValueEntry, Visitor, WhenValue,
} from "./adapter.js";
