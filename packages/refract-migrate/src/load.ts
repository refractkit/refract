// Reads the 0.1 theme file (step 215a, Q1179, Q1195): `.json` is parsed with positions (core's `parseJson`); `.ts`, `.mts`, `.cts`, `.js`, `.mjs`, `.cjs` are imported with Node's own loader (Node 22.18+
// strips types). A 0.1 theme file imports `defineTheme` and `ref` from `@theme-registry/refract`, which is 0.2 core here: while the file loads, a module hook points those imports (from files next to
// the theme, never from a package) at a small stand-in of 0.1's helpers, so the theme loads as the plain data it is; the factories of 0.1's four adapter packages are stood in the same way, returning `{ __refractAdapter, options }`, so a config's targets are data (step 218). The theme is the default export or a named export that has a 0.1 key; a default
// export that is a 0.1 build config (`raw` and its targets) gives its `raw`.
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { register } from "node:module";
import { createRequire } from "node:module";
import { dirname, extname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseJson } from "@theme-registry/refract/build";
import type { Locator, Message } from "@theme-registry/refract/build";
import { isObj } from "./path.js";
import type { Dict } from "./types.js";

export const THEME_EXTENSIONS = [".json", ".ts", ".mts", ".cts", ".js", ".mjs", ".cjs"] as const;
/** The top-level keys of a 0.1 raw theme (`library/packages/refract/src/core/rawTheme.ts`). */
export const OLD_TOP_KEYS: readonly string[] = ["extends", "breakpoints", "containers", "modes", "colors", "typography", "effects", "borders", "animation", "layout", "components", "globals", "utilities"];
/** The keys of 0.1's build config besides `raw` (`ThemeConfig`). */
export const CONFIG_KEYS: readonly string[] = ["parent", "scope", "targets", "media", "units", "baseFontSize", "shadesFollowModes", "types"];
const NAMED = ["raw", "theme", "rawTheme"];

/** A 0.1 build config around the raw theme: everything but `raw`, as plain data (an adapter is `{ __refractAdapter, options }`, see `STAND_INS`). */
export type OldConfig = Record<string, unknown>;
export type Loaded = { data: unknown; locate?: Locator; config?: OldConfig; shadesFollowModes?: boolean; child?: true; parent?: string; standalone?: true; readded?: string[][]; replaced?: string[]; parent01?: Dict } | { problem: string; fix: string; messages?: Message[] };

const nativeImport = (url: string): Promise<Record<string, unknown>> => import(/* @vite-ignore */ url) as Promise<Record<string, unknown>>;

