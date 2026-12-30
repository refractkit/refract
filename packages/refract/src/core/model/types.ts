// The theme model's types (ADR 0001 decisions 1-5, ADR 0004 decisions 6-7, ADR 0010 decision 10): three parts (context, tokens,
// rules), one canonical condition shared by tokens and rules, and an expression type that holds CSS text only as the opaque `css` literal (ADR 0001 decision 3, Q593). Shaped to what the
// resolve spike needed (scratch/probes-0.2/p8-rn, M0b.T1.S1: Q588-Q590). Types, `BANDS` and the value guards; the build returns
// `{ model, messages }` (a later step), so the model holds no messages. "kind" below is always a value's kind (length, color, shadow, ...).
/** A raw-theme path (conventions C9) a model entry came from, `components.button.parts.root.when[0]`. */
export type Source = string;
import type { ColourValue } from "../colour/convert.js";

/** `T` with its fields writable: core builds a value field by field, then hands it out read-only. */
export type Mut<T> = { -readonly [K in keyof T]: T[K] };

// ---- values and expressions

/** A value the build computed: a `TypedValue`, except a colour is its numeric value (lightness 0-1, chroma, hue, alpha; mapped into sRGB), which a printer spells. */
export type Computed = TypedValue | { readonly kind: "color"; readonly value: ColourValue };

/** Every CSS length unit; viewport and container units have no cascade-free form. */
export type LengthUnit =
  | "px" | "rem" | "em" | "%" | "ch" | "ex" | "lh" | "rlh" | "cap" | "ic" | "pt" | "pc" | "cm" | "mm" | "in"
  | "vw" | "vh" | "vi" | "vb" | "vmin" | "vmax" | "svw" | "svh" | "lvw" | "lvh" | "dvw" | "dvh"
  | "cqw" | "cqh" | "cqi" | "cqb" | "cqmin" | "cqmax";

/** A value with its kind. The last member is a subsystem kind registered through the `kinds` hook. */
export type TypedValue =
  /** `from: "string"`: the length was written as a string (`"9999px"`, `"1.5rem"`): it prints as written, where only a bare number converts to the slot's unit. A scale step derived from it keeps the flag. */
  | { readonly kind: "length"; readonly value: number; readonly unit: LengthUnit; readonly from?: "string" | "literal" }
  | { readonly kind: "number"; readonly value: number }
  /** `"#rrggbb"` or `"rgb(r g b / a)"`, resolved and mapped by the build. */
  | { readonly kind: "color"; readonly value: string }
  /** Keywords, angles and other strings. */
  | { readonly kind: "string"; readonly value: string; readonly from?: "literal" }
  /**
   * Opaque CSS text the build never parses (`clamp(...)`, `min(...)`, `calc(...)`, `cubic-bezier(...)`, `linear(...)`, `steps(...)`, a
   * keyframe's `rotate(...)`, a join's text parts): CSS-family adapters print it as written, the others report it. It is
   * the one place CSS text enters the model; a `length` token may hold it, so a token's `kind` is not always its literal's.
   */
  | { readonly kind: "css"; readonly text: string }
  | { readonly kind: string; readonly value: unknown };

/** The derivation functions core ships (the raw theme's helpers). */
export type CoreDeriveFn = "add" | "adjust" | "alpha" | "contrast" | "multiply" | "pow" | "round" | "shift";
/** A derivation function's name: a core one, or one a subsystem's `derivations` hook adds, so the set is open. */
export type DeriveFn = CoreDeriveFn | (string & {});

/** What a value is, as data, never a CSS string. A derivation's named arguments are `params`; a `candidates`-form
 * derivation keeps its extra backgrounds after the candidates, `params.over` their count (`splitOver` reads them). */
export type Expr =
  | { readonly kind: "literal"; readonly value: TypedValue }
  | { readonly kind: "ref"; readonly path: string }
  /** A component-local variable (`vars`), by its path (`components.button.pad`). */
  | { readonly kind: "local"; readonly path: string }
  /** A variable a parent theme owns. */
  | { readonly kind: "external"; readonly name: string }
  /** Any CSS variable, by name, with an optional fallback. */
  | { readonly kind: "var"; readonly name: string; readonly fallback?: Expr }
  | { readonly kind: "derive"; readonly fn: DeriveFn; readonly args: readonly Expr[]; readonly params?: Readonly<Record<string, string | number | boolean>> }
  /** A structured value of a registered kind (shadow, transition, ...): layers of named fields, each an expression. */
  | { readonly kind: "struct"; readonly valueKind: string; readonly layers: readonly Readonly<Record<string, Expr>>[] };

// ---- conditions

/**
 * A breakpoint or container range; `"md"` is `{ min: "md" }`. Names are the theme's, not resolved here. A breakpoint bound is a
 * name or a px width (`"700px"`: the model writes every literal width as px, `"40rem"` is `"640px"`); `boundPx` and `rangePx` read both.
 */
export interface Range {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly min?: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly max?: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly only?: string;
}
/** An environment condition: a name (`reduced-motion`, `forced-colors`, ...) or a text direction. */
export type Env = string | { dir: "rtl" | "ltr" };

