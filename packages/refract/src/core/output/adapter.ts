// The output interface, tier 1 (docs/output-interface-0.2.md, Q723-Q732; ADR 0010 decision 10): `defineAdapter` and the types an adapter writes against. Experimental until M2.1.
// An adapter is `print(model, core, ctx)` returning files; core checks what the adapter says it prints before it is called (`build/adapter-core.ts`). Only `defineAdapter` is runtime
// here, the rest are types, so the `./adapter` entry stays small. Tier 2 (rules: `compose`, `contexts`, `resolve`, `renderPart`) comes with M1.T5.
import type { ColourValue } from "../colour/convert.js";
import type { Message } from "../messages/message.js";
import type { AnyNode } from "../schema/builder.js";
import type { Condition, Expr, Rule, Source, ThemeModel, TypedValue, Varying, VaryingLeaf } from "../model/types.js";
import type { PartContext, PartEntry, Resolved } from "../query/resolve.js";
import type { ColourCheck } from "../query/checks.js";
import type { TokenInfo } from "../query/library.js";
import type { SurfaceSubjects } from "../build/surface.js";

export type { ColourValue };

// ---- values

/** A colour as the build computed it: lightness 0-1, chroma, hue, alpha. `core.spell` writes it. */
export interface ColourTyped {
  kind: "color";
  value: ColourValue;
}
export interface LengthValue {
  kind: "length";
  value: number;
  unit: string;
}
export interface NumberValue {
  kind: "number";
  value: number;
}
export interface StringValue {
  kind: "string";
  value: string;
}
/** A shadow: its layers, each field a value (`offsetX`, `offsetY`, `blur`, `spread` numbers, `color`, `inset`). Other structured kinds (transition, gradient, ...) hold their fields the same way. */
export interface ShadowValue {
  kind: "shadow";
  value: readonly Readonly<Record<string, EntryValue>>[];
}
/** A time in ms. */
export interface TimeValue {
  kind: "time";
  value: number;
  unit: "ms";
}
/** An easing the easing kind parses (`cubic-bezier(…)`, `steps(…)`, `linear(…)`, a keyword): its text. */
export interface EasingValue {
  kind: "easing";
  value: string;
}
/**
 * What a token's value is, with numbers and their units: a colour is its numeric value (`ColourValue`), a length is in its slot's unit (`rem` where the slot says so), a time is ms, a structured kind holds
 * its fields as values. A `css` literal reaches an adapter only when its `cascade` is not `"tokens"` (a CSS-family adapter prints it as written); a token adapter is told it is unknowable and gets no value.
 */
export type EntryValue = TypedValue | ColourTyped | TimeValue | EasingValue;

// ---- conditions (neutral descriptors: no CSS text)

/** A width window in px: `min` inclusive, `max` exclusive; a side that is open is absent. */
export interface AtCondition {
  kind: "at";
  min?: number;
  max?: number;
  unit: "px";
}
export interface ContainerCondition {
  kind: "container";
  name: string;
  min?: number;
  max?: number;
  unit: "px";
}
export type ConditionDescriptor = AtCondition | ContainerCondition;

/** One combination of the modes a token depends on, with the value there (absent when it can't be known). */
export interface ModeValue {
  combo: Readonly<Record<string, string | boolean>>;
  value?: EntryValue;
}
/** A responsive value: the base under a width (or a container) condition. `combo` is set when the entry also names modes. */
export interface WhenValue {
  condition: ConditionDescriptor;
  combo?: Readonly<Record<string, string | boolean>>;
  value?: EntryValue;
  /** As on the entry, present when the value is not a literal (a reference, a derivation): the expression, and what a CSS-printing output prints of it (ADR 0008 decision 3). */
  derivation?: Expr;
  print?: "resolved" | "expression";
  fields?: Readonly<Record<string, "resolved" | "expression">>;
}

/** One token as `core.values()` gives it (Q726: the model's raw token fields are core's). */
export interface ValueEntry {
  path: string;
  kind: string;
  /** The value at the defaults. Absent when it can't be known (core reported it already). */
  value?: EntryValue;
  /** One per combination of the modes the value depends on (`dep`), never the full product; `combo` names only those modes. */
  modes: readonly ModeValue[];
  when: readonly WhenValue[];
  /** The referenced path when the token is a plain reference: the adapter prints alias or resolved by its format (Q728). */
  alias?: string;
  /** The expression, when the value is not a literal (a reference, a derivation, a structured value over references): for outputs that print it as data (`core.walk` it) or as an expression (CSS). */
  derivation?: Expr;
  /** What a CSS-printing output prints, core's choice from ADR 0008 decision 3's table (a printer never decides): the resolved `value`, or the `derivation` as an expression. */
  print: "resolved" | "expression";
  /** For a structured value: which of its fields print resolved and which as an expression. */
  fields?: Readonly<Record<string, "resolved" | "expression">>;
  /** The raw-theme path of the token. */
  source: string;
  description?: string;
  extensions?: Readonly<Record<string, unknown>>;
}

