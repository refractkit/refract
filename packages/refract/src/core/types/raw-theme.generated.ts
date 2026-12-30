// Generated from the schema by test/types-generated.test.ts; do not edit.
// Regenerate with `UPDATE_TYPES=1 pnpm --filter @refractkit/core test types-generated`.
import type { TokenPath } from "./token-path.js";

/**
 * a raw theme
 * the top level
 */
export type RawTheme = {
  $schema?: string;
  /** add format: 2 (refract check --fix adds it to a 0.2 theme; refract migrate rewrites a 0.1 theme) */
  format: 2;
  extends?: string | {
    format?: 2;
    /** 0.1's extends: { prefix } is external: { prefix } in 0.2; write external: { prefix: "<v>" }; extends names a parent theme (refract migrate rewrites both) */
    readonly prefix?: never;
    [k: string]: unknown | 2 | undefined;
  };
  external?: {
    prefix: string;
  };
  brands?: Brands;
  modes?: {
    /** 0.1's nesting is gone: modes nest in any order and depth; remove nesting (refract migrate removes it) */
    readonly nesting?: never;
    [k: string]: ModeEntry | undefined;
  };
  states?: {
    first?: StateExtension;
    last?: StateExtension;
    only?: StateExtension;
    odd?: StateExtension;
    even?: StateExtension;
    empty?: StateExtension;
    link?: StateExtension;
    visited?: StateExtension;
    target?: StateExtension;
    placeholderShown?: StateExtension;
    required?: StateExtension;
    optional?: StateExtension;
    autofill?: StateExtension;
    hover?: StateExtension;
    focus?: StateExtension;
    focusVisible?: StateExtension;
    focusWithin?: StateExtension;
    active?: StateExtension;
    current?: StateExtension;
    checked?: StateExtension;
    indeterminate?: StateExtension;
    selected?: StateExtension;
    expanded?: StateExtension;
    open?: StateExtension;
    pressed?: StateExtension;
    invalid?: StateExtension;
    userInvalid?: StateExtension;
    readOnly?: StateExtension;
    disabled?: StateExtension;
    /** A child named one or two edits from a grammar key warns: first, empty, visited, target, placeholderShown, required, optional, autofill, hover, focus, focusVisible, focusWithin, active, current, checked, indeterminate, selected, expanded, pressed, invalid, userInvalid, readOnly, disabled. */
    /** A child that is one of these with two neighbouring characters swapped warns: last, only, even, link, open. */
    [k: string]: StateAlias | StateExtension | undefined;
  };
  presets?: Presets;
  breakpoints?: Breakpoints;
  containers?: Containers;
  rootSize?: number;
  queryUnit?: "px" | "em" | "rem";
  colors?: ColorsDomain;
  typography?: TypographyDomain;
  layout?: LayoutDomain;
  borders?: BordersDomain;
  effects?: EffectsDomain;
  animation?: AnimationDomain;
  components?: Components;
  globals?: Globals;
  utilities?: Utilities;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  /** prefix is a key of refract.config.ts, not of the theme; move it to refract.config.ts: prefix: "ds" (the prefix of tokens from outside the theme is external: { prefix }) */
  readonly prefix?: never;
  /** out is a key of refract.config.ts, not of the theme; move it to refract.config.ts */
  readonly out?: never;
  /** themes is a key of refract.config.ts, not of the theme; move it to refract.config.ts */
  readonly themes?: never;
  /** adapters is a key of refract.config.ts, not of the theme; move it to refract.config.ts */
  readonly adapters?: never;
};
export type RawThemeInput = {
  $schema?: string;
  /** add format: 2 (refract check --fix adds it to a 0.2 theme; refract migrate rewrites a 0.1 theme) */
  format?: 2;
  extends?: string | {
    format?: 2;
    /** 0.1's extends: { prefix } is external: { prefix } in 0.2; write external: { prefix: "<v>" }; extends names a parent theme (refract migrate rewrites both) */
    readonly prefix?: never;
    [k: string]: unknown | 2 | undefined;
  };
  external?: {
    prefix: string;
  };
  brands?: Brands;
  modes?: {
    /** 0.1's nesting is gone: modes nest in any order and depth; remove nesting (refract migrate removes it) */
    readonly nesting?: never;
    [k: string]: ModeEntry | undefined;
  };
  states?: {
    first?: StateExtension;
    last?: StateExtension;
    only?: StateExtension;
    odd?: StateExtension;
    even?: StateExtension;
    empty?: StateExtension;
    link?: StateExtension;
    visited?: StateExtension;
    target?: StateExtension;
    placeholderShown?: StateExtension;
    required?: StateExtension;
    optional?: StateExtension;
    autofill?: StateExtension;
    hover?: StateExtension;
    focus?: StateExtension;
    focusVisible?: StateExtension;
    focusWithin?: StateExtension;
    active?: StateExtension;
    current?: StateExtension;
    checked?: StateExtension;
    indeterminate?: StateExtension;
    selected?: StateExtension;
    expanded?: StateExtension;
    open?: StateExtension;
    pressed?: StateExtension;
    invalid?: StateExtension;
    userInvalid?: StateExtension;
    readOnly?: StateExtension;
    disabled?: StateExtension;
    /** A child named one or two edits from a grammar key warns: first, empty, visited, target, placeholderShown, required, optional, autofill, hover, focus, focusVisible, focusWithin, active, current, checked, indeterminate, selected, expanded, pressed, invalid, userInvalid, readOnly, disabled. */
    /** A child that is one of these with two neighbouring characters swapped warns: last, only, even, link, open. */
    [k: string]: StateAlias | StateExtension | undefined;
  };
  presets?: Presets;
  breakpoints?: Breakpoints;
  containers?: Containers;
  rootSize?: number;
  queryUnit?: "px" | "em" | "rem";
  colors?: ColorsDomain;
  typography?: TypographyDomain;
  layout?: LayoutDomain;
  borders?: BordersDomain;
  effects?: EffectsDomain;
  animation?: AnimationDomain;
  components?: Components;
  globals?: Globals;
  utilities?: Utilities;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  /** prefix is a key of refract.config.ts, not of the theme; move it to refract.config.ts: prefix: "ds" (the prefix of tokens from outside the theme is external: { prefix }) */
  readonly prefix?: never;
  /** out is a key of refract.config.ts, not of the theme; move it to refract.config.ts */
  readonly out?: never;
  /** themes is a key of refract.config.ts, not of the theme; move it to refract.config.ts */
  readonly themes?: never;
  /** adapters is a key of refract.config.ts, not of the theme; move it to refract.config.ts */
  readonly adapters?: never;
};
/**
 * brands (name → brand)
 * brands
 */
export type Brands = {
  /** "default" is the parent's value; name the brand (default is the parent's value: name the brand) */
  readonly default?: never;
  [k: string]: Brand | undefined;
};
/**
 * a brand
 * a brand (the theme's domains: colors, typography, layout, borders, effects, animation; route)
 */
export type Brand = {
  colors?: ColorsBrandDomain;
  typography?: TypographyBrandDomain;
  layout?: LayoutBrandDomain;
  borders?: BordersBrandDomain;
  effects?: EffectsBrandDomain;
  animation?: AnimationBrandDomain;
  route?: "island";
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/**
 * the colors domain of a brand
 * colors
 */
export type ColorsBrandDomain = {
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  [k: string]: null | ColorTokenPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/** a value or a token */
export type ColorTokenPartial = ColorValue | readonly [ColorPairItem, ColorPairItem] | ColorBareValue | {
  base?: ColorValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | ColorEntryPartial;
    };
  };
  when?: readonly ColorWhenInChild[];
  at?: ColorAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ladder?: null | LadderPartial;
  palette?: string;
  harmony?: null | HarmonyPartial;
  live?: boolean;
  on?: ColorChildPartial;
  $new?: true;
  $replace?: true;
  step?: never;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, ladder, palette, harmony. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when, live. */
  [k: string]: null | ColorChildPartial | ColorValue | {
    [k: string]: null | {
      [k: string]: null | ColorEntryPartial;
    };
  } | readonly ColorWhenInChild[] | ColorAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | LadderPartial | HarmonyPartial | boolean | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type ColorValue = string | number | readonly [ColorPairItem, ColorPairItem] | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never; step?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never; step?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never; step?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never; step?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never; step?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never; step?: never } | ColorStep & { ref?: never; join?: never; external?: never; var?: never; local?: never; literal?: never };
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type ColorPairItem = string | number | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never; step?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never; step?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never; step?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never; step?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never; step?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never; step?: never } | ColorStep & { ref?: never; join?: never; external?: never; var?: never; local?: never; literal?: never };
/**
 * a reference
 * a reference (keys: ref, modifiers)
 */
export type Derivation = {
  ref: TokenPath;
  modifiers?: readonly Modifier[];
};
/** a modifier: one function with its arguments (multiply, add, pow, round, alpha, contrast, adjust, shift) */
export type Modifier = {
  multiply: MultiplyArg;
  add?: never;
  pow?: never;
  round?: never;
  alpha?: never;
  contrast?: never;
  adjust?: never;
  shift?: never;
} | {
  add: AddArg;
  multiply?: never;
  pow?: never;
  round?: never;
  alpha?: never;
  contrast?: never;
  adjust?: never;
  shift?: never;
} | {
  pow: PowArg;
  multiply?: never;
  add?: never;
  round?: never;
  alpha?: never;
  contrast?: never;
  adjust?: never;
  shift?: never;
} | {
  round: RoundArg;
  multiply?: never;
  add?: never;
  pow?: never;
  alpha?: never;
  contrast?: never;
  adjust?: never;
  shift?: never;
} | {
  alpha: AlphaArg;
  multiply?: never;
  add?: never;
  pow?: never;
  round?: never;
  contrast?: never;
  adjust?: never;
  shift?: never;
} | {
  contrast: ContrastArg;
  multiply?: never;
  add?: never;
  pow?: never;
  round?: never;
  alpha?: never;
  adjust?: never;
  shift?: never;
} | {
  adjust: AdjustArg;
  multiply?: never;
  add?: never;
  pow?: never;
  round?: never;
  alpha?: never;
  contrast?: never;
  shift?: never;
} | {
  shift: ShiftArg;
  multiply?: never;
  add?: never;
  pow?: never;
  round?: never;
  alpha?: never;
  contrast?: never;
  adjust?: never;
};
/** one operand: a number or a ref */
export type MultiplyArg = number | Derivation;
/** one operand: a number, a length string, a time string or a ref */
export type AddArg = number | string | Derivation;
/** an exponent: a number or a ref */
export type PowArg = number | PowReference;
/**
 * a reference
 * a reference (keys: ref)
 */
export type PowReference = {
  ref: TokenPath;
  /** a derived exponent gets its own token; add a token for it and ref() it here */
  readonly modifiers?: never;
};
export type RoundArg = number;
/** a number from 0 to 1 or a ref to an opacity token */
export type AlphaArg = number | AlphaReference;
/**
 * a reference
 * a reference (keys: ref)
 */
export type AlphaReference = {
  ref: TokenPath;
  /** a derived opacity gets its own token; add a token for it and ref() it here */
  readonly modifiers?: never;
};
/** a list of candidates, or { candidates, method, over } */
export type ContrastArg = ContrastCandidates | {
  candidates: ContrastCandidates;
  method?: "wcag2" | "apca";
  over?: ContrastOver;
};
export type ContrastCandidates = readonly ContrastCandidate[];
/** a candidate: a reference or a colour */
export type ContrastCandidate = string | ContrastCandidateReference;
/**
 * a reference
 * a reference (keys: ref)
 */
export type ContrastCandidateReference = {
  ref: TokenPath;
  /** a contrast candidate is a reference or a colour, not a derivation; give the derived colour its own token and ref() it */
  readonly modifiers?: never;
};
export type ContrastOver = readonly ContrastOverReference[];
/**
 * a reference
 * a reference (keys: ref)
 */
export type ContrastOverReference = {
  ref: TokenPath;
  /** a contrast background is a token; give the derived colour its own token and ref() it */
  readonly modifiers?: never;
};
/**
 * an adjustment: { l?, c?, h? } with numbers
 * an adjustment (keys: l, c, h)
 */
export type AdjustArg = {
  l?: number;
  c?: number;
  h?: number;
};
/** a number from -100 to 100 (lightness points) or a ref */
export type ShiftArg = number | Derivation;
/**
 * a join
 * a join (keys: join)
 */
export type Join = {
  join: readonly (string | number | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | JoinReference & { join?: never; external?: never; var?: never; local?: never; literal?: never } | External & { join?: never; ref?: never; var?: never; local?: never; literal?: never } | Var & { join?: never; ref?: never; external?: never; local?: never; literal?: never } | LocalDenied & { join?: never; ref?: never; external?: never; var?: never; literal?: never } | Literal & { join?: never; ref?: never; external?: never; var?: never; local?: never })[];
};
/**
 * a reference
 * a reference
 */
export type JoinReference = {
  ref: TokenPath;
  /** a derived value in a join is given its own token first; add a token (colors.shade: alpha("colors.ink", 0.1)) and ref() it in the join */
  readonly modifiers?: never;
};
/**
 * an external reference
 * an external reference (keys: external)
 */
export type External = {
  external: string;
  /** a derivation names a theme token as its source; give the external or var its own token (colors.parent: { external: "colors.brand" }), then derive over ref("colors.parent") */
  readonly modifiers?: never;
};
/**
 * a foreign variable
 * a foreign variable (keys: var, fallback)
 */
export type Var = {
  var: `--${string}`;
  fallback?: Value;
  /** a derivation names a theme token as its source; give the external or var its own token (colors.parent: { external: "colors.brand" }), then derive over ref("colors.parent") */
  readonly modifiers?: never;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type Value = string | number | readonly [PairItem, PairItem] | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type PairItem = string | number | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value */
export type LocalDenied = {
  /** local() reads a component variable: it is written only in a component's declarations; write the value here, or ref() a token */
  readonly local?: never;
};
/**
 * a literal
 * a literal (keys: literal)
 */
export type Literal = {
  literal: string;
};
/**
 * a step
 * a step (keys: step)
 */
export type ColorStep = {
  step: number | string;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type ColorBareValue = string | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value or a mode entry */
export type ColorEntryPartial = ColorValue | {
  base?: ColorValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | ColorEntryPartial;
    };
  };
  when?: readonly ColorWhenInChild[];
  at?: ColorAtPartial;
  ladder?: LadderEntryPartial;
  on?: ColorChildPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  step?: never;
  /** A child named one or two edits from a grammar key warns: modes, ladder. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | ColorChildEntryPartial | ColorValue | {
    [k: string]: null | {
      [k: string]: null | ColorEntryPartial;
    };
  } | readonly ColorWhenInChild[] | ColorAtPartial | LadderEntryPartial | ColorChildPartial | undefined;
};
/** a when entry */
export type ColorWhenInChild = {
  if: TokenCondition;
  remove: true;
} | ColorWhenPartial & { remove?: never };
/**
 * a token condition
 * a token's condition (key: at)
 */
export type TokenCondition = {
  at?: string | {
    only: string;
    min?: never;
  } | {
    min: string;
    max: string;
    only?: never;
  } | {
    /** write { max: "md" }, { only: "md" } or { min, max } */
    max: string;
    only?: never;
    min?: never;
  };
  /** a token's when holds breakpoints only (at); mode is not one; write the value in the token's modes table (modes: { theme: { dark: … } }); a breakpoint under a mode is a when inside that mode's entry */
  readonly mode?: never;
  /** a token's when holds breakpoints only (at); container is not one; a root variable can't change inside @container: write the container value on the part that reads the token */
  readonly container?: never;
  /** a token's when holds breakpoints only (at); state is not one; condition the part that reads the token, or give it another token */
  readonly state?: never;
  /** a token's when holds breakpoints only (at); aria is not one; condition the part that reads the token, or give it another token */
  readonly aria?: never;
  /** a token's when holds breakpoints only (at); axis is not one; condition the part that reads the token, or give it another token */
  readonly axis?: never;
  /** a token's when holds breakpoints only (at); data is not one; condition the part that reads the token, or give it another token */
  readonly data?: never;
  /** a token's when holds breakpoints only (at); env is not one; condition the part that reads the token, or give it another token */
  readonly env?: never;
  /** a token's when holds breakpoints only (at); has is not one; condition the part that reads the token, or give it another token */
  readonly has?: never;
  /** a token's when holds breakpoints only (at); within is not one; condition the part that reads the token, or give it another token */
  readonly within?: never;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type ColorWhenPartial = {
  if: TokenCondition;
  value: ColorValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type ColorAtPartial = {
  [k: string]: null | ColorValue;
};
/** true, a seed or a ladder object */
export type LadderEntryPartial = true | string | Derivation | {
  curve?: "table" | "linear";
  labels?: readonly number[];
  at?: {
    [k: string]: null | LadderPinPartial;
  };
  anchor?: 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950;
  lightness?: readonly [number, number];
  ref?: never;
};
/** a colour or { l, c?, h? } */
export type LadderPinPartial = string | {
  l?: number;
  c?: number;
  h?: number;
};
/** a value or a child token */
export type ColorChildPartial = ColorValue | {
  base?: ColorValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | ColorChildEntryPartial;
    };
  };
  when?: readonly ColorWhenInChild[];
  at?: ColorAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  live?: boolean;
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  step?: never;
};
/** a value or a mode entry */
export type ColorChildEntryPartial = ColorValue | {
  base?: ColorValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | ColorChildEntryPartial;
    };
  };
  when?: readonly ColorWhenInChild[];
  at?: ColorAtPartial;
  ladder?: LadderEntryPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  step?: never;
};
/** true, a seed, a [light, dark] pair or a ladder object */
export type LadderPartial = true | string | Derivation | readonly [(string | Derivation), (string | Derivation)] | {
  curve?: "table" | "linear";
  labels?: readonly number[];
  at?: {
    [k: string]: null | LadderPinPartial;
  };
  anchor?: 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950;
  lightness?: readonly [number, number];
  ref?: never;
};
/** a scheme or { scheme: [names] } */
export type HarmonyPartial = "complement" | "analogous" | "split-complement" | "triadic" | "tetradic" | {
  complement?: readonly [string];
  analogous?: readonly [string, string];
  "split-complement"?: readonly [string, string];
  triadic?: readonly [string, string];
  tetradic?: readonly [string, string, string];
};
/**
 * the typography domain of a brand
 * typography of a brand (keys: fontFamily, fontSize, fontWeight, lineHeight, letterSpacing, textTransform)
 */
export type TypographyBrandDomain = {
  fontFamily?: null | FontFamilyTokenPartial;
  fontSize?: null | LengthTokenPartial;
  fontWeight?: null | FontWeightTokenPartial;
  lineHeight?: null | LineHeightTokenPartial;
  letterSpacing?: null | LetterSpacingTokenPartial;
  textTransform?: null | TextTransformTokenPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** a value or a token */
export type FontFamilyTokenPartial = FontFamilyValue | {
  base?: FontFamilyValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | FontFamilyEntryPartial;
    };
  };
  when?: readonly FontFamilyWhenInChild[];
  at?: FontFamilyAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | FontFamilyChildPartial | FontFamilyValue | {
    [k: string]: null | {
      [k: string]: null | FontFamilyEntryPartial;
    };
  } | readonly FontFamilyWhenInChild[] | FontFamilyAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type FontFamilyValue = string | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | FontFamilyLiteral & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/**
 * a literal
 * a literal (keys: literal)
 */
export type FontFamilyLiteral = {
  literal: string;
};
/** a value or a mode entry */
export type FontFamilyEntryPartial = FontFamilyValue | {
  base?: FontFamilyValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | FontFamilyEntryPartial;
    };
  };
  when?: readonly FontFamilyWhenInChild[];
  at?: FontFamilyAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | FontFamilyChildEntryPartial | FontFamilyValue | {
    [k: string]: null | {
      [k: string]: null | FontFamilyEntryPartial;
    };
  } | readonly FontFamilyWhenInChild[] | FontFamilyAtPartial | undefined;
};
/** a when entry */
export type FontFamilyWhenInChild = {
  if: TokenCondition;
  remove: true;
} | FontFamilyWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type FontFamilyWhenPartial = {
  if: TokenCondition;
  value: FontFamilyValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type FontFamilyAtPartial = {
  [k: string]: null | FontFamilyValue;
};
/** a value or a mode entry */
export type FontFamilyChildEntryPartial = FontFamilyValue | {
  base?: FontFamilyValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | FontFamilyChildEntryPartial;
    };
  };
  when?: readonly FontFamilyWhenInChild[];
  at?: FontFamilyAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type FontFamilyChildPartial = FontFamilyValue | {
  base?: FontFamilyValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | FontFamilyChildEntryPartial;
    };
  };
  when?: readonly FontFamilyWhenInChild[];
  at?: FontFamilyAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type LengthTokenPartial = LengthValue | {
  base?: LengthValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | LengthEntryPartial;
    };
  };
  when?: readonly LengthWhenInChild[];
  at?: LengthAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  scale?: LengthScalePartial;
  unit?: "px" | "rem";
  live?: boolean;
  fluid?: FluidPartial;
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale, fluid. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when, unit, live. */
  [k: string]: null | LengthChildPartial | LengthValue | {
    [k: string]: null | {
      [k: string]: null | LengthEntryPartial;
    };
  } | readonly LengthWhenInChild[] | LengthAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | LengthScalePartial | "px" | "rem" | boolean | FluidPartial | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type LengthValue = "auto" | "none" | "normal" | "stretch" | "thin" | "medium" | "thick" | "fit-content" | "min-content" | "max-content" | "inherit" | "initial" | "unset" | "revert" | "revert-layer" | (string & {}) | number | readonly [LengthPairItem, LengthPairItem] | FluidReference & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type LengthPairItem = "auto" | "none" | "normal" | "stretch" | "thin" | "medium" | "thick" | "fit-content" | "min-content" | "max-content" | "inherit" | "initial" | "unset" | "revert" | "revert-layer" | (string & {}) | number | FluidReference & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/**
 * a reference
 * a reference (keys: ref, modifiers, fluid)
 */
export type FluidReference = {
  ref: TokenPath;
  modifiers?: readonly Modifier[];
  fluid?: FluidPair;
};
/**
 * a fluid between two steps
 * a fluid between two steps (keys: from, to, follow, value)
 */
export type FluidPair = {
  from?: FluidEdge;
  to?: FluidEdge;
  follow?: "viewport" | "container";
  /** name the large end (fluid: { to: "xl", value: ref("layout.spacing.2xl") }) */
  value: FluidEnd;
};
/** a breakpoint name, a width (480, "40rem") or a container size ("@card/md") */
export type FluidEdge = number | string;
/**
 * a reference
 * a reference
 */
export type FluidEnd = {
  ref: TokenPath;
  /** the large end is a reference alone; give a derived end its own token and ref() it */
  readonly modifiers?: never;
};
/** a value or a mode entry */
export type LengthEntryPartial = LengthValue | {
  base?: LengthValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | LengthEntryPartial;
    };
  };
  when?: readonly LengthWhenInChild[];
  at?: LengthAtPartial;
  scale?: LengthScalePartial;
  fluid?: FluidEntryPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale, fluid. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | LengthChildEntryPartial | LengthValue | {
    [k: string]: null | {
      [k: string]: null | LengthEntryPartial;
    };
  } | readonly LengthWhenInChild[] | LengthAtPartial | LengthScalePartial | FluidEntryPartial | undefined;
};
/** a when entry */
export type LengthWhenInChild = {
  if: TokenCondition;
  remove: true;
} | LengthWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type LengthWhenPartial = {
  if: TokenCondition;
  value: LengthValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type LengthAtPartial = {
  [k: string]: null | LengthValue;
};
/** a ratio above 1, a named ratio, a factor map or a scale with curve, ratio, steps, anchor, factors or at */
export type LengthScalePartial = number | "minor-second" | "major-second" | "minor-third" | "major-third" | "perfect-fourth" | "augmented-fourth" | "perfect-fifth" | "golden" | LengthScaleParamsPartial | ScaleFactorsPartial & { curve?: never; ratio?: never; steps?: never; anchor?: never; factors?: never; precision?: never; at?: never };
/**
 * a scale
 * a scale (keys: curve, ratio, steps, anchor, factors, precision, at)
 */
export type LengthScaleParamsPartial = {
  curve?: "modular" | "multiples";
  ratio?: ScaleRatioPartial;
  steps?: ScaleStepsPartial;
  anchor?: string;
  factors?: ScaleFactorsPartial;
  at?: LengthScalePinsPartial;
  precision?: number;
};
/** a number above 1 or a named ratio */
export type ScaleRatioPartial = number | "minor-second" | "major-second" | "minor-third" | "major-third" | "perfect-fourth" | "augmented-fourth" | "perfect-fifth" | "golden";
export type ScaleStepsPartial = readonly string[];
/** a map of steps to factors */
export type ScaleFactorsPartial = {
  [k: string]: null | number;
};
/** a map of steps to values */
export type LengthScalePinsPartial = {
  [k: string]: null | number | ScalePinLength;
};
/** a pin */
export type ScalePinLength = `${number}px` | `${number}rem` | `${number}em`;
/** a fluid range, or null to remove it */
export type FluidEntryPartial = null | FluidRangePartial;
/**
 * a fluid range
 * a fluid range (keys: from, to, base, ratio, follow)
 */
export type FluidRangePartial = {
  from?: FluidEdgePartial;
  to?: FluidEdgePartial;
  follow?: "viewport" | "container";
  base?: number;
  ratio?: ScaleRatioPartial;
  /** value is for one token between two steps; write it on a reference: { ref: ref("layout.spacing.md"), fluid: { to: "xl", value: ref("layout.spacing.2xl") } } */
  readonly value?: never;
};
/** a breakpoint name, a width (480, "40rem") or a container size ("@card/md") */
export type FluidEdgePartial = number | string;
/** a value or a mode entry */
export type LengthChildEntryPartial = LengthValue | {
  base?: LengthValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | LengthChildEntryPartial;
    };
  };
  when?: readonly LengthWhenInChild[];
  at?: LengthAtPartial;
  scale?: LengthScalePartial;
  fluid?: FluidEntryPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
export type FluidPartial = null | {
  from?: FluidEdgePartial;
  to?: FluidEdgePartial;
  follow?: "viewport" | "container";
  base?: number;
  ratio?: ScaleRatioPartial;
  /** value is for one token between two steps; write it on a reference: { ref: ref("layout.spacing.md"), fluid: { to: "xl", value: ref("layout.spacing.2xl") } } */
  readonly value?: never;
};
/** a value or a child token */
export type LengthChildPartial = LengthValue | {
  base?: LengthValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | LengthChildEntryPartial;
    };
  };
  when?: readonly LengthWhenInChild[];
  at?: LengthAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type FontWeightTokenPartial = FontWeightValue | {
  base?: FontWeightValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | FontWeightEntryPartial;
    };
  };
  when?: readonly FontWeightWhenInChild[];
  at?: FontWeightAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | FontWeightChildPartial | FontWeightValue | {
    [k: string]: null | {
      [k: string]: null | FontWeightEntryPartial;
    };
  } | readonly FontWeightWhenInChild[] | FontWeightAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type FontWeightValue = "normal" | "bold" | "lighter" | "bolder" | number | readonly [FontWeightPairItem, FontWeightPairItem] | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | {
  /** a fontWeight value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type FontWeightPairItem = "normal" | "bold" | "lighter" | "bolder" | number | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | {
  /** a fontWeight value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value or a mode entry */
export type FontWeightEntryPartial = FontWeightValue | {
  base?: FontWeightValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | FontWeightEntryPartial;
    };
  };
  when?: readonly FontWeightWhenInChild[];
  at?: FontWeightAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | FontWeightChildEntryPartial | FontWeightValue | {
    [k: string]: null | {
      [k: string]: null | FontWeightEntryPartial;
    };
  } | readonly FontWeightWhenInChild[] | FontWeightAtPartial | undefined;
};
/** a when entry */
export type FontWeightWhenInChild = {
  if: TokenCondition;
  remove: true;
} | FontWeightWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type FontWeightWhenPartial = {
  if: TokenCondition;
  value: FontWeightValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type FontWeightAtPartial = {
  [k: string]: null | FontWeightValue;
};
/** a value or a mode entry */
export type FontWeightChildEntryPartial = FontWeightValue | {
  base?: FontWeightValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | FontWeightChildEntryPartial;
    };
  };
  when?: readonly FontWeightWhenInChild[];
  at?: FontWeightAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type FontWeightChildPartial = FontWeightValue | {
  base?: FontWeightValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | FontWeightChildEntryPartial;
    };
  };
  when?: readonly FontWeightWhenInChild[];
  at?: FontWeightAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type LineHeightTokenPartial = LineHeightValue | {
  base?: LineHeightValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | LineHeightEntryPartial;
    };
  };
  when?: readonly LineHeightWhenInChild[];
  at?: LineHeightAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | LineHeightChildPartial | LineHeightValue | {
    [k: string]: null | {
      [k: string]: null | LineHeightEntryPartial;
    };
  } | readonly LineHeightWhenInChild[] | LineHeightAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type LineHeightValue = "normal" | (string & {}) | number | readonly [LineHeightPairItem, LineHeightPairItem] | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type LineHeightPairItem = "normal" | (string & {}) | number | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value or a mode entry */
