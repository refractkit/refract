// `migrate` places a 0.1 child config in the 0.2 `themes` list (step 219, ADR 0009 decision 5, R-IN-8, ADR 0001 §9, ADR 0006 decisions 2 and 3, ADR 0010 decision 8, Q1223, Q1224, Q1244-Q1248). A 0.1 child
// config is `parent` + `scope` + `raw`: the scope is one selector with no space or combinator (0.1's own rule), as a string or as `{ selector, isolate: true }`. The route that keeps the 0.1 markup working: one
// class or one attribute selector (core's `SELECTOR`) is a brand-mode child under that selector (`route: "mode"`), any other selector an island (`route: "island"`, the markup changes), and `isolate: true`
// a white-label child (an unscoped entry that extends the parent and builds alone). The parent is loaded the way 0.1 read it: a package or a file, and a parent that is not a 0.2 theme is listed to migrate first.
import { existsSync, statSync } from "node:fs";
import { basename, isAbsolute, relative, resolve, sep } from "node:path";
import { SELECTOR } from "@theme-registry/refract/config";
import { resolvePackage } from "@theme-registry/refract/node";
import { loadInput } from "./load.js";
import type { OldConfig } from "./load.js";
import { isObj } from "./path.js";
import type { Dict, ReportItem } from "./types.js";

/** One entry of the written `themes`. */
export interface Entry {
  name: string;
  theme: string;
  route?: "island" | "mode";
  selector?: string;
  /** The 0.1 scope selector this entry came from (a scoped child). */
  scope?: string;
  /** An isolated scope: a white-label child, an unscoped entry that builds alone. */
  isolate?: boolean;
  /** A scope on the root element (`:root`, `html`, `body`): 0.1 applied it to the whole page, so the child is an unscoped entry. */
  global?: boolean;
  /** The 0.1 `raw` holds rules (recipes, components, globals), not only tokens. */
  rules?: boolean;
  /** Written commented out, with this line above it. */
  comment?: string;
  /** The entry of the migrated file itself. */
  own?: boolean;
}

/** What the parent is, as 0.1 named it. `v2` is a 0.2 theme (format 2), `v1` a 0.1 raw theme or config, `unreadable` a file or package migrate cannot load, `absent` one that is not there (core's check says so). */
export interface ParentInfo {
  spec: string | undefined;
  state: "none" | "object" | "v2" | "v1" | "unreadable" | "absent";
  data?: unknown;
  /** The file it loaded from. */
  file?: string;
  /** It is a 0.1 build config (`raw` plus targets), not a theme: 0.1 never read one as a parent. */
  isConfig?: boolean;
  why?: string;
}

const item = (kind: ReportItem["kind"], path: string, file: string, what: string, fix: string, entries: string[] = []): ReportItem => ({ kind, path, source: { file }, what, fix, entries });

/** The scope as `{ selector, isolate }`; undefined when there is none or it is not a selector. */
export function scopeOf(scope: unknown): { selector: string; isolate: boolean } | undefined {
  if (typeof scope === "string" && scope.trim() !== "") return { selector: scope.trim(), isolate: false };
  if (isObj(scope) && typeof scope["selector"] === "string" && scope["selector"].trim() !== "") return { selector: scope["selector"].trim(), isolate: scope["isolate"] === true };
  return undefined;
}

