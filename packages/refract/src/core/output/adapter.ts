// The output interface, tier 1 (docs/output-interface-0.2.md, Q723-Q732; ADR 0010 decision 10): `defineAdapter` and the types an adapter writes against. What is not marked `@experimental` is frozen at contract level 1 (the 0.2 contract freeze).
// An adapter is `print(model, core, ctx)` returning files; core checks what the adapter says it prints before it is called (`build/adapter-core.ts`). Only `defineAdapter` is runtime
// here, the rest are types, so the `./adapter` entry stays small. Tier 2 (rules: `compose`, `contexts`, `resolve`, `renderPart`) comes with M1.T5.
import type { ColourValue } from "../colour/convert.js";
import type { CodeDeclaration, CodeDeclarations } from "../messages/declared.js";
import type { Message } from "../messages/message.js";
import type { ObjNode } from "../schema/builder.js";
import type { Condition, Declaration, Expr, Rule, Source, ThemeModel, TypedValue, Varying, VaryingLeaf } from "../model/types.js";
import type { PartContext, PartEntry, Resolved } from "../query/resolve.js";
import type { ColourCheck } from "../query/checks.js";
import type { NameOptions } from "../names/index.js";
import type { TokenInfo } from "../query/library.js";
import type { SurfaceSubjects } from "../build/surface.js";

export type { ColourValue };

// ---- values

/** A colour as the build computed it: lightness 0-1, chroma, hue, alpha. `core.spell` writes it. */
export interface ColourTyped {
  kind: "color";
  value: ColourValue;
}
export type LengthValue = Extract<TypedValue, { kind: "length" }>;
export type NumberValue = Extract<TypedValue, { kind: "number" }>;
export type StringValue = Extract<TypedValue, { kind: "string" }>;
/** CSS text the build does not parse (`clamp(...)`, `min(...)`): only an adapter whose `cascade` is not `"tokens"` is given one. */
export type CssValue = Extract<TypedValue, { kind: "css" }>;
/** A shadow: its layers, each field a value (`offsetX`, `offsetY`, `blur`, `spread` numbers, `color`, `inset`). */
export interface ShadowValue {
  kind: "shadow";
  value: readonly Readonly<Record<string, EntryValue>>[];
}
/** The other structured kinds: layers whose fields are values, as a shadow's. `gradient.stop` and `keyframes.stop` occur only as a field of a gradient (`stops`) and of keyframes (`declarations`). */
export interface StructuredValue {
  kind: "transition" | "gradient" | "animation" | "keyframes" | "gradient.stop" | "keyframes.stop";
  value: readonly Readonly<Record<string, EntryValue>>[];
}
/** Several plain values in a field (a transition's `property`, a gradient's `position`). */
export interface ListValue {
  kind: "list";
  value: readonly (string | number)[];
}
/** A flag in a field (a shadow layer's `inset`). */
export interface BooleanValue {
  kind: "boolean";
  value: boolean;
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
 * The union is closed: checking `kind` gives the exact type.
 */
export type EntryValue = ColourTyped | LengthValue | NumberValue | StringValue | TimeValue | EasingValue | ShadowValue | StructuredValue | ListValue | BooleanValue | CssValue;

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
  /** As on the entry, present when the value is not a literal (a reference, a derivation): the expression, and what a CSS-printing output prints of it. */
  derivation?: Expr;
  print?: "resolved" | "expression";
  fields?: Readonly<Record<string, "resolved" | "expression">>;
  /**
   * Present when the entry is not one of the token's own but the width of a token it reads (`via`, the path of the token that has the `at` entry): the token's value at that width. An output that prints
   * the token as a live reference (CSS `var()`) needs no rule for it (CSS skips it when it prints an expression); an output that prints values does. The token's own path: a mode's value that beats a width entry said for fewer modes, for a reader of the list; a cascade that ranks modes over widths needs no rule.
   */
  via?: string;
}