// ---- the interface

export type Cascade = "tokens" | "layers" | "resolve";
/** Tier 1: the kinds an adapter prints and how its target cascades. The tier-2 keys are refused with `cascade: "tokens"` (Q732). */
export interface Capabilities {
  kinds: readonly string[];
  cascade: Cascade;
  /** `false`: the adapter prints no component, mixin or global rules (one message per owner, or `skip: ["rules"]`). */
  rules?: boolean;
  /** The condition kinds the adapter prints, as the model names them (`state`, `aria`, `axis`, `mode`, `at`, `container`, `data`, `env`, `has`, `within`); an authored `print` or `dir` is `env`. Absent: all. A rule using another kind fails the instance unless `skip` lists the kind (core then leaves those rules out of `model.rules`). */
  conditions?: readonly string[];
  /** `false`: the adapter prints no pseudo-element rules (one message per pseudo part, or `skip: ["pseudoElements"]`). */
  pseudoElements?: boolean;
  utilities?: boolean;
  instanceParts?: boolean;
  strategies?: readonly string[];
}

export interface File {
  /** Under the instance's folder, `/` separated, never absolute and never `..`. */
  path: string;
  /**
   * Text, or bytes for a binary file (Q758).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  contents: string | Uint8Array;
  /**
   * What the file is for, when core reports on it: `"derivations"` is the derivations module, whose size the build reports in `summary.derivations` (Q823, Q828). Core reads the marked file by the path it was printed under and knows nothing else about it; an unknown value fails the conformance suite.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  role?: "derivations";
}

export interface ReportInput {
  code: string;
  path: string;
  level: "error" | "warning" | "note";
  problem: string;
  fix?: string;
  /**
   * The other places the message is about, as source paths (a clash names every member, Q757).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  sources?: readonly { path: string }[];
}

export interface PrintContext {
  /** The folder the instance's files go under (the theme's own plus the instance's `out`). */
  out: string;
  /** The instance's options as written in the config. */
  options: Readonly<Record<string, unknown>>;
  /**
   * The instance's `minify`: the adapter prints no whitespace or comments, the same rules (ADR 0006 decision 2, R-IN-8). `false` unless the config says so.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  minify?: boolean;
  /**
   * The instance's `banner`: the comment text the adapter puts at the top of the files it prints (R-IN-8); absent when the config sets none.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  banner?: string;
  prefix: string;
  /** The config's `root`: the selector of the theme root (`:root` by default). */
  root?: string;
  /** The instance's name (its subpath): two instances of one adapter tell themselves apart by it. */
  name: string;
  /** The root font size in px (`rem` is this many px): a printer converts a px literal inside an expression by it. */
  rootSize: number;
  /** The `themes` entry's name. */
  theme: string;
  /** The brand's name when this call prints a brand; the adapter names its files from it (Q746). */
  brand?: string;
  /**
   * On the theme's call, which comes last: the names of the brands, for a file that spans them (Q758). A brand call's `model` is the whole model too (the theme's rules, the brand's tokens); `brand` names the layer.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  brands?: readonly string[];
  /**
   * `true` on the first instance of this adapter in the config, `false` on a later one: a file the instances would all write alike (the css derivations module) is written by the first only.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  first?: boolean;
  /**
   * The raw theme as authored: merged with `extends`, before `apply` expands (so `apply` entries are still there), deep-frozen. One object per build, shared by every instance and every call: a brand call gets the theme's raw, not the brand's.
   * For an adapter that carries the raw theme's own entries (the DTCG profile, ADR 0009 decision 2). Absent on the call that only reads `exports`.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  raw?: Readonly<Record<string, unknown>>;
  /**
   * What a child wrote, as its files wrote it, for an adapter that carries the child's layer (the DTCG profile, ADR 0009 decision 1; Q1131-Q1133). Deep-frozen, one object per build; absent when the theme extends nothing and builds no scoped child.
   * - `own`: this theme's own layer before it was merged with its parent (`extends` removed, no `format` the build added). Absent for a theme with no `extends`.
   * - `extends`: its parent as it writes it: a path (relative to the theme file it was written in) or a package specifier (`"@diffract/theme/raw"`); `true` when the parent is imported as an object and has no specifier.
   * - `children`: the scoped `themes` entries (`route: "island"` or `"mode"`) this theme builds, in config order, each with its own layer, `extends` as above, `route` and `selector`.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  layers?: {
    own?: Readonly<Record<string, unknown>>;
    extends?: string | true;
    children?: Readonly<Record<string, { own: Readonly<Record<string, unknown>>; extends?: string | true; route: "mode" | "island"; selector?: string }>>;
  };
  /** Adds a message at a source path; the build prints it like any other (C1). An error fails the instance. */
  report(message: ReportInput): void;
}

