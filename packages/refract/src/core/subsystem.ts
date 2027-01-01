// The subsystem hook (ADR 0008 decisions 1-3): a subsystem is `defineSubsystem({ key, schema })`, and `schema` names its
// slots and their kinds. Core composes the slices it is given into the raw theme's grammar (`rawThemeOf`, in
// `grammar/top.ts`) and holds no domain name: a domain is closed to its slots, unless its schema has the `"*"` slot (any
// other name, as the colour domain). Hooks are pure; this file only describes slots and resolves them for a source.
import { foundationMixins } from "./grammar/component.js";
import { fluid, fluidEntry } from "./grammar/fluid.js";
import { scale } from "./grammar/scale.js";
import type { Rounding } from "./grammar/scale.js";
import type { LiteralResult } from "./grammar/literals.js";
import { BASE_KINDS } from "./kinds.js";
import { META } from "./grammar/meta.js";
import { name, RESERVED, tokenName } from "./grammar/names.js";
import { FLUID_NAMES } from "./grammar/reserved-names.js";
import type { ReservedRow } from "./grammar/names.js";
import { tokenNodes } from "./grammar/token.js";
import type { Props, Slot, StepSpec } from "./grammar/token.js";
import type { Source, StructuredHint } from "./grammar/values.js";
import type { Computed, Context, Expr, Rule, ThemeModel, Token } from "./model/types.js";
import type { Message } from "./messages/index.js";
import type { Code } from "./messages/codes.js";
import { bool, choice, nearest, nil, obj, oneOf, opt } from "./schema/builder.js";
import type { AnyNode, Case, DefNode, IssueText, ObjNode, Path, Prop } from "./schema/builder.js";
import { hasOwn, isObj } from "./is-obj.js";

/** A problem with a value, in the words of a message: what is wrong and what to write. */
export interface KindProblem {
  problem: string;
  fix: string;
  /** The message code, when it is not `shape.out-of-range` (a warning a `check` gives: the shadow's pair, `value.shadow-pair`). */
  code?: Code;
}
/** What a kind's `normalize` is given beside the value. */
export interface NormalizeContext {
  /** The raw-theme path of the value. */
  readonly path: string;
  /** The value is an authored literal (a seed): its warnings are reported. */
  readonly seed: boolean;
}
/** What a kind's `normalize` returns: the value (as written or brought in range) and messages by registered code. */
export interface NormalizeResult {
  readonly value: unknown;
  readonly messages?: readonly { readonly code: string; readonly problem: string; readonly fix: string }[];
  /** The value was brought into range (a colour whose chroma was lowered into sRGB): the build reports the count. Set by a kind that lowers; a seed (`seed: true`) is passed as written and says it in its message. */
  readonly mapped?: true;
}
/** What a kind's `check` is given beside the value: the slot's own limits. */
export interface KindCheckSettings {
  readonly min?: number;
  /** Keywords the slot's CSS property cannot take (a slot that takes only lengths): a string among them is a problem. */
  readonly refuses?: readonly string[];
  /** The slot's CSS property takes up to four lengths, and a slash with up to four more (`{ literal: "50% / 10%" }`). */
  readonly multi?: true;
}

/** A printed structured value: text and token references, which every printer prints its own way. */
export type PrintedJoin = Extract<Expr, { kind: "derive" }>;
/**
 * A printed at-rule block (a kind such as keyframes): an optional name and nested declarations, each a model-neutral pair of the property as the theme wrote it (camelCase)
 * and its value as an expression; how a property is spelled and a number gets its unit is the printer's.
 */
export interface PrintedBlock {
  block: { name?: string; steps: { selector: string; declarations: { property: string; value: Expr }[] }[] };
}

/**
 * A kind: what a value of it is. A subsystem declares its kinds once (`defineSubsystem({ kinds })`);
 * core ships the base ones (`kinds.ts`). A slot names its kind (`token("fontWeight")`) and adds only what differs per
 * slot: its generator and setting keys. A later step adds `check`, `print`, `fold` and `normalize` to the same entry.
 */
export interface KindSpec {
  /** The name the model gives this kind's tokens, when it is not the kind's own (`colour` is `color`, as `TypedValue` spells it). */
  model?: string;
  /** For a sub-kind (a base kind with limits and a unit: opacity, letterSpacing): the base kind a function's kind rules read it as (`opacity` is a `number`). */
  base?: string;
  /** For a sub-kind: the numbers it takes, ends included (an opacity: 0 to 1), so a page that moves a token refuses what a build refuses. `subKind(row)` fills it. */
  range?: { readonly min?: number; readonly max?: number };
  /**
   * Reads a text of the kind (a candidate's literal in a function's argument): the value the kind carries, or why the text is not one. Absent: the kind has no text form a function reads.
   */
  parse?: (text: string) => { readonly value: unknown } | { readonly problem: KindProblem };
  /**
   * The kind's own plain cases for a source (`"none"`, a list of layers, a keyword list, a number range), replacing the
   * string, number and list cases of the shared forms; the light/dark pair is built from them (`LiteralResult`).
   */
  literal?: (source: Source) => LiteralResult;
  /** Object cases read as a value before the token form: the shape of a structured kind (a shadow layer), for a source. Atomic when it names a def. */
  structured?: (source: Source) => readonly Case[];
  /** Rows of reserved names for a slot's child and entry names, beside the grammar's own. */
  reserved?: readonly ReservedRow[];
  /** Rows of reserved names for a slot's child and entry names only. */
  childReserved?: readonly ReservedRow[];
  /**
   * How a reference to a token of the kind prints: `"var"` (the default) as `var(--…)`; `"name"` as the token's name (`animation-name: df-spin`),
   * so a mode or a scope that re-values a token of the kind is a build error naming the token (`build.name-kind-revalued`).
   */
  reference?: "var" | "name";
  /** For a `name` kind: what to write instead of a mode, a table, a width or a scope that re-values a token of it (the message's fix). */
  revaluedFix?: string;
  /**
   * A kind written as a number with a unit in a string (`"0.2s"`): the unit its numbers are held in (`base`), each written unit's factor into it, and `bare: "refused"` when a bare
   * number beside a value of the kind has no unit (a function's argument: `add: 50` on a time is an error). Read by the function evaluator and the number printer, so core names no unit.
   */
  units?: { readonly base: string; readonly factors: Readonly<Record<string, number>>; readonly bare?: "refused" };
  /** The kind's values are strings: a `join` builds one. Absent (a keyword, a number, a structured value): a `join` is an error. */
  join?: true;
  /** How a scale of this kind rounds its steps, for the message that denies `precision` (a length scale takes `precision`). */
  rounding?: Rounding;
  /** The message for a child holding only keys that are the kind's own fields or offsets, instead of "one level too deep". */
  childHint?: (keys: string[], path: Path) => IssueText | undefined;
  /**
   * Why a value is not of the kind, or undefined when it is (a pure function; the kind's own check when its `literal` is not enough). Takes the model's literal or a written
   * value. The build calls it on every literal of the kind's tokens and reports the problem text (`checkLiterals`); `settings.min` is the slot's lower bound.
   */
  check?: (value: unknown, settings?: KindCheckSettings) => KindProblem | undefined;
  /**
   * Why a token of the kind cannot be read by a `css` property as that property prints it, one problem per fault and each naming the part of the value (a layer): the validation pass calls it on the token's value and on
   * each mode's, with the value as the model holds it, after the kind of the reference has been checked against the property's (`textShadow` prints no spread).
   */
  readBy?: (value: unknown, property: string) => readonly KindProblem[];
  /** Prints a value: text, a `join` (text and token references) or, for an at-rule kind, a block. Gets the slice's settings (`unit`). */
  print?: (value: unknown, settings: Readonly<Record<string, unknown>>) => string | PrintedJoin | PrintedBlock;
  /** The kind's derivations print resolved outside a live tree (colours). */
  fold?: true;
  /**
   * Brings a value into the range every output can print (colours' sRGB map); called by the tokens stage on each literal, with its path and whether it is a seed (an authored
   * literal), and by the function evaluator on each result (`seed: false`). A seed keeps the value as written and returns the messages the change deserves
   * (`value.colour-mapped` for a seed outside sRGB), reported at the path; a non-seed value in the kind's own form (a colour's resolved value) is returned mapped. Never called by a printer.
   */
  normalize?: (value: unknown, context: NormalizeContext) => NormalizeResult;
}