/** One token as `core.values()` gives it (the model's raw token fields are core's). */
export interface ValueEntry {
  path: string;
  kind: string;
  /** The value at the defaults. Absent when it can't be known (core reported it already). */
  value?: EntryValue;
  /** One per combination of the modes the value changes in, through what it reads too (the token's `vary`), never the full product; `combo` names only those modes. An adapter that prints a reference as a reference (`var()`) reads the shorter `dep`. */
  modes: readonly ModeValue[];
  /**
   * The modes the token's own text changes in when every expression is printed as an expression (the model token's `dep`), as CSS does with `var()`: `print: "expression"`, and the `fields` marked so. An adapter that prints
   * a resolved value for any of them reads `modes`. `core.combos` lists the combinations.
   */
  dep?: readonly string[];
  /**
   * Its width (and container) entries, each with its value at its width (what it reads, read there). `modes` and `when` together give the token's value anywhere: of the `when` entries that hold (the width, and the modes in `combo`), the one with the most modes wins,
   * then the last; when none holds, the entry in `modes`, then `value`. The `at` entries are ordered wide to narrow (lower min first, then higher max). An entry with `via` is not one the token writes: the width of a token it reads, or (`via` its own path) a mode's value that beats a width entry.
   */
  when: readonly WhenValue[];
  /** The referenced path when what holds at the defaults is a plain reference (as `value`; `core.entryAt` for another mode): the adapter prints alias or resolved by its format. */
  alias?: string;
  /** The expression, when the value is not a literal (a reference, a derivation, a structured value over references): for outputs that print it as data (`core.walk` it) or as an expression (CSS). */
  derivation?: Expr;
  /** What a CSS-printing output prints, core's choice from its table of value forms (a printer never decides): the resolved `value`, or the `derivation` as an expression. */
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
/** Tier 1: the kinds an adapter prints and how its target cascades. The tier-2 keys are refused with `cascade: "tokens"`. */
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
  /**
   * The family of outputs that share files: `"css"` for an adapter that prints the class side (CSS, Sass, styled-components). `ctx.first` is `true` on the first
   * instance of the family that prints the theme's page sheet (not one with `shadow` or a prefix of its own; with no such instance, on the first), and on it alone: it prints the files the members would all print alike. The helpers and the manifest's class strings come from the first member whose `markup` gives `classes`.
   */
  family?: "css";
}

export interface File {
  /** Under the instance's folder, `/` separated, never absolute and never `..`. */
  path: string;
  /**
   * Text, or bytes for a binary file.
   */
  contents: string | Uint8Array;
  /**
   * What the file is for, when core reports on it: `"derivations"` is the derivations module, whose size the build reports in `summary.derivations`. Core reads the marked file by the path it was printed under and knows nothing else about it; an unknown value fails the conformance suite.
   */
  role?: "derivations";
}

export interface ReportInput {
  code: string;
  path: string;
  /**
   * Left out, it is the level the adapter declares for the code in `codes` (or core's, for a core code). For a code nobody declares it is needed: a report without one throws. Another level than the
   * declared one fails the conformance suite. A message reported as an error is never lowered or switched off by the config's `messages`.
   */
  level?: "error" | "warning" | "note";
  problem: string;
  fix?: string;
  /**
   * The other places the message is about, as source paths (a clash names every member).
   */
  sources?: readonly { path: string }[];
}

