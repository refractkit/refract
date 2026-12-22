// Reads the 0.1 theme file (step 215a, Q1179, Q1195): `.json` is parsed with positions (core's `parseJson`); `.ts`, `.mts`, `.cts`, `.js`, `.mjs`, `.cjs` are imported with Node's own loader (Node 22.18+
// strips types). A 0.1 theme file imports `defineTheme` and `ref` from `@theme-registry/refract`, which is 0.2 core here: while the file loads, a module hook points those imports (from files next to
// the theme, never from a package) at a small stand-in of 0.1's helpers, so the theme loads as the plain data it is; the factories of 0.1's four adapter packages are stood in the same way, returning `{ __refractAdapter, options }`, so a config's targets are data (step 218). The theme is the default export or a named export that has a 0.1 key; a default
// export that is a 0.1 build config (`raw` and its targets) gives its `raw`.
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { dirname, extname } from "node:path";
import { pathToFileURL } from "node:url";
import { parseJson } from "@theme-registry/refract/build";
import type { Locator, Message } from "@theme-registry/refract/build";
import { isObj } from "./path.js";

export const THEME_EXTENSIONS = [".json", ".ts", ".mts", ".cts", ".js", ".mjs", ".cjs"] as const;
/** The top-level keys of a 0.1 raw theme (`library/packages/refract/src/core/rawTheme.ts`). */
export const OLD_TOP_KEYS: readonly string[] = ["extends", "breakpoints", "containers", "modes", "colors", "typography", "effects", "borders", "animation", "layout", "components", "globals", "utilities"];
/** The keys of 0.1's build config besides `raw` (`ThemeConfig`). */
export const CONFIG_KEYS: readonly string[] = ["parent", "scope", "targets", "media", "units", "baseFontSize", "shadesFollowModes", "types"];
const NAMED = ["raw", "theme", "rawTheme"];

/** A 0.1 build config around the raw theme: everything but `raw`, as plain data (an adapter is `{ __refractAdapter, options }`, see `STAND_INS`). */
export type OldConfig = Record<string, unknown>;
export type Loaded = { data: unknown; locate?: Locator; config?: OldConfig; shadesFollowModes?: boolean } | { problem: string; fix: string; messages?: Message[] };

const nativeImport = (url: string): Promise<Record<string, unknown>> => import(/* @vite-ignore */ url) as Promise<Record<string, unknown>>;

const names = (list: readonly string[]): string => `\`${list.join("`, `")}\``;
const STAND_IN = (extra: string): string => `
const no = (n) => () => { throw new Error("\`" + n + "\` is not available while migrating: the theme file is read as plain data, so call it in another file, or export the plain raw theme"); };
export const defineTheme = (x) => x;
export const ref = (path) => ({ ref: path });
export const local = (name) => ({ local: name });
export const join = (...parts) => ({ join: parts });
export const extendTheme = no("extendTheme");
export const removedPaths = no("removedPaths");
export const createTheme = no("createTheme");
export const defineAdapter = no("defineAdapter");
export const createNoopAdapter = no("createNoopAdapter");
export const assertRawTheme = no("assertRawTheme");
${extra}
export default {};
`;
const ROOT_URL = `data:text/javascript,${encodeURIComponent(STAND_IN(""))}`;
const BUILD_URL = `data:text/javascript,${encodeURIComponent(STAND_IN("export const defineConfig = (x) => x;"))}`;
/** 0.1's four adapter packages, each factory returning the data it was called with (step 218, Q1220): the config's targets then read as data, and migrate knows which adapter each is. */
const ADAPTER_FACTORIES: Readonly<Record<string, readonly [use: string, factory: string]>> = {
  "@theme-registry/refract-css": ["css", "createCssAdapter"],
  "@theme-registry/refract-scss": ["scss", "createScssAdapter"],
  "@theme-registry/refract-styled-components": ["styled-components", "createStyledComponentsAdapter"],
  "@theme-registry/refract-json": ["json", "createJsonAdapter"],
};
/** The 0.1 package each built-in adapter came from: `use` -> package name (the report names the ones to uninstall). */
export const OLD_ADAPTER_PACKAGES: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(ADAPTER_FACTORIES).map(([pkg, [use]]) => [use, pkg]));
const ADAPTER_URLS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(ADAPTER_FACTORIES).map(([pkg, [use, factory]]) => [pkg, `data:text/javascript,${encodeURIComponent(`export const ${factory} = (options = {}) => ({ __refractAdapter: ${JSON.stringify(use)}, options });\nexport default {};\n`)}`]),
);
const HOOK = `
import { existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
let dir = "";
export function initialize(data) { dir = data.dir; }
const SOURCE_EXT = [".ts", ".mts", ".js", ".mjs"];
const WITH_EXT = /\\.[cm]?[jt]s$|\\.json$/;
const isFile = (p) => { try { return existsSync(p) && statSync(p).isFile(); } catch { return false; } };
export async function resolve(specifier, context, next) {
  const adapters = ${JSON.stringify(ADAPTER_URLS)};
  const stand = specifier === "@theme-registry/refract" ? ${JSON.stringify(ROOT_URL)} : specifier === "@theme-registry/refract/build" ? ${JSON.stringify(BUILD_URL)} : Object.prototype.hasOwnProperty.call(adapters, specifier) ? adapters[specifier] : undefined;
  const from = context.parentURL;
  const ours = from !== undefined && from.startsWith(dir) && !from.includes("/node_modules/");
  if (stand !== undefined && ours) return { url: stand, format: "module", shortCircuit: true };
  // 0.1's documented config imports its theme without an extension (import { raw } from "./theme.raw"): try the source extensions, then an index file
  if (ours && specifier.startsWith(".") && !WITH_EXT.test(specifier)) {
    const base = fileURLToPath(new URL(specifier, from));
    const found = [...SOURCE_EXT.map((e) => base + e), ...SOURCE_EXT.map((e) => base + "/index" + e)].find(isFile);
    if (found !== undefined) return next(pathToFileURL(found).href, context);
  }
  return next(specifier, context);
}
`;
const registered = new Set<string>();
/** Points 0.1 core's imports from files under `dir` at the stand-in, for the rest of the process (a hook cannot be removed); one registration per folder. */
function standIn(dir: string): void {
  const url = `${pathToFileURL(dir).href}/`;
  if (registered.has(url)) return;
  registered.add(url);
  register(`data:text/javascript,${encodeURIComponent(HOOK)}`, { data: { dir: url } });
}

