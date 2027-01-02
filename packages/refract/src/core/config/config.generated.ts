// Generated from the config schema by test/config.test.ts; do not edit.
// Regenerate with `UPDATE_CONFIG=1 pnpm --filter @refractkit/core test config`.
/** the config */
export type RefractConfig = {
  $schema?: string;
  prefix?: string;
  strategy?: "composed" | "atomic";
  root?: string;
  out?: string;
  alias?: string;
  link?: true | string;
  raw?: boolean;
  package?: string;
  fontsBase?: string;
  content?: readonly string[];
  additions?: "note" | "error";
  brands?: "mode" | "island";
  themes?: readonly (string | ThemeEntry)[];
  adapters?: readonly ("css" | "scss" | "styled-components" | "json" | "dtcg" | "react-native" | "swift" | "kotlin" | (string & {}) | AdapterInstance)[];
  budget?: Budget;
  messages?: MessageLevels;
  cssProperties?: readonly string[];
  strictTokens?: boolean;
  /** forcedColors is not a key of the config; it is an option of an adapter instance: adapters: [{ use: "css", forcedColors: true }] */
  readonly forcedColors?: never;
  /** readable is not a key of the config; it is an option of an adapter instance: adapters: [{ use: "css", readable: true }] */
  readonly readable?: never;
  /** strict is not a key of the config; it is additions: "error" (an unscoped child's addition not marked $new), or budget.strict */
  readonly strict?: never;
};
/** a themes entry */
export type ThemeEntry = {
  name?: string;
  /** write the path of the theme file ("./theme.ts") */
  theme: string | {
    [k: string]: unknown;
  };
  route?: "island" | "mode";
  selector?: string;
  include?: readonly string[];
  out?: string;
  alias?: string;
  package?: string;
  additions?: "note" | "error";
  brands?: "mode" | "island";
  messages?: MessageLevels;
};
/** a map of message codes to levels */
export type MessageLevels = {
  [k: string]: "off" | "note" | "warning" | "error";
};
/** an adapter instance */
export type AdapterInstance = {
  /** write the adapter, such as "css" */
  use: "css" | "scss" | "styled-components" | "json" | "dtcg" | "react-native" | "swift" | "kotlin" | (string & {});
  name?: string;
  theme?: string;
  out?: string;
  files?: "components";
  values?: "baked" | {
    baked: {
      [k: string]: string;
    };
  };
  skip?: readonly string[];
  sourceMap?: boolean;
  minify?: boolean;
  tokens?: "used" | "all" | {
    keep: readonly string[];
  };
  banner?: string;
  forcedColors?: boolean;
  readable?: boolean;
  shadow?: "inherit" | "isolated";
  js?: boolean;
  prefix?: string;
  derivations?: boolean;
  for?: "figma";
  partial?: boolean;
  profile?: boolean;
  meta?: boolean;
  modes?: boolean;
  [k: string]: unknown | "css" | "scss" | "styled-components" | "json" | "dtcg" | "react-native" | "swift" | "kotlin" | (string & {}) | string | "components" | "baked" | {
    baked: {
      [k: string]: string;
    };
  } | readonly string[] | boolean | "used" | "all" | {
    keep: readonly string[];
  } | "inherit" | "isolated" | "figma" | undefined;
};
/** a budget */
export type Budget = {
  css?: string;
  classAtoms?: number;
  strict?: boolean;
};
