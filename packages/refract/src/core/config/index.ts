// The config (ADR 0006 decision 2): its grammar, its type, its check and its defaults. Browser-safe; the file loader is `cli/config.ts`, the public entry `src/config.ts`.
export { ADAPTER_OPTIONS, ADAPTER_SHORT, instanceName, isBuiltIn, isReservedName, optionsOf, RESERVED_INSTANCE_NAMES, shortNameOf } from "./adapters.js";
export { checkConfig } from "./check.js";
export { CONFIG_DEFAULTS, noConfigNote } from "./defaults.js";
export { RefractConfig as RefractConfigSchema, themeNames } from "./schema.js";
export type { RefractConfig } from "./types.js";