/** The props of a slot's token form for a source and its kind (value forms differ between a TS and a JSON theme). */
export type PropsFn = (source: Source, kind: KindSpec) => Props;

export interface TokenOptions {
  /** The prefix of the slot's type names (`Length` → `LengthToken`). Default: the kind in PascalCase; a later slot of the kind whose keys differ takes its own slot name in PascalCase (`LetterSpacing`). */
  name?: string;
  /** Keys of the token form beside `base`, `modes`, `when` (a kind's generator and setting keys). */
  extras?: PropsFn;
  /** Keys of a child token in token form beside its five. */
  childExtras?: PropsFn;
  /** Keys of a mode entry beside `base`, `modes`, `when`. */
  entryExtras?: PropsFn;
  /** The token key that holds the slot's seed (`ladder` for a colour): a bare value over it re-seeds in a child theme instead of setting `base`. */
  seed?: string;
  /** The key of the seed's settings object that holds the parent's first seed when a child re-seeds (the merge writes it; the kind's generator reads it). */
  seedKeep?: string;
  /** More data the merge writes beside `seedKeep`, from the parent's seed settings and its first seed (the colours' anchor label: a child that pins the parent's anchor must not move it). The merge reads no colour: the kind does. */
  seedKeepWith?: (parentSettings: unknown, parentSeed: string) => Readonly<Record<string, unknown>> | undefined;
  /** The slot's values may be steps of a named scale (`{ step }`, and a number inside a token that names it): what the token needs, and the message when it doesn't. */
  steps?: StepSpec;
  /** Extras that are child tokens (`on`): a value, or `{ base, modes?, when?, at? }`, in the token and in a mode entry. */
  asChild?: readonly string[];
  /** Rows of reserved names for the slot's token, child and entry names, beside its kind's (typography: `fontFaces` is the domain's, never a child). */
  reserved?: readonly ReservedRow[];
  /** The unit the slot's numbers are in when the token writes no `unit` (`fontSize`: `rem`, `letterSpacing`: `em`; absent: px). Data for the model's literals and the kind's `print`; never part of the types. */
  unit?: string;
  /** The lowest a bare number of the slot may be (`0` where CSS forbids negatives: fontSize, blur, widths, radius, sizes). Data for the kind's `check`; never part of the types. */
  min?: number;
  /** Length keywords (`thin`, `auto`, …) the slot's CSS property cannot take: a literal that is one is an error. Data for the kind's `check`; never part of the types. */
  refuses?: readonly string[];
  /** The slot's CSS property takes up to four lengths, and a slash with up to four more: a `{ literal }` of that form passes the length check. Data for the kind's `check`; never part of the types. */
  multi?: true;
  /** The slot's variable namespace: Tailwind v4's (`color`, `font`, `text`, `spacing`, ...), kebab. A token prints `--<prefix>-<namespace>-<rest>`; absent: the path (`<subsystem>-<slot>`). */
  namespace?: string;
  /** Path hints: synonyms an importer reads to place a foreign token in this slot, each one or more whole path segments, lower-case, dot-joined (`radius`, `border-width`, `border.width`). Neutral data: core checks them at start-up (lower-case segments, none shared by two slots of one kind) and does nothing else with them. */
  hints?: readonly string[];
  /** Weak path hints: generic names (`size`, `width`, `weight`, `z`) an importer tries only when no other hint of any candidate slot matches. Same grammar and uniqueness as `hints`. */
  weakHints?: readonly string[];
}

/** A token slot: a token (a value, or the token form) of a kind. */
export interface TokenSlot extends TokenOptions {
  readonly tag: "token";
  readonly kind: string;
}

/** A key of the slice that is not a token: structure settings, or a loose placeholder until its step types it. */
export interface Setting {
  readonly tag: "setting";
  readonly make: (source: Source) => AnyNode | Prop;
  /** A setting of the theme root (typography's `fontFaces`): a brand may not write it. */
  readonly root?: true;
  /** The code a brand's refusal of a `root` setting carries (default `shape.wrong-form`): typography's `fontFaces` is `shape.face-placement` (C58). */
  readonly placement?: Code;
  /** The setting's written value, normalised, goes into the model's context under `key` (typography's font faces). */
  readonly context?: { readonly key: keyof Context; readonly build: (written: unknown) => unknown };
}

export type SlotSpec = TokenSlot | Setting;
/** Slot name → spec; the key `"*"` is the slot for any other name. */
export type Schema = Readonly<Record<string, SlotSpec>>;

/** Kind name → its entry. */
export type Kinds = Readonly<Record<string, KindSpec>>;

// ---- the hooks (ADR 0008 decision 3)

/** A slice as a hook sees it: its own key of the merged theme, deep-frozen. Never another subsystem's. */
export type Slice = Readonly<Record<string, unknown>>;

/**
 * What core hands a hook beside its slice: a deep-frozen copy (a hook cannot change what the next one sees). The freezing rule: plain data (objects, arrays and
 * primitives) is copied and frozen; functions (`walk`, `report`) are left as they are. Purity is the hook's own: core enforces it for data only.
 */
export interface HookContext {
  /** The subsystem's key. */
  readonly key: string;
  /** The slice's keys that are settings (`typography.fontFaces`), by the schema. */
  readonly settings: Readonly<Record<string, unknown>>;
  readonly breakpoints: Context["breakpoints"];
  readonly containers: Context["containers"];
  readonly modes: Context["modes"];
  /** The font faces, normalised (the `fontFaces` setting's context entry). */
  readonly fontFaces: Context["fontFaces"];
  readonly rootSize: number;
  /** The default walk of this domain for a slice (what core would have made): a `tokens` hook that only changes some tokens starts from it. Its messages are reported. */
  readonly walk: (slice: Slice) => readonly Token[];
  /** Reports a message from the hook (an error stops the build before the adapters); a hook that finds a fault in the theme reports it, a hook that is itself broken throws. */
  readonly report: (message: Message) => void;
}

