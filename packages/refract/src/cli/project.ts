// project: loading a project the way `build` and `check` do, without writing (step 195, M1.T8.S6; ADR 0011 decision 8). `loadThemes` reads the config, its adapters, the content scan, every theme entry with its include
// files and partials, and builds each theme in memory; the build/check/dev run in `index.ts` prints, compares or writes what it returns, and `loadProject` (`./node`) hands the models to a tool. `modelOnly` is the tool's
// mode (`loadProject({ manifest: true })`, step 196, also parses each theme's in-memory manifest, the one `check --list` reads names from): no adapter is loaded, no content scan runs and no output is sized (a model does not depend on them), and `theme` picks one theme by its name. The helpers are the loader's; `index.ts` imports what it prints with.
import { existsSync, readFileSync, statSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { createRequire } from "node:module";
import { brotliCompressSync, constants as zlibConstants, gzipSync } from "node:zlib";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { build, mergeIncludes, packageFiles, parseJson } from "../build.js";
import type { BuildResult, Locator, ReportedFacts, ScanText } from "../build.js";
import { checkConfig, CONFIG_DEFAULTS, resolveConfig } from "../config.js";
import type { Message, RefractConfig, ResolvedConfig, ResolvedTheme } from "../config.js";
import { adapterDir, coreClaims, importerCodes, importers } from "./commands.js";
import { at as atConfig, CONFIG_FILES, loadConfig } from "./config.js";
import type { LoadedConfig } from "./config.js";
import { importConfigModule } from "./load-module.js";
import { makeLoad } from "./extends-loader.js";
import { startLoader } from "./fresh-loader.js";
import { expandIncludes } from "./include.js";
import { resolvePackage } from "./extends-loader.js";
import { judged, makeNearest, merged, printedOf } from "./nearest.js";
import { runnerOf } from "./init.js";
import { mediaFix, readsInMediaQuery, STYLE_FILE, unknownVariables } from "./check.js";
import { contentGlobs, projectFolders, scanAll, scanText } from "./scan.js";
import { sharedClassProblems } from "./shared-classes.js";
import { markupNames, markupProblems } from "./markup.js";
import { attributeName, className } from "../adapter.js";
import { unknownFiles } from "./unknown.js";
import type { JudgedTheme } from "./unknown.js";
import type { OverrideTable, Scan, ScanCache } from "./scan.js";
import type { Sources } from "./watch.js";
import type { ThemeModel } from "../query.js";
import type { ThemeSummary } from "./index.js";

const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? "" : "s"}`;
const usage = (problem: string, fix: string, level: Message["level"] = "error"): Message => ({ code: "cli.usage", level, path: "", problem, fix });

/** The output folders of the themes, relative to the project with `/` separators (a path the scan and the include globs compare as text). */
/** Whether an import path names the theme's own `fonts.css`: `@refract-theme/fonts.css`, a path that ends in `<out folder>/fonts.css`, or the theme's alias or package name with `/fonts.css`. */
export function ownFontsImport(t: { out?: string; packageDir?: string; alias?: string; package?: string }): (spec: string) => boolean {
  const folders = [t.out, t.packageDir].filter((f): f is string => f !== undefined && f !== "").map((f) => f.replace(/\\/g, "/").replace(/^(?:\.\/)+/, "").replace(/\/+$/, ""));
  const names = ["@refract-theme", ...[t.alias, t.package].filter((x): x is string => x !== undefined && x !== "")];
  return (spec) => {
    const s = spec.replace(/\\/g, "/");
    return names.some((n) => s === `${n}/fonts.css`) || folders.some((f) => s === `${f}/fonts.css` || s.endsWith(`/${f}/fonts.css`));
  };
}
/** Whether an import in a file of the project is of the theme's output: `@refract-theme/…`, an alias or a package name of the config, or a path into an output folder (`isOutput(spec, file)`, `file` relative to `cwd`). */
export function outputImport(cwd: string, rc: ResolvedConfig): (spec: string, file: string) => boolean {
  const folders = outputFolders(cwd, rc).map((f) => f.replace(/^(?:\.\/)+/, "").replace(/\/+$/, "")).filter((f) => f !== "" && f !== ".");
  const names = ["@refract-theme", ...rc.themes.flatMap((t) => [t.alias, t.package])].filter((x): x is string => x !== undefined && x !== "");
  const inside = (p: string, f: string): boolean => p === f || p.startsWith(`${f}/`);
  return (spec, file) => {
    const s = spec.replace(/\\/g, "/");
    if (names.some((n) => inside(s, n))) return true;
    const at = /^\.\.?(?:\/|$)/.test(s) ? relative(cwd, resolve(cwd, dirname(file), s)).split(sep).join("/") : undefined;
    // a path from the project's root, or behind an alias of the bundler's own (`~/refract/…`, `@/refract/…`)
    return folders.some((f) => (at !== undefined ? inside(at, f) : inside(s, f) && s !== f) || (at === undefined && `${s}/`.includes(`/${f}/`)));
  };
}
export const outputFolders = (cwd: string, rc: ResolvedConfig): string[] => rc.themes.flatMap((x) => [x.out, x.packageDir]).filter((f): f is string => f !== undefined).map((f) => (isAbsolute(f) ? relative(cwd, f) : f).split(sep).join("/"));

/** What a watch run read of each scanned file (by size and modified time), so a rebuild reads only the files that changed. */
export const scanCache: ScanCache = new Map();

export const readPackageName = (cwd: string): { name?: string } | undefined => {
  try {
    const v = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8")) as { name?: unknown };
    return typeof v.name === "string" ? { name: v.name } : {};
  } catch {
    return undefined;
  }
};


/** The `use` values that are a first-party adapter's short name: core's table of them, as the config check reads it. */
export const SHORT_NAMES = ["css", "scss", "styled-components", "json", "dtcg", "react-native", "swift", "kotlin"];
/** What an adapter name stands for, in the order it is tried: a short name is `@refractkit/<name>`; a path or a package name is itself. */
export const adapterPackages = (use: string): string[] => (SHORT_NAMES.includes(use) ? [`@refractkit/${use}`] : [use]);
/** The package a person installs for an adapter: the first of `adapterPackages` (a short name is `@refractkit/<name>`), so a message's `problem` and `fix` name one spelling. */
export const installable = (use: string): string => adapterPackages(use)[0]!;

/** What `adapter.not-installed` says in brackets: the package, and where it was looked for (`adapterDir`: as Node looks, up to the file system root). */
const packageLookedFor = (cwd: string, pkg: string): string => `(the package is ${pkg}, looked for in node_modules of ${resolve(cwd)} and of every folder above it)`;

/** The file a package folder loads as: its `exports["."]` under the conditions in `order`, else `module`, `main`, `index.js`. */
export function entryOf(dir: string, order: readonly string[] = ["import", "node", "default", "require"]): string | undefined {
  try {
    const json = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { exports?: unknown; module?: string; main?: string };
    const pick = (x: unknown): string | undefined => {
      if (typeof x === "string") return x;
      if (typeof x !== "object" || x === null) return undefined;
      for (const k of order) {
        const v = pick((x as Record<string, unknown>)[k]);
        if (v !== undefined) return v;
      }
      return undefined;
    };
    const ex = json.exports;
    const rel = pick(typeof ex === "object" && ex !== null && "." in ex ? (ex as Record<string, unknown>)["."] : ex) ?? json.module ?? json.main ?? "index.js";
    return resolve(dir, rel);
  } catch {
    return undefined;
  }
}

/** The one place a dynamic import is made: Node's own `import()` of a file URL. */
export const nativeImport = (url: string): Promise<{ default?: unknown }> => import(/* @vite-ignore */ url) as Promise<{ default?: unknown }>;

/**
 * Imports each named adapter from the project. A name that is not installed is left out (`build` reports it as a failed instance); one that throws while it loads is one
 * `adapter.failed`, and its `adapter.not-installed` is dropped. Returns the adapters by `use`, and the `use` values that failed.
 */
export async function loadAdapters(cwd: string, uses: readonly string[], messages: Message[]): Promise<{ adapters: Record<string, unknown>; failed: Set<string> }> {
  const found: Record<string, unknown> = {};
  const failed = new Set<string>();
  for (const use of uses) {
    let file: string | undefined;
    let cjs: string | undefined;
    if (use.startsWith(".") || isAbsolute(use)) file = existsSync(resolve(cwd, use)) ? resolve(cwd, use) : undefined;
    else
      for (const p of adapterPackages(use)) {
        const dir = adapterDir(cwd, p);
        file = dir === undefined ? undefined : entryOf(dir);
        if (file !== undefined) {
          cjs = entryOf(dir!, ["require", "node", "default", "import"]);
          break;
        }
      }
    if (file === undefined) {
      // a path that is no file is its own fault; a package name that resolves nowhere is "not installed" (build says so)
      if (use.startsWith(".") || isAbsolute(use)) {
        failed.add(use);
        messages.push({ code: "adapter.failed", level: "error", path: "adapters", problem: `the adapter file ${JSON.stringify(use)} does not exist (looked in ${resolve(cwd, use)})`, fix: "correct the path in use, or remove the instance" });
      }
      continue;
    }
    try {
      // a package's CommonJS build first, through `require`: an ES build in a package with no `"type"` makes Node print a warning on every run. A module `require` cannot
      // load (an ES module with a top-level await, or one only the "import" condition names) goes through `import()`.
      let loaded: { default?: unknown } | undefined;
      if (cjs !== undefined && !cjs.endsWith(".mjs")) {
        try {
          loaded = createRequire(join(cwd, "package.json"))(cjs) as { default?: unknown };
        } catch (e) {
          const c = (e as { code?: string }).code;
          if (c !== "ERR_REQUIRE_ESM" && c !== "ERR_REQUIRE_ASYNC_MODULE") throw e;
        }
      }
      const mod = loaded ?? (await nativeImport(pathToFileURL(file).href));
      const d = mod.default as { default?: unknown } | undefined;
      // the default export, else the named export that carries the adapter's short name (`json` in refract-json, `styledComponents` for styled-components)
      const named = (mod as Record<string, unknown>)[use] ?? (mod as Record<string, unknown>)[use.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())];
      found[use] = d !== null && d !== undefined && typeof d === "object" && d.default !== undefined ? d.default : (d ?? named);
      if (found[use] === undefined) {
        const camel = use.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
        const names = use.startsWith(".") || isAbsolute(use) || use.startsWith("@") ? "" : `, then an export named ${[...new Set([use, camel])].map((n) => JSON.stringify(n)).join(" or ")}`;
        failed.add(use);
        messages.push({ code: "adapter.failed", level: "error", path: "adapters", problem: `${JSON.stringify(use)} loaded, but it exports no adapter: looked for the default export${names}`, fix: "export the adapter as the default export (export default defineAdapter({ … }))" });
      }
    } catch (e) {
      failed.add(use);
      messages.push({ code: "adapter.failed", level: "error", path: "adapters", problem: `the adapter ${JSON.stringify(use)} could not be loaded: ${e instanceof Error ? e.message.split("\n")[0]! : String(e)}`, fix: "reinstall the package, or remove the instance" });
    }
  }
  return { adapters: found, failed };
}

/**
 * The default css instance of an `adapters: []` build, for the declarations of the theme's folder: its config, its resolved form, its loaded adapter, and what loading it said. The declarations are the css
 * adapter's whatever the apps print with: another adapter's declarations (SCSS, styled-components, native) are later work (M2). Without the css adapter the declarations cannot be made: an error naming the package.
 */
async function typesOnlyCss(cwd: string, config: RefractConfig, more: { packageJson?: { name?: string }; defaultTheme?: string }): Promise<{ config: RefractConfig; rc: ResolvedConfig; adapters: Record<string, unknown>; name: string; messages: Message[] } | undefined> {
  const full = { ...config, adapters: [{ use: "css" }] } as RefractConfig;
  const resolved = resolveConfig(full, { dir: cwd, ...more, codes: false });
  if (resolved.config === undefined || resolved.config.adapters[0] === undefined) return undefined;
  const messages: Message[] = [];
  const { adapters, failed } = await loadAdapters(cwd, ["css"], messages);
  if (adapters["css"] === undefined && !failed.has("css")) messages.push({ code: "adapter.not-installed", level: "error", path: "adapters", problem: `adapters: [] writes the declarations of @refract-theme/…, which come from the css adapter, and it is not installed ${packageLookedFor(cwd, installable("css"))}`, fix: `install it: npm install -D ${installable("css")}` });
  return { config: full, rc: resolved.config, adapters, name: resolved.config.adapters[0].name, messages };
}

export const usesOf = (list: readonly unknown[]): string[] =>
  list.flatMap((a) => (typeof a === "string" ? [a] : typeof a === "object" && a !== null && typeof (a as { use?: unknown }).use === "string" ? [(a as { use: string }).use] : []));

export interface ThemeSource {
  raw: unknown;
  json: boolean;
  file?: string;
  locate?: Locator;
  messages: Message[];
}
let themeLoads = 0;
export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** A message about a JSON include file gets the line of its path in that file. */
export const placeOwn = (m: Message, locators: ReadonlyMap<string, Locator>): Message => {
  const at = m.file === undefined || m.line !== undefined ? undefined : locators.get(m.file)?.(m.path, "key");
  return at === undefined ? m : { ...m, line: at.line, col: at.col };
};

/** Whether a child's `extends` names this theme: the theme's file (a path from the child's folder), the entry's name, or an object equal to the theme as written. */
export function extendsParent(cwd: string, ext: unknown, childFile: string | undefined, parent: ResolvedTheme, parentSrc: ThemeSource): boolean {
  if (typeof ext === "string") {
    if (ext === parent.name || (typeof parent.theme === "string" && ext === parent.theme && isPackageSpec(cwd, ext))) return true;
    return typeof parent.theme === "string" && childFile !== undefined && resolve(cwd, dirname(childFile), ext) === themeFile(cwd, parent.theme);
  }
  return isDeepStrictEqual(ext, parentSrc.raw);
}
/** An include file of a child that repeats a name an include file of its parent wrote: `config.include-duplicate` naming both files. */
export function repeated(parent: string, parentOrigins: Readonly<Record<string, string>>, child: string, childOrigins: Readonly<Record<string, string>>, messages: Message[], locators: ReadonlyMap<string, Locator>): void {
  for (const [key, file] of Object.entries(childOrigins)) {
    const first = parentOrigins[key];
    if (first === undefined) continue;
    messages.push(placeOwn({ code: "config.include-duplicate", level: "error", path: key, problem: `${key} is written in ${first} (included by ${parent}) and in ${file} (included by ${child})`, fix: `keep it in one file: remove it from ${file} or from ${first}`, file, sources: [{ path: key, theme: first }] }, locators));
  }
}
/** Expands, reads and merges the include files of a theme entry (a theme, an island or a brand-mode child) into its raw theme. Each file is read in its own format. */
export async function withIncludes(cwd: string, rc: ResolvedConfig, t: ResolvedTheme, src: ThemeSource, messages: Message[], locators: Map<string, Locator>, sources?: Sources, never: Never = NOTHING): Promise<{ raw: {} | null; files: string[]; origins: Record<string, string> }> { // eslint-disable-line @typescript-eslint/no-empty-object-type
  const raw = src.raw as {} | null; // eslint-disable-line @typescript-eslint/no-empty-object-type
  if (t.include.length === 0) return { raw, files: [], origins: {} };
  const outFolders = outputFolders(cwd, rc);
  const expanded = expandIncludes(cwd, t.include, outFolders, rc.themes.indexOf(t), { quiet: t.includeDefault, leave: [...never.files, ...(src.file !== undefined ? [src.file] : [])] });
  messages.push(...expanded.messages);
  sources?.includeEntries(cwd, t.include);
  const read: { file: string; raw: unknown; json: boolean }[] = [];
  for (const f of expanded.files) {
    const inc = await readFile(cwd, f, "include", sources);
    messages.push(...inc.messages);
    if (inc.raw === undefined) continue;
    read.push({ file: f, raw: inc.raw, json: inc.json });
    if (inc.locate !== undefined) locators.set(f, inc.locate);
  }
  const merged = mergeIncludes(raw, read, { ...(src.file !== undefined && { file: src.file }), json: src.json });
  messages.push(...merged.messages.map((m) => placeOwn(m, locators)));
  return { raw: merged.theme as {} | null, files: read.map((x) => x.file), origins: merged.origins }; // eslint-disable-line @typescript-eslint/no-empty-object-type
}
/** What is never a partial: every theme file of the config, every file an `extends` names as a path, and every project file a theme file imports (an `extends: base` import, however it is spread or wrapped): the loader says which it loaded. Absolute paths. */
export interface Never {
  files: string[];
}
export const NOTHING: Never = { files: [] };
export async function neverPartials(cwd: string, rc: ResolvedConfig): Promise<Never> {
  const found = new Set<string>();
  const loader = startLoader(cwd);
  try {
    for (const t of rc.themes) {
      if (typeof t.theme !== "string") continue;
      const file = themeFile(cwd, t.theme);
      if (file === undefined) continue;
      found.add(file);
      if (!existsSync(file)) continue;
      const loaded = await loader.load(file);
      // an `extends` given as a path
      let cur = file;
      let raw: unknown = "data" in loaded ? loaded.data : undefined;
      for (let n = 0; n < 20 && isRecord(raw) && typeof raw["extends"] === "string"; n++) {
        const next = resolve(dirname(cur), raw["extends"]);
        if (found.has(next) || !existsSync(next) || !statSync(next).isFile()) break;
        found.add(next);
        const more = await loader.load(next);
        cur = next;
        raw = "data" in more ? more.data : undefined;
      }
    }
    for (const f of loader.loaded.keys()) found.add(f);
  } finally {
    await loader.close();
  }
  return { files: [...found] };
}
/** These theme files and, for a `.json` one, the files its `extends` chain names: the loader of `neverPartials` imports modules, so it follows no chain out of a `.json`. */
function withJsonParents(files: readonly string[]): string[] {
  const all = new Set(files);
  for (const f of all) {
    if (!f.endsWith(".json") || !existsSync(f)) continue;
    const raw = parseJson(readFileSync(f, "utf8"), f).data;
    const parent = isRecord(raw) && typeof raw["extends"] === "string" ? resolve(dirname(f), raw["extends"]) : undefined;
    if (parent !== undefined && isFileAt(parent)) all.add(parent);
  }
  return [...all];
}
/** Reads one file as a theme file: a `.json` with positions, a `.ts` or `.js` as a module. `kind` names it in the message of a file that is missing. */
export async function readFile(cwd: string, path: string, kind = "theme", sources?: Sources): Promise<ThemeSource> {
  const file = resolve(cwd, path);
  sources?.file(file);
  const shown = relative(cwd, file).split(sep).join("/");
  if (!existsSync(file)) return { raw: undefined, json: false, messages: [{ code: "config.load-failed", level: "error", path: "", problem: `the ${kind} file ${shown} does not exist`, fix: kind === "include" ? "fix the path in include, or add the file" : "write the path of the theme in themes, or add the file", file: shown }] };
  if (statSync(file).isDirectory() && file.endsWith(".json")) return { raw: undefined, json: false, file: shown, messages: [{ code: "config.load-failed", level: "error", path: "", problem: `${shown} could not be loaded: it is a folder, not a file`, fix: "write the path of a theme file", file: shown }] };
  if (file.endsWith(".json")) {
    const parsed = parseJson(sources?.text?.(file) ?? readFileSync(file, "utf8"), shown);
    return parsed.data === undefined ? { raw: undefined, json: true, file: shown, messages: parsed.messages } : { raw: parsed.data, json: true, file: shown, locate: parsed.locate, messages: [] };
  }
  const r = await (sources?.load ?? ((f: string) => importConfigModule(f, ++themeLoads)))(file);
  if ("failure" in r) return { raw: undefined, json: false, file: shown, messages: [{ code: "config.load-failed", level: "error", path: "", problem: r.failure.problem, fix: r.failure.fix, file: shown, ...(r.failure.line !== undefined && { line: r.failure.line }) }] };
  return { raw: r.data, json: false, file: shown, messages: [] };
}
/** The files a theme names with `extends` as a path (and the ones those name in turn): watched like the theme's own file. A name that is not a path to a file is left to the build. */
export async function followExtends(cwd: string, from: ThemeSource, sources: Sources | undefined): Promise<void> {
  const seen = new Set<string>();
  for (let cur = from; sources !== undefined && isRecord(cur.raw) && typeof cur.raw["extends"] === "string" && cur.file !== undefined; ) {
    const f = resolve(cwd, dirname(cur.file), cur.raw["extends"]);
    if (seen.has(f) || !existsSync(f) || !statSync(f).isFile()) return;
    seen.add(f);
    cur = await readFile(cwd, relative(cwd, f), "theme", sources);
  }
}
const THEME_EXT = /\.(?:json|[cm]?[jt]s)$/;
const isFileAt = (p: string): boolean => {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
};
/** A path form: `./x`, `../x`, `/x`, `C:\\x`. Anything else is a path or a package name, told apart by what is there. */
const pathForm = (spec: string): boolean => spec === "" || spec.startsWith(".") || isAbsolute(spec) || /^[A-Za-z]:[\\/]/.test(spec);
/** Whether a `themes[].theme` string names an installed package (`@acme/base`, `acme-theme`, `acme-theme/theme.json`) and not a file: not a path form, no regular file by that name beside the config (a folder does not count), and either the package is installed or it looks like a name (a scoped name with a subpath, or a bare name with no theme file extension). */
export function isPackageSpec(cwd: string, spec: string): boolean {
  if (pathForm(spec) || isFileAt(resolve(cwd, spec))) return false;
  if (resolvePackage(cwd, spec) !== undefined) return true;
  return spec.startsWith("@") ? spec.includes("/") : !THEME_EXT.test(spec);
}
/** The file a `themes[].theme` string names: a path from the config's folder, or a package's entry file (its `exports` under import, node, default, require; else module, main) looked up from the config's folder up to the project (or workspace) root. A package that is not installed has no file. */
export function themeFile(cwd: string, spec: string): string | undefined {
  return isPackageSpec(cwd, spec) ? resolvePackage(cwd, spec) : resolve(cwd, spec);
}
/** Reads one theme entry: a file or a package's theme file, or an object as it is. */
export async function readTheme(cwd: string, t: ResolvedTheme, sources?: Sources): Promise<ThemeSource | undefined> {
  if (typeof t.theme !== "string") return { raw: t.theme, json: false, messages: [] };
  if (!isPackageSpec(cwd, t.theme)) return readFile(cwd, t.theme, "theme", sources);
  const file = resolvePackage(cwd, t.theme);
  if (file === undefined) return { raw: undefined, json: false, messages: [{ code: "config.load-failed", level: "error", path: "", problem: `the theme package ${t.theme} is not installed (looked up from the config's folder up to the project (or workspace) root), or has no entry file`, fix: "install it, or write the path of a theme file in themes", file: t.theme }] };
  return readFile(cwd, file, "theme", sources);
}


