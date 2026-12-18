// The `./config` entry (`@refractkit/core/config`): the config's type, grammar, check and defaults. Browser-safe (no Node); the file loader is `cli/config.ts`.
export { checkConfig } from "./core/config/check.js";
export { CONFIG_DEFAULTS, noConfigNote } from "./core/config/defaults.js";
export { RefractConfig as RefractConfigSchema } from "./core/config/schema.js";
export type { RefractConfig } from "./core/config/types.js";
export type { Message } from "./core/messages/index.js";