/**
 * `tokens`: the slice's tokens, with source paths, when the schema's default walk is not enough. Replaces the walk's tokens of this domain in place (registry order is
 * kept); `context.walk(slice)` is the default walk. Every path starts with the key, is unique, and every value is a literal, reference, derivation or structured value.
 */
export type TokensHook = (slice: Slice, context: HookContext) => readonly Token[];

/**
 * `generators`: a named generator for a generator key (`ladder`, `harmony`, `scale`): its derivations of the seed, as tokens, put right after the seed and under the
 * seed's domain. The generator's name in the table is the curve it serves.
 */
export interface GeneratorSpec {
  /** The generator key of the token it serves (`ladder`, `scale`, `harmony`). */
  readonly for: string;
  /** The curve a token's data for this key selects, in every form the theme may write it (`ladder: true`, `scale: 1.25`, `harmony: "triadic"`); the generator named so expands it. Generators of one key share one rule. */
  readonly curveOf: (data: unknown) => string | undefined;
  /** The tokens it makes are seeds of their own (each writes generators too, a harmony's palettes with their ladders): they come after the tokens the seed's other generators make, each right before its own. */
  readonly after?: true;
  /** The words of a printed-name clash (C26) a token this generator made is part of: core finds the clash (two tokens print one variable) and names the variable; the generator says what it is about and how to fix it. Without it the clash is the generic one. */
  readonly clash?: (made: { readonly path: string; readonly seed: string; readonly data: unknown }, other: { readonly path: string; readonly generatedBy?: string }, variable: string) => { readonly problem: string; readonly fix: string };
  /** The key goes with another of the token (`fluid` with `scale`) and makes no token of its own: a mode entry may write it where the token writes only the other. */
  readonly with?: string;
  /** The generator reads the data a mode entry writes for its key (`from.token.overrides[i].generators`) and makes the steps of that cell. Without it, data a mode entry writes for the key is an error naming the generator. */
  readonly modes?: true;
  /** `from` is the seed token itself (its value, overrides and the generator data a mode entry writes) and what its kind says about rounding and limits. */
  readonly expand: (data: unknown, seed: string, context: HookContext, from: GeneratorSeed) => readonly Token[];
}

/** What a generator is given beside the seed's path: the seed as the model holds it, and what its kind says about the steps (`KindSpec.rounding`, `KindSpec.check`). */
export interface GeneratorSeed {
  readonly token: Token;
  /** The step a scale of a number-like kind rounds to (opacity 0.01, a whole ms, an integer); absent for a length (its `precision` decides). */
  readonly roundTo?: number;
  /** The kind's own check of a value of it (an opacity in 0 to 1), with the slot's own limits: the problem, or undefined. */
  readonly check?: (value: unknown) => KindProblem | undefined;
  /** The value of an expression of one-operand derivations (a step) given the values of the tokens it reads, by the one evaluator; undefined where it has none. */
  readonly evaluate: (expr: Expr, values: Readonly<Record<string, FnValue>>) => FnValue | undefined;
  /** A token the theme writes, by path (not the steps generators make): a generator that reads the value of a reference seed follows it. */
  readonly lookup?: (path: string) => Token | undefined;
}

// ---- functions (ADR 0008 decision 3, spec 72 section 4; M1.T3.S5)

/** A value a function reads or returns, with its kind: `{ kind: "number", value: 2 }`, a length in its unit (`{ kind: "length", value: 8, unit: "px" }`), a colour (`value` is the kind's own form). */
export interface FnValue {
  readonly kind: string;
  readonly value: unknown;
  /** A length's unit (a bare number is px). */
  readonly unit?: string;
}
/** The limits of a number: `min` and `max` are inclusive unless `exclusiveMin`. */
export interface RangeSpec {
  readonly min?: number;
  readonly max?: number;
  readonly exclusiveMin?: boolean;
}
/**
 * What a function's argument is, as data (spec 72 section 4). `operand`: one value (`kind`: the kind it must have, `"same"`: the source's); a `{ ref }` and a nested derivation are
 * forms of it where the flags say so. `keys`: an object of numbers, literals only, at least one key. `candidates`: a list of at least `min` values of `kind` (a ref or a literal, never a
 * derivation), or `{ candidates, method?, over? }` with a method from `methods` (the first is the default) and `over` a list of `{ ref }` to more backgrounds of `kind`.
 * `describe` and `fix` are the words of the error.
 */
export type ArgumentSpec =
  | {
      readonly form: "operand";
      readonly describe: string;
      readonly fix: string;
      readonly kind: string;
      readonly ref: boolean;
      readonly derivation: boolean;
      readonly range?: RangeSpec;
      /** What a derived operand is called where `derivation` is false ("a derived opacity"): the message says it gets its own token. */
      readonly derived?: string;
      /** The fix of a length operand where a number is wanted (default: write a plain number). */
      readonly lengthFix?: string;
    }
  | { readonly form: "keys"; readonly describe: string; readonly fix: string; readonly keys: Readonly<Record<string, RangeSpec>> }
  | { readonly form: "candidates"; readonly describe: string; readonly fix: string; readonly kind: string; readonly min: number; readonly methods: readonly string[] };

/** What a function's JS form is given beside its value and argument. */
export interface FnContext {
  /** Px per rem. */
  readonly rootSize: number;
  /** Reports a finding of the function (a registered code): the evaluator puts it at the entry's path. */
  readonly report: (code: string, problem: string, fix?: string) => void;
  /** Hands the evaluator data of this application (`contrast`: the pick and its margin), returned in the chain's result by token path, for a check to read once per token. */
  readonly data: (data: unknown) => void;
}
/**
 * `functions`: a derivation modifier with a typed argument, a kind rule, a JS form and a format-neutral expression node. The kind rule is data: the source must be one of `takes`;
 * an operand's kind is `argument.kind`; the result is `returns` (`"same"`: the source's kind). `js` is self-contained and pure: it gets the value and the resolved argument
 * as plain data (a number, a record of numbers, `{ candidates, method, over? }`) and returns the value of the declared kind; the evaluator checks, resolves and wraps. The source is what the
 * function works on: a transform takes it as its input, and `contrast` takes it as the background and picks the candidate most readable on it.
 */