/** Codes of a config that could not be read at all: exit 2 (conventions C32: "a config that doesn't load"). A config that loads and fails its check is exit 1. */
export const UNREADABLE = new Set(["config.load-failed", "shape.json-syntax", "config.two-files"]);
/** Codes about the config or an adapter instance, not a theme: said once however many themes are built. */
export const ONCE = /^(?:config|adapter|cli)\./;
export const keyOf = (m: Message): string => JSON.stringify(ONCE.test(m.code) ? [m.code, m.path, m.problem] : [m.code, m.path, m.problem, m.theme ?? "", m.file ?? "", m.line ?? 0, m.col ?? 0]);

export const probeTheme = (cwd: string): { file?: string; both?: string[] } => {
  const have = ["theme.ts", "theme.js", "theme.json"].filter((f) => existsSync(join(cwd, f)));
  return have.length > 1 ? { both: have } : have.length === 1 ? { file: have[0]! } : {};
};

const READABLE = ["css", "scss", "styled-components"];
/** `readable` is on for a CSS, SCSS or styled-components instance that does not say (and does not minify) when `on`: the watch and dev default. */
export function readableDefault(list: unknown[], on: boolean): unknown[] {
  if (!on) return list;
  return list.map((a) => {
    const o = typeof a === "string" ? { use: a } : a;
    if (!isRecord(o) || !READABLE.includes(o["use"] as string) || "readable" in o || o["minify"] === true) return a;
    return { ...o, readable: true };
  });
}

