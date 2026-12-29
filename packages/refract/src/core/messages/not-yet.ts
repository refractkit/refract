// What the build does not do yet (conventions C33, C60): one table, so every "not supported yet" message says the same thing. A user's text names the feature and says
// it is not supported yet; it never names a plan id or a record. `milestone` is for the maintainers (never printed); `release` is filled when that release is cut.
export interface NotYet {
  feature: string;
  /** The plan milestone that builds it. Not printed. */
  milestone: string;
  /** The release that brings it, once cut: printed as written (`0.2.3`). */
  release?: string;
  /** The row is outside the 0.2 line: the text says "a later release". */
  outside02?: true;
}

/** What the text says about when: the release when it is cut, else "a later 0.2 release" ("a later release" for a row outside the 0.2 line, C60). */
export const whenOf = (row: NotYet): string => row.release ?? (row.outside02 ? "a later release" : "a later 0.2 release");

/** A theme-level key or config key that is skipped with a warning (`build.not-yet`). */
export const NOT_YET_KEYS: Readonly<Record<string, NotYet>> = {
  presets: { feature: "presets", milestone: "M3.1" },
  stateGuard: { feature: "a state guard or native (guard, native)", milestone: "M3.1" },
  fluid: { feature: "fluid scales", milestone: "M2.6" },
  rootHost: { feature: 'root: ":host" (shadow roots)', milestone: "M2.4" },
  shadow: { feature: "the shadow option (shadow roots)", milestone: "M2.4" },
  prefix: { feature: "the prefix option (an isolated sheet's own names)", milestone: "M2.4" },
  classAtoms: { feature: "budget.classAtoms (atomic output)", milestone: "M4.1" },
  sourceMap: { feature: "source maps", milestone: "M4.4" },
  // ADR 0010 decision 8 (line 529): changed rules come with the island rule carrier (M2.4); ADR 0001 decision 9
  scopedRules: { feature: "a scoped child's rule changes (an island or a brand-mode child)", milestone: "M2.4" },
};

/** An adapter instance that is not built yet: it writes nothing and the others print (`adapter.not-yet`). Keyed by `use`. */
export const NOT_YET_ADAPTERS: Readonly<Record<string, NotYet>> = {
  scss: { feature: "the scss adapter", milestone: "M2.2" },
  "styled-components": { feature: "the styled-components adapter", milestone: "M2.3" },
  "react-native": { feature: "the react-native adapter", milestone: "M3.3" },
  swift: { feature: "the swift adapter", milestone: "M4.3", outside02: true },
  kotlin: { feature: "the kotlin adapter", milestone: "M4.3", outside02: true },
};
/** The parts of `utilities` not built yet: a warning per family (`prefixes`) or at the key (`utilities.mixins`, `utilities.keep`). */
export const NOT_YET_UTILITY: Readonly<Record<"prefixes" | "mixins" | "keep", NotYet>> = {
  prefixes: { feature: "mode and group- prefixes on utilities", milestone: "M2.5.T1.S4" },
  mixins: { feature: "mixins as utility classes (utilities.mixins)", milestone: "M2.5" },
  keep: { feature: "keep (until the content scan, every listed class prints)", milestone: "M2.5.T4" },
};
export const NOT_YET_BAKED: NotYet = { feature: 'values: "baked"', milestone: "M4.2" };
export const NOT_YET_ATOMIC: NotYet = { feature: 'strategy: "atomic"', milestone: "M4.1" };

/** The one code `strict` raises to an error (C40): the key rows, config keys included (their path starts `config.`). */
export const NOT_YET_CODE = "build.not-yet";
