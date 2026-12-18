// The config's defaults (ADR 0006 decision 2: the file is optional, and `init` writes it only when a choice needs it). These are the table's plain defaults; the prefix is
// derived from the `package.json` nearest the theme file by the build, so it is not here. Applying them is M1.T2.S12's: the loader returns the config as written.
import type { Message } from "../messages/index.js";
import type { RefractConfig as Config } from "./types.js";

export const CONFIG_DEFAULTS: Config = {
  strategy: "composed",
  root: ":root",
  out: "refract",
  alias: "@refract-theme",
  strictTokens: true,
  additions: "note",
  brands: "mode",
  themes: [{ theme: "./theme.ts" }],
  adapters: [{ use: "css" }],
};

/** No config file: one note, so a reader knows where the settings came from. */
export const noConfigNote = (): Message => ({
  code: "config.no-config",
  level: "note",
  path: "",
  problem: "no refract.config.ts, refract.config.js or refract.config.json: using the defaults",
  fix: "add a config file only when a choice needs it",
});