/** A set of states: all of `all`, one of `any`, none of `not`. Lists are sorted and unique in the canonical form. */
export interface StateSet {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly all?: readonly string[];
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly any?: readonly string[];
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly not?: readonly string[];
}
/** What `has` and `within.has` read of a descendant, and the base of a `within`: state, aria and axis. `part` is qualified (`button.input`). */
export interface Subject {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly part?: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly state?: StateSet;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly aria?: Readonly<Record<string, string>>;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly axis?: Readonly<Record<string, string>>;
}
/** The `within.part` of a utility's `group-` prefix (`group-hover:`): the ancestor is an element marked `data-<prefix>-group`, not a component part. No mode is named `group`, so the attribute is the mark's alone. @experimental */
export const GROUP_PART = "group";
/** An ancestor part's state; in a utility rule (`owner.kind` `utility`) the state of an ancestor marked `data-<prefix>-group`. */
export interface Within extends Subject {
  /**
   * Qualified with its component (`button.root`), so `"root"` and `"button.root"` are one identity. `"group"` in a utility rule: the element marked `data-<prefix>-group`,
   * never a part (a component's part `group` is `card.group`), so a reader that looks parts up skips utility rules.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly part: string;
  /**
   * Attribute name to value, `""` for a bare name (`group-data-state=open:` is `{ state: "open" }`). Only a utility's group has it: a part's `within` never does.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly data?: Readonly<Record<string, string>>;
  /**
   * A descendant of the ancestor part.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly has?: Subject;
  /**
   * An integer >= 1: a print setting of the read, not part of the identity.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly depth?: number;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly disabled?: true;
}

/**
 * The neutral read descriptor of a `within` subject: `chain` for a same-component read in a `nests: true` component (the
 * child chain to `depth`, then the plain fallback), else `plain` (another component's part, a component without `nests`, a plain `disabled` read);
 * `excludeDisabled`: a read of a pointer state (`hover`, `active`, an alias holding one) on a subject part whose composed list names `disabled`, without
 * `within.disabled: true` (question 208): the printer negates `disabled` on the pointer alternatives only.
 * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
 */
export type ReadForm = { readonly form: "plain"; readonly excludeDisabled: boolean } | { readonly form: "chain"; readonly depth: number; readonly excludeDisabled: boolean };

/**
 * The canonical condition: one object shared by tokens (`overrides`) and rules. Every field is optional;
 * `{}` is the base. Keys in the order of `MODEL_CONDITION_KEYS`; lists sorted and unique; scalars are strings (see `canonicalize`).
 * A token's override holds `mode` combinations and `at`; a token's `when` entry holds `at` only.
 */
export interface Condition {
  /**
   * Core states and aliases, names as written. `not` is the disabled negation: set by the model builder, never authored.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly state?: StateSet;
  /**
   * Attribute name to value; a bare name in the raw theme is `"true"`.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly aria?: Readonly<Record<string, string>>;
  /**
   * The component's own axes; never shadows `mode`. Values are strings: `2` is `"2"`, `true` is `"true"`.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly axis?: Readonly<Record<string, string>>;
  /**
   * Theme-wide modes; never shadows `axis`. `true` is an on/off mode that is on.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly mode?: Readonly<Record<string, string | true>>;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly at?: Range;
  /**
   * Container name to range; the names are sorted (the order of `containers` is a context fact, not identity).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly container?: Readonly<Record<string, Range>>;
  /**
   * Attribute name to value; a bare name in the raw theme is `""` (the attribute is present).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly data?: Readonly<Record<string, string>>;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly env?: readonly Env[];
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly has?: Subject;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly within?: Within;
  /**
   * A pseudo-element of the part (`before`, `placeholder`, ...), recorded so the condition serialises with the rest.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly pseudo?: string;
}

// ---- tokens

/**
 * A value of a token under a condition (its modes, breakpoints and containers). Which override applies: those
 * whose condition holds; the winner order is
 *   1. the combination: the most mode keys (`theme=dark + tone=danger` beats `theme=dark`);
 *   2. then a single mode, whatever its width (a mode entry sits on the attribute's element, the media value on the root: the mode wins);
 *   3. then the top-level `at` and container values (no mode);
 *   4. then the token's base.
 * Within one of these the narrower width wins (`at: lg` beats `at: md`; `max` and a range by the width they cover). Two cells of one
 * level that can both hold and neither beats the other are an error, found when the tokens are built (`build.token-combination` for
 * two modes with no combination, `build.token-width-tie` for two widths that overlap and neither contains the other). A mode cell
 * that varies by width writes its own `at`.
 */
export interface Override {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly condition: Condition;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly value: Expr;
  /**
   * The generator data written in this entry (a mode's own `ladder` or `scale`), recorded as written; see `GeneratorUse` for what an override without it uses.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly generators?: readonly GeneratorUse[];
  /**
   * The raw-theme path of the entry (`colors.fill.modes.theme.dark`).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly source: Source;
  /**
   * The computed value of `value` under this condition, the other modes at their defaults (an `at` entry: at its lower edge, what it reads read there); filled by the values stage. Absent over `{ external }` and `{ var }`.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly computed?: Computed;
  /**
   * An entry with a width or a container (`at`, `container`): its value under each combination of the token's `vary` modes that holds its own mode keys.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly cells?: readonly Cell[];
  /**
   * Its form where it differs from the token's (a mode that derives where the base aliases).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly form?: Form;
}
/** One value of a token under one combination of the modes in its `vary`: every mode of `vary` named, in the registry's order (an on/off mode is `true` or `false`). */
export interface Cell {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly modes: Readonly<Record<string, string | boolean>>;
  /**
   * Absent when the value cannot be known here (an `{ external }`, a `{ var }`, a keyword with no colour value, an unresolved read).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly computed?: Computed;
}
/** What a token reads: `by: "value"` when the printed value is computed from the source (a derivation that prints resolved), else `"reference"`. */
export interface Read {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly path: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly by: "value" | "reference";
}
/** Which form each class of output prints, fixed here and never decided by a printer ("Both forms, one choice"). */
export interface Form {
  /**
   * CSS-printing outputs: the resolved value, or the expression (`var()`, `calc()`, relative colour).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly css: "resolved" | "expression";
  /**
   * A structured value (a shadow, a gradient): which of its fields print resolved (a folded `alpha(...)`) and which as an expression (a reference); `css` is `resolved` only when every field is.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly fields?: Readonly<Record<string, "resolved" | "expression">>;
  /**
   * Value outputs: the resolved value, or the derivation as data (a source the build cannot know).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly values: "resolved" | "derivation";
}
/**
 * A generator a token writes (`scale`, `ladder`, `harmony`, `fluid`), recorded as written and never expanded here: the model builder
 * only makes the token's own value (`data` is the raw theme's value of the key). The generator stages (scale, ladder, harmony, fluid)
 * expand them into child tokens.
 *
 * The rule for a cell: an override's generator data is its own `generators` where it has them (an entry that writes `ladder` replaces
 * the token's `ladder` for that cell), else the token's; every cell a light/dark pair spreads to carries the pair's generators. A
 * reference inside the data (`fluid.value`) is found by the grammar's `reads` marks on the raw theme (`referencesOf`), not by walking
 * `data`. The names a generator makes (`colors.brand.500`) are not tokens yet when references are checked (this runs before they are made): a later stage asks the generator for its step names from this data.
 */
export interface GeneratorUse {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly key: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly data: unknown;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly source: Source;
}
/**
 * A token: what a value is and how it was made. `kind` is the slot's kind and is not always the literal's:
 * a `length` token may hold a `css` literal (`clamp(...)`) or a keyword (`auto`). The theme grammar's `unit?` is not a field here: a length
 * literal carries its own unit, and a `css` or keyword literal has none to carry.
 */
export interface Token {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly path: string;
  /**
   * The kind: `color`, `length`, `number`, `string` or a registered subsystem kind.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly kind: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly value: Expr;
  /**
   * The computed value of `value` with every mode at its default, normalized (a colour mapped into sRGB); filled by the values stage. `value` is never rewritten. Absent over `{ external }` and `{ var }`.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly computed?: Computed;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly overrides: readonly Override[];
  /**
   * What the token reads, over the union of the theme and every brand; filled by the values stage.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly reads?: readonly Read[];
  /**
   * The modes the value depends on, in the registry's order, over the union of the theme and every brand.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly vary?: readonly string[];
  /**
   * The modes the printed declaration depends on (its own and the `vary` of what it reads by value).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly dep?: readonly string[];
  /**
   * The value under each combination of the modes in `vary` (a token that varies with none has one cell); filled by the values stage.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly cells?: readonly Cell[];
  /**
   * The form each class of output prints (the base value's); filled by the values stage.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly form?: Form;
  /**
   * A length slot's print unit (`rem` in `typography.fontSize`, from the slot or the token's `unit`); absent: px. The value is kept in px (a bare number) or as written; a printer converts by `Context.rootSize`.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly unit?: string;
  /**
   * A seed marked live: it prints as variables, not as a resolved value.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly live?: true;
  /**
   * `$description` as written.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly description?: string;
  /**
   * `$extensions` as written, kept for round trips.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly extensions?: Readonly<Record<string, unknown>>;
  /**
   * The generators the token writes, as written (see `GeneratorUse`); absent when it writes none.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly generators?: readonly GeneratorUse[];
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly source?: Source;
  /**
   * The raw-theme path the value is written at: the token's own path, or `<path>.base` when it is written under a group's `base` key (`animation.easing.base`).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly rawPath: Source;
}

// ---- rules

/** What a rule styles, as data. The subsystem's name appears only inside `path`. */
export interface Owner {
  /**
   * Rules of an owner of kind `global` sit in `model.rules` in key order (the order of `globals.elements`, an element's own entries in their sorted order), and that position is their
   * print order. A part's or structure's rules sit in `model.rules` in entry order (section 1.2: the part's own entry, `states`, `at`, `when`, `pseudo`, then axis values; breakpoint entries of a responsive axis last): the manifest lists conditions and properties in that order. It carries no cascade meaning and a reader treats the list as a set; `band`, `order` and `tier` decide the cascade.
   *
   * `utility` (level 1): one utility class, always atomic: one rule per class, one value of one family under at most one prefix. Utility rules sit in
   * `model.rules` after every structure, part, mixin and global rule, sorted by `order`. A printer reads `name` (the class as markup writes it), `selector`, `condition` (written with the
   * fields a part's rule of that condition gets: `state`, `aria`, `data`, `at`, `container`, `env`; a mode prefix is `mode`, its media query in the context's `bind`; a `group-` prefix a `within` whose part is `"group"`), `band` and `declarations` (a token as `ref`, a keyword as the literal a part's `css` value gives, so `100%` is a `length`, a
   * negative or a CSS function as a `join`). Its layer is `refract.<band>.utilities`, or `refract.env.utilities` when the condition's `env` holds an accessibility environment
   * (`reduced-motion`, `forced-colors`, `more-contrast`; `isA11yEnv(condition)` says it, `band` does not): so a utility beats the part in its own band and loses to the part's later bands. `order` and `tier` rank every utility rule
   * against every other (any two may meet on one element), never against a part: rules sort by the key tuple parts sort by (each distinct tuple a tier), then its in-tier
   * refinements (the narrower range last). Inside a tier the classes of one condition stay together: the conditions go in the refinements' order and, where those say nothing, by the
   * kind of prefix (breakpoints before `print` before a direction; `data` before `aria`), then the theme's own order (breakpoints, containers, modes), then the condition's key text. Inside one condition shorthand goes before longhand (the more longhands a utility's properties cover, the earlier: `p-md` before `px-lg` before `pl-sm`),
   * then by `name`; later wins. An adapter whose `capabilities.utilities` is `false`, or an instance that skips `utilities`, gets no utility rules.
   * A listed mixin's class (`utilities.mixins`) has one rule per condition the mixin writes, all of one `name` and `selector`; a condition is any a part's rule can have, a pseudo-element and a `within` of a named part (with `read`) included. In each layer these rules
   * come before every family's, class by class: colors, typography, layout, borders, effects, animation, then the component mixins, and in each the order the theme writes them.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly kind: "part" | "mixin" | "global" | "structural" | "utility";
  /**
   * `components.button` (part), `colors.mixins.solid` (mixin), `globals.elements.a` (global), `utilities.spacing` (utility: its family, `utilities: true`'s starter families included; `utilities.mixins` for a mixin's class).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly path: string;
  /**
   * The axes of this owner a breakpoint value selects by its own attribute (`span`: `data-<p>-col-span-md`, inside that breakpoint's rule); the manifest's `axes.<axis>.responsive`. Absent: none.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly responsive?: readonly string[];
  /**
   * A global element's `name` (the attribute of its axes is `data-<prefix>-<name>-<axis>`); a utility's class as printed, unescaped: the theme prefix, the conditions, the value
   * (`df-md:p-md`), the manifest's form. Absent on every other owner.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly name?: string;
  /**
   * A utility's class as a selector, `CSS.escape`d (`.df-md\:p-md`): the printer appends the condition's state selectors to it. Absent on every other owner.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly selector?: string;
}
/** The four state bands, in cascade order. */
export const BANDS = ["base", "interactive", "selected", "invalid-disabled"] as const;
export type Band = (typeof BANDS)[number];

/**
 * One declaration. It is *moded* when its rule's condition holds `mode`: no separate flag, so adapters read
 * `rule.condition.mode`.
 */
export interface Declaration {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly property: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly value: Expr;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly source: Source;
}
/** The mode values a rule fixes for its owner's subtree (`{ tone: "neutral", size: "sm" }`). */
export type SetsRef = Readonly<Record<string, string | true>>;

/** One mode-dependent declaration of a carrier rule. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
export interface Varying {
  /** The property as in `Declaration.property` (a component variable is `--<path>`). */
  readonly property: string;
  /** The carrier condition's C13 short string (`hover`, `max-sm`, `within(root/hover)`) for the generated name (`partVarName`'s `condition`), empty for the base condition. */
  readonly suffix: string;
  /** The modes the cells read, in registry order: the toggle expression's nesting. */
  readonly modes: readonly string[];
  /** One value per mode combination the entries write; a combination cell beats a single-mode one (the pair rule). */
  readonly cells: readonly { readonly mode: Readonly<Record<string, string | true>>; readonly value: Expr; readonly source: Source }[];
  /** The value under a combination no cell covers: the carrier's own declaration, else what the part sets below the carrier as a value. */
  readonly base?: Expr;
  /** What the part sets below the carrier when it varies there (the carrier without its state, then the base condition): that variable's `suffix`, read where no cell covers. */
  readonly fallback?: string;
  /** Some combination has no value from the part (no cell, nothing below the carrier): the leaf there is `initial` and the declaration reads `var(--_…, revert-layer)`. */
  readonly unlisted?: true;
  /** A global element's rule: the hash segment of its generated variable's name, `--_<prefix>-g-<hash>-<property>[-<condition>]` (C27–C29; `partVarName("g", hash, property)` spells it). */
  readonly hash?: string;
  /** Where the pair (the variable, then the declaration reading it) prints among `declarations`: before the declaration at this index (its length: last). */
  readonly at: number;
}

/** What a printer writes for a `Varying` under a full combination (the leaf of its toggle expression; `core.varyingAt`). @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
export type VaryingLeaf = { readonly kind: "value"; readonly value: Expr } | { readonly kind: "fallback"; readonly suffix: string } | { readonly kind: "unlisted" };

/** A rule: which declarations apply to an owner under a condition. */
export interface Rule {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly owner: Owner;
  /**
   * The local name of the part a `part`-owned rule styles (`root`); `owner.path` is its component.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly part?: string;
  /**
   * Mixins this rule pulls in, by owner path, in order; the rule's own declarations win. Kept as data, not applied.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly use?: readonly string[];
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly condition: Condition;
  /**
   * The state band of `condition`, computed by core. Informational for a reader of the order: `order` already ranks the bands and the env layer.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly band: Band;
  /**
   * (A rule of a global element is ranked among its element's rules; the element rules sit in `model.rules` in key order and print in that order.)
   * The rank among the rules of one owner path and part (a component part, a mixin, a global element, a structural rule: every owner
   * kind has one), computed once by core's order pass; later wins.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly order: number;
  /**
   * Rules of one tier (within the same owner path and part) are tied: if they disagree on a property it is the overlap error.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly tier: number;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly declarations: readonly Declaration[];
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly sets?: SetsRef;
  /**
   * The rule's state is an `any` or an alias holding `hover` or `active`, on a part with a `disabled` entry: a printer negates `disabled`'s members on those alternatives only, never on the others (`checked`). Core
   * puts no `not` on the condition for it; for an own `hover` or `active` it does.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly negatesDisabled?: true;
  /**
   * How a printer reads the condition's `within` subject: present on a part rule with `within`. A utility's `group` has none: any ancestor marked as a group counts.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly read?: ReadForm;
  /**
   * The declarations of this rule that depend on a mode: each becomes a generated variable declared on this rule (the
   * carrier: the entry's condition without `mode`) and read by the declaration. The moded part rules are not in `model.rules` (a mixin's moded entry is not built yet). A rule's
   * position in `model.rules` is the entry order (the manifest's order) and has no cascade meaning; `band`, `order` and `tier` decide that.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly varying?: readonly Varying[];
  /**
   * The raw-theme path of the entry that made the rule.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly source: Source;
}

// ---- context and model

/** A breakpoint, in ascending order of `min`. */
export interface Breakpoint {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly name: string;
  /**
   * The width as written (`48em` stays em): the print unit is `Context.queryUnit`'s.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly min: Extract<TypedValue, { kind: "length" }>;
  /**
   * The width in px (rem and em at 16 per unit, whatever `rootSize` says: a media query reads the browser's initial size), for ordering and derived steps.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly px: number;
}
/** A named container and its sizes (px; a rem size is converted by `rootSize`). */
export interface Container {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly name: string;
  /**
   * `inline-size` unless the theme says `size`.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly type: "inline-size" | "size";
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly sizes: Readonly<Record<string, Extract<TypedValue, { kind: "length" }>>>;
  /**
   * The parts that establish it (`container: "card"` or `container: true`), with the raw path of the key (`source`); absent when none does. A printer puts the shorthand `container: <name> / <type>` on those parts.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly establishedBy?: readonly { readonly component: string; readonly part: string; readonly source: string }[];
}
/** What a `bind` stores for one value: the feature and its value, no CSS text (`{ feature: "prefers-color-scheme", value: "dark" }`). */
export interface BindInfo {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly feature: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly value: string;
}
/**
 * A theme-wide mode. A mode and a component axis may share a name: they never shadow each other (a `mode`
 * condition names modes, an `axis` condition names axes), so no check or message treats the shared name as a clash.
 */
export type ModeInfo = {
  /** The mode's place in the registry as written (implied-only modes follow, no gaps); it fixes the printed bytes, never the values. */
  order: number;
  pad?: boolean;
  /** Set by the build when the mode prints padding: `pad: true`, or on by default for a user-flipped mode other than the theme mode that has non-colour tokens, and not `pad: false`. Absent: no padding. */
  padded?: true;
  /** `false`: a mode only the build or a component sets. */
  flip?: false;
  /** Set on the mode the build generates (`brand`): the theme did not write it, and its values are the theme (`default`) and its brand-mode brands. */
  generated?: true;
} & (
  | {
      kind: "values";
      /** The value names, in registry order; `default` is one of them. */
      values: readonly string[];
      default: string;
      /** Value to the media feature it follows while no attribute is set; in `values` order, the later of two matching values wins. */
      bind?: Readonly<Record<string, BindInfo>>;
      /** Value to the colour scheme it takes; the mode that has it is the theme mode (one only). */
      scheme?: Readonly<Record<string, "light" | "dark">>;
      /** Value to one extra class or attribute selector that also applies it (`.acme`, `[data-tenant=acme]`): the generated `brand` mode's, from a brand-mode child's `selector`. */
      selectors?: Readonly<Record<string, string>>;
    }
  /** An on/off mode (`values: [true]`): `data-<mode>` present is on; off by default; no values, default or scheme (`bind` is allowed). */
  | {
      kind: "onOff";
      /** The query that turns the mode on while it holds and no attribute of the mode is set (`bind: { true: "(prefers-contrast: more)" }`). */
      bind?: BindInfo;
    }
);
/** A state member as the theme wrote it: one key, any member holds. */
export type StateMember = Readonly<{
  state?: string;
  /** An attribute name, a list of them, or name to value (`{ current: "page" }`). */
  aria?: string | readonly string[] | Readonly<Record<string, string | undefined>>;
  data?: string | readonly string[] | Readonly<Record<string, string | undefined>>;
  class?: string;
}>;
/** A state the theme may use: a core state (with the members a theme or preset added) or an alias (additive only). */
export interface StateInfo {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly name: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly core: boolean;
  /**
   * The state band: a core state's own; an alias's from `as`, else the latest of its members in band order.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly band: Band;
  /**
   * The place within the band (key 2): a core state's index in its band; an alias with `as` sits directly after it (a fraction between `as` and the next core state; aliases sharing one `as` in the order they're declared), else at its latest member's; a member no core state owns sits at the base band's last place, after `autofill`.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly position: number;
  /**
   * An alias: the core state it sorts directly after (in its band).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly as?: string;
  /**
   * A member that marks a headless library's own elements (a core state's `guard`).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly guard?: StateMember;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly native?: "outside";
  /**
   * What a theme or preset added; absent on an untouched core state.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly members?: readonly StateMember[];
}
/** A component axis: its values, default and place in the component's axis order (a later axis wins a tie). */
export interface AxisInfo {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly values: readonly (string | number | boolean)[];
  /**
   * Absent: the attribute is absent by default.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly default?: string | number | boolean;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly order: number;
  /**
   * A responsive axis's breakpoint attribute (`size-md` for `size` at `md`): generated by the build, never written;
   * its values are the axis's (an on/off axis's are `"true"`/`"false"`) and it has no default.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly responsive?: { readonly axis: string; readonly breakpoint: string };
}

/** A font file's format as `@font-face` `format()` spells it, from the file extension (`woff2`, `woff`, `ttf` is `truetype`, `otf` is `opentype`). */
export type FontFormat = "woff2" | "woff" | "truetype" | "opentype";
/** One `@font-face` face of a family: the descriptors as written, with the defaults filled. */
export interface FontFace {
  /**
   * The font files as the page loads them (the config's `fontsBase` already in front of a root-absolute path; a full URL or a `data:` URL as written), each with its format: from the extension (a `data:` URL: from its MIME type); `null` for one the build does not know (the file is still listed, with no `format()`).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly src: readonly { url: string; format: FontFormat | null }[];
  /**
   * The weight as text: `"400"` (the default when none is written) or a range `"100 900"`.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly weight: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly style?: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly stretch?: string;
  /**
   * `swap` unless written.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly display: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly unicodeRange?: string;
  /**
   * Present when the face says `preload: true`: what the manifest lists (the first `src`, its MIME type from the extension, no type for an unknown extension). Never on a `data:` URL: there is nothing to fetch.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly preload?: { href: string; type?: string; crossorigin: "anonymous" };
}
/** A family's fallback metrics: an `"<Family> Fallback"` face over `local()`. */
export interface FontFallback {
  /**
   * The fallback face's own family name, `"<Family> Fallback"`: what the stacks name and the print declares.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly family: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly local: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly sizeAdjust?: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly ascentOverride?: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly descentOverride?: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly lineGapOverride?: string;
}
/** The faces of one family: document-wide definitions that `fontFamily` tokens refer to by name, merged across child themes by family. */
export interface FontFamilyFaces {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly family: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly faces: readonly FontFace[];
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly fallback?: FontFallback;
  /**
   * `typography.fontFaces.Inter`.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly source: Source;
}

/** The shared definitions tokens and rules refer to. */
export interface Context {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly breakpoints: readonly Breakpoint[];
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly containers: readonly Container[];
  /**
   * The mode registry: mode name to its values and default.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly modes: Readonly<Record<string, ModeInfo>>;
  /**
   * The states and pseudo-elements a theme may use; core defines it, not the adapter.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly vocabulary: { states: readonly StateInfo[]; pseudoElements: readonly string[] };
  /**
   * The registered value kinds.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly kinds: readonly string[];
  /**
   * The component axes registry: owner path (`components.button`) to axis name to its info. Beside the theme grammar, which puts axes on the component: the order pass and `resolve()` read them here.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly axes: Readonly<Record<string, Readonly<Record<string, AxisInfo>>>>;
  /**
   * The font faces, one entry per family in written order (`typography.fontFaces`, normalised; the print is a later step's).
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly fontFaces: readonly FontFamilyFaces[];
  /**
   * Pixels per `rem`, for targets without it.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly rootSize: number;
  /**
   * The parent theme's variable prefix (`external: { prefix }`, inherited by a child): what an `{ external: "colors.surface" }` path prints under, as `var(--<prefix>-colors-surface)`. Absent when the theme sets none; a path-form external is then the build error `value.external-no-prefix`.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly external?: { readonly prefix: string };
  /**
   * The unit media thresholds print in; container thresholds always print px.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly queryUnit: "px" | "em" | "rem";
  /**
   * The containers in the order a container refinement ranks them: `containers` as written, then the ones a component names after itself (`container: true`), by name. Set by the build; `compose` reads it.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly containerOrder?: readonly string[];
  /**
   * The components marked `nests: true`: a same-component `within` read prints the child chain. Set by the build; `compose` reads it.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly nests?: readonly string[];
  /**
   * The instance parts: a qualified part (`rail.item`) → the component whose root it sits on (`button`). Its rules print in `refract.<band>.instances`.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly instances?: Readonly<Record<string, string>>;
  /**
   * The token paths to print, when the instance's `tokens` is `"used"`: the tokens a rule, an alias, a structure or a scanned file reads, and what they read. The CSS adapter skips a token whose path is not in it (in every
   * block: the root, a mode, a brand, an island). Absent: print every token. Set per adapter instance, on the model the instance is handed; the build's own model never holds it. Core hands it only to the CSS adapter so far: another printer never receives it and prints every token.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly tokens?: ReadonlySet<string>;
}

/** The tokens of one mode value an island's copy block re-declares: the changed tokens whose text in that mode's block differs from the main sheet's same block. */
export interface ScopeCopy {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly mode: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly value: string | boolean;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly tokens: readonly string[];
}
/**
 * What an island prints ("Brand islands"): its own graph against the theme's, as data a printer reads. The theme's call lists every island's scope in `ThemeModel.scopes`; an island's call holds its own in `ThemeModel.scope`.
 */
export interface ScopeInfo {
  /** The island's name: its value of `data-<prefix>-brand`. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly name: string;
  /** N of `refract.scopes.dN`: 1 plus its island ancestors (a brand-mode ancestor does not count). @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly depth: number;
  /** The deepest depth across the build's islands: the layer statement of every file lists `.d1` to `.d<deepest>`. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly deepest: number;
  /** The tokens the root block re-declares, in the model's order: every changed token and every token whose value reaches one through `var()`. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly changed: readonly string[];
  /** The mode blocks copied inside the island: mode registry order, the default value first; a copy no token needs is absent. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly copies: readonly ScopeCopy[];
  /** The modes a printed declaration of the island reads through a toggle expression (the root block's over `dep`, a copy's over the other modes), in registry order: the theme's file prints those modes' toggle lines. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly reads: readonly string[];
  /** The theme has brand-mode brands, and the island resets the brand: it re-declares every token they change, at its own value, so a page brand set outside does not reach it (its scope element cannot also carry this default: island and brand mode share one attribute). Present only then. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly resets?: { readonly mode: string; readonly value: string };
  /** The theme sets `globals.themeSurface`, which applies on the island's scope element too. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly themeSurface?: true;
  /** The islands it extends, outermost first (the chain it is nested in): a page inside it sits inside each of them. Absent for an island that extends the theme only. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly inside?: readonly string[];
  /** The islands this one is declared inside without extending them: a mix (a dev warning and the HTML lint). @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly notExtended?: readonly string[];
  /** On the theme's call only: the island's own model (its `scope` set, its tokens), for a file that spans the islands (the derivations module). Absent on the island's own call. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly model?: ThemeModel;
}

/** A seed of the derivations data: a token whose whole value is a literal, or a generator parameter (a scale's ratio), by raw-theme path. */
export interface DerivationSeed {
  /** The token it is (`colors.neutral`), or null for a generator parameter (`typography.fontSize.scale.ratio`). @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly token: string | null;
  /** The value as written: a colour's text, a number (a length in px), a string. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly value?: string | number;
  /** A length seed's number, in px (the unit says how it prints: `{ px: 16, unit: "rem" }` is 1rem at the default root size). @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly px?: number;
  /** A non-colour seed's unit: `px`, `rem`, `ms`, or null (unitless numbers, strings). Absent on a colour. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly unit?: string | null;
  /** The least number the seed's slot takes (a duration: 0), when it has a floor; a length has none here. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly min?: number;
  /** The greatest number the seed's slot takes (an opacity: 1). @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly max?: number;
  /** The seed is marked `live`: what reads it recomputes in the browser, so `retheme` returns its variable in `vars` (a scale's ratio is live when its scale is). @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly live?: true;
}
/** One cell of a resolved colour: the chain from its source through aliases to the first resolved or seed token, and the colour there (the theme's, or an island's where the chain or the colour differs). */
export interface DerivationCell {
  /** The island's name; absent on the theme's cell. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly scope?: string;
  /** The modes the cell holds for, when the colour varies by mode. A mode value `""` means no mode has a value: the token's base, which no page shows and a ladder picks its anchor from. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly modes?: Readonly<Record<string, string | boolean>>;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly chain: readonly string[];
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly colour: ColourValue;
  /** How the colour is made in this cell, when not as the entry says: a mode's own function, arguments, source or pin (a `chain` of no steps is a reference, a `pin` a colour that reads nothing). @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly own?: Omit<DerivationLadderStep, "cells"> | Omit<DerivationColourPin, "cells"> | Omit<DerivationApplied, "cells"> | Omit<DerivationChain, "cells">;
}
/** One function of a chain: its name and arguments as data (an opacity, `adjust`'s dials, `[candidate token paths, method]` or `[candidate token paths, method, background token paths]` for `contrast`; `[null]` when a candidate is a literal). */
export interface DerivationStep {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly fn: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly args: readonly unknown[];
}
interface DerivationResolvedBase {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly source: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly cells: readonly DerivationCell[];
}
/**
 * A ladder step: `label`, `c` the share of the source's chroma kept, `h` the hue offset; and `l`, its absolute lightness 0-1, only when it does not follow the seed: a `linear` step or a pinned one (`pin: true`: `at` wrote it as these numbers).
 * A `table` step has no `l`: its lightness is the curve's for the cell's seed (the ladder's `anchor` and `row`, the module's `ladderLightness`). `anchor` marks the seed taken as a step.
 */
export interface DerivationLadderStep extends DerivationResolvedBase {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly fn: "ladder";
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly label?: number;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly l?: number;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly c?: number;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly h?: number;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly pin?: true;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  /** `true` marks the seed taken as a step; a number is the anchor a mode's entry writes, in a cell. */
  readonly anchor?: true | number;
}
/** A ladder step pinned to a plain colour: it stays that colour whatever the seed becomes (`retheme` does not move it). */
export interface DerivationColourPin extends DerivationResolvedBase {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly fn: "ladder";
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  /** The colour as written. */
  readonly pin: string;
}
/** A colour function applied once to its source. */
export interface DerivationApplied extends DerivationResolvedBase {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly fn: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly args: readonly unknown[];
}
/** Two or more functions applied in order from the source, mapped into sRGB once at the end. */
export interface DerivationChain extends DerivationResolvedBase {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly fn: "chain";
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly steps: readonly DerivationStep[];
}
/** A resolved colour that is not a seed. */
export type DerivationResolved = DerivationLadderStep | DerivationColourPin | DerivationApplied | DerivationChain;
/** The ladder a seed writes, as the build read it. A `table` ladder also carries the inputs of its curve: the `anchor` label and the `row` of the table (`neutral` when the palette's seed had almost no chroma), fixed where the palette is defined. */
export interface DerivationLadder {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly anchor?: number;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly row?: "chromatic" | "neutral";
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly curve: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly labels: readonly number[];
  /** The pins as written. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly at: Readonly<Record<string, unknown>>;
}
/** The scale a seed writes, completed: its curve, the seed and ratio tokens it reads, and its steps (an exponent of the ratio, or a factor). */
export interface DerivationScale {
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly curve: "modular" | "multiples";
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly base: string;
  /** The raw path of the ratio seed (modular). @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly ratio?: string;
  /** The seed's unit (`px`, `rem`, `ms`), null when it has none. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly unit: string | null;
  /** In a model at one width (`Derivations.widths`), when the base there is a value of the width's own: what the steps grow from, a number (px for a length) or the text of a unit the browser works out. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly value?: number | string;
  /** Px per rem, when the unit is `rem`. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly px?: number;
  /** The decimal places the steps are rounded to (a length scale: the written one or the curve's default; a time or an opacity: its kind's). @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly precision?: number;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly steps: Readonly<Record<string, number>>;
  /** The pins as written in the base, step → literal; a pinned step is fixed under `retheme`. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly at?: Readonly<Record<string, number | string>>;
  /** The mode cells that change the scale, each with only what it changes: the mode combination, the base's number (`value`, in px for a length; the text of a unit the browser works out, such as `1.25em`), the ratio, the curve, the precision, `steps`, the steps it makes another way than the base (a pinned one too, and `ratio` for a live scale's ratio token), and `at`, every pin that holds there (the base's with the entry's merged over), always there. The cell with the most modes comes first, two alike in the theme's order: the base's number is the first matching cell's, a step is made by the first matching cell that lists it. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly cells?: readonly { readonly modes: Readonly<Record<string, string>>; readonly value?: number | string; readonly curve?: "modular" | "multiples"; readonly ratio?: number; readonly steps?: Readonly<Record<string, number>>; readonly precision?: number; readonly at: Readonly<Record<string, number | string>> }[];
}
/** What a token is to `retheme`: where it comes from (`seed`, `scale`), how it prints (`form`) and the modes its printed declaration depends on. */
export interface DerivationToken {
  /** The raw path of the seed this token is. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly seed?: string;
  /** The path of the seed whose scale this token is a step of. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly scale?: string;
  /** `seed` (a literal), `value` (printed resolved: a resolved colour, a scale step) or `expression` (printed as an expression). @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly form: "seed" | "value" | "expression";
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly dep: readonly string[];
  /** In a model at one width (`Derivations.widths`): the combinations of modes in which the token's `at` value is the one that holds, so a changed seed does not reach it. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly kept?: readonly Readonly<Record<string, string | boolean>>[];
}
/** One function the derivations use, as self-contained JS source (ESM, no import) a printer writes into the derivations module ("one set of functions"). */
export interface DerivationFunction {
  /** `color.normalize`, `color.parse`, `ladder.table`, `ladder`, `alpha`, `contrast`, `adjust`, `shift`, `scale.modular`, `scale.multiples`. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly name: string;
  /** The declarations the function is made of (it and the helpers it needs, each `function name(...) { ... }`). @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly source: string;
  /** The names the module exports for it. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly exports: readonly string[];
}
/**
 * The neutral derivation data: what a printer needs to write the derivations module, no CSS text. Where each token is declared and how it prints are the printer's (it knows its selectors).
 */
export interface Derivations {
  /** By raw-theme path (`colors.neutral.base`). @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly seeds: Readonly<Record<string, DerivationSeed>>;
  /** Every token, in the model's order. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly tokens: Readonly<Record<string, DerivationToken>>;
  /** Every resolved colour that is not a seed, and each colour worked out inside a structured value (`effects.shadow.md#0`, the first its text holds). @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly resolved: Readonly<Record<string, DerivationResolved>>;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly ladders: Readonly<Record<string, DerivationLadder>>;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly scales: Readonly<Record<string, DerivationScale>>;
  /** Only the functions the data uses, in the order the data first uses them. @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly functions: readonly DerivationFunction[];
  /**
   * Each brand-mode brand's own model (the theme with the brand's values merged over it, no rules), by name, with the derivation data read off it: what a token is in that brand. Absent when the theme has none.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly brands?: Readonly<Record<string, ThemeModel>>;
  /**
   * The theme at each width (px) where a token's value changes, narrowest first: the model with the values that hold from there to the next one (no entry has a width), with its own derivation data. Absent when no token has an `at` value.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly widths?: readonly { readonly px: number; readonly model: ThemeModel }[];
}

/** The whole contract between core and adapters: three parts and nothing else (and, on a brand call or a theme with islands, the scope data). */
export interface ThemeModel {
  /**
   * The core version that built the model.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly version: string;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly context: Context;
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly tokens: readonly Token[];
  /** @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note */
  readonly rules: readonly Rule[];
  /**
   * An island's call: what the island changes against the theme (the changed tokens, the copies of mode blocks, its depth). Absent on the theme's call and on a brand-mode brand.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly scope?: ScopeInfo;
  /**
   * The theme's call: every island's scope data, in the order the islands are written. Absent when the theme has no island.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly scopes?: readonly ScopeInfo[];
  /**
   * The derivation data the derivations module is printed from: seeds, resolved colours, ladders, scales and the functions they use. On the theme's call only.
   * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
   */
  readonly derivations?: Derivations;
}