// a JSON module needs its import attribute; the call is built at run time so the bundle keeps the options
const nativeJson = (url: string): Promise<Record<string, unknown>> => (new Function("u", 'return import(u, { with: { type: "json" } })') as (u: string) => Promise<Record<string, unknown>>)(url);
const names = (list: readonly string[]): string => `\`${list.join("`, `")}\``;
const STAND_IN = (extra: string): string => `
const no = (n) => () => { throw new Error("\`" + n + "\` is not available while migrating: the theme file is read as plain data, so call it in another file, or export the plain raw theme"); };
export const defineTheme = (x) => x;
export const ref = (path) => ({ ref: path });
export const local = (name) => ({ local: name });
export const join = (...parts) => ({ join: parts });
export const extendTheme = (parent, ...patches) => {
  const MARK = "__refractMigrateChild";
  const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v) && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
  const VALUE_KEYS = ["ref", "local", "join", "external"];
  const mergeable = (v) => isObj(v) && !VALUE_KEYS.some((k) => k in v);
  let readded = [];
  const into = (base, patch, path) => {
    const out = { ...base };
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined || key === MARK) continue;
      // a value that replaces a null an earlier patch wrote: 0.1 replaced the parent's whole, so the place is kept
      if (key in out && out[key] === null && value !== null) readded.push([...path, key]);
      out[key] = mergeable(out[key]) && mergeable(value) ? into(out[key], value, [...path, key]) : value;
    }
    return out;
  };
  // a parent that is itself an extendTheme result (a chain, or the nested form) brings its patches: the root parent stays the parent
  const inner = isObj(parent) && MARK in parent ? parent[MARK] : undefined;
  const all = [...(inner ? inner.patches : []), ...patches.filter((p) => isObj(p))];
  const merged = all.reduce((acc, p) => into(acc, p, []), {});
  // this call's own patches alone, for the nulls they re-add (a leaf that extends a mid file writes only these)
  const mine = patches.filter((p) => isObj(p));
  const keep = readded;
  readded = [];
  mine.reduce((acc, p) => into(acc, p, []), {});
  const ownReadded = readded;
  readded = keep;
  // an enumerable key, so a spread keeps it (migrate strips it); the levels are the calls, innermost first, each with the parent it was given
  merged[MARK] = { parent: inner ? inner.parent : parent, patches: all, readded, levels: [...(inner ? inner.levels : []), { parent, patches: mine, readded: ownReadded }] };
  return merged;
};
export const removedPaths = no("removedPaths");
export const createTheme = no("createTheme");
export const defineAdapter = no("defineAdapter");
export const createNoopAdapter = no("createNoopAdapter");
export const assertRawTheme = no("assertRawTheme");
${extra}
export default {};
`;
const ROOT_URL = `data:text/javascript,${encodeURIComponent(STAND_IN(""))}`;
/** 0.1's naming helper (`naming: shortNames()` of an adapter's options): data, so a config that imports it loads; 0.2's names are the catalogue's, and the report lists what the option renamed. */
const NAMING_URL = `data:text/javascript,${encodeURIComponent("export const shortNames = (options = {}) => ({ __shortNames: options });\nexport default {};\n")}`;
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
import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
let dir = "";
let wantFile = "";
const SOURCE_EXT = [".ts", ".mts", ".js", ".mjs"];
const WITH_EXT = /\\.[cm]?[jt]s$|\\.json$/;
const isFile = (p) => { try { return existsSync(p) && statSync(p).isFile(); } catch { return false; } };
let want = {};
let wantAt = 0;
export function initialize(data) { dir = data.dir; wantFile = data.wantFile; }
export async function load(url, context, next) {
  const r = await next(url, context);
  if (!url.startsWith(dir) || url.includes("/node_modules/") || r.source == null) return r;
  try {
    const m = statSync(wantFile).mtimeMs;
    if (m !== wantAt) { want = JSON.parse(readFileSync(wantFile, "utf8")); wantAt = m; }
  } catch { return r; }
  const names = want[url];
  if (names === undefined) return r;
  let text = typeof r.source === "string" ? r.source : Buffer.from(r.source).toString("utf8");
  // a theme written as only a default export, imported by name (import { base } from "./base.ts"): the same object, also by that name
  const missing = names.filter((n) => !new RegExp("export\\\\s+(?:const|let|var|function)\\\\s+" + n + "\\\\b|export\\\\s*\\{[^}]*\\\\b" + n + "\\\\b").test(text));
  if (missing.length === 0 || !/^export\\s+default\\s/m.test(text)) return r;
  text = text.replace(/^export\\s+default\\s/m, "const __refractDefault = ") + "\\nexport default __refractDefault;\\n" + missing.map((n) => "export const " + n + " = __refractDefault;").join("\\n") + "\\n";
  return { ...r, source: text, shortCircuit: true };
}
export async function resolve(specifier, context, next) {
  const adapters = ${JSON.stringify(ADAPTER_URLS)};
  const stand = specifier === "@theme-registry/refract" ? ${JSON.stringify(ROOT_URL)} : specifier === "@theme-registry/refract/build" ? ${JSON.stringify(BUILD_URL)} : specifier === "@theme-registry/refract/naming" ? ${JSON.stringify(NAMING_URL)} : Object.prototype.hasOwnProperty.call(adapters, specifier) ? adapters[specifier] : undefined;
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
/** The names a theme file imports from its neighbours (`import { base } from "./parent.ts"`), for the load hook: a file written as only a default export (migrate's own output) also exports its object by that name. */
const WANT_FILE = join(tmpdir(), `refract-migrate-want-${process.pid}.json`);
const SOURCE_EXT = [".ts", ".mts", ".js", ".mjs"];
function wantNames(path: string, text: string | undefined): void {
  if (text === undefined) return;
  const want = ((): Record<string, string[]> => {
    try {
      return JSON.parse(readFileSync(WANT_FILE, "utf8")) as Record<string, string[]>;
    } catch {
      return {};
    }
  })();
  for (const imp of importsOf(text)) {
    if (!imp.spec.startsWith(".") || imp.exported === "default" || imp.exported === "*") continue;
    const base = resolve(dirname(path), imp.spec);
    const file = [base, ...SOURCE_EXT.map((e) => base + e), ...SOURCE_EXT.map((e) => join(base, `index${e}`))].find((f) => extname(f) !== "" && existsSync(f));
    if (file === undefined) continue;
    const url = pathToFileURL(file).href;
    want[url] = [...new Set([...(want[url] ?? []), imp.exported])];
  }
  writeFileSync(WANT_FILE, JSON.stringify(want));
}
process.on("exit", () => {
  try {
    unlinkSync(WANT_FILE);
  } catch {
    // never written
  }
});
/** Points 0.1 core's imports from files under `dir` at the stand-in, for the rest of the process (a hook cannot be removed); one registration per folder. */
function standIn(dir: string): void {
  const url = `${pathToFileURL(dir).href}/`;
  if (registered.has(url)) return;
  registered.add(url);
  register(`data:text/javascript,${encodeURIComponent(HOOK)}`, { data: { dir: url, wantFile: WANT_FILE } });
}

/** The key the loader's `extendTheme` tags its result with: the root parent and every patch, in order. Enumerable, so a spread of the result keeps it. */
export const CHILD_MARK = "__refractMigrateChild";
export interface ChildTag {
  parent: unknown;
  patches: Dict[];
  /** The places a patch put a value over a null an earlier patch wrote (0.1 replaced the parent's whole there). */
  readded: string[][];
  /** One entry per `extendTheme` call, innermost first: the object the call was given as its parent, and its own patches. */
  levels: { parent: unknown; patches: Dict[]; readded: string[][] }[];
}
const tagOf = (v: unknown): ChildTag | undefined => (isObj(v) && isObj(v[CHILD_MARK]) ? (v[CHILD_MARK] as unknown as ChildTag) : undefined);
const stripTag = (v: Dict): Dict => Object.fromEntries(Object.entries(v).filter(([k]) => k !== CHILD_MARK));

const isPlain = (v: unknown): v is Dict => isObj(v) && !Array.isArray(v);
const VALUE_KEYS = ["ref", "local", "join", "external"];
const mergeable = (v: unknown): v is Dict => isPlain(v) && !VALUE_KEYS.some((k) => k in v);
/** `null` stays where it is a value of its own: a field of a recipe variant, or a pseudo block of one (0.1's `core/extendTheme.ts`). */
const keepsNull = (path: readonly string[]): boolean => {
  const at = path.lastIndexOf("variants");
  if (at < 0 || !path.slice(0, at).some((p) => p === "recipes" || p === "elements")) return false;
  const rest = path.slice(at + 2);
  return rest.length === 1 || (rest.length === 2 && rest[0] === "pseudo");
};
function mergeInto(parent: Dict, patch: Dict, path: readonly string[], keepAllNull = false): Dict {
  const out: Dict = { ...parent };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    const at = [...path, key];
    if (value === null) {
      if (keepAllNull || keepsNull(at)) out[key] = null;
      else delete out[key];
      continue;
    }
    const base = out[key];
    out[key] = mergeable(base) && mergeable(value) ? mergeInto(base, value, at, keepAllNull) : value;
  }
  return out;
}
/** 0.1's own merge of a parent and patches (`extendTheme`, data only): objects merge to any depth, values and arrays replace, `null` removes. A child whose parent cannot be named is written as this. */
export const mergeFull = (parent: Dict, patches: readonly Dict[]): Dict => patches.reduce((acc, p) => mergeInto(acc, p, []), parent);

