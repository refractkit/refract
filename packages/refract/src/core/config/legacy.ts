// Every 0.1 config, target, adapter and CLI option (R-IN-8): kept, or an error that names what replaces it. Data, read by the config schema (a top-level key, an adapter
// instance's key) and by the CLI (a flag). The list is 0.1's own: `ThemeConfig` and `EmitTarget` (build/config.ts), the adapter option types of the CSS, SCSS,
// styled-components and JSON adapters, and `refract build`'s flags. Words are the user's: no record numbers, no plan ids.
// Scope: R-IN-8 here covers the config and the build's options. Each CLI command's step lists that command's own 0.1 flags (`create`, `import`, `tokens`, `diff`,
// `audit`, `skills`); the `build` flags are here because the config's rows replace them.
import type { Message } from "../messages/index.js";
import type { IssueText } from "../schema/builder.js";
import { hasOwn } from "../is-obj.js";

/** Where 0.1 had it: the config's file name, a key of the config, of a target (an emit target), of an adapter's options, or a CLI flag. */
export type LegacyPlace = "file" | "config" | "target" | "adapter" | "cli";

export interface LegacyOption {
  place: LegacyPlace;
  /** The key, or the flag with its dashes. */
  name: string;
  /** `kept`: the same option works where `now` says. `moved`: another key or place does the job. `dropped`: gone, and `now` says why that is fine. */
  status: "kept" | "moved" | "dropped";
  /** The replacement (or the reason), as a clause the fix text can follow: "write …". */
  now: string;
}

const o = (place: LegacyPlace, name: string, status: LegacyOption["status"], now: string): LegacyOption => ({ place, name, status, now });

export const LEGACY_OPTIONS: readonly LegacyOption[] = [
  // the config's file
  ...["theme.config.ts", "theme.config.mjs", "theme.config.js"].map((n) => o("file", n, "moved", "0.2 reads refract.config.ts, refract.config.js or refract.config.json, with the theme in its own file: rename it and move raw into themes")),
  // ThemeConfig
  o("config", "raw", "moved", 'list the theme file in themes: themes: ["./theme.ts"]; the theme is that file\'s default export'),
  o("config", "parent", "moved", "write extends in the theme file"),
  o("config", "scope", "moved", 'add a themes entry with route: "island" (a file of its own) or route: "mode" with a selector'),
  o("config", "targets", "moved", 'write adapters: adapters: ["css", "json"], or { use: "css", … } for options'),
  o("config", "media", "moved", 'set queryUnit ("px", "em" or "rem") in the theme; the em and rem base is 16px, so baseFontSize has no setting'),
  o("config", "units", "moved", "set the unit on the slot in the theme"),
  o("config", "baseFontSize", "moved", "set rootSize in the theme"),
  o("config", "shadesFollowModes", "moved", "give the mode its own seed values in the theme"),
  o("config", "types", "dropped", "the token types are written beside the theme file as theme.tokens.d.ts, with no setting"),
  // EmitTarget (an emit target is an adapter instance now)
  o("target", "adapter", "moved", 'write use: adapters: [{ use: "css" }]'),
  o("target", "outDir", "moved", 'write out on the adapter instance: { use: "css", out: "./public" }; the theme\'s own folder is the config\'s out'),
  o("target", "helpers", "dropped", "each output prints the runtime it needs, so there is nothing to vendor"),
  o("target", "name", "kept", "name on an adapter instance is its subpath"),
  o("target", "emit", "moved", 'write files: "components" for a file per component; the single file is the default'),
  o("target", "guide", "dropped", "manifest.json is always written, and llms.txt is written by the skills package"),
  o("target", "preview", "dropped", "there is no preview page"),
  o("target", "banner", "kept", "banner on an adapter instance is a string"),
  o("target", "content", "moved", "content is a key at the top level of the config, where it is not supported yet: remove it for now"),
  o("target", "keep", "moved", "write utilities.keep in the theme"),
  o("target", "trimComponents", "dropped", "the output holds only the parts the theme uses"),
  // the adapters' options
  o("adapter", "prefix", "kept", "prefix at the top level of the config names classes, attributes and variables; a css instance may carry its own"),
  o("adapter", "classPrefix", "dropped", "one prefix names classes, attributes and variables"),
  o("adapter", "inline", "moved", 'write values: "baked" on the adapter instance'),
  o("adapter", "colorFormat", "dropped", "colours print in one form"),
  o("adapter", "naming", "dropped", "names follow the prefix and the theme; a rename hook is gone"),
  o("adapter", "layer", "dropped", "the cascade layer is always named refract"),
  o("adapter", "reducedMotion", "moved", 'set globals.reducedMotion in the theme: true, or "scoped"'),
  o("adapter", "forcedColors", "kept", "forcedColors on a css, scss or styled-components instance"),
  o("adapter", "shareVariantBase", "dropped", "the output shares what it can without a setting"),
  o("adapter", "minify", "kept", "minify on an adapter instance"),
  o("adapter", "colorScheme", "moved", "bind the mode to the media query in the theme: its attributes work with it"),
  o("adapter", "modePrefix", "dropped", "mode attributes carry the config's prefix"),
  o("adapter", "indent", "dropped", "the printed Sass and the JSON each have one fixed indent"),
  o("adapter", "language", "moved", "write js: false on a styled-components instance for TypeScript sources"),
  o("adapter", "scheme", "moved", "bind the mode to the media query in the theme"),
  o("adapter", "refs", "dropped", "theme.json holds each token's path and its value"),
  // refract build's flags
  o("cli", "--config", "kept", "--config <path> names the config file"),
  o("cli", "--target", "moved", "write --only <instance|theme>"),
  o("cli", "--out", "moved", "write out in the config: the theme's folder, or an adapter instance's out"),
  o("cli", "--content", "moved", "content is a key of the config, and is not supported yet: remove it for now"),
];

