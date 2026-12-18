// core: builds the theme model from the raw theme (ADR 0001).
export * from "./output/index.js";
export * from "./names/index.js";
export * as schema from "./schema/index.js";
export * as messages from "./messages/index.js";
export * as grammar from "./grammar/index.js";
export { defineSubsystem, domainOf, HOOKS, keys, kindOf, setting, SlotTable, token } from "./subsystem.js";
export { checkRegistry } from "./registry.js";
export { rawThemeOf } from "./grammar/top.js";
export type { CatalogueEntry, CheckQuery, CheckSpec, FunctionSpec, GeneratorSpec, HookContext, HookName, KeyOptions, KindSpec, Kinds, PropsFn, Schema, Setting, Slice, SlotSpec, StructuresHook, Subsystem, TokenOptions, TokenSlot, TokensHook } from "./subsystem.js";
export { BASE_KINDS } from "./kinds.js";
export { createBuild, STAGE_NAMES } from "./build/build.js";
export type { BuildAdapter, BuildAdapterInput, BuildOptions, BuildResult, Files, Grammars, StageName, StageTrace } from "./build/build.js";