export interface LoadOptions {
  /** Used instead of the refract.config.* file. */
  config?: RefractConfig;
  strict?: boolean;
  /** `--brotli`: the summary has the Brotli size (quality 11) of each CSS instance too. */
  brotli?: boolean;
  /** `--only`: theme or adapter instance names (a full run). */
  only?: readonly string[];
  /** The CSS-family instances print `readable` unless they say otherwise (watch and dev). */
  readable?: boolean;
  sources?: Sources;
  /** The files that triggered a watch run (their scan cache entries are dropped). */
  trigger?: readonly string[];
  /** Messages the caller already has (`check --fix`'s). */
  initial?: Message[];
  /** `refract check`: the app's CSS is read for `check.unknown-variable` (the build scan's own warning is dropped for those files). */
  appCss?: boolean;
  /** A tool's mode: no adapter loaded, no content scan, no sizing; `theme` limits the run to the named theme. */
  modelOnly?: boolean;
  theme?: string;
  /** `check --list=strategies`: build each theme once more under the other `strategy`, with its first CSS instance alone. */
  otherStrategy?: boolean;
  /** A watch run: called as each theme's model is final, before its adapters print (what the run's messages hold so far, the config's folder). */
  onModel?: (e: { theme: ResolvedTheme; rc: ResolvedConfig; model: ThemeModel; messages: readonly Message[]; dir: string }) => void;
}
export type Stop = { stop: { code: number; messages: Message[] } };
/** `all`: every class prints, so every family is carried. */
export type HelperOverrides = { all: true } | { families: { family: string; cause: string }[] };
/** A theme's two builds for `check --list=strategies`. `instance` and `other` are absent when the build has no CSS output. */
export interface Compared {
  config: "composed" | "atomic";
  instance?: string;
  other?: BuildResult;
}
export interface LoadedThemes {
  messages: Message[];
  seen: Set<string>;
  rc: ResolvedConfig;
  only: ResolvedConfig["only"];
  built: ResolvedTheme[];
  results: { theme: ResolvedTheme; result: BuildResult; compare?: Compared }[];
  /** The selected themes whose file could not be read: their messages are in `messages`, with the theme's name. */
  unloaded: ResolvedTheme[];
  summaries: ThemeSummary[];
  packageJson: { name?: string } | undefined;
  contentLine: string | undefined;
  scanNote: string;
  /** Which utility families a theme's component helpers carry override code for, and one place in the files that caused each; undefined: the theme has no utilities, or no helpers. */
  helperOverrides: (result: BuildResult) => HelperOverrides | undefined;
  /** `modelOnly` with a `theme` that no theme entry has. */
  unknownTheme: boolean;
  /** Under `adapters: []`: each built theme's declarations of `@refract-theme/…`, the `.d.ts` files the default css instance would write into its folder, by theme name. A theme with none (no css adapter installed) has no entry. */
  declarations: Map<string, Record<string, string | Uint8Array>>;
  /** The config's folder (where the config file is; the cwd when there is none): the project the token types are written in. */
  dir: string;
}
/** A message about the `messages` map names the config file, at the key's line when the config is JSON; with no config file it stays as it is. */
function aboutConfig(m: Message, loaded: LoadedConfig, cwd: string): Message {
  if (loaded.file === undefined) return m;
  const { theme: _theme, ...rest } = m;
  return loaded.locate !== undefined && loaded.shown !== undefined ? atConfig({ ...rest, file: loaded.shown }, loaded.locate) : { ...rest, file: relative(cwd, loaded.file) };
}
/**
 * The `messages` codes core does not own, in a run that loads no adapter: checked against the importers' codes as the build checks them, but a code in an area an adapter of the config may declare (a built-in of that name,
 * or any package adapter: its name is known only once it is loaded) is a note that it was not checked. With no such adapter the area is nobody's, an error as in a build.
 */
