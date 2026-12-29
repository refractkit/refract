// The names the grammar reserves for a token or a child in a domain (ADR 0002 decision 4's table), as data with no dependency, so an importer can read them
// from the adapter entry and the name node (names.ts) builds its rows from the same lists: one source.
/** A token or child name in a domain: a grammar key at that position. */
export const DOMAIN_TOKEN_NAMES = ["base", "default", "modes", "when", "at", "ladder", "scale", "live", "unit"] as const;
/** On colour tokens only. */
export const COLOUR_TOKEN_NAMES = ["palette", "step", "harmony"] as const;
/** In every domain: a value-form key would make its parent a value. */
export const VALUE_FORM_NAMES = ["ref", "modifiers", "join", "external", "var", "local", "literal"] as const;
/** A token name in a domain: the mixins key. */
export const MIXINS_NAMES = ["mixins"] as const;
/** A child of a scale seed: the generated children of a live scale. */
export const SCALE_SEED_CHILD_NAMES = ["ratio", "px"] as const;
/** A scaled length slot's key. */
export const FLUID_NAMES = ["fluid"] as const;
/** A child name of a colour token: the colour extra. */
export const COLOUR_CHILD_NAMES = ["on"] as const;
/** Every name a token written by an importer must not take, wherever it lands (the union of the rows above except the colour child). */
export const RESERVED_TOKEN_NAMES: readonly string[] = [...DOMAIN_TOKEN_NAMES, ...COLOUR_TOKEN_NAMES, ...VALUE_FORM_NAMES, ...MIXINS_NAMES, ...SCALE_SEED_CHILD_NAMES, ...FLUID_NAMES];
/** A breakpoint name: the styled-components output writes each breakpoint as `media.<name>`, beside its own helpers of these names. A build refuses them whichever adapters it lists. */
export const BREAKPOINT_NAMES = ["up", "down", "between", "only", "widths"] as const;
/** An axis name: the argument of the SCSS part mixins (`$unlayered`). */
export const AXIS_OUTPUT_NAMES = ["unlayered"] as const;