const OLD_SCOPE_SELECTOR_SHAPE = /^[^\s,>+~]+$/;
/** 0.1's own rule for a scope selector: one compound selector, no space, comma or combinator, and no `:where(` (it adds no specificity, so the scoped blocks could not outrank the parent's). */
export const OLD_SCOPE_SELECTOR = { test: (s: string): boolean => OLD_SCOPE_SELECTOR_SHAPE.test(s.trim()) && !/:where\(/.test(s) };
/** A scope 0.1 applied to the whole page: the root element. */
export const isGlobalScope = (s: string): boolean => [":root", "html", "body"].includes(s.trim());
/** `mode` when core's `SELECTOR` takes it (one class or one attribute selector), else `island`. */
export const routeOf = (selector: string): "mode" | "island" => (SELECTOR.test(selector) ? "mode" : "island");

const RULE_KEYS = ["components", "globals", "utilities"];
const filled = (v: unknown): boolean => (isObj(v) ? Object.keys(v).length > 0 : Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && v !== false);
/** The 0.1 paths of what a raw theme holds besides tokens: components, globals, utilities, and a subsystem's `recipes`. */
export function ruleNames(raw: unknown): string[] {
  if (!isObj(raw)) return [];
  const out: string[] = [];
  for (const [k, v] of Object.entries(raw)) {
    if (RULE_KEYS.includes(k)) {
      if (!filled(v)) continue;
      if (k === "components" && isObj(v) && isObj(v["recipes"])) out.push(...Object.keys(v["recipes"]).map((n) => `components.recipes.${n}`));
      else if (isObj(v)) out.push(...Object.keys(v).map((n) => `${k}.${n}`));
      else out.push(k);
    } else if (isObj(v) && isObj(v["recipes"]) && filled(v["recipes"])) out.push(...Object.keys(v["recipes"]).map((n) => `${k}.recipes.${n}`));
  }
  return out;
}

const THEME_NAME = /^[A-Za-z][A-Za-z0-9_-]*$/;
/** A theme name from loose text: runs of other characters become a hyphen, leading non-letters go. */
function clean(text: string): string {
  const s = text.replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^[^A-Za-z]+/, "").replace(/-+$/, "");
  return THEME_NAME.test(s) ? s : "";
}
/** The name a selector suggests, never from inside `:not(...)`: an attribute's value, else its name without `data-`, else the first class, id or element. */
export function nameFromSelector(selector: string): string {
  const s = selector.replace(/:[A-Za-z-]+\((?:[^()]|\([^()]*\))*\)/g, "");
  const value = /=\s*["']?([^"'\]]+)["']?\s*\]/.exec(s);
  if (value !== null) return clean(value[1]!);
  const attr = /\[([A-Za-z_][\w-]*)\]/.exec(s);
  if (attr !== null) return clean(attr[1]!.replace(/^data-/, ""));
  const cls = /\.([A-Za-z_][\w-]*)/.exec(s);
  if (cls !== null) return clean(cls[1]!);
  const id = /#([A-Za-z_][\w-]*)/.exec(s);
  if (id !== null) return clean(id[1]!);
  return clean(/^[A-Za-z][\w-]*/.exec(s)?.[0] ?? "");
}
/** The part of a file name before its first dot (`brand-x.config.ts` gives `brand-x`). */
const stemOf = (file: string): string => clean(basename(file).split(".")[0] ?? "");
/** The name a package gives (`@acme/base/theme` gives `base`). */
function nameFromPackage(spec: string): string {
  const parts = spec.split("/");
  return clean(spec.startsWith("@") ? (parts[1] ?? "") : (parts[0] ?? ""));
}

/** Loads the config's `parent` the way 0.1 read it (a package, or a path from the config), and says what it is. */
export async function loadParent(config: OldConfig, inputDir: string): Promise<ParentInfo> {
  const spec = config["parent"];
  if (spec === undefined) return { spec: undefined, state: "none" };
  if (typeof spec !== "string") return { spec: undefined, state: "object" };
  const isPath = spec.startsWith(".") || isAbsolute(spec) || existsSync(resolve(inputDir, spec));
  const file = isPath ? resolve(inputDir, spec) : resolvePackage(inputDir, spec);
  let isFile = false;
  try {
    isFile = file !== undefined && statSync(file).isFile();
  } catch {
    // not there
  }
  if (file === undefined || !isFile) return { spec, state: "absent" };
  const loaded = await loadInput(file, spec);
  if ("problem" in loaded) return { spec, state: "unreadable", why: loaded.problem };
  return { spec, state: isObj(loaded.data) && loaded.data["format"] === 2 ? "v2" : "v1", data: loaded.data, file, ...(loaded.config !== undefined && { isConfig: true }) };
}