/** The theme a module exports: the default export or a named one (`raw`, `theme`, `rawTheme`, then any) that is an object with a 0.1 key; a 0.1 config gives its `raw` (and the config's keys). */
export function themeOf(mod: Record<string, unknown>): { data: unknown; config?: OldConfig; shadesFollowModes?: boolean } | { exports: string[]; why?: string } {
  const exported = Object.keys(mod).filter((k) => k !== "default");
  const order = [...(mod["default"] !== undefined ? ["default"] : []), ...NAMED.filter((n) => n in mod), ...exported.filter((k) => !NAMED.includes(k))];
  let why: string | undefined;
  for (const name of order) {
    const v = mod[name];
    if (!isObj(v)) continue;
    const keys = Object.keys(v);
    if (isObj(v["raw"]) && keys.some((k) => CONFIG_KEYS.includes(k))) return { data: v["raw"], config: Object.fromEntries(Object.entries(v).filter(([k]) => k !== "raw")), ...(v["shadesFollowModes"] === true && { shadesFollowModes: true }) };
    if (typeof v["raw"] === "string" && keys.some((k) => CONFIG_KEYS.includes(k))) why = `its \`raw\` is the path ${JSON.stringify(v["raw"])}: migrate that file`;
    else if (keys.some((k) => OLD_TOP_KEYS.includes(k))) return { data: v };
  }
  return { exports: ["default", ...exported].filter((k) => k !== "default" || mod["default"] !== undefined), ...(why !== undefined && { why }) };
}

export async function loadInput(path: string, shown: string): Promise<Loaded> {
  const ext = extname(path).toLowerCase();
  if (ext === ".json") {
    const parsed = parseJson(readFileSync(path, "utf8"), shown);
    if (parsed.data === undefined) return { problem: `${shown} is not valid JSON`, fix: "fix the JSON syntax", messages: parsed.messages };
    return { data: parsed.data, locate: parsed.locate };
  }
  if (!(THEME_EXTENSIONS as readonly string[]).includes(ext)) return { problem: `${shown} has no .json, .ts, .mts, .cts, .js, .mjs or .cjs extension to read it by`, fix: "pass the 0.1 raw theme as a JSON, TS or JS file" };
  let mod: Record<string, unknown>;
  try {
    standIn(dirname(path));
    mod = await nativeImport(pathToFileURL(path).href);
  } catch (e) {
    return {
      problem: `${shown} could not be loaded: ${e instanceof Error ? e.message.split("\n")[0]! : String(e)}`,
      fix: "the file loads with Node's own loader: use erasable TypeScript syntax only, name imports with their extension, and keep what it imports installed; 0.1's helpers (defineTheme, ref) and the factories of its four adapter packages are read as plain data; another adapter package must be installed, or export the raw theme without it",
    };
  }
  const found = themeOf(mod);
  if ("exports" in found)
    return {
      problem: `${shown} exports no 0.1 raw theme (it exports ${found.exports.length === 0 ? "nothing" : names(found.exports)}${found.why === undefined ? "" : `; ${found.why}`})`,
      fix: `export the raw theme (an object with colors, typography, layout, ... ) as the default export, or as \`raw\`, \`theme\` or \`rawTheme\``,
    };
  return { data: found.data, ...(found.config !== undefined && { config: found.config }), ...(found.shadesFollowModes === true && { shadesFollowModes: true }) };
}