export type LineHeightEntryPartial = LineHeightValue | {
  base?: LineHeightValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | LineHeightEntryPartial;
    };
  };
  when?: readonly LineHeightWhenInChild[];
  at?: LineHeightAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | LineHeightChildEntryPartial | LineHeightValue | {
    [k: string]: null | {
      [k: string]: null | LineHeightEntryPartial;
    };
  } | readonly LineHeightWhenInChild[] | LineHeightAtPartial | undefined;
};
/** a when entry */
export type LineHeightWhenInChild = {
  if: TokenCondition;
  remove: true;
} | LineHeightWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type LineHeightWhenPartial = {
  if: TokenCondition;
  value: LineHeightValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type LineHeightAtPartial = {
  [k: string]: null | LineHeightValue;
};
/** a value or a mode entry */
export type LineHeightChildEntryPartial = LineHeightValue | {
  base?: LineHeightValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | LineHeightChildEntryPartial;
    };
  };
  when?: readonly LineHeightWhenInChild[];
  at?: LineHeightAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type LineHeightChildPartial = LineHeightValue | {
  base?: LineHeightValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | LineHeightChildEntryPartial;
    };
  };
  when?: readonly LineHeightWhenInChild[];
  at?: LineHeightAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type LetterSpacingTokenPartial = LetterSpacingValue | {
  base?: LetterSpacingValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | LetterSpacingEntryPartial;
    };
  };
  when?: readonly LetterSpacingWhenInChild[];
  at?: LetterSpacingAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  unit?: "em" | "px";
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when, unit. */
  [k: string]: null | LetterSpacingChildPartial | LetterSpacingValue | {
    [k: string]: null | {
      [k: string]: null | LetterSpacingEntryPartial;
    };
  } | readonly LetterSpacingWhenInChild[] | LetterSpacingAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | "em" | "px" | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type LetterSpacingValue = "auto" | "none" | "normal" | "stretch" | "thin" | "medium" | "thick" | "fit-content" | "min-content" | "max-content" | "inherit" | "initial" | "unset" | "revert" | "revert-layer" | (string & {}) | number | readonly [LetterSpacingPairItem, LetterSpacingPairItem] | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type LetterSpacingPairItem = "auto" | "none" | "normal" | "stretch" | "thin" | "medium" | "thick" | "fit-content" | "min-content" | "max-content" | "inherit" | "initial" | "unset" | "revert" | "revert-layer" | (string & {}) | number | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value or a mode entry */
export type LetterSpacingEntryPartial = LetterSpacingValue | {
  base?: LetterSpacingValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | LetterSpacingEntryPartial;
    };
  };
  when?: readonly LetterSpacingWhenInChild[];
  at?: LetterSpacingAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | LetterSpacingChildEntryPartial | LetterSpacingValue | {
    [k: string]: null | {
      [k: string]: null | LetterSpacingEntryPartial;
    };
  } | readonly LetterSpacingWhenInChild[] | LetterSpacingAtPartial | undefined;
};
/** a when entry */
export type LetterSpacingWhenInChild = {
  if: TokenCondition;
  remove: true;
} | LetterSpacingWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type LetterSpacingWhenPartial = {
  if: TokenCondition;
  value: LetterSpacingValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type LetterSpacingAtPartial = {
  [k: string]: null | LetterSpacingValue;
};
/** a value or a mode entry */
export type LetterSpacingChildEntryPartial = LetterSpacingValue | {
  base?: LetterSpacingValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | LetterSpacingChildEntryPartial;
    };
  };
  when?: readonly LetterSpacingWhenInChild[];
  at?: LetterSpacingAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type LetterSpacingChildPartial = LetterSpacingValue | {
  base?: LetterSpacingValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | LetterSpacingChildEntryPartial;
    };
  };
  when?: readonly LetterSpacingWhenInChild[];
  at?: LetterSpacingAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type TextTransformTokenPartial = TextTransformValue | {
  base?: TextTransformValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | TextTransformEntryPartial;
    };
  };
  when?: readonly TextTransformWhenInChild[];
  at?: TextTransformAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | TextTransformChildPartial | TextTransformValue | {
    [k: string]: null | {
      [k: string]: null | TextTransformEntryPartial;
    };
  } | readonly TextTransformWhenInChild[] | TextTransformAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type TextTransformValue = "none" | "capitalize" | "uppercase" | "lowercase" | "full-width" | "full-size-kana" | readonly [TextTransformPairItem, TextTransformPairItem] | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | {
  /** a textTransform value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type TextTransformPairItem = "none" | "capitalize" | "uppercase" | "lowercase" | "full-width" | "full-size-kana" | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | {
  /** a textTransform value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value or a mode entry */
export type TextTransformEntryPartial = TextTransformValue | {
  base?: TextTransformValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | TextTransformEntryPartial;
    };
  };
  when?: readonly TextTransformWhenInChild[];
  at?: TextTransformAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | TextTransformChildEntryPartial | TextTransformValue | {
    [k: string]: null | {
      [k: string]: null | TextTransformEntryPartial;
    };
  } | readonly TextTransformWhenInChild[] | TextTransformAtPartial | undefined;
};
/** a when entry */
export type TextTransformWhenInChild = {
  if: TokenCondition;
  remove: true;
} | TextTransformWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type TextTransformWhenPartial = {
  if: TokenCondition;
  value: TextTransformValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type TextTransformAtPartial = {
  [k: string]: null | TextTransformValue;
};
/** a value or a mode entry */
export type TextTransformChildEntryPartial = TextTransformValue | {
  base?: TextTransformValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | TextTransformChildEntryPartial;
    };
  };
  when?: readonly TextTransformWhenInChild[];
  at?: TextTransformAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type TextTransformChildPartial = TextTransformValue | {
  base?: TextTransformValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | TextTransformChildEntryPartial;
    };
  };
  when?: readonly TextTransformWhenInChild[];
  at?: TextTransformAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/**
 * the layout domain of a brand
 * layout of a brand (keys: spacing, gutters, sizes, aspectRatio)
 */
export type LayoutBrandDomain = {
  spacing?: null | SpacingTokenPartial;
  gutters?: null | SpacingTokenPartial;
  sizes?: null | SpacingTokenPartial;
  aspectRatio?: null | RatioTokenPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** a value or a token */
export type SpacingTokenPartial = SpacingValue | {
  base?: SpacingValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | SpacingEntryPartial;
    };
  };
  when?: readonly SpacingWhenInChild[];
  at?: SpacingAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  scale?: LengthScalePartial;
  unit?: "px" | "rem";
  live?: boolean;
  fluid?: FluidPartial;
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale, fluid. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when, unit, live. */
  [k: string]: null | SpacingChildPartial | SpacingValue | {
    [k: string]: null | {
      [k: string]: null | SpacingEntryPartial;
    };
  } | readonly SpacingWhenInChild[] | SpacingAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | LengthScalePartial | "px" | "rem" | boolean | FluidPartial | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type SpacingValue = "auto" | "none" | "normal" | "stretch" | "thin" | "medium" | "thick" | "fit-content" | "min-content" | "max-content" | "inherit" | "initial" | "unset" | "revert" | "revert-layer" | (string & {}) | number | readonly [SpacingPairItem, SpacingPairItem] | FluidReference & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type SpacingPairItem = "auto" | "none" | "normal" | "stretch" | "thin" | "medium" | "thick" | "fit-content" | "min-content" | "max-content" | "inherit" | "initial" | "unset" | "revert" | "revert-layer" | (string & {}) | number | FluidReference & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value or a mode entry */
export type SpacingEntryPartial = SpacingValue | {
  base?: SpacingValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | SpacingEntryPartial;
    };
  };
  when?: readonly SpacingWhenInChild[];
  at?: SpacingAtPartial;
  scale?: LengthScalePartial;
  fluid?: FluidEntryPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale, fluid. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | SpacingChildEntryPartial | SpacingValue | {
    [k: string]: null | {
      [k: string]: null | SpacingEntryPartial;
    };
  } | readonly SpacingWhenInChild[] | SpacingAtPartial | LengthScalePartial | FluidEntryPartial | undefined;
};
/** a when entry */
export type SpacingWhenInChild = {
  if: TokenCondition;
  remove: true;
} | SpacingWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type SpacingWhenPartial = {
  if: TokenCondition;
  value: SpacingValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type SpacingAtPartial = {
  [k: string]: null | SpacingValue;
};
/** a value or a mode entry */
export type SpacingChildEntryPartial = SpacingValue | {
  base?: SpacingValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | SpacingChildEntryPartial;
    };
  };
  when?: readonly SpacingWhenInChild[];
  at?: SpacingAtPartial;
  scale?: LengthScalePartial;
  fluid?: FluidEntryPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type SpacingChildPartial = SpacingValue | {
  base?: SpacingValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | SpacingChildEntryPartial;
    };
  };
  when?: readonly SpacingWhenInChild[];
  at?: SpacingAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type RatioTokenPartial = RatioValue | {
  base?: RatioValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | RatioEntryPartial;
    };
  };
  when?: readonly RatioWhenInChild[];
  at?: RatioAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | RatioChildPartial | RatioValue | {
    [k: string]: null | {
      [k: string]: null | RatioEntryPartial;
    };
  } | readonly RatioWhenInChild[] | RatioAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type RatioValue = `${number} / ${number}` | `${number}/${number}` | number | readonly [RatioPairItem, RatioPairItem] | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | {
  /** a ratio value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type RatioPairItem = `${number} / ${number}` | `${number}/${number}` | number | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | {
  /** a ratio value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value or a mode entry */
export type RatioEntryPartial = RatioValue | {
  base?: RatioValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | RatioEntryPartial;
    };
  };
  when?: readonly RatioWhenInChild[];
  at?: RatioAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | RatioChildEntryPartial | RatioValue | {
    [k: string]: null | {
      [k: string]: null | RatioEntryPartial;
    };
  } | readonly RatioWhenInChild[] | RatioAtPartial | undefined;
};
/** a when entry */
export type RatioWhenInChild = {
  if: TokenCondition;
  remove: true;
} | RatioWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type RatioWhenPartial = {
  if: TokenCondition;
  value: RatioValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type RatioAtPartial = {
  [k: string]: null | RatioValue;
};
/** a value or a mode entry */
export type RatioChildEntryPartial = RatioValue | {
  base?: RatioValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | RatioChildEntryPartial;
    };
  };
  when?: readonly RatioWhenInChild[];
  at?: RatioAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type RatioChildPartial = RatioValue | {
  base?: RatioValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | RatioChildEntryPartial;
    };
  };
  when?: readonly RatioWhenInChild[];
  at?: RatioAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/**
 * the borders domain of a brand
 * borders of a brand (keys: width, radius, offset, style)
 */
export type BordersBrandDomain = {
  width?: null | SpacingTokenPartial;
  radius?: null | SpacingTokenPartial;
  offset?: null | SpacingTokenPartial;
  style?: null | StrokeStyleTokenPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** a value or a token */
export type StrokeStyleTokenPartial = StrokeStyleValue | {
  base?: StrokeStyleValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | StrokeStyleEntryPartial;
    };
  };
  when?: readonly StrokeStyleWhenInChild[];
  at?: StrokeStyleAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | StrokeStyleChildPartial | StrokeStyleValue | {
    [k: string]: null | {
      [k: string]: null | StrokeStyleEntryPartial;
    };
  } | readonly StrokeStyleWhenInChild[] | StrokeStyleAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type StrokeStyleValue = "none" | "hidden" | "dotted" | "dashed" | "solid" | "double" | "groove" | "ridge" | "inset" | "outset" | readonly [StrokeStylePairItem, StrokeStylePairItem] | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | {
  /** a strokeStyle value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type StrokeStylePairItem = "none" | "hidden" | "dotted" | "dashed" | "solid" | "double" | "groove" | "ridge" | "inset" | "outset" | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | {
  /** a strokeStyle value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value or a mode entry */
export type StrokeStyleEntryPartial = StrokeStyleValue | {
  base?: StrokeStyleValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | StrokeStyleEntryPartial;
    };
  };
  when?: readonly StrokeStyleWhenInChild[];
  at?: StrokeStyleAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | StrokeStyleChildEntryPartial | StrokeStyleValue | {
    [k: string]: null | {
      [k: string]: null | StrokeStyleEntryPartial;
    };
  } | readonly StrokeStyleWhenInChild[] | StrokeStyleAtPartial | undefined;
};
/** a when entry */
export type StrokeStyleWhenInChild = {
  if: TokenCondition;
  remove: true;
} | StrokeStyleWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type StrokeStyleWhenPartial = {
  if: TokenCondition;
  value: StrokeStyleValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type StrokeStyleAtPartial = {
  [k: string]: null | StrokeStyleValue;
};
/** a value or a mode entry */
export type StrokeStyleChildEntryPartial = StrokeStyleValue | {
  base?: StrokeStyleValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | StrokeStyleChildEntryPartial;
    };
  };
  when?: readonly StrokeStyleWhenInChild[];
  at?: StrokeStyleAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type StrokeStyleChildPartial = StrokeStyleValue | {
  base?: StrokeStyleValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | StrokeStyleChildEntryPartial;
    };
  };
  when?: readonly StrokeStyleWhenInChild[];
  at?: StrokeStyleAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/**
 * the effects domain of a brand
 * effects of a brand (keys: shadow, gradient, blur, opacity, zIndex)
 */
export type EffectsBrandDomain = {
  shadow?: null | ShadowTokenPartial;
  gradient?: null | GradientTokenPartial;
  blur?: null | SpacingTokenPartial;
  opacity?: null | OpacityTokenPartial;
  zIndex?: null | IntegerTokenPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** a value or a token */
export type ShadowTokenPartial = ShadowValue | {
  base?: ShadowValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | ShadowEntryPartial;
    };
  };
  when?: readonly ShadowWhenInChild[];
  at?: ShadowAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  offsetY?: never;
  blur?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | ShadowChildPartial | ShadowValue | {
    [k: string]: null | {
      [k: string]: null | ShadowEntryPartial;
    };
  } | readonly ShadowWhenInChild[] | ShadowAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type ShadowValue = "none" | readonly ShadowLayer[] | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never; offsetY?: never; blur?: never } | {
  /** a shadow value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  offsetY?: never;
  blur?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never; offsetY?: never; blur?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never; offsetY?: never; blur?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never; offsetY?: never; blur?: never } | ShadowLiteral & { ref?: never; join?: never; external?: never; var?: never; local?: never; offsetY?: never; blur?: never } | ShadowLayer & { ref?: never; join?: never; external?: never; var?: never; local?: never; literal?: never };
/**
 * a shadow layer
 * a shadow layer (keys: offsetX, offsetY, blur, spread, color, inset)
 */
export type ShadowLayer = {
  offsetX?: LengthField;
  /** a shadow layer has offsetY and blur (offsetY: 1, blur: 2) */
  offsetY: LengthField;
  /** a shadow layer has offsetY and blur (offsetY: 1, blur: 2) */
  blur: BlurField;
  spread?: LengthField;
  /** a shadow layer has a colour: color: ref("colors.ink") */
  color: ColorField;
  inset?: boolean;
};
/** a length: a number, a string, a reference, an external or a var */
export type LengthField = number | "auto" | "none" | "normal" | "stretch" | "thin" | "medium" | "thick" | "fit-content" | "min-content" | "max-content" | "inherit" | "initial" | "unset" | "revert" | "revert-layer" | (string & {}) | FieldReference & { external?: never; var?: never } | External & { ref?: never; var?: never } | Var & { ref?: never; external?: never };
/**
 * a reference
 * a reference
 */
export type FieldReference = {
  ref: TokenPath;
  /** a derivation is for colours: this field takes a reference alone; give the derived value its own token and ref() that token here */
  readonly modifiers?: never;
};
/** a length from 0: a number, a string, a reference, an external or a var */
export type BlurField = number | "auto" | "none" | "normal" | "stretch" | "thin" | "medium" | "thick" | "fit-content" | "min-content" | "max-content" | "inherit" | "initial" | "unset" | "revert" | "revert-layer" | (string & {}) | FieldReference & { external?: never; var?: never } | External & { ref?: never; var?: never } | Var & { ref?: never; external?: never };
/** a colour: a reference (with modifiers), an external, a var or one of transparent, currentColor */
export type ColorField = "transparent" | "currentColor" | Derivation & { external?: never; var?: never } | External & { ref?: never; var?: never } | Var & { ref?: never; external?: never };
/**
 * a literal
 * a literal (keys: literal)
 */
export type ShadowLiteral = {
  literal: "none";
};
/** a value or a mode entry */
export type ShadowEntryPartial = ShadowValue | {
  base?: ShadowValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | ShadowEntryPartial;
    };
  };
  when?: readonly ShadowWhenInChild[];
  at?: ShadowAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  offsetY?: never;
  blur?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | ShadowChildEntryPartial | ShadowValue | {
    [k: string]: null | {
      [k: string]: null | ShadowEntryPartial;
    };
  } | readonly ShadowWhenInChild[] | ShadowAtPartial | undefined;
};
/** a when entry */
export type ShadowWhenInChild = {
  if: TokenCondition;
  remove: true;
} | ShadowWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type ShadowWhenPartial = {
  if: TokenCondition;
  value: ShadowValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type ShadowAtPartial = {
  [k: string]: null | ShadowValue;
};
/** a value or a mode entry */
export type ShadowChildEntryPartial = ShadowValue | {
  base?: ShadowValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | ShadowChildEntryPartial;
    };
  };
  when?: readonly ShadowWhenInChild[];
  at?: ShadowAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  offsetY?: never;
  blur?: never;
};
/** a value or a child token */
export type ShadowChildPartial = ShadowValue | {
  base?: ShadowValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | ShadowChildEntryPartial;
    };
  };
  when?: readonly ShadowWhenInChild[];
  at?: ShadowAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  offsetY?: never;
  blur?: never;
};
/** a value or a token */
export type GradientTokenPartial = GradientValue | {
  base?: GradientValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | GradientEntryPartial;
    };
  };
  when?: readonly GradientWhenInChild[];
  at?: GradientAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  stops?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | GradientChildPartial | GradientValue | {
    [k: string]: null | {
      [k: string]: null | GradientEntryPartial;
    };
  } | readonly GradientWhenInChild[] | GradientAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type GradientValue = "none" | readonly Gradient[] | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never; stops?: never } | {
  /** a gradient value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  stops?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never; stops?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never; stops?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never; stops?: never } | GradientLiteral & { ref?: never; join?: never; external?: never; var?: never; local?: never; stops?: never } | Gradient & { ref?: never; join?: never; external?: never; var?: never; local?: never; literal?: never };
/**
 * a gradient
 * a gradient (keys: type, angle, shape, position, stops)
 */
export type Gradient = {
  type?: "linear" | "radial" | "conic";
  angle?: number;
  shape?: "circle" | "ellipse";
  position?: readonly [number, number];
  /** a gradient has stops (at least two) */
  stops: readonly {
    /** a stop has a colour: color: ref("colors.a") */
    color: ColorField;
    position?: number;
  }[];
};
/**
 * a literal
 * a literal (keys: literal)
 */
export type GradientLiteral = {
  literal: "none";
};
/** a value or a mode entry */
export type GradientEntryPartial = GradientValue | {
  base?: GradientValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | GradientEntryPartial;
    };
  };
  when?: readonly GradientWhenInChild[];
  at?: GradientAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  stops?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | GradientChildEntryPartial | GradientValue | {
    [k: string]: null | {
      [k: string]: null | GradientEntryPartial;
    };
  } | readonly GradientWhenInChild[] | GradientAtPartial | undefined;
};
/** a when entry */
export type GradientWhenInChild = {
  if: TokenCondition;
  remove: true;
} | GradientWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type GradientWhenPartial = {
  if: TokenCondition;
  value: GradientValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type GradientAtPartial = {
  [k: string]: null | GradientValue;
};
/** a value or a mode entry */
export type GradientChildEntryPartial = GradientValue | {
  base?: GradientValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | GradientChildEntryPartial;
    };
  };
  when?: readonly GradientWhenInChild[];
  at?: GradientAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  stops?: never;
};
/** a value or a child token */
export type GradientChildPartial = GradientValue | {
  base?: GradientValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | GradientChildEntryPartial;
    };
  };
  when?: readonly GradientWhenInChild[];
  at?: GradientAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  stops?: never;
};
/** a value or a token */
export type OpacityTokenPartial = OpacityValue | {
  base?: OpacityValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | OpacityEntryPartial;
    };
  };
  when?: readonly OpacityWhenInChild[];
  at?: OpacityAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  scale?: OpacityScalePartial;
  live?: boolean;
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when, live. */
  [k: string]: null | OpacityChildPartial | OpacityValue | {
    [k: string]: null | {
      [k: string]: null | OpacityEntryPartial;
    };
  } | readonly OpacityWhenInChild[] | OpacityAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | OpacityScalePartial | boolean | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type OpacityValue = number | readonly [OpacityPairItem, OpacityPairItem] | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | {
  /** a opacity value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | OpacityLiteral & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type OpacityPairItem = number | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | {
  /** a opacity value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | OpacityLiteral & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/**
 * a literal
 * a literal (keys: literal)
 */
export type OpacityLiteral = {
  literal: never;
};
/** a value or a mode entry */
export type OpacityEntryPartial = OpacityValue | {
  base?: OpacityValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | OpacityEntryPartial;
    };
  };
  when?: readonly OpacityWhenInChild[];
  at?: OpacityAtPartial;
  scale?: OpacityScalePartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | OpacityChildEntryPartial | OpacityValue | {
    [k: string]: null | {
      [k: string]: null | OpacityEntryPartial;
    };
  } | readonly OpacityWhenInChild[] | OpacityAtPartial | OpacityScalePartial | undefined;
};
/** a when entry */
export type OpacityWhenInChild = {
  if: TokenCondition;
  remove: true;
} | OpacityWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type OpacityWhenPartial = {
  if: TokenCondition;
  value: OpacityValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type OpacityAtPartial = {
  [k: string]: null | OpacityValue;
};
/** a ratio above 1, a named ratio, a factor map or a scale with curve, ratio, steps, anchor, factors or at */
export type OpacityScalePartial = number | "minor-second" | "major-second" | "minor-third" | "major-third" | "perfect-fourth" | "augmented-fourth" | "perfect-fifth" | "golden" | OpacityScaleParamsPartial | ScaleFactorsPartial & { curve?: never; ratio?: never; steps?: never; anchor?: never; factors?: never; precision?: never; at?: never };
/**
 * a scale
 * a scale (keys: curve, ratio, steps, anchor, factors, at)
 */
export type OpacityScaleParamsPartial = {
  curve?: "modular" | "multiples";
  ratio?: ScaleRatioPartial;
  steps?: ScaleStepsPartial;
  anchor?: string;
  factors?: ScaleFactorsPartial;
  at?: OpacityScalePinsPartial;
  /** precision is for length scales; this kind rounds by its own rule; remove precision (opacity steps round to 2 places) */
  readonly precision?: never;
};
/** a map of steps to values */
export type OpacityScalePinsPartial = {
  [k: string]: null | number;
};
/** a value or a mode entry */
export type OpacityChildEntryPartial = OpacityValue | {
  base?: OpacityValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | OpacityChildEntryPartial;
    };
  };
  when?: readonly OpacityWhenInChild[];
  at?: OpacityAtPartial;
  scale?: OpacityScalePartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type OpacityChildPartial = OpacityValue | {
  base?: OpacityValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | OpacityChildEntryPartial;
    };
  };
  when?: readonly OpacityWhenInChild[];
  at?: OpacityAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type IntegerTokenPartial = IntegerValue | {
  base?: IntegerValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | IntegerEntryPartial;
    };
  };
  when?: readonly IntegerWhenInChild[];
  at?: IntegerAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  scale?: IntegerScalePartial;
  live?: boolean;
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when, live. */
  [k: string]: null | IntegerChildPartial | IntegerValue | {
    [k: string]: null | {
      [k: string]: null | IntegerEntryPartial;
    };
  } | readonly IntegerWhenInChild[] | IntegerAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | IntegerScalePartial | boolean | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type IntegerValue = number | readonly [IntegerPairItem, IntegerPairItem] | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | {
  /** a integer value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | IntegerLiteral & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type IntegerPairItem = number | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | {
  /** a integer value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | IntegerLiteral & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/**
 * a literal
 * a literal (keys: literal)
 */
export type IntegerLiteral = {
  literal: never;
};
/** a value or a mode entry */
export type IntegerEntryPartial = IntegerValue | {
  base?: IntegerValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | IntegerEntryPartial;
    };
  };
  when?: readonly IntegerWhenInChild[];
  at?: IntegerAtPartial;
  scale?: IntegerScalePartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | IntegerChildEntryPartial | IntegerValue | {
    [k: string]: null | {
      [k: string]: null | IntegerEntryPartial;
    };
  } | readonly IntegerWhenInChild[] | IntegerAtPartial | IntegerScalePartial | undefined;
};
/** a when entry */
export type IntegerWhenInChild = {
  if: TokenCondition;
  remove: true;
} | IntegerWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type IntegerWhenPartial = {
  if: TokenCondition;
  value: IntegerValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type IntegerAtPartial = {
  [k: string]: null | IntegerValue;
};
/** a ratio above 1, a named ratio, a factor map or a scale with curve, ratio, steps, anchor, factors or at */
export type IntegerScalePartial = number | "minor-second" | "major-second" | "minor-third" | "major-third" | "perfect-fourth" | "augmented-fourth" | "perfect-fifth" | "golden" | IntegerScaleParamsPartial | ScaleFactorsPartial & { curve?: never; ratio?: never; steps?: never; anchor?: never; factors?: never; precision?: never; at?: never };
/**
 * a scale
 * a scale (keys: curve, ratio, steps, anchor, factors, at)
 */
export type IntegerScaleParamsPartial = {
  curve?: "modular" | "multiples";
  ratio?: ScaleRatioPartial;
  steps?: ScaleStepsPartial;
  anchor?: string;
  factors?: ScaleFactorsPartial;
  at?: IntegerScalePinsPartial;
  /** precision is for length scales; this kind rounds by its own rule; remove precision (whole-number steps, such as zIndex, round to an integer) */
  readonly precision?: never;
};
/** a map of steps to values */
export type IntegerScalePinsPartial = {
  [k: string]: null | number;
};
/** a value or a mode entry */
export type IntegerChildEntryPartial = IntegerValue | {
  base?: IntegerValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | IntegerChildEntryPartial;
    };
  };
  when?: readonly IntegerWhenInChild[];
  at?: IntegerAtPartial;
  scale?: IntegerScalePartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type IntegerChildPartial = IntegerValue | {
  base?: IntegerValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | IntegerChildEntryPartial;
    };
  };
  when?: readonly IntegerWhenInChild[];
  at?: IntegerAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/**
 * the animation domain of a brand
 * animation of a brand (keys: duration, delay, easing, keyframes, animations, transitions)
 */
