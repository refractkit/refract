// The shapes `migrate` works with (step 215a): the report item of step 203 §3 (plus `check` and `unmigrated`, Q1179), the context a pass reads and writes, and the pass itself.

/** The fixed word list, plus `check` (an error of core's check of the written theme) `unmigrated` (a 0.1 key `carry` copied because no pass handled it yet), and `dropped` (a 0.1 setting 0.2 has no form for, with the fix: a decision, not a later release). */
export const ITEM_KINDS = [
  "overlap",
  "changed-winner",
  "two-parts",
  "two-ancestors",
  "ambiguous-ref",
  "moded-no-base",
  "no-curve",
  "axis-guess",
  "rename",
  "utility",
  "call-site",
  "adapter",
  "scoped-rules",
  "check",
  "unmigrated",
  "dropped",
  "colour-unmeasured",
  "harmony-ladder",
  "config",
  "done",
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

/** One decision of the report, as `--json` prints it. `source` is 0.1's position (`line` only for a JSON input). */
export interface ReportItem {
  kind: ItemKind;
  /** The 0.2 path, formatted as core formats paths (`components.button.parts.root`). */
  path: string;
  source: { file?: string; line?: number };
  what: string;
  fix: string;
  /** The entries a decision moves, listed under it. */
  entries: string[];
  /** A call site's line of code: the report prints it under the row's words, which it prints once. */
  snippet?: string;
  /** The row a scan match belongs to: the report prints these words once above its matches. */
  group?: { was: string; now: string };
  /** What this match says when it is not the row's own words (the module an import becomes, the helper a getClass call becomes). */
  detail?: string;
}

/** A colour whose value changed by more than `--delta-e` (215b and later fill the table). */
export interface ColourChange {
  token: string;
  /** `default`, or `<modifier>=<context>` joined by `,`. */
  cell: string;
  from: string;
  to: string;
  deltaE: number;
  /** The exact cell of the 0.2 theme that pins the 0.1 colour: `colors.brand.modes.theme.dark.ladder.at.500`. */
  pin?: string;
}

/** One token the 0.2 theme no longer holds: a 0.1 named tone nothing reads. `names` are the CSS variables 0.1 printed for it. */
export interface Dropped {
  token: string;
  names: string[];
}

/** One component's entry of the axis map: only the eight fixed keys; `axes.ts` says what each holds. */
export interface ComponentAxes {
  axes?: Record<string, string[]>;
  root?: string;
  rootAxis?: Record<string, string[]>;
  modifiers?: Record<string, { part: string; axis?: string; value?: string }>;
  defaults?: Record<string, string>;
  rename?: Record<string, string>;
  fromModes?: Record<string, { part: string }>;
  instances?: Record<string, string>;
}
/** The axis map (`--axes`): 0.1 component name → its entry. */
export type AxisMap = Record<string, ComponentAxes>;

export type Dict = Record<string, unknown>;
export type Segment = string | number;

/** What a pass is given. A pass reads `old` (0.1, never changed), writes into the 0.2 theme through `set`, claims the 0.1 paths it handled, and says what it did to the report. */
/** What a 0.1 state name is in 0.2: a state, an environment or a mode value (the name as the written block has it), or cut. */
export type UtilityState = { to: "states" | "env" | "modes"; name: string } | { cut: string };
/** A 0.1 recipe class that is one value of a grouped axis: in 0.2 the attribute `data-<prefix>-<component>-<axis>="<value>"` on the carrier part. */
export interface AxisClass {
  /** The 0.2 component (the 0.1 component group, or the name it was renamed to: see `was`) and the 0.1 recipe. */
  component: string;
  recipe: string;
  /** Set when the component was renamed because an output reserves its name: the 0.1 component and recipe, which the 0.1 class names spell. */
  was?: { component: string; recipe: string };
  axis: string;
  /** `true`: the axis is on/off (one value). */
  value: string | true;
  /** The 0.2 part the attribute sits on (after any rename). */
  part: string;
}
/** What the utilities pass learned that `keep` names need: each state's 0.2 name, the theme's breakpoints and containers, and the classes 0.1 made with what became of each. */
export interface UtilityNames {
  states: Record<string, UtilityState>;
  breakpoints: string[];
  containers: Record<string, string[]>;
  /** The classes 0.1 printed for the block, without `<prefix>-utilities-` (read by the table: an estimate for a palette's generated tones). */
  old: string[];
  /** Each of `old` without its conditions (`md-hover-padding-sm` -> `padding-sm`). */
  bases: Record<string, string>;
  /** Those of `old`'s bases that 0.1 printed as keywords (`w-full`), not as a token's class. */
  keywords: Record<string, true>;
  /** 0.1's recipe classes, without the prefix: each one's 0.2 mixin class, or why it has none. */
  recipes: { was: string; now?: string; why?: string }[];
  /** How many classes 0.1 made (the length of `old`). */
  classes: number;
  /** The tokens left out of a family so no two classes have one name (`fontSize:muted` -> why). */
  excluded: Record<string, string>;
  /** How many of `old` have a 0.2 class in the written theme. */
  mapped: number;
  /** The others, by why they have none. */
  lost: Record<string, string[]>;
  /** Whether `old` is exact (a palette with its own tones or a ladder makes classes the table cannot count). */
  exact: boolean;
}

export interface Ctx {
  /** The 0.1 theme. */
  readonly old: Dict;
  readonly file?: string;
  readonly axes?: AxisMap;
  readonly deltaE: number;
  /** `shadesFollowModes: true` in the build config the theme came with (0.1's generated shades then follow a mode's seed). */
  readonly shadesFollowModes: boolean;
  /** `--keep-tones`: every 0.1 named tone is written, read or not. */
  readonly keepTones: boolean;
  /** The theme is a child (`extendTheme(parent, ...patches)`): it holds only the patches, so what the parent supplies (the default breakpoints) is not written again. */
  readonly child: boolean;
  /** Filled by the utilities pass: what a `keep` name needs to be rewritten. */
  readonly utilityNames: UtilityNames;
  /** Filled by the components pass: the 0.1 class of each recipe that is a value of a grouped axis, for the classes map. */
  readonly axisClasses: AxisClass[];
  readonly readded?: string[][];
  /** The loaded 0.2 parent of a child, when it is known. */
  readonly parent?: Dict;
  /**
   * Writes `value` at a 0.2 path. The path becomes owned: writing it again, writing above or below an owned path, or writing below a value that is not an object throws (a pass's own bug, exit 70),
   * so one pass can never silently replace another's output. `from01` is the 0.1 path the value comes from (the report's source line); without it the 0.2 path is taken as the 0.1 one, which
   * is right for a copy. The value is the pass's to hand over: it is stored as it is.
   */
  set(path: readonly Segment[], value: unknown, from01?: readonly Segment[]): void;
  /** Marks a 0.1 path (its whole subtree) as handled, so `carry` leaves it. A path under an array claims the array; a path of no segments throws. */
  claim(path: readonly Segment[]): void;
  /** Whether that path, or one above it, is claimed. */
  claimed(path: readonly Segment[]): boolean;
  /** Whether a path below that one is claimed (the path itself being not). */
  claimedBelow(path: readonly Segment[]): boolean;
  /** Adds a decision to the report. `from` is the 0.1 path the source line is taken from (default: the 0.1 path the 0.2 path was written from). */
  item(item: { kind: ItemKind; path: readonly Segment[] | string; what: string; fix: string; entries?: readonly string[]; from?: readonly Segment[] }): void;
  /** Counts one mechanical rewrite of the given kind, `n` times. */
  rewrite(kind: string, n?: number): void;
  /** Hands the winner comparison (223a) what it needs of one component: 0.1's rules as read, and the axes. */
  plan(plan: WinnerPlan): void;
  /** Adds a row to the colour table. */
  colour(row: ColourChange): void;
  /** Lists a 0.1 token the 0.2 theme does not hold (it is not a rewrite). */
  drop(row: Dropped): void;
  /** The 0.2 theme as written so far (read only; a finishing pass walks it). */
  readonly tree: Dict;
  /**
   * Replaces the value at a 0.2 path some pass already wrote (or a path below one), keeping its ownership and its 0.1 line. Only a finishing pass (`finishing: true`, run after `carry`) may call it: it is how
   * `references` rewrites a string inside what the other passes wrote. A path nothing wrote, or a call from another pass, throws.
   */
  edit(path: readonly Segment[], value: unknown): void;
}

/** One 0.1 rule as `components` read it (a snapshot of one entry or base before hoisting and merging), for the winner comparison. */
export interface PlanRule {
  /** The 0.2 part it landed on. */
  part: string;
  /** The recipe's place among the component's recipes (0.1 printed its classes in that order). */
  recipe: number;
  cond: Dict;
  order?: number;
  /** Where 0.1 sorted the entry's `has`, when it has a state too. */
  order2?: number;
  css: Dict;
  vars: Dict;
  /** The 0.1 path the rule was read from. */
  from: (string | number)[];
  /** The place among the component's rules as they were read (a later rule of one class wins at equal specificity). */
  idx: number;
}
/** What the winner comparison reads of one component. */
export interface WinnerPlan {
  component: string;
  /** The parts, root first; `single`: the component is its one root part (core names it `<component>`, not `<component>.root`). */
  parts: string[];
  single: boolean;
  /** Each axis' values and default. */
  axes: Record<string, { values: (string | true)[]; default?: string }>;
  /** recipe (its place) → axis → axis value → the variant's place among the recipe's variants (0.1 printed one class per variant). */
  variants: Record<number, Record<string, Record<string, number>>>;
  rules: PlanRule[];
  /** The parts that are the parent's layer on a nested component's root (the map's `instances`): part → child component. */
  instances?: Record<string, string>;
  /** Why the comparison does not run for this component (a child's patch), said in the report. */
  skipped?: string;
}

export interface Pass {
  name: string;
  /** A finishing pass runs after `carry`, reads the written tree and edits it in place with `ctx.edit`; it writes nothing new. */
  finishing?: boolean;
  run(ctx: Ctx): void;
}