const SPEC = /\bimport\s+(?:type\s+)?([^;]*?)\s+from\s+(["'])([^"']+)\2/g;
/** Every name an `import` line of the file binds, with its module specifier and the export it reads (`default`, a name, or `*`). */
export function importsOf(text: string): { local: string; spec: string; exported: string }[] {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  const out: { local: string; spec: string; exported: string }[] = [];
  for (const m of code.matchAll(SPEC)) {
    const clause = m[1]!;
    const braces = /\{([^}]*)\}/.exec(clause);
    for (const n of braces === null ? [] : braces[1]!.split(",").map((x) => x.trim().replace(/^type\s+/, "")).filter((x) => x !== "")) {
      const parts = n.split(/\s+as\s+/);
      out.push({ local: parts[1] ?? parts[0]!, spec: m[3]!, exported: parts[0]! });
    }
    const rest = clause.replace(/\{[^}]*\}/, "").split(",").map((x) => x.trim()).filter((x) => x !== "");
    for (const r of rest) {
      const ns = /^\*\s+as\s+([\w$]+)$/.exec(r);
      if (ns !== null) out.push({ local: ns[1]!, spec: m[3]!, exported: "*" });
      else out.push({ local: r, spec: m[3]!, exported: "default" });
    }
  }
  return out;
}

