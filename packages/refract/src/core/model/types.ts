// The theme model's types (ADR 0001 decisions 1-5, ADR 0004 decisions 6-7, ADR 0010 decision 10): three parts (context, tokens,
// rules), one canonical condition shared by tokens and rules, and an expression type that holds no CSS text. Shaped to what the
// resolve spike needed (scratch/probes-0.2/p8-rn, M0b.T1.S1: Q588-Q590). Types, `BANDS` and the value guards; the build returns
// `{ model, messages }` (a later step), so the model holds no messages. "kind" below is always a value's kind (length, color, shadow, ...).
/** A raw-theme path (conventions C9) a model entry came from, `components.button.parts.root.when[0]`. */
export type Source = string;

// ---- values and expressions

/** Every CSS length unit; viewport and container units have no cascade-free form (ADR 0010 decision 10). */
export type LengthUnit =
  | "px" | "rem" | "em" | "%" | "ch" | "ex" | "lh" | "rlh" | "cap" | "ic" | "pt" | "pc" | "cm" | "mm" | "in"
  | "vw" | "vh" | "vi" | "vb" | "vmin" | "vmax" | "svw" | "svh" | "lvw" | "lvh" | "dvw" | "dvh"
  | "cqw" | "cqh" | "cqi" | "cqb" | "cqmin" | "cqmax";

/** A value with its kind (ADR 0008 decision 3; ADR 0010 decision 10). The last member is a subsystem kind registered through the `kinds` hook. */
export type TypedValue =
  | { kind: "length"; value: number; unit: LengthUnit }
  | { kind: "number"; value: number }
  /** `"#rrggbb"` or `"rgb(r g b / a)"`, resolved and mapped by the build. */
  | { kind: "color"; value: string }
  /** Keywords, angles and other strings. */
  | { kind: "string"; value: string }
  | { kind: string; value: unknown };

/** The derivation functions core ships (the raw theme's helpers). */
export type CoreDeriveFn = "add" | "adjust" | "alpha" | "contrast" | "multiply" | "pow" | "round" | "shift";
/** A derivation function's name: a core one, or one a subsystem's `derivations` hook adds (ADR 0008), so the set is open. */
export type DeriveFn = CoreDeriveFn | (string & {});

/** What a value is, as data, never a CSS string (ADR 0001 decision 3, ADR 0010 decision 10). A derivation's named arguments are `params`. */
export type Expr =
  | { kind: "literal"; value: TypedValue }
  | { kind: "ref"; path: string }
  /** A component-local variable (`vars`), by its path (`components.button.pad`). */
  | { kind: "local"; path: string }
  /** A variable a parent theme owns. */
  | { kind: "external"; name: string }
  /** Any CSS variable, by name, with an optional fallback. */
  | { kind: "var"; name: string; fallback?: Expr }
  | { kind: "derive"; fn: DeriveFn; args: readonly Expr[]; params?: Readonly<Record<string, string | number | boolean>> }
  /** A structured value of a registered kind (shadow, transition, ...): layers of named fields, each an expression. */
  | { kind: "struct"; valueKind: string; layers: readonly Readonly<Record<string, Expr>>[] };

// ---- conditions

/** A breakpoint or container range; `"md"` is `{ min: "md" }` (ADR 0002 decision 13). Names are the theme's, not resolved here. */
export interface Range {
  min?: string;
  max?: string;
  only?: string;
}
/** An environment condition: a name (`reduced-motion`, `forced-colors`, ...) or a text direction. */
export type Env = string | { dir: "rtl" | "ltr" };

/** A set of states: all of `all`, one of `any`, none of `not`. Lists are sorted and unique in the canonical form. */
export interface StateSet {
  all?: readonly string[];
  any?: readonly string[];
  not?: readonly string[];
}
/** What `has` and `within.has` read of a descendant, and the base of a `within` (ADR 0004 decision 4): state, aria and axis. `part` is qualified (`button.input`). */
export interface Subject {
  part?: string;
  state?: StateSet;
  aria?: Readonly<Record<string, string>>;
  axis?: Readonly<Record<string, string>>;
}
/** An ancestor part's state (ADR 0004 decision 4). */
export interface Within extends Subject {
  /** Qualified with its component (`button.root`), so `"root"` and `"button.root"` are one identity. */
  part: string;
  /** A descendant of the ancestor part. */
  has?: Subject;
  /** An integer >= 1: a print setting of the read, not part of the identity (ADR 0004 decision 6). */
  depth?: number;
  disabled?: true;
}

/**
 * The canonical condition: one object shared by tokens (`overrides`) and rules (ADR 0001 decision 2). Every field is optional;
 * `{}` is the base. Keys in the order of `MODEL_CONDITION_KEYS`; lists sorted and unique; scalars are strings (see `canonicalize`).
 * A token's override holds `mode` combinations and `at` (ADR 0001 decision 3); a token's `when` entry holds `at` only.
 */
export interface Condition {
  /** Core states and aliases, names as written. `not` is the disabled negation (Q238): set by the model builder, never authored. */
  state?: StateSet;
  /** Attribute name to value; a bare name in the raw theme is `"true"` (ADR 0004 decision 4). */
  aria?: Readonly<Record<string, string>>;
  /** The component's own axes (ADR 0004); never shadows `mode`. Values are strings: `2` is `"2"`, `true` is `"true"`. */
  axis?: Readonly<Record<string, string>>;
  /** Theme-wide modes (ADR 0003); never shadows `axis`. `true` is an on/off mode that is on. */
  mode?: Readonly<Record<string, string | true>>;
  at?: Range;
  /** Container name to range; the names are sorted (the order of `containers` is a context fact, not identity). */
  container?: Readonly<Record<string, Range>>;
  /** Attribute name to value; a bare name in the raw theme is `""` (the attribute is present). */
  data?: Readonly<Record<string, string>>;
  env?: readonly Env[];
  has?: Subject;
  within?: Within;
  /** A pseudo-element of the part (`before`, `placeholder`, ...), recorded so the condition serialises with the rest. */
  pseudo?: string;
}