function modelOnlyCodes(config: RefractConfig, declared: ReturnType<typeof importerCodes>, uses: readonly string[]): Message[] {
  const id = (m: Message): string => `${m.code} ${m.path}`;
  const said = new Set(checkConfig(config, undefined, false).map(id)); // core's own codes: the config's first check said these
  return checkConfig(config, undefined, declared).flatMap((m) => {
    if (!m.code.startsWith("config.message-") || said.has(id(m))) return [];
    const key = /messages\["(.+)"\]$/.exec(m.path)?.[1] ?? "";
    const owners = uses.filter((u) => {
      const short = u.replace(/^@refractkit\//, "");
      return SHORT_NAMES.includes(short) ? key.startsWith(`${short}.`) : m.code === "config.message-code";
    });
    if (owners.length === 0) return [m];
    return [{ code: "config.message-package", level: "note" as const, path: m.path, problem: `${key} was not checked: this run loads no adapter, and ${owners.join(" or ")} may declare it`, fix: "run refract check, which loads the adapters and checks it" }];
  });
}
/** Loads and builds the themes of the project in `cwd`; `stop` when the run cannot go on (the exit code the CLI gives and the messages). */
export async function loadThemes(cwd: string, o: LoadOptions = {}): Promise<LoadedThemes | Stop> {
  const sources = o.sources;
  const strictOnly = o.only ?? [];
  // the config is named before it is read, so the baseline is what the run reads
  for (const f of CONFIG_FILES) if (existsSync(join(cwd, f))) sources?.file(join(cwd, f));
  const loaded: LoadedConfig = o.config !== undefined ? { config: o.config, messages: [] } : await loadConfig(cwd, sources?.load);
  if (loaded.file !== undefined) sources?.file(loaded.file);
  if (loaded.config === undefined) return { stop: { code: loaded.messages.some((m) => UNREADABLE.has(m.code)) ? 2 : 1, messages: loaded.messages } };
  const messages: Message[] = [...loaded.messages, ...(o.initial ?? [])];
  for (const c of coreClaims(cwd)) messages.push(usage(`${c.package} declares ${c.command}, which core runs itself: it is not used`, `remove ${c.command} from the commands of ${c.package}, or use another name`, "warning"));
  const config = loaded.config;
  // no `themes` written: the theme is the file the folder holds (Q770); core's defaults decide everything else
  let defaultTheme: string | undefined;
  if ((config as { themes?: unknown }).themes === undefined) {
    const probe = probeTheme(cwd);
    if (probe.both !== undefined) return { stop: { code: 2, messages: [{ code: "config.two-files", level: "error", path: "", problem: `two theme files: ${probe.both.join(" and ")}`, fix: "keep one of them, or name the theme in themes" }] } };
    if (probe.file === undefined) return { stop: { code: 2, messages: [...messages, usage("no theme found: no theme.ts, theme.js or theme.json in this folder", "create theme.ts (or theme.json) here, or run refract from the project root")] } };
    defaultTheme = `./${probe.file}`;
  }
  const written = (config as { adapters?: unknown[] }).adapters;
  if (Array.isArray(written) && written.length === 0) messages.push({ code: "config.adapters-empty", level: "note", path: "adapters", problem: "adapters is empty: nothing is printed but the token types and the declarations of @refract-theme: the theme is checked (files in the folder that no build wrote are left as they are)", fix: "write the adapters to print with, or remove the key for the default (css); an empty list is for a monorepo's theme package" });
  const instances = readableDefault(written !== undefined ? written : (CONFIG_DEFAULTS.adapters as unknown[]), o.readable === true);
  // `build` prints with no adapter when none is written: the list core's defaults name is handed to it
  const full = { ...config, adapters: instances } as RefractConfig;
  const packageJson = readPackageName(cwd);
  // the adapters are not loaded yet: the `messages` codes core does not own are checked by the build, with the codes the adapters and importers declare
  const resolved = resolveConfig(full, { dir: cwd, codes: false, ...(packageJson !== undefined && { packageJson }), ...(defaultTheme !== undefined && { defaultTheme }), ...(o.modelOnly !== true && strictOnly.length > 0 && { only: [...strictOnly] }) });
  if (resolved.config === undefined) return { stop: { code: 1, messages: [...messages, ...resolved.messages] } };
  const rc: ResolvedConfig = resolved.config;
  const declared = importerCodes(importers(cwd, messages));
  if (o.modelOnly === true) {
    // no build of this run checks the codes core does not own (it loads no adapter): they are checked here, and an error stops the run as the config's other errors do
    messages.push(...modelOnlyCodes(config, declared, usesOf(instances)).map((m) => aboutConfig(m, loaded, cwd)));
    if (messages.some((m) => m.code.startsWith("config.message-") && m.level === "error")) return { stop: { code: 1, messages } };
  }
  const { adapters, failed } = o.modelOnly === true ? { adapters: {} as Record<string, unknown>, failed: new Set<string>() } : await loadAdapters(cwd, usesOf(instances), messages);
  // an adapter that gave an options schema checks its instances' options itself: the config check's note that they are not checked is dropped (the one of an adapter that gave none stays)
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!;
    if (m.code !== "config.adapter-unchecked") continue;
    const n = /^adapters\[(\d+)\]$/.exec(m.path)?.[1];
    const item = n === undefined ? undefined : instances[Number(n)];
    const use = typeof item === "string" ? item : item !== null && typeof item === "object" ? (item as { use?: unknown }).use : undefined;
    const a = typeof use === "string" ? (adapters[use] as { options?: unknown } | undefined) : undefined;
    if (a !== undefined && a !== null && typeof a === "object" && a.options !== undefined) messages.splice(i, 1);
  }
  // an instance that builds a theme with no folder of its own (`theme: "native"`) is not built yet: it would print into the first theme's folder
  (o.modelOnly === true ? [] : rc.adapters).forEach((instance, i) => {
    const target = instance.theme === undefined ? undefined : rc.themes.find((t) => t.name === instance.theme);
    if (target === undefined || target.kind !== "unscoped" || target.out !== undefined) return;
    if (adapters[instance.use] === undefined && !failed.has(instance.use)) {
      messages.push({ code: "adapter.not-installed", level: "error", path: `adapters[${i}]`, problem: `the adapter "${instance.use}" is not installed ${packageLookedFor(cwd, installable(instance.use))}: the instance ${instance.name} writes nothing`, fix: `install it: npm install -D ${installable(instance.use)}; or remove the instance` });
      return;
    }
    messages.push({ code: "build.not-yet", level: o.strict === true ? "error" : "warning", path: `adapters[${i}].theme`, problem: `the instance ${instance.name} builds the theme ${target.name}, which has no folder: not built yet`, fix: `give the theme ${target.name} an out, or remove the instance for now` });
  });

  // `--only`: the themes named (all when only instances are named) and the instances named (all when only themes are named)
  const only = rc.only;
  const wantTheme = (t: ResolvedTheme): boolean => o.modelOnly === true ? o.theme === undefined || t.name === o.theme || rc.themes.some((x) => x.kind === "island" && x.name === o.theme && x.builtBy === t.name) : only === undefined || only.themes.length === 0 ? true : only.themes.includes(t.name);
  const built = rc.themes.filter((t) => t.kind === "unscoped" && (o.modelOnly === true || t.out !== undefined) && wantTheme(t));
  const seen = new Set(messages.map(keyOf));
  // the scan (Q1083, Q1087): every text file of the project, plus the written `content` globs, read for `var(--<prefix>-…)`; only when some CSS instance trims (ADR 0007 decision 8). `content: []` is no scan. A scan that finds no
  // variable of the prefix is no scan (the build is told `files: 0`, so every token prints): a project always holds some text file, and trimming everything would help nobody. A written glob that matches nothing is a warning
  // naming it. A watch run keeps what it read of each file, except the files that triggered it.
  let scan: Scan | undefined;
  let contentLine: string | undefined;
  let scanNote = "";
  /** What a theme with utilities asks of the scanned files, read once for all of them. */
  let text: (() => ScanText) | undefined;
  let report: ((facts: ReportedFacts) => void) | undefined;
  /** What each theme told of its classes, or of those it could list, for judging the names the files write once all are built. */
  const facts: JudgedTheme[] = [];
  let building: Omit<JudgedTheme, "facts"> = { name: "" };
  let classWords: (() => ReturnType<typeof scanText>) | undefined;
  if (o.modelOnly !== true && (rc.contentDefault || rc.content.length > 0) && rc.adapters.some((a) => a.tokens === "used")) {
    // the build's own output is never scanned: an old theme.css holds every variable
    const outFolders = outputFolders(cwd, rc);
    const cache = sources !== undefined ? scanCache : undefined;
    if (cache !== undefined) for (const t of o.trigger ?? []) for (const k of [...cache.keys()]) if (k.endsWith(`\0${resolve(cwd, t)}`)) cache.delete(k);
    // the theme's own sources and the config are no consumers: a variable named in a comment there would keep a token (Q1008)
    const themeFiles = (await neverPartials(cwd, rc)).files;
    const sourceFiles = [...themeFiles, ...CONFIG_FILES.map((f) => join(cwd, f)), ...(loaded.file !== undefined ? [loaded.file] : [])];
    scan = scanAll(cwd, rc.content, rc.prefix, outFolders, cache, sourceFiles);
    for (const f of scan.read) sources?.scanned(resolve(cwd, f.file), f.hash, f.stamp);
    const lister = scan.lister ?? "walk";
    if (sources !== undefined) {
      sources.scanRoot = cwd;
      sources.scanFolders = projectFolders(cwd, outFolders, scan.read.map((f) => f.file));
      if (!rc.contentDefault) sources.includeEntries(cwd, contentGlobs(cwd, rc.content));
    }
    const read = scan.files;
    const list = scan.read;
    let once: ReturnType<typeof scanText> | undefined;
    if (read > 0) {
      const textIn = (prefixed: boolean): ReturnType<typeof scanText> =>
        scanText(cwd, list, rc.prefix, {
          own: [...withJsonParents(themeFiles), ...rc.themes.flatMap((t, i) => expandIncludes(cwd, t.include, outFolders, i, { quiet: true, leave: sourceFiles }).files)],
          isOutput: outputImport(cwd, rc),
          cache,
          prefixed,
        });
      text = () => (once ??= textIn(false));
      report = (f) => void (facts.some((x) => x.name === building.name) || facts.push({ ...building, facts: { names: [], read: () => undefined, ...f, settings: f.settings ?? {} } }));
      // no theme has utilities: only the names with the prefix are read
      classWords = () => once ?? textIn(true);
    }
    if (scan.vars.length === 0) scan = { ...scan, files: 0 };
    scanNote = `content scan: ${lister}, ${plural(scan.files, "file")}`;
    const written = rc.contentDefault ? "" : ` + ${plural(rc.content.length, "glob")}`;
    contentLine = scan.files > 0 ? `content: whole project${written}, ${plural(scan.files, "file")} (${lister})` : read === 0 ? `content: default${written}, 0 files, every token printed (${lister})` : `content: default${written}, no variable read in ${plural(read, "file")}, every token printed (${lister})`;
    for (const g of scan.unmatched) messages.push({ code: "cli.content-no-match", level: "warning", path: "config.content", problem: `the content glob ${JSON.stringify(g)} matches no file`, fix: "fix the glob (it is relative to the config folder), or remove it" });
    if (!rc.contentDefault && scan.unmatched.length > 0 && scan.unmatched.length === rc.content.filter((g) => !g.startsWith("!")).length) messages.push({ code: "cli.content-no-files", level: "warning", path: "config.content", problem: "content lists no file, so the written globs add nothing to the project scan", fix: "list the folders or globs of the files that read the variables (relative to the config folder)" });
    const said = new Set<string>();
    for (const p of scan.partial) {
      if (said.has(p.file)) continue;
      said.add(p.file);
      messages.push({ code: "cli.content-partial-name", level: rc.contentDefault ? "note" : "warning", path: "config.content", problem: `${p.file} holds ${JSON.stringify(p.text)}, a variable name that ends in "-" (built at run time?): it is not read as a name`, fix: "write the whole name somewhere in the files, or keep the tokens with tokens: { keep: [...] }", file: p.file });
    }
  } else if (rc.content.length === 0 && !rc.contentDefault) contentLine = "content: [], no scan, every token printed";
  // `adapters: []` writes the declarations an app's `@refract-theme/…` import needs (Q1101): the default css instance is built in memory beside the model-only build, and only its `.d.ts` files are kept
  const declarations = new Map<string, Record<string, string | Uint8Array>>();
  const typesOnly = o.modelOnly !== true && Array.isArray(written) && written.length === 0;
  const css = typesOnly ? await typesOnlyCss(cwd, config, { ...(packageJson !== undefined && { packageJson }), ...(defaultTheme !== undefined && { defaultTheme }) }) : undefined;
  const summaries: ThemeSummary[] = [];
  const originsBy = new Map<string, Record<string, string>>();
  const locators = new Map<string, Locator>();
  const results: LoadedThemes["results"] = [];
  const unloaded: ResolvedTheme[] = [];
  const toMessage = (m: Message): Message => {
    if (m.code === "adapter.not-installed") {
      const use = (/the adapter "([^"]+)"/.exec(m.problem) ?? [])[1];
      // the package a person can install today, and no init line until init exists; an adapter message is not about the theme file
      const { file: _file, ...rest } = m;
      return use === undefined ? rest : { ...rest, problem: rest.problem.replace(/\(the package is [^)]*\)/, () => packageLookedFor(cwd, installable(use))), fix: `install it: npm install -D ${installable(use)}; or remove the instance` };
    }
    if (m.code.startsWith("adapter.")) {
      const { file: _file, ...rest } = m;
      return rest;
    }
    return m;
  };
  // each unscoped entry is read and given its include files once; one whose `extends` names another entry with include files extends that entry's merged theme (Q1044)
  type Prepared = { src: ThemeSource; inc: Awaited<ReturnType<typeof withIncludes>> } | undefined;
  const prepared = new Map<string, Prepared>();
  // the files no partial may be: every theme file and what `extends` reaches (read only when a default include is in play)
  const never = rc.themes.some((t) => t.includeDefault) ? await neverPartials(cwd, rc) : NOTHING;
  // an entry whose include files are to be merged: written, or a default that found some
  const hasPartials = (x: ResolvedTheme): boolean => x.include.length > 0 && (!x.includeDefault || expandIncludes(cwd, x.include, outputFolders(cwd, rc), rc.themes.indexOf(x), { quiet: true, leave: never.files }).files.length > 0);
  const preparing = new Set<string>();
  const prepare = async (t: ResolvedTheme): Promise<Prepared> => {
    if (prepared.has(t.name) || preparing.has(t.name)) return prepared.get(t.name);
    preparing.add(t.name);
    const src = await readTheme(cwd, t, sources);
    if (src !== undefined) await followExtends(cwd, src, sources);
    if (sources !== undefined && sources.main === undefined && src?.file !== undefined) sources.main = src.file;
    messages.push(...(src?.messages ?? []).map((m) => ({ ...m, theme: m.theme ?? t.name })));
    if (src === undefined || src.raw === undefined) {
      prepared.set(t.name, undefined);
      return undefined;
    }
    let raw: unknown = src.raw;
    let parent: { entry: ResolvedTheme; inc: Awaited<ReturnType<typeof withIncludes>> } | undefined;
    if (isRecord(raw) && raw["extends"] !== undefined)
      for (const p of rc.themes.filter((x) => x !== t && x.kind === "unscoped" && hasPartials(x))) {
        const pp = await prepare(p);
        if (pp !== undefined && extendsParent(cwd, raw["extends"], src.file, p, pp.src)) {
          raw = { ...raw, extends: pp.inc.raw };
          parent = { entry: p, inc: pp.inc };
          break;
        }
      }
    const inc = await withIncludes(cwd, rc, t, { ...src, raw }, messages, locators, sources, never);
    if (parent !== undefined) repeated(parent.entry.name, parent.inc.origins, t.name, inc.origins, messages, locators);
    const done = { src, inc };
    prepared.set(t.name, done);
    return done;
  };
  for (const t of built) {
    const pre = await prepare(t);
    const own = pre?.src;
    building = { name: t.name, ...(own?.file !== undefined && { file: relative(cwd, resolve(cwd, own.file)).split(sep).join("/"), json: own.json }), none: isRecord(own?.raw) && own.raw["utilities"] === null };
    if (pre === undefined) {
      unloaded.push(t);
      continue;
    }
    const { src, inc } = pre;
    const themeRaw = inc.raw;
    const includes = inc.files;
    // the include files of this theme entry, merged into it before the build; a message about a name an include file wrote names that file
    originsBy.set(t.name, inc.origins);
    // the scoped entries this theme builds (islands and brand-mode children) are files too: read here, with their own include files, merged by the build.
    // A child that extends this theme's file (or its entry name, or an equal object) extends the merged theme, so it holds this theme's include files too.
    const scoped: Record<string, { raw: unknown; json: boolean; file?: string; locate?: Locator }> = {};
    for (const child of rc.themes.filter((x) => x.kind !== "unscoped" && x.builtBy === t.name && typeof x.theme === "string")) {
      const c = await readTheme(cwd, child, sources);
      if (c !== undefined) await followExtends(cwd, c, sources);
      messages.push(...(c?.messages ?? []));
      if (c === undefined || c.raw === undefined) continue;
      let raw: unknown = c.raw;
      if (inc.files.length > 0 && isRecord(raw) && raw["extends"] !== undefined && extendsParent(cwd, raw["extends"], c.file, t, src)) raw = { ...raw, extends: themeRaw };
      const own = await withIncludes(cwd, rc, child, { ...c, raw }, messages, locators, sources, never);
      originsBy.set(child.name, own.origins);
      // an include file of the child that repeats a name an include file of its parent wrote
      repeated(t.name, inc.origins, child.name, own.origins, messages, locators);
      scoped[child.name] = { raw: own.raw, json: c.json, ...(c.file !== undefined && { file: c.file }), ...(c.locate !== undefined && { locate: c.locate }) };
    }
    // a message about a name an include file wrote names that file (and its line, for a JSON file), not the theme's
    const placed = (m: Message): Message => {
      // a scoped child's names are written `brands.<name>.components…` in the build's messages
      const brand = /^brands\.([^.]+)\./.exec(m.path);
      const sub = brand !== null && originsBy.has(brand[1]!) ? brand[1]! : undefined;
      const path = sub === undefined ? m.path : m.path.slice(`brands.${sub}.`.length);
      for (const origins of [originsBy.get(sub ?? m.theme ?? ""), originsBy.get(t.name)]) {
        if (origins === undefined) continue;
        const key = Object.keys(origins).filter((k) => path === k || path.startsWith(`${k}.`) || path.startsWith(`${k}[`)).sort((x, y) => y.length - x.length)[0];
        if (key === undefined) continue;
        const file = origins[key]!;
        const { file: _f, line: _l, col: _c, ...rest } = m;
        const at = locators.get(file)?.(path);
        // a scoped child's edit path is written `brands.<name>.…` too; in its own file it starts at the child's root
        const edit = m.edit !== undefined && sub !== undefined && m.edit.path[0] === "brands" && m.edit.path[1] === sub ? { ...m.edit, path: m.edit.path.slice(2) } : m.edit;
        return { ...rest, ...(edit !== undefined && { edit }), file, ...(at !== undefined && { line: at.line, col: at.col }) };
      }
      return m;
    };
    const buildOptions = {
      ...(only !== undefined && only.instances.length > 0 && { instances: only.instances }),
      theme: t.name,
      dir: cwd,
      load: makeLoad(cwd),
      scoped,
      adapters,
      json: src.json,
      strict: o.strict,
      ...(scan !== undefined && { scan: { files: scan.files, vars: scan.vars, ...(text !== undefined && { text }), ...(report !== undefined && { report }) } }),
      ...(o.modelOnly !== true && { gzipSize: (bytes: Uint8Array) => gzipSync(bytes, { level: 9 }).length }),
      // quality 11 takes longer than the rest of a large build, so only `--brotli` counts it
      ...(o.modelOnly !== true && o.brotli === true && { brotliSize: (bytes: Uint8Array) => brotliCompressSync(bytes, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 } }).length }),
      ...(defaultTheme !== undefined && { defaultTheme }),
      ...(src.file !== undefined && { file: src.file }),
      ...(src.locate !== undefined && { locate: src.locate }),
      ...(packageJson !== undefined && { packageJson }),
      codes: o.modelOnly === true ? (false as const) : declared,
    };
    const result = await build(themeRaw, full, { ...buildOptions, ...(o.onModel !== undefined && { onModel: (model: ThemeModel) => o.onModel!({ theme: t, rc, model, messages, dir: loaded.file !== undefined ? dirname(loaded.file) : cwd }) }) });
    if (css !== undefined && result.model !== undefined) {
      // what loading the css adapter said (not installed, failed to load) is an error: the declarations need it, and the folder is left as it is
      for (const m of css.messages) {
        const k = keyOf(m);
        if (!seen.has(k)) {
          seen.add(k);
          messages.push(m);
        }
      }
      if (css.adapters["css"] !== undefined) {
        const shadow = await build(themeRaw, css.config, { ...buildOptions, adapters: css.adapters });
        const entry = css.rc.themes.find((x) => x.name === t.name);
        if (entry !== undefined && shadow.outputs[css.name] !== undefined) {
          // the package.json of a linked or published folder is kept (the alias resolves through it), with only the entries that have declarations: no .js is written
          let existing: Record<string, unknown> | undefined;
          if (entry.package !== undefined && !entry.linked && entry.packageDir !== undefined) {
            try {
              existing = JSON.parse(readFileSync(resolve(cwd, entry.packageDir, "package.json"), "utf8")) as Record<string, unknown>;
            } catch {
              // none yet
            }
          }
          const placed = packageFiles(shadow, css.rc, entry, { ...(existing !== undefined && { existing }) }).files;
          const kept: Record<string, string | Uint8Array> = Object.fromEntries(Object.entries(placed).filter(([f]) => f.endsWith(".d.ts")));
          const pj = placed["package.json"];
          if (typeof pj === "string" && entry.packageDir !== undefined) {
            const json = JSON.parse(pj) as { exports?: Record<string, unknown>; files?: string[] };
            json.exports = Object.fromEntries(Object.entries(json.exports ?? {}).flatMap(([k, v]) => (typeof v === "object" && v !== null && "types" in v ? [[k, { types: (v as { types: string }).types }]] : [])));
            if (json.files !== undefined) json.files = [...new Set(Object.keys(kept).map((f) => f.split("/")[0]!))].sort();
            kept["package.json"] = `${JSON.stringify(json, null, 2)}\n`;
          }
          declarations.set(t.name, kept);
        }
      }
    }
    for (const raw of result.messages) {
      let m = placed(toMessage(raw));
      // what the build says about a package adapter's option (its schema), or that it gave none, is about the config: its line, as for a built-in's
      if (loaded.locate !== undefined && loaded.shown !== undefined && m.line === undefined && ((/^adapters\[\d+\]\./.test(m.path) && (m.code === "config.adapter-option" || m.code.startsWith("shape."))) || (m.code === "config.adapter-unchecked" && /^adapters\[\d+\]$/.test(m.path)))) {
        const { theme: _theme, ...rest } = m;
        m = atConfig({ ...rest, file: loaded.shown }, loaded.locate);
      }
      // the `messages` map is checked by the build, after the adapters load: what it says is about the config file, at the key's line when the config is JSON
      if (m.code.startsWith("config.message-") && /^(?:themes\[\d+\]\.)?messages\[/.test(m.path)) m = aboutConfig(m, loaded, cwd);
      // a model-only run loads no adapter: what an adapter instance says is not about the theme
      if (o.modelOnly === true && m.code.startsWith("adapter.")) continue;
      // an adapter that failed to load is said once, as `adapter.failed`
      if (m.code === "adapter.not-installed" && [...failed].some((u) => new RegExp(`the adapter "${u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`).test(raw.problem))) continue;
      const k = keyOf(m);
      if (seen.has(k)) continue;
      seen.add(k);
      messages.push(m);
    }
    // a theme with no font faces writes no `fonts.css`, and a project file that still imports it would fail in the bundler (Q1418): the file is written as a one-line comment while a project file imports the theme's own
    if (o.modelOnly !== true && result.model !== undefined) {
      const holders = Object.entries(result.outputs).filter(([, files]) => "theme.css" in files && !("fonts.css" in files));
      if (holders.length > 0) {
        const own = ownFontsImport(t);
        const imports = (scan ?? scanAll(cwd, rc.content, rc.prefix, outputFolders(cwd, rc), undefined, [...(await neverPartials(cwd, rc)).files, ...CONFIG_FILES.map((f) => join(cwd, f)), ...(loaded.file !== undefined ? [loaded.file] : [])])).fontsImports;
        const importers = [...new Set(imports.filter((x) => own(x.spec)).map((x) => x.file))];
        if (importers.length > 0) {
          for (const [name, files] of holders) {
            files["fonts.css"] = "/* this theme has no font faces; fonts.css stays so the import of it in your project keeps working */\n";
            const exp = result.layout?.exports[name];
            if (exp !== undefined && !("./fonts.css" in exp)) exp["./fonts.css"] = "fonts.css";
          }
          messages.push({ code: "cli.fonts-import-kept", level: "note", path: "typography.fontFaces", problem: `the theme has no font faces, and ${importers.join(", ")} still ${importers.length === 1 ? "imports" : "import"} fonts.css: the file is written with no faces`, fix: "remove the import when you no longer need it, then fonts.css is no longer written", theme: t.name });
        }
      }
    }
    let compare: Compared | undefined;
    if (o.otherStrategy === true) {
      compare = { config: rc.strategy };
      // a build that stopped (a strict budget, an error) printed nothing: the other form still shows
      const i = rc.adapters.findIndex((a) => installable(a.use) === "@refractkit/css" && (result.model === undefined || result.summary?.css?.some((c) => c.instance === a.name) === true));
      if (i >= 0) {
        // the same theme and instance under the other strategy. Its messages are not the run's; a budget is about the config's own build, and the `messages` codes of instances left out can't be checked
        const { budget: _budget, ...rest } = full;
        const { instances: _instances, scan: scanned, ...more } = buildOptions;
        const other = await build(themeRaw, { ...rest, strategy: rc.strategy === "atomic" ? "composed" : "atomic", adapters: [full.adapters![i]!] } as RefractConfig, { ...more, strict: false, codes: false as const, ...(scanned !== undefined && { scan: { ...scanned, report: undefined } }) });
        compare = { ...compare, instance: rc.adapters[i]!.name, other };
      }
    }
    results.push({ theme: t, result, ...(compare !== undefined && { compare }) });
    if (result.summary !== undefined) summaries.push({ theme: t.name, ...(includes.length > 0 && { includes }), ...(result.summary.classStrings !== undefined && { classStrings: result.summary.classStrings }), ...(result.summary.derivations !== undefined && { derivations: result.summary.derivations }), ...(result.summary.css !== undefined && { css: result.summary.css }), ...(result.summary.trimmed !== undefined && { trimmed: result.summary.trimmed }), ...(result.summary.classes !== undefined && { classes: result.summary.classes }), ...(result.summary.floor !== undefined && { floor: result.summary.floor }), modes: result.summary.modes, live: result.summary.live, brands: result.summary.brands, scopes: result.summary.scopes, ...(result.summary.brandRebuildsMain === true && { brandRebuildsMain: true as const }) });
  }
  // how a code about the app's files is said: they are no one theme's, so the `messages` map of any theme turns it off, else makes it an error or a note; `--strict` leaves it
  const appLevel = (code: string): "off" | "error" | "note" | "warning" => (["off", "error", "note"] as const).find((l) => rc.themes.some((t) => (t.messages as Record<string, string> | undefined)?.[code] === l)) ?? "warning";
  // a name in the app's files that starts as a utility class does and is none, judged against every theme's classes: nothing is said unless all of them built
  // a theme that lists families is asked first what a class needs
  facts.sort((a, b) => Number(b.facts.made.size > 0) - Number(a.facts.made.size > 0));
  const read = facts.length > 0 ? classWords?.() : undefined;
  const names = read?.written;
  if (names !== undefined && results.length === rc.themes.filter((t) => t.kind === "unscoped").length && results.every((x) => x.result.model !== undefined)) {
    const own = new Set(read!.themeClasses);
    const walk = (v: unknown, key: string): void => {
      if (typeof v === "string") {
        if (key === "anchor" || key === "className" || key === "class") for (const c of v.split(" ")) own.add(c);
      } else if (typeof v === "object" && v !== null) for (const [k, x] of Object.entries(v)) walk(x, k);
    };
    for (const { result } of results) if (typeof result.files["manifest.json"] === "string") walk(JSON.parse(result.files["manifest.json"]), "");
    const level = appLevel("value.utility-class-unknown");
    if (level !== "off") for (const x of unknownFiles({ themes: facts, written: names, own })) messages.push({ code: "value.utility-class-unknown", level, path: "utilities", theme: facts[0]!.name, ...x });
  }
  // the app's files as text, for what `refract check` reads of them itself
  const appTexts = function* (): Generator<{ file: string; text: string }> {
    for (const { file } of (scan ?? scanAll(cwd, rc.content, rc.prefix, outputFolders(cwd, rc), undefined)).read) {
      let text: string;
      try {
        text = readFileSync(resolve(cwd, file), "utf8");
      } catch {
        continue; // it went away since the scan
      }
      yield { file, text };
    }
  };
  const judgeApp = o.appCss === true && (rc.contentDefault || rc.content.length > 0) && unloaded.length === 0 && results.length === rc.themes.filter((t) => t.kind === "unscoped").length;
  // `refract check`: the class strings the app's files write by hand, against those of the parts built as atomic. Judged when every theme built: a string may be another theme's
  if (judgeApp && rc.strategy === "atomic") {
    const strings = results.flatMap(({ result }) => {
      const text = result.files["manifest.json"];
      const m = typeof text === "string" ? (JSON.parse(text) as { theme: { strategy: string }; components: Record<string, { parts: Record<string, { className: string }> }> }) : undefined;
      return m?.theme.strategy !== "atomic" ? [] : [new Map(Object.values(m.components).flatMap((c) => Object.values(c.parts).map((x) => [x.className.split(" ")[0]!, x.className] as const)))];
    });
    const level = appLevel("check.shared-classes");
    if (level !== "off" && strings.length === results.length && strings.length > 0) {
      for (const x of sharedClassProblems(appTexts(), strings, rc.prefix)) messages.push({ code: "check.shared-classes", level, path: "components", ...x });
    }
  }
  // `refract check`: the component classes, `data-<prefix>-` attributes and values the markup writes and no theme has. A theme that did not build has names nobody knows, so nothing is judged then.
  if (judgeApp && rc.prefix !== "" && results.length > 0 && results.every((x) => x.result.model !== undefined)) {
    const level = appLevel("check.unknown-name");
    if (level !== "off") {
      const built = results.map(({ result }) => {
        const models = [result.model!, ...(result.model!.scopes ?? []).flatMap((s) => (s.model === undefined ? [] : [s.model]))];
        const manifest = result.files["manifest.json"];
        return {
          manifest: typeof manifest === "string" ? manifest : undefined,
          css: Object.values(result.outputs).flatMap((f) => Object.entries(f).flatMap(([name, text]) => (name.endsWith(".css") && typeof text === "string" ? [text] : []))),
          // an island's own components, and its axes' values that print no rule
          classes: models.flatMap((m) => m.rules.flatMap((r) => (r.owner.kind === "part" ? [className(r.owner.path.replace(/^components\./, ""), { prefix: rc.prefix, ...(r.part !== undefined && { part: r.part }) })] : []))),
          axes: models.flatMap((m) => Object.entries(m.context.axes).flatMap(([owner, axes]) => (owner.startsWith("components.") ? Object.entries(axes).flatMap(([axis, info]) => (info.responsive === undefined ? [[attributeName(owner.slice("components.".length), axis, { prefix: rc.prefix }), info.values.map(String)] as const] : [])) : []))),
        };
      });
      const names = markupNames(built, rc.prefix);
      for (const t of facts) for (const c of [...t.facts.made, ...t.facts.all().map((e) => `${t.facts.lead}${e.value}`)]) names.classes.add(c);
      const already = new Set(messages.flatMap((m) => (m.code === "value.utility-class-unknown" ? ((m as { names?: { name: string }[] }).names ?? []).map((x) => x.name) : [])));
      for (const x of markupProblems(appTexts(), names, rc.prefix, already)) messages.push({ code: "check.unknown-name", level, path: "components", ...x });
    }
  }
  // the variable names an app reads (step 201, Q1108): judged once, after every theme is built, against the names all of them print. A theme that did not build prints names nobody knows, so nothing is judged then.
  if (o.modelOnly !== true && built.length > 0 && ((scan !== undefined && scan.files > 0) || o.appCss === true)) {
    const stopped = [...unloaded, ...results.filter((x) => x.result.model === undefined).map((x) => x.theme)].map((t) => t.name);
    if (stopped.length > 0) {
      // said only when there is a stylesheet or a scanned name to judge
      const app = o.appCss === true && (rc.contentDefault || rc.content.length > 0) ? (scan ?? scanAll(cwd, rc.content, rc.prefix, outputFolders(cwd, rc), undefined)).read.some((f) => STYLE_FILE.test(f.file)) : false;
      if ((scan !== undefined && scan.files > 0) || app) messages.push({ code: "check.unknown-variable-skipped", level: "note", path: "config.content", problem: `${stopped.length === 1 ? "the theme" : "the themes"} ${[...new Set(stopped)].join(", ")} did not build, so the variable names ${stopped.length === 1 ? "it prints are" : "they print are"} unknown: unknown variables are not checked`, fix: "fix the errors above, then run again" });
    } else {
      const printed = merged(results.map((x) => printedOf(x.result)));
      const bps = Object.fromEntries(results.flatMap((x) => x.result.model?.context.breakpoints ?? []).map((b) => [b.name, b.px]));
      const fixOf = makeNearest(rc.prefix, printed, runnerOf(cwd));
      if (scan !== undefined && scan.files > 0) {
        for (const v of scan.vars) {
          // in `refract check` a name read in a stylesheet is the check's: it is judged on the parsed text (no comments, strings or declarations)
          if (printed.names.has(v) || (o.appCss === true && STYLE_FILE.test(scan.where[v]!))) continue;
          const media = readsInMediaQuery(cwd, scan.where[v]!, v);
          const m: Message = { code: "cli.content-unknown-var", level: "warning", path: "config.content", problem: `${scan.where[v]} reads ${v}${media ? " in a media query" : ", which no token or printed variable is called"}`, fix: media ? mediaFix(v, bps) : judged(v, rc.prefix) ? fixOf(v).fix : "check the name, or remove it", file: scan.where[v]! };
          if (!seen.has(keyOf(m))) {
            seen.add(keyOf(m));
            messages.push(m);
          }
        }
      }
      if (o.appCss === true && (rc.contentDefault || rc.content.length > 0)) {
        const files = (scan ?? scanAll(cwd, rc.content, rc.prefix, outputFolders(cwd, rc), undefined)).read.map((f) => f.file);
        for (const m of unknownVariables(cwd, files, rc.prefix, printed, fixOf, o.strict === true, bps).messages) {
          if (!seen.has(keyOf(m))) {
            seen.add(keyOf(m));
            messages.push(m);
          }
        }
      }
    }
  }
  const helperOverrides = (result: BuildResult): HelperOverrides | undefined => {
    const text = result.files["manifest.json"];
    const tables = typeof text === "string" ? (JSON.parse(text) as { utilities?: Record<string, OverrideTable> }).utilities ?? {} : {};
    if (!Object.values(tables).some((x) => x.properties !== undefined)) return undefined;
    const carried = result.summary?.classes?.find((x) => x.overrides !== undefined)?.overrides;
    return carried === undefined ? { all: true } : { families: carried.map((family) => ({ family, cause: read?.causeOf(tables[family]!) ?? "utilities.keep" })) };
  };
  return { messages, seen, rc, only, built, results, unloaded, summaries, packageJson, contentLine, scanNote, helperOverrides, declarations, dir: loaded.file !== undefined ? dirname(loaded.file) : cwd, unknownTheme: o.modelOnly === true && o.theme !== undefined && !rc.themes.some((t) => t.name === o.theme) };
}

