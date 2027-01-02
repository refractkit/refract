// `build(raw, config?, options?)` (ADR 0001 decisions 8, 11 and 12; ADR 0008 decision 4; ADR 0011 decision 10; plan M1.T2.S8): the whole front half of the pipeline in one call, in memory,
// in Node and in the browser (nothing here touches the disk, `process` or a module system). It wires the pieces the earlier steps made; it does not rewrite them.
// It is ASYNC (an `extends` parent may be read by the caller's loader), where 0.1's `createTheme` was sync: `const { model, messages } = await build(theme)`.
// It builds ONE theme per call: `raw`, named by `options.theme` when the config lists several; the CLI loops over the config's `themes` entries.
// With no adapter (none written, or `adapters: []`) it returns the model and the messages only: the default CSS instance is the CLI's (it adds `{ use: "css" }` and owns
// the message when that package is missing). An instance's `use` may be an adapter object in memory (the config file keeps names); `options.adapters` resolves names.
//
// The stages, in order (`STAGES`; each is `(state) => state`):
//   config      resolve the config (`resolveConfig`), default when none is given             — not a theme stage; the others read its result
//   shape       the shape check of the theme as written (a child is checked as a partial)     — shape
//   merge       `extends`, the child rules, the brands, and the shape of the merged theme     — shape (it can fail on the merged form) and merge
//   implied     the modes and breakpoints the uses imply                                       — model
//   context     breakpoints, containers, modes, states                                         — model
//   tokens      the default walk, flattening, the mode tables (and each brand's full form)     — model
//   rules       the rules of the components, mixins, globals, utilities                        — STUB (not built yet)
//   references  every reference, with did-you-mean                                             — model (each brand's full form too)
//   literals    literals that are paths or hold `var(`, names                                  — model (each brand's full form too)
//   values      the value of each token per mode combination, over the theme and every brand   — core (`values.ts`)
//   adapters    each configured instance prints; one that can't fails alone                    — instances run when an adapter is supplied
//
// The stop rule (ADR 0011 decision 10): a shape error (or a merge error) stops the run before the model stages, so no model message follows a shape error; the model stages
// report all their faults together; a meaning error stops before the adapters; a warning never stops anything. An adapter instance that fails fails alone
// (its error, its files missing from `outputs`; the others print and the model is kept, C4).
//
// Core never imports a subsystem: the grammars (`RawTheme`, `RawThemeJson`) come in as arguments (`createBuild`), and the public `build` of the package
// entry is `createBuild` with the six subsystems' grammars bound.
import { isBuiltIn } from "../config/adapters.js";
import { resolveConfig } from "../config/resolve.js";
import type { ResolvedConfig, ResolvedInstance, ResolvedTheme, ResolveOptions } from "../config/resolve.js";
import type { RefractConfig } from "../config/types.js";
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { NOT_YET_ADAPTERS, NOT_YET_BAKED, NOT_YET_CODE, NOT_YET_KEYS, NOT_YET_STYLED_HOST, whenOf } from "../messages/not-yet.js";
import type { NotYet } from "../messages/not-yet.js";
import { buildContext } from "../model/context.js";
import { checkMemberSpelling } from "../model/state-spelling.js";
import { checkStateLists } from "../model/state-list.js";
import { responsive } from "../model/responsive.js";
import { axesRegistry, checkComponentNames, checkGlobalNames, classesOf, composeEntries, lowerComponents, lowerGlobals } from "../model/components.js";
import type { Entry } from "../model/components.js";
import { findDuplicates, rangeChecks, placeParts, pseudoContent, textOptions } from "../model/places.js";
import { componentRules, orderFacts, globalRules, orderContext, siteOrder } from "../model/order.js";
import { varyingRules } from "../model/varying.js";
import { disabledPaint } from "../model/paint.js";
import { elementParts, statePaint } from "../model/state-paint.js";
import type { PlacedPart } from "../model/places.js";
import { BRAND_MODE } from "../model/brand-name.js";
import { conditionKey, conditionText } from "../model/condition.js";
import type { ImpliedRegistry } from "../model/context.js";
import { buildMerged, mergeBrands, mergeTheme } from "../model/merge.js";
import type { BrandMerge, Layer } from "../model/merge.js";
import type { ExtendsTarget } from "../model/merge.js";
import { longhandsOf, overlaps } from "../model/longhands.js";
import { impliedRegistry } from "../model/registry.js";
import { buildTokens } from "../model/tokens.js";
import type { Context, Rule, ScopeInfo, ThemeModel, Token } from "../model/types.js";
import { validateLiterals } from "../model/validate-literals.js";
import { validateReferences } from "../model/validate-refs.js";
import { checkShape, formatPath, isPlain } from "../schema/index.js";
import { ADAPTER } from "../output/adapter.js";
import type { Adapter, AdapterFloor, File, PrintContext } from "../output/adapter.js";
import type { AnyNode } from "../schema/index.js";
import type { RawThemeInput } from "../types/index.js";
import { checkComponentOutputNames, checkTokenVariableNames } from "../model/output-names.js";
import { checkLocalVarNames, checkPrintedNames, padNames, tokenNames, toggleNames, runChecks, runStructures, runTokens } from "./hooks.js";
import { rawThemeOf } from "../grammar/top.js";
import { catalogueOf, checkRegistry, CORE_SUBSYSTEM } from "../registry.js";
import { catalogueData } from "../catalogue-data.js";
import { tokenValues } from "../names/css-text.js";
import { classPath, STARTER_SET, unknownProperties, utilityNames } from "../names/utility.js";
import { kebab } from "../names/kebab.js";
import { prefixesOf, printableNames, stackReader, utilityRules } from "../model/utilities.js";
import { landed, mixinRules } from "../model/mixin-classes.js";
import { keepOf, usedClasses } from "./utilities.js";
import type { ScanText, ThemeUtilities, ReportedFacts } from "./utilities.js";
import { checkUtilityPrefixes, conditionPrefix, PREFIX_ENV, prefixNamespace } from "../names/prefixes.js";
import { applyIndex, kindReads } from "../apply.js";
import type { ApplyEnv } from "../apply.js";
import { expandApply, remapApply } from "../model/apply-expand.js";
import type { Expanded } from "../model/apply-expand.js";
import { slotData, namespaceTable, settingsContext, unitDefaults } from "../subsystem.js";
import { checkKinds, checkNameForms, checkRefusedWords, checkNameKinds, kindEntry } from "./kind-check.js";
import { externalPaths, liveNotLiteral, liveTables, reportLive } from "./live.js";
import { reportModes, withPadding } from "./padding.js";
import { withFaces } from "./fonts.js";
import { floorProblem, mergeFloors } from "./floor.js";
import type { BrandReport, BuildSummary, ClassReport, TrimReport } from "./padding.js";
import { keptBy, usedTokens } from "../model/used.js";
import { brandChanges, withBrandMode } from "./brand-mode.js";
import { islandScope } from "./island.js";
import { brandRules, scopedRules, setsChanges } from "./scoped-rules.js";
import type { RuleProblem, ScopedRules } from "./scoped-rules.js";
import { compose } from "../model/compose.js";
import { unitlessVars, withUnits } from "./css-numbers.js";
import { classWriter, manifestOf, pageFirst, peersOf, printsPage } from "./manifest.js";
import { spansOf } from "./peer-ranges.js";
import { modulesOf } from "./manifest-modules.js";
import { familyProperties, overridesOf } from "./overrides.js";
import type { OverrideFamily, Varied } from "./overrides.js";
import { runtimeSource } from "./runtime.js";
import { diagnosticsOf } from "./diagnostics.js";
import { budgetOver, classAtomsOver, measureClasses, sizeReport } from "./size.js";
import type { Printed } from "./manifest.js";

import { SELECTOR } from "../config/schema.js";
import { derivationData } from "./derivations.js";
import { readerOf, registerValues, resolveValues, valuesOf } from "./values.js";
import { atSmallEnds, growing, knowsGrowth } from "./contract-level.js";
import { CONDITION_KINDS, createCore, gapsOf, ruleSkipped } from "./adapter-core.js";
import { API, FIRST_PARTY_KINDS, TIER_2 } from "../output/adapter.js";
import { nearest } from "../schema/nearest.js";
import { tablesOf } from "../functions/tables.js";
import { baseKind } from "../functions/evaluate.js";
import type { Subsystem } from "../subsystem.js";
import { ENV } from "../grammar/conditions.js";
import { orderByPosition, placeMessage, writerLayer } from "./json-positions.js";
import type { Locator } from "./json-positions.js";
import { dedupe, effectiveLevels, levelMap, messageKey, sortMessages } from "./levels.js";
import { declaredCodes } from "../messages/declared.js";
import type { DeclaredCodes } from "../messages/declared.js";
import type { MessageLevel } from "./levels.js";
import { VERSION } from "../version.js";
import { hasOwn } from "../is-obj.js";

type Dict = Record<string, unknown>;
/** The class side's module paths and the instances' export targets, as the package writer reads them. */
export interface BuildLayout {
  /** The files core printed into the class side's folder (`_runtime.js`, `index.js`, `components/*.js`, `structures/*.js` and their types): the package writer puts them at the package root. */
  modules: string[];
  /** The instance that holds `modules`; none when no instance prints a class side. */
  classSide?: string;
  /** Each instance's `exports` as written (subpath to file or pattern, relative to its folder), by instance name; an instance `--only` leaves out is listed too (its files stay on disk). */
  exports: Record<string, Record<string, string>>;
}
/** An adapter instance's files: path to text. */
export type Files = Record<string, string | Uint8Array>;

/** An adapter as `build` runs it: what `defineAdapter` returned (the output interface, docs/output-interface-0.2.md). */
export type BuildAdapter = Adapter;

export interface BuildOptions extends Pick<ResolveOptions, "packageJson" | "profilePrefix" | "file" | "dir" | "brands" | "defaultTheme"> {
  /** The raw theme is the JSON form (the JSON grammar, `"{path}"` aliases); default the TS form. */
  json?: boolean;
  /** Which `themes` entry `raw` is (default: the first unscoped one). */
  theme?: string;
  /** Reads an `extends` parent (a path or a package); core never touches a disk or a module system. */
  load?: (target: ExtendsTarget) => unknown | Promise<unknown>;
  /** The adapters that are installed, by their `use` name (`css`, `@acme/adapter`): the name resolver the CLI or a bundler fills. A named instance that is not here fails alone. An instance may also carry the adapter itself as its `use`. */
  adapters?: Readonly<Record<string, unknown>>;
  /** The names of the adapter instances to run (the CLI's `--only`); absent runs them all. The config keeps the whole list, so every instance's `first` and subpath, and the check that two instances write one file, read the list as written. */
  instances?: readonly string[];
  /**
   * Where the theme's own paths are, when it was read from JSON (`parseJson(text, file).locate`): a message about a path the own file wrote gets `file:line:col`. A parent's positions
   * come with the parent: `load` returns `{ theme, format, locate }` for it (a plain theme object keeps paths only). Which layer wrote a path is always worked out (`theme` and `file` name it, the last layer that wrote the path); the positions only add line and column.
   */
  locate?: Locator;
  /** The run's `--strict`: every `build.not-yet` warning is an error, over the `messages` map (conventions C40). */
  strict?: boolean;
  /**
   * The configured `selector` of each brand-mode brand, by brand name (a `themes` entry's `selector`): one class or one attribute. The selector printer is ready; the CLI fills this when it builds brand-mode children.
   * @internal not public API until then: no config key or raw-theme key reaches it today.
   */
  brandSelectors?: Readonly<Record<string, string>>;
  /**
   * The gzip size of a file, for `summary.derivations`: core runs in a Worker and takes no node built-in, so the CLI passes gzip -9 (what the size gates count). Without it `summary.derivations` has no `gzip`: one number, one level.
   * @internal the CLI fills it
   */
  gzipSize?: (bytes: Uint8Array) => number;
  /**
   * The brotli size of a file, for the size report (`diagnostics.json` `size`): the CLI passes the quality 11 count with `--brotli`. Without it the report has no brotli figures.
   * @internal the CLI fills it
   */
  brotliSize?: (bytes: Uint8Array) => number;
  /**
   * Called once with the finished, frozen model (the one `result.model` will hold) before the adapters print: the CLI's watch writes the token types then, so they do not wait for the CSS and the size report. Not called when a stage before the adapters failed.
   * @internal the CLI fills it
   */
  onModel?: (model: ThemeModel) => void;
  /**
   * The raw themes of the scoped `themes` entries (`route: "island"` and `route: "mode"`) whose `theme` is a path, by entry name: what the CLI read from the files, with its format and positions. An entry whose `theme` is an object
   * needs none; a path entry with none is read through `load`, else it is not built.
   * @internal the CLI fills it
   */
  scoped?: Readonly<Record<string, { raw: unknown; json?: boolean; file?: string; locate?: Locator }>>;
  /**
   * What the CLI found scanning the files `content` lists: how many files it read, and the custom-property names it found inside a `var(` (`--x-space-md`). Core never reads a disk: the scan
   * is the Node side's. With it, a CSS instance whose `tokens` is `"used"` prints only the tokens something reads; without it (or with `files: 0`) every token prints.
   * @internal the CLI fills it
   */
  scan?: {
    files: number;
    vars: readonly string[];
    /**
     * What the files hold beside the variable names, for finding the utility classes they use: called at most once per theme, and only for a theme with `utilities`. With it such an instance prints only the
     * classes the files use, and `files: 0` (no variable name found) still trims when a class of the theme is written in them. Without it every class prints.
     */
    text?: () => ScanText;
    /** Told what the theme makes and could list, so the names in the files that are no class of it can be reported; absent: none are. */
    report?: (facts: ReportedFacts) => void;
  };
  /**
   * The codes the installed importers declare (their package.json's `refract.importers[].codes`), by code with the declaring package: the config's `messages` may set them. The adapters' own `codes` are read from the adapters.
   * `false`: no adapter is loaded (the CLI's model-only run), so the `messages` codes core does not own are not checked.
   * @internal the CLI fills it
   */
  codes?: DeclaredCodes | false;
}

export interface StageTrace {
  name: string;
  /** `ran`: it ran; `stub`: not built yet, it reported what it could; `skipped`: the stop rule kept it from running. */
  status: "ran" | "stub" | "skipped";
}

export interface BuildResult {
  /** Absent when any message is an error, except an adapter instance's (C4). */
  model?: ThemeModel;
  /** Each adapter instance's files by its name; an instance that failed is missing. */
  outputs: Record<string, Files>;
  /** What the package writer needs beside the files (`packageFiles`): the paths of core's modules inside the class side's folder, and each instance's `exports` targets. Absent when the build stopped. */
  layout?: BuildLayout;
  /** The raw theme the package was built from: the merged form, `extends` resolved (`raw.js`). Absent when the build stopped. */
  raw?: Dict;
  /** Core's own files, at the root of the theme's folder (`manifest.json` now; `raw` and the derivations module later): an adapter's files are in `outputs`, by instance. Empty when the build stopped. */
  files: Files;
  /** One list: the effective levels, in document order, each with its source path and theme label. */
  messages: Message[];
  /** What the build reports beside `messages`: `modes.<mode>` with `padded`, `why`, `nonColourTokens` and `rulesReading` (`rulesReading` is a stub: it counts the rules the model holds). Absent with the model. */
  summary?: BuildSummary;
  /** The stages in the order they were reached, each `ran`, `stub` or `skipped`: for tools and tests that want to know what the stop rule kept from running. Beside C4's `{ model, outputs, messages }`. */
  stages: StageTrace[];
}

/** The grammars `build` is bound to: the full raw-theme grammar of each source (`RawTheme`, `RawThemeJson`). */
export interface Grammars {
  ts: AnyNode;
  json: AnyNode;
  /** The subsystems the grammars were composed from, in registry order: the hooks core calls. One list makes both (`createBuild`). */
  subsystems: readonly Subsystem[];
}

interface State {
  /** What a part helper's overrides read, per utility family; empty without `utilities`. */
  overrides?: Record<string, OverrideFamily>;
  /** The mixins that print a class, in the order they win. */
  mixinPaths?: readonly string[] | undefined;
  /** The theme's utility classes, for printing only some of them; absent without `utilities`. */
  utilities?: ThemeUtilities;
  /** What a theme without `utilities` could list, for the report of names that are no class; absent with no prefix, where a class is any word. */
  couldList?: Omit<ReportedFacts, "made" | "used">;
  /** The paths `apply` wrote, for pointing a later message back at the utility. */
  applyOrigins?: Expanded["origins"];
  /** The build summary, computed once by the values stage (F7). */
  summary?: BuildSummary;
  /** The lowered component and mixin entries, before band and order. */
  entries?: Entry[];
  /** Each component part's composed list (part 2). */
  composed?: PlacedPart[];
  input: Dict;
  options: BuildOptions;
  grammar: AnyNode;
  grammars: Grammars;
  written: RefractConfig | undefined;
  config?: ResolvedConfig;
  theme?: ResolvedTheme;
  label: string;
  /** The messages so far: deduped, at their effective levels. */
  messages: Message[];
  /** Keys of the messages that are about the config or an adapter instance, not a place in the theme. */
  outside: { config: Set<string>; adapters: Set<string> };
  shape: Message[];
  merged?: Dict;
  /** The theme as authored: merged with `extends`, before `apply` expands; what adapters get as `ctx.raw`. */
  authored?: Dict;
  /** `authored`, deep-frozen once for every instance and call. */
  frozenAuthored?: Readonly<Record<string, unknown>>;
  /** The own layer of a child theme as written (without `extends`), deep-frozen once, and the parent as `extends` writes it. */
  frozenLayers?: NonNullable<PrintContext["layers"]>;
  layout?: BuildLayout;
  /** The `extends` chain, root first: each layer's label, kind, format, positions and what it wrote. */
  layers?: Layer[];
  /** The theme after each layer of the chain, root first. */
  stages?: Dict[];
  /** The brands' full forms (an unscoped theme's own and inherited), each run through the same passes; its faults are reported under `brands.<name>`. */
  brands: BrandRun[];
  /** Adapter objects an instance carried as its `use`, by the generated name the config holds. */
  inline: Record<string, unknown>;
  implied?: ImpliedRegistry;
  context?: Context;
  tokens?: Token[];
  fresh?: ReadonlySet<string>;
  model?: ThemeModel;
  /** Each brand's own model (its full token set, no rules), registered with the values stage: what a token adapter prints for a brand. */
  brandModels: { name: string; model: ThemeModel }[];
  /** The model's rules, with the utility classes under several prefixes that the scanned files write: what a CSS instance takes its classes from. Set by the adapters stage. */
  scanned?: readonly Rule[];
  outputs: Record<string, Files>;
  /** The files core writes itself, beside the instances' folders (`manifest.json`). */
  files?: Files;
  trace: StageTrace[];
  /** Set by a shape or merge error (or a config error): the model stages and the adapters do not run. */
  stopped: boolean;
  rules: { map: Readonly<Record<string, MessageLevel>>; strict: boolean };
}

interface BrandRun {
  /** A rule change of it was refused or left out: it is not an empty one. */
  refused?: true;
  name: string;
  /** `mode`: a value of the generated `brand` mode of the main model; `island`: a brand call, printed by an adapter into a file of its own. */
  route: "mode" | "island";
  theme: Dict;
  fresh?: ReadonlySet<string>;
  implied?: ImpliedRegistry;
  context?: Context;
  tokens?: Token[];
  /** A scoped `themes` entry (a file of its own): its index in the config, the `extends` depth of an island and the raw theme its chain started from (what a nested island recognises its parent by). */
  entry?: { index: number; depth: number; raw: unknown; ancestors: string[]; file?: string };
  /** An island's rule changes, once the rules stage ran. */
  scoped?: ScopedRules;
}

