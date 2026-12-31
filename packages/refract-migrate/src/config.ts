// `migrate` writes the 0.2 config (step 218, ADR 0009 decision 5, ADR 0006 decisions 2 and 3, R-IN-8, Q1219-Q1222, Q1239-Q1242). The 0.1 build config around the raw theme (`ThemeConfig`: `raw`, `parent`,
// `scope`, `targets`, `media`, `units`, `baseFontSize`, `shadesFollowModes`, `types`) is read as plain data (see `load.ts`: an adapter is `{ __refractAdapter, options }`). Each key, target key and adapter
// option is rewritten into `refract.config.ts` or into the theme (`extends`, `queryUnit`, `rootSize`, `globals.reducedMotion`, `utilities.keep`), or listed in the report with what replaces it. The table of
// which 0.1 option is kept, moved or dropped, and its replacement text, is core's `LEGACY_OPTIONS`; what the build does not print yet is core's `NOT_YET_ADAPTERS` and `NOT_YET_BAKED`: this file holds no copy.
import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { NOT_YET_ADAPTERS, NOT_YET_BAKED, checkConfig, legacyOption, resolveConfig, whenOf } from "@refractkit/core/config";
import type { NotYet } from "@refractkit/core/config";
import type { Message } from "@refractkit/core/build";
import { OLD_ADAPTER_PACKAGES } from "./load.js";
import type { OldConfig } from "./load.js";
import { clone, isObj } from "./path.js";
import { fileMoves } from "./files.js";
import { apiUse, sassNames, themeUse } from "./sass.js";
import { keepName } from "./passes/utilities.js";
import type { UtilityNames } from "./types.js";
import { unitSlots } from "./units.js";
import type { Naming } from "./naming.js";
import type { Modules } from "./styled.js";
import { OLD_SCOPE_SELECTOR, entryItems, isGlobalScope, liveEntry, loadParent, parentItems, planScopes, renderEntry, scopeOf } from "./scopes.js";
import type { ParentInfo, Plan } from "./scopes.js";
import type { Dict, ItemKind, ReportItem } from "./types.js";

/** One 0.1 target as a 0.2 adapter instance. `use` is the adapter; `fields` its keys; `comment` is the not-yet line when it is written commented out. */
export interface Instance {
  use: string;
  fields: Dict;
  /** The index of the 0.1 target. */
  from: number;
  /** Written commented out, with this line above it (core's not-yet text). */
  comment?: string;
  /** The name was made up from the outDir (the 0.1 target had none). */
  derived?: boolean;
  /** Where 0.1 wrote this target, absolute. */
  outAbs?: string;
  /** The 0.1 target's `emit` and adapter options, and its `outDir` as written (the renames of its files). */
  emit?: unknown;
  options?: Dict;
  outDirText?: string;
  /** `preview` and `guide` of the 0.1 target: they add files beside the adapter's own. */
  flags?: { preview?: boolean; guide?: boolean };
}

export interface ConfigInput {
  /** The 0.1 config without `raw`. */
  config: OldConfig;
  /** The folder of the 0.1 config file (its relative paths are read from here). */
  inputDir: string;
  /** The folder of the written config and theme. */
  outDir: string;
  /** The theme file as the config names it: `./theme.json`. */
  themeRef: string;
  /** The input as the report names it. */
  file: string;
  /** The 0.1 raw theme (its rules decide whether a scoped child is token-only). */
  raw?: unknown;
  /** The core package name, for the `import type` line. */
  core: string;
}

export interface ThemeKeys {
  extends?: string;
  queryUnit?: "em" | "rem";
  rootSize?: number;
  /** The theme is a scoped child (a route): it may not write queryUnit, rootSize or breakpoints. */
  scopedChild?: true;
  reducedMotion?: true | "scoped";
  keep?: string[];
  /** A target named its classes with `naming` (shortNames() or a className hook): the names 0.1 printed are not the defaults. */
  customNaming?: true;
  /** A target had `content`: 0.1 trimmed utilities by scanning it. */
  content?: true;
  /** The `unit` of length slots (`layout.spacing` -> `rem`), from the 0.1 `units` option. */
  units?: Record<string, string>;
  /** What the targets' colour-scheme options say of the theme mode: `bind` binds it to the OS query, `off` is `bind: false`. `lines` say where each came from. */
  scheme?: { want: "bind" | "off"; lines: string[] };
}

export interface ConfigResult {
  /** The text of `refract.config.ts`. */
  text: string;
  items: ReportItem[];
  /** Keys to set in the migrated theme. */
  theme: ThemeKeys;
  instances: Instance[];
  /** Errors of core's check of the written config, as messages (a clean run has none). */
  messages: Message[];
  /** The lines of the report's "Next steps". */
  next: string[];
  /** The scope's entries, when the config had one. */
  plan?: Plan;
  /** The folder, from the project's, that each scss instance prints into, by the folder 0.1's target wrote to (absolute). */
  sass: { base: string; outAbs?: string }[];
  /** The parent, as loaded (a 0.2 theme's data is there for the added-tokens check). */
  parent: ParentInfo;
  /** What 0.1 printed and what 0.2's prefix is, for the rename items of `naming.ts`. */
  naming: Naming;
  /** Where an app imports the styled module (and `theme.css`, when a css instance is listed too) from, when a target is styled-components. */
  styled?: Modules;
  /** The targets' `content` globs, absolute (0.1 read them from the config's folder): what `--scan` reads by default. */
  contentGlobs: string[];
  /** Where 0.1 wrote its files and where 0.2 writes in their place, absolute: the scan leaves them out. */
  outputs: string[];
  /** Each target's adapter and `emit`, for the names of 0.1's files an import can hold. */
  targets: { use: string; emit: unknown; outAbs?: string; options: Dict; flags: { preview?: boolean; guide?: boolean } }[];
}