/** One theme of `loadProject`: its model (absent when it did not load or build) and the messages that name it. */
export interface LoadedTheme {
  name: string;
  model?: ThemeModel;
  /** An island of `parent`: its own model, and the attribute (`data-df-brand="blue"`) or the selector that scopes it. Absent on a theme. */
  island?: { parent: string; attribute: string };
  /** The theme's manifest as the build makes it in memory (`loadProject({ manifest: true })`); absent by default and for a theme that did not build. */
  manifest?: Readonly<Record<string, unknown>>;
  messages: Message[];
}
/** What `loadProject` returns: every selected theme, the variable prefix of the project, and the messages that belong to no theme (the config's, the project's). */
export interface LoadedProject {
  /** The project's variable prefix; absent when the config did not load. */
  prefix?: string;
  themes: LoadedTheme[];
  messages: Message[];
}
/**
 * Loads a project the way `refract check` does (`loadThemes`: the same config, include, partial and in-memory build path), in model-only mode (no adapter, no content scan, no output sizing), and hands back each selected theme's
 * model. Writes nothing and never throws for a fault in the project: a theme that does not load or build is a theme with messages and no model; a project that cannot start is `messages` and no theme.
 * `manifest: true` also returns each theme's manifest as the build makes it in memory (the printed names, per token and part; nothing is written; the default stays model-only). `config` is used instead of the refract.config.* file. `theme` selects one theme entry by its name (not an adapter instance); a name that is no theme is a `cli.usage` message listing the names.
 */
