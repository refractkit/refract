// core: builds the theme model from the raw theme (ADR 0001).
export * from "./output/index.js";
export * from "./names/index.js";
export * as schema from "./schema/index.js";
export * as messages from "./messages/index.js";
export * as grammar from "./grammar/index.js";
export { defineSubsystem, domainOf, HOOKS, keys, kindOf, setting, printSettingsOf, SlotTable, slotData, token, unitDefaults } from "./subsystem.js";
export { catalogueOf, checkRegistry } from "./registry.js";
export { colourRow, kw, mergeCatalogue, resolveOverride, rows } from "./catalogue.js";
export type { Catalogue, MergedEntry, MergedShort } from "./catalogue.js";
export { rawThemeOf } from "./grammar/top.js";
export type { CatalogueEntry, CatalogueShort, CheckQuery, CheckSpec, FunctionSpec, GeneratorSeed, GeneratorSpec, HookContext, HookName, KeyOptions, KindSpec, Kinds, PrintedBlock, PrintedJoin, PropsFn, Schema, Setting, Slice, SlotSpec, StructuresHook, Subsystem, TokenOptions, TokenSlot, TokensHook } from "./subsystem.js";
export { BASE_KINDS, CSS_ANGLE, CSS_NUMBER_UNIT, cssNumberProblem, keywordProblem, kindProblem, numberOptions, printCssNumber, printLength, printNumber, printText, referenceName, referenceNameProblem, subKind, UNITLESS } from "./kinds.js";
export { joined, joinOf, layersOf, lengthFieldProblem, lengthPart, textPart, unsafeTextProblem } from "./kinds-structured.js";
export type { JoinExpr, Layer, Part } from "./kinds-structured.js";
export type { KindProblem, PrintSettings, SubKindData } from "./kinds.js";
export { createBuild, STAGE_NAMES } from "./build/build.js";
export type { BuildAdapter, BuildAdapterInput, BuildOptions, BuildResult, Files, Grammars, StageName, StageTrace } from "./build/build.js";
export * as colour from "./colour/index.js";