/** The file or package a module specifier of `from` names, as a URL (undefined when it resolves to nothing). */
function urlOf(from: string, spec: string): string | undefined {
  try {
    return spec.startsWith(".") || isAbsolute(spec) ? pathToFileURL(resolve(dirname(from), spec)).href : pathToFileURL(createRequire(from).resolve(spec)).href;
  } catch {
    return undefined;
  }
}
/**
 * What names the tagged parent in a file (Q1270): the import whose export is that very object (the specifier, or the absolute path of a relative one so it reads from anywhere). An import of another `extendTheme` result with the
 * same root parent is a chain: the root is looked for in that file, so a chain written over several files names the one parent they all extend. undefined when no import names it (a local object, an expression).
 */
async function parentSpecifier(path: string, text: string, tag: ChildTag, depth = 0): Promise<string | undefined> {
  if (depth > 8) return undefined;
  for (const imp of importsOf(text)) {
    if (imp.exported === "*") continue;
    const url = urlOf(path, imp.spec);
    if (url === undefined) continue;
    let mod: Record<string, unknown>;
    try {
      mod = url.endsWith(".json") ? await nativeJson(url) : await nativeImport(url);
    } catch {
      continue;
    }
    const value = mod[imp.exported];
    if (value === tag.parent) return imp.spec.startsWith(".") ? resolve(dirname(path), imp.spec) : imp.spec;
    const inner = tagOf(value);
    if (inner !== undefined && inner.parent === tag.parent && url.startsWith("file:")) {
      const file = fileURLToPath(url);
      const inText = ((): string | undefined => {
        try {
          return readFileSync(file, "utf8");
        } catch {
          return undefined;
        }
      })();
      const found = inText === undefined ? undefined : await parentSpecifier(file, inText, tag, depth + 1);
      if (found !== undefined) return found;
    }
  }
  return undefined;
}