/** The report items for a parent that is not a 0.2 theme: the entry and `extends` keep the specifier, and both are pointed at its migrated output by hand (Q1245). A 0.1 build config is no theme at all: its entry is commented out. */
export function parentItems(p: ParentInfo, scoped: boolean, file: string): ReportItem[] {
  if ((p.state !== "v1" && p.state !== "unreadable") || p.spec === undefined) return [];
  if (p.isConfig === true)
    return [
      item("unmigrated", "extends", file, `the parent ${p.spec} is a 0.1 build config, which 0.1 never read as a parent and extends cannot read`, `migrate it first (refract migrate ${p.spec}) and point extends at its theme`),
      ...(scoped ? [item("config", "config.themes[0]", file, `the parent ${p.spec} is a 0.1 build config, so the first themes entry is written commented out`, "the parent is a 0.1 build config: migrate it first and point this entry and extends at its theme")] : []),
    ];
  const where = scoped ? " and the themes entry" : "";
  const what = p.state === "v1" ? `the parent ${p.spec} is a 0.1 theme: extends${where} cannot read it` : `the parent ${p.spec} could not be read here (${p.why ?? "unknown"}): if it is a 0.1 theme, extends${where} cannot read it`;
  const pkg = !p.spec.startsWith(".") && !isAbsolute(p.spec);
  const fix = pkg ? `upgrade ${p.spec} to its 0.2 release, or migrate it in its own repo, and point ${scoped ? "both" : "extends"} at its output` : `migrate the parent first (refract migrate ${p.spec}), and point ${scoped ? "both" : "extends"} at its output`;
  return [item("unmigrated", "extends", file, what, fix), ...(scoped ? [item("unmigrated", "config.themes[0]", file, what, fix)] : [])];
}

export interface Plan {
  entries: Entry[];
  items: ReportItem[];
  /** The migrated file's scope isolates it: a white-label child. */
  isolate: boolean;
  /** The child is an unscoped entry (isolate, or a scope on the root element) that extends the parent. */
  unscoped: boolean;
  /** The name of the migrated file's own entry. */
  name: string;
}

/**
 * The entries of `themes` for a 0.1 child config that has a `scope`: the parent first (an unscoped entry that builds the output; `parentRef` is what `extends` names), then the child. A white-label child
 * has no parent entry: its `extends` brings the parent in and it builds alone. A parent that is a raw theme object is a commented-out entry.
 */
export function planScopes(i: { config: OldConfig; raw: unknown; parent: ParentInfo; parentRef: string | undefined; themeRef: string; file: string }): Plan {
  const { file } = i;
  const items: ReportItem[] = [];
  const scope = scopeOf(i.config["scope"])!;
  const global = !scope.isolate && isGlobalScope(scope.selector);
  const own: Entry = {
    name: "",
    theme: i.themeRef,
    scope: scope.selector,
    rules: ruleNames(i.raw).length > 0,
    own: true,
    ...(scope.isolate ? { isolate: true } : global ? { global: true } : { route: routeOf(scope.selector) }),
  };
  if (own.route === "mode") own.selector = scope.selector;
  const taken = new Set<string>();
  const brands = isObj(i.parent.data) && isObj(i.parent.data["brands"]) ? Object.keys(i.parent.data["brands"]) : [];
  let name = nameFromSelector(scope.selector) || stemOf(file) || "child";
  if (brands.includes(name)) {
    const was = name;
    name = `${name}-scope`;
    items.push(item("config", "config.themes[1]", file, `the scope ${JSON.stringify(scope.selector)} gives the name ${was}, which a brand of the parent has: the entry is named ${name}`, "rename the brand or the entry: a brand and an island may not share a name"));
  }
  taken.add(name);
  own.name = name;

  const parent: Entry[] = [];
  if (!scope.isolate && !global) {
    if (i.parent.state === "object") {
      parent.push({ name: "parent", theme: "./parent.json", comment: "the parent is a raw theme object, which a themes entry cannot name" });
      items.push(item("config", "config.themes[0]", file, "the parent is a raw theme object, so the config has no entry that names it and nothing builds the child", "migrate the parent and point here: export it from a file, migrate that file, and write its path in the commented-out entry"));
    } else if (i.parentRef !== undefined) {
      let n = (i.parentRef.startsWith(".") ? stemOf(i.parentRef) : nameFromPackage(i.parentRef)) || "base";
      for (let k = 2; taken.has(n); k++) n = `${n}-${k}`;
      parent.push({ name: n, theme: i.parentRef, ...(i.parent.isConfig === true && { comment: "the parent is a 0.1 build config, not a theme" }) });
    } else items.push(item("unmigrated", "config.themes[0]", file, "the config has a scope and no parent, so no theme builds the child's output", "add the theme the scope sits in as the first themes entry (no route), or remove scope"));
  }
  return { entries: [...parent, own], items, isolate: scope.isolate, unscoped: scope.isolate || global, name };
}