export type AnimationBrandDomain = {
  duration?: null | TimeTokenPartial;
  delay?: null | TimeTokenPartial;
  easing?: null | EasingTokenPartial;
  keyframes?: null | KeyframesTokenPartial;
  animations?: null | AnimationTokenPartial;
  transitions?: null | TransitionTokenPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** a value or a token */
export type TimeTokenPartial = TimeValue | {
  base?: TimeValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | TimeEntryPartial;
    };
  };
  when?: readonly TimeWhenInChild[];
  at?: TimeAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  scale?: TimeScalePartial;
  live?: boolean;
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when, live. */
  [k: string]: null | TimeChildPartial | TimeValue | {
    [k: string]: null | {
      [k: string]: null | TimeEntryPartial;
    };
  } | readonly TimeWhenInChild[] | TimeAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | TimeScalePartial | boolean | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type TimeValue = string | number | readonly [TimePairItem, TimePairItem] | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type TimePairItem = string | number | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value or a mode entry */
export type TimeEntryPartial = TimeValue | {
  base?: TimeValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | TimeEntryPartial;
    };
  };
  when?: readonly TimeWhenInChild[];
  at?: TimeAtPartial;
  scale?: TimeScalePartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | TimeChildEntryPartial | TimeValue | {
    [k: string]: null | {
      [k: string]: null | TimeEntryPartial;
    };
  } | readonly TimeWhenInChild[] | TimeAtPartial | TimeScalePartial | undefined;
};
/** a when entry */
export type TimeWhenInChild = {
  if: TokenCondition;
  remove: true;
} | TimeWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type TimeWhenPartial = {
  if: TokenCondition;
  value: TimeValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type TimeAtPartial = {
  [k: string]: null | TimeValue;
};
/** a ratio above 1, a named ratio, a factor map or a scale with curve, ratio, steps, anchor, factors or at */
export type TimeScalePartial = number | "minor-second" | "major-second" | "minor-third" | "major-third" | "perfect-fourth" | "augmented-fourth" | "perfect-fifth" | "golden" | TimeScaleParamsPartial | ScaleFactorsPartial & { curve?: never; ratio?: never; steps?: never; anchor?: never; factors?: never; precision?: never; at?: never };
/**
 * a scale
 * a scale (keys: curve, ratio, steps, anchor, factors, at)
 */
export type TimeScaleParamsPartial = {
  curve?: "modular" | "multiples";
  ratio?: ScaleRatioPartial;
  steps?: ScaleStepsPartial;
  anchor?: string;
  factors?: ScaleFactorsPartial;
  at?: TimeScalePinsPartial;
  /** precision is for length scales; this kind rounds by its own rule; remove precision (time steps round to whole ms) */
  readonly precision?: never;
};
/** a map of steps to values */
export type TimeScalePinsPartial = {
  [k: string]: null | number;
};
/** a value or a mode entry */
export type TimeChildEntryPartial = TimeValue | {
  base?: TimeValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | TimeChildEntryPartial;
    };
  };
  when?: readonly TimeWhenInChild[];
  at?: TimeAtPartial;
  scale?: TimeScalePartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type TimeChildPartial = TimeValue | {
  base?: TimeValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | TimeChildEntryPartial;
    };
  };
  when?: readonly TimeWhenInChild[];
  at?: TimeAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type EasingTokenPartial = EasingValue | {
  base?: EasingValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | EasingEntryPartial;
    };
  };
  when?: readonly EasingWhenInChild[];
  at?: EasingAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | EasingChildPartial | EasingValue | {
    [k: string]: null | {
      [k: string]: null | EasingEntryPartial;
    };
  } | readonly EasingWhenInChild[] | EasingAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type EasingValue = "linear" | "ease" | "ease-in" | "ease-out" | "ease-in-out" | "step-start" | "step-end" | (string & {}) | readonly [EasingPairItem, EasingPairItem] | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type EasingPairItem = "linear" | "ease" | "ease-in" | "ease-out" | "ease-in-out" | "step-start" | "step-end" | (string & {}) | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value or a mode entry */
export type EasingEntryPartial = EasingValue | {
  base?: EasingValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | EasingEntryPartial;
    };
  };
  when?: readonly EasingWhenInChild[];
  at?: EasingAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | EasingChildEntryPartial | EasingValue | {
    [k: string]: null | {
      [k: string]: null | EasingEntryPartial;
    };
  } | readonly EasingWhenInChild[] | EasingAtPartial | undefined;
};
/** a when entry */
export type EasingWhenInChild = {
  if: TokenCondition;
  remove: true;
} | EasingWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type EasingWhenPartial = {
  if: TokenCondition;
  value: EasingValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type EasingAtPartial = {
  [k: string]: null | EasingValue;
};
/** a value or a mode entry */
export type EasingChildEntryPartial = EasingValue | {
  base?: EasingValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | EasingChildEntryPartial;
    };
  };
  when?: readonly EasingWhenInChild[];
  at?: EasingAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type EasingChildPartial = EasingValue | {
  base?: EasingValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | EasingChildEntryPartial;
    };
  };
  when?: readonly EasingWhenInChild[];
  at?: EasingAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type KeyframesTokenPartial = KeyframesValue | {
  base?: KeyframesValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | KeyframesEntryPartial;
    };
  };
  when?: readonly KeyframesWhenInChild[];
  at?: KeyframesAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | KeyframesChildPartial | KeyframesValue | {
    [k: string]: null | {
      [k: string]: null | KeyframesEntryPartial;
    };
  } | readonly KeyframesWhenInChild[] | KeyframesAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type KeyframesValue = Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | {
  /** a keyframes value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | KeyframesLiteral & { ref?: never; join?: never; external?: never; var?: never; local?: never } | Keyframes & { ref?: never; join?: never; external?: never; var?: never; local?: never; literal?: never };
/**
 * a literal
 * a literal (keys: literal)
 */
export type KeyframesLiteral = {
  literal: never;
};
/** a keyframes block (offset → declarations) */
export type Keyframes = {
  [k: string]: KeyframeStep;
};
/** the declarations of a keyframe */
export type KeyframeStep = {
  boxShadow?: CssListValue;
  textShadow?: CssListValue;
  backgroundImage?: CssListValue;
  animation?: CssListValue;
  transition?: CssListValue;
  filter?: CssNoNumberValue;
  backdropFilter?: CssNoNumberValue;
  transform?: CssNoNumberValue;
  [k: string]: CssValue | CssListValue | CssNoNumberValue | undefined;
};
/** a css value or a list of them */
export type CssListValue = readonly CssValue[] | CssValue;
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type CssValue = string | number | CssReference & { join?: never; external?: never; var?: never; local?: never; literal?: never } | CssJoin & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | CssVar & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | CssLocal & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/**
 * a reference
 * a reference
 */
export type CssReference = {
  ref: TokenPath;
  /** a derivation is not written in a declaration; give it a token (colors.shade: alpha("colors.ink", 0.1)) and ref() that token here */
  readonly modifiers?: never;
};
/**
 * a join
 * a join (keys: join)
 */
export type CssJoin = {
  join: readonly (string | number | CssJoin & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | JoinReference & { join?: never; external?: never; var?: never; local?: never; literal?: never } | External & { join?: never; ref?: never; var?: never; local?: never; literal?: never } | CssVar & { join?: never; ref?: never; external?: never; local?: never; literal?: never } | CssLocal & { join?: never; ref?: never; external?: never; var?: never; literal?: never } | Literal & { join?: never; ref?: never; external?: never; var?: never; local?: never })[];
};
/**
 * a foreign variable
 * a foreign variable (keys: var, fallback)
 */
export type CssVar = {
  var: `--${string}`;
  fallback?: CssValue;
  /** a derivation names a theme token as its source; give the external or var its own token (colors.parent: { external: "colors.brand" }), then derive over ref("colors.parent") */
  readonly modifiers?: never;
};
/**
 * a component variable
 * a local read (keys: local)
 */
export type CssLocal = {
  local: string;
};
/** a css value but a number */
export type CssNoNumberValue = string | CssReference & { join?: never; external?: never; var?: never; local?: never; literal?: never } | CssJoin & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | CssVar & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | CssLocal & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value or a mode entry */
export type KeyframesEntryPartial = KeyframesValue | {
  base?: KeyframesValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | KeyframesEntryPartial;
    };
  };
  when?: readonly KeyframesWhenInChild[];
  at?: KeyframesAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | KeyframesChildEntryPartial | KeyframesValue | {
    [k: string]: null | {
      [k: string]: null | KeyframesEntryPartial;
    };
  } | readonly KeyframesWhenInChild[] | KeyframesAtPartial | undefined;
};
/** a when entry */
export type KeyframesWhenInChild = {
  if: TokenCondition;
  remove: true;
} | KeyframesWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type KeyframesWhenPartial = {
  if: TokenCondition;
  value: KeyframesValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type KeyframesAtPartial = {
  [k: string]: null | KeyframesValue;
};
/** a value or a mode entry */
export type KeyframesChildEntryPartial = KeyframesValue | {
  base?: KeyframesValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | KeyframesChildEntryPartial;
    };
  };
  when?: readonly KeyframesWhenInChild[];
  at?: KeyframesAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type KeyframesChildPartial = KeyframesValue | {
  base?: KeyframesValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | KeyframesChildEntryPartial;
    };
  };
  when?: readonly KeyframesWhenInChild[];
  at?: KeyframesAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type AnimationTokenPartial = AnimationValue | {
  base?: AnimationValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | AnimationEntryPartial;
    };
  };
  when?: readonly AnimationWhenInChild[];
  at?: AnimationAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  keyframes?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | AnimationChildPartial | AnimationValue | {
    [k: string]: null | {
      [k: string]: null | AnimationEntryPartial;
    };
  } | readonly AnimationWhenInChild[] | AnimationAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type AnimationValue = "none" | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never; keyframes?: never } | {
  /** a animation value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  keyframes?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never; keyframes?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never; keyframes?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never; keyframes?: never } | AnimationLiteral & { ref?: never; join?: never; external?: never; var?: never; local?: never; keyframes?: never } | Animation & { ref?: never; join?: never; external?: never; var?: never; local?: never; literal?: never };
/**
 * a literal
 * a literal (keys: literal)
 */
export type AnimationLiteral = {
  literal: "none";
};
/**
 * an animation
 * an animation (keys: keyframes, duration, timingFunction, delay, iterationCount, direction, fillMode, playState)
 */
export type Animation = {
  /** an animation names its keyframes (keyframes: "fade-in") */
  keyframes: string | KeyframesReference & { external?: never; var?: never } | External & { ref?: never; var?: never } | Var & { ref?: never; external?: never };
  duration?: TimeField;
  timingFunction?: EasingField;
  delay?: TimeField;
  iterationCount?: number | "infinite";
  direction?: "normal" | "reverse" | "alternate" | "alternate-reverse";
  fillMode?: "none" | "forwards" | "backwards" | "both";
  playState?: "running" | "paused";
};
/**
 * a reference
 * a reference
 */
export type KeyframesReference = {
  ref: TokenPath;
  /** a derivation is for colours: this field takes a reference alone; write the keyframes name, or ref() the keyframes token */
  readonly modifiers?: never;
};
/** a time: a number, a string, a reference, an external or a var */
export type TimeField = number | string | FieldReference & { external?: never; var?: never } | External & { ref?: never; var?: never } | Var & { ref?: never; external?: never };
/** an easing: a string, a reference, an external or a var */
export type EasingField = "linear" | "ease" | "ease-in" | "ease-out" | "ease-in-out" | "step-start" | "step-end" | (string & {}) | FieldReference & { external?: never; var?: never } | External & { ref?: never; var?: never } | Var & { ref?: never; external?: never };
/** a value or a mode entry */
export type AnimationEntryPartial = AnimationValue | {
  base?: AnimationValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | AnimationEntryPartial;
    };
  };
  when?: readonly AnimationWhenInChild[];
  at?: AnimationAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  keyframes?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | AnimationChildEntryPartial | AnimationValue | {
    [k: string]: null | {
      [k: string]: null | AnimationEntryPartial;
    };
  } | readonly AnimationWhenInChild[] | AnimationAtPartial | undefined;
};
/** a when entry */
export type AnimationWhenInChild = {
  if: TokenCondition;
  remove: true;
} | AnimationWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type AnimationWhenPartial = {
  if: TokenCondition;
  value: AnimationValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type AnimationAtPartial = {
  [k: string]: null | AnimationValue;
};
/** a value or a mode entry */
export type AnimationChildEntryPartial = AnimationValue | {
  base?: AnimationValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | AnimationChildEntryPartial;
    };
  };
  when?: readonly AnimationWhenInChild[];
  at?: AnimationAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  keyframes?: never;
};
/** a value or a child token */
export type AnimationChildPartial = AnimationValue | {
  base?: AnimationValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | AnimationChildEntryPartial;
    };
  };
  when?: readonly AnimationWhenInChild[];
  at?: AnimationAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  keyframes?: never;
};
/** a value or a token */
export type TransitionTokenPartial = TransitionValue | {
  base?: TransitionValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | TransitionEntryPartial;
    };
  };
  when?: readonly TransitionWhenInChild[];
  at?: TransitionAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  duration?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | TransitionChildPartial | TransitionValue | {
    [k: string]: null | {
      [k: string]: null | TransitionEntryPartial;
    };
  } | readonly TransitionWhenInChild[] | TransitionAtPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | true | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type TransitionValue = "none" | readonly Transition[] | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never; duration?: never } | {
  /** a transition value is not a string, so a join does not build it; write the value, or ref() a token */
  readonly join?: never;
  ref?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  duration?: never;
} | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never; duration?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never; duration?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never; duration?: never } | TransitionLiteral & { ref?: never; join?: never; external?: never; var?: never; local?: never; duration?: never } | Transition & { ref?: never; join?: never; external?: never; var?: never; local?: never; literal?: never };
/**
 * a transition
 * a transition (keys: property, duration, timingFunction, delay)
 */
export type Transition = {
  property?: string | readonly string[];
  /** a transition has a duration (duration: 200) */
  duration: TimeField;
  timingFunction?: EasingField;
  delay?: TimeField;
};
/**
 * a literal
 * a literal (keys: literal)
 */
export type TransitionLiteral = {
  literal: "none";
};
/** a value or a mode entry */
export type TransitionEntryPartial = TransitionValue | {
  base?: TransitionValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | TransitionEntryPartial;
    };
  };
  when?: readonly TransitionWhenInChild[];
  at?: TransitionAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  duration?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: null | TransitionChildEntryPartial | TransitionValue | {
    [k: string]: null | {
      [k: string]: null | TransitionEntryPartial;
    };
  } | readonly TransitionWhenInChild[] | TransitionAtPartial | undefined;
};
/** a when entry */
export type TransitionWhenInChild = {
  if: TokenCondition;
  remove: true;
} | TransitionWhenPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type TransitionWhenPartial = {
  if: TokenCondition;
  value: TransitionValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type TransitionAtPartial = {
  [k: string]: null | TransitionValue;
};
/** a value or a mode entry */
export type TransitionChildEntryPartial = TransitionValue | {
  base?: TransitionValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | TransitionChildEntryPartial;
    };
  };
  when?: readonly TransitionWhenInChild[];
  at?: TransitionAtPartial;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  duration?: never;
};
/** a value or a child token */
export type TransitionChildPartial = TransitionValue | {
  base?: TransitionValue;
  modes?: {
    [k: string]: null | {
      [k: string]: null | TransitionChildEntryPartial;
    };
  };
  when?: readonly TransitionWhenInChild[];
  at?: TransitionAtPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  duration?: never;
};
/** a values list (["light", "dark"]) or { values, default?, bind?, scheme?, pad?, flip? } */
export type ModeEntry = readonly (string | true)[] | {
  values?: readonly (string | true)[];
  default?: string;
  bind?: {
    [k: string]: string;
  } | false;
  scheme?: {
    [k: string]: "light" | "dark";
  };
  pad?: boolean;
  flip?: false;
};
/** a member list or { guard?, native?, members } */
export type StateExtension = readonly StateMember[] | {
  /** native: "outside" needs guard: the member marking the library's own elements (guard: { data: "rac" }) */
  guard: StateGuard;
  native: "outside";
  members: readonly StateMember[];
  /** a core state keeps its own band and position: as places an alias; remove as, or declare an alias under another name with as */
  readonly as?: never;
} | {
  guard?: StateGuard;
  members: readonly StateMember[];
  /** a core state keeps its own band and position: as places an alias; remove as, or declare an alias under another name with as */
  readonly as?: never;
  native?: never;
};
/** a member ({ data: "loading" }) */
export type StateMember = {
  state: "first" | "last" | "only" | "odd" | "even" | "empty" | "link" | "visited" | "target" | "placeholderShown" | "required" | "optional" | "autofill" | "hover" | "focus" | "focusVisible" | "focusWithin" | "active" | "current" | "checked" | "indeterminate" | "selected" | "expanded" | "open" | "pressed" | "invalid" | "userInvalid" | "readOnly" | "disabled" | (string & {});
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly aria?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly data?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly class?: never;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
} | {
  aria: AriaCondition;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly state?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly data?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly class?: never;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
} | {
  data: DataCondition;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly state?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly aria?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly class?: never;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
} | {
  class: string;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly state?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly aria?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly data?: never;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
} | Record<string, never>;
/** an aria attribute name, a list of them, or attribute → value ({ current: "page" }) */
export type AriaCondition = string | readonly string[] | {
  checked?: string;
  selected?: string;
  expanded?: string;
  pressed?: string;
  readonly?: string;
  disabled?: string;
  required?: string;
  [k: string]: string | undefined;
};
/** a data attribute name, a list of them, or name → value ({ state: "open" }) */
export type DataCondition = string | readonly string[] | {
  [k: string]: string;
};
/** a member ({ data: "loading" }) */
export type StateGuard = {
  state: "first" | "last" | "only" | "odd" | "even" | "empty" | "link" | "visited" | "target" | "placeholderShown" | "required" | "optional" | "autofill" | "hover" | "focus" | "focusVisible" | "focusWithin" | "active" | "current" | "checked" | "indeterminate" | "selected" | "expanded" | "open" | "pressed" | "invalid" | "userInvalid" | "readOnly" | "disabled" | (string & {});
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly aria?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly data?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly class?: never;
} | {
  aria: AriaCondition;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly state?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly data?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly class?: never;
} | {
  data: DataCondition;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly state?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly aria?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly class?: never;
} | {
  class: string;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly state?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly aria?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly data?: never;
} | Record<string, never>;
/** a member list or { as?, guard?, members } */
export type StateAlias = readonly StateMember[] | {
  as?: "first" | "last" | "only" | "odd" | "even" | "empty" | "link" | "visited" | "target" | "placeholderShown" | "required" | "optional" | "autofill" | "hover" | "focus" | "focusVisible" | "focusWithin" | "active" | "current" | "checked" | "indeterminate" | "selected" | "expanded" | "open" | "pressed" | "invalid" | "userInvalid" | "readOnly" | "disabled" | (string & {});
  guard?: StateGuard;
  members: readonly StateMember[];
  /** native limits a core state's own selector: an alias has none; write native on the core state you extend (hover: { guard, native: "outside", members }) */
  readonly native?: never;
};
/** presets (name → preset) */
export type Presets = {
  [k: string]: PresetObject;
};
/** a preset object */
export type PresetObject = Preset;
/**
 * a preset
 * a preset (keys: name, version, library, states, attributes)
 */
export type Preset = {
  name: string;
  version: string;
  library: {
    [k: string]: string;
  };
  /** write the states the library sets (states: { open: [{ data: { state: "open" } }] }) */
  states: {
    first?: StateExtension;
    last?: StateExtension;
    only?: StateExtension;
    odd?: StateExtension;
    even?: StateExtension;
    empty?: StateExtension;
    link?: StateExtension;
    visited?: StateExtension;
    target?: StateExtension;
    placeholderShown?: StateExtension;
    required?: StateExtension;
    optional?: StateExtension;
    autofill?: StateExtension;
    hover?: StateExtension;
    focus?: StateExtension;
    focusVisible?: StateExtension;
    focusWithin?: StateExtension;
    active?: StateExtension;
    current?: StateExtension;
    checked?: StateExtension;
    indeterminate?: StateExtension;
    selected?: StateExtension;
    expanded?: StateExtension;
    open?: StateExtension;
    pressed?: StateExtension;
    invalid?: StateExtension;
    userInvalid?: StateExtension;
    readOnly?: StateExtension;
    disabled?: StateExtension;
    /** A child named one or two edits from a grammar key warns: first, empty, visited, target, placeholderShown, required, optional, autofill, hover, focus, focusVisible, focusWithin, active, current, checked, indeterminate, selected, expanded, pressed, invalid, userInvalid, readOnly, disabled. */
    /** A child that is one of these with two neighbouring characters swapped warns: last, only, even, link, open. */
    [k: string]: StateAlias | StateExtension | undefined;
  };
  attributes?: {
    [k: string]: readonly string[];
  };
};
/** true (Tailwind's set) or the widths (name → min-width) */
export type Breakpoints = true | {
  [k: string]: number | string;
};
/**
 * containers
 * containers
 */
export type Containers = {
  $sizes?: {
    [k: string]: number | string;
  };
  [k: string]: ContainerEntry | {
    [k: string]: number | string;
  } | undefined;
};
/**
 * a container
 * a container (keys: type, sizes)
 */