type Place = "config" | "theme" | "adapters";
/** The adapter object an instance of this `use` was given: carried in the config, else in the options. */
const suppliedBy = (s: State, use: string): unknown => (hasOwn(s.inline, use) ? s.inline[use] : undefined) ?? (s.options.adapters !== undefined && hasOwn(s.options.adapters, use) ? s.options.adapters[use] : undefined);
type StageFn = (s: State) => Promise<StageTrace["status"]> | StageTrace["status"];
interface Stage {
  name: string;
  /** `shape`: runs unless the config failed; `merge`: runs while nothing failed; `model`: runs when the theme is merged (collect-all among themselves); `adapters`: runs when nothing failed. */
  gate: "config" | "shape" | "merge" | "model" | "adapters";
  run: StageFn;
}

const msg = (code: Code, path: string, problem: string, fix: string, extra: Partial<Message> = {}): Message => ({ code, level: CODES[code].level, path, problem, fix, ...extra });
const isError = (m: Message): boolean => m.level === "error";
const quote = (s: string): string => JSON.stringify(s);

/** Add one stage's messages: the label and the file, the level rules, then the one list deduped (the same fault from two stages appears once). */
function emit(s: State, found: readonly Message[], place: Place = "theme"): Message[] {
  const tagged = found.map((m) => (s.applyOrigins === undefined ? m : remapApply(m, s.applyOrigins))).map((m) => ({
    ...m,
    ...(place === "theme" && m.theme === undefined && { theme: s.label }),
    ...(s.options.file !== undefined && m.file === undefined && { file: s.options.file }),
  }));
  const levelled = effectiveLevels(tagged, s.rules.map, s.rules.strict);
  if (place !== "theme") for (const m of levelled) s.outside[place].add(messageKey(m));
  s.messages = dedupe([...s.messages, ...levelled]);
  return s.messages.filter((m) => levelled.includes(m));
}

// ---- config

const configStage: StageFn = (s) => {
  const opts: ResolveOptions = {
    ...(s.options.packageJson !== undefined && { packageJson: s.options.packageJson }),
    ...(s.options.profilePrefix !== undefined && { profilePrefix: s.options.profilePrefix }),
    ...(s.options.file !== undefined && { file: s.options.file }),
    ...(s.options.dir !== undefined && { dir: s.options.dir }),
    ...(s.options.brands !== undefined && { brands: s.options.brands }),
    ...(s.options.defaultTheme !== undefined && { defaultTheme: s.options.defaultTheme }),
    // a build with no scan (a build in memory, or the CLI read no file of the content) has nothing to trim by
    // (one that found no variable name may still find a class of a theme with `utilities`: the adapters stage says so)
    ...((s.options.scan === undefined || (s.options.scan.files === 0 && s.options.scan.text === undefined)) && { noScan: true }),
  };
  // No adapter (none written, or `adapters: []`) is "the model and the messages only" (ADR 0001 decision 12): the default css instance is the CLI's, not `build`'s.
  // An adapter object an instance carries as its `use` is given the name the config holds, and kept in `s.inline`.
  const { written, none } = prepareAdapters(s);
  // the `messages` maps are checked here, after the adapters load: every adapter's and importer's declared codes are valid keys
  const r = resolveConfig(written, { ...opts, codes: s.options.codes === false ? false : declaredCodes([...Object.values(s.options.adapters ?? {}), ...Object.values(s.inline)], s.options.codes) });
  if (none && r.config !== undefined) r.config = { ...r.config, adapters: [] };
  // the CLI says where the prefix came from (it reads the package.json beside the config); `build` in memory has none to read, so it stays quiet
  r.messages = r.messages.filter((m) => m.code !== "config.prefix-fallback");
  // an adapter that gave an options schema has its options checked (by `build`, per instance): the config's "not checked" note is for the ones that gave none, and names the adapter
  const entries = ((written as { adapters?: unknown[] } | undefined)?.adapters ?? []) as Dict[];
  r.messages = r.messages.flatMap((m) => {
    const i = m.code === "config.adapter-unchecked" ? /^adapters\[(\d+)\]$/.exec(m.path)?.[1] : undefined;
    const use = i === undefined ? undefined : entries[Number(i)]?.["use"];
    const a = typeof use === "string" ? suppliedBy(s, use) : undefined;
    if (!isDefined(a)) return [m];
    return a.options !== undefined ? [] : [{ ...m, problem: `the adapter "${a.name}" gave no options schema, so its options are not checked`, fix: "check them against the adapter's documentation" }];
  });
  s.config = r.config;
  if (r.config === undefined) {
    emit(s, r.messages, "config");
    s.stopped = true;
    return "ran";
  }
  const theme = s.options.theme === undefined ? r.config.themes.find((t) => t.kind === "unscoped") ?? r.config.themes[0] : r.config.themes.find((t) => t.name === s.options.theme);
  const found = [...r.messages];
  if (theme === undefined) {
    found.push(
      msg("config.unknown-theme", "theme", `${quote(s.options.theme ?? "")} names no themes entry`, `the entries are ${r.config.themes.map((t) => t.name).join(", ")}`),
    );
    emit(s, found, "config");
    s.stopped = true;
    return "ran";
  }
  s.theme = theme;
  s.label = theme.name;
  // the effective levels: the theme's `messages` map with the short forms (`additions: "error"`, `budget.strict`) laid over it (C40)
  const lm = levelMap({ map: theme.messages, additions: theme.additions, ...(r.config.budget?.strict !== undefined && { budgetStrict: r.config.budget.strict }) });
  s.rules = { map: lm.map, strict: s.options.strict === true };
  found.push(...lm.messages, ...configNotYet(r.config));
  emit(s, found, "config");
  // a config that failed its check or resolve stops the run (the strict-raised not-yet warnings don't: they are reported with everything else)
  s.stopped = s.messages.some((m) => isError(m) && m.code !== NOT_YET_CODE);
  return "ran";
};

/** A written adapter entry that is an adapter object, or carries one as its `use`. */
const isAdapterLike = (x: unknown): x is Dict => isPlain(x) && typeof (x as Dict)["print"] === "function";
function prepareAdapters(s: State): { written: RefractConfig | undefined; none: boolean } {
  const w = s.written as (RefractConfig & { adapters?: unknown[] }) | undefined;
  const list = w?.adapters;
  if (!Array.isArray(list) || list.length === 0) {
    const { adapters: _drop, ...rest } = (w ?? {}) as RefractConfig;
    return { written: w === undefined ? undefined : (rest as RefractConfig), none: true };
  }
  const entries = list.map((e, i) => {
    const adapter = isAdapterLike(e) ? e : isPlain(e) && isAdapterLike((e as Dict)["use"]) ? ((e as Dict)["use"] as Dict) : undefined;
    if (adapter === undefined) return e;
    // a name the config's own check accepts (package-shaped: a hyphen), unique by position; one adapter object in several instances is one `use`, so the later ones are not "first"
    const installed = s.options.adapters === undefined ? undefined : Object.entries(s.options.adapters).find(([, v]) => v === adapter)?.[0]; // the same object under a name of `options.adapters` is that name's one `use`
    const id = installed ?? `adapter-${Object.entries(s.inline).find(([, v]) => v === adapter)?.[0].slice(8) ?? i}`;
    if (installed === undefined) s.inline[id] = adapter;
    const own = isPlain(e) && !isAdapterLike(e) ? (e as Dict) : {};
    return { ...own, use: id, ...(own["name"] === undefined && typeof adapter["name"] === "string" && { name: adapter["name"] }) };
  });
  return { written: { ...(w as RefractConfig), adapters: entries } as RefractConfig, none: false };
}

/** The kinds that are numbers, by model name and by kind name: a derivation's amount may read a token of any of them (an opacity, a line height). */
function numberKindsOf(subsystems: readonly Subsystem[]): ReadonlySet<string> {
  const { kinds } = tablesOf([...subsystems, CORE_SUBSYSTEM]);
  const out = new Set(["number"]);
  for (const [k, spec] of Object.entries(kinds)) if (baseKind(kinds, k) === "number") out.add(k).add(spec.model ?? k);
  return out;
}