const item = (kind: ItemKind, path: string, file: string, what: string, fix: string, entries: string[] = []): ReportItem => ({ kind, path, source: { file }, what, fix, entries });
const text = (v: string): string => JSON.stringify(v);
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const posix = (p: string): string => p.split(sep).join("/");
/** A folder as the config writes it: `.`, `./x` or `../x`. */
const landed = (rel: string): string => (rel === "" ? "." : rel.startsWith(".") ? rel : `./${rel}`);
/** The files 0.1's styled-components target wrote into a folder: those that are there, else those its emit names. The app's own `theme.ts` (a raw theme) is not one. */
function oldScFiles(dir: string, emit: unknown, options: Dict): string[] {
  const there = ["theme", "recipes", "global", "media", "scheme", "color-math", "styled.d"].flatMap((n) => [`${n}.ts`, `${n}.js`]).filter((f) => existsSync(join(dir, f)) && (!/^theme\./.test(f) || /export const theme\s*=/.test(readFileSync(join(dir, f), "utf8"))));
  if (there.length > 0) return there;
  return fileMoves("styled-components", emit, options, false).flatMap((m) => m.was.split(/,\s*|\s+and\s+|\s*\(/).map((x) => x.trim()).filter((x) => /^[\w.-]+\.[tj]s$/.test(x)));
}

/** The keys of an instance that come first, in this order; the rest follow as they were added. */
const FIRST = ["use", "name", "out", "files"];
/** An instance as the config prints it: just the name when `use` is all it has, else `{ use: "css", out: "./x" }` on one line. */
const render = (o: Dict): string => {
  const keys = [...FIRST.filter((k) => k in o), ...Object.keys(o).filter((k) => !FIRST.includes(k))];
  if (keys.length === 1) return JSON.stringify(o["use"]);
  return `{ ${keys.map((k) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : text(k)}: ${JSON.stringify(o[k])}`).join(", ")} }`;
};

/** The nearest `package.json` at or above a folder, parsed; undefined when there is none. */
export function nearestPackage(dir: string): { file: string; json: Dict } | undefined {
  for (let d = resolve(dir); ; d = dirname(d)) {
    const f = join(d, "package.json");
    if (existsSync(f)) {
      try {
        const json = JSON.parse(readFileSync(f, "utf8")) as unknown;
        return isObj(json) ? { file: f, json } : undefined;
      } catch {
        return undefined;
      }
    }
    if (dirname(d) === d) return undefined;
  }
}

/** The folders a package is looked for in, as core's `packageDir` does: the config's folder and up to its workspace root (a `pnpm-workspace.yaml` with `packages`, or `workspaces`), never beyond. */
function lookupDirs(dir: string): string[] {
  const out = [resolve(dir)];
  for (let d = dirname(out[0]!); ; d = dirname(d)) {
    let pnpm = false;
    try {
      pnpm = /^packages\s*:/m.test(readFileSync(join(d, "pnpm-workspace.yaml"), "utf8"));
    } catch {
      // no such file
    }
    let workspaces = false;
    try {
      workspaces = (JSON.parse(readFileSync(join(d, "package.json"), "utf8")) as Dict)["workspaces"] !== undefined;
    } catch {
      // no such file
    }
    if (pnpm || workspaces) {
      for (let x = dirname(out[0]!); x !== d; x = dirname(x)) out.push(x);
      return [...new Set([...out, d])];
    }
    if (dirname(d) === d) return out;
  }
}
/** The `package.json` of an installed package, looked up as core does. */
const installedAt = (dir: string, name: string): string | undefined => lookupDirs(dir).map((d) => join(d, "node_modules", name, "package.json")).find((f) => existsSync(f));

/** The Sass compiler a folder has (`sass` or `sass-embedded`, installed or declared), and whether it is older than the theme needs. */
function sassInstalled(dir: string): { name: string; version: string; old: boolean } | undefined {
  const names = ["sass", "sass-embedded"];
  for (const name of names) {
    const file = installedAt(dir, name);
    if (file === undefined) continue;
    const version = String((JSON.parse(readFileSync(file, "utf8")) as Dict)["version"]);
    const [major = 0, minor = 0] = version.split(".").map(Number);
    return { name, version, old: major < 1 || (major === 1 && minor < 50) };
  }
  const pkg = nearestPackage(dir)?.json;
  const declared = names.find((n) => ["dependencies", "devDependencies"].some((k) => isObj(pkg?.[k]) && (pkg![k] as Dict)[n] !== undefined));
  return declared === undefined ? undefined : { name: declared, version: "", old: false };
}

/** The line 0.1 printed for `banner: true` (or an object): the package's name, version and licence, from the `package.json` nearest the target's `outDir` (as 0.1 read it). 0.1 added `built with Refract <version>`. */
function bannerLine(banner: unknown, near: string): string | undefined {
  if (banner === false || banner === undefined || banner === null) return undefined;
  if (typeof banner === "string") return banner === "" ? "" : `/*! ${banner} */`;
  const fields = banner === true ? nearestPackage(near)?.json : isObj(banner) ? banner : undefined;
  if (fields === undefined || typeof fields["name"] !== "string" || typeof fields["version"] !== "string") return undefined;
  return `/*! ${[`${fields["name"]} ${fields["version"]}`, ...(typeof fields["license"] === "string" ? [fields["license"]] : [])].join(" | ")} */`;
}

/** What core's table says an instance is waiting for: the adapter's row, else the baked-values row; the text is built from the row, as the build's own message is. */
function notYetOf(use: string, fields: Dict): string | undefined {
  const row: NotYet | undefined = Object.prototype.hasOwnProperty.call(NOT_YET_ADAPTERS, use) ? NOT_YET_ADAPTERS[use] : fields["values"] === "baked" ? NOT_YET_BAKED : undefined;
  return row === undefined ? undefined : `${row.feature} is not supported yet (arrives in ${whenOf(row)})`;
}

const kebab = (s: string): string => s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
/** `acme-dark` -> `AcmeDark`, as the island's component is named. */
const upper = (s: string): string => s.replace(/(^|[-_]+)([a-z0-9])/gi, (_, __, c: string) => c.toUpperCase());

/** Whether a version range takes a version below `min`; undefined for one that is no version range (a tag, a URL, `workspace:`, `catalog:`). */
export function allowsLess(range: string, min: readonly [number, number, number]): boolean | undefined {
  let less = false;
  for (const one of range.trim().replace(/^npm:styled-components@/, "").split("||")) {
    // the lowest version of an alternative: its lower bound, or the first version written
    const part = one.trim().split(/\s+-\s+/)[0]!;
    if (/^(?:\*|x|)$/i.test(part)) return true;
    const bounds = [...part.matchAll(/(<=|>=|<|>|\^|~|=)?\s*v?(\d+)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?/g)];
    if (bounds.length === 0 || /^[a-z]+:/i.test(part)) return undefined;
    const lower = bounds.find((m) => m[1] !== "<" && m[1] !== "<=");
    if (lower === undefined) return true;
    const v = [lower[2], lower[3], lower[4]].map((x) => Number(x) || 0);
    const k = v.findIndex((n, j) => n !== min[j]);
    if (k !== -1 && v[k]! < min[k]!) less = true;
  }
  return less;
}

/** The deepest folder that holds all of them. */
function commonDir(dirs: readonly string[]): string {
  const parts = dirs.map((d) => resolve(d).split(sep));
  const first = parts[0]!;
  let n = 0;
  while (n < first.length && parts.every((p) => p[n] === first[n])) n++;
  return first.slice(0, n).join(sep) || sep;
}

/** A name for a second instance of one adapter: the outDir's last folder as a subpath name, else `<use>-<n>`. */
function derivedName(use: string, outAbs: string | undefined, n: number, taken: ReadonlySet<string>): string {
  const base = outAbs === undefined ? "" : (outAbs.split(sep).pop() ?? "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
  const name = /^[a-z]/.test(base) && !taken.has(base) ? base : `${use}-${n}`;
  return name;
}

/** The prefix 0.1's css, scss and styled-components adapters printed when none was set. */
export const OLD_DEFAULT_PREFIX = "dt";

/** The keys of an 0.1 config, in the order the report lists them. */
const KNOWN_CONFIG = ["raw", "parent", "scope", "targets", "media", "units", "baseFontSize", "shadesFollowModes", "types"];

/** The prefix the written config will have, as the targets say it (a target that set none printed `dt`). */
const prefix0 = (prefixes: readonly { value: string | undefined }[]): string => {
  const values = new Set(prefixes.map((p) => p.value ?? OLD_DEFAULT_PREFIX));
  return values.size === 1 ? [...values][0]! : "df";
};

export async function migrateConfig(i: ConfigInput): Promise<ConfigResult> {
  const { config, file } = i;
  const items: ReportItem[] = [];
  const theme: ThemeKeys = {};
  const KNOWN_USES = ["css", "scss", "styled-components", "json"];
  const row = (place: "config" | "target" | "adapter", name: string) => legacyOption(place, name) ?? (place === "adapter" ? legacyOption("target", name) : undefined);
  const placeName = (place: "config" | "target" | "adapter"): string => (place === "config" ? "config key" : place === "target" ? "target option" : "adapter option");
  /**
   * A 0.1 option with no mechanical rewrite: a dropped one that needs nothing goes to `done` (one line of `entries`), any other is listed with its table row's own text, under `kind`.
   * An option the table lacks is `unmigrated` (the table is completed in core).
   */
  const classify = (path: string, place: "config" | "target" | "adapter", name: string, done: string[], kind: ItemKind = "adapter", entries: string[] = []): void => {
    const r = row(place, name);
    if (r === undefined) return void items.push(item("unmigrated", path, file, `the 0.1 ${placeName(place)} ${name} is not in core's table of 0.1 options`, "rewrite it by hand: it is not copied", entries));
    if (r.status === "dropped") return void done.push(`${name}: ${r.now}`);
    items.push(item(kind, path, file, `the 0.1 ${placeName(place)} ${name} ${r.status === "moved" ? "is not where it was" : "stays"}`, r.now, entries));
  };
  const configDone: string[] = [];

  // ---- config keys -> theme keys (Q1221)
  const parent = config["parent"];
  const parentInfo = await loadParent(config, i.inputDir);
  // the scope places the child in the themes list (Q1223, Q1224); a scope 0.1 would not have built, or that is no selector, is listed
  const sc = scopeOf(config["scope"]);
  const scoped = sc !== undefined && OLD_SCOPE_SELECTOR.test(sc.selector) && config["parent"] !== undefined;
  const hasParentEntry = scoped && !sc.isolate && !isGlobalScope(sc.selector);
  if (typeof parent === "string") {
    const abs = resolve(i.inputDir, parent);
    const isPath = parent.startsWith(".") || isAbsolute(parent) || existsSync(abs);
    if (isPath) {
      const rel = posix(relative(i.outDir, abs));
      theme.extends = rel.startsWith(".") ? rel : `./${rel}`;
    } else theme.extends = parent;
    // a parent that is not a 0.2 theme is not migrated in this run: extends (and the themes entry) still name it, and the report says to migrate it first (Q1242, Q1245)
    items.push(...parentItems(parentInfo, hasParentEntry, file));
    configDone.push(`extends: ${text(theme.extends!)} in the theme (the config's parent)`);
  } else if (parent !== undefined) items.push(item("unmigrated", "extends", file, "the config's parent is a raw theme object, and extends takes a path or a package name", "export the parent theme from a file and write extends: \"<its path>\" in the migrated theme"));

  const media = config["media"];
  if (isObj(media)) {
    const unit = media["unit"];
    if (unit === "em" || unit === "rem") {
      theme.queryUnit = unit;
      configDone.push(`queryUnit: ${text(unit)} in the theme (media.unit)`);
      // 0.1 printed a container's thresholds in the same unit; 0.2 prints them in px whatever queryUnit says (a container query's em is the container's own font size)
      const kept = isObj(i.raw) && isObj(i.raw["containers"]) ? Object.keys(i.raw["containers"]) : [];
      if (kept.length > 0) items.push(item("done", "containers", file, `0.1 printed container thresholds in ${unit} with media.unit; 0.2 prints them in px whatever queryUnit says, the same widths (${kept.join(", ")})`, "", []));
    } else if (unit !== undefined && unit !== "px") items.push(item("unmigrated", "queryUnit", file, `the media unit ${JSON.stringify(unit)} is not px, em or rem`, "write queryUnit (\"px\", \"em\" or \"rem\") in the theme"));
    const base = num(media["baseFontSize"]);
    if (base !== undefined && base !== 16) classify("queryUnit", "config", "media", [], "config", [`media.baseFontSize was ${base}: em and rem queries are at 16px`]);
    for (const k of Object.keys(media)) if (k !== "unit" && k !== "baseFontSize") items.push(item("unmigrated", "queryUnit", file, `the 0.1 media key ${k} has no 0.2 setting`, "remove it, or write it by hand"));
  } else if (media !== undefined) items.push(item("unmigrated", "queryUnit", file, "the config's media is not an object", "write queryUnit in the theme"));

  const base = config["baseFontSize"];
  if (base !== undefined) {
    const n = num(base);
    if (n === undefined) items.push(item("unmigrated", "rootSize", file, "the config's baseFontSize is not a number", "write rootSize in the theme"));
    else if (n !== 16) {
      theme.rootSize = n;
      configDone.push(`rootSize: ${n} in the theme (baseFontSize); em and rem media queries are at 16px whatever it says`);
    }
  }
  if (isObj(config["units"])) {
    // each role is one line (step 220b): written as the slot's `unit`, or listed with what 0.1 printed (one item per role, not one for the whole option)
    const u = unitSlots(config["units"], i.raw);
    if (Object.keys(u.slots).length > 0) theme.units = u.slots;
    configDone.push(...u.done);
    for (const x of u.dropped) items.push(item("dropped", x.path, file, x.what, x.fix));
  }
  else if (config["units"] !== undefined) classify("units", "config", "units", configDone, "config");
  if (config["types"] !== undefined) classify("types", "config", "types", configDone);
  const plan = scoped ? planScopes({ config, raw: i.raw, parent: parentInfo, parentRef: theme.extends, themeRef: i.themeRef, file }) : undefined;
  if (plan !== undefined) items.push(...plan.items);
  else if (config["scope"] !== undefined)
    items.push(item("unmigrated", "scope", file, sc === undefined ? "the config's scope is not a selector string or { selector, isolate }" : !OLD_SCOPE_SELECTOR.test(sc.selector) ? `0.1 would not have built the scope ${JSON.stringify(sc.selector)}: a scope is one compound selector with no space, comma or combinator, and no :where()` : "0.1 would not have built this scope: a scope needs the parent it is written against", row("config", "scope")?.now ?? "rewrite it by hand"));
  const unscopedChild = plan?.unscoped === true;
  // a scoped child (a mode or island route) may not write the page's unit, root size or breakpoints (ADR 0003 decision 7; core refuses it, merge.scoped-structure): they are not written into it, and the report lists each as a decision
  if (plan !== undefined && !unscopedChild) {
    theme.scopedChild = true;
    for (const k of ["queryUnit", "rootSize"] as const) {
      if (theme[k] === undefined) continue;
      const v = JSON.stringify(theme[k]);
      delete theme[k];
      const at = configDone.findIndex((e) => e.startsWith(`${k}: `));
      if (at >= 0) configDone.splice(at, 1);
      items.push(item("config", k, file, `0.1 let the scope's theme set the page's ${k === "queryUnit" ? "media unit" : "root size"}; a scoped child in 0.2 may not (${k === "queryUnit" ? "a media query can't read a variable" : "lengths in the child follow the parent's root size, so a different one would not apply"}), so ${k} ${v} is not written into the child`, "write it in the parent theme, where it applies to the whole page, or make the scope a theme of its own (no route)", [`${k}: ${v}`]));
    }
  }
  for (const k of Object.keys(config)) if (!KNOWN_CONFIG.includes(k)) items.push(item("unmigrated", k, file, `the 0.1 config key ${k} is not in core's table of 0.1 options`, "rewrite it by hand: it is not copied"));

  // ---- targets -> adapter instances (Q1220)
  const targets = Array.isArray(config["targets"]) ? (config["targets"] as unknown[]) : [];
  const instances: Instance[] = [];
  const prefixes: { from: number; use: string; value: string | undefined }[] = [];
  /** 0.1's `classPrefix` and `modePrefix` of the targets that set one: the names 0.1 printed (the migrate CLI lists what moved, `naming.ts`). */
  const classPrefixes: string[] = [];
  const modePrefixes: string[] = [];
  const motion: { from: number; value: true | "scoped" }[] = [];
  const keep: string[] = [];
  const namedBy: string[] = [];
  const contentGlobs: string[] = [];
  /** The colour-scheme option of each target that has one (`colorScheme` on css, `scheme` on styled-components): 0.1 followed the OS and took the attribute unless it was attribute-only. */
  const schemes: { from: number; label: string; key: string; sc?: true; value: "light-dark" | "blocks" | "media" | "both" | "attribute" }[] = [];
  const stop = (k: number): string => `config.adapters[${k}]`;

  targets.forEach((t, k) => {
    const path = stop(k);
    if (!isObj(t)) return void items.push(item("unmigrated", path, file, `target ${k} is not an object`, "write the adapter instance by hand"));
    const adapter = t["adapter"];
    let use: string | undefined;
    let options: Dict = {};
    if (isObj(adapter) && typeof adapter["__refractAdapter"] === "string") {
      use = adapter["__refractAdapter"];
      options = isObj(adapter["options"]) ? adapter["options"] : {};
    } else if (isObj(adapter) && typeof adapter["name"] === "string") use = adapter["name"];
    const inst: Dict = {};
    const done: string[] = [];
    const changed: string[] = [];
    if (use === undefined) {
      items.push(item("adapter", path, file, `target ${k} has an adapter migrate cannot identify`, `write the adapter instance by hand: adapters: [{ use: "<its package>" }]`));
      use = "<adapter>";
    } else if (!KNOWN_USES.includes(use)) items.push(item("adapter", path, file, `target ${k} uses the adapter ${use}, which migrate does not know`, `install the 0.2 build of ${use} if it has one, and write { use: ${text(use)} } with its options`));
    const label = `target ${k} (${typeof t["name"] === "string" && t["name"] !== use ? `${t["name"]}, ${use}` : use})`;
    inst["use"] = use;
    if (typeof t["name"] === "string" && t["name"] !== use) inst["name"] = t["name"];
    const outDir = typeof t["outDir"] === "string" ? (t["outDir"] as string) : undefined;
    const outAbs = outDir === undefined ? undefined : resolve(i.inputDir, outDir);
    // emit
    const emit = t["emit"];
    const emitType = isObj(emit) ? emit["type"] : emit;
    if (emitType === "components") inst["files"] = "components";
    else if (emit !== undefined && emitType !== "single" && !(isObj(emit) && emitType === undefined && Object.keys(emit).every((x) => x === "file")))
      classify(path, "target", "emit", [], "adapter", [`${label} had emit: ${typeof emit === "string" ? text(emit) : JSON.stringify(emit)}`]);
    // banner
    const banner = t["banner"];
    if (banner !== undefined && banner !== false && banner !== "") {
      const line = bannerLine(banner, outAbs ?? i.inputDir);
      if (line === undefined) items.push(item("adapter", path, file, "the banner could not be read", "write banner: \"<text>\" on the adapter instance"));
      else {
        inst["banner"] = line;
        if (typeof banner !== "string") done.push(`banner: written as its text, ${line}; the text is frozen at this version of the package (write banner by hand to keep it current), and 0.1's \`built with Refract <version>\` tail is not part of it`);
      }
    }
    // the other target options
    for (const key of Object.keys(t)) {
      if (["adapter", "outDir", "name", "emit", "banner"].includes(key) || t[key] === undefined) continue;
      if (key === "keep" && Array.isArray(t[key])) {
        for (const x of t[key] as unknown[]) if (typeof x === "string" && !keep.includes(x)) keep.push(x);
      } else {
        if (key === "content") {
          theme.content = true;
          // 0.1 read the globs from the config's folder
          for (const g of Array.isArray(t[key]) ? (t[key] as unknown[]) : typeof t[key] === "string" ? [t[key]] : []) if (typeof g === "string" && !contentGlobs.includes(resolve(i.inputDir, g))) contentGlobs.push(resolve(i.inputDir, g));
        }
        classify(path, "target", key, done);
      }
    }
    // adapter options
    if (use === "styled-components" && options["language"] !== "js") inst["js"] = false;
    if (use === "json") inst["modes"] = true; // 0.1's JSON file held the per-mode token values (its `modes` key); 0.2 prints them only with `modes: true`
    for (const [key, v] of Object.entries(options)) {
      if (v === undefined || key === "language") continue;
      if (key === "naming") {
        theme.customNaming = true;
        namedBy.push(`${label}: ${isObj(v) && "__shortNames" in v ? "naming: shortNames()" : "a custom naming hook"}`);
        continue;
      }
      if (key === "classPrefix" && typeof v === "string") classPrefixes.push(v);
      if (key === "modePrefix" && typeof v === "string") modePrefixes.push(v);
      if (key === "prefix") prefixes.push({ from: k, use, value: typeof v === "string" ? v : undefined });
      else if (key === "inline") {
        if (v === true) inst["values"] = "baked";
      } else if (key === "minify") {
        if (v === true) inst["minify"] = true;
      } else if (key === "forcedColors") {
        if (v === true) inst["forcedColors"] = true;
      } else if (key === "reducedMotion") {
        if (v === true || v === "scoped") motion.push({ from: k, value: v });
      } else if (key === "layer" || key === "colorFormat") continue; // the defaults below
      else if ((key === "colorScheme" && (v === "light-dark" || v === "blocks")) || (key === "scheme" && (v === "media" || v === "both" || v === "attribute"))) {
        schemes.push({ from: k, label, key, ...(use === "styled-components" && { sc: true as const }), value: v });
        if (v === "blocks") done.push(`colorScheme: "blocks" is 0.1's default, and 0.2's theme mode follows the OS and takes data-<prefix>-theme with no setting`);
      } else classify(path, "adapter", key, done);
    }
    // defaults that changed with no key to show it (Q1240)
    const printsCss = use === "css" || use === "scss";
    if (printsCss) {
      const layer = options["layer"];
      if (layer === undefined || layer === false) changed.push("layer: 0.1 printed this target's CSS with no @layer unless layer was set; 0.2 always prints it in @layer refract, so the app's unlayered CSS now wins over the theme's");
      else done.push(`layer: ${row("adapter", "layer")?.now ?? "the cascade layer is always named refract"}`);
    }
    if (use === "css") {
      const was = options["colorFormat"] ?? "rgb";
      if (was !== "oklch") changed.push(`colorFormat: 0.1 printed colours as ${String(was)} here; 0.2 prints the resolved colour as oklch() with no setting`);
      else done.push(`colorFormat: ${row("adapter", "colorFormat")?.now ?? "colours print in one form"}`);
    }
    if (changed.length > 0) items.push(item("adapter", path, file, `${label}: the output differs from 0.1's with no option to show it`, "compare the built CSS with 0.1's before you ship it", changed));
    if (done.length > 0) items.push(item("done", path, file, `${label}: ${done.length === 1 ? "this 0.1 option needs" : "these 0.1 options need"} nothing more`, "", done));
    if ((use === "css" || use === "scss" || use === "styled-components") && options["prefix"] === undefined) prefixes.push({ from: k, use, value: undefined });
    instances.push({ use, fields: inst, from: k, emit, options, flags: { ...(t["preview"] !== undefined && t["preview"] !== false && { preview: true }), ...(t["guide"] !== undefined && t["guide"] !== false && { guide: true }) }, ...(outDir !== undefined && { outDirText: outDir }), ...(outAbs !== undefined && { outAbs }) });
  });

  // naming: the class names the report tells are 0.1's defaults, so a target that named its classes another way printed other ones (step 222b)
  if (namedBy.length > 0)
    items.push(item("adapter", "config.adapters", file, `${namedBy.length === 1 ? "a target names" : "targets name"} its classes with naming: the utility class names the report tells (<was>-utilities-...) are 0.1's default names, and this theme printed others`, "read the old names from the markup or the printed CSS: 0.2's names are the catalogue's whatever naming was, and a keep name in the target's own naming is listed, not rewritten", namedBy));
  // ---- the colour scheme: 0.1's css `colorScheme: "light-dark"` and styled-components `scheme` are the theme mode's binding to the OS in 0.2 (Q1230)
  const explicit = new Set(schemes.map((x) => x.from));
  const follows = (x: (typeof schemes)[number]): boolean => x.value !== "attribute";
  // a css, scss or styled-components target with no option followed the OS (css's blocks and styled-components' media are the defaults)
  const implicit = instances.filter((x) => ["css", "scss", "styled-components"].includes(x.use) && !explicit.has(x.from));
  const attrOnly = schemes.filter((x) => !follows(x));
  const binds = schemes.filter((x) => follows(x) && x.value !== "blocks");
  const schemeLine = (x: (typeof schemes)[number]): string =>
    x.value === "light-dark"
      ? `${x.label}: colorScheme "light-dark": 0.2 prints no light-dark(): each dark value is a block under the OS query and under data-<prefix>-theme, and the attribute beats the OS as color-scheme did`
      : x.value === "media"
        ? `${x.label}: scheme "media": the OS decides; 0.2's theme mode also takes data-<prefix>-theme, which 0.1's media-only recipes ignored`
        : x.value === "both"
          ? `${x.label}: scheme "both": the OS and data-<prefix>-theme, as in 0.1`
          : `${x.label}: scheme "attribute": 0.1 set the theme from [data-theme] only and never read the OS; 0.2's theme mode follows the OS unless it is told not to, so bind is off (the attribute is data-<prefix>-theme)${x.sc ? "; 0.1's token variables in the styled-components GlobalStyle obeyed the same scheme (attribute blocks only, no prefers-color-scheme block), so bind: false keeps them as they were" : ""}`;
  if (attrOnly.length > 0 && (binds.length > 0 || implicit.length > 0 || schemes.some((x) => x.value === "blocks")))
    items.push(item("adapter", "modes.theme", file, "the targets disagree on the theme mode: some follow the OS (prefers-color-scheme) and some are attribute-only, and 0.2 has one theme mode for every output", "0.2 binds the theme mode to the OS by default, so every output follows it (nothing is written): write modes.theme.bind: false in the theme to make the theme mode attribute-only for every output", [...attrOnly.map(schemeLine), ...binds.map(schemeLine)]));
  else if (attrOnly.length > 0) theme.scheme = { want: "off", lines: attrOnly.map(schemeLine) };
  else if (binds.length > 0) theme.scheme = { want: "bind", lines: binds.map(schemeLine) };

  // ---- `theme.media`: the styled-components output had it (`theme.media.md.min`, `theme.media.min("md")`, `max`, `between`, `exact`); it is code that calls the generated helpers, not theme (Q1229)
  const scTargets = instances.filter((x) => x.use === "styled-components");
  if (scTargets.length > 0)
    items.push(item("call-site", "theme.media", file, "0.1's styled-components output put media helpers on the theme (theme.media.min(\"md\"), theme.media.md.min, max, between, exact), and each call is rewritten by hand (--scan names them, with the line of each)", "import media from \"@refract-theme/styled\" and call media.up(name) for 0.1's min (from the breakpoint up), media.only(name) for exact (the breakpoint up to the next one), media.down(name) for below a breakpoint (0.1's max(name) reached up to the next breakpoint, so write media.down(<the next breakpoint>) for the same query) and media.between(a, b) from a up to below b", scTargets.map((x) => `target ${x.from} (${typeof x.fields["name"] === "string" ? `${x.fields["name"]}, ` : ""}styled-components)`)));

  // ---- names: a second instance of one adapter needs a name of its own, made from its outDir when 0.1's target had none
  const seen = new Map<string, number>();
  const taken = new Set<string>(instances.flatMap((x) => (typeof x.fields["name"] === "string" ? [x.fields["name"] as string] : [])));
  for (const x of instances) {
    const n = (seen.get(x.use) ?? 0) + 1;
    seen.set(x.use, n);
    if (n > 1 && x.fields["name"] === undefined) {
      const name = derivedName(x.use, x.outAbs, n, taken);
      taken.add(name);
      x.fields["name"] = name;
      x.derived = true;
    }
  }

  // ---- where the files go: a top-level out holds the targets' common folder, each instance's out is under it (an instance's out is a folder under the theme's own, ADR 0006 decision 2)
  let topOut: string | undefined;
  const withOut = instances.filter((x) => x.outAbs !== undefined);
  const defaultOut = resolve(i.outDir, "refract");
  const landing = new Map<Instance, string>();
  if (withOut.length > 0) {
    const common = commonDir(withOut.map((x) => x.outAbs!));
    const rel = posix(relative(i.outDir, common));
    if (rel === "") {
      // 0.1 wrote straight into the config's folder: 0.2 prints a folder of files (manifest, index.js, ...) and cannot share it
      items.push(item("adapter", "config.out", file, "0.1 wrote into the config's own folder (outDir . or the folder the targets share), and 0.2 prints a folder of its own files", "the files go under ./refract (the default out); write out in the config for another folder"));
      for (const x of withOut) {
        const r = posix(relative(i.outDir, x.outAbs!));
        if (r !== "") x.fields["out"] = `./${r}`;
        landing.set(x, r === "" ? defaultOut : resolve(defaultOut, r));
      }
    } else {
      topOut = landed(rel);
      for (const x of withOut) {
        const r = posix(relative(common, x.outAbs!));
        if (r !== "") x.fields["out"] = `./${r}`;
        landing.set(x, x.outAbs!);
      }
    }
  }

  // the scss adapter makes a `scss/` folder of its own: a target whose folder is that one, directly under the config's out, takes no out (or the module lands in scss/scss). Not where another instance would then write the same files
  const outOf = (x: Instance): string => (typeof x.fields["out"] === "string" ? (x.fields["out"] as string) : "");
  const moduleFolders: string[] = [];
  for (const x of instances) {
    if (x.use !== "scss" || notYetOf(x.use, x.fields) !== undefined || outOf(x) !== "./scss") continue;
    if (instances.some((y) => y !== x && notYetOf(y.use, y.fields) === undefined && (outOf(y).startsWith("./scss/") || (y.use === "scss" && outOf(y) === "")))) continue;
    delete x.fields["out"];
    if (x.outAbs !== undefined) moduleFolders.push(x.outAbs);
    landing.set(x, topOut === undefined ? defaultOut : resolve(i.outDir, topOut));
  }

  /** The folder an instance prints into, from the project's folder (the 0.1 config's), which the report's load path names. */
  const folderOf = (x: Instance): string => posix(relative(i.inputDir, landing.get(x) ?? (topOut === undefined ? defaultOut : resolve(i.outDir, topOut)))) || ".";
  const nsNow = sassNames(prefix0(prefixes));

  // the files: each target's 0.1 files and the 0.2 files in their place (ADR 0006 decision 3, ADR 0010 decisions 2-5)
  for (const x of instances) {
    const moves = fileMoves(x.use, x.emit, x.options ?? {}, x.fields["files"] === "components", x.flags ?? {}, { ...nsNow, base: folderOf(x) });
    if (moves.length === 0) continue;
    const dir = landed(posix(relative(i.inputDir, landing.get(x) ?? defaultOut)));
    const was = x.outDirText === undefined ? "" : `${x.outDirText.replace(/\/$/, "")}/`;
    const label = `target ${x.from} (${typeof x.fields["name"] === "string" ? `${x.fields["name"]}, ` : ""}${x.use})`;
    items.push(item("rename", `config.adapters[${x.from}].files`, file, `${label}: 0.1 wrote ${moves.length === 1 ? "this file" : "these files"} and 0.2 writes ${moves.length === 1 ? "this one" : "these"} in the output folder ${dir} (the config's out, with the instance's own folder under it when it names one)`, "change every import and every path that names a 0.1 file (the scan lists the ones in code, --scan); the folder is the alias @refract-theme in code", moves.map((m) => `${was}${m.was} → ${m.now === "(none)" ? "no file" : `${dir}/${m.now}`}${m.note === undefined ? "" : ` (${m.note})`}`)));
  }

  // 0.1 stamped each output folder with the build's id; 0.2 has none (ADR 0005 decision 5)
  const stamped = instances.filter((x) => x.outDirText !== undefined);
  if (stamped.length > 0)
    items.push(item("rename", "config.out.stamp", file, "0.1 wrote .refract-build.json (the build's stamp) into each output folder; 0.2 writes no such file: there is no build id, and refract build --check is the freshness test", "delete any script, ignore rule or check that reads .refract-build.json, and use refract build --check where a stale output must fail", stamped.map((x) => `${x.outDirText!.replace(/\/$/, "")}/.refract-build.json → no file`)));

  // prefix: the top level when every target that takes one agrees, else the CSS instances' own; a target that set none printed 0.1's default, `dt`, so it is written
  let prefix: string | undefined;
  for (const p of prefixes) if (p.value === undefined) p.value = OLD_DEFAULT_PREFIX;
  if (prefixes.length > 0) {
    const values = new Set(prefixes.map((p) => p.value));
    if (values.size === 1) prefix = prefixes[0]!.value!;
    else {
      const entries: string[] = [];
      for (const p of prefixes) {
        const inst = instances.find((x) => x.from === p.from)!;
        if (p.use === "css") inst.fields["prefix"] = p.value;
        entries.push(`target ${p.from} (${p.use}): ${text(p.value!)}${p.use === "css" ? "" : ", not written: only a css instance takes its own prefix"}`);
      }
      items.push(item("adapter", "config.prefix", file, "the targets did not agree on a prefix", row("adapter", "prefix")?.now ?? "prefix names classes, attributes and variables", entries));
    }
  }

  if (plan !== undefined) {
    // the 0.1 selector that is the default brand attribute of the entry is not written: the attribute applies the brand already, and a selector would print its block twice (Q1250)
    if (prefix !== undefined)
      for (const e of plan.entries)
        if (e.selector !== undefined && new RegExp(`^\\[data-${prefix === "" ? "" : `${prefix.replace(/[^\w-]/g, "\\$&")}-`}brand=["']?${e.name.replace(/[^\w-]/g, "\\$&")}["']?\\]$`).test(e.selector)) delete e.selector;
    items.push(...entryItems(plan.entries, prefix, file, i.raw));
  }

  // reducedMotion and keep: theme keys
  if (motion.length > 0) {
    theme.reducedMotion = motion[0]!.value;
    configDone.push(`globals.reducedMotion: ${JSON.stringify(motion[0]!.value)} in the theme (the adapter option reducedMotion)`);
    const other = motion.filter((m) => m.value !== motion[0]!.value);
    if (other.length > 0) items.push(item("config", "globals.reducedMotion", file, `the targets had different reducedMotion values: ${JSON.stringify(motion[0]!.value)} is written`, row("adapter", "reducedMotion")?.now ?? "set globals.reducedMotion in the theme", [`target ${other[0]!.from} had ${JSON.stringify(other[0]!.value)}`]));
  }
  if (keep.length > 0) {
    theme.keep = keep;
    configDone.push(`utilities.keep: ${JSON.stringify(keep)} in the theme (the target option keep)`);
  }
  if (configDone.length > 0) items.push(item("done", "config", file, "These 0.1 config keys are written into the theme or need nothing more", "", configDone));

  // ---- not-yet instances are written commented out, with the text of core's own table
  for (const x of instances) {
    const why = notYetOf(x.use, x.fields);
    if (why !== undefined) {
      x.comment = why;
      items.push(item("adapter", stop(x.from), file, `${why}; the instance is written commented out in the config`, "remove the comment marks when the release that brings it is installed"));
    } else if (!KNOWN_USES.includes(x.use)) x.comment = "an adapter migrate does not know";
  }

  // ---- core's check of the live config: a key it refuses (a name, an out, a prefix) is dropped and listed, anything else is an error of the written config
  const live = (): Dict => ({
    ...(prefix !== undefined && { prefix }),
    ...(topOut !== undefined && { out: topOut }),
    themes: plan === undefined ? [i.themeRef] : plan.entries.filter((e) => e.comment === undefined).map((e) => liveEntry(e)),
    ...(instances.length > 0 && { adapters: instances.filter((x) => x.comment === undefined).map((x) => x.fields) }),
  });
  let messages: Message[] = [];
  for (let round = 0; round < 8; round++) {
    messages = checkConfig(clone(live()), "refract.config.ts").filter((m) => m.level === "error");
    let changed = false;
    for (const m of messages) {
      const at = /^adapters\[(\d+)\]\.(name|out|prefix)$/.exec(m.path);
      if (at !== null) {
        const inst = instances.filter((x) => x.comment === undefined)[Number(at[1])];
        if (inst === undefined || !(at[2]! in inst.fields)) continue;
        if (at[2] === "name" && inst.derived === true && inst.fields["name"] !== `${inst.use}-${inst.from + 1}`) inst.fields["name"] = `${inst.use}-${inst.from + 1}`;
        else {
          items.push(item("adapter", stop(inst.from), file, `${at[2]} is not written: ${m.problem}`, m.fix ?? "write it by hand"));
          delete inst.fields[at[2]!];
        }
        changed = true;
      } else if (m.path === "prefix" && prefix !== undefined) {
        items.push(item("adapter", "config.prefix", file, `prefix is not written: ${m.problem}`, m.fix ?? "write it by hand"));
        prefix = undefined;
        changed = true;
      } else if (m.path === "out" && topOut !== undefined) {
        items.push(item("adapter", "config.out", file, `out is not written: ${m.problem}`, `0.1 wrote to ${posix(relative(i.outDir, commonDir(withOut.map((x) => x.outAbs!)))) || "."}: write out by hand`));
        topOut = undefined;
        changed = true;
      }
    }
    if (!changed) break;
  }

  // core's resolver on the live config: a config that checks but cannot build (a scoped child no theme builds, a folder inside another) is a check error of the written config (Q1253)
  const resolved = resolveConfig(clone(live()) as never, { file: "refract.config.ts", ...(nearestPackage(i.inputDir)?.json !== undefined && { packageJson: nearestPackage(i.inputDir)!.json as { name?: string } }) });
  for (const m of resolved.messages) if (m.level === "error" && !messages.some((x) => x.path === m.path && x.problem === m.problem)) messages.push(m);

  // ---- the file
  const lines: string[] = [
    `// Written by refract migrate from ${file} (a 0.1 build config). Each 0.1 key it could not rewrite is a line of migrate-report.md.`,
    `import type { RefractConfig } from "${i.core}/config";`,
    "",
    "export default {",
  ];
  if (prefix !== undefined) lines.push(`  prefix: ${text(prefix)},`);
  if (topOut !== undefined) lines.push(`  out: ${text(topOut)},`);
  if (plan === undefined) lines.push(`  themes: [${text(i.themeRef)}],`);
  else {
    lines.push("  themes: [");
    for (const e of plan.entries) lines.push(e.comment === undefined ? `    ${renderEntry(e)},` : `    // ${e.comment}: it is written commented out until then`, ...(e.comment === undefined ? [] : [`    // ${renderEntry(e)},`]));
    lines.push("  ],");
  }
  if (instances.length > 0) {
    lines.push("  adapters: [");
    for (const x of instances) {
      if (x.comment === undefined) lines.push(`    ${render(x.fields)},`);
      else lines.push(`    // ${x.comment}: it is written commented out until then`, `    // ${render(x.fields)},`);
    }
    lines.push("  ],");
  }
  lines.push("} satisfies RefractConfig;", "");

  // ---- next steps: what the author does by hand now
  const next: string[] = [`delete ${file}, the 0.1 config: refract.config.ts replaces it`];
  const packages = [...new Set(instances.flatMap((x) => (Object.prototype.hasOwnProperty.call(OLD_ADAPTER_PACKAGES, x.use) ? [OLD_ADAPTER_PACKAGES[x.use]!] : [])))];
  if (packages.length > 0) next.push(`uninstall the 0.1 adapter packages it imported: ${packages.join(", ")}; each 0.2 adapter is its own package (@refractkit/<adapter>)`);
  // the 0.2 adapters the written config names that are not installed (a live instance only; a commented one is not built yet)
  // (`OLD_ADAPTER_PACKAGES` holds the short names 0.1 had a package for; each is `@refractkit/<name>` in 0.2, core's `adapterPackages`)
  // looked for from the folder the config is written to (that is where the project builds), under the 0.2 name only (an installed 0.1 adapter is not the 0.2 one)
  const missing = [...new Set(instances.filter((y) => y.comment === undefined && Object.prototype.hasOwnProperty.call(OLD_ADAPTER_PACKAGES, y.use)).map((y) => y.use))].filter((use) => installedAt(i.outDir, `@refractkit/${use}`) === undefined).map((use) => `@refractkit/${use}`);
  if (missing.length > 0) next.push(`install the adapters the written config names: ${missing.map((m) => `npm install -D ${m}`).join("; ")}`);
  for (const dir of moduleFolders.filter((d) => [...landing.values()].some((l) => resolve(l, "scss") === d))) next.push(`the Sass module lands in ${landed(posix(relative(i.outDir, dir)))}, the folder 0.1 wrote to: delete 0.1's files there (Sass refuses to load \`theme\` where theme.scss stands beside _theme.scss)`);
  // a live scss instance: the compiler (the adapter's optional peer), and how a stylesheet loads the output
  const scss = instances.filter((y) => y.use === "scss" && y.comment === undefined);
  if (scss.length > 0) {
    const have = sassInstalled(i.outDir);
    if (have === undefined) next.push("install the Sass compiler, the scss adapter's peer (1.50.0 or later): npm install -D sass@^1.50.0");
    else if (have.old) next.push(`${have.name} ${have.version} is older than the Sass theme needs (1.50.0): npm install -D ${have.name}@^1.50.0`);
    const s = sassNames(resolved.config?.prefix ?? prefix ?? "df", folderOf(scss[0]!));
    next.push(`Sass: \`${themeUse(s.base)}\` once, in the root stylesheet, and \`${apiUse(s)}\` in each stylesheet that reads variables or mixins, with the project root on Sass's load paths (Vite: css.preprocessorOptions.scss.loadPaths, and .sass for the indented syntax; Next: sassOptions.loadPaths; the sass CLI: --load-path=.)`);
    next.push(`0.1's SCSS had variables, classes and files, and no maps, mixins, functions or media helpers of its own, so none of those is renamed; 0.2 has ${s.ns}.$tokens, ${s.ns}.value(), a mixin per component part, ${s.ns}.typography() and ${s.ns}.media-up()`);
  }
  // styled-components: the range the app declares, the root, and the alias
  const scLive = instances.find((y) => y.use === "styled-components" && y.comment === undefined);
  let styled: Modules | undefined;
  if (scLive !== undefined) {
    const at = (x: Instance, file: string): string => ["@refract-theme", ...(typeof x.fields["out"] === "string" ? [(x.fields["out"] as string).replace(/^\.\//, "")] : []), file].join("/");
    const css = instances.find((y) => y.use === "css" && y.comment === undefined && y.fields["values"] === undefined);
    const folders = instances.flatMap((y) => (y.use === "styled-components" && y.comment === undefined && y.outAbs !== undefined ? [{ abs: posix(resolve(y.outAbs)), styled: at(y, "styled"), name: typeof y.fields["name"] === "string" ? (y.fields["name"] as string) : String(y.from), outAbs: y.outAbs, emit: y.emit, options: y.options ?? {} }] : []));
    const modules: Modules = { styled: at(scLive, "styled"), ...(css !== undefined && { css: at(css, "theme.css") }), folders: folders.map(({ abs, styled: module, name }) => ({ abs, styled: module, name })) };
    styled = modules;
    for (const x of folders) {
      const old = oldScFiles(x.outAbs, x.emit, x.options);
      next.push(`delete 0.1's styled-components files in ${landed(posix(relative(i.outDir, x.outAbs)))}: ${old.join(", ")}; 0.2 writes none of them, and \`tsc\` fails while they are there`);
    }
    for (const x of folders.filter((y) => y.styled !== modules.styled)) next.push(`styled-components: the instance ${x.name} is "${x.styled}": a file that imported from ${posix(relative(i.outDir, x.outAbs))} is told that module`);
    const pkg = nearestPackage(i.outDir)?.json;
    const declared = ["dependencies", "devDependencies", "peerDependencies"].map((k) => (isObj(pkg?.[k]) ? (pkg![k] as Dict)["styled-components"] : undefined)).find((v) => typeof v === "string") as string | undefined;
    if (declared === undefined) next.push("install styled-components 6.4.0 or later, the adapter's peer: npm install styled-components@^6.4.0");
    else {
      const allows = allowsLess(declared, [6, 4, 0]);
      if (allows === true) next.push(`raise styled-components to 6.4.0 or later (package.json declares ${JSON.stringify(declared)}, which allows less, and the modules stop on load with an older one): npm install styled-components@^6.4.0`);
      else if (allows === undefined) next.push(`check that styled-components is 6.4.0 or later (package.json declares ${JSON.stringify(declared)}, which migrate cannot read)`);
    }
    next.push(
      styled.css === undefined
        ? `render <GlobalStyle /> from "${styled.styled}" once at the app's root: it holds the tokens, so the theme has none without it (0.1 needed it only for globals)`
        : `import "${styled.css}"; once at the app's root and render no <GlobalStyle />: the css adapter is listed too, and both would load the theme twice`,
    );
    if (isObj(i.raw) && isObj(i.raw["typography"]) && i.raw["typography"]["fontFaces"] !== undefined) next.push(`import "${styled.styled}/fonts.css"; once at the app's root: the font faces are not in GlobalStyle`);
    const out = landed(posix(relative(i.outDir, topOut === undefined ? defaultOut : resolve(i.outDir, topOut))));
    next.push(`point the alias at the output: "paths": { "@refract-theme": ["${out}/index"], "@refract-theme/*": ["${out}/*"] } in tsconfig.json, and the same alias in the bundler (Vite: resolve.alias and the @refractkit/vite plugin; Next: the @refractkit/next plugin); a type check that runs before the bundler needs "prebuild": "refract build"`);
  }
  if (plan !== undefined && !unscopedChild) {
    const where = topOut ?? "./refract";
    const child = plan.entries.find((e) => e.own === true)!;
    if (child.route === "island") next.push(`the brand ${child.name} is ${where}/scopes/${child.name}.css: load it after the theme's CSS`);
    else next.push(`the folder ${where} now holds the whole build (the parent with the brand folded in), not a delta: stop loading the parent's 0.1 CSS beside it`);
    if (parentInfo.state !== "v2") next.push("a scoped child may change tokens only; check it adds none");
    for (const x of instances.filter((y) => y.comment === undefined && (y.use === "json" || y.use === "styled-components"))) {
      const label = typeof x.fields["name"] === "string" ? `${x.fields["name"]} (${x.use})` : x.use;
      const folder = `${where}${typeof x.fields["out"] === "string" ? `/${(x.fields["out"] as string).replace(/^\.\//, "")}` : ""}`;
      if (x.use === "json") next.push(child.route === "island" ? `${label}: ${folder}/scopes/${child.name}.json holds only the tokens the island changes (at the defaults and per mode, as the target is written with modes: true), with no rules and no registry` : `${label}: ${folder}/theme.json holds every token with the brand ${child.name} as a value of the brand mode (the target is written with modes: true), not a separate delta file`);
    }
    if (styled !== undefined) {
      const island = child.route === "island" ? `render <${upper(child.name)}GlobalStyle /> from "${styled.styled}/scopes/${kebab(child.name)}" once on a page that uses it, and ` : "";
      next.push(`styled-components: the brand ${child.name} is in the same styled module: ${island}put <Scope value=${text(child.name)}> (from "${styled.styled}") around the section it applies to`);
    }
  } else if (plan !== undefined) next.push(`the folder ${topOut ?? "./refract"} holds the whole white-label build (the parent with the child folded in): load it in place of the parent's CSS on that page`);
  for (const x of instances.filter((y) => y.comment === undefined)) {
    const where = landing.get(x) ?? defaultOut;
    next.push(`${typeof x.fields["name"] === "string" ? `${x.fields["name"]} (${x.use})` : x.use} prints into ${landed(posix(relative(i.outDir, where)))}; its files are named as 0.2 names them, so imports of 0.1's files are call sites to update`);
  }
  const naming: Naming = {
    was: prefixes[0]?.value ?? OLD_DEFAULT_PREFIX,
    ...(classPrefixes[0] !== undefined && { classPrefix: classPrefixes[0] }),
    ...(modePrefixes[0] !== undefined && { modePrefix: modePrefixes[0] }),
    now: resolved.config?.prefix ?? prefix ?? "df",
  };
  return { text: lines.join("\n"), items, theme, instances, messages, next, ...(styled !== undefined && { styled }), sass: instances.filter((x) => x.use === "scss").map((x) => ({ base: folderOf(x), ...(x.outAbs !== undefined && { outAbs: x.outAbs }) })), ...(plan !== undefined && { plan }), parent: parentInfo, naming, contentGlobs, outputs: [defaultOut, ...instances.flatMap((x) => [...(x.outAbs === undefined ? [] : [x.outAbs]), ...(landing.get(x) === undefined ? [] : [landing.get(x)!])])], targets: instances.map((x) => ({ use: x.use, emit: x.emit, options: x.options ?? {}, flags: x.flags ?? {}, ...(x.outAbs !== undefined && { outAbs: x.outAbs }) })) };
}

/** `refract build` as a script runs it: bare, through npx, pnpm (exec) or yarn, or by the library's package name. */
const BUILD_COMMAND = /(^|[\s/])refract\s+build(\s|$)/;
/** The scripts of the `package.json` nearest the input that run `refract build` with a 0.1 flag (`--target`, `--out`, `--content`, or `--config` naming 0.1's file: the `cli` and `file` rows of core's table), as `call-site` items. Never edits it. */
export function scriptItems(pkg: { file: string; json: Dict } | undefined, shown: string): ReportItem[] {
  const scripts = pkg?.json["scripts"];
  if (!isObj(scripts)) return [];
  const out: ReportItem[] = [];
  const add = (name: string, command: string, what: string, fix: string): void => void out.push({ kind: "call-site", path: `scripts.${name}`, source: { file: shown }, what: `the script ${text(name)} ${what} (${shown}: ${command})`, fix, entries: [] });
  for (const [name, command] of Object.entries(scripts)) {
    if (typeof command !== "string") continue;
    // only the flags of the refract build command itself: `refract build && vite build --target es2020` is not one
    for (const segment of command.split(/&&|\|\||;|\|/)) {
      if (!BUILD_COMMAND.test(segment)) continue;
      for (const flag of ["--target", "--out", "--content"]) {
        if (!new RegExp(`(^|\\s)${flag}(=|\\s|$)`).test(segment)) continue;
        add(name, command, `runs refract build with ${flag}, a flag of 0.1's build`, legacyOption("cli", flag)?.now ?? `${flag} is not a flag of this build`);
      }
      const cfg = /(?:^|\s)--config(?:=|\s+)(\S+)/.exec(segment);
      const legacy = cfg === null ? undefined : legacyOption("file", posix(cfg[1]!).split("/").pop()!);
      if (legacy !== undefined) add(name, command, `runs refract build with --config ${cfg![1]!}, the file name of 0.1's config`, legacy.now);
    }
  }
  return out;
}

/** Whether the written theme uses the theme mode: a token's `modes` table, a `mode` condition or a `sets` that names `theme` (the registry's own `modes` key does not count: it only adjusts a mode). */
function usesThemeMode(tree: Dict): boolean {
  const walk = (node: unknown): boolean => {
    if (Array.isArray(node)) return node.some(walk);
    if (!isObj(node)) return false;
    return Object.entries(node).some(([k, v]) => ((k === "modes" || k === "mode" || k === "sets") && isObj(v) && "theme" in v) || walk(v));
  };
  return Object.entries(tree).some(([k, v]) => k !== "modes" && walk(v));
}

/** The migrated theme with the keys the config held: `extends`, `queryUnit`, `rootSize` after `format`, `globals.reducedMotion`, and `utilities.keep`. A key the migrated theme already has is not replaced: it is listed. */
export function withConfigKeys(raw: Dict, t0: ThemeKeys, items: ReportItem[], file: string, was = "", names?: UtilityNames): Dict {
  // the targets' keep names the printed classes (<prefix>-utilities-md-padding-lg): each is the 0.2 class the written block can make, or is listed with why (peer variants, a palette tone 0.2 does not write, a keyword 0.2 lacks)
  const keptNames: string[] = [];
  const listed: { name: string; why: string }[] = [];
  for (const n of t0.keep ?? []) {
    // a target with its own naming printed other names: migrate reads 0.1's defaults only, so a name is never called "not a 0.1 class" here
    const r = t0.customNaming === true ? { why: "the target names its classes with naming, so migrate cannot tell which 0.1 family this is" } : keepName(String(n), was, names, raw);
    if ("to" in r) {
      if (!keptNames.includes(r.to)) keptNames.push(r.to);
    } else listed.push({ name: String(n), why: r.why });
  }
  const t: ThemeKeys = { ...t0 };
  const skip = new Set<string>();
  if (keptNames.length === 0) delete t.keep;
  else t.keep = keptNames;
  const out: Dict = {};
  const put = (k: string, v: unknown): void => void Object.defineProperty(out, k, { value: v, enumerable: true, writable: true, configurable: true });
  const has = (k: string): boolean => Object.prototype.hasOwnProperty.call(raw, k);
  if (has("format")) put("format", raw["format"]);
  // the colour-scheme options (Q1230): the theme mode's binding, written when the theme uses a theme mode
  let themeMode: Dict | undefined;
  if (t.scheme !== undefined) {
    if (!usesThemeMode(raw)) items.push(item("done", "modes.theme", file, "the theme uses no theme mode (no token, condition or pair names a theme value), so there is nothing to bind", "", t.scheme.lines));
    // 0.2's theme mode follows the OS with no setting (ADR 0003 decision 1), so a theme that followed it in 0.1 writes nothing (Q1268)
    else if (t.scheme.want === "bind") items.push(item("done", "modes.theme", file, "the theme mode follows the OS (prefers-color-scheme: dark) and takes data-<prefix>-theme above it, as in 0.1: that is 0.2's default, so nothing is written", "", t.scheme.lines));
    else if (has("modes") && !(isObj(raw["modes"]) && !("theme" in raw["modes"]))) items.push(item("unmigrated", "modes.theme", file, "the theme mode's binding (bind: false) is not written: the theme's modes already has a theme entry, or is not a map", "write modes.theme.bind: false in the theme by hand", t.scheme.lines));
    else {
      themeMode = { bind: false };
      items.push(item("adapter", "modes.theme", file, "the theme mode is attribute-only: modes.theme.bind is false, so the OS is not followed and data-<prefix>-theme alone sets it (0.2 binds the theme mode to the OS unless told not to)", "write modes.theme.bind: { dark: \"(prefers-color-scheme: dark)\" } to follow the OS again", t.scheme.lines));
    }
  }
  const keys: [string, unknown][] = [["extends", t.extends], ["queryUnit", t.queryUnit], ["rootSize", t.rootSize], ...(themeMode !== undefined && !has("modes") ? [["modes", { theme: themeMode }] as [string, unknown]] : [])];
  for (const [k, v] of keys) {
    if (v === undefined) continue;
    if (has(k)) items.push(item("unmigrated", k, file, `the config's ${k === "extends" ? "parent" : k === "queryUnit" ? "media.unit" : "baseFontSize"} (${JSON.stringify(v)}) is not written: the theme already has ${k}`, `merge them by hand: write ${k} once in the theme`));
    else put(k, v);
  }
  if (t.scopedChild === true && has("breakpoints")) {
    items.push(item("config", "breakpoints", file, "the scope's theme wrote breakpoints; a scoped child in 0.2 may not (a media query can't read a variable), so they are not written into the child", "write them in the parent theme, where they apply to the whole page, or make the scope a theme of its own (no route)", [`breakpoints: ${JSON.stringify(raw["breakpoints"])}`]));
    skip.add("breakpoints");
  }
  const keepAt = (u: unknown): boolean => isObj(u) && !Object.prototype.hasOwnProperty.call(u, "keep");
  for (const [k, v] of Object.entries(raw)) {
    if (k === "format" || skip.has(k)) continue;
    put(k, k === "utilities" && t.keep !== undefined && keepAt(v) ? { ...(v as Dict), keep: t.keep } : k === "modes" && themeMode !== undefined && isObj(v) ? { theme: themeMode, ...v } : v);
  }
  const keepCount = (t0.keep ?? []).length;
  if (keepCount > 0) {
    // counts, not the array (R-IN-8): the names rewritten are in utilities.keep, the names listed are told once per reason
    const byWhy = new Map<string, string[]>();
    for (const l of listed) byWhy.set(l.why, [...(byWhy.get(l.why) ?? []), l.name]);
    const e = [...byWhy].map(([why, ns]) => `${ns.length} ${ns.length === 1 ? "name" : "names"}: ${why} (${ns.slice(0, 3).join(", ")}${ns.length > 3 ? ", ..." : ""})`);
    items.push(item("utility", "utilities.keep", file, `the targets' keep (${keepCount} ${keepCount === 1 ? "name" : "names"}) is written as utilities.keep in 0.2's class names: ${keptNames.length} distinct ${keptNames.length === 1 ? "name" : "names"} written (counted after two 0.1 names with one 0.2 name are one), ${listed.length} listed`, "none", []));
    if (t0.content === true && keptNames.length > 0) items.push(item("utility", "utilities.keep", file, "0.1 trimmed the utilities by scanning the target's content and kept the keep names beyond it; 0.2's keep without a content scan is an allow-list: only the names written print", "write content in the 0.2 config if the build should scan files, or list every class you use in utilities.keep", []));
    if (listed.length > 0) items.push(item("dropped", "utilities.keep", file, `${listed.length} keep ${listed.length === 1 ? "name has" : "names have"} no 0.2 class, so ${listed.length === 1 ? "it is" : "they are"} not written`, "write the 0.2 class by hand if one exists, or remove the name from your markup", e));
  }
  if (t0.keep !== undefined && t0.keep.length > 0 && t.keep !== undefined) {
    if (!has("utilities")) put("utilities", { keep: t.keep });
    else if (!keepAt(raw["utilities"])) items.push(item("unmigrated", "utilities.keep", file, `the targets' keep (${JSON.stringify(t.keep)}) is not written: the theme's utilities already has keep, or is not an object`, "write utilities.keep in the theme by hand"));
  }
  // the length slots' units from 0.1's `units` option: written on the slot (a build option beat the slot's own unit in 0.1, so it replaces one)
  for (const [slot, unit] of Object.entries(t.units ?? {})) {
    const [d, s] = slot.split(".") as [string, string];
    const dom = out[d];
    const tok = isObj(dom) ? dom[s] : undefined;
    if (isObj(tok)) (dom as Dict)[s] = { ...tok, unit };
    else items.push(item("unmigrated", `${slot}.unit`, file, `the unit ${JSON.stringify(unit)} of ${slot} is not written: the slot is not an object of tokens`, `write { unit: ${JSON.stringify(unit)}, ... } on ${slot} by hand`));
  }
  if (t.reducedMotion !== undefined) {
    const g = out["globals"];
    if (g === undefined) put("globals", { reducedMotion: t.reducedMotion });
    else if (isObj(g) && !Object.prototype.hasOwnProperty.call(g, "reducedMotion")) put("globals", { ...g, reducedMotion: t.reducedMotion });
    else items.push(item("unmigrated", "globals.reducedMotion", file, `the adapter option reducedMotion (${JSON.stringify(t.reducedMotion)}) is not written: the theme's globals already has it, or is not an object`, "set globals.reducedMotion in the theme by hand"));
  }
  return out;
}
