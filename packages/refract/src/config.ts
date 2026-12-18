// The `./config` entry (`@refractkit/core/config`): the config's type, grammar, check and defaults. Browser-safe (no Node); the file loader is `cli/config.ts`.
export { checkConfig } from "./core/config/check.js";
export { CONFIG_DEFAULTS, noConfigNote } from "./core/config/defaults.js";
export { LEGACY_OPTIONS, legacyMessage, legacyOption } from "./core/config/legacy.js";
export type { LegacyOption, LegacyPlace } from "./core/config/legacy.js";
export { resolveConfig } from "./core/config/resolve.js";
export type { Resolved, ResolvedConfig, ResolvedInstance, ResolvedTheme, ResolveOptions } from "./core/config/resolve.js";
export { RefractConfig as RefractConfigSchema } from "./core/config/schema.js";
export type { RefractConfig } from "./core/config/types.js";
export type { Message } from "./core/messages/index.js";