export interface FunctionSpec {
  /** The kind it returns (`"same"`: the source's). */
  readonly returns: string;
  /** The kinds it takes as its source, in order of preference; absent: any. */
  readonly takes?: readonly string[];
  /** The fix of a source of another kind. */
  readonly sourceFix?: string;
  /** The typed argument; absent: one operand of any kind. */
  readonly argument?: ArgumentSpec;
  /** `false`: the function has no live form: in a live tree (the caller passes the seed's `live`, or an `{ external }` / `{ var }` source) it is an error, `liveFix` the fix. Checked before `js`. */
  readonly live?: false;
  readonly liveFix?: string;
  /** A length operand in px or rem is converted to the source's unit by `rootSize`; any other unit than the source's can only be an expression, not a value. */
  readonly sameUnit?: true;
  /** A length source is given to `js` in px (a rem length is converted by `rootSize`, and back). */
  readonly lengthIn?: "px";
  /**
   * The one source of the function: import-free text of a function declaration named as the function (it takes the value and the argument `js` takes, and returns the value unmapped). The build evaluates this text to get `js`
   * and the derivations module prints it as it is, so the build and the runtime run the same text; a function without `source` can't be used by the derivation data (a build error).
   */
  readonly source?: string;
  /** The self-contained JS form. */
  readonly js: (value: never, argument: never, context: FnContext) => unknown;
  /** The format-neutral node of one application (default: `{ kind: "derive", fn, args: [source, ...operands], params }`); where a CSS-family adapter writes it live. */
  readonly expression?: (source: Expr, operands: readonly Expr[], params?: Readonly<Record<string, string | number | boolean>>) => Expr;
}

/** One short name of a property (spec 72 section 5): `p` for `padding`, `rounded-t` for two corners (`properties`), `blur` around a token's value (`wrap`). A string is the short alone; the rest default to the entry's. */
/** A release of the library, `"0.2.3"`. */
export type Release = `${number}.${number}.${number}`;
export interface CatalogueShort {
  readonly short: string;
  /** The properties a short sets when it sets more than this entry's own (`size`: width and height). */
  readonly properties?: readonly string[];
  /** A CSS function written around the token's value. */
  readonly wrap?: string;
  readonly domains?: readonly string[];
  readonly family?: string;
  /** The keywords of this short, instead of the entry's (`size` has no `screen`). */
  readonly keywords?: Readonly<Record<string, string>>;
  /** Of a short several properties share (`border`, `font`, `text`, `outline`): this property owns the bare short, so its root token prints it (`border`); the others' roots print their CSS name (`border-color`). */
  readonly root?: true;
  /** The release this short came with, where it is not the property's. */
  readonly since?: Release;
}

/**
 * `catalogue`: one CSS property's entry, keyed by its camelCase name (the subsystem that lists it is its owner). `kind` types a `css` value of the property (a reference to a token of another kind is an error);
 * `list` marks the properties that take a list of values; `domains` are the default token domains, ordered; `keywords` map a class name (or, with a short, the keyword after it) to the CSS value.
 */
export interface CatalogueEntry {
  readonly kind?: string;
  readonly list?: true;
  readonly shorts?: readonly (string | CatalogueShort)[];
  readonly keywords?: Readonly<Record<string, string>>;
  readonly domains?: readonly string[];
  readonly family?: string;
  /** Its shorts take a negative (`-mt-md`, `-inset-x-sm`): `apply` reads the value negated, `calc(-1 * …)`. */
  readonly negative?: true;
  /** What a bare number after its shorts means: `"px"` a length (`border-2` is `2px`), `"percent"` a percentage written as a number of the property's scale (`opacity-50` is `0.5`, 0 to 100), `"number"` the number as it is (`font-600`, `z-10`). A token of the property's own domain wins, and one another property reads is an error. Only the rows that say so, but a bare `0` is read on every `length` row. */
  readonly bare?: "px" | "percent" | "number";
  /** The numbers `bare` accepts (`percent` is 0 to 100 unless it says): a lower and an upper bound, and `int` for whole numbers only. A number outside it is an error naming the range. */
  readonly bareRange?: { readonly min?: number; readonly max?: number; readonly int?: true };
  /** Declarations a utility of this row adds when the same `apply` list under the same condition sets none of those properties (`outline-2` adds `outline-style: solid`). */
  readonly implies?: Readonly<Record<string, string>>;
  /** What a name that starts with one of this entry's shorts but reads nothing is told (the words the short takes), in place of the token list (an unknown `outline-*` word). */
  readonly wordsHint?: string;
  /** The release the property's names came with (`"0.2.3"`); left out, they count as the first ones'. Where a name meets one of an earlier release, a token's or a keyword's, or a component's class, the earlier one keeps it and the build says so. */
  readonly since?: Release;
}

/** `structures`: owner data from the slice's settings (rules in core's shape, in generation order: core's order pass assigns `order` and `tier` later; until then each rule has its own). Brands do not run it. */
export type StructuresHook = (slice: Slice, context: HookContext) => readonly Rule[];

/** What the values stage knows beyond the model's `computed` and `cells`: what its evaluator saw. Read by a check; it recomputes nothing. */
export interface ValuesQuery {
  /** The tokens where the map happened: a literal, or the end of a chain, lowered into the kind's range (a colour mapped into sRGB), in any cell. A token that only reads one is not here. */
  readonly mapped: ReadonlySet<string>;
  /** Each chain end the map moved, once per token and value: the value as the build holds it (mapped) and the end value before the map. A live expression is read over the printed seed, and the browser clips its end per channel. */
  readonly ends: readonly { readonly token: string; readonly mapped: Computed; readonly unmapped: Computed }[];
  /** The cells where the map happened (`mapped`, per mode combination): the token and the modes it varies by, each at its value there (`{}` for a token with none), once each. A run's own cells: a brand-mode brand's are in its query, under `brands` of the theme's. */
  readonly cells: readonly { readonly token: string; readonly modes: Readonly<Record<string, string | boolean>> }[];
  /** In the theme's query: each brand-mode brand's own query, by name (`check --list` reads the brands' mapped cells). */
  readonly brands?: Readonly<Record<string, ValuesQuery>>;
  /** In a brand's query: the theme's, to report only what the brand changes. */
  readonly theme?: ValuesQuery;
  /** What the functions handed back (`context.data`), by the token whose chain ran it, once per cell. */
  readonly data: readonly { readonly token: string; readonly path: string; readonly data: unknown; /** The mode combination the value was computed in, where it is not the defaults. */ readonly modes?: Readonly<Record<string, string | boolean>> }[];
  /** The token is a live seed, or reads one (it is in a live seed's tree). */
  readonly live: (path: string) => boolean;
}

/** What `checks` read: the finished model, frozen. */
export interface CheckQuery {
  readonly model: ThemeModel;
  /** What the values stage saw (see `ValuesQuery`); absent where a run has no values stage. */
  readonly values?: ValuesQuery;
  /** PROVISIONAL (removed in , when component rules join the model and C56 reads the rules): the merged raw theme (of the brand, in a brand's run), frozen, for a check about what the model does not hold yet (a component's `css`). */
  readonly theme: Readonly<Record<string, unknown>>;
  /** Set in a brand's own run: the brand's name. A check about the theme as a whole (a face no token names) skips it. */
  readonly brand?: string;
  /** In the theme's run: each brand's tokens, for a check that must count a brand's use (a family only a brand names). */
  readonly brands?: readonly { readonly name: string; readonly tokens: readonly Token[] }[];
}
/** `checks`: findings on the finished model. PROVISIONAL: the query is `{ model }` until core's query lands. A brand's build reports run on its own model. A build report joins every build's messages; an audit runs only on demand. */
export interface CheckSpec {
  readonly sort: "build" | "audit";
  readonly run: (query: CheckQuery) => readonly Message[];
}