/** The first-party value kinds (a `capabilities.kinds` entry). */
export const FIRST_PARTY_KINDS = ["color", "length", "number", "string", "shadow", "transition", "gradient", "animation", "keyframes", "strokeStyle", "ratio", "fontFamily", "fontWeight", "lineHeight", "textTransform", "integer", "opacity", "time", "easing"] as const;
export type FirstPartyKind = (typeof FIRST_PARTY_KINDS)[number];

export type ColourForm = "hex" | "rgb" | "oklch";
export type Visitor = (node: Expr) => boolean | void;

/** What core gives an adapter (tier 1). Helpers come through here only (Q725): the build passes the copy of core that built the model. */
export interface Core {
  values(model: ThemeModel): ValueEntry[];
  /** A token's value in any mode combination (the others at their defaults). Throws on a model the build did not make. */
  valueAt(model: ThemeModel, path: string, modes?: Readonly<Record<string, string | boolean>>): EntryValue | undefined;
  /** A token's entry under any combination of modes (the others at their defaults): the value there, and the form, derivation and fields of the entry that applies (the most mode keys among those whose modes hold). Throws on a model the build did not make. */
  entryAt(model: ThemeModel, path: string, modes?: Readonly<Record<string, string | boolean>>): ValueEntry | undefined;
  /** The leaf of a part rule's `Varying` under a full mode combination (ADR 0003 decision 5, Q890, Q891): a value, the variable it falls back to, or unlisted. @experimental */
  varyingAt(v: Varying, combo: Readonly<Record<string, string | boolean>>): VaryingLeaf;
  /** A part's entries in order (Q588; `resolve ≡ merge(filter(entries))`); `part` qualified (`button.root`). @experimental */
  entries(model: ThemeModel, part: string): PartEntry[];
  /** A part's winners in a context: typed values with sources, `inherited` from ancestor parts (ADR 0010 decision 10). @experimental */
  resolve(model: ThemeModel, part: string, context?: PartContext): Resolved[];
  /** Every context a part distinguishes (axes × states × ancestors' states × modes, deduplicated by the rules that hold). @experimental */
  contexts(model: ThemeModel, part: string): PartContext[];
  /** Every text/background pairing of every part and context: WCAG 2 ratio and APCA Lc, as data (ADR 0008 decision 3). @experimental */
  checks(model: ThemeModel): ColourCheck[];
  /** A token for a tool: source, values per mode combination, reads, dependents (ADR 0001 decision 5). @experimental */
  tokenInfo(model: ThemeModel, path: string): TokenInfo | undefined;
  /** Every part of the model, qualified (`button.root`). @experimental */
  parts(model: ThemeModel): string[];
  /** Merge entries in a context (filter, then later wins): the winners as expressions with sources; `resolve` is this over `entries`, then values (Q588). @experimental */
  mergeEntries(model: ThemeModel, part: string, list: readonly PartEntry[], context: PartContext): Map<string, { expr: Expr; source: Source }>;
  /**
   * The model's rules with each part's `use` folded in (ADR 0007 decision 5; step 159 D2): the mixins' declarations in `use` order, then the part's own, merged per condition (the later writer
   * wins and takes the later place); each declaration keeps its `source`, each rule its `use`; a used mixin's conditioned entry is a rule of the part here. Format-neutral: every adapter's input. @experimental
   */
  compose(model: ThemeModel): readonly Rule[];
  /**
   * A rule's place in the cascade across parts (ADR 0004 decision 7's key tuple: env layer, band, position in the band, kind, count, relation): lower prints first. The keys depend only on the
   * condition, so one order holds for every part (ADR 0007 decision 6); inside one part `Rule.order` is the full rank. @experimental
   */
  cascadeKey(model: ThemeModel, rule: Rule): readonly number[];
  /**
   * A rule's condition for a reader of rules as data: `key` is its C13 short string (`kind=soft:hover`, `base` for none; the manifest's spelling, the part's own names unqualified), `condition` the canonical object without the disabled
   * negation the build added, and `negatesDisabled` whether a printer negates `disabled` on the hover and active alternatives (the rule's own flag, or the negation the build put on the condition). @experimental
   */
  conditionOf(model: ThemeModel, rule: Rule): { key: string; condition: Condition; negatesDisabled: boolean };
  /** Every longhand a property sets or resets, through every shorthand level, with each one's logical/physical spellings in any writing mode (step 159 §3, D20). @experimental */
  longhandsOf(property: string): ReadonlySet<string>;
  /** Whether two properties set a common longhand in some writing mode (`padding` and `paddingInline` do, `outline` and `outlineOffset` do not). @experimental */
  overlaps(a: string, b: string): boolean;
  /** The other spelling of a longhand in a horizontal writing mode (`paddingInlineStart` → `paddingLeft` in `ltr`). @experimental */
  twinsOf(longhand: string, dir: "ltr" | "rtl"): readonly string[];
  /** What the queries do not model for a part (conditioned mixin entries, Q898), so a tool can say so. @experimental */
  uncovered(model: ThemeModel, part: string): { source: Source; reason: string }[];
  /** What `globals.themeSurface` and the scoped reduced-motion floor apply to: the theme mode, the parts that set it (with their conditions), the brand mode's values and the islands (Q408, Q410). A printer spells them. @experimental */
  surfaceSubjects(model: ThemeModel): SurfaceSubjects;
  spell(value: ColourValue | EntryValue, form: ColourForm): string;
  segments(path: string): string[];
  kebab(s: string): string;
  camel(s: string): string;
  identifier(path: string): string;
  variableName(path: string, o?: NameOptionsOf): string;
  toggleName(mode: string, value: string, o?: NameOptionsOf): string;
  /** A padding property: `--<prefix>-_pad-<mode>-<k>` (ADR 0003 decision 4). */
  padName(mode: string, k: number, o?: NameOptionsOf): string;
  pxSeedName(scalePath: string, o?: NameOptionsOf): string;
  componentVarName(component: string, name: string, o?: NameOptionsOf): string;
  mixinVarName(mixin: string, name: string, o?: NameOptionsOf): string;
  partVarName(component: string, part: string, property: string, o?: NameOptionsOf): string;
  className(component: string, o?: NameOptionsOf): string;
  anchorName(component: string, o?: Pick<NameOptionsOf, "prefix">): string;
  attributeName(component: string, axis: string, o?: NameOptionsOf): string;
  modeAttributeName(mode: string, o?: Pick<NameOptionsOf, "prefix">): string;
  keyframesName(name: string, o?: Pick<NameOptionsOf, "prefix">): string;
  /** The class that establishes a named container: `<prefix>-cq-<name>`. */
  containerAnchorName(name: string, o?: Pick<NameOptionsOf, "prefix">): string;
  /** Visits an expression as data, parents first: a literal, a reference, a function node, then its arguments. Return `false` to skip a node's children. */
  walk(expr: Expr, visitor: Visitor): void;
}
export interface NameOptionsOf {
  prefix?: string;
  part?: string;
  condition?: string;
  /** The variable namespaces by slot; the build binds its own, so a printer never passes it (an `external` path takes the table too, Q1022). */
  namespaces?: Readonly<Record<string, string>>;
}