export type ContainerEntry = {
  type?: "inline-size" | "size";
  sizes?: {
    [k: string]: number | string;
  };
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/**
 * the colors domain
 * colors
 */
export type ColorsDomain = {
  mixins?: FoundationMixinGroup;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  [k: string]: ColorToken | FoundationMixinGroup | string | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/**
 * mixins
 * a mixin group
 */
export type FoundationMixinGroup = {
  [k: string]: FoundationMixinOrGroup;
};
/** a mixin ({ css, use, when, … }) or a group of mixins */
export type FoundationMixinOrGroup = FoundationMixin | {
  css?: never;
  apply?: never;
  use?: never;
  when?: never;
  vars?: never;
  pseudo?: never;
  states?: never;
  at?: never;
  $description?: never;
  $extensions?: never;
  [k: string]: FoundationMixinOrGroup | undefined;
};
/**
 * a mixin
 * a foundation mixin (keys: css, apply, use, when, pseudo, states, at)
 */
export type FoundationMixin = {
  css?: Declarations;
  apply?: string;
  use?: Use;
  when?: readonly WhenEntryNoAxisFoundationMixin[];
  pseudo?: PseudoNoAxis;
  states?: StatesFoundationMixin;
  at?: AtFoundationMixin;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  /** a foundation mixin has no variables; put the variable on a component mixin, or write the value in css */
  readonly vars?: never;
};
/** css declarations */
export type Declarations = {
  boxShadow?: CssListValue;
  textShadow?: CssListValue;
  backgroundImage?: CssListValue;
  animation?: CssListValue;
  transition?: CssListValue;
  filter?: CssNoNumberValue;
  backdropFilter?: CssNoNumberValue;
  transform?: CssNoNumberValue;
  [k: string]: CssValue | CssListValue | CssNoNumberValue | undefined;
};
/** a list of mixin paths */
export type Use = readonly `${string}.mixins.${string}`[];
/**
 * a when entry
 * a when entry (keys: if, css, apply, use, when)
 */
export type WhenEntryNoAxisFoundationMixin = {
  /** write the condition (if: { state: "hover" }) */
  if: ConditionNoAxis;
  css?: Declarations;
  apply?: string;
  use?: Use;
  when?: readonly WhenEntryNoAxisFoundationMixin[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * a condition
 * a condition (keys: state, aria, mode, at, container, data, env, has, within)
 */
export type ConditionNoAxis = {
  state?: StateCondition;
  aria?: AriaCondition;
  mode?: ModeCondition;
  at?: string | {
    only: string;
    min?: never;
  } | {
    min: string;
    max: string;
    only?: never;
  } | {
    /** write { max: "md" }, { only: "md" } or { min, max } */
    max: string;
    only?: never;
    min?: never;
  };
  container?: {
    [k: string]: string | {
      only: string;
      min?: never;
    } | {
      min: string;
      max: string;
      only?: never;
    } | {
      /** write { max: "md" }, { only: "md" } or { min, max } */
      max: string;
      only?: never;
      min?: never;
    };
  };
  data?: DataCondition;
  env?: EnvCondition;
  has?: {
    part?: string;
    state?: StateCondition;
    aria?: AriaCondition;
    axis?: AxisCondition;
    /** has and within read state, aria and axis; declare an alias for the data attribute in states (open: [{ data: { state: "open" } }]) and read it with state */
    readonly data?: never;
  };
  within?: WithinCondition;
  /** a condition has no NOT or OR; for any of several states write state: { any: [...] }; for a reusable set or a negation, declare an alias in states (busy: [{ aria: "busy" }, { data: "loading" }]) */
  readonly not?: never;
  /** a condition has no NOT or OR; for any of several states write state: { any: [...] }; for a reusable set or a negation, declare an alias in states (busy: [{ aria: "busy" }, { data: "loading" }]) */
  readonly or?: never;
  /** a condition has no NOT or OR; for any of several states write state: { any: [...] }; for a reusable set or a negation, declare an alias in states (busy: [{ aria: "busy" }, { data: "loading" }]) */
  readonly any?: never;
  /** axis is a component's own attribute; this entry has no component; condition on a mode (mode: { … }), or write the axis entry in the component's part */
  readonly axis?: never;
};
/** a state name, a list of states or { any: [...] } */
export type StateCondition = "first" | "last" | "only" | "odd" | "even" | "empty" | "link" | "visited" | "target" | "placeholderShown" | "required" | "optional" | "autofill" | "hover" | "focus" | "focusVisible" | "focusWithin" | "active" | "current" | "checked" | "indeterminate" | "selected" | "expanded" | "open" | "pressed" | "invalid" | "userInvalid" | "readOnly" | "disabled" | (string & {}) | readonly ("first" | "last" | "only" | "odd" | "even" | "empty" | "link" | "visited" | "target" | "placeholderShown" | "required" | "optional" | "autofill" | "hover" | "focus" | "focusVisible" | "focusWithin" | "active" | "current" | "checked" | "indeterminate" | "selected" | "expanded" | "open" | "pressed" | "invalid" | "userInvalid" | "readOnly" | "disabled" | (string & {}))[] | {
  /** write { any: ["hover", "focusWithin"] } */
  any: readonly ("first" | "last" | "only" | "odd" | "even" | "empty" | "link" | "visited" | "target" | "placeholderShown" | "required" | "optional" | "autofill" | "hover" | "focus" | "focusVisible" | "focusWithin" | "active" | "current" | "checked" | "indeterminate" | "selected" | "expanded" | "open" | "pressed" | "invalid" | "userInvalid" | "readOnly" | "disabled" | (string & {}))[];
  /** a condition has no NOT or OR; for any of several states write state: { any: [...] }; for a reusable set or a negation, declare an alias in states (busy: [{ aria: "busy" }, { data: "loading" }]) */
  readonly not?: never;
  /** a plain list already means all of them; write state: ["checked", "disabled"] */
  readonly all?: never;
};
/** mode → value */
export type ModeCondition = {
  [k: string]: string | true;
};
/** an environment condition ("reduced-motion", { dir: "rtl" }) or a list of them */
export type EnvCondition = "reduced-motion" | "motion-safe" | "forced-colors" | "more-contrast" | "print" | {
  dir: "rtl" | "ltr";
} | readonly ("reduced-motion" | "motion-safe" | "forced-colors" | "more-contrast" | "print" | {
  dir: "rtl" | "ltr";
})[];
/** axis → value */
export type AxisCondition = {
  [k: string]: string | number | true;
};
/**
 * a within condition
 * within (keys: part, state, aria, has, axis, depth, disabled)
 */
export type WithinCondition = {
  /** name the part the read is about (within: { part: "root", state: "hover" }) */
  part: string;
  state?: StateCondition;
  aria?: AriaCondition;
  has?: {
    part?: string;
    state?: StateCondition;
    aria?: AriaCondition;
    axis?: AxisCondition;
    /** has and within read state, aria and axis; declare an alias for the data attribute in states (open: [{ data: { state: "open" } }]) and read it with state */
    readonly data?: never;
  };
  axis?: AxisCondition;
  depth?: number;
  disabled?: true;
  /** has and within read state, aria and axis; declare an alias for the data attribute in states (open: [{ data: { state: "open" } }]) and read it with state */
  readonly data?: never;
};
/**
 * pseudo-element → block
 * a pseudo group
 */
export type PseudoNoAxis = {
  before?: PseudoBlockNoAxis;
  after?: PseudoBlockNoAxis;
  placeholder?: PseudoBlockNoAxis;
  selection?: PseudoBlockNoAxis;
  marker?: PseudoBlockNoAxis;
  backdrop?: PseudoBlockNoAxis;
  "file-selector-button"?: PseudoBlockNoAxis;
  "first-line"?: PseudoBlockNoAxis;
  "first-letter"?: PseudoBlockNoAxis;
};
/**
 * a pseudo block
 * a pseudo block (keys: css, when)
 */
export type PseudoBlockNoAxis = {
  css?: Declarations;
  apply?: string;
  when?: readonly WhenEntryNoAxisPseudo[];
};
/**
 * a when entry
 * a when entry (keys: if, css, apply, when)
 */
export type WhenEntryNoAxisPseudo = {
  /** write the condition (if: { state: "hover" }) */
  if: ConditionNoAxis;
  css?: Declarations;
  apply?: string;
  when?: readonly WhenEntryNoAxisPseudo[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * state → content
 * a states group
 */
export type StatesFoundationMixin = {
  first?: GroupEntryFoundationMixin;
  last?: GroupEntryFoundationMixin;
  only?: GroupEntryFoundationMixin;
  odd?: GroupEntryFoundationMixin;
  even?: GroupEntryFoundationMixin;
  empty?: GroupEntryFoundationMixin;
  link?: GroupEntryFoundationMixin;
  visited?: GroupEntryFoundationMixin;
  target?: GroupEntryFoundationMixin;
  placeholderShown?: GroupEntryFoundationMixin;
  required?: GroupEntryFoundationMixin;
  optional?: GroupEntryFoundationMixin;
  autofill?: GroupEntryFoundationMixin;
  hover?: GroupEntryFoundationMixin;
  focus?: GroupEntryFoundationMixin;
  focusVisible?: GroupEntryFoundationMixin;
  focusWithin?: GroupEntryFoundationMixin;
  active?: GroupEntryFoundationMixin;
  current?: GroupEntryFoundationMixin;
  checked?: GroupEntryFoundationMixin;
  indeterminate?: GroupEntryFoundationMixin;
  selected?: GroupEntryFoundationMixin;
  expanded?: GroupEntryFoundationMixin;
  open?: GroupEntryFoundationMixin;
  pressed?: GroupEntryFoundationMixin;
  invalid?: GroupEntryFoundationMixin;
  userInvalid?: GroupEntryFoundationMixin;
  readOnly?: GroupEntryFoundationMixin;
  disabled?: GroupEntryFoundationMixin;
  [k: string]: GroupEntryFoundationMixin | undefined;
};
/**
 * a state's block
 * a state's block (keys: css, apply, use, when, states, at)
 */
export type GroupEntryFoundationMixin = {
  css?: Declarations;
  apply?: string;
  use?: Use;
  when?: readonly WhenEntryNoAxisFoundationMixin[];
  states?: StatesFoundationMixin;
  at?: AtFoundationMixin;
};
/**
 * breakpoint → content
 * an at group
 */
export type AtFoundationMixin = {
  [k: string]: AtEntryFoundationMixin;
};
/**
 * a breakpoint's block
 * a breakpoint's block (keys: css, apply, when, states, at)
 */
export type AtEntryFoundationMixin = {
  css?: Declarations;
  apply?: string;
  when?: readonly WhenEntryNoAxisFoundationMixin[];
  states?: StatesFoundationMixin;
  at?: AtFoundationMixin;
  /** use sits under a state, not directly under a breakpoint; put the mixin on the part, or under a state (at: { md: { states: { hover: { use: [...] } } } }) */
  readonly use?: never;
};
/** a value or a token */
export type ColorToken = string | readonly [ColorBarePairItem, ColorBarePairItem] | ColorBareValue | {
  base?: ColorValue;
  modes?: {
    [k: string]: {
      [k: string]: ColorEntry;
    };
  };
  when?: readonly ColorWhen[];
  at?: ColorAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ladder?: Ladder;
  palette?: string;
  harmony?: Harmony;
  live?: boolean;
  on?: ColorChild;
  step?: never;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, ladder, palette, harmony. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when, live. */
  [k: string]: ColorChild | ColorValue | {
    [k: string]: {
      [k: string]: ColorEntry;
    };
  } | readonly ColorWhen[] | ColorAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | Ladder | Harmony | boolean | undefined;
};
/** a value: a literal, a reference, a derivation, a join, an external or a var */
export type ColorBarePairItem = string | Derivation & { join?: never; external?: never; var?: never; local?: never; literal?: never } | Join & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | Var & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | LocalDenied & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a value or a mode entry */
export type ColorEntry = ColorValue | {
  base?: ColorValue;
  modes?: {
    [k: string]: {
      [k: string]: ColorEntry;
    };
  };
  when?: readonly ColorWhen[];
  at?: ColorAt;
  ladder?: LadderEntry;
  on?: ColorChild;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  step?: never;
  /** A child named one or two edits from a grammar key warns: modes, ladder. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: ColorChildEntry | ColorValue | {
    [k: string]: {
      [k: string]: ColorEntry;
    };
  } | readonly ColorWhen[] | ColorAt | LadderEntry | ColorChild | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type ColorWhen = {
  if: TokenCondition;
  value: ColorValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type ColorAt = {
  [k: string]: ColorValue;
};
/** true, a seed or a ladder object */
export type LadderEntry = true | string | Derivation | {
  curve?: "table" | "linear";
  labels?: readonly number[];
  at?: {
    [k: string]: LadderPin;
  };
  anchor?: 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950;
  lightness?: readonly [number, number];
  ref?: never;
};
/** a colour or { l, c?, h? } */
export type LadderPin = string | {
  /** a pinned label has its lightness l (0–100) */
  l: number;
  c?: number;
  h?: number;
};
/** a value or a child token */
export type ColorChild = ColorValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: ColorValue;
  modes?: {
    [k: string]: {
      [k: string]: ColorChildEntry;
    };
  };
  when?: readonly ColorWhen[];
  at?: ColorAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  live?: boolean;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  step?: never;
};
/** a value or a mode entry */
export type ColorChildEntry = ColorValue | {
  base?: ColorValue;
  modes?: {
    [k: string]: {
      [k: string]: ColorChildEntry;
    };
  };
  when?: readonly ColorWhen[];
  at?: ColorAt;
  ladder?: LadderEntry;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  step?: never;
};
/** true, a seed, a [light, dark] pair or a ladder object */
export type Ladder = true | string | Derivation | readonly [(string | Derivation), (string | Derivation)] | {
  curve?: "table" | "linear";
  labels?: readonly number[];
  at?: {
    [k: string]: LadderPin;
  };
  anchor?: 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950;
  lightness?: readonly [number, number];
  ref?: never;
};
/** a scheme or { scheme: [names] } */
export type Harmony = "complement" | "analogous" | "split-complement" | "triadic" | "tetradic" | {
  complement?: readonly [string];
  analogous?: readonly [string, string];
  "split-complement"?: readonly [string, string];
  triadic?: readonly [string, string];
  tetradic?: readonly [string, string, string];
};
/**
 * the typography domain
 * typography (keys: mixins, fontFamily, fontSize, fontWeight, lineHeight, letterSpacing, textTransform, fontFaces)
 */
export type TypographyDomain = {
  mixins?: FoundationMixinGroup;
  fontFamily?: FontFamilyToken;
  fontSize?: LengthToken;
  fontWeight?: FontWeightToken;
  lineHeight?: LineHeightToken;
  letterSpacing?: LetterSpacingToken;
  textTransform?: TextTransformToken;
  fontFaces?: {
    $description?: string;
    $extensions?: {
      [k: `${string}.${string}`]: unknown;
    };
    [k: string]: FamilyFaces | string | {
      [k: `${string}.${string}`]: unknown;
    } | undefined;
  };
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** a value or a token */
export type FontFamilyToken = FontFamilyValue | {
  base?: FontFamilyValue;
  modes?: {
    [k: string]: {
      [k: string]: FontFamilyEntry;
    };
  };
  when?: readonly FontFamilyWhen[];
  at?: FontFamilyAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: FontFamilyChild | FontFamilyValue | {
    [k: string]: {
      [k: string]: FontFamilyEntry;
    };
  } | readonly FontFamilyWhen[] | FontFamilyAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/** a value or a mode entry */
export type FontFamilyEntry = FontFamilyValue | {
  base?: FontFamilyValue;
  modes?: {
    [k: string]: {
      [k: string]: FontFamilyEntry;
    };
  };
  when?: readonly FontFamilyWhen[];
  at?: FontFamilyAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: FontFamilyChildEntry | FontFamilyValue | {
    [k: string]: {
      [k: string]: FontFamilyEntry;
    };
  } | readonly FontFamilyWhen[] | FontFamilyAt | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type FontFamilyWhen = {
  if: TokenCondition;
  value: FontFamilyValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type FontFamilyAt = {
  [k: string]: FontFamilyValue;
};
/** a value or a mode entry */
export type FontFamilyChildEntry = FontFamilyValue | {
  base?: FontFamilyValue;
  modes?: {
    [k: string]: {
      [k: string]: FontFamilyChildEntry;
    };
  };
  when?: readonly FontFamilyWhen[];
  at?: FontFamilyAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type FontFamilyChild = FontFamilyValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: FontFamilyValue;
  modes?: {
    [k: string]: {
      [k: string]: FontFamilyChildEntry;
    };
  };
  when?: readonly FontFamilyWhen[];
  at?: FontFamilyAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type LengthToken = LengthValue | {
  base?: LengthValue;
  modes?: {
    [k: string]: {
      [k: string]: LengthEntry;
    };
  };
  when?: readonly LengthWhen[];
  at?: LengthAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  scale?: LengthScale;
  unit?: "px" | "rem";
  live?: boolean;
  fluid?: Fluid;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale, fluid. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when, unit, live. */
  [k: string]: LengthChild | LengthValue | {
    [k: string]: {
      [k: string]: LengthEntry;
    };
  } | readonly LengthWhen[] | LengthAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | LengthScale | "px" | "rem" | boolean | Fluid | undefined;
};
/** a value or a mode entry */
export type LengthEntry = LengthValue | {
  base?: LengthValue;
  modes?: {
    [k: string]: {
      [k: string]: LengthEntry;
    };
  };
  when?: readonly LengthWhen[];
  at?: LengthAt;
  scale?: LengthScale;
  fluid?: FluidEntry;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale, fluid. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: LengthChildEntry | LengthValue | {
    [k: string]: {
      [k: string]: LengthEntry;
    };
  } | readonly LengthWhen[] | LengthAt | LengthScale | FluidEntry | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type LengthWhen = {
  if: TokenCondition;
  value: LengthValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type LengthAt = {
  [k: string]: LengthValue;
};
/** a ratio above 1, a named ratio, a factor map or a scale with curve, ratio, steps, anchor, factors or at */
export type LengthScale = number | "minor-second" | "major-second" | "minor-third" | "major-third" | "perfect-fourth" | "augmented-fourth" | "perfect-fifth" | "golden" | LengthScaleParams | ScaleFactors & { curve?: never; ratio?: never; steps?: never; anchor?: never; factors?: never; precision?: never; at?: never };
/**
 * a scale
 * a scale (keys: curve, ratio, steps, anchor, factors, precision, at)
 */
export type LengthScaleParams = {
  curve?: "modular" | "multiples";
  ratio?: ScaleRatio;
  steps?: ScaleSteps;
  anchor?: string;
  factors?: ScaleFactors;
  at?: LengthScalePins;
  precision?: number;
};
/** a number above 1 or a named ratio */
export type ScaleRatio = number | "minor-second" | "major-second" | "minor-third" | "major-third" | "perfect-fourth" | "augmented-fourth" | "perfect-fifth" | "golden";
export type ScaleSteps = readonly string[];
/** a map of steps to factors */
export type ScaleFactors = {
  [k: string]: number;
};
/** a map of steps to values */
export type LengthScalePins = {
  [k: string]: null | number | ScalePinLength;
};
/** a fluid range, or null to remove it */
export type FluidEntry = null | FluidRange;
/**
 * a fluid range
 * a fluid range (keys: from, to, base, ratio, follow)
 */
export type FluidRange = {
  from?: FluidEdge;
  to?: FluidEdge;
  follow?: "viewport" | "container";
  base?: number;
  ratio?: ScaleRatio;
  /** value is for one token between two steps; write it on a reference: { ref: ref("layout.spacing.md"), fluid: { to: "xl", value: ref("layout.spacing.2xl") } } */
  readonly value?: never;
};
/** a value or a mode entry */
export type LengthChildEntry = LengthValue | {
  base?: LengthValue;
  modes?: {
    [k: string]: {
      [k: string]: LengthChildEntry;
    };
  };
  when?: readonly LengthWhen[];
  at?: LengthAt;
  scale?: LengthScale;
  fluid?: FluidEntry;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/**
 * a fluid range
 * a fluid range (keys: from, to, base, ratio, follow)
 */
export type Fluid = {
  from?: FluidEdge;
  to?: FluidEdge;
  follow?: "viewport" | "container";
  base?: number;
  ratio?: ScaleRatio;
  /** value is for one token between two steps; write it on a reference: { ref: ref("layout.spacing.md"), fluid: { to: "xl", value: ref("layout.spacing.2xl") } } */
  readonly value?: never;
};
/** a value or a child token */
export type LengthChild = LengthValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: LengthValue;
  modes?: {
    [k: string]: {
      [k: string]: LengthChildEntry;
    };
  };
  when?: readonly LengthWhen[];
  at?: LengthAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type FontWeightToken = FontWeightValue | {
  base?: FontWeightValue;
  modes?: {
    [k: string]: {
      [k: string]: FontWeightEntry;
    };
  };
  when?: readonly FontWeightWhen[];
  at?: FontWeightAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: FontWeightChild | FontWeightValue | {
    [k: string]: {
      [k: string]: FontWeightEntry;
    };
  } | readonly FontWeightWhen[] | FontWeightAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/** a value or a mode entry */
export type FontWeightEntry = FontWeightValue | {
  base?: FontWeightValue;
  modes?: {
    [k: string]: {
      [k: string]: FontWeightEntry;
    };
  };
  when?: readonly FontWeightWhen[];
  at?: FontWeightAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: FontWeightChildEntry | FontWeightValue | {
    [k: string]: {
      [k: string]: FontWeightEntry;
    };
  } | readonly FontWeightWhen[] | FontWeightAt | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type FontWeightWhen = {
  if: TokenCondition;
  value: FontWeightValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type FontWeightAt = {
  [k: string]: FontWeightValue;
};
/** a value or a mode entry */
export type FontWeightChildEntry = FontWeightValue | {
  base?: FontWeightValue;
  modes?: {
    [k: string]: {
      [k: string]: FontWeightChildEntry;
    };
  };
  when?: readonly FontWeightWhen[];
  at?: FontWeightAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type FontWeightChild = FontWeightValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: FontWeightValue;
  modes?: {
    [k: string]: {
      [k: string]: FontWeightChildEntry;
    };
  };
  when?: readonly FontWeightWhen[];
  at?: FontWeightAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type LineHeightToken = LineHeightValue | {
  base?: LineHeightValue;
  modes?: {
    [k: string]: {
      [k: string]: LineHeightEntry;
    };
  };
  when?: readonly LineHeightWhen[];
  at?: LineHeightAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: LineHeightChild | LineHeightValue | {
    [k: string]: {
      [k: string]: LineHeightEntry;
    };
  } | readonly LineHeightWhen[] | LineHeightAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/** a value or a mode entry */
export type LineHeightEntry = LineHeightValue | {
  base?: LineHeightValue;
  modes?: {
    [k: string]: {
      [k: string]: LineHeightEntry;
    };
  };
  when?: readonly LineHeightWhen[];
  at?: LineHeightAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: LineHeightChildEntry | LineHeightValue | {
    [k: string]: {
      [k: string]: LineHeightEntry;
    };
  } | readonly LineHeightWhen[] | LineHeightAt | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type LineHeightWhen = {
  if: TokenCondition;
  value: LineHeightValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type LineHeightAt = {
  [k: string]: LineHeightValue;
};
/** a value or a mode entry */
export type LineHeightChildEntry = LineHeightValue | {
  base?: LineHeightValue;
  modes?: {
    [k: string]: {
      [k: string]: LineHeightChildEntry;
    };
  };
  when?: readonly LineHeightWhen[];
  at?: LineHeightAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type LineHeightChild = LineHeightValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: LineHeightValue;
  modes?: {
    [k: string]: {
      [k: string]: LineHeightChildEntry;
    };
  };
  when?: readonly LineHeightWhen[];
  at?: LineHeightAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type LetterSpacingToken = LetterSpacingValue | {
  base?: LetterSpacingValue;
  modes?: {
    [k: string]: {
      [k: string]: LetterSpacingEntry;
    };
  };
  when?: readonly LetterSpacingWhen[];
  at?: LetterSpacingAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  unit?: "em" | "px";
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when, unit. */
  [k: string]: LetterSpacingChild | LetterSpacingValue | {
    [k: string]: {
      [k: string]: LetterSpacingEntry;
    };
  } | readonly LetterSpacingWhen[] | LetterSpacingAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | "em" | "px" | undefined;
};
/** a value or a mode entry */
export type LetterSpacingEntry = LetterSpacingValue | {
  base?: LetterSpacingValue;
  modes?: {
    [k: string]: {
      [k: string]: LetterSpacingEntry;
    };
  };
  when?: readonly LetterSpacingWhen[];
  at?: LetterSpacingAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: LetterSpacingChildEntry | LetterSpacingValue | {
    [k: string]: {
      [k: string]: LetterSpacingEntry;
    };
  } | readonly LetterSpacingWhen[] | LetterSpacingAt | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type LetterSpacingWhen = {
  if: TokenCondition;
  value: LetterSpacingValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type LetterSpacingAt = {
  [k: string]: LetterSpacingValue;
};
/** a value or a mode entry */
export type LetterSpacingChildEntry = LetterSpacingValue | {
  base?: LetterSpacingValue;
  modes?: {
    [k: string]: {
      [k: string]: LetterSpacingChildEntry;
    };
  };
  when?: readonly LetterSpacingWhen[];
  at?: LetterSpacingAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type LetterSpacingChild = LetterSpacingValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: LetterSpacingValue;
  modes?: {
    [k: string]: {
      [k: string]: LetterSpacingChildEntry;
    };
  };
  when?: readonly LetterSpacingWhen[];
  at?: LetterSpacingAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type TextTransformToken = TextTransformValue | {
  base?: TextTransformValue;
  modes?: {
    [k: string]: {
      [k: string]: TextTransformEntry;
    };
  };
  when?: readonly TextTransformWhen[];
  at?: TextTransformAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: TextTransformChild | TextTransformValue | {
    [k: string]: {
      [k: string]: TextTransformEntry;
    };
  } | readonly TextTransformWhen[] | TextTransformAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/** a value or a mode entry */
export type TextTransformEntry = TextTransformValue | {
  base?: TextTransformValue;
  modes?: {
    [k: string]: {
      [k: string]: TextTransformEntry;
    };
  };
  when?: readonly TextTransformWhen[];
  at?: TextTransformAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: TextTransformChildEntry | TextTransformValue | {
    [k: string]: {
      [k: string]: TextTransformEntry;
    };
  } | readonly TextTransformWhen[] | TextTransformAt | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type TextTransformWhen = {
  if: TokenCondition;
  value: TextTransformValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type TextTransformAt = {
  [k: string]: TextTransformValue;
};
/** a value or a mode entry */
export type TextTransformChildEntry = TextTransformValue | {
  base?: TextTransformValue;
  modes?: {
    [k: string]: {
      [k: string]: TextTransformChildEntry;
    };
  };
  when?: readonly TextTransformWhen[];
  at?: TextTransformAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type TextTransformChild = TextTransformValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: TextTransformValue;
  modes?: {
    [k: string]: {
      [k: string]: TextTransformChildEntry;
    };
  };
  when?: readonly TextTransformWhen[];
  at?: TextTransformAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a font file URL, a face { src, … }, a list of faces, or { faces, fallback } */
export type FamilyFaces = FaceSrc | FaceList | FacesWithFallback | Face & { faces?: never };
/** a font file URL */
export type FaceSrc = string;
export type FaceList = readonly ListFace[];
/**
 * a font face
 * a font face (keys: src, weight, style, stretch, display, unicodeRange, preload)
 */
export type ListFace = {
  /** add the font file (src: "/fonts/inter.woff2") */
  src: FaceSrcs;
  weight?: FaceWeight;
  style?: string;
  stretch?: string;
  display?: "auto" | "block" | "swap" | "fallback" | "optional";
  unicodeRange?: string;
  preload?: boolean;
  /** fallback metrics are per family, not per face; write { faces: [...], fallback: { local: "Arial" } } */
  readonly fallback?: never;
};
/** a font file URL, or a list of them ("/fonts/inter.woff2") */
export type FaceSrcs = FaceSrc | readonly FaceSrc[];
/** a weight: a number from 1 to 1000, or a range ("100 900") */
export type FaceWeight = number | string;
/**
 * faces with a fallback
 * faces with a fallback (keys: faces, fallback)
 */
export type FacesWithFallback = {
  faces: Faces;
  /** add the fallback metrics (fallback: { local: "Arial", sizeAdjust: "105%" }), or write the faces without { faces } */
  fallback: FaceFallback;
};
/** a font file URL, a face { src, … } or a list of faces */
export type Faces = FaceSrc | FaceList | BareFace;
/**
 * a font face
 * a font face (keys: src, weight, style, stretch, display, unicodeRange, preload)
 */
export type BareFace = {
  /** add the font file (src: "/fonts/inter.woff2") */
  src: FaceSrcs;
  weight?: FaceWeight;
  style?: string;
  stretch?: string;
  display?: "auto" | "block" | "swap" | "fallback" | "optional";
  unicodeRange?: string;
  preload?: boolean;
  /** the family has a fallback already; remove fallback from the face; the family's applies to all its faces */
  readonly fallback?: never;
};
/**
 * fallback metrics
 * fallback metrics (keys: local, sizeAdjust, ascentOverride, descentOverride, lineGapOverride)
 */
export type FaceFallback = {
  local: string;
  sizeAdjust?: string;
  ascentOverride?: string;
  descentOverride?: string;
  lineGapOverride?: string;
};
/**
 * a font face
 * a font face (keys: src, weight, style, stretch, display, unicodeRange, preload, fallback)
 */
export type Face = {
  /** add the font file (src: "/fonts/inter.woff2") */
  src: FaceSrcs;
  weight?: FaceWeight;
  style?: string;
  stretch?: string;
  display?: "auto" | "block" | "swap" | "fallback" | "optional";
  unicodeRange?: string;
  preload?: boolean;
  fallback?: FaceFallback;
};
/**
 * the layout domain
 * layout (keys: mixins, spacing, gutters, sizes, aspectRatio, columns, stacks, grids, container)
 */
export type LayoutDomain = {
  mixins?: FoundationMixinGroup;
  spacing?: SpacingToken;
  gutters?: SpacingToken;
  sizes?: SpacingToken;
  aspectRatio?: RatioToken;
  columns?: Columns;
  stacks?: Stacks;
  grids?: Grids;
  container?: LayoutContainer;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** a value or a token */
export type SpacingToken = SpacingValue | {
  base?: SpacingValue;
  modes?: {
    [k: string]: {
      [k: string]: SpacingEntry;
    };
  };
  when?: readonly SpacingWhen[];
  at?: SpacingAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  scale?: LengthScale;
  unit?: "px" | "rem";
  live?: boolean;
  fluid?: Fluid;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale, fluid. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when, unit, live. */
  [k: string]: SpacingChild | SpacingValue | {
    [k: string]: {
      [k: string]: SpacingEntry;
    };
  } | readonly SpacingWhen[] | SpacingAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | LengthScale | "px" | "rem" | boolean | Fluid | undefined;
};
/** a value or a mode entry */
export type SpacingEntry = SpacingValue | {
  base?: SpacingValue;
  modes?: {
    [k: string]: {
      [k: string]: SpacingEntry;
    };
  };
  when?: readonly SpacingWhen[];
  at?: SpacingAt;
  scale?: LengthScale;
  fluid?: FluidEntry;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale, fluid. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: SpacingChildEntry | SpacingValue | {
    [k: string]: {
      [k: string]: SpacingEntry;
    };
  } | readonly SpacingWhen[] | SpacingAt | LengthScale | FluidEntry | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type SpacingWhen = {
  if: TokenCondition;
  value: SpacingValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type SpacingAt = {
  [k: string]: SpacingValue;
};
/** a value or a mode entry */
export type SpacingChildEntry = SpacingValue | {
  base?: SpacingValue;
  modes?: {
    [k: string]: {
      [k: string]: SpacingChildEntry;
    };
  };
  when?: readonly SpacingWhen[];
  at?: SpacingAt;
  scale?: LengthScale;
  fluid?: FluidEntry;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type SpacingChild = SpacingValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: SpacingValue;
  modes?: {
    [k: string]: {
      [k: string]: SpacingChildEntry;
    };
  };
  when?: readonly SpacingWhen[];
  at?: SpacingAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type RatioToken = RatioValue | {
  base?: RatioValue;
  modes?: {
    [k: string]: {
      [k: string]: RatioEntry;
    };
  };
  when?: readonly RatioWhen[];
  at?: RatioAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: RatioChild | RatioValue | {
    [k: string]: {
      [k: string]: RatioEntry;
    };
  } | readonly RatioWhen[] | RatioAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/** a value or a mode entry */
export type RatioEntry = RatioValue | {
  base?: RatioValue;
  modes?: {
    [k: string]: {
      [k: string]: RatioEntry;
    };
  };
  when?: readonly RatioWhen[];
  at?: RatioAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: RatioChildEntry | RatioValue | {
    [k: string]: {
      [k: string]: RatioEntry;
    };
  } | readonly RatioWhen[] | RatioAt | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type RatioWhen = {
  if: TokenCondition;
  value: RatioValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type RatioAt = {
  [k: string]: RatioValue;
};
/** a value or a mode entry */
export type RatioChildEntry = RatioValue | {
  base?: RatioValue;
  modes?: {
    [k: string]: {
      [k: string]: RatioChildEntry;
    };
  };
  when?: readonly RatioWhen[];
  at?: RatioAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type RatioChild = RatioValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: RatioValue;
  modes?: {
    [k: string]: {
      [k: string]: RatioChildEntry;
    };
  };
  when?: readonly RatioWhen[];
  at?: RatioAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a column count (12) or { size, gap? } */
export type Columns = number | {
  /** write the column count (size: 12) */
  size: number;
  gap?: ColumnsGapXY | SettingGap;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/**
 * a gap
 * a gap (keys: x, y)
 */
export type ColumnsGapXY = {
  x?: SettingGap;
  y?: SettingGap;
};
/** a token (ref("layout.gutters.sm")) or a length */
export type SettingGap = string | number | CssValue;
/** stacks */
export type Stacks = {
  [k: string]: Stack;
};
/**
 * a stack
 * a stack (keys: direction, gap, align, justify, wrap, inline, when)
 */
export type Stack = {
  direction?: "row" | "column";
  gap?: SettingGap;
  align?: string;
  justify?: string;
  wrap?: string;
  inline?: boolean;
  when?: readonly WhenEntryStack[];
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/**
 * a when entry
 * a when entry (keys: if, direction, gap, align, justify, wrap, inline)
 */
export type WhenEntryStack = {
  if: StructureCondition;
  direction?: "row" | "column";
  gap?: SettingGap;
  align?: string;
  justify?: string;
  wrap?: string;
  inline?: boolean;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * a structure condition
 * a structure's condition (key: at)
 */
export type StructureCondition = {
  at?: string | {
    only: string;
    min?: never;
  } | {
    min: string;
    max: string;
    only?: never;
  } | {
    /** write { max: "md" }, { only: "md" } or { min, max } */
    max: string;
    only?: never;
    min?: never;
  };
  /** a structure's when holds breakpoints only (at); mode is not one; set the structure per mode in a part's css, or use a breakpoint */
  readonly mode?: never;
  /** a structure's when holds breakpoints only (at); container is not one; write at (if: { at: "md" }) */
  readonly container?: never;
  /** a structure's when holds breakpoints only (at); state is not one; write at (if: { at: "md" }) */
  readonly state?: never;
  /** a structure's when holds breakpoints only (at); aria is not one; write at (if: { at: "md" }) */
  readonly aria?: never;
  /** a structure's when holds breakpoints only (at); axis is not one; write at (if: { at: "md" }) */
  readonly axis?: never;
  /** a structure's when holds breakpoints only (at); data is not one; write at (if: { at: "md" }) */
  readonly data?: never;
  /** a structure's when holds breakpoints only (at); env is not one; write at (if: { at: "md" }) */
  readonly env?: never;
  /** a structure's when holds breakpoints only (at); has is not one; write at (if: { at: "md" }) */
  readonly has?: never;
  /** a structure's when holds breakpoints only (at); within is not one; write at (if: { at: "md" }) */
  readonly within?: never;
};
/** grids */
export type Grids = {
  [k: string]: Grid;
};
/**
 * a grid
 * a grid (keys: templateColumns, templateRows, autoRows, autoColumns, justifyItems, alignItems, justifyContent, alignContent, gap, when)
 */
export type Grid = {
  templateColumns?: string;
  templateRows?: string;
  autoRows?: string;
  autoColumns?: string;
  justifyItems?: string;
  alignItems?: string;
  justifyContent?: string;
  alignContent?: string;
  gap?: SettingGap;
  when?: readonly WhenEntryGrid[];
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/**
 * a when entry
 * a when entry (keys: if, templateColumns, templateRows, autoRows, autoColumns, justifyItems, alignItems, justifyContent, alignContent, gap)
 */
export type WhenEntryGrid = {
  if: StructureCondition;
  templateColumns?: string;
  templateRows?: string;
  autoRows?: string;
  autoColumns?: string;
  justifyItems?: string;
  alignItems?: string;
  justifyContent?: string;
  alignContent?: string;
  gap?: SettingGap;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * the container
 * container (keys: base, inset, maxWidth, direction, align, justify, when, and variants by name)
 */
export type LayoutContainer = {
  /** write base: "fixed" (steps through the breakpoints) or "fluid" */
  base: "fixed" | "fluid";
  inset?: SettingInset;
  maxWidth?: CssValue;
  direction?: "row" | "column";
  align?: string;
  justify?: string;
  when?: readonly WhenEntryContainer[];
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  /** A child named one or two edits from a grammar key warns: inset, maxWidth, direction, align, justify. */
  [k: string]: LayoutContainerVariant | "fixed" | "fluid" | SettingInset | CssValue | "row" | "column" | string | readonly WhenEntryContainer[] | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/** a token (ref("layout.gutters.sm")) or a length */
export type SettingInset = string | number | CssValue;
/**
 * a when entry
 * a when entry (keys: if, inset, maxWidth, direction, align, justify)
 */
export type WhenEntryContainer = {
  if: StructureCondition;
  inset?: SettingInset;
  maxWidth?: CssValue;
  direction?: "row" | "column";
  align?: string;
  justify?: string;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * a container variant
 * a container variant (keys: base, inset, maxWidth, direction, align, justify)
 */
export type LayoutContainerVariant = {
  base?: "fixed" | "fluid";
  inset?: SettingInset;
  maxWidth?: CssValue;
  direction?: "row" | "column";
  align?: string;
  justify?: string;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/**
 * the borders domain
 * borders (keys: mixins, width, radius, offset, style)
 */
export type BordersDomain = {
  mixins?: FoundationMixinGroup;
  width?: SpacingToken;
  radius?: SpacingToken;
  offset?: SpacingToken;
  style?: StrokeStyleToken;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** a value or a token */
export type StrokeStyleToken = StrokeStyleValue | {
  base?: StrokeStyleValue;
  modes?: {
    [k: string]: {
      [k: string]: StrokeStyleEntry;
    };
  };
  when?: readonly StrokeStyleWhen[];
  at?: StrokeStyleAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: StrokeStyleChild | StrokeStyleValue | {
    [k: string]: {
      [k: string]: StrokeStyleEntry;
    };
  } | readonly StrokeStyleWhen[] | StrokeStyleAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/** a value or a mode entry */
export type StrokeStyleEntry = StrokeStyleValue | {
  base?: StrokeStyleValue;
  modes?: {
    [k: string]: {
      [k: string]: StrokeStyleEntry;
    };
  };
  when?: readonly StrokeStyleWhen[];
  at?: StrokeStyleAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: StrokeStyleChildEntry | StrokeStyleValue | {
    [k: string]: {
      [k: string]: StrokeStyleEntry;
    };
  } | readonly StrokeStyleWhen[] | StrokeStyleAt | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type StrokeStyleWhen = {
  if: TokenCondition;
  value: StrokeStyleValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type StrokeStyleAt = {
  [k: string]: StrokeStyleValue;
};
/** a value or a mode entry */
export type StrokeStyleChildEntry = StrokeStyleValue | {
  base?: StrokeStyleValue;
  modes?: {
    [k: string]: {
      [k: string]: StrokeStyleChildEntry;
    };
  };
  when?: readonly StrokeStyleWhen[];
  at?: StrokeStyleAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type StrokeStyleChild = StrokeStyleValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: StrokeStyleValue;
  modes?: {
    [k: string]: {
      [k: string]: StrokeStyleChildEntry;
    };
  };
  when?: readonly StrokeStyleWhen[];
  at?: StrokeStyleAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/**
 * the effects domain
 * effects (keys: mixins, shadow, gradient, blur, opacity, zIndex)
 */
export type EffectsDomain = {
  mixins?: FoundationMixinGroup;
  shadow?: ShadowToken;
  gradient?: GradientToken;
  blur?: SpacingToken;
  opacity?: OpacityToken;
  zIndex?: IntegerToken;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** a value or a token */
export type ShadowToken = ShadowValue | {
  base?: ShadowValue;
  modes?: {
    [k: string]: {
      [k: string]: ShadowEntry;
    };
  };
  when?: readonly ShadowWhen[];
  at?: ShadowAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  offsetY?: never;
  blur?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: ShadowChild | ShadowValue | {
    [k: string]: {
      [k: string]: ShadowEntry;
    };
  } | readonly ShadowWhen[] | ShadowAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/** a value or a mode entry */
export type ShadowEntry = ShadowValue | {
  base?: ShadowValue;
  modes?: {
    [k: string]: {
      [k: string]: ShadowEntry;
    };
  };
  when?: readonly ShadowWhen[];
  at?: ShadowAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  offsetY?: never;
  blur?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: ShadowChildEntry | ShadowValue | {
    [k: string]: {
      [k: string]: ShadowEntry;
    };
  } | readonly ShadowWhen[] | ShadowAt | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type ShadowWhen = {
  if: TokenCondition;
  value: ShadowValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type ShadowAt = {
  [k: string]: ShadowValue;
};
/** a value or a mode entry */
export type ShadowChildEntry = ShadowValue | {
  base?: ShadowValue;
  modes?: {
    [k: string]: {
      [k: string]: ShadowChildEntry;
    };
  };
  when?: readonly ShadowWhen[];
  at?: ShadowAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  offsetY?: never;
  blur?: never;
};
/** a value or a child token */
export type ShadowChild = ShadowValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: ShadowValue;
  modes?: {
    [k: string]: {
      [k: string]: ShadowChildEntry;
    };
  };
  when?: readonly ShadowWhen[];
  at?: ShadowAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  offsetY?: never;
  blur?: never;
};
/** a value or a token */
export type GradientToken = GradientValue | {
  base?: GradientValue;
  modes?: {
    [k: string]: {
      [k: string]: GradientEntry;
    };
  };
  when?: readonly GradientWhen[];
  at?: GradientAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  stops?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: GradientChild | GradientValue | {
    [k: string]: {
      [k: string]: GradientEntry;
    };
  } | readonly GradientWhen[] | GradientAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/** a value or a mode entry */
export type GradientEntry = GradientValue | {
  base?: GradientValue;
  modes?: {
    [k: string]: {
      [k: string]: GradientEntry;
    };
  };
  when?: readonly GradientWhen[];
  at?: GradientAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  stops?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: GradientChildEntry | GradientValue | {
    [k: string]: {
      [k: string]: GradientEntry;
    };
  } | readonly GradientWhen[] | GradientAt | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type GradientWhen = {
  if: TokenCondition;
  value: GradientValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type GradientAt = {
  [k: string]: GradientValue;
};
/** a value or a mode entry */
export type GradientChildEntry = GradientValue | {
  base?: GradientValue;
  modes?: {
    [k: string]: {
      [k: string]: GradientChildEntry;
    };
  };
  when?: readonly GradientWhen[];
  at?: GradientAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  stops?: never;
};
/** a value or a child token */
export type GradientChild = GradientValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: GradientValue;
  modes?: {
    [k: string]: {
      [k: string]: GradientChildEntry;
    };
  };
  when?: readonly GradientWhen[];
  at?: GradientAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  stops?: never;
};
/** a value or a token */
export type OpacityToken = OpacityValue | {
  base?: OpacityValue;
  modes?: {
    [k: string]: {
      [k: string]: OpacityEntry;
    };
  };
  when?: readonly OpacityWhen[];
  at?: OpacityAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  scale?: OpacityScale;
  live?: boolean;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when, live. */
  [k: string]: OpacityChild | OpacityValue | {
    [k: string]: {
      [k: string]: OpacityEntry;
    };
  } | readonly OpacityWhen[] | OpacityAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | OpacityScale | boolean | undefined;
};
/** a value or a mode entry */
export type OpacityEntry = OpacityValue | {
  base?: OpacityValue;
  modes?: {
    [k: string]: {
      [k: string]: OpacityEntry;
    };
  };
  when?: readonly OpacityWhen[];
  at?: OpacityAt;
  scale?: OpacityScale;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: OpacityChildEntry | OpacityValue | {
    [k: string]: {
      [k: string]: OpacityEntry;
    };
  } | readonly OpacityWhen[] | OpacityAt | OpacityScale | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type OpacityWhen = {
  if: TokenCondition;
  value: OpacityValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type OpacityAt = {
  [k: string]: OpacityValue;
};
/** a ratio above 1, a named ratio, a factor map or a scale with curve, ratio, steps, anchor, factors or at */
export type OpacityScale = number | "minor-second" | "major-second" | "minor-third" | "major-third" | "perfect-fourth" | "augmented-fourth" | "perfect-fifth" | "golden" | OpacityScaleParams | ScaleFactors & { curve?: never; ratio?: never; steps?: never; anchor?: never; factors?: never; precision?: never; at?: never };
/**
 * a scale
 * a scale (keys: curve, ratio, steps, anchor, factors, at)
 */
export type OpacityScaleParams = {
  curve?: "modular" | "multiples";
  ratio?: ScaleRatio;
  steps?: ScaleSteps;
  anchor?: string;
  factors?: ScaleFactors;
  at?: OpacityScalePins;
  /** precision is for length scales; this kind rounds by its own rule; remove precision (opacity steps round to 2 places) */
  readonly precision?: never;
};
/** a map of steps to values */
export type OpacityScalePins = {
  [k: string]: null | number;
};
/** a value or a mode entry */
export type OpacityChildEntry = OpacityValue | {
  base?: OpacityValue;
  modes?: {
    [k: string]: {
      [k: string]: OpacityChildEntry;
    };
  };
  when?: readonly OpacityWhen[];
  at?: OpacityAt;
  scale?: OpacityScale;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type OpacityChild = OpacityValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: OpacityValue;
  modes?: {
    [k: string]: {
      [k: string]: OpacityChildEntry;
    };
  };
  when?: readonly OpacityWhen[];
  at?: OpacityAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type IntegerToken = IntegerValue | {
  base?: IntegerValue;
  modes?: {
    [k: string]: {
      [k: string]: IntegerEntry;
    };
  };
  when?: readonly IntegerWhen[];
  at?: IntegerAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  scale?: IntegerScale;
  live?: boolean;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when, live. */
  [k: string]: IntegerChild | IntegerValue | {
    [k: string]: {
      [k: string]: IntegerEntry;
    };
  } | readonly IntegerWhen[] | IntegerAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | IntegerScale | boolean | undefined;
};
/** a value or a mode entry */
export type IntegerEntry = IntegerValue | {
  base?: IntegerValue;
  modes?: {
    [k: string]: {
      [k: string]: IntegerEntry;
    };
  };
  when?: readonly IntegerWhen[];
  at?: IntegerAt;
  scale?: IntegerScale;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: IntegerChildEntry | IntegerValue | {
    [k: string]: {
      [k: string]: IntegerEntry;
    };
  } | readonly IntegerWhen[] | IntegerAt | IntegerScale | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type IntegerWhen = {
  if: TokenCondition;
  value: IntegerValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type IntegerAt = {
  [k: string]: IntegerValue;
};
/** a ratio above 1, a named ratio, a factor map or a scale with curve, ratio, steps, anchor, factors or at */
export type IntegerScale = number | "minor-second" | "major-second" | "minor-third" | "major-third" | "perfect-fourth" | "augmented-fourth" | "perfect-fifth" | "golden" | IntegerScaleParams | ScaleFactors & { curve?: never; ratio?: never; steps?: never; anchor?: never; factors?: never; precision?: never; at?: never };
/**
 * a scale
 * a scale (keys: curve, ratio, steps, anchor, factors, at)
 */
export type IntegerScaleParams = {
  curve?: "modular" | "multiples";
  ratio?: ScaleRatio;
  steps?: ScaleSteps;
  anchor?: string;
  factors?: ScaleFactors;
  at?: IntegerScalePins;
  /** precision is for length scales; this kind rounds by its own rule; remove precision (whole-number steps, such as zIndex, round to an integer) */
  readonly precision?: never;
};
/** a map of steps to values */
export type IntegerScalePins = {
  [k: string]: null | number;
};
/** a value or a mode entry */
export type IntegerChildEntry = IntegerValue | {
  base?: IntegerValue;
  modes?: {
    [k: string]: {
      [k: string]: IntegerChildEntry;
    };
  };
  when?: readonly IntegerWhen[];
  at?: IntegerAt;
  scale?: IntegerScale;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type IntegerChild = IntegerValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: IntegerValue;
  modes?: {
    [k: string]: {
      [k: string]: IntegerChildEntry;
    };
  };
  when?: readonly IntegerWhen[];
  at?: IntegerAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/**
 * the animation domain
 * animation (keys: mixins, duration, delay, easing, keyframes, animations, transitions)
 */
export type AnimationDomain = {
  mixins?: FoundationMixinGroup;
  duration?: TimeToken;
  delay?: TimeToken;
  easing?: EasingToken;
  keyframes?: KeyframesToken;
  animations?: AnimationToken;
  transitions?: TransitionToken;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** a value or a token */
export type TimeToken = TimeValue | {
  base?: TimeValue;
  modes?: {
    [k: string]: {
      [k: string]: TimeEntry;
    };
  };
  when?: readonly TimeWhen[];
  at?: TimeAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  scale?: TimeScale;
  live?: boolean;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when, live. */
  [k: string]: TimeChild | TimeValue | {
    [k: string]: {
      [k: string]: TimeEntry;
    };
  } | readonly TimeWhen[] | TimeAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | TimeScale | boolean | undefined;
};
/** a value or a mode entry */
export type TimeEntry = TimeValue | {
  base?: TimeValue;
  modes?: {
    [k: string]: {
      [k: string]: TimeEntry;
    };
  };
  when?: readonly TimeWhen[];
  at?: TimeAt;
  scale?: TimeScale;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes, scale. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: TimeChildEntry | TimeValue | {
    [k: string]: {
      [k: string]: TimeEntry;
    };
  } | readonly TimeWhen[] | TimeAt | TimeScale | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type TimeWhen = {
  if: TokenCondition;
  value: TimeValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type TimeAt = {
  [k: string]: TimeValue;
};
/** a ratio above 1, a named ratio, a factor map or a scale with curve, ratio, steps, anchor, factors or at */
export type TimeScale = number | "minor-second" | "major-second" | "minor-third" | "major-third" | "perfect-fourth" | "augmented-fourth" | "perfect-fifth" | "golden" | TimeScaleParams | ScaleFactors & { curve?: never; ratio?: never; steps?: never; anchor?: never; factors?: never; precision?: never; at?: never };
/**
 * a scale
 * a scale (keys: curve, ratio, steps, anchor, factors, at)
 */
export type TimeScaleParams = {
  curve?: "modular" | "multiples";
  ratio?: ScaleRatio;
  steps?: ScaleSteps;
  anchor?: string;
  factors?: ScaleFactors;
  at?: TimeScalePins;
  /** precision is for length scales; this kind rounds by its own rule; remove precision (time steps round to whole ms) */
  readonly precision?: never;
};
/** a map of steps to values */
export type TimeScalePins = {
  [k: string]: null | number;
};
/** a value or a mode entry */
export type TimeChildEntry = TimeValue | {
  base?: TimeValue;
  modes?: {
    [k: string]: {
      [k: string]: TimeChildEntry;
    };
  };
  when?: readonly TimeWhen[];
  at?: TimeAt;
  scale?: TimeScale;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type TimeChild = TimeValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: TimeValue;
  modes?: {
    [k: string]: {
      [k: string]: TimeChildEntry;
    };
  };
  when?: readonly TimeWhen[];
  at?: TimeAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type EasingToken = EasingValue | {
  base?: EasingValue;
  modes?: {
    [k: string]: {
      [k: string]: EasingEntry;
    };
  };
  when?: readonly EasingWhen[];
  at?: EasingAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: EasingChild | EasingValue | {
    [k: string]: {
      [k: string]: EasingEntry;
    };
  } | readonly EasingWhen[] | EasingAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/** a value or a mode entry */
export type EasingEntry = EasingValue | {
  base?: EasingValue;
  modes?: {
    [k: string]: {
      [k: string]: EasingEntry;
    };
  };
  when?: readonly EasingWhen[];
  at?: EasingAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: EasingChildEntry | EasingValue | {
    [k: string]: {
      [k: string]: EasingEntry;
    };
  } | readonly EasingWhen[] | EasingAt | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type EasingWhen = {
  if: TokenCondition;
  value: EasingValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type EasingAt = {
  [k: string]: EasingValue;
};
/** a value or a mode entry */
export type EasingChildEntry = EasingValue | {
  base?: EasingValue;
  modes?: {
    [k: string]: {
      [k: string]: EasingChildEntry;
    };
  };
  when?: readonly EasingWhen[];
  at?: EasingAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type EasingChild = EasingValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: EasingValue;
  modes?: {
    [k: string]: {
      [k: string]: EasingChildEntry;
    };
  };
  when?: readonly EasingWhen[];
  at?: EasingAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type KeyframesToken = KeyframesValue | {
  base?: KeyframesValue;
  modes?: {
    [k: string]: {
      [k: string]: KeyframesEntry;
    };
  };
  when?: readonly KeyframesWhen[];
  at?: KeyframesAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: KeyframesChild | KeyframesValue | {
    [k: string]: {
      [k: string]: KeyframesEntry;
    };
  } | readonly KeyframesWhen[] | KeyframesAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/** a value or a mode entry */
export type KeyframesEntry = KeyframesValue | {
  base?: KeyframesValue;
  modes?: {
    [k: string]: {
      [k: string]: KeyframesEntry;
    };
  };
  when?: readonly KeyframesWhen[];
  at?: KeyframesAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: KeyframesChildEntry | KeyframesValue | {
    [k: string]: {
      [k: string]: KeyframesEntry;
    };
  } | readonly KeyframesWhen[] | KeyframesAt | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type KeyframesWhen = {
  if: TokenCondition;
  value: KeyframesValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type KeyframesAt = {
  [k: string]: KeyframesValue;
};
/** a value or a mode entry */
export type KeyframesChildEntry = KeyframesValue | {
  base?: KeyframesValue;
  modes?: {
    [k: string]: {
      [k: string]: KeyframesChildEntry;
    };
  };
  when?: readonly KeyframesWhen[];
  at?: KeyframesAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a child token */
export type KeyframesChild = KeyframesValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: KeyframesValue;
  modes?: {
    [k: string]: {
      [k: string]: KeyframesChildEntry;
    };
  };
  when?: readonly KeyframesWhen[];
  at?: KeyframesAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
};
/** a value or a token */
export type AnimationToken = AnimationValue | {
  base?: AnimationValue;
  modes?: {
    [k: string]: {
      [k: string]: AnimationEntry;
    };
  };
  when?: readonly AnimationWhen[];
  at?: AnimationAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  keyframes?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: AnimationChild | AnimationValue | {
    [k: string]: {
      [k: string]: AnimationEntry;
    };
  } | readonly AnimationWhen[] | AnimationAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/** a value or a mode entry */
export type AnimationEntry = AnimationValue | {
  base?: AnimationValue;
  modes?: {
    [k: string]: {
      [k: string]: AnimationEntry;
    };
  };
  when?: readonly AnimationWhen[];
  at?: AnimationAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  keyframes?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: AnimationChildEntry | AnimationValue | {
    [k: string]: {
      [k: string]: AnimationEntry;
    };
  } | readonly AnimationWhen[] | AnimationAt | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type AnimationWhen = {
  if: TokenCondition;
  value: AnimationValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type AnimationAt = {
  [k: string]: AnimationValue;
};
/** a value or a mode entry */
export type AnimationChildEntry = AnimationValue | {
  base?: AnimationValue;
  modes?: {
    [k: string]: {
      [k: string]: AnimationChildEntry;
    };
  };
  when?: readonly AnimationWhen[];
  at?: AnimationAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  keyframes?: never;
};
/** a value or a child token */
export type AnimationChild = AnimationValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: AnimationValue;
  modes?: {
    [k: string]: {
      [k: string]: AnimationChildEntry;
    };
  };
  when?: readonly AnimationWhen[];
  at?: AnimationAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  keyframes?: never;
};
/** a value or a token */
export type TransitionToken = TransitionValue | {
  base?: TransitionValue;
  modes?: {
    [k: string]: {
      [k: string]: TransitionEntry;
    };
  };
  when?: readonly TransitionWhen[];
  at?: TransitionAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  duration?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: TransitionChild | TransitionValue | {
    [k: string]: {
      [k: string]: TransitionEntry;
    };
  } | readonly TransitionWhen[] | TransitionAt | string | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/** a value or a mode entry */
export type TransitionEntry = TransitionValue | {
  base?: TransitionValue;
  modes?: {
    [k: string]: {
      [k: string]: TransitionEntry;
    };
  };
  when?: readonly TransitionWhen[];
  at?: TransitionAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  duration?: never;
  /** A child named one or two edits from a grammar key warns: modes. */
  /** A child that is one of these with two neighbouring characters swapped warns: base, when. */
  [k: string]: TransitionChildEntry | TransitionValue | {
    [k: string]: {
      [k: string]: TransitionEntry;
    };
  } | readonly TransitionWhen[] | TransitionAt | undefined;
};
/**
 * a when entry
 * a when entry (keys: if, value)
 */
export type TransitionWhen = {
  if: TokenCondition;
  value: TransitionValue;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** an at map (breakpoint → value) */
export type TransitionAt = {
  [k: string]: TransitionValue;
};
/** a value or a mode entry */
export type TransitionChildEntry = TransitionValue | {
  base?: TransitionValue;
  modes?: {
    [k: string]: {
      [k: string]: TransitionChildEntry;
    };
  };
  when?: readonly TransitionWhen[];
  at?: TransitionAt;
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  duration?: never;
};
/** a value or a child token */
export type TransitionChild = TransitionValue | {
  /** a child token in token form has a base (colors.accent.hover: { base: …, modes: … }) */
  base: TransitionValue;
  modes?: {
    [k: string]: {
      [k: string]: TransitionChildEntry;
    };
  };
  when?: readonly TransitionWhen[];
  at?: TransitionAt;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  ref?: never;
  join?: never;
  external?: never;
  var?: never;
  local?: never;
  literal?: never;
  duration?: never;
};
/**
 * the components
 * components
 */
export type Components = {
  mixins?: ComponentMixinGroup;
  [k: string]: Component | ComponentMixinGroup & { axes?: never; nests?: never; parts?: never; $description?: never; $extensions?: never; use?: never; css?: never; apply?: never; vars?: never; sets?: never; element?: never; when?: never; pseudo?: never; instance?: never; states?: never; at?: never; container?: never } | undefined;
};
/**
 * mixins
 * a mixin group
 */
export type ComponentMixinGroup = {
  [k: string]: ComponentMixinOrGroup;
};
/** a mixin ({ css, use, when, … }) or a group of mixins */
export type ComponentMixinOrGroup = ComponentMixin | {
  css?: never;
  apply?: never;
  use?: never;
  when?: never;
  vars?: never;
  pseudo?: never;
  states?: never;
  at?: never;
  $description?: never;
  $extensions?: never;
  [k: string]: ComponentMixinOrGroup | undefined;
};
/**
 * a mixin
 * a component mixin (keys: css, apply, vars, use, when, pseudo, states, at)
 */
export type ComponentMixin = {
  css?: Declarations;
  apply?: string;
  vars?: Vars;
  use?: Use;
  when?: readonly WhenEntryComponentMixin[];
  pseudo?: Pseudo;
  states?: StatesComponentMixin;
  at?: AtComponentMixin;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** variables */
export type Vars = {
  [k: string]: CssValue;
};
/**
 * a when entry
 * a when entry (keys: if, css, apply, vars, use, when)
 */
export type WhenEntryComponentMixin = {
  /** write the condition (if: { state: "hover" }) */
  if: Condition;
  css?: Declarations;
  apply?: string;
  vars?: Vars;
  use?: Use;
  when?: readonly WhenEntryComponentMixin[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * a condition
 * a condition (keys: state, aria, axis, mode, at, container, data, env, has, within)
 */
export type Condition = {
  state?: StateCondition;
  aria?: AriaCondition;
  axis?: AxisCondition;
  mode?: ModeCondition;
  at?: string | {
    only: string;
    min?: never;
  } | {
    min: string;
    max: string;
    only?: never;
  } | {
    /** write { max: "md" }, { only: "md" } or { min, max } */
    max: string;
    only?: never;
    min?: never;
  };
  container?: {
    [k: string]: string | {
      only: string;
      min?: never;
    } | {
      min: string;
      max: string;
      only?: never;
    } | {
      /** write { max: "md" }, { only: "md" } or { min, max } */
      max: string;
      only?: never;
      min?: never;
    };
  };
  data?: DataCondition;
  env?: EnvCondition;
  has?: {
    part?: string;
    state?: StateCondition;
    aria?: AriaCondition;
    axis?: AxisCondition;
    /** has and within read state, aria and axis; declare an alias for the data attribute in states (open: [{ data: { state: "open" } }]) and read it with state */
    readonly data?: never;
  };
  within?: WithinCondition;
  /** a condition has no NOT or OR; for any of several states write state: { any: [...] }; for a reusable set or a negation, declare an alias in states (busy: [{ aria: "busy" }, { data: "loading" }]) */
  readonly not?: never;
  /** a condition has no NOT or OR; for any of several states write state: { any: [...] }; for a reusable set or a negation, declare an alias in states (busy: [{ aria: "busy" }, { data: "loading" }]) */
  readonly or?: never;
  /** a condition has no NOT or OR; for any of several states write state: { any: [...] }; for a reusable set or a negation, declare an alias in states (busy: [{ aria: "busy" }, { data: "loading" }]) */
  readonly any?: never;
};
/**
 * pseudo-element → block
 * a pseudo group
 */
export type Pseudo = {
  before?: PseudoBlock;
  after?: PseudoBlock;
  placeholder?: PseudoBlock;
  selection?: PseudoBlock;
  marker?: PseudoBlock;
  backdrop?: PseudoBlock;
  "file-selector-button"?: PseudoBlock;
  "first-line"?: PseudoBlock;
  "first-letter"?: PseudoBlock;
};
/**
 * a pseudo block
 * a pseudo block (keys: css, when)
 */
export type PseudoBlock = {
  css?: Declarations;
  apply?: string;
  when?: readonly WhenEntryPseudo[];
};
/**
 * a when entry
 * a when entry (keys: if, css, apply, when)
 */
export type WhenEntryPseudo = {
  /** write the condition (if: { state: "hover" }) */
  if: Condition;
  css?: Declarations;
  apply?: string;
  when?: readonly WhenEntryPseudo[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * state → content
 * a states group
 */
export type StatesComponentMixin = {
  first?: GroupEntryComponentMixin;
  last?: GroupEntryComponentMixin;
  only?: GroupEntryComponentMixin;
  odd?: GroupEntryComponentMixin;
  even?: GroupEntryComponentMixin;
  empty?: GroupEntryComponentMixin;
  link?: GroupEntryComponentMixin;
  visited?: GroupEntryComponentMixin;
  target?: GroupEntryComponentMixin;
  placeholderShown?: GroupEntryComponentMixin;
  required?: GroupEntryComponentMixin;
  optional?: GroupEntryComponentMixin;
  autofill?: GroupEntryComponentMixin;
  hover?: GroupEntryComponentMixin;
  focus?: GroupEntryComponentMixin;
  focusVisible?: GroupEntryComponentMixin;
  focusWithin?: GroupEntryComponentMixin;
  active?: GroupEntryComponentMixin;
  current?: GroupEntryComponentMixin;
  checked?: GroupEntryComponentMixin;
  indeterminate?: GroupEntryComponentMixin;
  selected?: GroupEntryComponentMixin;
  expanded?: GroupEntryComponentMixin;
  open?: GroupEntryComponentMixin;
  pressed?: GroupEntryComponentMixin;
  invalid?: GroupEntryComponentMixin;
  userInvalid?: GroupEntryComponentMixin;
  readOnly?: GroupEntryComponentMixin;
  disabled?: GroupEntryComponentMixin;
  [k: string]: GroupEntryComponentMixin | undefined;
};
/**
 * a state's block
 * a state's block (keys: css, apply, vars, use, when, states, at)
 */
export type GroupEntryComponentMixin = {
  css?: Declarations;
  apply?: string;
  vars?: Vars;
  use?: Use;
  when?: readonly WhenEntryComponentMixin[];
  states?: StatesComponentMixin;
  at?: AtComponentMixin;
};
/**
 * breakpoint → content
 * an at group
 */
export type AtComponentMixin = {
  [k: string]: AtEntryComponentMixin;
};
/**
 * a breakpoint's block
 * a breakpoint's block (keys: css, apply, vars, when, states, at)
 */
export type AtEntryComponentMixin = {
  css?: Declarations;
  apply?: string;
  vars?: Vars;
  when?: readonly WhenEntryComponentMixin[];
  states?: StatesComponentMixin;
  at?: AtComponentMixin;
  /** use sits under a state, not directly under a breakpoint; put the mixin on the part, or under a state (at: { md: { states: { hover: { use: [...] } } } }) */
  readonly use?: never;
};
/** a component: { axes?, nests?, parts } or the one-part shorthand */
export type Component = {
  axes?: Axes;
  nests?: boolean;
  parts: Parts;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  /** a component has no variants in 0.2: its alternatives are its axes; write them under axes (axes: { kind: ["solid", "soft"] }); refract migrate rewrites 0.1's variants */
  readonly variants?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly use?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly css?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly apply?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly vars?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly sets?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly element?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly when?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly pseudo?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly instance?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly states?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly at?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly container?: never;
} | {
  axes?: Axes;
  nests?: boolean;
  use?: Use;
  css?: Declarations;
  apply?: string;
  vars?: Vars;
  sets?: Sets;
  element?: Element;
  when?: readonly WhenEntryPart[];
  pseudo?: Pseudo;
  instance?: string;
  states?: StatesPart;
  at?: AtPart;
  container?: PartContainer;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  /** a component has no variants in 0.2: its alternatives are its axes; write them under axes (axes: { kind: ["solid", "soft"] }); refract migrate rewrites 0.1's variants */
  readonly variants?: never;
  parts?: never;
};
/** axes */
export type Axes = {
  [k: string]: Axis;
};
/** an axis: a list of values (["solid", "soft"]), [true], { values, default?, part?, responsive? } or a value map */
export type Axis = AxisValues | AxisLong | AxisValueMap & { values?: never };
export type AxisValues = readonly (string | number | true)[];
/**
 * an axis
 * an axis (keys: values, default, part, responsive)
 */
export type AxisLong = {
  values: AxisValuesList;
  default?: string | number | true;
  part?: AxisCarrier;
  responsive?: AxisResponsive;
};
/** a list of values */
export type AxisValuesList = AxisValues;
/** a part name or a list of them */
export type AxisCarrier = string | readonly string[];
/** true or a list of breakpoint names (["md", "lg"]) */
export type AxisResponsive = true | readonly string[];
/**
 * an axis value map
 * an axis value map (settings: $default, $part, $responsive; every other key is a value)
 */
export type AxisValueMap = {
  $default?: AxisDefault;
  $part?: AxisCarrier;
  $responsive?: AxisResponsive;
  /** an on/off axis has no false key: off is the default; write { true: { … } } alone; the off look is the part's own declaration */
  readonly false?: never;
  [k: string]: AxisMapValue | AxisDefault | AxisCarrier | AxisResponsive | undefined;
};
/** an axis value: a name, a whole number or true */
export type AxisDefault = string | number | true;
/** an axis value's content */
export type AxisMapValue = AxisValue;
/**
 * an axis value
 * an axis value (keys: css, apply, vars, use, when, states, at, sets, parts)
 */
export type AxisValue = {
  css?: Declarations;
  apply?: string;
  vars?: Vars;
  use?: Use;
  when?: readonly WhenEntryPart[];
  states?: StatesPart;
  at?: AtPart;
  sets?: Sets;
  parts?: AxisParts;
};
/**
 * a when entry
 * a when entry (keys: if, css, apply, vars, use, sets, when)
 */
export type WhenEntryPart = {
  /** write the condition (if: { state: "hover" }) */
  if: Condition;
  css?: Declarations;
  apply?: string;
  vars?: Vars;
  use?: Use;
  sets?: Sets;
  when?: readonly WhenEntryPart[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** mode → value */
export type Sets = {
  [k: string]: string | true;
};
/**
 * state → content
 * a states group
 */
export type StatesPart = {
  first?: GroupEntryPart;
  last?: GroupEntryPart;
  only?: GroupEntryPart;
  odd?: GroupEntryPart;
  even?: GroupEntryPart;
  empty?: GroupEntryPart;
  link?: GroupEntryPart;
  visited?: GroupEntryPart;
  target?: GroupEntryPart;
  placeholderShown?: GroupEntryPart;
  required?: GroupEntryPart;
  optional?: GroupEntryPart;
  autofill?: GroupEntryPart;
  hover?: GroupEntryPart;
  focus?: GroupEntryPart;
  focusVisible?: GroupEntryPart;
  focusWithin?: GroupEntryPart;
  active?: GroupEntryPart;
  current?: GroupEntryPart;
  checked?: GroupEntryPart;
  indeterminate?: GroupEntryPart;
  selected?: GroupEntryPart;
  expanded?: GroupEntryPart;
  open?: GroupEntryPart;
  pressed?: GroupEntryPart;
  invalid?: GroupEntryPart;
  userInvalid?: GroupEntryPart;
  readOnly?: GroupEntryPart;
  disabled?: GroupEntryPart;
  [k: string]: GroupEntryPart | undefined;
};
/**
 * a state's block
 * a state's block (keys: css, apply, vars, use, when, states, at)
 */
export type GroupEntryPart = {
  css?: Declarations;
  apply?: string;
  vars?: Vars;
  use?: Use;
  when?: readonly WhenEntryPartState[];
  states?: StatesPart;
  at?: AtPart;
};
/**
 * a when entry
 * a when entry (keys: if, css, apply, vars, use, when)
 */
export type WhenEntryPartState = {
  /** write the condition (if: { state: "hover" }) */
  if: Condition;
  css?: Declarations;
  apply?: string;
  vars?: Vars;
  use?: Use;
  when?: readonly WhenEntryPartState[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * breakpoint → content
 * an at group
 */
export type AtPart = {
  [k: string]: AtEntryPart;
};
/**
 * a breakpoint's block
 * a breakpoint's block (keys: css, apply, vars, when, states, at)
 */
export type AtEntryPart = {
  css?: Declarations;
  apply?: string;
  vars?: Vars;
  when?: readonly WhenEntryPartState[];
  states?: StatesPart;
  at?: AtPart;
  /** use sits under a state, not directly under a breakpoint; put the mixin on the part, or under a state (at: { md: { states: { hover: { use: [...] } } } }) */
  readonly use?: never;
};
/**
 * part → content
 * parts of an axis value
 */
export type AxisParts = {
  [k: string]: AxisPartBlock;
};
/**
 * a part's block
 * a part's block (keys: css, apply, vars, use, when, states, at, sets)
 */
export type AxisPartBlock = {
  css?: Declarations;
  apply?: string;
  vars?: Vars;
  use?: Use;
  when?: readonly WhenEntryPart[];
  states?: StatesPart;
  at?: AtPart;
  sets?: Sets;
};
/**
 * the parts
 * parts
 */
export type Parts = {
  [k: string]: Part;
};
/**
 * a part
 * a part (keys: use, css, apply, vars, sets, element, when, pseudo, instance, states, at, container)
 */
export type Part = {
  use?: Use;
  css?: Declarations;
  apply?: string;
  vars?: Vars;
  sets?: Sets;
  element?: Element;
  when?: readonly WhenEntryPart[];
  pseudo?: Pseudo;
  instance?: string;
  states?: StatesPart;
  at?: AtPart;
  container?: PartContainer;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** a tag name ("button") or { import, export, component? } */
export type Element = string | {
  import: string;
  export: string;
  component?: string;
};
/** a container name, or true */
export type PartContainer = string | true;
/**
 * globals
 * globals (keys: reset, themeSurface, reducedMotion, elements)
 */
export type Globals = {
  reset?: boolean | "reset" | "normalize" | "preflight";
  themeSurface?: {
    /** write the text colour (color: ref("colors.text")) */
    color: CssValue;
    /** write the background (background: ref("colors.surface")) */
    background: CssValue;
  };
  reducedMotion?: boolean | "scoped";
  elements?: {
    [k: string]: GlobalElementOrAxes;
  };
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** a global element: { css?, use?, when?, … } or one with name and axes */
export type GlobalElementOrAxes = GlobalElementAxes | GlobalElement & { axes?: never };
/**
 * a global element
 * a global element (keys: name, axes, css, apply, use, when, pseudo, states, at)
 */
export type GlobalElementAxes = {
  /** add name (name: "link"); the axes are written as its attributes */
  name: string;
  axes: AxesElement;
  css?: Declarations;
  apply?: string;
  use?: Use;
  pseudo?: PseudoGlobal;
  states?: StatesElementAxes;
  at?: AtElementAxes;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  when?: readonly WhenEntryGlobalElement[];
};
/** axes */
export type AxesElement = {
  [k: string]: AxisElement;
};
/** an axis: a list of values (["solid", "soft"]), [true], { values, default?, part?, responsive? } or a value map */
export type AxisElement = AxisValues | AxisLongElement | AxisValueMapElement & { values?: never };
/**
 * an axis
 * an axis (keys: values, default, responsive)
 */
export type AxisLongElement = {
  values: AxisValuesList;
  default?: string | number | true;
  responsive?: AxisResponsive;
  /** a global element has no parts, so its axis has no carrier; remove it; the axis is carried by the element itself */
  readonly part?: never;
};
/**
 * an axis value map
 * an axis value map (settings: $default, $responsive; every other key is a value)
 */
export type AxisValueMapElement = {
  $default?: AxisDefault;
  $responsive?: AxisResponsive;
  /** an on/off axis has no false key: off is the default; write { true: { … } } alone; the off look is the part's own declaration */
  readonly false?: never;
  /** a global element has no parts, so its axis has no carrier; remove it; the axis is carried by the element itself */
  readonly $part?: never;
  [k: string]: AxisMapValueElement | AxisDefault | AxisResponsive | undefined;
};
/** an axis value's content */
export type AxisMapValueElement = AxisValueElement;
/**
 * an axis value
 * an axis value (keys: css, apply, use, when, states, at)
 */
export type AxisValueElement = {
  css?: Declarations;
  apply?: string;
  use?: Use;
  when?: readonly WhenEntryGlobalElement[];
  states?: StatesElementAxes;
  at?: AtElementAxes;
};
/**
 * a when entry
 * a when entry (keys: if, css, apply, use, when)
 */
export type WhenEntryGlobalElement = {
  /** write the condition (if: { state: "hover" }) */
  if: ConditionGlobal;
  css?: Declarations;
  apply?: string;
  use?: Use;
  when?: readonly WhenEntryGlobalElement[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * a condition
 * a condition (keys: state, aria, axis, mode, at, container, data, env, has)
 */
export type ConditionGlobal = {
  state?: StateCondition;
  aria?: AriaCondition;
  axis?: AxisCondition;
  mode?: ModeCondition;
  at?: string | {
    only: string;
    min?: never;
  } | {
    min: string;
    max: string;
    only?: never;
  } | {
    /** write { max: "md" }, { only: "md" } or { min, max } */
    max: string;
    only?: never;
    min?: never;
  };
  container?: {
    [k: string]: string | {
      only: string;
      min?: never;
    } | {
      min: string;
      max: string;
      only?: never;
    } | {
      /** write { max: "md" }, { only: "md" } or { min, max } */
      max: string;
      only?: never;
      min?: never;
    };
  };
  data?: DataCondition;
  env?: EnvCondition;
  has?: {
    part?: string;
    state?: StateCondition;
    aria?: AriaCondition;
    axis?: AxisCondition;
    /** has and within read state, aria and axis; declare an alias for the data attribute in states (open: [{ data: { state: "open" } }]) and read it with state */
    readonly data?: never;
  };
  /** a condition has no NOT or OR; for any of several states write state: { any: [...] }; for a reusable set or a negation, declare an alias in states (busy: [{ aria: "busy" }, { data: "loading" }]) */
  readonly not?: never;
  /** a condition has no NOT or OR; for any of several states write state: { any: [...] }; for a reusable set or a negation, declare an alias in states (busy: [{ aria: "busy" }, { data: "loading" }]) */
  readonly or?: never;
  /** a condition has no NOT or OR; for any of several states write state: { any: [...] }; for a reusable set or a negation, declare an alias in states (busy: [{ aria: "busy" }, { data: "loading" }]) */
  readonly any?: never;
  /** within reads a part of a component; a global element has no part; condition on the element itself (state, aria, mode, …), read a descendant with has: { part: … }, or style a component's part */
  readonly within?: never;
};
/**
 * state → content
 * a states group
 */
export type StatesElementAxes = {
  first?: GroupEntryElementAxes;
  last?: GroupEntryElementAxes;
  only?: GroupEntryElementAxes;
  odd?: GroupEntryElementAxes;
  even?: GroupEntryElementAxes;
  empty?: GroupEntryElementAxes;
  link?: GroupEntryElementAxes;
  visited?: GroupEntryElementAxes;
  target?: GroupEntryElementAxes;
  placeholderShown?: GroupEntryElementAxes;
  required?: GroupEntryElementAxes;
  optional?: GroupEntryElementAxes;
  autofill?: GroupEntryElementAxes;
  hover?: GroupEntryElementAxes;
  focus?: GroupEntryElementAxes;
  focusVisible?: GroupEntryElementAxes;
  focusWithin?: GroupEntryElementAxes;
  active?: GroupEntryElementAxes;
  current?: GroupEntryElementAxes;
  checked?: GroupEntryElementAxes;
  indeterminate?: GroupEntryElementAxes;
  selected?: GroupEntryElementAxes;
  expanded?: GroupEntryElementAxes;
  open?: GroupEntryElementAxes;
  pressed?: GroupEntryElementAxes;
  invalid?: GroupEntryElementAxes;
  userInvalid?: GroupEntryElementAxes;
  readOnly?: GroupEntryElementAxes;
  disabled?: GroupEntryElementAxes;
  [k: string]: GroupEntryElementAxes | undefined;
};
/**
 * a state's block
 * a state's block (keys: css, apply, use, when, states, at)
 */
export type GroupEntryElementAxes = {
  css?: Declarations;
  apply?: string;
  use?: Use;
  when?: readonly WhenEntryGlobalElement[];
  states?: StatesElementAxes;
  at?: AtElementAxes;
};
/**
 * breakpoint → content
 * an at group
 */
export type AtElementAxes = {
  [k: string]: AtEntryElementAxes;
};
/**
 * a breakpoint's block
 * a breakpoint's block (keys: css, apply, when, states, at)
 */
export type AtEntryElementAxes = {
  css?: Declarations;
  apply?: string;
  when?: readonly WhenEntryGlobalElement[];
  states?: StatesElementAxes;
  at?: AtElementAxes;
  /** use sits under a state, not directly under a breakpoint; put the mixin on the part, or under a state (at: { md: { states: { hover: { use: [...] } } } }) */
  readonly use?: never;
};
/**
 * pseudo-element → block
 * a pseudo group
 */
export type PseudoGlobal = {
  before?: PseudoBlockGlobal;
  after?: PseudoBlockGlobal;
  placeholder?: PseudoBlockGlobal;
  selection?: PseudoBlockGlobal;
  marker?: PseudoBlockGlobal;
  backdrop?: PseudoBlockGlobal;
  "file-selector-button"?: PseudoBlockGlobal;
  "first-line"?: PseudoBlockGlobal;
  "first-letter"?: PseudoBlockGlobal;
};
/**
 * a pseudo block
 * a pseudo block (keys: css, when)
 */
export type PseudoBlockGlobal = {
  css?: Declarations;
  apply?: string;
  when?: readonly WhenEntryGlobalPseudo[];
};
/**
 * a when entry
 * a when entry (keys: if, css, apply, when)
 */
export type WhenEntryGlobalPseudo = {
  /** write the condition (if: { state: "hover" }) */
  if: ConditionGlobal;
  css?: Declarations;
  apply?: string;
  when?: readonly WhenEntryGlobalPseudo[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * a global element
 * a global element (keys: name, css, apply, use, when, pseudo, states, at; axes with a name)
 */
export type GlobalElement = {
  name?: string;
  css?: Declarations;
  apply?: string;
  use?: Use;
  pseudo?: PseudoGlobalNoAxis;
  states?: StatesElement;
  at?: AtElement;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  when?: readonly WhenEntryGlobalNoAxisElement[];
};
/**
 * pseudo-element → block
 * a pseudo group
 */
export type PseudoGlobalNoAxis = {
  before?: PseudoBlockGlobalNoAxis;
  after?: PseudoBlockGlobalNoAxis;
  placeholder?: PseudoBlockGlobalNoAxis;
  selection?: PseudoBlockGlobalNoAxis;
  marker?: PseudoBlockGlobalNoAxis;
  backdrop?: PseudoBlockGlobalNoAxis;
  "file-selector-button"?: PseudoBlockGlobalNoAxis;
  "first-line"?: PseudoBlockGlobalNoAxis;
  "first-letter"?: PseudoBlockGlobalNoAxis;
};
/**
 * a pseudo block
 * a pseudo block (keys: css, when)
 */
export type PseudoBlockGlobalNoAxis = {
  css?: Declarations;
  apply?: string;
  when?: readonly WhenEntryGlobalNoAxisPseudo[];
};
/**
 * a when entry
 * a when entry (keys: if, css, apply, when)
 */
export type WhenEntryGlobalNoAxisPseudo = {
  /** write the condition (if: { state: "hover" }) */
  if: ConditionGlobalNoAxis;
  css?: Declarations;
  apply?: string;
  when?: readonly WhenEntryGlobalNoAxisPseudo[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * a condition
 * a condition (keys: state, aria, mode, at, container, data, env, has)
 */
export type ConditionGlobalNoAxis = {
  state?: StateCondition;
  aria?: AriaCondition;
  mode?: ModeCondition;
  at?: string | {
    only: string;
    min?: never;
  } | {
    min: string;
    max: string;
    only?: never;
  } | {
    /** write { max: "md" }, { only: "md" } or { min, max } */
    max: string;
    only?: never;
    min?: never;
  };
  container?: {
    [k: string]: string | {
      only: string;
      min?: never;
    } | {
      min: string;
      max: string;
      only?: never;
    } | {
      /** write { max: "md" }, { only: "md" } or { min, max } */
      max: string;
      only?: never;
      min?: never;
    };
  };
  data?: DataCondition;
  env?: EnvCondition;
  has?: {
    part?: string;
    state?: StateCondition;
    aria?: AriaCondition;
    axis?: AxisCondition;
    /** has and within read state, aria and axis; declare an alias for the data attribute in states (open: [{ data: { state: "open" } }]) and read it with state */
    readonly data?: never;
  };
  /** a condition has no NOT or OR; for any of several states write state: { any: [...] }; for a reusable set or a negation, declare an alias in states (busy: [{ aria: "busy" }, { data: "loading" }]) */
  readonly not?: never;
  /** a condition has no NOT or OR; for any of several states write state: { any: [...] }; for a reusable set or a negation, declare an alias in states (busy: [{ aria: "busy" }, { data: "loading" }]) */
  readonly or?: never;
  /** a condition has no NOT or OR; for any of several states write state: { any: [...] }; for a reusable set or a negation, declare an alias in states (busy: [{ aria: "busy" }, { data: "loading" }]) */
  readonly any?: never;
  /** an element's axis needs its name and axes; add name and axes (name: "link", axes: { kind: ["default", "subtle"] }) */
  readonly axis?: never;
  /** within reads a part of a component; a global element has no part; condition on the element itself (state, aria, mode, …), read a descendant with has: { part: … }, or style a component's part */
  readonly within?: never;
};
/**
 * state → content
 * a states group
 */
export type StatesElement = {
  first?: GroupEntryElement;
  last?: GroupEntryElement;
  only?: GroupEntryElement;
  odd?: GroupEntryElement;
  even?: GroupEntryElement;
  empty?: GroupEntryElement;
  link?: GroupEntryElement;
  visited?: GroupEntryElement;
  target?: GroupEntryElement;
  placeholderShown?: GroupEntryElement;
  required?: GroupEntryElement;
  optional?: GroupEntryElement;
  autofill?: GroupEntryElement;
  hover?: GroupEntryElement;
  focus?: GroupEntryElement;
  focusVisible?: GroupEntryElement;
  focusWithin?: GroupEntryElement;
  active?: GroupEntryElement;
  current?: GroupEntryElement;
  checked?: GroupEntryElement;
  indeterminate?: GroupEntryElement;
  selected?: GroupEntryElement;
  expanded?: GroupEntryElement;
  open?: GroupEntryElement;
  pressed?: GroupEntryElement;
  invalid?: GroupEntryElement;
  userInvalid?: GroupEntryElement;
  readOnly?: GroupEntryElement;
  disabled?: GroupEntryElement;
  [k: string]: GroupEntryElement | undefined;
};
/**
 * a state's block
 * a state's block (keys: css, apply, use, when, states, at)
 */
export type GroupEntryElement = {
  css?: Declarations;
  apply?: string;
  use?: Use;
  when?: readonly WhenEntryGlobalNoAxisElement[];
  states?: StatesElement;
  at?: AtElement;
};
/**
 * a when entry
 * a when entry (keys: if, css, apply, use, when)
 */
export type WhenEntryGlobalNoAxisElement = {
  /** write the condition (if: { state: "hover" }) */
  if: ConditionGlobalNoAxis;
  css?: Declarations;
  apply?: string;
  use?: Use;
  when?: readonly WhenEntryGlobalNoAxisElement[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * breakpoint → content
 * an at group
 */
export type AtElement = {
  [k: string]: AtEntryElement;
};
/**
 * a breakpoint's block
 * a breakpoint's block (keys: css, apply, when, states, at)
 */
export type AtEntryElement = {
  css?: Declarations;
  apply?: string;
  when?: readonly WhenEntryGlobalNoAxisElement[];
  states?: StatesElement;
  at?: AtElement;
  /** use sits under a state, not directly under a breakpoint; put the mixin on the part, or under a state (at: { md: { states: { hover: { use: [...] } } } }) */
  readonly use?: never;
};
/** true or { <family>?, mixins?, keep? } */
export type Utilities = true | {
  spacing?: true | null | UtilityFamily;
  colors?: true | null | UtilityFamily;
  radii?: true | null | UtilityFamily;
  typography?: true | null | UtilityFamily;
  borders?: true | null | UtilityFamily;
  shadows?: true | null | UtilityFamily;
  filters?: true | null | UtilityFamily;
  opacity?: true | null | UtilityFamily;
  motion?: true | null | UtilityFamily;
  sizing?: true | null | UtilityFamily;
  layout?: true | null | UtilityFamily;
  interaction?: true | null | UtilityFamily;
  scroll?: true | null | UtilityFamily;
  borderColors?: true | null | UtilityFamily;
  mixins?: readonly string[];
  keep?: readonly string[];
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  /** 0.1's families is include; write include inside the family (colors: { include: [...] }) */
  readonly families?: never;
  /** content (globs) is the build config's; write it in refract.config: utilities.content */
  readonly content?: never;
};
/**
 * a utility family
 * a family (keys: states, env, at, containers, modes, include, exclude)
 */
export type UtilityFamily = {
  states?: readonly string[];
  env?: readonly ("reduced-motion" | "forced-colors" | "more-contrast" | "print" | "rtl" | "ltr")[];
  at?: true | readonly string[];
  containers?: true | readonly string[];
  modes?: readonly string[];
  include?: readonly string[] | {
    properties?: readonly string[];
    tokens?: readonly string[] | {
      [k: string]: readonly string[];
    };
  };
  exclude?: readonly string[];
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/**
 * a raw theme
 * the top level
 */
export type RawThemePartial = {
  $schema?: string;
  /** add format: 2 (refract check --fix adds it to a 0.2 theme; refract migrate rewrites a 0.1 theme) */
  format: 2;
  extends: string | {
    format?: 2;
    /** 0.1's extends: { prefix } is external: { prefix } in 0.2; write external: { prefix: "<v>" }; extends names a parent theme (refract migrate rewrites both) */
    readonly prefix?: never;
    [k: string]: null | unknown | 2 | undefined;
  };
  external?: {
    prefix?: string;
  };
  brands?: BrandsPartial;
  modes?: {
    /** 0.1's nesting is gone: modes nest in any order and depth; remove nesting (refract migrate removes it) */
    readonly nesting?: never;
    [k: string]: null | ModeEntryPartial | undefined;
  };
  states?: {
    first?: null | StateExtensionPartial;
    last?: null | StateExtensionPartial;
    only?: null | StateExtensionPartial;
    odd?: null | StateExtensionPartial;
    even?: null | StateExtensionPartial;
    empty?: null | StateExtensionPartial;
    link?: null | StateExtensionPartial;
    visited?: null | StateExtensionPartial;
    target?: null | StateExtensionPartial;
    placeholderShown?: null | StateExtensionPartial;
    required?: null | StateExtensionPartial;
    optional?: null | StateExtensionPartial;
    autofill?: null | StateExtensionPartial;
    hover?: null | StateExtensionPartial;
    focus?: null | StateExtensionPartial;
    focusVisible?: null | StateExtensionPartial;
    focusWithin?: null | StateExtensionPartial;
    active?: null | StateExtensionPartial;
    current?: null | StateExtensionPartial;
    checked?: null | StateExtensionPartial;
    indeterminate?: null | StateExtensionPartial;
    selected?: null | StateExtensionPartial;
    expanded?: null | StateExtensionPartial;
    open?: null | StateExtensionPartial;
    pressed?: null | StateExtensionPartial;
    invalid?: null | StateExtensionPartial;
    userInvalid?: null | StateExtensionPartial;
    readOnly?: null | StateExtensionPartial;
    disabled?: null | StateExtensionPartial;
    /** A child named one or two edits from a grammar key warns: first, empty, visited, target, placeholderShown, required, optional, autofill, hover, focus, focusVisible, focusWithin, active, current, checked, indeterminate, selected, expanded, pressed, invalid, userInvalid, readOnly, disabled. */
    /** A child that is one of these with two neighbouring characters swapped warns: last, only, even, link, open. */
    [k: string]: null | StateAliasPartial | StateExtensionPartial | undefined;
  };
  presets?: PresetsPartial;
  breakpoints?: BreakpointsPartial;
  containers?: ContainersPartial;
  rootSize?: number;
  queryUnit?: "px" | "em" | "rem";
  colors?: ColorsDomainPartial;
  typography?: TypographyDomainPartial;
  layout?: LayoutDomainPartial;
  borders?: BordersDomainPartial;
  effects?: EffectsDomainPartial;
  animation?: AnimationDomainPartial;
  components?: ComponentsPartial;
  globals?: GlobalsPartial;
  utilities?: UtilitiesOrNull;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  /** prefix is a key of refract.config.ts, not of the theme; move it to refract.config.ts: prefix: "ds" (the prefix of tokens from outside the theme is external: { prefix }) */
  readonly prefix?: never;
  /** out is a key of refract.config.ts, not of the theme; move it to refract.config.ts */
  readonly out?: never;
  /** themes is a key of refract.config.ts, not of the theme; move it to refract.config.ts */
  readonly themes?: never;
  /** adapters is a key of refract.config.ts, not of the theme; move it to refract.config.ts */
  readonly adapters?: never;
};
export type RawThemePartialInput = {
  $schema?: string;
  /** add format: 2 (refract check --fix adds it to a 0.2 theme; refract migrate rewrites a 0.1 theme) */
  format?: 2;
  extends: string | {
    format?: 2;
    /** 0.1's extends: { prefix } is external: { prefix } in 0.2; write external: { prefix: "<v>" }; extends names a parent theme (refract migrate rewrites both) */
    readonly prefix?: never;
    [k: string]: null | unknown | 2 | undefined;
  };
  external?: {
    prefix?: string;
  };
  brands?: BrandsPartial;
  modes?: {
    /** 0.1's nesting is gone: modes nest in any order and depth; remove nesting (refract migrate removes it) */
    readonly nesting?: never;
    [k: string]: null | ModeEntryPartial | undefined;
  };
  states?: {
    first?: null | StateExtensionPartial;
    last?: null | StateExtensionPartial;
    only?: null | StateExtensionPartial;
    odd?: null | StateExtensionPartial;
    even?: null | StateExtensionPartial;
    empty?: null | StateExtensionPartial;
    link?: null | StateExtensionPartial;
    visited?: null | StateExtensionPartial;
    target?: null | StateExtensionPartial;
    placeholderShown?: null | StateExtensionPartial;
    required?: null | StateExtensionPartial;
    optional?: null | StateExtensionPartial;
    autofill?: null | StateExtensionPartial;
    hover?: null | StateExtensionPartial;
    focus?: null | StateExtensionPartial;
    focusVisible?: null | StateExtensionPartial;
    focusWithin?: null | StateExtensionPartial;
    active?: null | StateExtensionPartial;
    current?: null | StateExtensionPartial;
    checked?: null | StateExtensionPartial;
    indeterminate?: null | StateExtensionPartial;
    selected?: null | StateExtensionPartial;
    expanded?: null | StateExtensionPartial;
    open?: null | StateExtensionPartial;
    pressed?: null | StateExtensionPartial;
    invalid?: null | StateExtensionPartial;
    userInvalid?: null | StateExtensionPartial;
    readOnly?: null | StateExtensionPartial;
    disabled?: null | StateExtensionPartial;
    /** A child named one or two edits from a grammar key warns: first, empty, visited, target, placeholderShown, required, optional, autofill, hover, focus, focusVisible, focusWithin, active, current, checked, indeterminate, selected, expanded, pressed, invalid, userInvalid, readOnly, disabled. */
    /** A child that is one of these with two neighbouring characters swapped warns: last, only, even, link, open. */
    [k: string]: null | StateAliasPartial | StateExtensionPartial | undefined;
  };
  presets?: PresetsPartial;
  breakpoints?: BreakpointsPartial;
  containers?: ContainersPartial;
  rootSize?: number;
  queryUnit?: "px" | "em" | "rem";
  colors?: ColorsDomainPartial;
  typography?: TypographyDomainPartial;
  layout?: LayoutDomainPartial;
  borders?: BordersDomainPartial;
  effects?: EffectsDomainPartial;
  animation?: AnimationDomainPartial;
  components?: ComponentsPartial;
  globals?: GlobalsPartial;
  utilities?: UtilitiesOrNull;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  /** prefix is a key of refract.config.ts, not of the theme; move it to refract.config.ts: prefix: "ds" (the prefix of tokens from outside the theme is external: { prefix }) */
  readonly prefix?: never;
  /** out is a key of refract.config.ts, not of the theme; move it to refract.config.ts */
  readonly out?: never;
  /** themes is a key of refract.config.ts, not of the theme; move it to refract.config.ts */
  readonly themes?: never;
  /** adapters is a key of refract.config.ts, not of the theme; move it to refract.config.ts */
  readonly adapters?: never;
};
/**
 * brands (name → brand)
 * brands
 */
export type BrandsPartial = {
  /** "default" is the parent's value; name the brand (default is the parent's value: name the brand) */
  readonly default?: never;
  [k: string]: null | Brand | undefined;
};
/** a values list (["light", "dark"]) or { values, default?, bind?, scheme?, pad?, flip? } */
export type ModeEntryPartial = readonly (string | true)[] | {
  values?: readonly (string | true)[];
  default?: string;
  bind?: {
    [k: string]: null | string;
  } | false;
  scheme?: {
    [k: string]: null | "light" | "dark";
  };
  pad?: boolean;
  flip?: false;
};
/** a member list or { guard?, native?, members } */
export type StateExtensionPartial = readonly StateMemberPartial[] | {
  guard?: StateGuardPartial;
  native?: "outside";
  members?: readonly StateMemberPartial[];
  /** a core state keeps its own band and position: as places an alias; remove as, or declare an alias under another name with as */
  readonly as?: never;
} | {
  guard?: StateGuardPartial;
  members?: readonly StateMemberPartial[];
  /** a core state keeps its own band and position: as places an alias; remove as, or declare an alias under another name with as */
  readonly as?: never;
  native?: never;
};
/** a member ({ data: "loading" }) */
export type StateMemberPartial = {
  state?: "first" | "last" | "only" | "odd" | "even" | "empty" | "link" | "visited" | "target" | "placeholderShown" | "required" | "optional" | "autofill" | "hover" | "focus" | "focusVisible" | "focusWithin" | "active" | "current" | "checked" | "indeterminate" | "selected" | "expanded" | "open" | "pressed" | "invalid" | "userInvalid" | "readOnly" | "disabled" | (string & {});
  remove?: true;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly aria?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly data?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly class?: never;
} | {
  aria?: AriaConditionPartial;
  remove?: true;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly state?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly data?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly class?: never;
} | {
  data?: DataConditionPartial;
  remove?: true;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly state?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly aria?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly class?: never;
} | {
  class?: string;
  remove?: true;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly state?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly aria?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly data?: never;
} | Record<string, never>;
/** an aria attribute name, a list of them, or attribute → value ({ current: "page" }) */
export type AriaConditionPartial = string | readonly string[] | {
  checked?: string;
  selected?: string;
  expanded?: string;
  pressed?: string;
  readonly?: string;
  disabled?: string;
  required?: string;
  [k: string]: null | string | undefined;
};
/** a data attribute name, a list of them, or name → value ({ state: "open" }) */
export type DataConditionPartial = string | readonly string[] | {
  [k: string]: null | string;
};
/** a member ({ data: "loading" }) */
export type StateGuardPartial = {
  state?: "first" | "last" | "only" | "odd" | "even" | "empty" | "link" | "visited" | "target" | "placeholderShown" | "required" | "optional" | "autofill" | "hover" | "focus" | "focusVisible" | "focusWithin" | "active" | "current" | "checked" | "indeterminate" | "selected" | "expanded" | "open" | "pressed" | "invalid" | "userInvalid" | "readOnly" | "disabled" | (string & {});
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly aria?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly data?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly class?: never;
} | {
  aria?: AriaConditionPartial;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly state?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly data?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly class?: never;
} | {
  data?: DataConditionPartial;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly state?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly aria?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly class?: never;
} | {
  class?: string;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly state?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly aria?: never;
  /** a member holds one key: state, aria, data or class; write each as its own member (any of them holds), or one data object for several attributes ({ data: { state: "open", side: "top" } }) */
  readonly data?: never;
} | Record<string, never>;
/** a member list or { as?, guard?, members } */
export type StateAliasPartial = readonly StateMemberPartial[] | {
  as?: "first" | "last" | "only" | "odd" | "even" | "empty" | "link" | "visited" | "target" | "placeholderShown" | "required" | "optional" | "autofill" | "hover" | "focus" | "focusVisible" | "focusWithin" | "active" | "current" | "checked" | "indeterminate" | "selected" | "expanded" | "open" | "pressed" | "invalid" | "userInvalid" | "readOnly" | "disabled" | (string & {});
  guard?: StateGuardPartial;
  members?: readonly StateMemberPartial[];
  /** native limits a core state's own selector: an alias has none; write native on the core state you extend (hover: { guard, native: "outside", members }) */
  readonly native?: never;
};
/** presets (name → preset) */
export type PresetsPartial = {
  [k: string]: null | PresetObjectPartial;
};
/** a preset object */
export type PresetObjectPartial = PresetPartial;
/**
 * a preset
 * a preset (keys: name, version, library, states, attributes)
 */
export type PresetPartial = {
  name?: string;
  version?: string;
  library?: {
    [k: string]: null | string;
  };
  states?: {
    first?: null | StateExtensionPartial;
    last?: null | StateExtensionPartial;
    only?: null | StateExtensionPartial;
    odd?: null | StateExtensionPartial;
    even?: null | StateExtensionPartial;
    empty?: null | StateExtensionPartial;
    link?: null | StateExtensionPartial;
    visited?: null | StateExtensionPartial;
    target?: null | StateExtensionPartial;
    placeholderShown?: null | StateExtensionPartial;
    required?: null | StateExtensionPartial;
    optional?: null | StateExtensionPartial;
    autofill?: null | StateExtensionPartial;
    hover?: null | StateExtensionPartial;
    focus?: null | StateExtensionPartial;
    focusVisible?: null | StateExtensionPartial;
    focusWithin?: null | StateExtensionPartial;
    active?: null | StateExtensionPartial;
    current?: null | StateExtensionPartial;
    checked?: null | StateExtensionPartial;
    indeterminate?: null | StateExtensionPartial;
    selected?: null | StateExtensionPartial;
    expanded?: null | StateExtensionPartial;
    open?: null | StateExtensionPartial;
    pressed?: null | StateExtensionPartial;
    invalid?: null | StateExtensionPartial;
    userInvalid?: null | StateExtensionPartial;
    readOnly?: null | StateExtensionPartial;
    disabled?: null | StateExtensionPartial;
    /** A child named one or two edits from a grammar key warns: first, empty, visited, target, placeholderShown, required, optional, autofill, hover, focus, focusVisible, focusWithin, active, current, checked, indeterminate, selected, expanded, pressed, invalid, userInvalid, readOnly, disabled. */
    /** A child that is one of these with two neighbouring characters swapped warns: last, only, even, link, open. */
    [k: string]: null | StateAliasPartial | StateExtensionPartial | undefined;
  };
  attributes?: {
    [k: string]: null | readonly string[];
  };
};
/** true (Tailwind's set) or the widths (name → min-width) */
export type BreakpointsPartial = true | {
  [k: string]: null | number | string;
};
/**
 * containers
 * containers
 */
export type ContainersPartial = {
  $sizes?: {
    [k: string]: null | number | string;
  };
  [k: string]: null | ContainerEntryPartial | {
    [k: string]: null | number | string;
  } | undefined;
};
/**
 * a container
 * a container (keys: type, sizes)
 */
export type ContainerEntryPartial = {
  type?: "inline-size" | "size";
  sizes?: {
    [k: string]: null | number | string;
  };
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/**
 * the colors domain
 * colors
 */
export type ColorsDomainPartial = {
  mixins?: FoundationMixinGroupPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  [k: string]: null | ColorTokenPartial | FoundationMixinGroupPartial | string | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/**
 * mixins
 * a mixin group
 */
export type FoundationMixinGroupPartial = {
  [k: string]: null | FoundationMixinOrGroupPartial;
};
/** a mixin ({ css, use, when, … }) or a group of mixins */
export type FoundationMixinOrGroupPartial = FoundationMixinPartial | FoundationMixinGroupPartial & { css?: never; apply?: never; use?: never; when?: never; vars?: never; pseudo?: never; states?: never; at?: never; $description?: never; $extensions?: never };
/**
 * a mixin
 * a foundation mixin (keys: css, apply, use, when, pseudo, states, at)
 */
export type FoundationMixinPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  use?: UsePartial;
  when?: readonly WhenEntryNoAxisFoundationMixinInChild[];
  pseudo?: PseudoNoAxisPartial;
  states?: StatesFoundationMixinPartial;
  at?: AtFoundationMixinPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  /** a foundation mixin has no variables; put the variable on a component mixin, or write the value in css */
  readonly vars?: never;
};
/** css declarations */
export type DeclarationsPartial = {
  boxShadow?: CssListValuePartial;
  textShadow?: CssListValuePartial;
  backgroundImage?: CssListValuePartial;
  animation?: CssListValuePartial;
  transition?: CssListValuePartial;
  filter?: CssNoNumberValuePartial;
  backdropFilter?: CssNoNumberValuePartial;
  transform?: CssNoNumberValuePartial;
  [k: string]: null | CssValue | CssListValuePartial | CssNoNumberValuePartial | undefined;
};
/** a css value or a list of them */
export type CssListValuePartial = readonly CssValue[] | CssValue;
/** a css value but a number */
export type CssNoNumberValuePartial = string | CssReference & { join?: never; external?: never; var?: never; local?: never; literal?: never } | CssJoin & { ref?: never; external?: never; var?: never; local?: never; literal?: never } | External & { ref?: never; join?: never; var?: never; local?: never; literal?: never } | CssVar & { ref?: never; join?: never; external?: never; local?: never; literal?: never } | CssLocal & { ref?: never; join?: never; external?: never; var?: never; literal?: never } | Literal & { ref?: never; join?: never; external?: never; var?: never; local?: never };
/** a list of mixin paths */
export type UsePartial = readonly `${string}.mixins.${string}`[];
/** a when entry */
export type WhenEntryNoAxisFoundationMixinInChild = {
  if: ConditionNoAxis;
  remove: true;
} | WhenEntryNoAxisFoundationMixinPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, css, apply, use, when)
 */
export type WhenEntryNoAxisFoundationMixinPartial = {
  /** write the condition (if: { state: "hover" }) */
  if: ConditionNoAxis;
  css?: DeclarationsPartial;
  apply?: string;
  use?: UsePartial;
  when?: readonly WhenEntryNoAxisFoundationMixinInChild[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * pseudo-element → block
 * a pseudo group
 */
export type PseudoNoAxisPartial = {
  before?: PseudoBlockNoAxisPartial;
  after?: PseudoBlockNoAxisPartial;
  placeholder?: PseudoBlockNoAxisPartial;
  selection?: PseudoBlockNoAxisPartial;
  marker?: PseudoBlockNoAxisPartial;
  backdrop?: PseudoBlockNoAxisPartial;
  "file-selector-button"?: PseudoBlockNoAxisPartial;
  "first-line"?: PseudoBlockNoAxisPartial;
  "first-letter"?: PseudoBlockNoAxisPartial;
};
/**
 * a pseudo block
 * a pseudo block (keys: css, when)
 */
export type PseudoBlockNoAxisPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  when?: readonly WhenEntryNoAxisPseudoInChild[];
};
/** a when entry */
export type WhenEntryNoAxisPseudoInChild = {
  if: ConditionNoAxis;
  remove: true;
} | WhenEntryNoAxisPseudoPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, css, apply, when)
 */
export type WhenEntryNoAxisPseudoPartial = {
  /** write the condition (if: { state: "hover" }) */
  if: ConditionNoAxis;
  css?: DeclarationsPartial;
  apply?: string;
  when?: readonly WhenEntryNoAxisPseudoInChild[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * state → content
 * a states group
 */
export type StatesFoundationMixinPartial = {
  first?: GroupEntryFoundationMixinPartial;
  last?: GroupEntryFoundationMixinPartial;
  only?: GroupEntryFoundationMixinPartial;
  odd?: GroupEntryFoundationMixinPartial;
  even?: GroupEntryFoundationMixinPartial;
  empty?: GroupEntryFoundationMixinPartial;
  link?: GroupEntryFoundationMixinPartial;
  visited?: GroupEntryFoundationMixinPartial;
  target?: GroupEntryFoundationMixinPartial;
  placeholderShown?: GroupEntryFoundationMixinPartial;
  required?: GroupEntryFoundationMixinPartial;
  optional?: GroupEntryFoundationMixinPartial;
  autofill?: GroupEntryFoundationMixinPartial;
  hover?: GroupEntryFoundationMixinPartial;
  focus?: GroupEntryFoundationMixinPartial;
  focusVisible?: GroupEntryFoundationMixinPartial;
  focusWithin?: GroupEntryFoundationMixinPartial;
  active?: GroupEntryFoundationMixinPartial;
  current?: GroupEntryFoundationMixinPartial;
  checked?: GroupEntryFoundationMixinPartial;
  indeterminate?: GroupEntryFoundationMixinPartial;
  selected?: GroupEntryFoundationMixinPartial;
  expanded?: GroupEntryFoundationMixinPartial;
  open?: GroupEntryFoundationMixinPartial;
  pressed?: GroupEntryFoundationMixinPartial;
  invalid?: GroupEntryFoundationMixinPartial;
  userInvalid?: GroupEntryFoundationMixinPartial;
  readOnly?: GroupEntryFoundationMixinPartial;
  disabled?: GroupEntryFoundationMixinPartial;
  [k: string]: null | GroupEntryFoundationMixinPartial | undefined;
};
/**
 * a state's block
 * a state's block (keys: css, apply, use, when, states, at)
 */
export type GroupEntryFoundationMixinPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  use?: UsePartial;
  when?: readonly WhenEntryNoAxisFoundationMixinInChild[];
  states?: StatesFoundationMixinPartial;
  at?: AtFoundationMixinPartial;
};
/**
 * breakpoint → content
 * an at group
 */
export type AtFoundationMixinPartial = {
  [k: string]: null | AtEntryFoundationMixinPartial;
};
/**
 * a breakpoint's block
 * a breakpoint's block (keys: css, apply, when, states, at)
 */
export type AtEntryFoundationMixinPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  when?: readonly WhenEntryNoAxisFoundationMixinInChild[];
  states?: StatesFoundationMixinPartial;
  at?: AtFoundationMixinPartial;
  /** use sits under a state, not directly under a breakpoint; put the mixin on the part, or under a state (at: { md: { states: { hover: { use: [...] } } } }) */
  readonly use?: never;
};
/**
 * the typography domain
 * typography (keys: mixins, fontFamily, fontSize, fontWeight, lineHeight, letterSpacing, textTransform, fontFaces)
 */
export type TypographyDomainPartial = {
  mixins?: FoundationMixinGroupPartial;
  fontFamily?: FontFamilyTokenPartial;
  fontSize?: LengthTokenPartial;
  fontWeight?: FontWeightTokenPartial;
  lineHeight?: LineHeightTokenPartial;
  letterSpacing?: LetterSpacingTokenPartial;
  textTransform?: TextTransformTokenPartial;
  fontFaces?: {
    $description?: string;
    $extensions?: {
      [k: `${string}.${string}`]: unknown;
    };
    [k: string]: null | FamilyFaces | string | {
      [k: `${string}.${string}`]: unknown;
    } | undefined;
  };
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/**
 * the layout domain
 * layout (keys: mixins, spacing, gutters, sizes, aspectRatio, columns, stacks, grids, container)
 */
export type LayoutDomainPartial = {
  mixins?: FoundationMixinGroupPartial;
  spacing?: SpacingTokenPartial;
  gutters?: SpacingTokenPartial;
  sizes?: SpacingTokenPartial;
  aspectRatio?: RatioTokenPartial;
  columns?: ColumnsPartial;
  stacks?: StacksPartial;
  grids?: GridsPartial;
  container?: LayoutContainerPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** a column count (12) or { size, gap? } */
export type ColumnsPartial = number | {
  size?: number;
  gap?: ColumnsGapXYPartial | SettingGapPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/**
 * a gap
 * a gap (keys: x, y)
 */
export type ColumnsGapXYPartial = {
  x?: SettingGapPartial;
  y?: SettingGapPartial;
};
/** a token (ref("layout.gutters.sm")) or a length */
export type SettingGapPartial = string | number | CssValue;
/** stacks */
export type StacksPartial = {
  [k: string]: null | StackPartial;
};
/**
 * a stack
 * a stack (keys: direction, gap, align, justify, wrap, inline, when)
 */
export type StackPartial = {
  direction?: "row" | "column";
  gap?: SettingGapPartial;
  align?: string;
  justify?: string;
  wrap?: string;
  inline?: boolean;
  when?: readonly WhenEntryStackInChild[];
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** a when entry */
export type WhenEntryStackInChild = {
  if: StructureCondition;
  remove: true;
} | WhenEntryStackPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, direction, gap, align, justify, wrap, inline)
 */
export type WhenEntryStackPartial = {
  if: StructureCondition;
  direction?: "row" | "column";
  gap?: SettingGap;
  align?: string;
  justify?: string;
  wrap?: string;
  inline?: boolean;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** grids */
export type GridsPartial = {
  [k: string]: null | GridPartial;
};
/**
 * a grid
 * a grid (keys: templateColumns, templateRows, autoRows, autoColumns, justifyItems, alignItems, justifyContent, alignContent, gap, when)
 */
export type GridPartial = {
  templateColumns?: string;
  templateRows?: string;
  autoRows?: string;
  autoColumns?: string;
  justifyItems?: string;
  alignItems?: string;
  justifyContent?: string;
  alignContent?: string;
  gap?: SettingGapPartial;
  when?: readonly WhenEntryGridInChild[];
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** a when entry */
export type WhenEntryGridInChild = {
  if: StructureCondition;
  remove: true;
} | WhenEntryGridPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, templateColumns, templateRows, autoRows, autoColumns, justifyItems, alignItems, justifyContent, alignContent, gap)
 */
export type WhenEntryGridPartial = {
  if: StructureCondition;
  templateColumns?: string;
  templateRows?: string;
  autoRows?: string;
  autoColumns?: string;
  justifyItems?: string;
  alignItems?: string;
  justifyContent?: string;
  alignContent?: string;
  gap?: SettingGap;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * the container
 * container (keys: base, inset, maxWidth, direction, align, justify, when, and variants by name)
 */
export type LayoutContainerPartial = {
  base?: "fixed" | "fluid";
  inset?: SettingInsetPartial;
  maxWidth?: CssValue;
  direction?: "row" | "column";
  align?: string;
  justify?: string;
  when?: readonly WhenEntryContainerInChild[];
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  /** A child named one or two edits from a grammar key warns: inset, maxWidth, direction, align, justify. */
  [k: string]: null | LayoutContainerVariantPartial | "fixed" | "fluid" | SettingInsetPartial | CssValue | "row" | "column" | string | readonly WhenEntryContainerInChild[] | {
    [k: `${string}.${string}`]: unknown;
  } | undefined;
};
/** a token (ref("layout.gutters.sm")) or a length */
export type SettingInsetPartial = string | number | CssValue;
/** a when entry */
export type WhenEntryContainerInChild = {
  if: StructureCondition;
  remove: true;
} | WhenEntryContainerPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, inset, maxWidth, direction, align, justify)
 */
export type WhenEntryContainerPartial = {
  if: StructureCondition;
  inset?: SettingInset;
  maxWidth?: CssValue;
  direction?: "row" | "column";
  align?: string;
  justify?: string;
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * a container variant
 * a container variant (keys: base, inset, maxWidth, direction, align, justify)
 */
export type LayoutContainerVariantPartial = {
  base?: "fixed" | "fluid";
  inset?: SettingInsetPartial;
  maxWidth?: CssValue;
  direction?: "row" | "column";
  align?: string;
  justify?: string;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/**
 * the borders domain
 * borders (keys: mixins, width, radius, offset, style)
 */
export type BordersDomainPartial = {
  mixins?: FoundationMixinGroupPartial;
  width?: SpacingTokenPartial;
  radius?: SpacingTokenPartial;
  offset?: SpacingTokenPartial;
  style?: StrokeStyleTokenPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/**
 * the effects domain
 * effects (keys: mixins, shadow, gradient, blur, opacity, zIndex)
 */
export type EffectsDomainPartial = {
  mixins?: FoundationMixinGroupPartial;
  shadow?: ShadowTokenPartial;
  gradient?: GradientTokenPartial;
  blur?: SpacingTokenPartial;
  opacity?: OpacityTokenPartial;
  zIndex?: IntegerTokenPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/**
 * the animation domain
 * animation (keys: mixins, duration, delay, easing, keyframes, animations, transitions)
 */
export type AnimationDomainPartial = {
  mixins?: FoundationMixinGroupPartial;
  duration?: TimeTokenPartial;
  delay?: TimeTokenPartial;
  easing?: EasingTokenPartial;
  keyframes?: KeyframesTokenPartial;
  animations?: AnimationTokenPartial;
  transitions?: TransitionTokenPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/**
 * the components
 * components
 */
export type ComponentsPartial = {
  mixins?: ComponentMixinGroupPartial;
  [k: string]: null | ComponentPartial | ComponentMixinGroupPartial | undefined;
};
/**
 * mixins
 * a mixin group
 */
export type ComponentMixinGroupPartial = {
  [k: string]: null | ComponentMixinOrGroupPartial;
};
/** a mixin ({ css, use, when, … }) or a group of mixins */
export type ComponentMixinOrGroupPartial = ComponentMixinPartial | ComponentMixinGroupPartial & { css?: never; apply?: never; use?: never; when?: never; vars?: never; pseudo?: never; states?: never; at?: never; $description?: never; $extensions?: never };
/**
 * a mixin
 * a component mixin (keys: css, apply, vars, use, when, pseudo, states, at)
 */
export type ComponentMixinPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  vars?: VarsPartial;
  use?: UsePartial;
  when?: readonly WhenEntryComponentMixinInChild[];
  pseudo?: PseudoPartial;
  states?: StatesComponentMixinPartial;
  at?: AtComponentMixinPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
};
/** variables */
export type VarsPartial = {
  [k: string]: null | CssValue;
};
/** a when entry */
export type WhenEntryComponentMixinInChild = {
  if: Condition;
  remove: true;
} | WhenEntryComponentMixinPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, css, apply, vars, use, when)
 */
export type WhenEntryComponentMixinPartial = {
  /** write the condition (if: { state: "hover" }) */
  if: Condition;
  css?: DeclarationsPartial;
  apply?: string;
  vars?: VarsPartial;
  use?: UsePartial;
  when?: readonly WhenEntryComponentMixinInChild[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * pseudo-element → block
 * a pseudo group
 */
export type PseudoPartial = {
  before?: PseudoBlockPartial;
  after?: PseudoBlockPartial;
  placeholder?: PseudoBlockPartial;
  selection?: PseudoBlockPartial;
  marker?: PseudoBlockPartial;
  backdrop?: PseudoBlockPartial;
  "file-selector-button"?: PseudoBlockPartial;
  "first-line"?: PseudoBlockPartial;
  "first-letter"?: PseudoBlockPartial;
};
/**
 * a pseudo block
 * a pseudo block (keys: css, when)
 */
export type PseudoBlockPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  when?: readonly WhenEntryPseudoInChild[];
};
/** a when entry */
export type WhenEntryPseudoInChild = {
  if: Condition;
  remove: true;
} | WhenEntryPseudoPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, css, apply, when)
 */
export type WhenEntryPseudoPartial = {
  /** write the condition (if: { state: "hover" }) */
  if: Condition;
  css?: DeclarationsPartial;
  apply?: string;
  when?: readonly WhenEntryPseudoInChild[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * state → content
 * a states group
 */
export type StatesComponentMixinPartial = {
  first?: GroupEntryComponentMixinPartial;
  last?: GroupEntryComponentMixinPartial;
  only?: GroupEntryComponentMixinPartial;
  odd?: GroupEntryComponentMixinPartial;
  even?: GroupEntryComponentMixinPartial;
  empty?: GroupEntryComponentMixinPartial;
  link?: GroupEntryComponentMixinPartial;
  visited?: GroupEntryComponentMixinPartial;
  target?: GroupEntryComponentMixinPartial;
  placeholderShown?: GroupEntryComponentMixinPartial;
  required?: GroupEntryComponentMixinPartial;
  optional?: GroupEntryComponentMixinPartial;
  autofill?: GroupEntryComponentMixinPartial;
  hover?: GroupEntryComponentMixinPartial;
  focus?: GroupEntryComponentMixinPartial;
  focusVisible?: GroupEntryComponentMixinPartial;
  focusWithin?: GroupEntryComponentMixinPartial;
  active?: GroupEntryComponentMixinPartial;
  current?: GroupEntryComponentMixinPartial;
  checked?: GroupEntryComponentMixinPartial;
  indeterminate?: GroupEntryComponentMixinPartial;
  selected?: GroupEntryComponentMixinPartial;
  expanded?: GroupEntryComponentMixinPartial;
  open?: GroupEntryComponentMixinPartial;
  pressed?: GroupEntryComponentMixinPartial;
  invalid?: GroupEntryComponentMixinPartial;
  userInvalid?: GroupEntryComponentMixinPartial;
  readOnly?: GroupEntryComponentMixinPartial;
  disabled?: GroupEntryComponentMixinPartial;
  [k: string]: null | GroupEntryComponentMixinPartial | undefined;
};
/**
 * a state's block
 * a state's block (keys: css, apply, vars, use, when, states, at)
 */
export type GroupEntryComponentMixinPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  vars?: VarsPartial;
  use?: UsePartial;
  when?: readonly WhenEntryComponentMixinInChild[];
  states?: StatesComponentMixinPartial;
  at?: AtComponentMixinPartial;
};
/**
 * breakpoint → content
 * an at group
 */
export type AtComponentMixinPartial = {
  [k: string]: null | AtEntryComponentMixinPartial;
};
/**
 * a breakpoint's block
 * a breakpoint's block (keys: css, apply, vars, when, states, at)
 */
export type AtEntryComponentMixinPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  vars?: VarsPartial;
  when?: readonly WhenEntryComponentMixinInChild[];
  states?: StatesComponentMixinPartial;
  at?: AtComponentMixinPartial;
  /** use sits under a state, not directly under a breakpoint; put the mixin on the part, or under a state (at: { md: { states: { hover: { use: [...] } } } }) */
  readonly use?: never;
};
/** a component: { axes?, nests?, parts } or the one-part shorthand */
export type ComponentPartial = {
  axes?: AxesPartial;
  nests?: boolean;
  parts?: PartsPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  /** a component has no variants in 0.2: its alternatives are its axes; write them under axes (axes: { kind: ["solid", "soft"] }); refract migrate rewrites 0.1's variants */
  readonly variants?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly use?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly css?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly apply?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly vars?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly sets?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly element?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly when?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly pseudo?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly instance?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly states?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly at?: never;
  /** the one-part shorthand may not also have parts; move it under parts.root, or drop parts */
  readonly container?: never;
} | {
  axes?: AxesPartial;
  nests?: boolean;
  use?: UsePartial;
  css?: DeclarationsPartial;
  apply?: string;
  vars?: VarsPartial;
  sets?: SetsPartial;
  element?: ElementPartial;
  when?: readonly WhenEntryPartInChild[];
  pseudo?: PseudoPartial;
  instance?: string;
  states?: StatesPartPartial;
  at?: AtPartPartial;
  container?: PartContainerPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
  /** a component has no variants in 0.2: its alternatives are its axes; write them under axes (axes: { kind: ["solid", "soft"] }); refract migrate rewrites 0.1's variants */
  readonly variants?: never;
  parts?: never;
};
/** axes */
export type AxesPartial = {
  [k: string]: null | AxisPartial;
};
/** an axis: a list of values (["solid", "soft"]), [true], { values, default?, part?, responsive? } or a value map */
export type AxisPartial = AxisValuesPartial | AxisLongPartial | AxisValueMapPartial & { values?: never };
export type AxisValuesPartial = readonly (string | number | true)[];
/**
 * an axis
 * an axis (keys: values, default, part, responsive)
 */
export type AxisLongPartial = {
  values?: AxisValuesListPartial;
  default?: string | number | true;
  part?: AxisCarrierPartial;
  responsive?: AxisResponsivePartial;
};
/** a list of values */
export type AxisValuesListPartial = AxisValuesPartial;
/** a part name or a list of them */
export type AxisCarrierPartial = string | readonly string[];
/** true or a list of breakpoint names (["md", "lg"]) */
export type AxisResponsivePartial = true | readonly string[];
/**
 * an axis value map
 * an axis value map (settings: $default, $part, $responsive; every other key is a value)
 */
export type AxisValueMapPartial = {
  $default?: AxisDefaultPartial;
  $part?: AxisCarrierPartial;
  $responsive?: AxisResponsivePartial;
  /** an on/off axis has no false key: off is the default; write { true: { … } } alone; the off look is the part's own declaration */
  readonly false?: never;
  [k: string]: null | AxisMapValuePartial | AxisDefaultPartial | AxisCarrierPartial | AxisResponsivePartial | undefined;
};
/** an axis value: a name, a whole number or true */
export type AxisDefaultPartial = string | number | true;
/** an axis value's content */
export type AxisMapValuePartial = AxisValuePartial;
/**
 * an axis value
 * an axis value (keys: css, apply, vars, use, when, states, at, sets, parts)
 */
export type AxisValuePartial = {
  css?: DeclarationsPartial;
  apply?: string;
  vars?: VarsPartial;
  use?: UsePartial;
  when?: readonly WhenEntryPartInChild[];
  states?: StatesPartPartial;
  at?: AtPartPartial;
  sets?: SetsPartial;
  parts?: AxisPartsPartial;
  $new?: true;
  $replace?: true;
};
/** a when entry */
export type WhenEntryPartInChild = {
  if: Condition;
  remove: true;
} | WhenEntryPartPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, css, apply, vars, use, sets, when)
 */
export type WhenEntryPartPartial = {
  /** write the condition (if: { state: "hover" }) */
  if: Condition;
  css?: DeclarationsPartial;
  apply?: string;
  vars?: VarsPartial;
  use?: UsePartial;
  sets?: SetsPartial;
  when?: readonly WhenEntryPartInChild[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/** mode → value */
export type SetsPartial = {
  [k: string]: null | string | true;
};
/**
 * state → content
 * a states group
 */
export type StatesPartPartial = {
  first?: GroupEntryPartPartial;
  last?: GroupEntryPartPartial;
  only?: GroupEntryPartPartial;
  odd?: GroupEntryPartPartial;
  even?: GroupEntryPartPartial;
  empty?: GroupEntryPartPartial;
  link?: GroupEntryPartPartial;
  visited?: GroupEntryPartPartial;
  target?: GroupEntryPartPartial;
  placeholderShown?: GroupEntryPartPartial;
  required?: GroupEntryPartPartial;
  optional?: GroupEntryPartPartial;
  autofill?: GroupEntryPartPartial;
  hover?: GroupEntryPartPartial;
  focus?: GroupEntryPartPartial;
  focusVisible?: GroupEntryPartPartial;
  focusWithin?: GroupEntryPartPartial;
  active?: GroupEntryPartPartial;
  current?: GroupEntryPartPartial;
  checked?: GroupEntryPartPartial;
  indeterminate?: GroupEntryPartPartial;
  selected?: GroupEntryPartPartial;
  expanded?: GroupEntryPartPartial;
  open?: GroupEntryPartPartial;
  pressed?: GroupEntryPartPartial;
  invalid?: GroupEntryPartPartial;
  userInvalid?: GroupEntryPartPartial;
  readOnly?: GroupEntryPartPartial;
  disabled?: GroupEntryPartPartial;
  [k: string]: null | GroupEntryPartPartial | undefined;
};
/**
 * a state's block
 * a state's block (keys: css, apply, vars, use, when, states, at)
 */
export type GroupEntryPartPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  vars?: VarsPartial;
  use?: UsePartial;
  when?: readonly WhenEntryPartStateInChild[];
  states?: StatesPartPartial;
  at?: AtPartPartial;
};
/** a when entry */
export type WhenEntryPartStateInChild = {
  if: Condition;
  remove: true;
} | WhenEntryPartStatePartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, css, apply, vars, use, when)
 */
export type WhenEntryPartStatePartial = {
  /** write the condition (if: { state: "hover" }) */
  if: Condition;
  css?: DeclarationsPartial;
  apply?: string;
  vars?: VarsPartial;
  use?: UsePartial;
  when?: readonly WhenEntryPartStateInChild[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * breakpoint → content
 * an at group
 */
export type AtPartPartial = {
  [k: string]: null | AtEntryPartPartial;
};
/**
 * a breakpoint's block
 * a breakpoint's block (keys: css, apply, vars, when, states, at)
 */
export type AtEntryPartPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  vars?: VarsPartial;
  when?: readonly WhenEntryPartStateInChild[];
  states?: StatesPartPartial;
  at?: AtPartPartial;
  /** use sits under a state, not directly under a breakpoint; put the mixin on the part, or under a state (at: { md: { states: { hover: { use: [...] } } } }) */
  readonly use?: never;
};
/**
 * part → content
 * parts of an axis value
 */
export type AxisPartsPartial = {
  [k: string]: null | AxisPartBlockPartial;
};
/**
 * a part's block
 * a part's block (keys: css, apply, vars, use, when, states, at, sets)
 */
export type AxisPartBlockPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  vars?: VarsPartial;
  use?: UsePartial;
  when?: readonly WhenEntryPartInChild[];
  states?: StatesPartPartial;
  at?: AtPartPartial;
  sets?: SetsPartial;
};
/**
 * the parts
 * parts
 */
export type PartsPartial = {
  [k: string]: null | PartPartial;
};
/**
 * a part
 * a part (keys: use, css, apply, vars, sets, element, when, pseudo, instance, states, at, container)
 */
export type PartPartial = {
  use?: UsePartial;
  css?: DeclarationsPartial;
  apply?: string;
  vars?: VarsPartial;
  sets?: SetsPartial;
  element?: ElementPartial;
  when?: readonly WhenEntryPartInChild[];
  pseudo?: PseudoPartial;
  instance?: string;
  states?: StatesPartPartial;
  at?: AtPartPartial;
  container?: PartContainerPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  $new?: true;
  $replace?: true;
};
/** a tag name ("button") or { import, export, component? } */
export type ElementPartial = string | {
  import?: string;
  export?: string;
  component?: string;
};
/** a container name, or true */
export type PartContainerPartial = string | true;
/**
 * globals
 * globals (keys: reset, themeSurface, reducedMotion, elements)
 */
export type GlobalsPartial = {
  reset?: boolean | "reset" | "normalize" | "preflight";
  themeSurface?: {
    color?: CssValue;
    background?: CssValue;
  };
  reducedMotion?: boolean | "scoped";
  elements?: {
    [k: string]: null | GlobalElementOrAxesPartial;
  };
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
/** a global element: { css?, use?, when?, … } or one with name and axes */
export type GlobalElementOrAxesPartial = GlobalElementAxesPartial | GlobalElementPartial & { axes?: never };
/**
 * a global element
 * a global element (keys: name, axes, css, apply, use, when, pseudo, states, at)
 */
export type GlobalElementAxesPartial = {
  name?: string;
  axes?: AxesElementPartial;
  css?: DeclarationsPartial;
  apply?: string;
  use?: UsePartial;
  pseudo?: PseudoGlobalPartial;
  states?: StatesElementAxesPartial;
  at?: AtElementAxesPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  when?: readonly WhenEntryGlobalElementInChild[];
};
/** axes */
export type AxesElementPartial = {
  [k: string]: null | AxisElementPartial;
};
/** an axis: a list of values (["solid", "soft"]), [true], { values, default?, part?, responsive? } or a value map */
export type AxisElementPartial = AxisValuesPartial | AxisLongElementPartial | AxisValueMapElementPartial & { values?: never };
/**
 * an axis
 * an axis (keys: values, default, responsive)
 */
export type AxisLongElementPartial = {
  values?: AxisValuesListPartial;
  default?: string | number | true;
  responsive?: AxisResponsivePartial;
  /** a global element has no parts, so its axis has no carrier; remove it; the axis is carried by the element itself */
  readonly part?: never;
};
/**
 * an axis value map
 * an axis value map (settings: $default, $responsive; every other key is a value)
 */
export type AxisValueMapElementPartial = {
  $default?: AxisDefaultPartial;
  $responsive?: AxisResponsivePartial;
  /** an on/off axis has no false key: off is the default; write { true: { … } } alone; the off look is the part's own declaration */
  readonly false?: never;
  /** a global element has no parts, so its axis has no carrier; remove it; the axis is carried by the element itself */
  readonly $part?: never;
  [k: string]: null | AxisMapValueElementPartial | AxisDefaultPartial | AxisResponsivePartial | undefined;
};
/** an axis value's content */
export type AxisMapValueElementPartial = AxisValueElementPartial;
/**
 * an axis value
 * an axis value (keys: css, apply, use, when, states, at)
 */
export type AxisValueElementPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  use?: UsePartial;
  when?: readonly WhenEntryGlobalElementInChild[];
  states?: StatesElementAxesPartial;
  at?: AtElementAxesPartial;
  $new?: true;
  $replace?: true;
};
/** a when entry */
export type WhenEntryGlobalElementInChild = {
  if: ConditionGlobal;
  remove: true;
} | WhenEntryGlobalElementPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, css, apply, use, when)
 */
export type WhenEntryGlobalElementPartial = {
  /** write the condition (if: { state: "hover" }) */
  if: ConditionGlobal;
  css?: DeclarationsPartial;
  apply?: string;
  use?: UsePartial;
  when?: readonly WhenEntryGlobalElementInChild[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * state → content
 * a states group
 */
export type StatesElementAxesPartial = {
  first?: GroupEntryElementAxesPartial;
  last?: GroupEntryElementAxesPartial;
  only?: GroupEntryElementAxesPartial;
  odd?: GroupEntryElementAxesPartial;
  even?: GroupEntryElementAxesPartial;
  empty?: GroupEntryElementAxesPartial;
  link?: GroupEntryElementAxesPartial;
  visited?: GroupEntryElementAxesPartial;
  target?: GroupEntryElementAxesPartial;
  placeholderShown?: GroupEntryElementAxesPartial;
  required?: GroupEntryElementAxesPartial;
  optional?: GroupEntryElementAxesPartial;
  autofill?: GroupEntryElementAxesPartial;
  hover?: GroupEntryElementAxesPartial;
  focus?: GroupEntryElementAxesPartial;
  focusVisible?: GroupEntryElementAxesPartial;
  focusWithin?: GroupEntryElementAxesPartial;
  active?: GroupEntryElementAxesPartial;
  current?: GroupEntryElementAxesPartial;
  checked?: GroupEntryElementAxesPartial;
  indeterminate?: GroupEntryElementAxesPartial;
  selected?: GroupEntryElementAxesPartial;
  expanded?: GroupEntryElementAxesPartial;
  open?: GroupEntryElementAxesPartial;
  pressed?: GroupEntryElementAxesPartial;
  invalid?: GroupEntryElementAxesPartial;
  userInvalid?: GroupEntryElementAxesPartial;
  readOnly?: GroupEntryElementAxesPartial;
  disabled?: GroupEntryElementAxesPartial;
  [k: string]: null | GroupEntryElementAxesPartial | undefined;
};
/**
 * a state's block
 * a state's block (keys: css, apply, use, when, states, at)
 */
export type GroupEntryElementAxesPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  use?: UsePartial;
  when?: readonly WhenEntryGlobalElementInChild[];
  states?: StatesElementAxesPartial;
  at?: AtElementAxesPartial;
};
/**
 * breakpoint → content
 * an at group
 */
export type AtElementAxesPartial = {
  [k: string]: null | AtEntryElementAxesPartial;
};
/**
 * a breakpoint's block
 * a breakpoint's block (keys: css, apply, when, states, at)
 */
export type AtEntryElementAxesPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  when?: readonly WhenEntryGlobalElementInChild[];
  states?: StatesElementAxesPartial;
  at?: AtElementAxesPartial;
  /** use sits under a state, not directly under a breakpoint; put the mixin on the part, or under a state (at: { md: { states: { hover: { use: [...] } } } }) */
  readonly use?: never;
};
/**
 * pseudo-element → block
 * a pseudo group
 */
export type PseudoGlobalPartial = {
  before?: PseudoBlockGlobalPartial;
  after?: PseudoBlockGlobalPartial;
  placeholder?: PseudoBlockGlobalPartial;
  selection?: PseudoBlockGlobalPartial;
  marker?: PseudoBlockGlobalPartial;
  backdrop?: PseudoBlockGlobalPartial;
  "file-selector-button"?: PseudoBlockGlobalPartial;
  "first-line"?: PseudoBlockGlobalPartial;
  "first-letter"?: PseudoBlockGlobalPartial;
};
/**
 * a pseudo block
 * a pseudo block (keys: css, when)
 */
export type PseudoBlockGlobalPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  when?: readonly WhenEntryGlobalPseudoInChild[];
};
/** a when entry */
export type WhenEntryGlobalPseudoInChild = {
  if: ConditionGlobal;
  remove: true;
} | WhenEntryGlobalPseudoPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, css, apply, when)
 */
export type WhenEntryGlobalPseudoPartial = {
  /** write the condition (if: { state: "hover" }) */
  if: ConditionGlobal;
  css?: DeclarationsPartial;
  apply?: string;
  when?: readonly WhenEntryGlobalPseudoInChild[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * a global element
 * a global element (keys: name, css, apply, use, when, pseudo, states, at; axes with a name)
 */
export type GlobalElementPartial = {
  name?: string;
  css?: DeclarationsPartial;
  apply?: string;
  use?: UsePartial;
  pseudo?: PseudoGlobalNoAxisPartial;
  states?: StatesElementPartial;
  at?: AtElementPartial;
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  when?: readonly WhenEntryGlobalNoAxisElementInChild[];
};
/**
 * pseudo-element → block
 * a pseudo group
 */
export type PseudoGlobalNoAxisPartial = {
  before?: PseudoBlockGlobalNoAxisPartial;
  after?: PseudoBlockGlobalNoAxisPartial;
  placeholder?: PseudoBlockGlobalNoAxisPartial;
  selection?: PseudoBlockGlobalNoAxisPartial;
  marker?: PseudoBlockGlobalNoAxisPartial;
  backdrop?: PseudoBlockGlobalNoAxisPartial;
  "file-selector-button"?: PseudoBlockGlobalNoAxisPartial;
  "first-line"?: PseudoBlockGlobalNoAxisPartial;
  "first-letter"?: PseudoBlockGlobalNoAxisPartial;
};
/**
 * a pseudo block
 * a pseudo block (keys: css, when)
 */
export type PseudoBlockGlobalNoAxisPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  when?: readonly WhenEntryGlobalNoAxisPseudoInChild[];
};
/** a when entry */
export type WhenEntryGlobalNoAxisPseudoInChild = {
  if: ConditionGlobalNoAxis;
  remove: true;
} | WhenEntryGlobalNoAxisPseudoPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, css, apply, when)
 */
export type WhenEntryGlobalNoAxisPseudoPartial = {
  /** write the condition (if: { state: "hover" }) */
  if: ConditionGlobalNoAxis;
  css?: DeclarationsPartial;
  apply?: string;
  when?: readonly WhenEntryGlobalNoAxisPseudoInChild[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * state → content
 * a states group
 */
export type StatesElementPartial = {
  first?: GroupEntryElementPartial;
  last?: GroupEntryElementPartial;
  only?: GroupEntryElementPartial;
  odd?: GroupEntryElementPartial;
  even?: GroupEntryElementPartial;
  empty?: GroupEntryElementPartial;
  link?: GroupEntryElementPartial;
  visited?: GroupEntryElementPartial;
  target?: GroupEntryElementPartial;
  placeholderShown?: GroupEntryElementPartial;
  required?: GroupEntryElementPartial;
  optional?: GroupEntryElementPartial;
  autofill?: GroupEntryElementPartial;
  hover?: GroupEntryElementPartial;
  focus?: GroupEntryElementPartial;
  focusVisible?: GroupEntryElementPartial;
  focusWithin?: GroupEntryElementPartial;
  active?: GroupEntryElementPartial;
  current?: GroupEntryElementPartial;
  checked?: GroupEntryElementPartial;
  indeterminate?: GroupEntryElementPartial;
  selected?: GroupEntryElementPartial;
  expanded?: GroupEntryElementPartial;
  open?: GroupEntryElementPartial;
  pressed?: GroupEntryElementPartial;
  invalid?: GroupEntryElementPartial;
  userInvalid?: GroupEntryElementPartial;
  readOnly?: GroupEntryElementPartial;
  disabled?: GroupEntryElementPartial;
  [k: string]: null | GroupEntryElementPartial | undefined;
};
/**
 * a state's block
 * a state's block (keys: css, apply, use, when, states, at)
 */
export type GroupEntryElementPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  use?: UsePartial;
  when?: readonly WhenEntryGlobalNoAxisElementInChild[];
  states?: StatesElementPartial;
  at?: AtElementPartial;
};
/** a when entry */
export type WhenEntryGlobalNoAxisElementInChild = {
  if: ConditionGlobalNoAxis;
  remove: true;
} | WhenEntryGlobalNoAxisElementPartial & { remove?: never };
/**
 * a when entry
 * a when entry (keys: if, css, apply, use, when)
 */
export type WhenEntryGlobalNoAxisElementPartial = {
  /** write the condition (if: { state: "hover" }) */
  if: ConditionGlobalNoAxis;
  css?: DeclarationsPartial;
  apply?: string;
  use?: UsePartial;
  when?: readonly WhenEntryGlobalNoAxisElementInChild[];
  /** remove: true drops a parent's entry: it is written in a child theme; remove the entry instead */
  readonly remove?: never;
};
/**
 * breakpoint → content
 * an at group
 */
export type AtElementPartial = {
  [k: string]: null | AtEntryElementPartial;
};
/**
 * a breakpoint's block
 * a breakpoint's block (keys: css, apply, when, states, at)
 */
export type AtEntryElementPartial = {
  css?: DeclarationsPartial;
  apply?: string;
  when?: readonly WhenEntryGlobalNoAxisElementInChild[];
  states?: StatesElementPartial;
  at?: AtElementPartial;
  /** use sits under a state, not directly under a breakpoint; put the mixin on the part, or under a state (at: { md: { states: { hover: { use: [...] } } } }) */
  readonly use?: never;
};
export type UtilitiesOrNull = null | UtilitiesPartial;
/** true or { <family>?, mixins?, keep? } */
export type UtilitiesPartial = true | {
  spacing?: true | null | UtilityFamilyPartial;
  colors?: true | null | UtilityFamilyPartial;
  radii?: true | null | UtilityFamilyPartial;
  typography?: true | null | UtilityFamilyPartial;
  borders?: true | null | UtilityFamilyPartial;
  shadows?: true | null | UtilityFamilyPartial;
  filters?: true | null | UtilityFamilyPartial;
  opacity?: true | null | UtilityFamilyPartial;
  motion?: true | null | UtilityFamilyPartial;
  sizing?: true | null | UtilityFamilyPartial;
  layout?: true | null | UtilityFamilyPartial;
  interaction?: true | null | UtilityFamilyPartial;
  scroll?: true | null | UtilityFamilyPartial;
  borderColors?: true | null | UtilityFamilyPartial;
  mixins?: null | readonly string[];
  keep?: null | readonly string[];
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
  /** 0.1's families is include; write include inside the family (colors: { include: [...] }) */
  readonly families?: never;
  /** content (globs) is the build config's; write it in refract.config: utilities.content */
  readonly content?: never;
};
/**
 * a utility family
 * a family (keys: states, env, at, containers, modes, include, exclude)
 */
export type UtilityFamilyPartial = {
  states?: null | readonly string[];
  env?: null | readonly ("reduced-motion" | "forced-colors" | "more-contrast" | "print" | "rtl" | "ltr")[];
  at?: null | true | readonly string[];
  containers?: null | true | readonly string[];
  modes?: null | readonly string[];
  include?: null | readonly string[] | {
    properties?: readonly string[];
    tokens?: readonly string[] | {
      [k: string]: null | readonly string[];
    };
  };
  exclude?: null | readonly string[];
  $description?: string;
  $extensions?: {
    [k: `${string}.${string}`]: unknown;
  };
};