export interface Subsystem<K extends string = string, S extends Schema = Schema> {
  readonly key: K;
  readonly schema: S;
  /** The kinds this subsystem declares; a slot's kind is looked up here, then in core's base kinds. */
  readonly kinds?: Kinds;
  readonly tokens?: TokensHook;
  readonly generators?: Readonly<Record<string, GeneratorSpec>>;
  readonly functions?: Readonly<Record<string, FunctionSpec>>;
  readonly catalogue?: Readonly<Record<string, CatalogueEntry>>;
  readonly structures?: StructuresHook;
  readonly checks?: Readonly<Record<string, CheckSpec>>;
}

/** The eight hooks, in the order the output table lists them. */
export const HOOKS = ["schema", "kinds", "tokens", "generators", "functions", "catalogue", "structures", "checks"] as const satisfies readonly (keyof Subsystem)[];
export type HookName = (typeof HOOKS)[number];

/** `token("shadow")` names the slot's kind. */
export const token = (kind: string, options: TokenOptions = {}): TokenSlot => ({ tag: "token", kind, ...options });

/** A non-token key of the slice. */
export const setting = (make: (source: Source) => AnyNode | Prop, o: { root?: true; placement?: Code; context?: Setting["context"] } = {}): Setting => ({ tag: "setting", make, ...(o.root && { root: true as const }), ...(o.placement && { placement: o.placement }), ...(o.context && { context: o.context }) });

export interface KeyOptions {
  /** The scale key: `"length"` slots take `precision`, the others round by their kind (`KindSpec.rounding`). */
  scale?: "length" | "other";
  unit?: readonly string[];
  live?: boolean;
  /** `true`: the `fluid` key of a token; `"entry"`: of a mode entry (it may also be `null`). */
  fluid?: boolean | "entry";
}

const NO_FLUID: ReservedRow = { names: FLUID_NAMES, why: "a scaled length slot's key" };

/** A `unit` outside a slot's list, with the reason: em is letterSpacing's (it follows the font size); rem and px are the lengths' (rem follows `rootSize`). */
const unitMessage = (units: readonly string[]) => (v: unknown): IssueText => {
  const list = units.join(" or ");
  const why = v === "em" ? "em is letterSpacing's unit (it follows the font size); lengths take px, or rem to follow rootSize" : v === "rem" && units.includes("em") ? "letterSpacing takes em, which already follows the font size, or px" : `a length slot prints ${list}`;
  return { problem: `${JSON.stringify(v)} is not a unit of this slot: ${why}`, fix: `write ${units.map((u) => JSON.stringify(u)).join(" or ")}`, code: "shape.out-of-range" };
};

const keySets = new Map<string, PropsFn>();
/**
 * The generator and setting keys a kind takes beside `base`, `modes`, `when`, as one function made once per option set,
 * so slots written with equal options share one set of type names. `fluid` is `grammar/fluid.ts`'s. `at` is core's (every slot takes it).
 */
export const keys = (o: KeyOptions): PropsFn => {
  const id = JSON.stringify([o.scale, o.unit, o.live, o.fluid]);
  let fn = keySets.get(id);
  if (!fn) {
    const byKind = new Map<KindSpec, Record<string, Prop>>();
    fn = (_source, kind) => {
      let props = byKind.get(kind);
      if (!props) {
        props = {};
        if (o.scale) props["scale"] = opt(scale(o.scale === "length", kind.rounding));
        if (o.unit) props["unit"] = opt(oneOf([...o.unit], { msg: unitMessage(o.unit) }));
        if (o.live) props["live"] = opt(bool());
        if (o.fluid) props["fluid"] = opt(o.fluid === "entry" ? fluidEntry : fluid);
        byKind.set(kind, props);
      }
      return props;
    };
    keySets.set(id, fn);
  }
  return fn;
};

const pascal = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const slotName = (k: string, nameNode = name({ reserved: [RESERVED.mixins] })): void => {
  const issues: unknown[] = [];
  if (k === "mixins") throw new Error('defineSubsystem: "mixins" is reserved in every slice (core owns it)');
  if (k.startsWith("$")) throw new Error(`defineSubsystem: "${k}" is a metadata key, not a slot`);
  nameNode.check(k, [], issues as never);
  if (issues.length > 0) throw new Error(`defineSubsystem: "${k}" is not a valid slot name`);
};

/** What a token slot says about its numbers, by `<key>.<slot>` (`typography.fontSize` → `{ unit: "rem" }`): data the model's walk, the kind's `check` and `print` read. */
export interface SlotData {
  unit?: string;
  min?: number;
  refuses?: readonly string[];
  multi?: true;
}
/** What a kind's `check` is given of its slot: the lower bound and the refused keywords, where the slot says them. */
export const checkSettings = (slot: SlotData | undefined): KindCheckSettings => ({ ...(slot?.min !== undefined && { min: slot.min }), ...(slot?.refuses !== undefined && { refuses: slot.refuses }), ...(slot?.multi !== undefined && { multi: slot.multi }) });
export function slotData(subsystems: readonly Subsystem[]): Record<string, SlotData> {
  const out: Record<string, SlotData> = {};
  for (const sub of subsystems)
    for (const [k, sp] of Object.entries(sub.schema)) {
      if (sp.tag !== "token" || (sp.unit === undefined && sp.min === undefined && sp.refuses === undefined && sp.multi === undefined)) continue;
      if (k === "*") throw new Error(`${sub.key}.*: a "*" slot takes no unit or min (its tokens are named by the theme)`);
      out[`${sub.key}.${k}`] = { ...(sp.unit !== undefined && { unit: sp.unit }), ...(sp.min !== undefined && { min: sp.min }), ...(sp.refuses !== undefined && { refuses: sp.refuses }), ...(sp.multi !== undefined && { multi: sp.multi }) };
    }
  return out;
}
/** The variable namespace of each token slot that names one, by `<key>.<slot>` (`typography.fontSize` → `text`) or `<key>` for a `"*"` slot (`colors` → `color`): core reads it, never a domain's name. */
export function namespaceTable(subsystems: readonly Subsystem[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const sub of subsystems)
    for (const [k, sp] of Object.entries(sub.schema)) if (sp.tag === "token" && sp.namespace !== undefined) out[k === "*" ? sub.key : `${sub.key}.${k}`] = sp.namespace;
  return out;
}
/** The default unit of each length slot that has one (`typography.fontSize` → `rem`): what the model's token walk reads for a number written with no `unit`. */
export function unitDefaults(subsystems: readonly Subsystem[]): Record<string, string> {
  return Object.fromEntries(Object.entries(slotData(subsystems)).flatMap(([k, d]) => (d.unit !== undefined ? [[k, d.unit]] : [])));
}
/** What `print` needs of a slot: its unit (the token's written `unit`, else the slot's default) and the theme's `rootSize`. `token` is the slot's raw token as written. */
export function printSettingsOf(slot: TokenSlot, token: unknown, context: Pick<Context, "rootSize">): { unit?: string; rootSize: number } {
  const written = isObj(token) && typeof token["unit"] === "string" ? token["unit"] : undefined;
  const unit = written ?? slot.unit;
  return { ...(unit !== undefined && { unit }), rootSize: context.rootSize };
}