export interface PrintContext<Opts = Readonly<Record<string, unknown>>> {
  /** The folder the instance's files go under (the theme's own plus the instance's `out`). */
  out: string;
  /**
   * The instance's options as written in the config. Typed from the adapter's `options` schema when `defineAdapter` is given one (the schema's type, plus `skip`), else a plain record.
   * `skip` is the instance option core reads for every adapter (the kinds, conditions or features left out); core checks it, never the adapter's schema.
   */
  options: Opts;
  /**
   * The instance's `minify`: the adapter prints no whitespace or comments, the same rules. `false` unless the config says so.
   */
  minify?: boolean;
  /**
   * The instance's `banner`: the comment text the adapter puts at the top of the files it prints; absent when the config sets none.
   */
  banner?: string;
  prefix: string;
  /** How a class-based adapter prints components (the config's `strategy`); `composed` for an adapter whose `capabilities.strategies` does not list the config's. Absent: `composed`. @experimental Experimental with `atomic`: a 0.2.x patch may change it, with a changelog note. */
  strategy?: "composed" | "atomic";
  /** The config's `root`: the selector of the theme root (`:root` by default). */
  root?: string;
  /** The instance's name (its subpath): two instances of one adapter tell themselves apart by it. */
  name: string;
  /**
   * The instance's folder inside the package, `""` for the package's own: a module printed in it reaches the modules core writes (`components/button.js`) from here.
   * @experimental Experimental after the 0.2 freeze: a 0.2.x patch may change it, with a changelog note.
   */
  subpath?: string;
  /** The root font size in px (`rem` is this many px): a printer converts a px literal inside an expression by it. */
  rootSize: number;
  /** The `themes` entry's name. */
  theme: string;
  /** The brand's name when this call prints a brand; the adapter names its files from it. */
  brand?: string;
  /**
   * On the theme's call, which comes last: the names of the brands, for a file that spans them. A brand call's `model` is the whole model too (the theme's rules, the brand's tokens); `brand` names the layer.
   */
  brands?: readonly string[];
  /**
   * `true` on the first instance of this adapter in the config, `false` on a later one; for an adapter with a `capabilities.family`, on the first instance of the family that builds this theme. A file the
   * instances would all write alike (the derivations module) is written by the first only.
   */
  first?: boolean;
  /**
   * The raw theme as authored: merged with `extends`, before `apply` expands (so `apply` entries are still there), deep-frozen. One object per build, shared by every instance and every call: a brand call gets the theme's raw, not the brand's.
   * For an adapter that carries the raw theme's own entries (the DTCG profile). Absent on the call that only reads `exports`.
   * @experimental Experimental after the 0.2 freeze: a 0.2.x patch may change it, with a changelog note.
   */
  raw?: Readonly<Record<string, unknown>>;
  /**
   * What a child wrote, as its files wrote it, for an adapter that carries the child's layer (the DTCG profile). Deep-frozen, one object per build; absent when the theme extends nothing and builds no scoped child.
   * - `own`: this theme's own layer before it was merged with its parent (`extends` removed, no `format` the build added). Absent for a theme with no `extends`.
   * - `extends`: its parent as it writes it: a path (relative to the theme file it was written in) or a package specifier (`"@diffract/theme/raw"`); `true` when the parent is imported as an object and has no specifier.
   * - `children`: the scoped `themes` entries (`route: "island"` or `"mode"`) this theme builds, in config order, each with its own layer, `extends` as above, `route` and `selector`.
   * @experimental Experimental after the 0.2 freeze: a 0.2.x patch may change it, with a changelog note.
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

/** What core gives an adapter (tier 1). Helpers come through here only: the build passes the copy of core that built the model. */
export interface Core {
  values(model: ThemeModel): ValueEntry[];
  /** A token's value in any mode combination (the others at their defaults; a mode or a value the theme does not have throws; `""` is none of a mode's values, the token's own base); with `width` (px), at that viewport width (its `at` entries, min inclusive and max exclusive, and what it reads there). Throws on a model the build did not make. */
  valueAt(model: ThemeModel, path: string, modes?: Readonly<Record<string, string | boolean>>, options?: { width?: number }): EntryValue | undefined;
  /** A token's entry under any combination of modes (as in `valueAt`; its `modes` and `when` are empty): the value there, and the form, derivation and fields of the entry that applies (the most mode keys among those whose modes hold). Throws on a model the build did not make. */
  entryAt(model: ThemeModel, path: string, modes?: Readonly<Record<string, string | boolean>>): ValueEntry | undefined;
  /** Every combination of the given modes' values, the last mode varying fastest (an on/off mode gives `false`, `true`); `[{}]` for none. A mode named twice counts once; a mode the theme does not have throws, as in `valueAt`, but `brand` on a brand's own model is left out (it changes nothing there). */
  combos(model: ThemeModel, modes: readonly string[]): Readonly<Record<string, string | boolean>>[];
  /** The leaf of a part rule's `Varying` under a full mode combination: a value, the variable it falls back to, or unlisted. */
  varyingAt(v: Varying, combo: Readonly<Record<string, string | boolean>>): VaryingLeaf;
  /** A part's entries in order (`resolve ≡ merge(filter(entries))`); `part` qualified (`button.root`). @experimental Experimental until the React Native adapter: a 0.2.x patch may change it, with a changelog note. */
  entries(model: ThemeModel, part: string): PartEntry[];
  /** A part's winners in a context: typed values with sources, `inherited` from ancestor parts. @experimental Experimental until the React Native adapter: a 0.2.x patch may change it, with a changelog note. */
  resolve(model: ThemeModel, part: string, context?: PartContext): Resolved[];
  /** Every context a part distinguishes (axes × states × ancestors' states × modes, deduplicated by the rules that hold). @experimental Experimental until the React Native adapter: a 0.2.x patch may change it, with a changelog note. */
  contexts(model: ThemeModel, part: string): PartContext[];
  /** Every text/background pairing of every part and context: WCAG 2 ratio and APCA Lc, as data. @experimental Experimental after the 0.2 freeze: a 0.2.x patch may change it, with a changelog note. */
  checks(model: ThemeModel): ColourCheck[];
  /** A token for a tool: source, values per mode combination, reads, dependents. @experimental Experimental after the 0.2 freeze: a 0.2.x patch may change it, with a changelog note. */
  tokenInfo(model: ThemeModel, path: string): TokenInfo | undefined;
  /** Every part of the model, qualified (`button.root`). */
  parts(model: ThemeModel): string[];
  /** Merge entries in a context (filter, then later wins): the winners as expressions with sources; `resolve` is this over `entries`, then values. @experimental Experimental until the React Native adapter: a 0.2.x patch may change it, with a changelog note. */
  mergeEntries(model: ThemeModel, part: string, list: readonly PartEntry[], context: PartContext): Map<string, { expr: Expr; source: Source }>;
  /**
   * The model's rules with each part's `use` folded in: the mixins' declarations in `use` order, then the part's own, merged per condition (the later writer
   * wins and takes the later place); each declaration keeps its `source`, each rule its `use`; a used mixin's conditioned entry is a rule of the part here. Format-neutral: every adapter's input.
   */
  compose(model: ThemeModel): readonly Rule[];
  /**
   * A rule's place in the cascade across parts (the key tuple: env layer, band, position in the band, kind, count, relation): lower prints first. The keys depend only on the
   * condition, so one order holds for every part; inside one part `Rule.order` is the full rank.
   */
  cascadeKey(model: ThemeModel, rule: Rule): readonly number[];
  /**
   * A rule's condition for a reader of rules as data: `key` is its C13 short string (`kind=soft:hover`, `base` for none; the manifest's spelling, the part's own names unqualified), `condition` the canonical object without the disabled
   * negation the build added, and `negatesDisabled` whether a printer negates `disabled` on the hover and active alternatives (the rule's own flag, or the negation the build put on the condition).
   */
  conditionOf(model: ThemeModel, rule: Rule): { key: string; condition: Condition; negatesDisabled: boolean };
  /** Every longhand a property sets or resets, through every shorthand level, with each one's logical/physical spellings in any writing mode. */
  longhandsOf(property: string): ReadonlySet<string>;
  /** Whether two properties set a common longhand in some writing mode (`padding` and `paddingInline` do, `outline` and `outlineOffset` do not). */
  overlaps(a: string, b: string): boolean;
  /**
   * For the default branch of a `switch` over a model union (`Expr`, `Owner.kind`, a condition): `default: return core.unknown(node);`. It throws, so the instance fails and names the member. Core gives an
   * adapter the model of its `api` level, so this is a guard, never the normal path.
   */
  unknown(member: unknown): never;
  /** The other spelling of a longhand in a horizontal writing mode (`paddingInlineStart` → `paddingLeft` in `ltr`). @experimental Experimental after the 0.2 freeze: a 0.2.x patch may change it, with a changelog note. */
  twinsOf(longhand: string, dir: "ltr" | "rtl"): readonly string[];
  /** What the queries do not model for a part (conditioned mixin entries), so a tool can say so. @experimental Experimental after the 0.2 freeze: a 0.2.x patch may change it, with a changelog note. */
  uncovered(model: ThemeModel, part: string): { source: Source; reason: string }[];
  /** What `globals.themeSurface` and the scoped reduced-motion floor apply to: the theme mode, the parts that set it (with their conditions), the brand mode's values and the islands. A printer spells them. @experimental Experimental until the SCSS and styled-components adapters: a 0.2.x patch may change it, with a changelog note. */
  surfaceSubjects(model: ThemeModel): SurfaceSubjects;
  spell(value: ColourValue | EntryValue, form: ColourForm): string;
  segments(path: string): string[];
  kebab(s: string): string;
  camel(s: string): string;
  identifier(path: string): string;
  variableName(path: string, o?: NameOptions): string;
  toggleName(mode: string, value: string, o?: NameOptions): string;
  /** A padding property: `--<prefix>-_pad-<mode>-<k>`. */
  padName(mode: string, k: number, o?: NameOptions): string;
  pxSeedName(scalePath: string, o?: NameOptions): string;
  componentVarName(component: string, name: string, o?: NameOptions): string;
  mixinVarName(mixin: string, name: string, o?: NameOptions): string;
  partVarName(component: string, part: string, property: string, o?: NameOptions): string;
  className(component: string, o?: NameOptions): string;
  /**
   * The shared class of one declaration under `strategy: "atomic"` (`df_p-md`, `df_hover:bg-brand-600`), or undefined when it has none and stays on the part's own class: the value is no
   * token or catalogue keyword, or the condition has no prefix (an axis, a mode, a relation, a list of states, a negated `disabled`). @experimental Experimental with `atomic`: a 0.2.x patch may change it, with a changelog note.
   */
  atomName(model: ThemeModel, declaration: Pick<Declaration, "property" | "value">, condition: Condition, o?: Pick<NameOptions, "prefix">): { name: string; selector: string } | undefined;
  anchorName(component: string, o?: Pick<NameOptions, "prefix">): string;
  attributeName(component: string, axis: string, o?: NameOptions): string;
  modeAttributeName(mode: string, o?: Pick<NameOptions, "prefix">): string;
  keyframesName(name: string, o?: Pick<NameOptions, "prefix">): string;
  /** The class that establishes a named container: `<prefix>-cq-<name>`. */
  containerAnchorName(name: string, o?: Pick<NameOptions, "prefix">): string;
  /** Visits an expression as data, parents first: a literal, a reference, a function node, then its arguments. Return `false` to skip a node's children. */
  walk(expr: Expr, visitor: Visitor): void;
}

/**
 * The type of `ctx.options` for an adapter whose options schema is `O`: what the schema accepts, with core's own `skip`, else a plain record (no schema, or a schema held as the wide
 * `ObjNode | undefined`). Not distributive: a union gives the record.
 */
export type OptionsOf<O> = [O] extends [ObjNode<infer T>] ? (unknown extends T ? Readonly<Record<string, unknown>> : T & { readonly skip?: readonly string[] }) : Readonly<Record<string, unknown>>;

export interface AdapterSpec<O extends ObjNode | undefined = ObjNode | undefined> {
  /** The adapter's short name (the instance's default subpath). */
  name: string;
  capabilities: Capabilities;
  /** The adapter's own options, checked by the build over the instance's options. */
  options?: O;
  /** Called once per layer: each brand (`ctx.brand`), then the theme last. */
  print(model: ThemeModel, core: Core, ctx: PrintContext<OptionsOf<O>>): readonly File[] | Promise<readonly File[]>;
  /**
   * The subpaths the instance adds to the package's `exports`: subpath (`.`, or `./theme.css`, `./scopes/*.css`: main first) to the file or pattern it reaches, both relative to the instance's
   * folder; any other key is an error. Called once with the theme's model, in `print`'s argument order, and also for an instance `--only` leaves out, so it reads the model and the options only. Core puts the
   * instance's folder in front of each subpath for the manifest (`.` becomes the folder).
   */
  exports?(model: ThemeModel, core: Core, ctx: PrintContext<OptionsOf<O>>): Record<string, string>;
  /**
   * The defaults of the instance options the manifest lists beside the ones the config wrote (`files: "single"`), in the order they are listed.
   */
  defaults?: Readonly<Partial<OptionsOf<O>>>;
  /** An adapter's own markup or type contract for a non-class output (styled-components' generated components), listed in manifest.json at `outputs.<instance>.contract`. A CSS-family adapter's class side is `markup`'s, not this. @experimental Experimental until the styled-components adapter: a 0.2.x patch may change it, with a changelog note. */
  contract?(model: ThemeModel, core: Core, ctx: PrintContext<OptionsOf<O>>): unknown;
  /**
   * The class side of the manifest's own entries, written by a CSS-family adapter (the part class strings and the island files in `components`, `structures` and `scopes`; `contract` is for any other markup contract), for `manifest.json`: `classes` maps a part (`button.root`) to the class string its element carries, `scopes` an island's name to its stylesheet's
   * subpath (`./scopes/blue.css`, in `exports`' spelling). Called like `exports`, with the theme's model and the options only, also for an instance `--only` leaves out. Absent: a part's class is its anchor, an island has no file.
   */
  markup?(model: ThemeModel, core: Core, ctx: PrintContext<OptionsOf<O>>): { classes?: Readonly<Record<string, string>>; scopes?: Readonly<Record<string, string>> };
  /**
   * The browser floor of what the instance printed: the lowest Chrome (and Edge), Safari and Firefox that read the files, and the feature that set each line (`"base"` when none went beyond it).
   * Called once per instance after its last `print`, with every file the instance printed by path; a CSS-family adapter reads the CSS it wrote (Refract's own constructs: user `css` text is not scanned). Absent for an adapter with
   * no browser target (JSON, DTCG). The build summary's `floor` is the maximum per browser over the instances that return one. A throw or a malformed result is a build warning, not an instance failure.
   * @experimental Experimental after the 0.2 freeze: a 0.2.x patch may change it, with a changelog note.
   */
  floor?(files: Readonly<Record<string, string | Uint8Array>>): AdapterFloor | undefined;
  /**
   * The message codes the adapter reports through `ctx.report`, each with its level and, if it has one, the page that explains it (`doc`): `<name>.<code>`, in the adapter's own area (its `name`), both parts
   * lowercase letters, digits and hyphens, starting with a letter (`toy.lossy-colour`). The config's `messages` can set a declared code as it sets core's (an `"error"` can't be lowered, a misspelling gets
   * the nearest), and `ctx.report` takes the level from here. The conformance suite (`@refractkit/conformance`) fails an adapter that reports a code it does not declare; a build prints it.
   */
  codes?: CodeDeclarations;
  /**
   * The contract level the adapter is written for; absent is 1. Level 2 (core 0.2.8) adds the sizes that grow with the width: below it a `tokens` or `resolve` adapter gets their small ends and the build says so, and a `layers` adapter is refused for a theme that has one. A model member added later belongs to a higher level. A level this core
   * does not know fails the instance.
   */
  api?: number;
  /**
   * The packages the printed files import, with their semver ranges (`{ "styled-components": "^6.1.0" }`), or a function of the instance's options that gives them. The manifest's `peers` has, for
   * each package, the versions every instance takes; an instance that leaves none fails (`adapter.peer-clash`). A range is written with `^`, `~`, `>=`, `>`, `<=`, `<`, `18.x` and `||`.
   */
  peers?: Readonly<Record<string, string>> | ((options: OptionsOf<O>) => Readonly<Record<string, string>>);
  /**
   * The packages the printed files import because the theme names them (a part's `element` of a library), with their ranges, `*` for any: listed with `peers`. Gets the raw theme as `ctx.raw` has it.
   * @experimental Experimental after the 0.2 freeze: a 0.2.x patch may change it, with a changelog note.
   */
  themePeers?: (raw: NonNullable<PrintContext["raw"]>) => Readonly<Record<string, string>>;
}

/** A browser floor: the version of each engine's line (Edge follows Chrome; three desktop engines for now), the feature that set each line, and every feature found with its own lines (a tie shows here). @experimental Experimental after the 0.2 freeze: a 0.2.x patch may change it, with a changelog note. */
export interface AdapterFloor {
  chrome: number;
  safari: number;
  firefox: number;
  by: { chrome: string; safari: string; firefox: string };
  features: { name: string; chrome: number; safari: number; firefox: number }[];
}

/** What `defineAdapter` returns, and what `build()` runs. */
export interface Adapter<O extends ObjNode | undefined = ObjNode | undefined> extends AdapterSpec<O> {
  readonly [ADAPTER]: true;
}
export type { Message };
export type { SurfaceSubjects };
export type { CodeDeclaration, CodeDeclarations };

/** One mark across copies of core (ESM beside CJS): a registered symbol, not a class. */
export const ADAPTER: unique symbol = Symbol.for("@refractkit/core/adapter");

const CASCADES = ["tokens", "layers", "resolve"];
/** Core's message areas (`AREAS` in messages/codes.ts; a test keeps the two equal) as one string, so this entry does not carry the registry. */
export const CORE_AREAS = " shape ref name condition cascade value merge build adapter config project check lint cli import ";
/** The contract level this core gives (`AdapterSpec.api`). */
export const API = 2;
export const TIER_2 = ["rules", "conditions", "pseudoElements", "utilities", "instanceParts", "strategies", "family"];
const bad = (what: string, fix: string): never => {
  throw new Error(`defineAdapter: ${what}; ${fix}`);
};

/**
 * Checks the spec once and returns the adapter `build()` runs. It throws on a spec that can't print: a missing name, kinds or `print`, an unknown cascade, a tier-2 key
 * with `cascade: "tokens"` (a token adapter prints no rules), or a declared code outside the adapter's own area (a core area's included), without a level, or with an empty doc.
 */
export function defineAdapter<O extends ObjNode | undefined = undefined>(spec: AdapterSpec<O>): Adapter<O> {
  const c = spec?.capabilities;
  if (typeof spec?.name !== "string" || spec.name === "") bad("name is missing", 'give it a short name, e.g. name: "toy"');
  if (typeof spec.print !== "function") bad(`${spec.name} has no print`, "write print(model, core, ctx) returning [{ path, contents }]");
  if (c === undefined || !Array.isArray(c.kinds) || c.kinds.some((k) => typeof k !== "string")) bad(`${spec.name} lists no capabilities.kinds`, 'list the kinds it prints, e.g. kinds: ["color", "length"]');
  if (!CASCADES.includes(c.cascade)) bad(`${spec.name}'s cascade is ${JSON.stringify(c.cascade)}`, `use one of ${CASCADES.join(", ")}`);
  // a key this core does not know may be a newer core's: the build notes it (`adapter.unknown-capability`)
  const tier2 = Object.keys(c).find((k) => TIER_2.includes(k));
  if (c.cascade === "tokens" && tier2 !== undefined) bad(`${spec.name} is a token adapter (cascade "tokens") and sets capabilities.${tier2}`, "remove it: a token adapter prints no rules");
  if (spec.api !== undefined && !(Number.isInteger(spec.api) && spec.api > 0)) bad(`${spec.name}'s api is ${JSON.stringify(spec.api)}`, "give the contract level, a whole number from 1");
  if (c.family !== undefined && c.family !== "css") bad(`${spec.name}'s family is ${JSON.stringify(c.family)}`, 'the one family is "css"');
  // a declared code is `<name>.<code>` in the adapter's own area, never a core area, with a level (the config check and `ctx.report` read it) and, when it has a `doc`, a non-empty one
  for (const [k, d] of Object.entries(spec.codes ?? {}))
    if (CORE_AREAS.includes(` ${spec.name} `) || /^([a-z][a-z0-9-]*)\.[a-z][a-z0-9-]* (note|warning|error)$/.exec(`${k} ${d?.level}`)?.[1] !== spec.name || typeof (d.doc ?? k) !== "string" || d.doc === "")
      bad(`${spec.name} declares ${k}`, "give it a level, doc? and its area, not a core area");
  return Object.freeze({ ...spec, [ADAPTER]: true as const }) as Adapter<O>;
}
