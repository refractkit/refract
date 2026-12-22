// Reads the 0.1 theme file (step 215a, Q1179, Q1195): `.json` is parsed with positions (core's `parseJson`); `.ts`, `.mts`, `.cts`, `.js`, `.mjs`, `.cjs` are imported with Node's own loader (Node 22.18+
// strips types). A 0.1 theme file imports `defineTheme` and `ref` from `@theme-registry/refract`, which is 0.2 core here: while the file loads, a module hook points those imports (from files next to
// the theme, never from a package) at a small stand-in of 0.1's helpers, so the theme loads as the plain data it is. The theme is the default export or a named export that has a 0.1 key; a default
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

export type Loaded = { data: unknown; locate?: Locator; config?: string[]; shadesFollowModes?: boolean } | { problem: string; fix: string; messages?: Message[] };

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
const HOOK = `
let dir = "";
export function initialize(data) { dir = data.dir; }
export async function resolve(specifier, context, next) {
  const stand = specifier === "@theme-registry/refract" ? ${JSON.stringify(ROOT_URL)} : specifier === "@theme-registry/refract/build" ? ${JSON.stringify(BUILD_URL)} : undefined;
  const from = context.parentURL;
  if (stand !== undefined && from !== undefined && from.startsWith(dir) && !from.includes("/node_modules/")) return { url: stand, format: "module", shortCircuit: true };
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
export function themeOf(mod: Record<string, unknown>): { data: unknown; config?: string[]; shadesFollowModes?: boolean } | { exports: string[]; why?: string } {
  const exported = Object.keys(mod).filter((k) => k !== "default");
  const order = [...(mod["default"] !== undefined ? ["default"] : []), ...NAMED.filter((n) => n in mod), ...exported.filter((k) => !NAMED.includes(k))];
  let why: string | undefined;
  for (const name of order) {
    const v = mod[name];
    if (!isObj(v)) continue;
    const keys = Object.keys(v);
    if (isObj(v["raw"]) && keys.some((k) => CONFIG_KEYS.includes(k))) return { data: v["raw"], config: keys.filter((k) => k !== "raw"), ...(v["shadesFollowModes"] === true && { shadesFollowModes: true }) };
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
      fix: "the file loads with Node's own loader: use erasable TypeScript syntax only, name imports with their extension, and keep what it imports installed; 0.1's helpers (defineTheme, ref) are read as plain data, an adapter package is not available (export the raw theme without it)",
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