const KIND_KEYS = ["model", "literal", "structured", "reserved", "childReserved", "join", "rounding", "range", "childHint", "check", "print", "fold", "normalize", "reference", "revaluedFix", "base", "parse", "readBy", "units"];
const KIND_FUNCTIONS = ["literal", "structured", "childHint", "check", "print", "normalize", "parse", "readBy"];
/** A function's `argument`: a known form with its own parts (a kind for an operand or candidates, keys for `keys`, methods and a minimum for candidates). */
function argumentOk(a: unknown): boolean {
  if (!isObj(a)) return false;
  const text = (k: string): boolean => typeof a[k] === "string" && (a[k] as string) !== "";
  if (!text("describe") || !text("fix")) return false;
  if (a["form"] === "operand") return text("kind") && typeof a["ref"] === "boolean" && typeof a["derivation"] === "boolean";
  if (a["form"] === "keys") return isObj(a["keys"]) && Object.keys(a["keys"]).length > 0;
  if (a["form"] === "candidates") return text("kind") && Array.isArray(a["methods"]) && a["methods"].length > 0 && a["methods"].every((m) => typeof m === "string" && m !== "") && Number.isInteger(a["min"]) && (a["min"] as number) >= 1;
  return false;
}

const isFn = (v: unknown): boolean => typeof v === "function";

/** A hook that is wrong is a programming error found at start-up: the message names the subsystem and the hook. */
function checkHooks(sub: Record<string, unknown>): void {
  const key = String(sub["key"]);
  const bad = (hook: string, why: string): never => {
    throw new Error(`defineSubsystem: ${key}.${hook}: ${why}`);
  };
  for (const h of Object.keys(sub)) {
    if (!(HOOKS as readonly string[]).includes(h) && h !== "key") {
      const near = nearest(h, [...HOOKS]);
      bad(h, `unknown hook${near ? ` (did you mean "${near}"?)` : ""}; the hooks are ${HOOKS.join(", ")}`);
    }
  }
  if (!isObj(sub["schema"])) bad("schema", "required: an object of slots");
  if (sub["kinds"] !== undefined) {
    if (!isObj(sub["kinds"])) bad("kinds", "an object of kind entries");
    for (const [k, e] of Object.entries(sub["kinds"] as Record<string, unknown>)) {
      if (!isObj(e)) bad(`kinds.${k}`, "a kind entry is an object");
      for (const f of Object.keys(e as object)) {
        if (!KIND_KEYS.includes(f)) bad(`kinds.${k}`, `unknown field "${f}"${nearest(f, KIND_KEYS) ? ` (did you mean "${nearest(f, KIND_KEYS)}"?)` : ""}`);
        if (KIND_FUNCTIONS.includes(f) && !isFn((e as Record<string, unknown>)[f])) bad(`kinds.${k}.${f}`, "a function");
      }
      if ((e as Record<string, unknown>)["fold"] !== undefined && (e as Record<string, unknown>)["fold"] !== true) bad(`kinds.${k}.fold`, "true, or absent");
      const ref = (e as Record<string, unknown>)["reference"];
      if (ref !== undefined && ref !== "var" && ref !== "name") bad(`kinds.${k}.reference`, '"var", "name", or absent');
    }
  }
  for (const h of ["tokens", "structures"] as const) {
    const fn = sub[h];
    if (fn === undefined) continue;
    if (!isFn(fn)) bad(h, "a function (slice, context)");
    if ((fn as (...a: unknown[]) => unknown).length > 2) bad(h, `takes the slice and the context only, not ${(fn as (...a: unknown[]) => unknown).length} arguments`);
  }
  const table = (h: string, shape: string, ok: (e: Record<string, unknown>) => boolean): void => {
    const t = sub[h];
    if (t === undefined) return;
    if (!isObj(t)) return bad(h, `an object of name → entry ${shape}`);
    for (const [n, e] of Object.entries(t)) if (!isObj(e) || !ok(e)) bad(`${h}.${n}`, `an entry is ${shape}`);
  };
  table("generators", "{ for: string, curveOf: function, expand: function }", (e) => typeof e["for"] === "string" && isFn(e["curveOf"]) && isFn(e["expand"]));
  table("functions", "{ returns: string, js: function }", (e) => typeof e["returns"] === "string" && isFn(e["js"]));
  if (isObj(sub["functions"])) for (const [n, e] of Object.entries(sub["functions"] as Record<string, Record<string, unknown>>)) if (isObj(e) && e["argument"] !== undefined && !argumentOk(e["argument"])) bad(`functions.${n}.argument`, "a schema of form operand (kind, ref, derivation), keys (keys, at least one) or candidates (kind, min of 1 or more, methods, at least one), each with describe and fix");
  table("catalogue", "an object", () => true);
  table("checks", '{ sort: "build" | "audit", run: function }', (e) => (e["sort"] === "build" || e["sort"] === "audit") && isFn(e["run"]));
}

const HINT = /^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*)*$/;
/** The path hints (strong and weak) of the subsystems' token slots are kebab-case whole segments joined by `.`, and a hint names one slot of all the subsystems', whatever its kind (one DTCG type reaches slots of several kinds): a programming error, naming the subsystem, the slot and the hint. */
export function checkHints(subsystems: readonly Subsystem[]): void {
  const seen = new Map<string, string>();
  for (const sub of subsystems)
    for (const [k, sp] of Object.entries(sub.schema)) {
      if (sp.tag !== "token") continue;
      const where = k === "*" ? sub.key : `${sub.key}.${k}`;
      for (const h of [...(sp.hints ?? []), ...(sp.weakHints ?? [])]) {
        if (typeof h !== "string" || !HINT.test(h)) throw new Error(`defineSubsystem: ${where}: the path hint ${JSON.stringify(h)} is not kebab-case whole segments (lower-case letters and digits joined by \`-\`, segments joined by \`.\`)`);
        const other = seen.get(h);
        if (other !== undefined) throw new Error(`defineSubsystem: ${where}: the path hint ${JSON.stringify(h)} is ${other === where ? "listed twice" : `also on ${other}`}; a hint names one slot`);
        seen.set(h, where);
      }
    }
}
export function defineSubsystem<const K extends string, const S extends Schema>(subsystem: Subsystem<K, S>): Subsystem<K, S> {
  slotName(subsystem.key);
  checkHooks(subsystem as unknown as Record<string, unknown>);
  for (const k of Object.keys(subsystem.schema)) if (k !== "*") slotName(k);
  for (const [k, sp] of Object.entries(subsystem.schema))
    if (sp.tag === "token" && sp.namespace !== undefined && !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(sp.namespace)) throw new Error(`defineSubsystem: ${subsystem.key}.${k}: the namespace ${JSON.stringify(sp.namespace)} is not kebab-case (lowercase letters, digits and \`-\`, a letter first)`);
  checkHints([subsystem]);
  slotData([subsystem]); // a "*" slot with a unit or a min is an error here, not a silent skip
  return subsystem;
}

