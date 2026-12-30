// The `./build` entry (`@refractkit/core/build`): `build(raw, config?, options?)` (ADR 0001 decision 12), the whole pipeline in memory, bound to the six subsystems' grammars. Core
// takes the grammars as an argument (it never imports a subsystem), so the binding lives at the package root, as the main entry does. A separate entry keeps the main entry
// (the helpers a theme file imports) at its few hundred bytes: a theme file does not carry the compiler.
import { createBuild } from "./core/build/build.js";
import { createMergeIncludes } from "./core/config/include.js";
import { SUBSYSTEMS } from "./subsystems/index.js";

export const build = createBuild(SUBSYSTEMS);
/** Merges include files (`include` of a `themes` entry) into a theme: components and domain mixins only; a name written twice is an error naming both files. */
export const mergeIncludes = createMergeIncludes(SUBSYSTEMS.map((s) => s.key));
export type { BuildAdapter, BuildLayout, BuildOptions, BuildResult, Files, StageTrace } from "./core/build/build.js";
export type { ReportedFacts, ScanText, UtilityFacts } from "./core/build/utilities.js";
export type { BuildSummary, ClassReport, ModeReport, ScopeReport, TrimReport } from "./core/build/padding.js";
export type { CssSummary } from "./core/build/size.js";
export type { LiveTree } from "./core/build/live.js";
export type { Message } from "./core/messages/index.js";
export { formatMessage } from "./core/messages/index.js";
export { parseJson } from "./core/build/json-positions.js";
// The state grammar's tables (the four bands, the aria forms a core state holds, the attributes that sit at a state): `refract migrate` places the aliases it writes by them (step 220a).
export { CORE_BANDS, STATE_ARIA } from "./core/grammar/conditions.js";
export { ARIA_ATTRIBUTE_STATE } from "./core/model/context.js";
export type { Locator, ParsedJson, Range } from "./core/build/json-positions.js";
export type { LoadedLayer } from "./core/model/merge.js";
export { packageFiles } from "./core/build/package.js";
export type { PackageOptions } from "./core/build/package.js";
export { tokenTypes, tokenTypesName } from "./core/build/token-types.js";
export type { TokenTypesInput } from "./core/build/token-types.js";
export type { IncludeFile, MergedIncludes } from "./core/config/include.js";