/** The config keys accepted and skipped until their build exists: a warning each (`build.not-yet`), an error under `strict`. */
function configNotYet(c: ResolvedConfig): Message[] {
  const out: Message[] = [];
  const key = (row: NotYet, path: string): void => {
    out.push(msg("build.not-yet", path, `${row.feature} is not supported yet (arrives in ${whenOf(row)})`, "remove it, or keep it: it is skipped until then"));
  };
  c.adapters.forEach((a, i) => {
    if (!isBuiltIn(a.use.replace(/^@refractkit\//, ""))) return; // a package adapter's own keys are its own
    const { "shadow": sheet, prefix: own } = a.options;
    const renamed = own !== undefined && own !== c.prefix;
    const beside = c.adapters.some((x) => x !== a && CLASS_BASED.includes(x.use.replace(/^@refractkit\//, "")) && printsPage(x, c.prefix));
    if (sheet === "isolated" && !renamed && beside)
      out.push(msg("config.shadow-prefix", formatPath(["config", "adapters", i, "shadow"]), `${a.name} prints a theme of its own for a shadow root under the page's prefix (${JSON.stringify(c.prefix)}): the page's sheet also matches the host element and wins there, so its modes and values leak in`, 'give the instance its own prefix (prefix: "card")'));
    if (sheet !== "inherit" && renamed && !beside)
      out.push(msg("config.shadow-prefix", formatPath(["config", "adapters", i, "prefix"]), `${a.name} is named ${JSON.stringify(own)}, and no instance prints the page's sheet: the helpers write the attributes of the prefix ${JSON.stringify(c.prefix)}, which no stylesheet reads`, `write prefix: ${JSON.stringify(own)} at the top of the config instead`));
    if (sheet === "inherit" && renamed)
      out.push(msg("config.shadow-prefix", formatPath(["config", "adapters", i, "prefix"]), `${a.name} takes its values from the page around the shadow root, and the page's variables have the prefix ${JSON.stringify(c.prefix)}, not ${JSON.stringify(own)}`, 'remove the prefix, or write shadow: "isolated" for a theme that brings its own values'));
    if (a.options["sourceMap"] !== undefined && a.options["sourceMap"] !== false) key(NOT_YET_KEYS["sourceMap"]!, formatPath(["config", "adapters", i, "sourceMap"]));
  });
  return out;
}

// ---- the theme stages

const hasExtends = (raw: Dict): boolean => raw["extends"] !== undefined;

function shapeStage(grammarOf: (s: State) => { full: AnyNode; partial: AnyNode }): StageFn {
  return (s) => {
    // a TS theme is written without `format`: the compile API adds it (ADR 0002); a JSON theme says it, and a missing one is the shape check's to report
    const g = grammarOf(s);
    const own = !isPlain(s.input) || s.options.json === true || s.input["format"] !== undefined ? s.input : { format: 2, ...s.input };
    // a raw theme that is not an object (undefined, a string, a list) is one shape message, never a throw
    if (!isPlain(s.input)) {
      s.shape = checkShape(g.full, s.input, { authored: true });
      emit(s, s.shape);
      s.stopped = true;
      return "ran";
    }
    s.shape = checkShape(hasExtends(s.input) ? g.partial : g.full, own, { authored: true });
    const added = emit(s, s.shape);
    if (added.some(isError)) s.stopped = true;
    return "ran";
  };
}

const mergeStage: StageFn = async (s): Promise<StageTrace["status"]> => {
  const theme = s.theme!;
  const own = s.options.json === true || s.input["format"] !== undefined ? s.input : { format: 2, ...s.input };
  const r = await buildMerged(own, {
    grammar: s.grammar,
    jsonGrammar: s.grammars.json,
    ...(s.options.json === true && { json: true }),
    ...(s.options.locate !== undefined && { locate: s.options.locate }),
    load: s.options.load ?? ((target) => { throw new Error(`no loader was given to read ${target.kind === "file" ? target.path : target.name}`); }),
    ...(s.options.file !== undefined && { file: s.options.file }),
    ...(theme.kind !== "unscoped" && { route: theme.kind }),
    ...(theme.kind !== "unscoped" && { name: theme.name }),
    additions: theme.additions,
    brands: theme.brands,
  });
  // every message names the layer that wrote the path: the theme's own layer is the config's theme name, a parent's is its file or package
  const own_ = r.chain[r.chain.length - 1];
  const added = emit(s, r.messages.map((m) => (m.theme === undefined || m.theme === own_ || m.theme === "(this theme)" ? { ...m, theme: s.label } : m)));
  s.merged = r.theme;
  s.layers = r.layers;
  s.stages = r.stages;
  // a chain with a JSON layer is read with the JSON grammar from here on (a JSON theme and a TS theme build to one model)
  s.grammar = r.grammar;
  s.fresh = new Set(r.fresh);
  s.brands = r.brands.map((b: BrandMerge) => ({ name: b.name, route: b.route, theme: b.theme, fresh: new Set(b.fresh) }));
  if (added.some(isError)) s.stopped = true;
  // the scoped `themes` entries this theme builds (islands and brand-mode children, files of their own) are brands too: each merged over its parent into its full form (ADR 0001 decision 9)
  if (theme.kind === "unscoped" && !s.stopped) {
    const kids = await scopedChildren(s);
    s.brands.push(...kids.runs);
    if (emit(s, kids.messages).some(isError)) s.stopped = true;
  }
  return "ran";
};

/** The same file, as two spellings of its path (`./b.mjs`, `b.mjs`). */
const samePath = (a: string | undefined, b: string | undefined): boolean => a !== undefined && b !== undefined && a.replace(/^\.\//, "") === b.replace(/^\.\//, "");

/**
 * Each scoped `themes` entry built by this theme becomes a brand run: its raw theme merged over its parents like any child, on its own route (`island` or `mode`), under the entry's name. Its depth is 1 plus the
 * scoped entries in its `extends` chain, found by what the chain holds: a nested island extends the island it sits inside. A path entry the caller gave no source for is read through `load`, else it is not built.
 */
async function scopedChildren(s: State): Promise<{ runs: BrandRun[]; messages: Message[] }> {
  const rows = (s.config?.themes ?? []).map((t, index) => ({ t, index })).filter(({ t }) => t.kind !== "unscoped" && t.builtBy === s.theme!.name);
  const messages: Message[] = [];
  const found: { name: string; index: number; route: "island" | "mode"; own: Dict; json: boolean; file?: string; locate?: Locator; additions: "note" | "error"; brands: "mode" | "island"; raw: unknown }[] = [];
  for (const { t, index } of rows) {
    let raw: unknown;
    let json = false;
    let file: string | undefined;
    let locate: Locator | undefined;
    const given = typeof t.theme === "string" ? s.options.scoped?.[t.name] : undefined;
    if (typeof t.theme !== "string") raw = t.theme;
    else if (given !== undefined) ({ raw, json = false, file, locate } = { json: false, ...given });
    else if (s.options.load !== undefined) {
      try {
        const loaded = await s.options.load({ kind: "file", path: t.theme, spec: t.theme });
        raw = isPlain(loaded) && "default" in loaded ? loaded["default"] : loaded;
        file = t.theme;
        json = t.theme.endsWith(".json");
      } catch (e) {
        messages.push(msg("config.load-failed", `themes[${index}].theme`, `the theme file ${t.theme} could not be read: ${e instanceof Error ? e.message : String(e)}`, "write the path of the theme in themes, or add the file", { theme: t.name }));
        continue;
      }
    } else continue;
    if (!isPlain(raw) || raw["extends"] === undefined) {
      messages.push(msg("merge.extends-unresolved", `themes[${index}].theme`, `${t.name} is ${t.kind === "island" ? "an island" : "a brand-mode child"} and extends nothing: it holds what differs from its parent`, "write extends: the theme it scopes (an import, or its path)", { theme: t.name }));
      continue;
    }
    const own = json || raw["format"] !== undefined ? raw : { format: 2, ...raw };
    found.push({ name: t.name, index, route: t.kind as "island" | "mode", own, json, ...(file !== undefined && { file }), ...(locate !== undefined && { locate }), additions: t.additions, brands: t.brands, raw });
  }
  const runs: BrandRun[] = [];
  const chains = new Map<string, Layer[]>();
  for (const f of found) {
    const r = await buildMerged(f.own, {
      grammar: s.grammar,
      jsonGrammar: s.grammars.json,
      ...(f.json && { json: true }),
      ...(f.locate !== undefined && { locate: f.locate }),
      load: s.options.load ?? ((target) => { throw new Error(`no loader was given to read ${target.kind === "file" ? target.path : target.name}`); }),
      ...(f.file !== undefined && { file: f.file }),
      route: f.route,
      name: f.name,
      additions: f.additions,
      brands: f.brands,
    });
    messages.push(...r.messages.map((m) => (m.theme === undefined || m.theme === r.chain[r.chain.length - 1] || m.theme === "(this theme)" ? { ...m, theme: f.name } : m)).map((m) => (m.file === undefined && f.file !== undefined ? { ...m, file: f.file } : m)));
    chains.set(f.name, r.layers);
    if (r.messages.some(isError)) continue;
    runs.push({ name: f.name, route: f.route, theme: r.theme, fresh: new Set(r.fresh), entry: { index: f.index, depth: 1, raw: f.raw, ancestors: [], ...(f.file !== undefined && { file: f.file }) } });
  }
  // nesting follows `extends`: an island whose chain holds another island's theme (the same object, else the same file) sits inside it. A `route: "mode"` entry in the chain prints no layer and counts for no depth (Q813).
  // A theme read twice is two objects (a module imported by the entry and by its child), so the same data counts only when it names exactly one island.
  const islandsFound = found.filter((o) => o.route === "island");
  for (const run of runs) {
    const layers = (chains.get(run.name) ?? []).slice(0, -1);
    const names = new Set<string>();
    for (const l of layers) {
      const others = islandsFound.filter((o) => o.name !== run.name);
      const byObject = others.filter((o) => o.raw === l.theme);
      const byPath = others.filter((o) => l.kind === "file" && samePath(l.label, o.file));
      const byData = others.filter((o) => isPlain(o.raw) && JSON.stringify(o.raw) === JSON.stringify(l.theme));
      const pick = byObject.length > 0 ? byObject : byPath.length > 0 ? byPath : byData.length === 1 ? byData : [];
      for (const o of pick) names.add(o.name);
    }
    run.entry!.ancestors = [...names]; // in the chain's order, outermost first
    run.entry!.depth = 1 + run.entry!.ancestors.length;
  }
  return { runs, messages };
}

/** What a brand's full form says that the theme's own pass did not: the same fault at the same path is the theme's (it holds in every brand), a note about the registry is the theme's; the rest is under `brands.<name>`. */
function brandFound(s: State, b: BrandRun, found: readonly Message[]): Message[] {
  const known = new Set(s.messages.map((m) => JSON.stringify([m.code, m.path, m.problem])));
  const placed = new Set(s.messages.map((m) => `${m.code}|${m.path}`)); // the theme's own pass already reads a brand's tables and says what it finds there
  const under = (p: string): string => (p === "" ? `brands.${b.name}` : `brands.${b.name}.${p}`);
  // a light/dark pair the brand wrote is read as a mode entry the build makes (`<token>.ladder`): the note names the token the author wrote, and the pair
  const wrote = (m: Message): Message => {
    if (m.code !== "value.far-seed" || !m.path.endsWith(".ladder") || m.path.includes(".modes.")) return m;
    const at = m.path.slice(0, -".ladder".length).split(".");
    let v: unknown = ((s.merged as Record<string, unknown> | undefined)?.["brands"] as Record<string, unknown> | undefined)?.[b.name];
    for (const k of at) v = v !== null && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined;
    if (v === undefined || (v !== null && typeof v === "object" && "ladder" in v)) return m;
    // the far side of the pair is the dark one: its colour, and the full form that moves the palette's anchor
    const pair = Array.isArray(v) ? v : v !== null && typeof v === "object" && Array.isArray((v as Record<string, unknown>)["base"]) ? ((v as Record<string, unknown>)["base"] as unknown[]) : undefined;
    const n = /anchor: (\d+)/.exec(m.fix ?? "")?.[1];
    if (pair?.length !== 2 || typeof pair[1] !== "string" || n === undefined) return { ...m, path: at.join(".") };
    return {
      ...m,
      path: at.join("."),
      problem: m.problem.replace("this seed (lightness", `the dark side of the pair (${pair[1]}, lightness`),
      fix: `fine if intended; to have the roles follow it, write ${at[at.length - 1]}: { base: [light, dark], ladder: { anchor: ${n} } } (the anchor is the palette's, so it moves the light side too)`,
    };
  };
  return found
    .map(wrote)
    .filter((m) => m.code !== "build.implied" && !known.has(JSON.stringify([m.code, m.path, m.problem])) && !placed.has(`${m.code}|${under(m.path)}`))
    .map((m) => ({ ...m, path: under(m.path), ...(m.sources && { sources: m.sources.map((x) => ({ ...x, path: under(x.path) })) }), ...(m.edit && { edit: { ...m.edit, path: ["brands", b.name, ...m.edit.path] } }) }));
}

const impliedStage: StageFn = (s) => {
  const r = impliedRegistry(s.merged as RawThemeInput, { grammar: s.grammar, brands: s.brands.map((b) => b.name) });
  s.implied = r.implied;
  emit(s, r.messages);
  return "ran";
};

/** The configured selector of each brand-mode brand: a `themes` entry's `selector` (the config route, for an entry the build read), then the internal option over it. */
const selectorsOf = (s: State): Readonly<Record<string, string>> => ({
  ...Object.fromEntries((s.config?.themes ?? []).flatMap((t) => (t.kind === "mode" && t.selector !== undefined && s.brands.some((b) => b.name === t.name) ? [[t.name, t.selector] as const] : []))),
  ...(s.options.brandSelectors ?? {}),
});

/** The brand-mode checks of the theme: more than four brands share the main sheet (a warning), and a configured selector is one class or one attribute of a brand that is a value of the brand mode. */
function brandModeMessages(s: State): Message[] {
  const names = s.brands.filter((b) => b.route === "mode").map((b) => b.name);
  const out: Message[] = [];
  if (names.length > 4)
    out.push(msg("build.brand-count", "brands", `${names.length} brands are values of the brand mode, so the main sheet holds all of them and is rebuilt when one changes (the warning is above 4)`, 'make the brands islands (brands: "island" in the config: one file each, loaded when used), or build each as a white-label theme of its own'));
  const prefix = s.config?.prefix ?? "";
  for (const [name, selector] of Object.entries(selectorsOf(s))) {
    const entry = s.config?.themes.findIndex((t) => t.name === name) ?? -1;
    const at = entry >= 0 ? `themes[${entry}].selector` : `brandSelectors.${name}`; // the config entry that writes it; the option has no file
    if (!names.includes(name)) out.push(msg("config.selector", at, `${JSON.stringify(selector)} is the selector of ${name}, which is not a brand-mode brand of ${s.label}`, "name a brand that is a value of the brand mode (an island takes no selector, it is applied by its attribute)"));
    else if (!SELECTOR.test(selector))
      out.push(msg("config.selector", at, `${JSON.stringify(selector)} is not one class or one attribute selector: any other selector would change the brand's specificity`, `use the data attribute data-${prefix === "" ? "" : `${prefix}-`}brand="${name}" (no selector needed), or write one class (".acme") or one attribute ("[data-tenant=acme]")`));
  }
  return out;
}

const contextStage: StageFn = (s) => {
  const r = buildContext(s.merged as RawThemeInput, s.implied, settingsContext(s.grammars.subsystems, s.merged!));
  s.context = r.context;
  emit(s, [...r.messages, ...brandModeMessages(s)]);
  // the brand-mode brands become the values of the generated `brand` mode (ADR 0003 decision 7); an island is a brand call
  const names = s.brands.filter((b) => b.route === "mode").map((b) => b.name);
  if (names.length > 0 && !r.messages.some((m) => m.code === "name.reserved" && m.path === `modes.${BRAND_MODE}`)) s.context = withBrandMode(s.context, names, Object.fromEntries(Object.entries(selectorsOf(s)).filter(([n, sel]) => names.includes(n) && SELECTOR.test(sel))));
  for (const b of s.brands) {
    const implied = impliedRegistry(b.theme as RawThemeInput, { grammar: s.grammar, brands: s.brands.map((x) => x.name) });
    const c = buildContext(b.theme as RawThemeInput, implied.implied, settingsContext(s.grammars.subsystems, b.theme));
    b.implied = implied.implied;
    b.context = c.context;
    emit(s, brandFound(s, b, [...implied.messages, ...c.messages]));
  }
  return "ran";
};

const tokensStage: StageFn = (s) => {
  const subs = s.grammars.subsystems;
  const units = unitDefaults(subs);
  const r = buildTokens(s.merged as RawThemeInput, s.context!, { grammar: s.grammar, units });
  const ran = runTokens(subs, s.merged!, { grammar: s.grammar, context: s.context!, units, ...(s.fresh && { fresh: s.fresh }) }, r.tokens, r.messages);
  s.tokens = ran.value;
  const printed = tokenNames(ran.value, s.config?.prefix, namespaceTable(subs), namedKind(subs));
  emit(s, [...ran.messages, ...checkTokenVariableNames(printed, s.config?.prefix), ...checkPrintedNames([...printed, ...toggleNames(s.context!.modes, s.config?.prefix), ...padNames(s.context!.modes, s.config?.prefix)], ran.origins), ...checkKinds(subs, s.merged!, ran.value, s.context!), ...checkNameForms(subs, ran.value, s.config?.prefix)]);
  for (const b of s.brands) {
    const t = buildTokens(b.theme as RawThemeInput, b.context!, { grammar: s.grammar, units });
    const bran = runTokens(subs, b.theme, { grammar: s.grammar, context: b.context!, units, ...(b.fresh && { fresh: b.fresh }) }, t.tokens, t.messages);
    b.tokens = bran.value;
    t.messages = [...bran.messages, ...checkPrintedNames([...tokenNames(bran.value, s.config?.prefix, namespaceTable(subs), namedKind(subs)), ...toggleNames(b.context!.modes, s.config?.prefix), ...padNames(b.context!.modes, s.config?.prefix)], bran.origins), ...checkKinds(subs, b.theme, bran.value, b.context!, `brands.${b.name}`), ...checkNameKinds(subs, ran.value, bran.value, `brands.${b.name}`)];
    emit(s, brandFound(s, b, t.messages));
  }
  return "ran";
};

/** The value at a formatted path (`components.b.when[0].css.padding`), or undefined. */
const valueAt = (root: unknown, path: string): unknown =>
  path.split(/\.|(?=\[)/).reduce<unknown>((o, seg) => {
    if (o === undefined || o === null || typeof o !== "object") return undefined;
    const i = /^\[(\d+|".*")\]$/.exec(seg); // an index, or a quoted key (`["@card/md"]`)
    return i ? (o as Dict)[String(JSON.parse(i[1]!))] : (o as Dict)[seg];
  }, root);

/**
 * `apply` to the content it stands for: after the tokens, before every pass that reads components. Each theme layer is expanded on its
 * own and the layers merged again, so a child overrides one utility of its parent by path as it overrides `css`; the names read against the built theme's
 * tokens. The brands are merged again over the result; a scoped child's run (a file of its own) is expanded whole.
 */
const applyStage: StageFn = (s) => {
  s.authored = s.merged;
  const has = (x: unknown): boolean => JSON.stringify(x ?? null).includes('"apply"');
  if (!has(s.merged) && !s.brands.some((b) => has(b.theme))) return "ran";
  const subs = s.grammars.subsystems;
  const catalogue = catalogueOf(subs);
  const environments = [...ENV, "rtl", "ltr"];
  const env = (tokens: readonly Token[], context: Context): ApplyEnv => ({
    catalogue,
    tokens: tokens.map((t) => t.path),
    values: tokenValues(tokens),
    breakpoints: context.breakpoints.map((b) => b.name),
    breakpointPx: Object.fromEntries(context.breakpoints.map((b) => [b.name, b.px])),
    containers: Object.fromEntries(context.containers.map((c) => [c.name, Object.keys(c.sizes)])),
    modes: Object.fromEntries(Object.entries(context.modes).map(([m, i]) => [m, "values" in i ? i.values : [true, false]])),
    onOff: Object.entries(context.modes).filter(([, i]) => !("values" in i)).map(([m]) => m),
    states: context.vocabulary.states.map((x) => x.name),
    environments,
    isKind: (kind, text) => kindReads(subs, kind, text),
  });
  const mainIx = applyIndex(env(s.tokens!, s.context!));
  const brandIx = new Map(s.brands.filter((b) => b.tokens !== undefined && b.context !== undefined).map((b) => [b.name, applyIndex(env(b.tokens!, b.context!))] as const));
  const origins = new Map<string, { path: string; utility: string }>();
  /** Every path a utility wrote in any layer, kept when a later layer writes the path itself (its implied declarations still follow). */
  const words = new Map<string, { path: string; utility: string }>();
  const messages: Message[] = [];
  const keep = (x: Expanded, prefix: string, theme?: string): Dict => {
    const at = (p: string): string => (prefix === "" ? p : `${prefix}.${p}`);
    // a path this layer writes is its own: an earlier layer's utility there no longer names it
    for (const k of [...origins.keys()]) if (valueAt(x.theme, k) !== undefined && !x.origins.has(k)) origins.delete(k);
    for (const [k, v] of x.origins) words.set(at(k), origins.set(at(k), { path: at(v.path), utility: v.utility }).get(at(k))!);
    messages.push(...x.messages.map((m) => ({ ...m, path: at(m.path), ...(theme !== undefined && { theme }) })));
    return x.theme;
  };
  /** One layer's own `apply` (a brand holds values only, so its entries hold none). */
  const layer = (t: Dict, label?: string): Dict => (has(t) ? keep(expandApply(t, mainIx), "", label) : t);
  const layers = s.layers ?? [];
  const own = layers.length - 1;
  if (layers.length > 1 && layers.some((l) => has(l.theme))) {
    // merged again root first, as the merge stage did; its messages were said there
    const theme = s.theme!;
    let acc = layer(layers[0]!.theme as Dict, layers[0]!.label);
    for (const [i, l] of layers.slice(1).entries())
      acc = mergeTheme(acc, layer(l.theme as Dict, i + 1 === own ? undefined : l.label), {
        grammar: s.grammar,
        layer: l.label,
        ...(i + 1 === own && { ...(theme.kind !== "unscoped" && { route: theme.kind, name: theme.name }), ...(theme.additions && { additions: theme.additions }) }),
      }).theme;
    s.merged = acc;
  } else s.merged = layer(s.merged!);
  // a row's `implies` (`outline-2` brings `outline-style: solid`, Q1384): added once the layers are merged, to each block a utility wrote the width in, where no rule of the part sets it, or a property that meets it (`border`, one side's style), under any condition (read as text: a component's own block also counts its parts)
  const todo = [...words].flatMap(([path, o]) => {
    const [, block = "", prop = ""] = /^(.+)\.css\.(\w+)$/.exec(path) ?? [];
    if (!mainIx.env.catalogue.entries[prop]?.implies || valueAt(s.merged, path) === undefined) return [];
    const part = JSON.stringify(valueAt(s.merged, block.replace(/\.(?:states|at|when|axes)\b.*/, "")));
    const text = part + (part.match(/"use":\[[^\]]*\]/g) ?? []).flatMap((u) => JSON.parse(`{${u}}`).use as string[]).map((m) => JSON.stringify(valueAt(s.merged, m)));
    return Object.entries(mainIx.env.catalogue.entries[prop]!.implies!).filter(([p]) => ![...text.matchAll(/"(\w+)":/g)].some(([, k]) => overlaps(p, k!))).map(([p, v]) => [block, p, v, o] as const);
  });
  for (const [block, p, v, o] of todo) {
    if (todo.some(([x, q]) => x === block && overlaps(p, q) && longhandsOf(q).size > longhandsOf(p).size)) continue; // `border-2 border-t-4`: the whole border's style covers the side's
    const b = valueAt(s.merged, block) as Dict;
    b["css"] = { ...(b["css"] as Dict), [p]: v };
    origins.set(`${block}.css.${p}`, o);
  }
  // the brands merged again over the expanded theme from their expanded entries
  const again = new Map(mergeBrands(s.merged, { grammar: s.grammar, ...(s.theme!.brands && { brands: s.theme!.brands }) }).brands.map((b) => [b.name, b.theme] as const));
  for (const b of s.brands) if (b.entry === undefined && again.has(b.name)) b.theme = again.get(b.name)!;
  for (const b of s.brands) {
    if (b.entry !== undefined || !has(b.theme)) continue;
    // a scoped child, or a brand the theme's own layer wrote: expanded whole, its messages under the brand
    const x = expandApply(b.theme, brandIx.get(b.name) ?? mainIx);
    b.theme = x.theme;
    const found = x.messages;
    for (const [k, v] of x.origins) origins.set(`brands.${b.name}.${k}`, { path: `brands.${b.name}.${v.path}`, utility: v.utility });
    emit(s, brandFound(s, b, found));
  }
  if (origins.size > 0) s.applyOrigins = origins;
  emit(s, messages);
  return "ran";
};

const referencesStage: StageFn = (s) => {
  const options = { grammar: s.grammar, catalogue: catalogueOf(s.grammars.subsystems), numberKinds: numberKindsOf(s.grammars.subsystems) };
  emit(s, validateReferences(s.merged as RawThemeInput, { context: s.context!, tokens: s.tokens! }, options));
  for (const b of s.brands) emit(s, brandFound(s, b, validateReferences(b.theme as RawThemeInput, { context: b.context!, tokens: b.tokens! }, options)));
  return "ran";
};

const literalsStage: StageFn = (s) => {
  const source = s.grammar === s.grammars.json ? "json" : "ts";
  const options = { grammar: s.grammar, source, catalogue: catalogueOf(s.grammars.subsystems), ...(s.config?.cssProperties !== undefined && { cssProperties: s.config.cssProperties }) } as const;
  emit(s, validateLiterals(s.merged as RawThemeInput, { context: s.context!, tokens: s.tokens! }, { ...options, shape: s.shape }));
  for (const b of s.brands) emit(s, brandFound(s, b, validateLiterals(b.theme as RawThemeInput, { context: b.context!, tokens: b.tokens! }, options)));
  return "ran";
};

/** A live seed may not have a table on a user-flipped mode: one error per seed, at its first such table, naming the modes and the reason; a brand's values are not a table. */
const liveTableErrors = (tokens: readonly Token[], context: Context): Message[] =>
  liveTables(tokens, context).map((t) =>
    msg(
      "value.live-table",
      t.path.startsWith("brands.") ? t.path : `${t.path}.modes.${t.modes[0]}`,
      `${t.path} is a live seed with a table on the mode${t.modes.length > 1 ? "s" : ""} ${t.modes.map((m) => JSON.stringify(m)).join(", ")}: a live tree is re-declared in every block of that mode and isn't covered by the flip-time bar, and its colours are the browser's, so the seed can't change with a mode the user flips`,
      t.path.startsWith("brands.")
        ? `a brand gives a live seed one colour: write one colour in the brand, not a [light, dark] pair, or drop live from the theme's seed`
        : `set the seed per brand instead (a brand block prints the seed's variable and the tree stays live), or drop live from the seed, or drop its table on ${t.modes.length > 1 ? "those modes" : "that mode"}`,
    ),
  );

/** `live` marks a seed with a literal value: a token that reads another is in that token's tree already. */
const liveLiteralErrors = (tokens: readonly Token[]): Message[] =>
  liveNotLiteral(tokens).map((p) => msg("value.live-not-literal", p, `${p} is marked live but its base isn't a literal: a live seed holds the colour or the scale base itself`, "put live on the seed it reads"));

/** A path-form `{ external: "colors.surface" }` prints under the parent's variable prefix: no `external.prefix` is an error at the token. */
const externalPrefixErrors = (tokens: readonly Token[], context: Context): Message[] =>
  context.external !== undefined
    ? []
    : externalPaths(tokens).map((p) =>
        msg("value.external-no-prefix", p, `${p} reads a parent theme's token by path, and the theme sets no external prefix to name its variable`, 'set `external: { prefix }`, or write the variable as `{ var: "--…" }`'),
      );

const liveChecks = (tokens: readonly Token[], context: Context): Message[] => [...liveTableErrors(tokens, context), ...liveLiteralErrors(tokens), ...externalPrefixErrors(tokens, context)];

/** Per brand-mode brand, the tokens it changes: the tokens whose own value or tables differ, and those whose value under the brand differs from the theme's under any combination of the other modes they vary with (what depends on them, found by the graph). */
function brandReports(brands: readonly BrandRun[], own: Readonly<Record<string, string[]>>, tokens: readonly Token[], at: (path: string, modes?: Record<string, string | boolean>) => unknown, context: Context): BrandReport[] {
  const values = (m: string): (string | boolean)[] => {
    const info = context.modes[m];
    return info === undefined ? [] : info.kind === "values" ? [...info.values] : [false, true];
  };
  const combos = (t: Token): Record<string, string | boolean>[] =>
    (t.vary ?? []).filter((m) => m !== BRAND_MODE).reduce<Record<string, string | boolean>[]>((acc, m) => acc.flatMap((c) => values(m).map((v) => ({ ...c, [m]: v }))), [{}]);
  return brands.map((b) => {
    const mine = new Set(own[b.name] ?? []);
    const list = tokens.filter((t) => mine.has(t.path) || ((t.vary ?? []).includes(BRAND_MODE) && combos(t).some((c) => JSON.stringify(at(t.path, { ...c, [BRAND_MODE]: b.name })) !== JSON.stringify(at(t.path, c))))).map((t) => t.path);
    return { name: b.name, route: "mode" as const, tokens: list };
  });
}

/** The components, parts, axes and axis values a raw theme holds, by path (the rules of components are not built yet: the raw theme says what each holds). */
const componentShape = (theme: Dict): Set<string> => {
  const out = new Set<string>();
  const comps = theme["components"];
  if (isPlain(comps))
    for (const [c, comp] of Object.entries(comps)) {
      if (!isPlain(comp)) continue;
      out.add(`components.${c}`);
      if (isPlain(comp["parts"])) for (const p of Object.keys(comp["parts"])) out.add(`components.${c}.parts.${p}`);
      if (isPlain(comp["axes"]))
        for (const [a, axis] of Object.entries(comp["axes"])) {
          out.add(`components.${c}.axes.${a}`);
          if (isPlain(axis)) for (const v of Object.keys(axis)) out.add(`components.${c}.axes.${a}.${v}`);
        }
    }
  return out;
};
const shapeName = (p: string): string => (/\.parts\./.test(p) ? "part" : /\.axes\.[^.]+\.[^.]+$/.test(p) ? "axis value" : /\.axes\./.test(p) ? "axis" : "component");

/** The values: each token's reads, `vary`, `dep`, form and value per mode combination, over the theme and every brand, then the build-report checks on the finished model. */
const valuesStage: StageFn = (s) => {
  const subs = [CORE_SUBSYSTEM, ...s.grammars.subsystems];
  const brands = s.brands.filter((b) => b.context && b.tokens);
  // the brand-mode brands become entries on the generated `brand` mode of the theme's tokens (brand-mode.ts); what the live and table checks read is the theme as written
  const written = s.tokens!;
  const modeBrands = brands.filter((b) => b.route === "mode");
  const changes = brandChanges(written, modeBrands.map((b) => ({ name: b.name, tokens: b.tokens! })));
  emit(s, changes.added.filter((a) => a.kind !== "fontFamily").map((a) => msg("merge.scoped-structure", `brands.${a.brand}.${a.path}`, `the brand ${a.brand} sets ${a.path}, which the theme doesn't have: a brand changes tokens the theme already has (a font family is the one exception)`, `add ${a.path} to the theme first, or make a child theme in the config's themes for a brand with its own tokens`)));
  const kind = (b: BrandRun): string => (b.route === "island" ? "island" : "brand-mode child");
  const where = (b: BrandRun): Partial<Message> => ({ theme: b.name, ...(b.entry?.file !== undefined && { file: b.entry.file }) });
  // nor does a scoped child add or remove a component, a part, an axis or an axis value (ADR 0005 lines 606-609, ADR 0003 line 652): the markup is the same under every scope
  for (const b of s.brands.filter((x) => x.entry !== undefined)) {
    const before = componentShape(s.merged!);
    const after = componentShape(b.theme);
    const fix = "make it an unscoped child (white-label) or change it in the parent";
    for (const p of after) if (!before.has(p)) emit(s, [msg("merge.scoped-structure", p, `the ${kind(b)} ${b.name} adds the ${shapeName(p)} ${p}`, fix, where(b))]);
    for (const p of before) if (!after.has(p)) emit(s, [msg("merge.scoped-structure", p, `the ${kind(b)} ${b.name} removes the ${shapeName(p)} ${p}`, fix, where(b))]);
  }
  // an island changes values and adds no token either (C91, Q806: a font family is the exception)
  const islandAdds = brandChanges(written, brands.filter((b) => b.route === "island").map((b) => ({ name: b.name, tokens: b.tokens! }))).added;
  emit(s, islandAdds.filter((a) => a.kind !== "fontFamily").map((a) => msg("merge.scoped-structure", `brands.${a.brand}.${a.path}`, `the island ${a.brand} sets ${a.path}, which the theme doesn't have: an island changes tokens the theme already has (a font family is the one exception)`, `add ${a.path} to the theme first, or make a child theme in the config's themes for an island with its own tokens`)));
  // nor does a scoped child change the mode registry (ADR 0001 decision 9, Q826): a mode the parent lacks, declared or implied by a table, or a value it lacks, would be read by toggle variables the main sheet never prints
  for (const b of brands)
    for (const [name, info] of Object.entries(b.context!.modes)) {
      if (info.generated === true) continue;
      const was = s.context!.modes[name];
      const values = (i: typeof info): readonly (string | boolean)[] => (i.kind === "values" ? i.values : [true]);
      const at = `brands.${b.name}.modes.${name}`;
      const fix = "declare the mode in the parent (the island then tables its values), or make the island an unscoped child (white-label)";
      if (was === undefined) emit(s, [msg("merge.scoped-structure", at, `the ${b.route === "island" ? "island" : "brand"} ${b.name} adds the mode ${name}: a scoped child changes values and leaves the mode registry as its parent has it`, fix)]);
      else for (const v of values(info)) if (!values(was).includes(v)) emit(s, [msg("merge.scoped-structure", at, `the ${b.route === "island" ? "island" : "brand"} ${b.name} adds the value ${v} to the mode ${name}: a scoped child leaves the mode registry as its parent has it`, fix)]);
    }
  if (modeBrands.length > 0) s.tokens = changes.tokens;
  // the theme and its brand-mode brands are one graph (ADR 0003 decision 4); an island is outside it (question 153): its `vary` and `dep` are over the theme and itself, so adding one never changes the main sheet
  const tables = tablesOf(subs);
  const r = resolveValues([{ scope: "", tokens: s.tokens!, context: s.context! }, ...modeBrands.map((b) => ({ scope: `brands.${b.name}`, tokens: b.tokens!, context: b.context! }))], tables, s.context!.rootSize);
  s.tokens = r.tokens[0]!;
  // the theme's query carries each brand-mode brand's, for the readers of a finished model (`check --list`)
  if (modeBrands.length > 0) Object.assign(r.query[0]!, { brands: Object.fromEntries(modeBrands.map((b, i) => [b.name, r.query[i + 1]!])) });
  emit(s, [...r.messages[0]!, ...liveChecks(written, s.context!)]);
  type Resolved = { tokens: Token[]; messages: Message[]; at: ReturnType<typeof resolveValues>["at"][number]; query: ReturnType<typeof resolveValues>["query"][number] };
  const of = new Map<BrandRun, Resolved>();
  modeBrands.forEach((b, i) => of.set(b, { tokens: r.tokens[i + 1]!, messages: r.messages[i + 1]!, at: r.at[i + 1]!, query: r.query[i + 1]! }));
  for (const b of brands.filter((x) => x.route === "island")) {
    const own = resolveValues([{ scope: "", tokens: written, context: b.context! }, { scope: `brands.${b.name}`, tokens: b.tokens!, context: b.context! }], tables, s.context!.rootSize);
    // what the theme and the island hold together (a cycle only the pair has) is the island's to say; the theme's own faults are said by its own pass and deduped
    emit(s, own.messages[0]!.filter((m) => m.code === "ref.cycle"));
    of.set(b, { tokens: own.tokens[1]!, messages: own.messages[1]!, at: own.at[1]!, query: own.query[1]! });
  }
  for (const b of brands) {
    const got = of.get(b)!;
    b.tokens = got.tokens;
    emit(s, brandFound(s, b, [...got.messages, ...liveChecks(b.tokens, b.context!)]));
  }
  if (s.model !== undefined) {
    s.model = { ...s.model, tokens: s.tokens };
    // padding is decided here, once the tokens' own tables are final, over the theme and every brand (ADR 0003 decision 4, Q794); the rules stage builds its model from `s.context`, a brand's model from its own context
    const modes = reportModes(s.model, (k) => tables.kindOf(k)?.fold === true, brands.map((b) => b.tokens!));
    s.summary = { modes: modes.summary, live: reportLive(written), scopes: [], brands: brandReports(modeBrands, changes.changed, s.tokens, r.at[0]!, s.context!), ...(modeBrands.length > 0 && { brandRebuildsMain: true as const }) };
    s.context = withPadding(s.context!, modes.padded);
    // the faces: the families the children add join the theme's, every URL is final (ADR 0002 decision 9, Q1135, Q1137)
    s.context = withFaces(s.context, brands, s.config?.fontsBase);
    s.model = { ...s.model, context: s.context };
    for (const b of brands) b.context = withPadding(b.context!, modes.padded);
    registerValues(s.model, r.at[0]!, r.query[0]!);
    emit(s, checkLocalVarNames(s.model, s.config?.prefix ?? "", namespaceTable(s.grammars.subsystems), namedKind(s.grammars.subsystems)));
    emit(s, runChecks(s.grammars.subsystems, s.model, r.query[0]!, { theme: s.merged!, brands: s.brands.filter((b) => b.tokens).map((b) => ({ name: b.name, tokens: b.tokens! })) }));
  }
  // a brand's build reports run on its own model (it has no `structures`: those make the theme's rules, not a brand's)
  const islands = brands.filter((b) => b.route === "island");
  const deepest = islands.reduce((n, b) => Math.max(n, b.entry?.depth ?? 1), 0);
  const core = createCore(new Set(), "layers", namespaceTable(s.grammars.subsystems));
  const scopes: ScopeInfo[] = [];
  const own = new Map<BrandRun, ThemeModel>();
  const brandChanged = [...new Set((s.summary?.brands ?? []).flatMap((x) => x.tokens))];
  const scopeOf = new Map<string, ScopeInfo>();
  // an island's scope needs the scopes of the islands it extends: shallower first
  const inOrder = [...brands].sort((x, y) => (x.route === "island" ? x.entry?.depth ?? 1 : 0) - (y.route === "island" ? y.entry?.depth ?? 1 : 0));
  for (const b of inOrder) {
    const got = of.get(b)!;
    let model: ThemeModel = { version: VERSION, context: b.context!, tokens: b.tokens!, rules: [] };
    registerValues(model, got.at, got.query);
    if (b.route === "island" && s.model !== undefined) {
      const mode = s.context!.modes[BRAND_MODE];
      const rules = b.scoped?.rules ?? [];
      const scope: ScopeInfo = { ...islandScope(core, {
        name: b.name,
        depth: b.entry?.depth ?? 1,
        deepest,
        parentWritten: written,
        parent: { model: s.model, at: r.at[0]! },
        island: { model, at: got.at },
        ...(mode !== undefined && mode.kind === "values" && { resets: { mode: BRAND_MODE, value: mode.default } }),
        themeSurface: isPlain((s.merged!["globals"] as Dict | undefined)?.["themeSurface"]),
        notExtended: islands.filter((o) => o !== b && !(b.entry?.ancestors ?? []).includes(o.name)).map((o) => o.name),
        ancestors: (b.entry?.ancestors ?? []).flatMap((n) => scopeOf.get(n) ?? []),
        insideNames: b.entry?.ancestors ?? [],
        brandChanged,
      }), ...(rules.length > 0 && { rules }) };
      scopeOf.set(b.name, scope);
      scopes.push(scope);
      if (scope.changed.length === 0 && rules.length === 0 && b.refused !== true) emit(s, [msg("build.scope-empty", b.entry !== undefined ? `themes[${b.entry.index}]` : `brands.${b.name}`, `the island ${b.name} changes nothing: it holds no value that differs from its parent, so no file is printed for it`, "remove it, or write the values it changes")]);
      model = { ...model, scope };
      registerValues(model, got.at, got.query);
    }
    own.set(b, model);
    if (b.route === "island") s.brandModels.push({ name: b.name, model });
    emit(s, brandFound(s, b, [...checkLocalVarNames(model, s.config?.prefix ?? "", namespaceTable(s.grammars.subsystems), namedKind(s.grammars.subsystems)), ...runChecks(s.grammars.subsystems, model, got.query, { theme: b.theme, brand: b.name })]));
  }
  scopes.sort((x, y) => islands.findIndex((b) => b.name === x.name) - islands.findIndex((b) => b.name === y.name));
  if (s.model !== undefined) {
    // the derivation data the derivations module is printed from (ADR 0008 decision 6): read off the finished models, the islands' too; each island's model also sits on its scope entry (Q821)
    const tables = tablesOf(s.grammars.subsystems);
    const slots = slotData(s.grammars.subsystems);
    // the numbers a seed's slot takes: its kind's, and the slot's own floor
    const rangeOf = (t: Token): { min?: number; max?: number } => {
      const min = slots[t.path.split(".").slice(0, 2).join(".")]?.min;
      return { ...tables.kindOf(t.kind)?.range, ...(min !== undefined && { min }) };
    };
    const made = derivationData(s.model, new Map(islands.map((b) => [b.name, own.get(b)!] as const)), tables.functions, seedKeepsOf(s.grammars.subsystems), new Map(modeBrands.map((b) => [b.name, own.get(b)!] as const)), rangeOf);
    emit(s, made.problems.map((p) => msg(p.code, p.path, p.problem, p.fix)));
    const withModels = scopes.map((sc) => ({ ...sc, model: own.get(islands.find((b) => b.name === sc.name)!)! }));
    s.model = { ...s.model, ...(scopes.length > 0 && { scopes: withModels }), derivations: made.derivations };
    registerValues(s.model, r.at[0]!, r.query[0]!);
  }
  if (s.summary !== undefined) s.summary = { ...s.summary, scopes: scopes.map((x) => ({ name: x.name, depth: x.depth, tokens: [...x.changed], ...(x.resets !== undefined && { resets: { ...x.resets } }), ...(x.notExtended !== undefined && { notExtended: [...x.notExtended] }) })) };
  return "ran";
};

/** A theme's components, mixins and global elements lowered, composed and ordered: what the rules stage reads of the theme and of each scoped child. The messages stay with each pass's result. */
function lowerRules(s: State, t: Dict, tokens: readonly Token[], context0: Context) {
  const subs = s.grammars.subsystems;
  const numberEnv = { rootSize: context0.rootSize, catalogue: catalogueOf(subs), defaults: unitDefaults(subs), raw: t as Record<string, unknown>, unitOf: Object.fromEntries(Object.entries(tablesOf(subs).kinds).flatMap(([k, spec]) => (spec.units === undefined ? [] : [[k, spec.units.base] as const]))) };
  const lowered0 = lowerComponents(t);
  const united = withUnits(lowered0.entries, numberEnv);
  const lowered = { ...lowered0, entries: united.entries, messages: [...lowered0.messages, ...united.messages, ...unitlessVars(lowered0.entries), ...checkRefusedWords(subs, tokens, lowered0.entries, numberEnv.catalogue)] };
  // responsive axes (M1.T5.S13): each breakpoint attribute is a generated axis; its rules are entries on it and `at: { min }`
  const resp = responsive(t, lowered.entries, context0);
  const entries = [...lowered.entries, ...resp.entries];
  const registry = axesRegistry(t);
  for (const [owner, gen] of Object.entries(resp.axes)) registry[owner] = { ...registry[owner], ...gen };
  const axed = { ...context0, axes: registry };
  // what compose needs of the raw theme to order as the build does (Q939): kept on the context
  const context: Context = { ...axed, ...orderFacts(axed, t) };
  // each part's composed list (the mixins' contributions folded in, S0 §2); band, order and the overlap error run on it (T5.S2/S3)
  const composed = composeEntries(entries, t, context, { siteOrder: siteOrder(context) });
  const placed = placeParts(composed.composed, context);
  const ordered = componentRules(placed, entries, orderContext(context, t));
  const globals0 = lowerGlobals(t, tokens);
  const units = withUnits(globals0.entries, numberEnv);
  const globals = { ...globals0, entries: units.entries, messages: [...globals0.messages, ...units.messages, ...checkRefusedWords(subs, tokens, globals0.entries, numberEnv.catalogue)] };
  return { raw: t, lowered, resp, entries, context, composed, placed, ordered, globals, globalsWritten: globals0.entries, globalOrdered: globalRules(globals.entries, orderContext(context, t)) };
}
type LoweredTheme = ReturnType<typeof lowerRules>;
/** The global elements composed and placed as parts are: a mixin they use folded in. */
const placedGlobals = (l: LoweredTheme): PlacedPart[] =>
  placeParts(composeEntries([...l.entries.filter((e) => e.owner.kind === "mixin"), ...l.globals.entries], l.raw, l.context, { siteOrder: siteOrder(l.context) }).composed, l.context).filter((p) => p.owner.kind === "global");

const REFUSED: Record<Exclude<RuleProblem["kind"], "env">, (x: RuleProblem, island: boolean, text: string) => [problem: string, fix: string]> = {
  removed: (x, island, text) => [
    `removes ${x.property} from ${x.owner}${text}: ${island ? "its file is added to the parent's, so the parent's value would come back" : "other rules of the part set it there too, and one value can't stand for them"}`,
    `write the value ${x.property} should have there, or make it an unscoped child (white-label)`,
  ],
  sets: (x, _island, text) => [`changes the mode ${x.owner} sets${text}: every scope shares the rule that sets it`, "change it in the parent, set the mode's attribute in the markup, or make it an unscoped child (white-label)"],
  condition: (x, _island, text) => [`adds an entry${text} to ${x.owner}, which the parent doesn't have there: a scoped child leaves the conditions of a part as they are`, "add the entry to the parent first, or make it an unscoped child (white-label)"],
};
/** The scoped children's rule changes (ADR 0001 decision 9): a brand-mode child's become entries of the theme on the generated `brand` mode; an island's are compared once the theme's rules are final (`islandRules`). */
function ruleChanges(s: State, theme: LoweredTheme): { parts: Rule[]; globals: Rule[]; islands: { run: BrandRun; low: LoweredTheme }[] } {
  const out: ReturnType<typeof ruleChanges> = { parts: [], globals: [], islands: [] };
  for (const b of s.brands) {
    if (b.entry === undefined || b.context === undefined || b.tokens === undefined) continue;
    // a component, part, axis or axis value one side lacks is refused by the values stage: its rules are not compared too
    const [mine, theirs] = [componentShape(b.theme), componentShape(s.merged!)];
    if (mine.size !== theirs.size || [...mine].some((p) => !theirs.has(p))) continue;
    const low = lowerRules(s, b.theme, b.tokens, b.context);
    b.context = low.context;
    emit(s, brandFound(s, b, [...low.lowered.messages, ...low.resp.messages, ...low.composed.messages, ...low.ordered.messages, ...low.globals.messages, ...low.globalOrdered.messages]));
    // a mixin's class and the utility list are in the markup and above every island: the parent's
    for (const key of ["presets", "utilities"]) if (JSON.stringify(b.theme[key]) !== JSON.stringify(s.merged![key])) emit(s, [sharedMessage(b, key, `changes ${key}`)]);
    refuse(s, b, setsChanges(theme.placed, low.placed));
    if (b.route === "island") {
      out.islands.push({ run: b, low });
      continue;
    }
    const [parts, globals] = [brandRules(theme.placed, low.placed, b.name, low.context), brandRules(placedGlobals(theme), placedGlobals(low), b.name, low.context)];
    out.parts.push(...parts.rules);
    out.globals.push(...globals.rules.map(({ part: _p, ...r }) => r));
    refuse(s, b, [...parts.problems, ...globals.problems]);
  }
  return out;
}
const scopedMessage = (b: BrandRun, path: string, problem: string, fix: string): Message =>
  msg("merge.scoped-structure", path, `the ${b.route === "island" ? "island" : "brand-mode child"} ${b.name} ${problem}`, fix, { theme: b.name, ...(b.entry?.file !== undefined && { file: b.entry.file }) });
/** What every scope shares is the parent's: the child's own is left out, with a warning. */
const sharedMessage = (b: BrandRun, path: string, problem: string): Message => {
  const m = scopedMessage(b, path, `${problem}: every scope shares it, so the parent's stays`, "change it in the parent, or make it an unscoped child (white-label)");
  return { ...m, code: "merge.scoped-shared", level: CODES["merge.scoped-shared"].level };
};
const refuse = (s: State, b: BrandRun, problems: readonly RuleProblem[]): void => {
  if (problems.length > 0) b.refused = true;
  emit(s, problems.map((x) => (x.kind === "env" ? sharedMessage(b, x.source, `changes an accessibility entry of ${x.owner}`) : scopedMessage(b, x.source, ...REFUSED[x.kind](x, b.route === "island", Object.keys(x.condition).length === 0 ? "" : ` for ${conditionText(x.condition, textOptions(s.context!, x.owner.split(".")[0]))}`)))));
};
/** Each island's rules against the finished rules of the theme: shallower first, for an island inside another says what that one changes too (Q808). */
function islandRules(s: State, islands: readonly { run: BrandRun; low: LoweredTheme }[]): void {
  if (islands.length === 0) return;
  const parent = compose(s.model!);
  for (const { run, low } of [...islands].sort((a, b) => a.run.entry!.depth - b.run.entry!.depth)) {
    const rules = [...varyingRules(low.ordered.rules, low.context, low.placed).rules, ...varyingRules(low.globalOrdered.rules, low.context, placedGlobals(low)).rules];
    run.scoped = scopedRules({
      parent,
      island: compose({ version: VERSION, context: low.context, tokens: run.tokens!, rules }),
      ...(low.context.instances !== undefined && { instances: low.context.instances }),
      ancestors: run.entry!.ancestors.flatMap((n) => islands.find((x) => x.run.name === n)?.run.scoped?.changed ?? []),
    });
    refuse(s, run, run.scoped.problems);
  }
}

/** The rules of the components, mixins, globals and utilities. */
const rulesStage: StageFn = (s) => {
  const found: Message[] = [];
  const t = s.merged!;
  const u = t["utilities"];
  const catalogue = catalogueData(s.grammars.subsystems);
  let named: ReturnType<typeof utilityNames> | undefined;
  // a property that can't print its token (a list of shadows under filter) has no class for it
  const printableOf = (): ReturnType<typeof printableNames> => printableNames([["", s.tokens ?? []], ...s.brands.map((b) => [b.name, b.tokens ?? []] as const)], catalogueOf(s.grammars.subsystems).readBy);
  /** The names the lists `x` make: a brand changes values and may add a font family (nothing else), so its tokens are read too. */
  const namesOf = (x: unknown, keep: ReturnType<typeof printableNames>["keep"], values = tokenValues(s.tokens ?? [])): ReturnType<typeof utilityNames> => utilityNames(x, catalogue, [...new Set([...(s.tokens ?? []), ...s.brands.flatMap((b) => b.tokens ?? [])].map((t) => t.path))], { prefix: s.config?.prefix ?? "", values, keep, taken: new Map(classesOf(t)) });
  if (u === true || (isPlain(u) && Object.keys(u).length > 0)) {
    const printable = printableOf();
    // two classes with one name are an error naming both (ADR 0007 decision 4, Q420), whichever adapters run: nothing is renamed
    const values = tokenValues(s.tokens ?? []);
    const at = (family: string): string => (u === true ? "utilities" : `utilities.${family}`);
    named = namesOf(u, printable.keep, values);
    for (const [family, problem] of printable.left()) found.push(msg("value.utility-unprintable", at(family), problem, `change the token so that property prints it, or name the properties you want in utilities.${family}.include.properties`));
    for (const c of named.clashes) found.push(msg("name.clash", at(c.second.family), c.problem, c.fix));
    for (const c of named.notMade) found.push(msg("name.class-not-made", at(c.family), c.problem, c.fix));
    // a component's or a part's class too: both rules would be on one element. `exclude` takes a token's children out with it, so for a token that has some only a rename helps
    const made = new Map(named.names.map((e) => [e.value, e]));
    for (const [cls, path] of classesOf(t)) {
      const e = made.get(cls);
      if (e !== undefined) found.push(msg("name.clash", path, `the class ${JSON.stringify(e.name)} would be printed for ${path} and for ${e.token ?? `the keyword ${e.keyword}`} (${kebab(e.property)}), a class of utilities.${e.family}`, `rename the ${path.includes(".parts.") ? "part" : "component"}${e.token === undefined ? `, or name the properties you want in utilities.${e.family}.include.properties` : named.names.some((x) => x.token?.startsWith(`${e.token}.`)) ? "" : `, or leave the token out of its classes: exclude: ["${e.token}"] in utilities.${e.family}`}`));
    }
    // what an override writes for a class: a value that would name two is an error too
    const overrides = overridesOf(u, named.names, catalogue, s.context!, values);
    s.overrides = overrides.families;
    for (const c of overrides.clashes) found.push(msg("name.clash", at(c.family), c.problem, "rename the token, or leave it out of its family with exclude"));
    // the condition prefixes share one namespace (ADR 0007 decision 4, ADR 0012 decision 2)
    for (const p of [...unknownProperties(u, catalogue), ...checkUtilityPrefixes(u, s.context!)]) found.push(msg(p.code, p.path, p.problem, p.fix));
  }
  // one warning per preset: its states and members are not in the context's vocabulary yet, so a rule that reads one is not printed (Q949)
  if (isPlain(t["presets"]))
    for (const name of Object.keys(t["presets"]))
      found.push(msg("build.not-yet", `presets.${name}`, `the preset ${name} is not supported yet: its states and selectors are not applied (arrives in ${whenOf(NOT_YET_KEYS["presets"]!)})`, "remove it, or keep it: it is skipped until then"));
  // a state entry's `guard` and `native` are preset keys: the members apply to every element until presets are built, so each is a warning (ADR 0006 decision 2)
  if (isPlain(t["states"]))
    for (const [name, e] of Object.entries(t["states"]))
      if (isPlain(e))
        for (const k of ["guard", "native"])
          if ((e as Dict)[k] !== undefined) found.push(msg("build.not-yet", `states.${name}.${k}`, `${k} on the state ${name} is not supported yet: its members apply to every element until presets are built (arrives in ${whenOf(NOT_YET_KEYS["stateGuard"]!)})`, "remove it, or keep it: the members are applied without it"));
  emit(s, found);
  const env = { grammar: s.grammar, context: s.context!, units: unitDefaults(s.grammars.subsystems) };
  const structures = runStructures(s.grammars.subsystems, t, env);
  emit(s, structures.messages);
  // components and mixins to entries (M1.T5.S1); band, order and the `Rule`s come with T5.S2/S3, so nothing is printed from them yet
  emit(s, checkMemberSpelling(t, s.context!));
  // a state list is all at once: hover with a focus state is likely meant as either (Q1380); read as written, before `apply` made its blocks
  emit(s, checkStateLists((s.authored ?? t) as Record<string, unknown>));
  const low = lowerRules(s, t, s.tokens!, s.context!);
  const { lowered, resp, composed, ordered, globals } = low;
  emit(s, [...lowered.messages, ...resp.messages]);
  s.entries = low.entries;
  s.context = low.context;
  emit(s, [...findDuplicates(s.entries, s.context), ...rangeChecks(s.entries, s.context, s.applyOrigins), ...composed.messages, ...checkComponentNames(t, s.context), ...checkComponentOutputNames(t), ...pseudoContent(composed.composed)]);
  // each composed entry's band, position and env layer, and `not: ["disabled"]` (T5.S2); the order pass sorts on them (T5.S3)
  s.composed = low.placed;
  // the order pass (T5.S3): part and mixin rules beside the structure rules; printers read part rules from T6
  emit(s, ordered.messages);
  // a disabled entry that sets paint while a selected entry sets paint it doesn't (T5.S4)
  emit(s, disabledPaint(s.composed, s.context));
  // a value that inherits a state's paint, and a base-band entry hover overrides (S16)
  emit(s, statePaint(s.composed, s.context));
  // a moded part declaration becomes a generated variable on its carrier rule (T5.S8, ADR 0003 decision 5)
  const scoped = ruleChanges(s, low);
  const varied = varyingRules([...ordered.rules, ...scoped.parts], s.context, low.placed);
  const mixins = isPlain(u) && u["mixins"] ? mixinRules(t, named!.names, s.entries, s.composed, s.context, s.config?.prefix ?? "", s.grammars.subsystems.map((x) => x.key)) : undefined;
  s.mixinPaths = mixins?.paths;
  // a mixin's utility class is above every island and in the markup of every scope: a scoped child can't change what it says, by itself or through a mixin it uses
  const mixinText = (theme: Dict, path: string, seen: readonly string[] = []): string => {
    const m = valueAt(theme, path);
    const use = isPlain(m) && Array.isArray(m["use"]) ? (m["use"] as string[]) : [];
    return JSON.stringify([m, use.filter((u) => !seen.includes(u)).map((u) => mixinText(theme, u, [...seen, path]))]);
  };
  for (const b of s.brands)
    if (b.entry !== undefined)
      emit(s, (s.mixinPaths ?? []).filter((p) => mixinText(b.theme, p) !== mixinText(t, p)).map((p) => sharedMessage(b, p, `changes the mixin ${p}, which is also a utility class (utilities.mixins): the parts that use it change, the class does not`)));
  emit(s, mixins?.messages ?? []);
  // a mixin's `mode` condition prints on its class: only a part or an element that uses the mixin goes without
  // the global elements (T5.S9): lowered like a part, ordered like a mixin
  const used = mixins && landed([...s.composed, ...composeEntries([...s.entries.filter((e) => e.owner.kind === "mixin"), ...low.globalsWritten], t, s.context, { siteOrder: siteOrder(s.context) }).composed]);
  emit(s, varied.messages.filter((m) => m.code !== NOT_YET_CODE || !mixins?.from.has(m.path) || used!.has(m.path)));
  // `reducedMotion: "scoped"` limits the floor to the theme root: with the default root (:root) that is the whole page (Q410, Q928)
  if (isPlain((t["globals"] as Dict | undefined)) && (t["globals"] as Dict)["reducedMotion"] === "scoped" && (s.config?.root ?? ":root") === ":root")
    emit(s, [msg("build.scoped-root", "globals.reducedMotion", 'reducedMotion: "scoped" limits the floor to the theme root, and the root is :root, so it reaches the whole page', "set root in the config to the theme's own root (root: \".app\"), or write reducedMotion: true")]);
  const { globalOrdered } = low;
  // a moded global entry becomes a generated variable on its carrier, named by the hash of the selector (T5.S15)
  const globalVaried = varyingRules([...globalOrdered.rules, ...scoped.globals], s.context, placedGlobals(low));
  emit(s, globalVaried.messages);
  // the same two checks on the global elements (Q931)
  emit(s, statePaint(placeParts(elementParts(globals.entries), s.context), s.context));
  emit(s, [...globals.messages, ...findDuplicates(globals.entries, s.context), ...rangeChecks(globals.entries, s.context, s.applyOrigins), ...checkGlobalNames(t, s.config?.prefix), ...globalOrdered.messages]);
  // a scoped child changes values, not structure (ADR 0001 decision 9): a rule its parent does not have, or one it lacks, is an error at the setting
  if (s.theme!.kind !== "unscoped" && s.stages!.length > 1) {
    const parent = s.stages![s.stages!.length - 2]!;
    const pc = buildContext(parent as RawThemeInput, impliedRegistry(parent as RawThemeInput, { grammar: s.grammar }).implied, settingsContext(s.grammars.subsystems, parent)).context;
    const id = (r: Rule): string => `${r.owner.path} ${conditionKey(r.condition)}`;
    const side = (a: readonly Rule[], b: readonly Rule[], verb: string): Message[] => {
      const had = new Set(b.map(id));
      const by = new Map<string, Rule[]>();
      for (const r of a) if (!had.has(id(r))) by.set(`${r.source}|${r.owner.path}`, [...(by.get(`${r.source}|${r.owner.path}`) ?? []), r]);
      return [...by.values()].map((rs) => msg("merge.scoped-structure", rs[0]!.source, `a scoped child ${verb} ${rs.length} rule${rs.length === 1 ? "" : "s"} of ${rs[0]!.owner.path} (first: ${conditionKey(rs[0]!.condition)}): a part, an axis or an axis value`, "make it an unscoped child (white-label) or add it to the parent"));
    };
    const was = runStructures(s.grammars.subsystems, parent, { ...env, context: pc }).value;
    emit(s, [...side(structures.value, was, "adds"), ...side(was, structures.value, "removes")]);
    // nor a token or a mode (an island and a brand-mode child share the page: what they print is values, ADR 0001 decision 9)
    const units = unitDefaults(s.grammars.subsystems);
    const parentTokens = runTokens(s.grammars.subsystems, parent, { grammar: s.grammar, context: pc, units }, buildTokens(parent as RawThemeInput, pc, { grammar: s.grammar, units }).tokens, []).value;
    const had = new Set(parentTokens.map((t) => t.path));
    const fresh = new Map<string, string[]>();
    // a font family is the one token a scoped child may add (Q502: its faces are document-wide); every other addition or removal is an error
    for (const t of s.tokens!) if (!had.has(t.path) && t.kind !== "fontFamily") fresh.set(t.source ?? t.path, [...(fresh.get(t.source ?? t.path) ?? []), t.path]);
    const fix = "make it an unscoped child (white-label) or add it to the parent";
    const before = componentShape(parent);
    const after = componentShape(t);
    const what = shapeName;
    for (const p of after) if (!before.has(p)) emit(s, [msg("merge.scoped-structure", p, `a scoped child adds the ${what(p)} ${p}`, fix)]);
    for (const p of before) if (!after.has(p)) emit(s, [msg("merge.scoped-structure", p, `a scoped child removes the ${what(p)} ${p}`, fix)]);
    const mine = new Set(s.tokens!.map((t) => t.path));
    const gone = parentTokens.filter((t) => !mine.has(t.path)).map((t) => t.path);
    if (gone.length > 0) emit(s, [msg("merge.scoped-structure", gone[0]!, gone.length === 1 ? `a scoped child removes the token ${gone[0]}` : `a scoped child removes ${gone.length} tokens (first: ${gone[0]})`, fix)]);
    for (const [at, paths] of fresh) emit(s, [msg("merge.scoped-structure", at, paths.length === 1 ? `a scoped child adds the token ${paths[0]}` : `a scoped child adds ${paths.length} tokens (first: ${paths[0]})`, fix)]);
    for (const [name, info] of Object.entries(s.context!.modes)) {
      if (info.generated === true) continue;
      const was = pc.modes[name];
      const values = (i: typeof info): readonly (string | boolean)[] => (i.kind === "values" ? i.values : [true]);
      if (was === undefined) emit(s, [msg("merge.scoped-structure", `modes.${name}`, `a scoped child adds the mode ${name}`, fix)]);
      else if (info.kind === "values" && was.kind === "values") for (const v of info.values) if (!values(was).includes(v)) emit(s, [msg("merge.scoped-structure", `modes.${name}`, `a scoped child adds the value ${v} to the mode ${name}`, fix)]);
    }
  }
  // the utilities (ADR 0007 decision 6): one rule per class, after every other rule, ranked among themselves (M2.5.T1.S3)
  let utility: Rule[] = [];
  const prefix = s.config?.prefix ?? "";
  if (named !== undefined || (s.options.scan?.report !== undefined && prefix !== "")) {
    const context = s.context!;
    const lead = prefix === "" ? "" : `${prefix}-`;
    const ns = prefixNamespace(context);
    // every single prefix the theme's families could list, spelled as a class writes it (for the report of names that are no class)
    const prefixes = (): [string, string, string][] => {
      const every: Record<string, string[]> = {
        states: (ns.states ?? []).flatMap((x) => [x, `group-${x}`]),
        modes: Object.entries(ns.modes ?? {}).flatMap(([m, vs]) => (vs.length > 0 ? vs.map((v) => `${m}=${v}`) : [m])),
        env: [...PREFIX_ENV, "print", "rtl", "ltr"],
        at: [...ns.breakpoints],
        containers: Object.entries(ns.containers ?? {}).flatMap(([c, sizes]) => sizes.map((z) => `${c}/${z}`)),
      };
      return prefixesOf(every, context, "").flatMap((p) => {
        const [, key, i] = /(\w+)\[(\d+)\]/.exec(p.source) ?? [];
        const pre = conditionPrefix(p.pre, ns);
        return key !== undefined && typeof pre === "string" ? [[pre, key, every[key]![Number(i)]!]] : [];
      });
    };
    const could = { lead, all: () => namesOf(Object.fromEntries(catalogue.families.map((x) => [x, true])), printableOf().keep).names, settings: u, starter: STARTER_SET, ...(hasExtends(s.input) && { own: s.input["utilities"] ?? {}, parent: s.stages![s.stages!.length - 2]?.["utilities"] }), prefixes, members: ns.members ?? {} };
    s.couldList = could;
    if (named !== undefined) {
      const { names } = named;
      const rules: ThemeUtilities["rules"] = (stacks) => utilityRules(u, names, catalogue, context, prefix, stacks, mixins?.layers);
      const read = stackReader(u, names, catalogue, context);
      utility = rules([]);
      const list = isPlain(u) && Array.isArray(u["keep"]) ? (u["keep"] as string[]) : [];
      const kept = list.length === 0 ? undefined : keepOf(list, new Set(utility.map((r) => r.owner.name!.slice(lead.length))), lead, read, (s.mixinPaths ?? []).map((x) => classPath(x.replace(".mixins.", "."))));
      emit(s, (kept?.unknown ?? []).map((x) => msg("value.utility-keep-unknown", `utilities.keep[${x.index}]`, x.problem, x.fix)));
      if (kept !== undefined && kept.keep.stacks.length > 0) utility = rules(kept.keep.stacks);
      s.utilities = { ...could, overrides: s.overrides ?? {}, read, rules, names, ...(kept !== undefined && { keep: kept.keep }) };
    }
  }
  s.model = { version: VERSION, context: s.context!, tokens: s.tokens!, rules: [...structures.value, ...varied.rules, ...globalVaried.rules, ...utility] };
  islandRules(s, scoped.islands);
  return "stub";
};

// ---- the adapters


const CLASS_BASED = ["css", "scss", "styled-components"];

/** The package an adapter name stands for: `css` is `@refractkit/css`; a package name is itself. */
/** The package of an adapter name: the short names are `@refractkit/<name>`; anything else is the name that was written. */
const packageOf = (use: string): string => (["css", "scss", "styled-components", "json", "dtcg", "react-native", "swift", "kotlin"].includes(use) ? `@refractkit/${use}` : use);

/**
 * Copies a finished model deeply (sharing kept: what was one object stays one object across the models given the same `seen`) and freezes the copy. The model never holds the
 * caller's objects, so freezing it can't reach the raw theme; an adapter that writes to it throws where it did. Always on: no environment is read.
 */
/** Whether a kind's references print its name, no variable (`keyframes`): such a token takes no variable name, so the clash pass leaves it out. */
/** The `seedKeep` keys of the subsystems' token slots: the key a merge writes into a seed's settings (core names none). */
const seedKeepsOf = (subs: readonly Subsystem[]): string[] => [...new Set(subs.flatMap((x) => Object.values(x.schema as Record<string, unknown>).flatMap((v) => (isPlain(v) && typeof v["seedKeep"] === "string" ? [v["seedKeep"] as string] : []))))];
const namedKind = (subs: readonly Subsystem[]) => (k: string): boolean => subs.some((x) => kindEntry(x, k)?.reference === "name");

export function frozenCopy<T>(value: T, seen: Map<object, unknown> = new Map()): T {
  if (value === null || typeof value !== "object") return value;
  const known = seen.get(value);
  if (known !== undefined) return known as T;
  const out: Record<string, unknown> | unknown[] = Array.isArray(value) ? [] : {};
  seen.set(value, out);
  if (Array.isArray(value)) for (const v of value) (out as unknown[]).push(frozenCopy(v, seen));
  else for (const [k, v] of Object.entries(value)) (out as Record<string, unknown>)[k] = frozenCopy(v, seen);
  return Object.freeze(out) as T;
}

const adaptersStage: StageFn = async (s): Promise<StageTrace["status"]> => {
  if (s.model !== undefined) {
    // the models an adapter is given are copies, frozen; a brand's holds the theme's rules (as resolved for the theme) and its own tokens (Q764)
    const seen = new Map<object, unknown>();
    const theme = s.model;
    // the islands first: the theme's scope entries hold the same frozen island models the adapter is handed for the island's call (Q821)
    s.brandModels = s.brandModels.map((b) => ({ ...b, model: frozenCopy(Object.assign(b.model, { rules: theme.rules }), seen) }));
    s.model = frozenCopy(theme, seen);
    // every model copied (the islands', in the derivation data the brands' and the theme's at each width) reads the values its original does; of the objects copied, a model is the one with `rules` and `tokens`
    for (const [from, copy] of seen as Map<ThemeModel, ThemeModel>) if (from.rules && from.tokens) registerValues(copy, readerOf(from), valuesOf(from));
    s.options.onModel?.(s.model);
  }
  const config = s.config!;
  const theme = s.theme!;
  const found: Message[] = [];
  const files: Record<string, Files> = {};
  const measured: Record<string, { path: string; contents: string | Uint8Array }> = {};
  const floors: Record<string, AdapterFloor> = {};
  const printedBy: Record<string, Printed> = {};
  const order = new Map<Message, number>(); // a message about a token the instance can't print sorts with its instance, not at the top
  // the utility classes an instance prints (ADR 0007 decision 8): worked out once, when an instance asks
  const made = new Set((s.model?.rules ?? []).flatMap((r) => (r.owner.kind === "utility" ? [r.owner.name!] : [])));
  let usedOnce: ReturnType<typeof usedClasses> | undefined;
  const used = (): typeof usedOnce => (s.utilities === undefined || s.options.scan?.text === undefined ? undefined : (usedOnce ??= usedClasses(s.utilities, made, s.options.scan.text(), classesOf(s.merged!))));
  const classReports: ClassReport[] = [];
  /** The utility classes (bare) that have a rule where the scan chose them. */
  let withRule: string[] | undefined;
  /** The rules a CSS instance prints when the scan chooses its utility classes, `noneIn` when it found nothing of the theme (all of them print); undefined: the model's rules. */
  const classRules = (instance: ResolvedInstance): { rules: readonly Rule[]; noneIn?: number } | undefined => {
    if (s.utilities === undefined || instance.tokens !== "used" || skipOf(instance.options).has("utilities")) return undefined;
    const found = used();
    if (found === undefined) return undefined;
    // a scan that found no name of the theme is no scan, as for the tokens
    if (s.options.scan!.files === 0 && !found.found) return { rules: s.model!.rules, noneIn: s.options.scan!.text!().files };
    const keep = s.utilities.keep;
    const names = new Set([...found.names, ...(keep?.names ?? [])]);
    withRule = [...names].map((x) => x.slice(s.utilities!.lead.length)).sort();
    const { stacks } = found;
    s.scanned ??= stacks.length === 0 ? s.model!.rules : [...s.model!.rules.filter((r) => r.owner.kind !== "utility"), ...frozenCopy(s.utilities.rules([...(keep?.stacks ?? []), ...stacks]))];
    return { rules: Object.freeze(s.scanned.filter((r) => r.owner.kind !== "utility" || names.has(r.owner.name!))) };
  };
  // `tokens: "used"` (ADR 0007 decision 8): the tokens something reads, worked out once for every instance that asks, and only when the CLI scanned at least one file
  const reports: TrimReport[] = [];
  // the tokens every css instance trimmed (null: one printed them all): the manifest marks them
  let left: ReadonlySet<string> | null | undefined;
  const trimmed = (keep: ReadonlySet<string>, out: ReadonlySet<string>, rules: readonly Rule[]): ReadonlySet<string> | undefined => {
    const scan = s.options.scan;
    // only a file that reads a variable by name says how the app reads them: one with a class or an import may put the names together in code
    if (!scan?.files || s.model === undefined) return undefined;
    // a token only a utility reads is kept when the instance prints that class (`out`: what it leaves out)
    const model = { ...s.model, rules: rules.filter((r) => r.owner.kind !== "utility" || !ruleSkipped(r, out)) };
    return usedTokens(model, scan.vars, { prefix: config.prefix, namespaces: namespaceTable(s.grammars.subsystems), named: namedKind([...s.grammars.subsystems, CORE_SUBSYSTEM]), brands: s.brandModels.map((b) => b.model), keep });
  };
  await Promise.all(
    config.adapters.map(async (instance, i) => {
      if (!instance.themes.includes(theme.name)) return;
      const at = formatPath(["adapters", i]);
      const use = instance.use;
      // a supplied adapter wins over the not-yet table: whoever passes a scss adapter has one
      const supplied = suppliedBy(s, use);
      if (s.options.instances !== undefined && !s.options.instances.includes(instance.name)) {
        // not run (`--only`): the manifest still lists it, from core's own reading of `exports` and `defaults`; only its `contract` needs a print, so an unrun instance has none (Q961)
        // its options are checked as a run instance's are, before its hooks read them (the hooks' `ctx.options` is typed from the schema): a bad option is said as `config.adapter-option`, and the hooks are not called
        const wrong = isDefined(supplied) && supplied.options !== undefined && optionsProblem(supplied) === undefined ? adapterOptionIssues(supplied, instance, at) : [];
        for (const m of wrong) {
          order.set(m, i);
          found.push(m);
        }
        const newer = isDefined(supplied) ? levelProblem(supplied) : undefined;
        if (newer !== undefined) found.push(msg("adapter.failed", at, ...newer));
        else if (isDefined(supplied) && !wrong.some(isError)) {
          const missed: Error[] = []; // `core.unknown`, caught by the adapter or not
          try {
            const model = !knowsGrowth(supplied) && growing(s.model!, new Set()).length > 0 ? atSmallEnds(s.model!) : s.model!;
            const printed = printedOf(supplied, instance, model, createCore(skipOf(instance.options), supplied.capabilities.cascade, namespaceTable(s.grammars.subsystems), missed, () => catalogueData(s.grammars.subsystems)), unrunCtx(instance, theme, config, model, s.brandModels.map((b) => b.name), firstOf(s, instance, theme, config), printsAtomic(supplied, config)), false, frozenRawOf(s));
            if (missed[0] !== undefined) throw missed[0];
            printedBy[instance.name] = printed;
          } catch (e) {
            const cause: unknown = missed[0] ?? e;
            found.push(msg("adapter.failed", at, `the instance ${instance.name} failed: ${cause instanceof Error ? cause.message : String(cause)}`, fixOf(cause, "check the adapter's exports hook, or report it to the adapter's author")));
          }
        }
        return;
      }
      const notYet = hasOwn(NOT_YET_ADAPTERS, use) ? NOT_YET_ADAPTERS[use]! : undefined;
      if (supplied === undefined && notYet !== undefined) return void found.push(msg("adapter.not-yet", at, `${notYet.feature} is not supported yet (arrives in ${whenOf(notYet)}): the instance ${instance.name} writes nothing`, "remove the instance for now"));
      const values = isBuiltIn(use.replace(/^@refractkit\//, "")) ? instance.options["values"] : undefined;
      if (values === "baked" || (isPlain(values) && "baked" in values)) return void found.push(msg("adapter.not-yet", formatPath(["adapters", i, "values"]), `${NOT_YET_BAKED.feature} is not supported yet (arrives in ${whenOf(NOT_YET_BAKED)}): the instance ${instance.name} writes nothing`, "remove values for now"));
      if (config.root === ":host" && use.replace(/^@refractkit\//, "") === "styled-components") return void found.push(msg("adapter.not-yet", "config.root", `${NOT_YET_STYLED_HOST.feature} is not supported yet (arrives in ${whenOf(NOT_YET_STYLED_HOST)}): the instance ${instance.name} writes nothing`, "use the css or the scss adapter for a shadow root, or remove root"));
      const adapter = supplied;
      if (adapter === undefined) {
        const pkg = packageOf(use);
        return void found.push(
          msg("adapter.not-installed", at, `the adapter ${quote(use)} is not installed (the package is ${pkg}): the instance ${instance.name} writes nothing`, `install ${pkg} (npm install -D ${pkg}), or run refract init --adapter ${use} to add it; remove the instance to build without it`),
        );
      }
      if (!isDefined(adapter)) return void found.push(msg("adapter.failed", at, `the instance ${instance.name} is not made by defineAdapter`, 'wrap the adapter in defineAdapter({ name, capabilities, print }) from "@refractkit/core/adapter"'));
      // only the CSS adapter leaves tokens out: an app on styled components reads them as `vars.…`, which the scan does not see
      let trim: ReadonlySet<string> | undefined;
      const tokens = ((s.written?.adapters ?? [])[i] as { tokens?: unknown } | undefined)?.tokens;
      // the styled output leaves the classes out too: its `GlobalStyle` is in every server response, not in a file a browser caches
      const classes = adapter.name === use && (use === "css" || use === "styled-components") ? classRules(instance) : undefined;
      if (instance.tokens === "used" && use === "css" && adapter.name === "css") {
        const keep = keptBy(instance.keep ?? [], s.model!.tokens.map((t) => t.path));
        keep.unmatched.forEach((e) => found.push(msg("config.tokens-keep-unmatched", formatPath(["adapters", i, "tokens", "keep"]), `the keep entry ${JSON.stringify(e)} of the instance ${instance.name} matches no token`, "fix the path or the glob, or remove it")));
        trim = trimmed(keep.kept, skipOf(instance.options), classes?.rules ?? s.model!.rules);
        if (trim === undefined && s.options.scan === undefined)
          found.push(msg("config.tokens-used-without-scan", formatPath(["adapters", i, "tokens"]), `the instance ${instance.name} prints only the tokens something reads, and this build was given no scan of the content files: every token is printed`, "build with the CLI (it scans content), or pass options.scan, or set tokens: \"all\""));
        // no file reads a variable (with no text to look for classes in, the config stage says it)
        else if (trim === undefined && tokens !== undefined)
          found.push(msg("config.tokens-used-without-scan", formatPath(["adapters", i, "tokens"]), `tokens: ${tokens === "used" ? '"used"' : "{ keep }"} is set on ${instance.name} and no scanned file reads a variable of the theme by name: every token is printed`, "write content: the files that read the variables (the default is the whole project), or remove tokens"));
      }
      const result = await runInstance(s, adapter, instance, theme, config, at, trim, classes?.noneIn === undefined ? classes?.rules : undefined);
      if (classes !== undefined && result.files !== undefined) {
        // a mixin's class has several rules
        const count = (rules: readonly Rule[]): number => new Set(rules.flatMap((r) => r.owner.kind === "utility" ? [r.owner.name] : [])).size;
        const kept = count(classes.rules);
        const total = count(s.scanned ?? s.model!.rules);
        classReports[i] = { instance: instance.name, kept, total, ...(classes.noneIn !== undefined ? { noneIn: classes.noneIn } : { overrides: used()!.families }) };
      }
      if (trim !== undefined && result.files !== undefined) {
        const left = s.model!.tokens.filter((t) => !trim.has(t.path)).map((t) => t.path);
        reports[i] = { instance: instance.name, kept: s.model!.tokens.length - left.length, total: s.model!.tokens.length, tokens: left };
      }
      if (use === "css" && result.files !== undefined) left = trim === undefined || left === null ? null : new Set([...(left ?? s.model!.tokens.map((t) => t.path))].filter((p) => !trim.has(p)));
      for (const m of result.messages) order.set(m, i);
      found.push(...result.messages);
      if (result.files !== undefined) files[instance.name] = result.files;
      if (result.measured !== undefined) measured[instance.name] = result.measured;
      if (result.floor !== undefined) floors[instance.name] = result.floor;
      if (result.printed !== undefined) printedBy[instance.name] = result.printed;
    }),
  );
  if (reports.length > 0 && s.summary !== undefined) s.summary = { ...s.summary, trimmed: reports.filter((r) => r !== undefined) };
  if (classReports.length > 0 && s.summary !== undefined) s.summary = { ...s.summary, classes: classReports.filter((r) => r !== undefined) };
  const facts = s.utilities ?? s.couldList;
  if (facts !== undefined) s.options.scan?.report?.({ ...facts, made, used: used()?.found === true });
  // the runtime the helper modules share: printed once, by the class side's writer, into its folder (ADR 0005 decision 4, Q261). Added before the shared-output check below, so a clash with another instance's file is caught there;
  // an adapter that prints its own `_runtime.js` clashes with it and fails alone. It is listed in no `outputs` (the golden manifest has none). A build with no class side (json, styled-components only) prints none (Q980).
  const classSide = classWriter(config.adapters.flatMap((x) => (printedBy[x.name] === undefined || files[x.name] === undefined ? [] : [printedBy[x.name]!])), config.prefix);
  // a file core writes into the class side's folder; the instance that prints that name itself fails alone
  const modulePaths: string[] = [];
  const shared = (path: string, text: string): void => {
    const mine = files[classSide!.instance.name]!;
    if (hasOwn(mine, path)) {
      const i = config.adapters.indexOf(classSide!.instance);
      const m = msg("config.shared-output", formatPath(["adapters", i]), `the instance ${classSide!.instance.name} prints its own ${path}, the name of a file the build writes for the class side`, "rename the file in the adapter");
      order.set(m, i);
      found.push(m);
      delete files[classSide!.instance.name];
      delete measured[classSide!.instance.name];
      delete printedBy[classSide!.instance.name];
    } else {
      mine[path] = text;
      modulePaths.push(path);
    }
  };
  // the override code goes with the classes: where the scan chose them, the helpers carry a family only when an override of it was found
  const overrides = Object.entries(s.overrides ?? {});
  const chosen = classSide && classReports[config.adapters.indexOf(classSide.instance)]?.overrides;
  const isLeft = ([f]: (typeof overrides)[number]): boolean => chosen !== undefined && !chosen.includes(f);
  const carried = overrides.filter((x) => !isLeft(x)).map(([f]) => f);
  if (classSide !== undefined) shared("_runtime.js", runtimeSource(overrides.length > 0 ? familyProperties(catalogueData(s.grammars.subsystems)) : undefined, overrides.filter(isLeft).map(([, x]) => x), carried.length === 0, chosen && withRule));
  // two instances never write one file (ADR 0010 decision 11, Q936): checked over the whole list as written, in written order. The later of two that meet fails alone; an instance that failed
  // owns nothing, and an instance is checked whole before it owns any of its files. A path that is another's folder meets it too (a file cannot also be a folder).
  const taken: { key: string; target: string; i: number }[] = [];
  config.adapters.forEach((instance, i) => {
    const mine = files[instance.name];
    if (mine === undefined) return;
    const targets = Object.keys(mine).map((p) => folder(instance.subpath, p));
    for (const target of targets) {
      const key = target.toLowerCase();
      const hit = taken.find((t) => t.key === key || key.startsWith(`${t.key}/`) || t.key.startsWith(`${key}/`));
      if (hit === undefined) continue;
      const other = config.adapters[hit.i]!;
      const same = instance.use === other.use;
      const what = hit.key === key ? `both write ${target}` : `${key.startsWith(`${hit.key}/`) ? hit.target : target} is a file of one and the folder of the other (${key.startsWith(`${hit.key}/`) ? target : hit.target})`;
      const m = msg("config.shared-output", formatPath(["adapters", i]), `the instance ${instance.name} and the instance ${other.name} ${what}`, same ? "give the later one a name (or an out of its own)" : "set out on one of them, or change the adapter's file names", { sources: [{ path: formatPath(["adapters", hit.i]) }] });
      order.set(m, i);
      found.push(m);
      delete files[instance.name];
      delete measured[instance.name];
      delete printedBy[instance.name];
      return;
    }
    for (const target of targets) taken.push({ key: target.toLowerCase(), target, i });
  });
  if (config.strategy === "atomic") {
    const whole = config.adapters.filter((a) => printedBy[a.name]?.markup?.classes !== undefined && !printedBy[a.name]!.atomic).map((a) => a.name);
    if (whole.length > 0) emit(s, [msg("adapter.composed", "strategy", `${whole.join(" and ")} ${whole.length > 1 ? "print" : "prints"} each part's whole CSS: ${whole.length > 1 ? "their adapters have" : "its adapter has"} no atomic form`, "nothing: the pages look the same, and only the size differs")]);
  }
  // one class string per part, in every class-based output (ADR 0005 decision 3, Q261): the manifest's `className` is the writer's, so an instance whose `markup` names another class for a part fails alone
  const writer = classWriter(config.adapters.flatMap((a) => (printedBy[a.name] === undefined ? [] : [printedBy[a.name]!])), config.prefix);
  if (writer?.markup?.classes !== undefined) {
    const wrote = writer.markup.classes;
    config.adapters.forEach((instance, i) => {
      const mine = printedBy[instance.name]?.markup?.classes;
      if (mine === undefined || instance === writer.instance) return;
      // beside an atomic writer, an instance that prints composed needs only the part's own class, the first of the string
      const same = (k: string): string => (writer.atomic && !printedBy[instance.name]!.atomic ? wrote[k]!.split(" ")[0]! : wrote[k]!);
      const bad = Object.entries(mine).filter(([k, v]) => wrote[k] !== undefined && same(k) !== v);
      if (bad.length === 0) return;
      const list = bad.slice(0, 3).map(([k, v]) => `${k}: ${JSON.stringify(v)} (not ${JSON.stringify(wrote[k])})`).join("; ") + (bad.length > 3 ? ` and ${bad.length - 3} more` : "");
      const m = msg("adapter.failed", formatPath(["adapters", i]), `the instance ${instance.name} gives other class strings than the instance ${writer.instance.name}, which writes the manifest's: ${list}`, "make both adapters print the strategy's class strings (the shared goldens hold them equal), or drop one of the instances");
      order.set(m, i);
      found.push(m);
      delete files[instance.name];
      delete measured[instance.name];
      delete printedBy[instance.name];
    });
  }
  // the packages the files import (`peers`): an instance that leaves no version of one fails alone
  for (;;) {
    const listed = config.adapters.flatMap((x) => (printedBy[x.name] === undefined ? [] : [printedBy[x.name]!]));
    const { clash } = peersOf(listed);
    if (clash === undefined) break;
    const { name, by: { instance, peers } } = clash;
    const i = config.adapters.indexOf(instance);
    const others = listed.filter((p) => p.instance !== instance && p.peers?.[name] !== undefined && config.adapters.indexOf(p.instance) < i);
    const m = msg("adapter.peer-clash", formatPath(["adapters", i]), `the instance ${instance.name} needs ${name} ${peers![name]}, and no version of it is also in ${clash.range}, which ${others.map((p) => p.instance.name).join(" and ")} ${others.length > 1 ? "need" : "needs"}`, "update one of the adapters, or build them in separate projects", { sources: others.map((p) => ({ path: formatPath(["adapters", config.adapters.indexOf(p.instance)]) })) });
    order.set(m, i);
    found.push(m);
    delete files[instance.name];
    delete measured[instance.name];
    delete printedBy[instance.name];
  }
  // the package writer's input: the module paths in the class side's folder, and every printed instance's export targets
  s.layout = {
    modules: classSide !== undefined && files[classSide.instance.name] !== undefined ? modulePaths : [],
    ...(classSide !== undefined && files[classSide.instance.name] !== undefined && { classSide: classSide.instance.name }),
    exports: Object.fromEntries(config.adapters.flatMap((a) => (printedBy[a.name] === undefined ? [] : [[a.name, { ...printedBy[a.name]!.targets }] as const]))),
  };
  // outputs in the order the instances are written, never in the order they finished
  for (const a of config.adapters) if (files[a.name] !== undefined) s.outputs[a.name] = files[a.name]!;
  const subsystems = [...s.grammars.subsystems, CORE_SUBSYSTEM];
  // the manifest: core's own file, once per theme, whatever instances printed (ADR 0005 decision 1); an instance that printed nothing is not listed
  if (s.model !== undefined) {
    const varies = new Map<string, Record<string, Varied>>();
    const make = (): Record<string, unknown> => manifestOf(s.model!, config, theme, config.adapters.flatMap((a) => (printedBy[a.name] === undefined ? [] : [printedBy[a.name]!])), (k) => subsystems.some((x) => kindEntry(x, k)?.reference === "name"), s.merged, varies, namespaceTable(s.grammars.subsystems), s.brandModels, left ?? null, s.overrides, s.mixinPaths);
    let manifest = make();
    // the index and component modules, beside `_runtime.js` in the class side's folder (ADR 0005 decision 4, plan M1.T6.S12). An instance that prints one of those names itself fails alone, and then the manifest is made again, so it lists no instance that is not printed
    if (classSide !== undefined && files[classSide.instance.name] !== undefined) {
      const modules = modulesOf(manifest, varies, carried);
      for (const path of Object.keys(modules)) if (files[classSide.instance.name] !== undefined) shared(path, modules[path]!);
      if (files[classSide.instance.name] === undefined) {
        delete s.outputs[classSide.instance.name];
        manifest = make();
      }
    }
    // the size report (ADR 0007 decision 9): the printed CSS by file, layer and component, the tokens layer, goal 6's facts (rules and raw bytes only: deterministic); the compressed sizes of each main sheet go to `summary.css` for the CLI line
    const sized = sizeReport(s.outputs, s.scanned === undefined ? s.model : { ...s.model, rules: s.scanned }, s.summary, { ...(s.options.gzipSize !== undefined && { gzip: s.options.gzipSize }), ...(s.options.brotliSize !== undefined && { brotli: s.options.brotliSize }) });
    const size = sized?.report;
    // what the class strings cost, from the ones the manifest lists: only `atomic` has atoms to count
    const limit = config.budget?.classAtoms;
    const classes = writer?.atomic ? writer.markup?.classes : undefined;
    const strings = classes === undefined ? undefined : measureClasses(classes, limit);
    if (strings !== undefined && s.summary !== undefined) s.summary = { ...s.summary, classStrings: strings.report };
    if (sized !== undefined && s.summary !== undefined) s.summary = { ...s.summary, css: sized.css };
    if (limit !== undefined) {
      if (strings === undefined) emit(s, [msg("build.budget-unused", "config.budget.classAtoms", `nothing to count: budget.classAtoms counts the shared classes of strategy: "atomic", and ${config.strategy === "atomic" ? "no adapter of this build prints them" : 'this build is "composed"'}`, config.strategy === "atomic" ? "add the css or scss adapter, or remove budget.classAtoms" : 'set strategy: "atomic", or remove budget.classAtoms')]);
      else if (strings.over.length > 0) {
        const o = classAtomsOver(strings.over, limit, config.budget?.strict === true);
        emit(s, [msg("build.budget", "config.budget.classAtoms", o.problem, o.fix)]);
      }
    }
    const budget = config.budget?.css;
    if (budget !== undefined) {
      // a model-only build (no adapter written, ADR 0001 decision 12) has nothing to measure and says nothing
      if (sized === undefined) {
        if (config.adapters.length > 0 && config.adapters.every((a) => a.use !== "css")) emit(s, [msg("build.budget", "config.budget.css", "no CSS output to measure: budget.css counts the CSS adapter's theme.css and component files (SCSS is not measured yet)", "add a css adapter, or remove budget.css")]);
      } else emit(s, budgetOver(sized.report, sized.rank, budget, config.budget?.strict === true).map((o) => msg("build.budget", "config.budget.css", o.problem, o.fix)));
    }
    s.files = { "manifest.json": `${JSON.stringify(manifest, null, 2)}\n`, "diagnostics.json": `${JSON.stringify(diagnosticsOf(s.model, manifest["components"] as Record<string, unknown>, manifest["elements"] as Record<string, unknown>, size, strings?.report), null, 2)}\n` };
  }
  // the derivations module's size (Q823): the first instance (in written order) that printed a file marked `role: "derivations"`; the gzip size comes from `options.gzipSize` (the CLI's gzip -9) and nowhere else
  const first = config.adapters.find((a) => measured[a.name] !== undefined);
  if (first !== undefined && s.summary !== undefined) {
    const m = measured[first.name]!;
    const bytes = typeof m.contents === "string" ? new TextEncoder().encode(m.contents) : m.contents;
    // gzip only when the caller says how (the CLI: gzip -9); a throwing or non-number gzipSize is reported and the build goes on without it (Q827)
    let gzip: number | undefined;
    if (s.options.gzipSize !== undefined)
      try {
        const n: unknown = s.options.gzipSize(bytes);
        if (typeof n === "number" && Number.isFinite(n)) gzip = n;
        else emit(s, [msg("build.gzip-size-failed", "options.gzipSize", `gzipSize returned ${typeof n === "number" ? String(n) : JSON.stringify(n)}, not a finite number: summary.derivations has no gzip`, "return the gzip size in bytes")]);
      } catch (e) {
        emit(s, [msg("build.gzip-size-failed", "options.gzipSize", `gzipSize threw: ${e instanceof Error ? e.message : String(e)}: summary.derivations has no gzip`, "return the gzip size in bytes")]);
      }
    s.summary = { ...s.summary, derivations: { file: `${first.name}/${m.path}`, raw: bytes.length, ...(gzip !== undefined && { gzip }) } };
  }
  // the floor (ADR 0010 decision 1, Q1010): the maximum per browser over the instances that printed files and state one, in written order
  if (s.summary !== undefined) {
    const floor = mergeFloors(config.adapters.flatMap((a) => (files[a.name] !== undefined && floors[a.name] !== undefined ? [floors[a.name]!] : [])));
    if (floor !== undefined) s.summary = { ...s.summary, floor };
  }
  // the messages of the instances, in the order the instances are written
  emit(s, found.sort((a, b) => (order.get(a) ?? adapterIndex(a.path)) - (order.get(b) ?? adapterIndex(b.path))), "adapters");
  return "ran";
};
const isDefined = (x: unknown): x is Adapter => isPlain(x) && (x as Record<symbol, unknown>)[ADAPTER] === true;

/** The kinds an instance accepts as gaps (`skip: ["gradient"]`): a list of kind names; anything else is ignored here (the config's own check reports it). */
const skipOf = (options: Readonly<Dict>): Set<string> => new Set(Array.isArray(options["skip"]) ? (options["skip"] as unknown[]).filter((k): k is string => typeof k === "string") : []);
const joinPath = (base: string, p: string): string => (p === "" ? base : p.startsWith("[") ? `${base}${p}` : `${base}.${p}`);
/** Folders and paths joined as the CLI writes them: `/` separators, no empty or `.` segment (`./refract` and `o` give `refract/o`). */
const folder = (...parts: (string | undefined)[]): string => parts.flatMap((p) => (p ?? "").split("/")).filter((p) => p !== "" && p !== ".").join("/");

/** A file path as the build keeps it: `/` separators with repeated ones collapsed; undefined when it is empty, absolute, holds `\\`, a drive letter, a `.` or `..` segment or ends in `/`. */
export function normalPath(path: string): string | undefined {
  if (path === "" || path.includes("\\") || path.startsWith("/") || /^[A-Za-z]:/.test(path) || path.endsWith("/")) return undefined;
  const parts = path.split("/").filter((p) => p !== "");
  return parts.some((p) => p === "." || p === "..") ? undefined : parts.join("/");
}

/** The check on a marked object: the mark alone is no proof (a forged or half-made one fails its instance, not the build). */
const shapeProblem = (a: Adapter): string | undefined => {
  const c = a.capabilities as Adapter["capabilities"] | undefined;
  if (typeof a.print !== "function") return "it has no print";
  if (c === undefined || !Array.isArray(c.kinds) || !["tokens", "layers", "resolve"].includes(c.cascade)) return "its capabilities lack kinds or cascade";
  if (!(Number.isInteger(a.api ?? 1) && (a.api ?? 1) > 0)) return "its api is not a whole number from 1";
  return undefined;
};
/** An adapter of a contract level this core does not know: the problem and the fix. */
const levelProblem = (a: Adapter): [string, string] | undefined => ((a.api ?? 1) > API ? [`the adapter ${a.name} is written for level ${a.api} of the adapter contract, and this @refractkit/core gives level ${API}`, "update @refractkit/core"] : undefined);
const REPORT_LEVELS = ["error", "warning", "note"];

/** What is wrong with an adapter's `options`, if anything: it must be an object schema made with `@refractkit/core/options`. The adapter's author's mistake, not the user's. */
const optionsProblem = (a: Adapter): string | undefined => {
  const o = a.options as { tag?: unknown; check?: unknown } | undefined;
  if (o === undefined) return undefined;
  if (o === null || typeof o !== "object" || typeof o.check !== "function") return "its `options` is not a schema made with obj() from @refractkit/core/options";
  if (o.tag !== "obj") return "its `options` is not an object schema: write obj({ … }) from @refractkit/core/options as the root";
  return undefined;
};

/**
 * An instance's options against the adapter's own schema. `skip` is core's own key (checked by the skip rules below), so the schema never sees it. A key the schema doesn't have, at the top of the options, is
 * `config.adapter-option` as for a built-in, with the nearest option named; anything else keeps the shape messages.
 */
function adapterOptionIssues(adapter: Adapter, instance: ResolvedInstance, at: string): Message[] {
  const { skip: _skip, ...own } = instance.options as Dict;
  const schema = adapter.options!;
  const keys = schema.tag === "obj" ? Object.keys(schema.props) : [];
  return checkShape(schema, own).map((m) => {
    const key = m.path;
    const top = (m.code === "shape.unknown-key" || m.code === "shape.near-key") && key !== "" ? topKey(key, own) : undefined;
    if (top === undefined) return { ...m, path: joinPath(at, m.path) };
    const near = nearest(top, keys);
    return msg("config.adapter-option", joinPath(at, key), `${adapter.name} takes no option "${top}"`, near !== undefined ? `did you mean "${near}"? its options are ${keys.join(", ")}` : keys.length > 0 ? `its options are ${keys.join(", ")}` : `${adapter.name} takes no options of its own`);
  });
}
/** The key a formatted path (`header`, `["head.er"]`) names when it is one top-level key of the options; else undefined. */
const topKey = (path: string, own: Dict): string | undefined => {
  if (hasOwn(own, path)) return path;
  const q = /^\[(".*")\]$/.exec(path);
  if (q === null) return undefined;
  try {
    const k: unknown = JSON.parse(q[1]!);
    return typeof k === "string" && hasOwn(own, k) ? k : undefined;
  } catch {
    return undefined;
  }
};

/** `ctx.first`: the first instance of its adapter, or, for an adapter of a family, the first of the family that builds this theme (an instance `--only` leaves out counts). The folder keeps `instance.first`. */
function firstOf(s: State, instance: ResolvedInstance, theme: ResolvedTheme, config: ResolvedConfig): boolean {
  const family = (x: ResolvedInstance): string | undefined => (suppliedBy(s, x.use) as Adapter | undefined)?.capabilities?.family;
  const mine = family(instance);
  return mine === undefined ? instance.first : pageFirst(config.adapters.filter((x) => x.themes.includes(theme.name) && family(x) === mine), config.prefix, (x) => x) === instance;
}

/**
 * One adapter instance, end to end: its options against its schema, the capability and unknowable-value checks over the theme and every brand (a gap fails the instance alone, every one
 * reported with its path; a brand reports only what the theme did not), then `print` once per layer (the theme, then each brand with `ctx.brand`). An error from the checks, from `ctx.report` or from a throw
 * leaves the instance with no files (C4); a warning does not. A file's path is the adapter's own: core adds no folder for a brand, and a path printed twice across the calls fails the instance.
 */
async function runInstance(s: State, adapter: Adapter, instance: ResolvedInstance, theme: ResolvedTheme, config: ResolvedConfig, at: string, trim?: ReadonlySet<string>, shown?: readonly Rule[]): Promise<{ messages: Message[]; files?: Files; measured?: { path: string; contents: string | Uint8Array }; printed?: Printed; floor?: AdapterFloor }> {
  const messages: Message[] = [];
  const failed = (): boolean => messages.some(isError);
  const fail = (problem: string, fix: string): { messages: Message[] } => (messages.push(msg("adapter.failed", at, problem, fix)), { messages });
  const missed: Error[] = []; // what `core.unknown` was called for, over every core this instance is handed
  try {
    const bad = shapeProblem(adapter);
    if (bad !== undefined) return fail(`the instance ${instance.name} holds an adapter that was not made by defineAdapter (${bad})`, 'make it with defineAdapter({ name, capabilities, print }) from "@refractkit/core/adapter"');
    const caps = adapter.capabilities;
    const newer = levelProblem(adapter);
    if (newer !== undefined) return fail(...newer);
    for (const [k, v] of Object.entries(caps) as [string, unknown][])
      if (TIER_2.includes(k)) {
        const names = k === "conditions" || k === "strategies";
        if (v !== undefined && k !== "family" && !(names ? Array.isArray(v) && v.every((x) => typeof x === "string") : typeof v === "boolean")) return fail(`${adapter.name}'s capability ${k} is not ${names ? "a list of names" : "true or false"}`, "update the adapter");
      } else if (k !== "kinds" && k !== "cascade") {
        const near = nearest(k, ["kinds", "cascade", ...TIER_2]);
        messages.push(msg("adapter.unknown-capability", at, `the adapter ${adapter.name} states capabilities.${k}, which this @refractkit/core does not know and does not read`, near !== undefined ? `did you mean ${JSON.stringify(near)}?` : "update @refractkit/core, or remove it from the adapter"));
      }
    const wrongOptions = optionsProblem(adapter);
    if (wrongOptions !== undefined) return fail(`the adapter ${adapter.name} cannot check the options of the instance ${instance.name}: ${wrongOptions}`, "this is a mistake in the adapter, not in your config: report it to the adapter's author");
    if (adapter.options !== undefined) for (const m of adapterOptionIssues(adapter, instance, at)) messages.push(m);
    const skip = skipOf(instance.options);
    for (const k of skip) if (caps.kinds.includes(k)) messages.push(msg("adapter.skip-supported", at, `the instance ${instance.name} skips ${k}, which the adapter prints: its ${k} tokens are left out and anything that references them dangles`, `remove ${k} from skip, or leave it if the gap is intended`));
    // a skip entry is a token kind, a condition kind or a feature (ADR 0010 decision 10): anything else is a typo, said with the nearest name
    const known = [...new Set<string>([...FIRST_PARTY_KINDS, ...caps.kinds, ...s.model!.tokens.map((t) => t.kind), ...CONDITION_KINDS, "pseudoElements", "utilities", "instanceParts", "rules"])];
    for (const k of skip)
      if (!known.includes(k)) {
        const near = nearest(k, known);
        messages.push(msg("adapter.skip-unknown", joinPath(at, "skip"), `the instance ${instance.name} skips ${JSON.stringify(k)}, which is no token kind, condition kind or feature`, near !== undefined ? `did you mean ${JSON.stringify(near)}? the names are ${known.join(", ")}` : `the names are ${known.join(", ")}`));
      }
    if (failed()) return { messages };
    const layers = [{ model: s.model!, brand: undefined as string | undefined }, ...s.brandModels.map((b) => ({ model: b.model, brand: b.name }))];
    // the rules that `skip` leaves out are not in the adapter's view of the model (as `values()` leaves out the token kinds); the view keeps the registered values of the model it copies
    const views = new Map<readonly Rule[], ThemeModel>();
    // an adapter that prints no utilities (`capabilities.utilities: false`) gets no utility rules, with one warning; the brands share the theme's rules, so its count is the whole (interface doc: absent means printed)
    const out0 = caps.utilities === false ? new Set([...skip, "utilities"]) : skip;
    const dropped = skip.has("utilities") ? 0 : s.model!.rules.filter((r) => r.owner.kind === "utility").length;
    if (out0 !== skip && dropped > 0) messages.push(msg("build.not-yet", at, `utilities are built but ${adapter.name} doesn't print them yet: the instance ${instance.name} leaves out the theme's ${dropped} utility rule${dropped === 1 ? "" : "s"}`, 'list "utilities" in the instance\'s skip to accept it, or remove utilities until then'));
    // a level-1 adapter does not know a size that grows with the width: it gets the small end, or nothing where a page needs both (ADR 0010 decision 10)
    const grown = knowsGrowth(adapter) ? [] : [...new Set(layers.flatMap((l) => growing(l.model, skip)))];
    if (grown.length > 0) {
      const which = `${grown.slice(0, 3).join(", ")}${grown.length > 3 ? ` and ${grown.length - 3} more` : ""} ${grown.length > 1 ? "grow" : "grows"} with the window or a container`;
      const page = caps.cascade === "layers"; // a page needs both ends, so nothing prints
      messages.push({
        ...msg(
          page ? "adapter.capability" : "adapter.level",
          at,
          `${which}, which takes level 2 of the adapter contract, and the adapter ${adapter.name} is written for level ${adapter.api ?? 1}: it ${page ? "prints nothing" : "gets the small end"} (the instance ${instance.name})`,
          `update the adapter (its author states api: 2 once it prints both ends)${page ? ", or list length in the instance's skip to leave every length token out" : ""}`,
        ),
        sources: grown.map((path) => ({ path })),
      });
    }
    const copies = new Map<object, unknown>();
    // one answer for the instance: an island that does not grow is copied with the theme that holds it
    const lowers = !knowsGrowth(adapter) && layers.some((l) => growing(l.model, new Set()).length > 0);
    const viewOf = (m: ThemeModel): ThemeModel => {
      const view = shownOf(m);
      return lowers ? atSmallEnds(view, copies) : view;
    };
    const shownOf = (m: ThemeModel): ThemeModel => {
      if (trim === undefined && shown === undefined && !m.rules.some((r) => ruleSkipped(r, out0))) return m;
      const cached = views.get(m.rules);
      if (cached !== undefined && cached.tokens === m.tokens) return cached;
      const view = Object.freeze({ ...m, rules: Object.freeze((shown ?? m.rules).filter((r) => !ruleSkipped(r, out0))), ...(trim !== undefined && { context: Object.freeze({ ...m.context, tokens: trim }) }) }) as ThemeModel;
      registerValues(view, readerOf(m), valuesOf(m));
      views.set(m.rules, view);
      return view;
    };
    const left = [...s.model!.tokens.filter((t) => skip.has(t.kind)).map((t) => t.source ?? t.path), ...s.model!.rules.filter((r) => ruleSkipped(r, skip)).map((r) => r.source)];
    if (left.length > 0) {
      const tokens = s.model!.tokens.filter((t) => skip.has(t.kind)).length;
      const rules = s.model!.rules.filter((r) => ruleSkipped(r, skip)).length;
      messages.push({ ...msg("adapter.skipped", at, `the instance ${instance.name} leaves out what its skip names: ${[tokens > 0 ? `${tokens} token${tokens === 1 ? "" : "s"}` : "", rules > 0 ? `${rules} rule${rules === 1 ? "" : "s"}` : ""].filter(Boolean).join(" and ")} (${[...skip].join(", ")})`, "nothing to do: it is the gap skip accepts; remove an entry to print it"), sources: [...new Set(left)].map((path) => ({ path })) });
    }
    const themeGaps = new Set<string>();
    for (const l of layers)
      for (const g of gapsOf(l.model, caps, out0, (p) => (l.brand === undefined ? p : `brands.${l.brand}.${p}`))) {
        if (l.brand === undefined) themeGaps.add(`${g.kind}|${g.path}`);
        else if (themeGaps.has(`${g.kind}|${g.path.replace(`brands.${l.brand}.`, "")}`)) continue; // the brand inherits the theme's token: said once, at the theme
        const m = msg(g.kind === "capability" ? "adapter.capability" : "adapter.unknowable", g.path, `${g.problem} (the instance ${instance.name})`, g.fix);
        messages.push(g.kind === "unknowable" && s.rules.strict ? { ...m, level: "error" } : m);
      }
    if (failed()) return { messages };
    const out: Files = {};
    let measured: { path: string; contents: string | Uint8Array } | undefined;
    let last: PrintContext | undefined;
    const prefix = adapter.name + ".";
    const frozenRaw = frozenRawOf(s);
    // the layers an adapter reads what a child wrote from (Q1126, Q1131-Q1133): the theme's own layer as its file wrote it (no `format` the build added), and the layers of the scoped `themes` children it builds, in config order, each frozen once
    if (s.frozenLayers === undefined) {
      const layer = (written: unknown): { own: Record<string, unknown>; extends?: string | true } | undefined => {
        if (!isPlain(written)) return undefined;
        const { extends: parent, ...mine } = written;
        return { own: mine, ...(typeof parent === "string" ? { extends: parent } : parent !== undefined && { extends: true as const }) };
      };
      const mine = s.layers !== undefined && s.layers.length > 1 ? layer(s.input) : undefined;
      const selectors = selectorsOf(s);
      const kids = s.brands.flatMap((b) => {
        const l = b.entry === undefined ? undefined : layer(b.entry.raw);
        return b.entry === undefined || l === undefined ? [] : [{ at: b.entry.index, name: b.name, child: { ...l, route: b.route, ...(selectors[b.name] !== undefined && { selector: selectors[b.name] }) } }];
      }).sort((a, b) => a.at - b.at);
      s.frozenLayers = frozenCopy({ ...mine, ...(kids.length > 0 && { children: Object.fromEntries(kids.map((k) => [k.name, k.child])) }) }) as NonNullable<PrintContext["layers"]>; // one deep copy, frozen, once per build
    }
    const frozenLayers = s.frozenLayers;
    // the brands print first and the theme last, with `ctx.brands` (Q758); the gap checks above went theme first
    for (const l of [...layers.slice(1), layers[0]!]) {
      const under = (p: string): string => (l.brand === undefined || p.startsWith(`brands.${l.brand}`) ? p : p === "" ? `brands.${l.brand}` : `brands.${l.brand}.${p}`);
      const ctx = {
        out: folder(theme.out ?? config.out, instance.subpath),
        options: instance.options,
        minify: instance.minify,
        ...(instance.banner !== undefined && { banner: instance.banner }),
        prefix: config.prefix,
        ...(printsAtomic(adapter, config) && { strategy: "atomic" as const }),
        root: config.root,
        name: instance.name,
        subpath: instance.subpath,
        first: firstOf(s, instance, theme, config),
        ...(frozenRaw !== undefined && { raw: frozenRaw }),
        ...(Object.keys(frozenLayers).length > 0 && { layers: frozenLayers }),
        rootSize: l.model.context.rootSize,
        theme: theme.name,
        ...(l.brand !== undefined && { brand: l.brand }),
        ...(l.brand === undefined && s.brandModels.length > 0 && { brands: s.brandModels.map((b) => b.name) }),
        report: (r: { code: string; path: string; level?: string; problem: string; fix?: string; sources?: readonly { path: string }[] }): void => {
          if (!(r.code in CODES) && !r.code.startsWith(prefix)) throw new Error(`ctx.report was given the code ${JSON.stringify(r.code)}: use a registered code or one in the adapter's namespace (${prefix}<name>)`);
          // no level given: the declared one (core's registry wins, as in the config check); a code nobody declares has none to take. That an adapter declares what it reports is the conformance suite's check.
          const given = r.level ?? ({ ...adapter.codes, ...CODES } as Record<string, { level: string } | undefined>)[r.code]?.level;
          if (given === undefined) throw new Error(`ctx.report was given no level for ${r.code}, which ${adapter.name} does not declare: add it to the adapter's codes, or give a level`);
          if (!REPORT_LEVELS.includes(given)) throw new Error(`ctx.report was given the level ${JSON.stringify(given)}: use error, warning or note`);
          // a name clash in the adapter's own spelling fails the instance whatever level it was given (Q757)
          const level = (r.code === "name.clash" ? "error" : given) as Message["level"];
          messages.push({ code: r.code, level, path: under(r.path), problem: r.problem, ...(r.fix !== undefined && { fix: r.fix }), ...(r.sources !== undefined && { sources: r.sources.map((x) => ({ path: under(x.path) })) }) });
        },
      };
      last = ctx as unknown as PrintContext;
      const printed: readonly File[] | undefined = await adapter.print(viewOf(l.model) as never, createCore(skip, caps.cascade, namespaceTable(s.grammars.subsystems), missed, () => catalogueData(s.grammars.subsystems)), ctx);
      if (!Array.isArray(printed)) return fail(`the instance ${instance.name} returned ${printed === undefined ? "nothing" : "something that is not a list of files"}`, "return [{ path, contents }] from print()");
      for (const f of printed) {
        const shown = isPlain(f) ? f.path : f;
        const name = isPlain(f) && typeof f.path === "string" ? normalPath(f.path) : undefined;
        if (name === undefined) return fail(`the instance ${instance.name} printed a file with no usable path (${JSON.stringify(shown)})`, "give each file a relative path of `/`-separated names, with no `..`, `.`, `\\` or drive letter");
        if (typeof f.contents !== "string" && !(f.contents instanceof Uint8Array)) return fail(`the instance ${instance.name} printed ${name} with contents that are not text or bytes`, "contents must be a string or Uint8Array");
        if (hasOwn(out, name)) return fail(`the instance ${instance.name} printed ${name} twice${l.brand === undefined ? "" : ` (the call for brand ${l.brand} repeats a path)`}`, "give each file its own path: a brand's files go under their own name");
        out[name] = f.contents as string | Uint8Array;
        if (f.role === "derivations" && measured === undefined) measured = { path: name, contents: f.contents };
      }
    }
    if (missed[0] !== undefined) throw missed[0];
    // one instance's files must also coexist on a disk: two names that differ in case only, or a file that is another's folder
    const keys = new Map<string, string>();
    for (const n of Object.keys(out)) if (!keys.has(n.toLowerCase())) keys.set(n.toLowerCase(), n);
    for (const n of Object.keys(out)) {
      const low = n.toLowerCase();
      if (keys.get(low) !== n) return fail(`the instance ${instance.name} printed ${keys.get(low)} and ${n}, which are one file on a disk that ignores case`, "give each file a name that differs by more than case");
      for (let at_ = low.indexOf("/"); at_ >= 0; at_ = low.indexOf("/", at_ + 1))
        if (keys.has(low.slice(0, at_))) return fail(`the instance ${instance.name} printed ${keys.get(low.slice(0, at_))} as a file and ${n} inside it as a folder`, "give the file and the folder different names");
    }
    if (failed()) return { messages };
    // what the manifest lists of the instance (ADR 0005 decision 2): the subpaths it adds, its option defaults and its own contract; the theme's call is the last
    const info = printedOf(adapter, instance, viewOf(s.model!), createCore(skip, caps.cascade, namespaceTable(s.grammars.subsystems), missed, () => catalogueData(s.grammars.subsystems)), last!, true, frozenRaw);
    // the floor is a report: an adapter whose floor() throws or returns nonsense loses its line, not its files
    let floor: AdapterFloor | undefined;
    try {
      floor = adapter.floor?.(out);
      const bad = floor === undefined ? undefined : floorProblem(floor);
      if (bad !== undefined) {
        messages.push(msg("build.floor-failed", at, `the instance ${instance.name}: ${bad}: the build summary has no floor for it`, "return the floor from the adapter's floor(files), or remove the hook"));
        floor = undefined;
      }
    } catch (e) {
      messages.push(msg("build.floor-failed", at, `the instance ${instance.name}'s floor() threw: ${e instanceof Error ? e.message : String(e)}: the build summary has no floor for it`, "fix the adapter's floor(files), or remove the hook"));
    }
    if (missed[0] !== undefined) throw missed[0];
    return { messages, files: out, printed: info, ...(floor !== undefined && { floor }), ...(measured !== undefined && { measured }) };
  } catch (e) {
    // an adapter that caught `core.unknown` and failed later is still said to have met the member
    const cause: unknown = missed[0] ?? e;
    return fail(`the instance ${instance.name} failed: ${cause instanceof Error ? cause.message : String(cause)}`, fixOf(cause, "check the instance's options, or report it to the adapter's author"));
  }
}
/** A `markup` result the manifest can list: strings, each class for a part the model has, each scope file a `./` subpath of an island the model has. Throws (the instance fails) otherwise. */
function checkMarkup(m: unknown, model: ThemeModel): void {
  const bad = (what: string): never => {
    throw new Error(`markup ${what}`);
  };
  if (!isPlain(m)) return bad("is not an object: return { classes?, scopes? }");
  const parts = new Set(model.rules.filter((r) => r.owner.kind === "part").map((r) => `${r.owner.path.slice("components.".length)}.${r.part ?? "root"}`));
  const islands = new Set((model.scopes ?? []).map((x) => x.name));
  const classes = m["classes"];
  const scopes = m["scopes"];
  if (classes !== undefined && !isPlain(classes)) bad("classes is not an object of part to class string");
  for (const [k, v] of Object.entries((classes ?? {}) as Record<string, unknown>)) {
    if (typeof v !== "string") bad(`classes.${k} is not a string`);
    if (!parts.has(k)) bad(`classes names the part ${JSON.stringify(k)}, which the theme does not have (parts: ${[...parts].join(", ")})`);
  }
  if (scopes !== undefined && !isPlain(scopes)) bad("scopes is not an object of island to subpath");
  for (const [k, v] of Object.entries((scopes ?? {}) as Record<string, unknown>)) {
    if (typeof v !== "string" || !v.startsWith("./")) bad(`scopes.${k} is not a "./…" subpath`);
    if (!islands.has(k)) bad(`scopes names the island ${JSON.stringify(k)}, which the theme does not have`);
  }
}
/** npm's form of a package name, with or without a scope. */
const PACKAGE_NAME = /^(@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/;
/** The fix an error carries (`core.unknown`, a wrong `peers`), else `otherwise`: a message has one fix. */
const fixOf = (e: unknown, otherwise: string): string => {
  const fix = (e as { fix?: unknown } | null | undefined)?.fix;
  return typeof fix === "string" ? fix : otherwise;
};
/** What the manifest lists of one instance: its subpaths (`.` or `./…`, main first), its option defaults, and with `withContract` its own contract (a print-time hook: an instance that did not run has none). A bad subpath throws. */
function printedOf(adapter: Adapter, instance: ResolvedInstance, model: ThemeModel, core: ReturnType<typeof createCore>, ctx: PrintContext, withContract: boolean, raw: PrintContext["raw"]): Printed {
  const targets = adapter.exports === undefined ? {} : adapter.exports(model as never, core as never, ctx);
  const exported = Object.keys(targets);
  const bad = exported.find((k) => k !== "." && !k.startsWith("./"));
  if (bad !== undefined) throw new Error(`exports lists ${JSON.stringify(bad)}: a subpath is "." or starts with "./"`);
  const contract = withContract && adapter.contract !== undefined ? adapter.contract(model as never, core as never, ctx) : undefined;
  const markup = adapter.markup?.(model as never, core as never, ctx);
  if (markup !== undefined) checkMarkup(markup, model);
  const own = typeof adapter.peers === "function" ? adapter.peers(instance.options) : adapter.peers;
  const named = raw === undefined ? undefined : adapter.themePeers?.(raw);
  const wrong = (problem: string): never => {
    throw Object.assign(new Error(problem), { fix: "this is a mistake in the adapter, not in your config: its author fixes its peers" });
  };
  if (own !== undefined && !isPlain(own)) wrong("peers is not an object of package name to version range");
  if (named !== undefined && !isPlain(named)) wrong("themePeers gives no object of package name to version range");
  const peers = named === undefined ? own : { ...named, ...own };
  for (const [k, r] of Object.entries(peers ?? {})) {
    if (k.length > 214 || !PACKAGE_NAME.test(k)) wrong(`peers names ${JSON.stringify(k)}, which is not an npm package name`);
    if (typeof r === "string" && spansOf(r)?.length) continue;
    const problem = `the range ${JSON.stringify(r)}: write one as ^18.2.0, ~1.4.0, ">=18 <20", 18.x or "^18.0.0 || ^19.0.0" (no prerelease, tag or workspace:)`;
    if (own === undefined || !hasOwn(own, k)) throw Object.assign(new Error(`the theme gives ${k} ${problem}`), { fix: "change it in the preset's library" });
    wrong(`peers gives ${k} ${problem}`);
  }
  return { instance, adapter: adapter.name, exports: exported, targets, defaults: adapter.defaults ?? {}, ...(contract !== undefined && { contract }), ...(markup !== undefined && { markup }), ...(peers !== undefined && { peers }), ...(adapter.capabilities.family !== undefined && { family: adapter.capabilities.family }), ...(ctx.strategy === "atomic" && { atomic: true as const }) };
}
/** The raw theme for adapters, frozen once per build and shared by every instance and call (Q1122). */
const frozenRawOf = (s: State): State["frozenAuthored"] => {
  const authored = s.authored ?? s.merged;
  return (s.frozenAuthored ??= authored && frozenCopy(authored));
};
/** The print context of an instance that does not print (`--only`), for `exports` alone: no report, no brand. */
/** Whether the instance prints the config's `atomic`: its adapter lists it. */
const printsAtomic = (adapter: Adapter, config: ResolvedConfig): boolean => config.strategy === "atomic" && adapter.capabilities.strategies?.includes("atomic") === true;
const unrunCtx = (instance: ResolvedInstance, theme: ResolvedTheme, config: ResolvedConfig, model: ThemeModel, brands: readonly string[], first: boolean, atomic: boolean): PrintContext => ({
  out: folder(theme.out ?? config.out, instance.subpath),
  options: instance.options,
  minify: instance.minify,
  ...(instance.banner !== undefined && { banner: instance.banner }),
  prefix: config.prefix,
  ...(atomic && { strategy: "atomic" as const }),
  root: config.root,
  name: instance.name,
  subpath: instance.subpath,
  first,
  rootSize: model.context.rootSize,
  theme: theme.name,
  ...(brands.length > 0 && { brands }),
  report: () => undefined,
});
const adapterIndex = (path: string): number => {
  const m = /^adapters\[(\d+)\]/.exec(path);
  return m ? Number(m[1]) : -1;
};

export const STAGE_NAMES = ["config", "shape", "merge", "implied", "context", "tokens", "apply", "rules", "references", "literals", "values", "adapters"] as const;
export type StageName = (typeof STAGE_NAMES)[number];

const stagesFor = (grammarOf: (s: State) => { full: AnyNode; partial: AnyNode }): Stage[] => [
  { name: "config", gate: "config", run: configStage },
  { name: "shape", gate: "shape", run: shapeStage(grammarOf) },
  { name: "merge", gate: "merge", run: mergeStage },
  { name: "implied", gate: "model", run: impliedStage },
  { name: "context", gate: "model", run: contextStage },
  { name: "tokens", gate: "model", run: tokensStage },
  { name: "apply", gate: "model", run: applyStage },
  { name: "rules", gate: "model", run: rulesStage },
  { name: "references", gate: "model", run: referencesStage },
  { name: "literals", gate: "model", run: literalsStage },
  { name: "values", gate: "model", run: valuesStage },
  { name: "adapters", gate: "adapters", run: adaptersStage },
];

/**
 * Each theme message names the layer that wrote its path (the last layer that holds it; a merge message already names its layer) and gets the line and column that layer's
 * positions give it. The own layer's file is the run's `file`; a parent's is its path when it is a file, and none when it is a package or an inline object.
 */
function positioned(s: State, messages: Message[]): Message[] {
  const layers = s.layers;
  // the run stopped before the merge (a shape error, a config error): every message is the theme's own
  if (layers === undefined || layers.length === 0) {
    const locate = s.options.locate;
    if (locate === undefined) return messages;
    return orderByPosition(messages.map((m) => (s.outside.config.has(messageKey(m)) || s.outside.adapters.has(messageKey(m)) ? m : placeMessage(m, locate, s.options.file))));
  }
  const top = layers.length - 1;
  const out = messages.map((m0) => {
    if (s.outside.config.has(messageKey(m0)) || s.outside.adapters.has(messageKey(m0))) return m0;
    let w = top;
    if (layers.length > 1) {
      const named = m0.theme === undefined || m0.theme === s.label ? -1 : layers.findIndex((l, i) => i < top && l.label === m0.theme);
      w = named >= 0 ? named : writerLayer(layers.map((l) => l.theme), m0.path);
    }
    const layer = layers[w]!;
    let m: Message = w === top ? m0 : { ...m0, theme: layer.label };
    if (w !== top) {
      const { file: _drop, ...rest } = m;
      m = layer.kind === "file" ? { ...rest, file: layer.label } : rest;
    }
    const file = w === top ? s.options.file : layer.kind === "file" ? layer.label : undefined;
    return layer.locate === undefined ? m : placeMessage(m, layer.locate, file);
  });
  return orderByPosition(out);
}

const isAdapterMessage = (s: State, m: Message): boolean => m.code.startsWith("adapter.") || s.outside.adapters.has(messageKey(m));

/**
 * Bind `build` to the grammars of the subsystems. `build(raw, config?, options?)` takes the raw theme, the config as written (optional: the defaults give one theme to
 * CSS), and options for what only the caller knows (the loader of `extends`, the installed adapters, the file, `strict`).
 * `result.model` is a frozen copy of the finished model: the caller's theme is never frozen or changed.
 */
export function createBuild(subsystems: readonly Subsystem[]): (raw: unknown, config?: RefractConfig, options?: BuildOptions) => Promise<BuildResult> {
  checkRegistry(subsystems); // start-up, once (ADR 0008 decision 5)
  const grammars: Grammars = { ts: rawThemeOf("ts", subsystems), json: rawThemeOf("json", subsystems), subsystems };
  const partials = new WeakMap<AnyNode, AnyNode>();
  const grammarOf = (s: State): { full: AnyNode; partial: AnyNode } => {
    const full = s.grammar;
    let partial = partials.get(full);
    if (partial === undefined) {
      partial = full.partial ? full.partial() : full;
      partials.set(full, partial);
    }
    return { full, partial };
  };
  const STAGES = stagesFor(grammarOf);

  return async function build(raw, config, options = {}) {
    const s: State = {
      input: raw as Dict,
      brands: [],
      inline: {},
      brandModels: [],
      options,
      grammar: options.json === true ? grammars.json : grammars.ts,
      grammars,
      written: config,
      label: "theme",
      messages: [],
      outside: { config: new Set(), adapters: new Set() },
      shape: [],
      outputs: {},
      trace: [],
      stopped: false,
      rules: { map: {}, strict: options.strict === true },
    };
    for (const stage of STAGES) {
      const blocked =
        stage.gate === "config" ? false
        : stage.gate === "adapters" ? s.stopped || s.messages.some((m) => isError(m) && !isAdapterMessage(s, m))
        : s.stopped; // shape, merge and the model stages: a failed config, shape or merge stops them (the model stages do not stop each other: they report together)
      if (blocked) {
        s.trace.push({ name: stage.name, status: "skipped" });
        continue;
      }
      s.trace.push({ name: stage.name, status: await stage.run(s) });
    }
    const failed = s.messages.some((m) => isError(m) && !isAdapterMessage(s, m));
    return {
      ...(!failed && s.model !== undefined && { model: s.model, ...(s.summary !== undefined && { summary: s.summary }) }),
      outputs: failed ? {} : s.outputs,
      files: failed ? {} : s.files ?? {},
      ...(!failed && s.layout !== undefined && { layout: s.layout }),
      ...(!failed && s.merged !== undefined && { raw: s.merged }),
      messages: positioned(s, sortMessages(s.merged ?? s.input, s.messages, s.outside)),
      stages: s.trace,
    };
  };
}