/** The entry of a kind: the subsystem's own, then core's base kinds. An unknown kind is a programming error, found when the grammar is composed. */
export function kindOf(sub: Subsystem, kind: string, where: string): KindSpec {
  const own = sub.kinds && hasOwn(sub.kinds, kind) ? sub.kinds[kind] : undefined;
  const found = own ?? (hasOwn(BASE_KINDS, kind) ? BASE_KINDS[kind as keyof typeof BASE_KINDS] : undefined);
  if (found) return found;
  const near = nearest(kind, [...Object.keys(sub.kinds ?? {}), ...Object.keys(BASE_KINDS)]);
  throw new Error(`${where}: unknown kind ${JSON.stringify(kind)}${near ? ` (did you mean ${JSON.stringify(near)}?)` : ""}; declare it in the subsystem's kinds, or use one of core's: ${Object.keys(BASE_KINDS).join(", ")}`);
}

/** Every object a node can be, through choices and definitions (not into an object's keys): the seed's settings object is one of them. */
function objectsOf(n: AnyNode, seen = new Set<AnyNode>()): ObjNode[] {
  if (seen.has(n)) return [];
  seen.add(n);
  if (n.tag === "obj") return [n];
  if (n.tag === "def") return objectsOf(n.get(), seen);
  if (n.tag === "choice") return n.cases.flatMap(([, c]) => objectsOf(c, seen));
  return [];
}
/** A slot whose merge writes `seedKeep` into its seed's settings must list that key as `internal` there: the author's file refuses it and the schema leaves it out. A programming error, found when the slot is resolved. */
function assertSeedKeepInternal(spec: TokenSlot, extras: unknown, where: string): void {
  const seed = spec.seed !== undefined && isObj(extras) ? (extras as Record<string, unknown>)[spec.seed] : undefined;
  const node = isObj(seed) && "node" in (seed as object) ? ((seed as { node: AnyNode }).node) : (seed as AnyNode | undefined);
  if (!node || !objectsOf(node).some((o) => o.opts.internal?.includes(spec.seedKeep!))) throw new Error(`${where}: seedKeep ${JSON.stringify(spec.seedKeep)} must be listed in the \`internal\` keys of the settings object of the seed ${JSON.stringify(spec.seed)}, so the author's file refuses it and the published schema leaves it out`);
}

const same = (a: TokenSlot, b: TokenSlot): boolean => a.kind === b.kind && a.extras === b.extras && a.childExtras === b.childExtras && a.entryExtras === b.entryExtras && a.steps === b.steps && a.asChild === b.asChild && a.reserved === b.reserved && a.seed === b.seed && a.seedKeep === b.seedKeep && a.seedKeepWith === b.seedKeepWith;

interface Variant {
  spec: TokenSlot;
  name: string;
  bySource: Map<string, Slot>;
}

/** Resolves slot specs for a source, one `Slot` per type-name prefix (slots with the same kind and options share their defs). */
export class SlotTable {
  private readonly variants = new Map<string, Variant[]>();
  /** Key → the slots that take it (their key, or the domain's for a `"*"` slot), in schema order: the composed slices say which slot takes which key. */
  private readonly takers = new Map<string, string[]>();
  /** The domains whose `"*"` slot holds their tokens (`colors`). */
  private readonly stars = new Set<string>();
  /** The structured kinds the composed slots hold, for the hint a `css` declaration gives (data from the slices; nothing is registered anywhere else). */
  readonly structured: StructuredHint[] = [];

  /** The message for a generator or setting key written on a slot that doesn't take it (`typography.fontWeight.scale`); undefined elsewhere. */
  private readonly denied = (v: string, path: Path): IssueText | undefined => {
    const takers = this.takers.get(v);
    if (!takers || path.length !== 3) return undefined;
    const domain = String(path[0]);
    const star = this.stars.has(domain);
    const label = star ? domain : String(path[1]);
    if (takers.includes(label)) return undefined;
    const list = `${takers.slice(0, 4).join(", ")}${takers.length > 4 ? ", …" : ""}`;
    if (v === "fluid") return { problem: `${label} takes no fluid`, fix: `fluid needs a scaled length slot (${list}); write the child under another name`, code: "name.reserved" };
    return {
      problem: star ? `${domain} tokens take no ${v}` : `${label} takes no ${v}`,
      fix: `${v} belongs to ${list}; remove it from ${star ? "this token" : label}, or write the child under another name`,
      code: "name.reserved",
    };
  };

  /** `key` is the slot's own key in its schema (`letterSpacing`): a slot whose keys differ from an earlier slot of its kind takes it as its type-name prefix (`LetterSpacingToken`). */
  slot(spec: TokenSlot, kind: KindSpec, source: Source, where: string, key: string, domain: string, lengths = false): Slot {
    const base = spec.name ?? pascal(spec.kind);
    const list = this.variants.get(base) ?? [];
    this.variants.set(base, list);
    let hit = list.find((v) => same(v.spec, spec));
    if (!hit) {
      // Same kind, different keys (two length slots with another `unit`): the later one takes its slot's own name as the prefix, never a number. An explicit name may not clash.
      if (list.length > 0 && spec.name) throw new Error(`${where}: two slots with different options would both emit the type names "${base}…"; pass a distinct name to token()`);
      const own = key === "" || key === "*" ? "" : pascal(key);
      if (list.length > 0 && (own === "" || [...this.variants.values()].some((vs) => vs.some((v) => v.name === own)))) throw new Error(`${where}: two slots of kind "${spec.kind}" with different options need distinct slot names for their type names`);
      list.push((hit = { spec, name: list.length === 0 ? base : own, bySource: new Map() }));
    }
    const memoKey = `${source}:${lengths}`;
    let slot = hit.bySource.get(memoKey);
    const label = key === "*" ? domain : key;
    if (key === "*") this.stars.add(domain);
    if (!slot) {
      const extras = spec.extras?.(source, kind);
      if (spec.seedKeep !== undefined) assertSeedKeepInternal(spec, extras, where);
      slot = {
        name: hit.name,
        kind: spec.kind,
        ...(kind.model && { model: kind.model }),
        // keys of the token that set how it reads, not generators: the core ones (`live`, `unit`) and the one that names the palette steps
        settings: [...Object.keys(extras ?? {}).filter((k) => k === "live" || k === "unit"), ...(spec.steps ? [spec.steps.needs] : [])],
        ...(!kind.join && { noJoin: true as const }),
        ...(extras && { extras }),
        ...(extras && "fluid" in extras && { fluid: true as const }),
        ...(spec.childExtras && { childExtras: spec.childExtras(source, kind) }),
        ...(spec.entryExtras && { entryExtras: spec.entryExtras(source, kind) }),
        ...(spec.steps && { steps: spec.steps }),
        ...(spec.seed && { seed: spec.seed }),
        ...(spec.seedKeep && { seedKeep: spec.seedKeep }),
        ...(spec.seedKeepWith && { seedKeepWith: spec.seedKeepWith }),
        ...(spec.asChild && { asChild: spec.asChild }),
        // In a domain with a fluid slot, a slot with no `fluid` key reserves the name (`colors.fluid` stays a name; ADR 0002 d4), so `fluid` there says where it goes (`denied`) instead of being a child.
        reserved: [...(kind.reserved ?? []), ...(spec.reserved ?? []), ...(extras && "scale" in extras ? [RESERVED.scaleSeedChild] : []), ...(lengths && !(extras && "fluid" in extras) ? [NO_FLUID] : [])],
        ...(kind.childReserved && { childReserved: kind.childReserved }),
        ...(kind.structured && { structured: kind.structured(source) }),
        ...(kind.literal && { literal: kind.literal(source) }),
        ...(kind.childHint && { childHint: kind.childHint }),
        denied: this.denied,
      };
      hit.bySource.set(memoKey, slot);
    }
    for (const k of Object.keys(slot.extras ?? {})) {
      const list = this.takers.get(k) ?? [];
      this.takers.set(k, list);
      if (!list.includes(label)) list.push(label);
    }
    return slot;
  }
}