// ---- tokens

/**
 * A value of a token under a condition (its modes, breakpoints and containers; ADR 0001 decision 3). Which override applies: those
 * whose `mode` values all hold; the one with the most mode keys wins; two with the same count are an error (the spike's rule).
 */
export interface Override {
  condition: Condition;
  value: Expr;
  /** The computed value of `value` under this condition; filled by a later pass (ADR 0001 decision 3). */
  computed?: TypedValue;
}
/** A token: what a value is and how it was made (ADR 0001 decision 3). */
export interface Token {
  path: string;
  /** The kind: `color`, `length`, `number`, `string` or a registered subsystem kind. */
  kind: string;
  value: Expr;
  /** The computed value of `value`; filled by a later pass (ADR 0001 decision 3). A literal carries its own unit, so the token has none. */
  computed?: TypedValue;
  overrides: readonly Override[];
  /** A seed marked live: it prints as variables, not as a resolved value (ADR 0003 decision 4). */
  live?: true;
  source?: Source;
}

// ---- rules

/** What a rule styles, as data (ADR 0001 decision 4). The subsystem's name appears only inside `path`. */
export interface Owner {
  kind: "part" | "mixin" | "global" | "structural";
  /** `components.button` (part), `colors.mixins.solid` (mixin), `globals.elements.a` (global). */
  path: string;
}
/** The four state bands of ADR 0004 decision 7, in cascade order. */
export const BANDS = ["base", "interactive", "selected", "invalid-disabled"] as const;
export type Band = (typeof BANDS)[number];

/**
 * One declaration. It is *moded* (ADR 0001 decision 4) when its rule's condition holds `mode`: no separate flag, so adapters read
 * `rule.condition.mode`.
 */
export interface Declaration {
  property: string;
  value: Expr;
  source: Source;
}
/** The mode values a rule fixes for its owner's subtree (`{ tone: "neutral", size: "sm" }`; ADR 0001 decision 4). */
export type SetsRef = Readonly<Record<string, string | true>>;

/** A rule: which declarations apply to an owner under a condition (ADR 0001 decision 4; ADR 0010 decision 10's `Rule`). */
export interface Rule {
  owner: Owner;
  /** The local name of the part a `part`-owned rule styles (`root`); `owner.path` is its component. */
  part?: string;
  /** Mixins this rule pulls in, by owner path, in order; the rule's own declarations win. Kept as data, not applied. */
  use?: readonly string[];
  condition: Condition;
  /** The state band of `condition`, computed by core. */
  band: Band;
  /**
   * The rank among the rules of one owner path and part (a component part, a mixin, a global element, a structural rule: every owner
   * kind has one), computed once by core's order pass (ADR 0004 decision 7); later wins.
   */
  order: number;
  /** Rules of one tier (within the same owner path and part) are tied: if they disagree on a property it is the overlap error. */
  tier: number;
  declarations: readonly Declaration[];
  sets?: SetsRef;
  /** The raw-theme path of the entry that made the rule. */
  source: Source;
}

// ---- context and model

/** A breakpoint, in ascending order of `min` (ADR 0002 decision 13). */
export interface Breakpoint {
  name: string;
  min: Extract<TypedValue, { kind: "length" }>;
}
/** A named container and its sizes. */
export interface Container {
  name: string;
  sizes: Readonly<Record<string, Extract<TypedValue, { kind: "length" }>>>;
}
/** A theme-wide mode: its values and its default (ADR 0003). */
export interface ModeInfo {
  values: readonly string[];
  default: string;
}
/** A component axis: its values, default and place in the component's axis order (a later axis wins a tie, ADR 0004 decision 7). */
export interface AxisInfo {
  values: readonly (string | number | boolean)[];
  /** Absent: the attribute is absent by default. */
  default?: string | number | boolean;
  order: number;
}

/** The shared definitions tokens and rules refer to (ADR 0001 decision 1). */
export interface Context {
  breakpoints: readonly Breakpoint[];
  containers: readonly Container[];
  /** The mode registry: mode name to its values and default. */
  modes: Readonly<Record<string, ModeInfo>>;
  /** The states and pseudo-elements a theme may use; core defines it, not the adapter. */
  vocabulary: { states: readonly string[]; pseudoElements: readonly string[] };
  /** The registered value kinds (ADR 0001 decision 3). */
  kinds: readonly string[];
  /** The component axes registry: owner path (`components.button`) to axis name to its info. Beside ADR 0001 decision 1, which puts axes on the component: the order pass and `resolve()` read them here (the ADR needs this amendment). */
  axes: Readonly<Record<string, Readonly<Record<string, AxisInfo>>>>;
  /** Pixels per `rem`, for targets without it. */
  rootSize: number;
}

/** The whole contract between core and adapters (ADR 0001 decision 1): three parts and nothing else. */
export interface ThemeModel {
  context: Context;
  tokens: readonly Token[];
  rules: readonly Rule[];
}