/** The theme a module exports: the default export or a named one (`raw`, `theme`, `rawTheme`, then any) that is an object with a 0.1 key; a 0.1 config gives its `raw` (and the config's keys). An `extendTheme` result (or its spread, or a config's `raw`) carries its tag: the data is what the patches say, and the tag is the parent and the patches. */
export function themeOf(mod: Record<string, unknown>): { data: unknown; config?: OldConfig; shadesFollowModes?: boolean; tag?: ChildTag } | { exports: string[]; why?: string } {
  const exported = Object.keys(mod).filter((k) => k !== "default");
  const order = [...(mod["default"] !== undefined ? ["default"] : []), ...NAMED.filter((n) => n in mod), ...exported.filter((k) => !NAMED.includes(k))];
  let why: string | undefined;
  for (const name of order) {
    const v = mod[name];
    if (!isObj(v)) continue;
    const keys = Object.keys(v);
    if (isObj(v["raw"]) && keys.some((k) => CONFIG_KEYS.includes(k))) {
      const tag = tagOf(v["raw"]);
      return { data: tag === undefined ? v["raw"] : stripTag(v["raw"] as Dict), ...(tag !== undefined && { tag }), config: Object.fromEntries(Object.entries(v).filter(([k]) => k !== "raw")), ...(v["shadesFollowModes"] === true && { shadesFollowModes: true }) };
    }
    if (typeof v["raw"] === "string" && keys.some((k) => CONFIG_KEYS.includes(k))) why = `its \`raw\` is the path ${JSON.stringify(v["raw"])}: migrate that file`;
    else if (keys.some((k) => OLD_TOP_KEYS.includes(k)) || tagOf(v) !== undefined) {
      const tag = tagOf(v);
      return tag === undefined ? { data: v } : { data: stripTag(v), tag };
    }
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
  let text: string | undefined;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    text = undefined;
  }
  try {
    standIn(dirname(path));
    wantNames(path, text);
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
  const common = { ...(found.config !== undefined && { config: found.config }), ...(found.shadesFollowModes === true && { shadesFollowModes: true }) };
  if (found.tag === undefined) return { data: found.data, ...common };
  // a child: the import that names the parent (by identity) is its `extends`: the nearest call whose parent the file imports (a leaf that extends a mid file writes only its own patches); with none, 0.1's own merge is the theme
  const levels = found.tag.levels;
  let at = -1;
  let parent: string | undefined;
  for (let k = levels.length - 1; k >= 0 && parent === undefined && text !== undefined; k--) {
    parent = await parentSpecifier(path, text, { ...found.tag, parent: levels[k]!.parent });
    if (parent !== undefined) at = k;
  }
  // a top-level key written beside a spread of the result replaces what the patches made of it (and the parent's whole key): 0.1's object spread, not its merge
  const patched = found.tag.patches.reduce((acc, p) => mergeInto(acc, p, [], true), {} as Dict);
  const fd = found.data as Dict;
  const replaced = Object.keys(fd).filter((k) => JSON.stringify(fd[k]) !== JSON.stringify(patched[k]));
  const own = at > 0 ? levels.slice(at).flatMap((l) => l.patches) : found.tag.patches;
  const ownData = at > 0 ? own.reduce((acc, p) => mergeInto(acc, p, [], true), {} as Dict) : fd;
  if (at > 0) for (const k of replaced) ownData[k] = fd[k];
  const ownReadded = at > 0 ? levels.slice(at).flatMap((l) => l.readded) : found.tag.readded;
  const tail = { readded: ownReadded, ...(replaced.length > 0 && { replaced }) };
  if (parent !== undefined) {
    // what the direct parent is as 0.1 data: the root and every patch below this call's own (a chain's mid file)
    const root = levels[at]!.parent;
    const below = at > 0 ? mergeFull(isObj(found.tag.parent) ? (found.tag.parent as Dict) : {}, levels.slice(0, at).flatMap((l) => l.patches)) : isObj(root) ? stripTag(root as Dict) : undefined;
    return { data: ownData, child: true, parent, ...(below !== undefined && !("format" in below) && { parent01: below }), ...tail, ...common };
  }
  // a parent that is a 0.2 theme no import names (a package read another way): the patches are the child, and `extends` is for --parent to name
  if (!isObj(found.tag.parent) || "format" in found.tag.parent) return { data: found.data, child: true, ...tail, ...common };
  const merged = mergeFull(found.tag.parent, found.tag.patches);
  for (const k of replaced) merged[k] = fd[k];
  return { data: merged, standalone: true, ...common };
}