/**
 * One subsystem's domain for a source: `{ mixins?, <slots and settings>, $description?, $extensions? }`. Closed to its
 * slots, unless the schema has `"*"` (every other name is a token of that slot).
 */
export function domainOf(source: Source, sub: Subsystem, table: SlotTable): ObjNodeOf {
  const props: Record<string, AnyNode | Prop> = { mixins: opt(foundationMixins(source)) };
  let rest: Slot | undefined;
  // A domain with a scaled length slot (one that takes `fluid`) is a length domain.
  const lengths = Object.entries(sub.schema).some(([k, sp]) => sp.tag === "token" && "fluid" in (sp.extras?.(source, kindOf(sub, sp.kind, `${sub.key}.${k}`)) ?? {}));
  for (const [k, spec] of Object.entries(sub.schema)) {
    const where = `${sub.key}.${k}`;
    if (spec.tag === "setting") {
      if (k === "*") throw new Error(`${where}: the "*" slot is a token slot`);
      props[k] = opt(spec.make(source) as AnyNode); // `opt` takes a node or a prop
    } else if (k === "*") rest = table.slot(spec, kindOf(sub, spec.kind, where), source, where, "*", sub.key, lengths);
    else {
      const slot = table.slot(spec, kindOf(sub, spec.kind, where), source, where, k, sub.key, lengths);
      props[k] = opt(tokenNodes(slot, source).token as DefNode);
      for (const r of slot.reserved ?? []) if (r.field && !table.structured.some((x) => x.where === where)) table.structured.push({ where, noun: r.noun ?? slot.kind ?? k, names: r.names, fields: Object.keys(r.messages ?? {}) });
    }
  }
  const listed = ["mixins", ...Object.keys(sub.schema).filter((k) => k !== "*")];
  return obj(
    { ...props, ...META },
    rest
      ? { rest: { key: tokenName(rest.reserved), value: tokenNodes(rest, source).token }, kebabUnique: true, where: sub.key, what: `the ${sub.key} domain` }
      : { where: `${sub.key} (keys: ${listed.join(", ")})`, what: `the ${sub.key} domain` },
  );
}
type ObjNodeOf = ReturnType<typeof obj>;

/** The token slots of a domain that have a `fluid` field (the scaled length slots; `*` is the domain's token slot): where a brand may write `fluid: null`. */
export function fluidSlotsOf(source: Source, sub: Subsystem): string[] {
  return Object.entries(sub.schema)
    .filter(([k, sp]) => sp.tag === "token" && "fluid" in (sp.extras?.(source, kindOf(sub, sp.kind, `${sub.key}.${k}`)) ?? {}))
    .map(([k]) => k);
}

/** What a brand says of a key it may not write: `root` settings are the theme root's, the rest are rules. */
const BRAND_TOKENS_ONLY: IssueText = { problem: "a brand changes token values only", fix: "make it a child file with a themes entry" };
const brandRoot = (domain: string, key: string, code?: Code): IssueText => ({
  ...(code && { code }),
  problem: `"${key}" is set once, at the theme root (${domain}.${key})`,
  fix: `move it to ${domain}.${key} in the theme; a brand changes which values tokens take, not what the root declares`,
});

/**
 * One subsystem's domain as a brand writes it: its token slots in their child (partial) form, nothing else. `mixins` and
 * the settings are refused with the rule (so the types hold only the slots). Run on the slots `domainOf` made, so a slot-name clash is found there.
 */
export function brandDomainOf(source: Source, sub: Subsystem, table: SlotTable): ObjNodeOf {
  const props: Record<string, AnyNode | Prop> = {};
  const deny: Record<string, IssueText> = { mixins: BRAND_TOKENS_ONLY };
  let rest: Slot | undefined;
  // null is read here so the brand's refine can say why it is refused (a brand changes values, Q575); the type admits it.
  const child = (slot: Slot): AnyNode => choice([[{ type: "null" }, nil()], [{ else: true }, tokenNodes(slot, source).token.partial()]]);
  const lengths = Object.entries(sub.schema).some(([k, sp]) => sp.tag === "token" && "fluid" in (sp.extras?.(source, kindOf(sub, sp.kind, `${sub.key}.${k}`)) ?? {}));
  for (const [k, spec] of Object.entries(sub.schema)) {
    const where = `${sub.key}.${k}`;
    if (spec.tag === "setting") deny[k] = spec.root ? brandRoot(sub.key, k, spec.placement) : BRAND_TOKENS_ONLY;
    else if (k === "*") rest = table.slot(spec, kindOf(sub, spec.kind, where), source, where, "*", sub.key, lengths);
    else props[k] = opt(child(table.slot(spec, kindOf(sub, spec.kind, where), source, where, k, sub.key, lengths)));
  }
  const common = { deny, tsDeny: [] as string[] };
  return obj(
    { ...props, ...META },
    rest
      ? { ...common, rest: { key: tokenName(rest.reserved), value: child(rest) }, kebabUnique: true, where: sub.key, what: `the ${sub.key} domain of a brand` }
      : { ...common, where: `${sub.key} of a brand (keys: ${Object.keys(props).join(", ")})`, what: `the ${sub.key} domain of a brand` },
  );
}

/** The context keys core builds itself: a setting's `context` may not use one. */
export const CORE_CONTEXT_KEYS: readonly string[] = ["breakpoints", "containers", "modes", "vocabulary", "kinds", "axes", "rootSize", "queryUnit", "external"];

/** What the settings of the subsystems put in the context (`Setting.context`), from the merged raw theme: the keys the settings name, each from its written value. */
export function settingsContext(subsystems: readonly Subsystem[], merged: Readonly<Record<string, unknown>>): Partial<Context> {
  const out: Record<string, unknown> = {};
  for (const sub of subsystems) {
    const slice = merged[sub.key];
    for (const [k, spec] of Object.entries(sub.schema))
      if (spec.tag === "setting" && spec.context) out[spec.context.key] = spec.context.build(typeof slice === "object" && slice !== null ? (slice as Record<string, unknown>)[k] : undefined);
  }
  return out as Partial<Context>;
}