export const legacyOption = (place: LegacyPlace, name: string): LegacyOption | undefined =>
  hasOwn(LEGACY_INDEX, `${place}:${name}`) ? LEGACY_INDEX[`${place}:${name}`] : undefined;
const LEGACY_INDEX: Readonly<Record<string, LegacyOption>> = Object.fromEntries(LEGACY_OPTIONS.map((x) => [`${x.place}:${x.name}`, x]));

/** The text of an error for an option 0.1 had that is not where it was: names the replacement. `undefined` for a kept one (it is not an error). */
export const legacyText = (x: LegacyOption): IssueText | undefined => {
  if (x.status === "kept") return undefined;
  const what = x.place === "cli" ? `the flag ${x.name}` : `${x.name}`;
  const problem = x.place === "file" ? `${what} is 0.1's config file and is not read` : x.place === "config" ? `${what} was a key of 0.1's config and is not a key of this one` : x.place === "cli" ? `${what} was a flag of 0.1's build and is not one of this one` : `${what} was an option of 0.1's ${x.place === "target" ? "emit target" : "adapter"} and is not one of this one`;
  return { problem, fix: x.status === "dropped" ? `remove it: ${x.now}` : x.now, code: "config.legacy-option" };
};

/** The adapter-instance keys that were 0.1 target options and are errors on any instance (a package's own options are not 0.1's). */
export const legacyTargetText = (key: string): IssueText | undefined => {
  const x = legacyOption("target", key);
  return x && legacyText(x);
};
/** The same for an option of a built-in adapter. */
export const legacyAdapterText = (key: string, value?: unknown): IssueText | undefined => {
  if (key === "language" && value === "js") return { problem: 'language: "js" was an option of 0.1\'s styled-components adapter and is not one of this one', fix: "JS is the default: remove language", code: "config.legacy-option" };
  const x = legacyOption("adapter", key) ?? legacyOption("target", key);
  return x && legacyText(x);
};

/** The top-level config keys that were 0.1's, as `deny` texts. `raw` is a key again (a boolean: whether raw.js is written), so a 0.1 `raw` object is the boolean's type error. */
export const LEGACY_CONFIG_DENY: Readonly<Record<string, IssueText>> = Object.fromEntries(
  LEGACY_OPTIONS.filter((x) => x.place === "config" && x.name !== "raw").map((x) => [x.name, legacyText(x)!]),
);

/** The error for an option 0.1 had, as a message (a CLI flag, or a file name); `undefined` for an option that is kept or not 0.1's. */
export const legacyMessage = (place: LegacyPlace, name: string, at: Partial<Message> = {}): Message | undefined => {
  const x = legacyOption(place, name);
  const t = x && legacyText(x);
  return t && { code: "config.legacy-option", level: "error", path: "", problem: t.problem, fix: t.fix!, ...at };
};