const key = (k: string): string => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));
/** The report items of the placed entries, once the prefix is known: an island's new attribute, rules a scoped child holds, the short form of a token-only scope. */
export function entryItems(entries: readonly Entry[], prefix: string | undefined, file: string, raw: unknown): ReportItem[] {
  const out: ReportItem[] = [];
  const attr = (name: string): string => `data-${prefix === undefined ? "<prefix>-" : prefix === "" ? "" : `${prefix}-`}brand="${name}"`;
  entries.forEach((e, k) => {
    if (e.scope === undefined) return;
    const path = `config.themes[${k}]`;
    if (e.isolate === true) {
      const used = prefix === undefined ? "the host's prefix" : `the prefix ${JSON.stringify(prefix)}`;
      out.push(item("config", path, file, `0.1's isolate printed the whole child under ${e.scope} with the host's prefix; 0.2 builds ${e.name} alone at :root: on a page with the host it overwrites the host's variables (this build uses ${used})`, "give the micro-frontend its own prefix (and its class names change), or keep it a scoped child of the host: a route: \"island\" entry that extends it"));
      return;
    }
    if (e.global === true) {
      out.push(item("done", path, file, `the 0.1 scope ${JSON.stringify(e.scope)} is the root element, which 0.1 applied to the whole page: ${e.name} is an unscoped entry that extends the parent and builds on its own`, ""));
      return;
    }
    if (e.route === "island")
      out.push(item("rename", path, file, `the 0.1 scope ${JSON.stringify(e.scope)} is not one class or one attribute selector, so ${e.name} is an island: it is applied by ${attr(e.name)}`, `change the markup: put ${attr(e.name)} (scope("${e.name}") writes it) where ${e.scope} matched`, [`${e.scope} -> ${attr(e.name)}`]));
    if (e.rules === true)
      out.push(item("scoped-rules", path, file, `${e.name} changes rules as well as tokens, and 0.2.0 prints a scoped child's rule changes on neither route: an island's rules have no carrier yet, and a brand-mode child's rule changes print nowhere`, "keep the change in the parent (a rule cannot be scoped to a brand yet: a condition cannot name the generated brand mode), or wait for a later 0.2 release", ruleNames(raw)));
    else if (e.route === "mode") out.push(item("done", path, file, `${e.name} changes tokens only, under ${e.scope}: a brand-mode child, so the markup does not change`, "", [`the short form is brands: { ${key(e.name)}: { … } } in the parent theme (its markup is ${attr(e.name)}); the child stays its own file here`]));
  });
  return out;
}