export async function loadProject(o: { cwd: string; config?: RefractConfig; theme?: string; manifest?: boolean }): Promise<LoadedProject> {
  const p = await loadThemes(o.cwd, { modelOnly: true, ...(o.config !== undefined && { config: o.config }), ...(o.theme !== undefined && { theme: o.theme }) });
  if ("stop" in p) return { themes: [], messages: p.stop.messages };
  const scopedEntry = o.theme === undefined ? undefined : p.rc.themes.find((t) => t.kind !== "unscoped" && t.name === o.theme);
  if (p.unknownTheme || scopedEntry?.kind === "mode") {
    const themes = p.rc.themes.filter((t) => t.kind === "unscoped").map((t) => t.name);
    const islands = p.rc.themes.filter((t) => t.kind === "island").map((t) => `${t.name} (island of ${t.builtBy ?? "?"})`);
    const what = scopedEntry === undefined ? `no theme is called ${o.theme}` : `${o.theme} is a ${scopedEntry.kind} of the theme ${scopedEntry.builtBy ?? "?"}, not a theme of its own`;
    return { prefix: p.rc.prefix, themes: [], messages: [...p.messages, usage(`${what}; the themes are ${themes.join(", ")}${islands.length > 0 ? `; the islands are ${islands.join(", ")}` : ""}`, `name one of them: --theme ${themes[0] ?? "<name>"}`)] };
  }
  const by = new Map<string, LoadedTheme>();
  for (const t of p.built) by.set(t.name, { name: t.name, messages: [] });
  const order: LoadedTheme[] = [];
  const manifests = new Map<string, Record<string, unknown>>();
  for (const { theme, result } of p.results) {
    const t = by.get(theme.name)!;
    order.push(t);
    if (result.model === undefined) continue;
    t.model = result.model;
    // the manifest the build makes in memory (the one `check --list` reads names from); nothing is written
    const text = result.files["manifest.json"];
    let manifest: Record<string, unknown> | undefined;
    if (typeof text === "string") {
      try {
        manifest = JSON.parse(text) as Record<string, unknown>;
      } catch {
        // an unreadable manifest is no manifest
      }
    }
    if (manifest !== undefined) {
      manifests.set(theme.name, manifest);
      if (o.manifest === true) t.manifest = manifest;
    }
    // an island has its own model, marked with the parent and the attribute (or selector) that scopes it (Q1094)
    for (const scope of result.model.scopes ?? []) {
      if (scope.model === undefined) continue;
      const entry = p.rc.themes.find((x) => x.kind === "island" && x.name === scope.name && x.builtBy === theme.name);
      const attrs = (manifest?.["scopes"] as Record<string, { attributes?: Record<string, string> }> | undefined)?.[scope.name]?.attributes ?? {};
      const [attr, value] = Object.entries(attrs)[0] ?? [];
      const attribute = entry?.selector ?? (attr !== undefined ? `${attr}="${value}"` : scope.name);
      const island: LoadedTheme = { name: scope.name, model: scope.model, island: { parent: theme.name, attribute }, messages: [] };
      if (o.manifest === true && manifest !== undefined) island.manifest = manifest;
      by.set(`island:${theme.name}:${scope.name}`, island);
      order.push(island);
    }
  }
  const rest: Message[] = [];
  for (const m of p.messages) {
    const t = m.theme === undefined ? undefined : (by.get(m.theme) ?? [...by.values()].find((x) => x.name === m.theme));
    if (t === undefined) rest.push(m);
    else t.messages.push(m);
  }
  const listed = p.built.flatMap((t) => [by.get(t.name)!, ...order.filter((x) => x.island?.parent === t.name)]);
  return { prefix: p.rc.prefix, themes: scopedEntry?.kind === "island" ? listed.filter((x) => x.island !== undefined && x.name === o.theme) : listed, messages: rest };
}