export interface AdapterSpec {
  /** The adapter's short name (the instance's default subpath). */
  name: string;
  capabilities: Capabilities;
  /** The adapter's own options, checked by the build over the instance's options. */
  options?: AnyNode;
  /** Called once per layer: each brand (`ctx.brand`), then the theme last (Q758). */
  print(model: ThemeModel, core: Core, ctx: PrintContext): readonly File[] | Promise<readonly File[]>;
  /**
   * The subpaths the instance adds to the package's `exports` (ADR 0005 decision 2): subpath (`.`, or `./theme.css`, `./scopes/*.css`: main first) to the file or pattern it reaches, both relative to the instance's
   * folder; any other key is an error. Called once with the theme's model, in `print`'s argument order, and also for an instance `--only` leaves out, so it reads the model and the options only. Core puts the
   * instance's folder in front of each subpath for the manifest (`.` becomes the folder).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  exports?(model: ThemeModel, core: Core, ctx: PrintContext): Record<string, string>;
  /**
   * The defaults of the instance options the manifest lists beside the ones the config wrote (`files: "single"`), in the order they are listed.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  defaults?: Readonly<Record<string, unknown>>;
  /** An adapter's own markup or type contract for a non-class output (styled-components' generated components, ADR 0010 decision 10), listed in manifest.json at `outputs.<instance>.contract`. A CSS-family adapter's class side is `markup`'s, not this. */
  contract?(model: ThemeModel, core: Core): unknown;
  /**
   * The class side of the manifest's own entries, written by a CSS-family adapter (the part class strings and the island files in `components`, `structures` and `scopes`; `contract` is for any other markup contract), for `manifest.json` (ADR 0005 decision 1, Q261): `classes` maps a part (`button.root`) to the class string its element carries, `scopes` an island's name to its stylesheet's
   * subpath (`./scopes/blue.css`, in `exports`' spelling). Called like `exports`, with the theme's model and the options only, also for an instance `--only` leaves out. Absent: a part's class is its anchor, an island has no file.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  markup?(model: ThemeModel, core: Core, ctx: PrintContext): { classes?: Readonly<Record<string, string>>; scopes?: Readonly<Record<string, string>> };
  /**
   * The browser floor of what the instance printed (ADR 0010 decision 1, M1.T8.S16, Q1105): the lowest Chrome (and Edge), Safari and Firefox that read the files, and the feature that set each line (`"base"` when none went beyond it).
   * Called once per instance after its last `print`, with every file the instance printed by path; a CSS-family adapter reads the CSS it wrote (Refract's own constructs: user `css` text is not scanned). Absent for an adapter with
   * no browser target (JSON, DTCG). The build summary's `floor` is the maximum per browser over the instances that return one. A throw or a malformed result is a build warning, not an instance failure.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  floor?(files: Readonly<Record<string, string | Uint8Array>>): AdapterFloor | undefined;
}

/** A browser floor: the version of each engine's line (Edge follows Chrome; three desktop engines for now), the feature that set each line, and every feature found with its own lines (a tie shows here). @experimental */
export interface AdapterFloor {
  chrome: number;
  safari: number;
  firefox: number;
  by: { chrome: string; safari: string; firefox: string };
  features: { name: string; chrome: number; safari: number; firefox: number }[];
}

/** What `defineAdapter` returns, and what `build()` runs. */
export interface Adapter extends AdapterSpec {
  readonly [ADAPTER]: true;
}
export type { Message };
export type { SurfaceSubjects };

/** One mark across copies of core (ESM beside CJS): a registered symbol, not a class. */
export const ADAPTER: unique symbol = Symbol.for("@refractkit/core/adapter");

const CASCADES = ["tokens", "layers", "resolve"];
const TIER_2 = ["rules", "conditions", "pseudoElements", "utilities", "instanceParts", "strategies"];
const bad = (what: string, fix: string): never => {
  throw new Error(`defineAdapter: ${what}; ${fix}`);
};

/**
 * Checks the spec once and returns the adapter `build()` runs (A0010.10). It throws on a spec that can't print: a missing name, kinds or `print`, an unknown cascade, or a tier-2 key
 * with `cascade: "tokens"` (a token adapter prints no rules).
 */
export function defineAdapter(spec: AdapterSpec): Adapter {
  const c = spec?.capabilities;
  if (typeof spec?.name !== "string" || spec.name === "") bad("name is missing", 'give it a short name, e.g. name: "toy"');
  if (typeof spec.print !== "function") bad(`${spec.name} has no print`, "write print(model, core, ctx) returning [{ path, contents }]");
  if (c === undefined || !Array.isArray(c.kinds) || c.kinds.some((k) => typeof k !== "string")) bad(`${spec.name} lists no capabilities.kinds`, 'list the kinds it prints, e.g. kinds: ["color", "length"]');
  if (!CASCADES.includes(c.cascade)) bad(`${spec.name}'s cascade is ${JSON.stringify(c.cascade)}`, `use one of ${CASCADES.join(", ")}`);
  const extra = Object.keys(c).filter((k) => k !== "kinds" && k !== "cascade");
  const unknown = extra.find((k) => !TIER_2.includes(k));
  if (unknown !== undefined) bad(`${spec.name}'s capabilities.${unknown} is not a capability`, `the keys are kinds, cascade and, with cascade "layers" or "resolve", ${TIER_2.join(", ")}`);
  if (c.cascade === "tokens" && extra.length > 0) bad(`${spec.name} is a token adapter (cascade "tokens") and sets capabilities.${extra[0]}`, "remove it: a token adapter prints no rules");
  return Object.freeze({ ...spec, [ADAPTER]: true as const });
}