/** The `{ … }` of an entry on one line: name, theme, route, selector. */
export function renderEntry(e: Entry): string {
  const q = (s: string): string => (s.includes('"') && !s.includes("'") && !s.includes("\\") ? `'${s}'` : JSON.stringify(s));
  const parts = [`name: ${q(e.name)}`, `theme: ${q(e.theme)}`, ...(e.route !== undefined ? [`route: ${q(e.route)}`] : []), ...(e.selector !== undefined ? [`selector: ${q(e.selector)}`] : [])];
  return `{ ${parts.join(", ")} }`;
}

/** The entry as the live config holds it (for core's check). */
export function liveEntry(e: Entry): Dict {
  return { name: e.name, theme: e.theme, ...(e.route !== undefined && { route: e.route }), ...(e.selector !== undefined && { selector: e.selector }) };
}

/** What `childExtends` found: the `extends` to write, the report items, the parent when it is a loaded 0.2 theme, and whether the written theme can be checked (a parent that is still 0.1 cannot be read by core). */
export interface ChildParent {
  value: string;
  items: ReportItem[];
  data?: Dict;
  checked: boolean;
}

/**
 * The `extends` of a theme written as `extendTheme(parent, ...patches)` (step 222, Q1231, Q1246, Q1270, Q1271): the parent is the import that names it (by identity, `load.ts`), written the way 219's parents are (a relative path to
 * the parent's file, seen from the written theme, or the package specifier); `--parent <file>` names the migrated parent instead. A parent that is still a 0.1 theme is 219's "migrate it first" item and the written theme is not checked.
 */
export async function childExtends(spec: string | undefined, flag: string | undefined, inputDir: string, outDir: string, file: string, cwd: string, memory?: Dict): Promise<ChildParent> {
  const named = flag !== undefined ? resolve(cwd, flag) : spec;
  if (named === undefined && memory !== undefined) return { value: "<fill in>", items: [item("unmigrated", "extends", file, "the parent of extendTheme is read as a 0.1 theme and migrated in memory, but its file is not named", "write extends in the migrated theme (the migrated parent's file), or migrate again with --parent <that file>")], data: memory, checked: true };
  if (named === undefined) return { value: "<fill in>", items: [item("unmigrated", "extends", file, "the parent of extendTheme is not known", "write extends in the migrated theme, or migrate again with --parent <the migrated parent theme>")], checked: false };
  const base = flag !== undefined ? cwd : inputDir;
  const info = await loadParent({ parent: named }, base);
  const abs = resolve(base, named);
  const isPath = flag !== undefined || named.startsWith(".") || isAbsolute(named) || existsSync(abs);
  let value = named;
  if (isPath) {
    const rel = relative(outDir, info.file ?? abs).split(sep).join("/");
    value = rel.startsWith(".") ? rel : `./${rel}`;
  }
  if (memory !== undefined) {
    const shownParent = isPath ? ((): string => { const r = relative(cwd, info.file ?? abs).split(sep).join("/"); return r.startsWith(".") ? r : `./${r}`; })() : named;
    return { value, items: [item("done", "extends", file, `the parent ${shownParent} is a 0.1 theme: it is read and migrated in memory (with the axis map of --axes, or the one migrating it alone drafts), and the child's variants are placed on its axes`, "")], data: memory, checked: true };
  }
  const v2 = info.state === "v2" && isObj(info.data);
  // a path in the report is seen from where the command runs, never absolute
  const rel = isPath ? relative(cwd, info.file ?? abs).split(sep).join("/") : named;
  const shown = isPath && !rel.startsWith(".") ? `./${rel}` : rel;
  const items = flag !== undefined && !v2 ? [item("unmigrated", "extends", file, `--parent ${flag} is not a 0.2 theme (${info.state === "v1" ? "it has no format" : info.why ?? info.state})`, "migrate the parent first, then name its output")] : parentItems({ ...info, spec: shown }, false, file);
  if (!v2) items.push(item("check", "(theme)", file, "the written theme was not checked: its parent is not a 0.2 theme yet, so core cannot read the theme it extends", `migrate the parent first, then migrate this file again with --parent <the migrated parent theme>`));
  return { value, items, ...(v2 && { data: info.data as Dict }), checked: v2 };
}
