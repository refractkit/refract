// The adapter instance's data (ADR 0006 decision 2's table, ADR 0010 decisions 10 and 11): which options each built-in adapter takes, the short
// name of its first instance, and the names no instance may have. Data, read by the config schema's rules; no rule names a key.

/** The first instance of each built-in adapter keeps this short subpath and is named after it (ADR 0010 decision 11). */
export const ADAPTER_SHORT: Readonly<Record<string, string>> = {
  css: "css",
  scss: "scss",
  "styled-components": "styled",
  json: "json",
  dtcg: "dtcg",
  "react-native": "native",
  swift: "swift",
  kotlin: "kotlin",
};

/** Names no adapter instance may take: the subpaths a printed folder already has (ADR 0006 decision 2, ADR 0010 decision 11). */
export const RESERVED_INSTANCE_NAMES: readonly string[] = ["components", "scopes", "raw", "structures", "utilities", "derivations"];

/** Own-property lookup: a table keyed by user text must not answer for `constructor` or `__proto__`. */
const own = <T>(table: Readonly<Record<string, T>>, key: string): T | undefined => (Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined);
export const shortNameOf = (use: string): string | undefined => own(ADAPTER_SHORT, use);
export const optionsOf = (use: string): readonly string[] | undefined => own(ADAPTER_OPTIONS, use);
export const isBuiltIn = (use: string): boolean => Object.prototype.hasOwnProperty.call(ADAPTER_OPTIONS, use);

/**
 * Whether an instance's `name` is reserved: a subpath the output has, or the short name of another adapter's first instance. An adapter's own short name is its
 * first instance's name (`{ use: "css", name: "css" }`), allowed; a second instance with it is a repeated name, reported as such (ADR 0010 decision 11).
 */
export const isReservedName = (name: string, use: string): boolean =>
  RESERVED_INSTANCE_NAMES.includes(name) || (Object.values(ADAPTER_SHORT).includes(name) && shortNameOf(use) !== name && !INLINE_USE.test(use));
/** The name `build` gives an adapter object an instance carries as its `use` (`adapter-<n>`): the adapter's own `name` is its short name, not a built-in's subpath (Q749). */
const INLINE_USE = /^adapter-\d+$/;

/** The keys every adapter instance may carry (ADR 0006 decision 2's `adapters` row, less the options that are a CSS-family printer's). */
const EVERY = ["use", "name", "theme", "out", "skip", "minify", "banner"] as const;
/** CSS-family printers (CSS, SCSS): per-component files, baked values, a source map (ADR 0010 decisions 2 and 4, ADR 0011 decision 9). */
const FAMILY = ["files", "values", "sourceMap", "forcedColors", "readable"] as const;

/**
 * The options each built-in adapter takes: an instance holding a key outside its list is an error (ADR 0010 decision 10). `forcedColors` is on CSS, SCSS and
 * styled-components; `readable`, `files`, `values` and `sourceMap` on CSS and SCSS; `shadow` on CSS; `js` on styled-components (Q472, Q475). An adapter that is not
 * listed (a package's own) has its options checked by the adapter itself from M2: the schema accepts them and notes it.
 */
export const ADAPTER_OPTIONS: Readonly<Record<string, readonly string[]>> = {
  css: [...EVERY, ...FAMILY, "shadow", "prefix", "derivations", "tokens"],
  scss: [...EVERY, ...FAMILY],
  "styled-components": [...EVERY, "js", "forcedColors"],
  json: [...EVERY, "meta", "modes"],
  dtcg: [...EVERY, "partial", "profile"],
  "react-native": [...EVERY],
  swift: [...EVERY],
  kotlin: [...EVERY],
};

/** The name an adapter instance goes by: its `name`, else the short name of a built-in adapter, else the adapter's own (ADR 0010 decision 11). */
/** A path adapter (`./b.js`) is shown by its file name, without the leading `./`. */
export const instanceName = (use: string, name?: string): string => name ?? shortNameOf(use) ?? use.replace(/^(\.\/)+/, "");
