// The resolved config (ADR 0006 decisions 2 and 3, ADR 0010 decisions 11 and 12, ADR 0001 §9): the config as written, with every default filled, the short forms
// expanded, and each theme's name, folder, alias and package decided. The loader returns the config as written; this is the one place defaults apply. Browser-safe:
// folders are compared as normalised relative paths, nothing here touches the disk. The build (M1.T2.S8) reads the result; it does not print anything itself.
//
// Rules decided here (the `Q` numbers are the records'):
//  - the prefix: the config's `prefix` (even ""), else the theme's own profile prefix (a Figma export carries one), else the scope of the `package.json` name, else the
//    part of the name before its first "-" (Q278, Q473); no `package.json` name gives "rf" with a note; a name that gives nothing usable is an error asking for `prefix`.
//  - the first unscoped theme takes the top-level `out` and `alias`; a further one its own `out`/`alias`, or its `package`, else `./refract-<name>/` and `@refract-<name>`
//    (Q314). A further one that only adapter instances name through `theme` and that sets none of the three has no folder: it prints into the first theme's, under the
//    instance's subpath (ADR 0006 decision 3). An island or a mode child has no folder of its own and is an error if it sets `out`, `alias` or `package`.
//  - `link` applies to the first unscoped theme only, and its alias is the linked package's name; `package` is top-level (the first theme) or per entry. The alias is never taken
//    from `package`. Under `link` or `package` the first theme's default `out` is `theme/out` and the package is written at `<out>/manifest` (`packageDir`).
//  - an adapter instance with no `theme` builds every unscoped theme that has a folder (`themes`); a theme with none of out/alias/package that some instance names has no folder.
//  - `tokens` of an instance: its value, else `all` when a theme it builds has `package` or `link` or there is no scan (`content: []`, or `noScan`), else `used` (ADR 0007 decision 8, Q1086); an explicit `used` or `keep` with no scan is a note and `all`.
//  - a theme's `include` (paths and globs of include files) and `content` are read by the CLI. Both have a default (ADR 0006 decision 2, Q1082): the FIRST unscoped theme entry, when it writes no `include`,
//    takes DEFAULT_INCLUDE (`includeDefault: true`; Q1085: no other entry does, and the CLI never takes a theme file, or a file an `extends` reaches, as a partial); a scoped child never does, it is built by
//    its parent. A config that writes no `content` scans the whole project (Q1083): `contentDefault: true` and `content: []`; the globs are only ever the ones written, and they ADD to the project (Q1087). `content: []` written turns the scan
//    off (Q1086). Core reads no disk, so the marks are the whole of its part: the CLI lists the files, and a default that finds no file is silent and no scan (`noScan`, below); a written glob keeps its warning.
//  - `noScan` (ResolveOptions): the build has no scan to read (the CLI found no file, or `content: []`, or a build in memory): the default `tokens` is `all`, and a `tokens: "used"` or `{ keep }` that was written is a
//    `config.tokens-used-without-scan` note and `all`.
import { CODES } from "../messages/index.js";
import type { Level, Message } from "../messages/index.js";
import type { DeclaredCodes } from "../messages/declared.js";
import { formatPath, nearest } from "../schema/index.js";
import { instanceName } from "./adapters.js";
import { checkConfig } from "./check.js";
import { CONFIG_DEFAULTS } from "./defaults.js";
import { themeEntryName } from "./schema.js";
import type { RefractConfig } from "./types.js";

type Path = (string | number)[];
type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);

/** The package name `link: true` stands for. */
export const LINK_NAME = "@refractkit/manifest";
/** The prefix when there is no `package.json` name (`rf`). */
export const FALLBACK_PREFIX = "rf";
/** The `include` of the first unscoped theme entry when it writes none: the co-located partials. */
export const DEFAULT_INCLUDE: readonly string[] = ["src/**/*.theme.ts"];
const PREFIX_OK = /^[A-Za-z_][A-Za-z0-9_-]*$/;

export interface ResolveOptions {
  /** The `package.json` beside the config (in `dir`), whatever the packages of the theme files: the prefix rule reads its `name`; none → the fallback prefix. */
  packageJson?: { name?: string } | undefined;
  /** The folder the config is in. Carried into the result; every path in a config is relative to it. */
  dir?: string;
  /** The prefix a theme carries itself (a Figma export's profile), used when the config sets none. */
  profilePrefix?: string;
  /** The theme file the default entry names when no `themes` is written (the build finds `theme.ts` or `theme.json`). */
  defaultTheme?: string;
  /** Names for `build --only`: each must name an adapter instance or a theme. */
  only?: readonly string[];
  /** The brand names of each theme, by theme name, where the theme files are known: an island may not share a name with one. */
  brands?: Readonly<Record<string, readonly string[]>>;
  /** Put on every message. */
  file?: string;
  /** There is no scan of the content to trim by (the CLI read no file, or the config says `content: []`, or the build is in memory): `tokens` defaults to `all`, and a written `used` or `keep` is a note. */
  noScan?: boolean;
  /**
   * The codes the loaded adapters and importers declare: the `messages` maps may set them as they set core's (`checkConfig`'s `declared`). `build` passes them, after the adapters load. `false`: the adapters are
   * not loaded yet (the CLI's first read of the config), so the codes core does not own wait for that check. Absent: no package declares any.
   */
  codes?: DeclaredCodes | false;
}

export type MessageLevel = "off" | "note" | "warning" | "error";

export interface ResolvedTheme {
  name: string;
  /** The theme file's path as written, or the raw theme object. */
  theme: string | Rec;
  /** `unscoped` builds its own output; `island` and `mode` print into the output of `builtBy`. */
  kind: "unscoped" | "island" | "mode";
  selector?: string;
  /** The partials, skipped until they are built. The first unscoped entry that writes none takes DEFAULT_INCLUDE. */
  include: readonly string[];
  /** `include` is the default, not written: a glob that matches nothing is silent. */
  includeDefault: boolean;
  /** The output folder (normalised, relative to the config) and the import alias; none for a scoped child, and for an entry only adapter instances name. */
  out?: string;
  alias?: string;
  /** The published package name (`package`, top-level for the first unscoped theme or per entry). */
  package?: string;
  /** Under `link` or `package`: the folder the package is written to, `<out>/manifest`. */
  packageDir?: string;
  /** The first unscoped theme under `link`: its alias is the linked package's name. */
  linked: boolean;
  /** A scoped child: the unscoped theme that builds it. An entry with no folder: the theme whose folder it prints into. */
  builtBy?: string;
  additions: "note" | "error";
  brands: "mode" | "island";
  /** The config's `messages` with this entry's laid over it. */
  messages: Readonly<Record<string, MessageLevel>>;
}

export interface ResolvedInstance {
  use: string;
  /** Its subpath: `name`, else the adapter's short name, else the adapter. */
  name: string;
  /** Whether it is the first instance of its adapter in the whole written list (`--only` does not change it). */
  first: boolean;
  /** Where its files sit under its theme's folder: its own `out`, else nothing for the first instance of an adapter and its name for a later one. Normalised. */
  subpath: string;
  /** The `theme` as written, if it was. */
  theme?: string;
  /** The themes it builds: the one it names, else every unscoped theme that has a folder. */
  themes: readonly string[];
  /** A folder under the theme's own, normalised; none prints where the adapter prints by default. */
  out?: string;
  minify: boolean;
  banner?: string;
  /** Which tokens a CSS-family instance prints: `used` only those something reads, `all` every token. The default is `used` in an app build with a `content` scan (no `package` or `link` on a theme it builds), else `all`. */
  tokens: "used" | "all";
  /** `tokens: { keep }`: the paths and globs (`*` one segment, `**` any depth) of tokens printed whatever the scan finds, with `tokens` `used`. Absent: none. */
  keep?: readonly string[];
  /** Every other option as written (files, values, skip, sourceMap, forcedColors, readable, shadow, js, prefix, and a package adapter's own). */
  options: Readonly<Rec>;
}

export interface ResolvedConfig {
  dir?: string;
  prefix: string;
  prefixFrom: "config" | "profile" | "package" | "fallback";
  strategy: "composed" | "atomic";
  root: string;
  /** The first unscoped theme's folder and alias before its own entry is read. */
  out: string;
  alias: string;
  link?: string;
  package?: string;
  fontsBase?: string;
  /** `raw` as written: whether `raw.js` and `raw.d.ts` are written; absent: they are with `package` or `link` only. */
  raw?: boolean;
  /** The globs written in `content`; none when it is not written (the default scans the whole project, `contentDefault`) or is `[]` (no scan). */
  content: readonly string[];
  /** `content` is not written: the CLI scans every text file of the project, and treats a project with none as no scan. */
  contentDefault: boolean;
  additions: "note" | "error";
  brands: "mode" | "island";
  themes: readonly ResolvedTheme[];
  adapters: readonly ResolvedInstance[];
  budget?: RefractConfig["budget"];
  messages: Readonly<Record<string, MessageLevel>>;
  strictTokens: boolean;
  /** The CSS property names the build takes as real though it does not know them; absent when the config lists none. */
  cssProperties?: readonly string[];
  /** What `build --only` selects: the unscoped themes and the adapter instances it names (a name that is both is in both); absent when `only` was not given or is empty. */
  only?: { themes: readonly string[]; instances: readonly string[] };
}

export interface Resolved {
  /** Absent when there is an error. */
  config?: ResolvedConfig;
  /** The config's own check, then what resolving found. */
  messages: Message[];
  /** Set when the package name gives no usable prefix (`config.prefix-needed`): the `prefix` its fix suggests writing; `refract init` writes it to a config. */
  prefixSuggestion?: string;
}

/** A relative path as a normal form: forward slashes, no `.` or empty segment, `..` folded; `./a/b`, or `.` for the folder itself. */
export function normalizeFolder(p: string): string {
  const abs = /^(?:\/|[A-Za-z]:)/.test(p.replace(/\\/g, "/"));
  const segs: string[] = [];
  for (const s of p.replace(/\\/g, "/").split("/")) {
    if (s === "" || s === ".") continue;
    if (s === ".." && segs.length > 0 && segs[segs.length - 1] !== "..") segs.pop();
    else segs.push(s);
  }
  if (abs) return (p.startsWith("/") ? "/" : "") + segs.join("/");
  return segs.length === 0 ? "." : segs[0] === ".." ? segs.join("/") : `./${segs.join("/")}`;
}
const inside = (inner: string, outer: string): boolean => outer === "." ? inner !== "." && !inner.startsWith("/") && !inner.startsWith("../") : inner.startsWith(`${outer}/`);

/** The line to write when a name gives no prefix: the name with its invalid characters dropped. */
export function prefixSuggestion(name: string): string {
  const base = name.startsWith("@") ? name.slice(1).split("/")[0]! : name.split("-")[0]!;
  const s = base.replace(/[^A-Za-z0-9_-]/g, "").replace(/^[^A-Za-z_]+/, "");
  return s === "" ? "app" : s;
}

/** The prefix a package name gives: its scope, else the part before its first `-`. `undefined` for a name that gives nothing usable. */
export function prefixFromPackageName(name: string): string | undefined {
  const base = name.startsWith("@") ? name.slice(1).split("/")[0]! : name.split("-")[0]!;
  return PREFIX_OK.test(base) ? base : undefined;
}

export function resolveConfig(written: RefractConfig | undefined, options: ResolveOptions = {}): Resolved {
  const w: Rec = (written ?? {}) as Rec;
  const messages = checkConfig(w, options.file, options.codes);
  if (messages.some((m) => m.level === "error")) return { messages };
  const add = (code: keyof typeof CODES, path: Path, problem: string, fix: string, extra: Partial<Message> = {}): void => {
    messages.push({ code, level: CODES[code].level as Level, path: formatPath(path), problem, fix, ...(options.file !== undefined && { file: options.file }), ...extra });
  };
  const D = CONFIG_DEFAULTS;

  // ---- prefix
  let prefix: string;
  let prefixFrom: ResolvedConfig["prefixFrom"];
  let prefixSuggested: string | undefined;
  const pkgName = options.packageJson?.name;
  if (typeof w["prefix"] === "string") {
    prefix = w["prefix"];
    prefixFrom = "config";
  } else if (options.profilePrefix !== undefined) {
    prefix = options.profilePrefix;
    prefixFrom = "profile";
    if (!/^(?:[A-Za-z_][A-Za-z0-9_-]*)?$/.test(prefix))
      add("config.prefix-needed", ["prefix"], `the theme's own prefix ${JSON.stringify(prefix)} is not a prefix`, `write prefix: "${prefixSuggestion(prefix)}" in the config`);
  } else if (typeof pkgName === "string" && pkgName !== "") {
    const p = prefixFromPackageName(pkgName);
    if (p === undefined) {
      prefixSuggested = prefixSuggestion(pkgName);
      add("config.prefix-needed", ["prefix"], `the package name ${JSON.stringify(pkgName)} gives no usable prefix`, `write prefix: "${prefixSuggestion(pkgName)}" in the config (a letter, then letters, digits, hyphens or underscores, or "" for unprefixed names)`);
      prefix = FALLBACK_PREFIX;
    } else prefix = p;
    prefixFrom = "package";
  } else {
    prefix = FALLBACK_PREFIX;
    prefixFrom = "fallback";
    add("config.prefix-fallback", ["prefix"], `no package name to take a prefix from: using "${FALLBACK_PREFIX}"`, "set prefix in the config to choose one");
  }

  // ---- themes
  const entries: unknown[] = Array.isArray(w["themes"]) ? (w["themes"] as unknown[]) : options.defaultTheme !== undefined ? [{ theme: options.defaultTheme }] : (D.themes as unknown[]);
  const topAdditions = (w["additions"] as "note" | "error" | undefined) ?? D.additions!;
  const topBrands = (w["brands"] as "mode" | "island" | undefined) ?? D.brands!;
  const topMessages = (w["messages"] as Record<string, MessageLevel> | undefined) ?? {};
  // With `link` or `package` the first theme's folder holds the package at `<out>/manifest`, and the default `out` is `theme/out` (ADR 0006 decision 2's `out` row).
  const topOut = normalizeFolder((w["out"] as string | undefined) ?? (w["link"] !== undefined || w["package"] !== undefined ? "theme/out" : D.out!));
  const pkgDir = (out: string): string => normalizeFolder(`${out}/manifest`);
  const topAlias = (w["alias"] as string | undefined) ?? D.alias!;
  const link = w["link"] === undefined ? undefined : w["link"] === true ? LINK_NAME : (w["link"] as string);
  const topPackage = w["package"] as string | undefined;
  const instances: unknown[] = Array.isArray(w["adapters"]) ? (w["adapters"] as unknown[]) : (D.adapters as unknown[]);

  const rows = entries.map((e, i) => {
    const r: Rec = typeof e === "string" ? { theme: e } : (e as Rec);
    const name = themeEntryName(e);
    if (name === undefined) add("config.theme-name-needed", ["themes", i], "a theme given as a raw theme object has no name", "set name in the long form: { name: \"…\", theme: { … } }");
    const kind: ResolvedTheme["kind"] = r["route"] === "island" ? "island" : r["route"] === "mode" ? "mode" : "unscoped";
    return { i, r, name: name ?? `theme-${i}`, kind };
  });
  const firstUnscoped = rows.find((x) => x.kind === "unscoped");
  const namedByInstance = new Set(instances.flatMap((a) => (isRec(a) && typeof a["theme"] === "string" ? [a["theme"]] : [])));

  const themes: ResolvedTheme[] = rows.map(({ i, r, name, kind }) => {
    const isDefaultOwner = kind === "unscoped" && firstUnscoped?.i === i;
    const base = {
      name,
      theme: r["theme"] as string | Rec,
      kind,
      include: (r["include"] as string[] | undefined) ?? (isDefaultOwner ? [...DEFAULT_INCLUDE] : []),
      includeDefault: r["include"] === undefined && isDefaultOwner,
      linked: false,
      additions: (r["additions"] as "note" | "error" | undefined) ?? topAdditions,
      brands: (r["brands"] as "mode" | "island" | undefined) ?? topBrands,
      messages: { ...topMessages, ...((r["messages"] as Record<string, MessageLevel> | undefined) ?? {}) },
      ...(typeof r["selector"] === "string" && { selector: r["selector"] }),
    };
    if (kind !== "unscoped") {
      for (const k of ["out", "alias", "package"] as const)
        if (r[k] !== undefined)
          add("config.scoped-output", ["themes", i, k], `${k} is set on ${name}, which is ${kind === "island" ? "an island" : "a brand-mode child"}: it prints into the output of the theme that builds it`, `remove ${k}, or remove route to make ${name} a theme of its own`);
      if (firstUnscoped === undefined)
        add("config.scoped-output", ["themes", i], `${name} is a scoped child and no theme builds it`, "add a theme that has no route: it builds the output the child prints into");
      return { ...base, ...(firstUnscoped && { builtBy: firstUnscoped.name }) };
    }
    const own = r["out"] !== undefined || r["alias"] !== undefined || r["package"] !== undefined;
    if (firstUnscoped?.i === i) {
      const pkg = (r["package"] as string | undefined) ?? topPackage;
      if (link !== undefined && r["package"] !== undefined)
        add("config.link-package", ["themes", i, "package"], "link and package are both set: a linked package is not published, a package is", "keep link, or package");
      if (link !== undefined && (r["alias"] !== undefined || w["alias"] !== undefined))
        add("config.alias-with-link", r["alias"] !== undefined ? ["themes", i, "alias"] : ["alias"], `alias is set with link: the import name is the linked package's, ${link}`, "remove alias");
      const packaged = link !== undefined || pkg !== undefined;
      // `out` written at the top wins; with a package (or a link) and none written the default is `theme/out`, the package at `<out>/manifest`.
      const out = normalizeFolder((r["out"] as string | undefined) ?? (w["out"] as string | undefined) ?? (packaged ? "theme/out" : D.out!));
      if (!packaged && out === ".") add("config.out-project-root", r["out"] !== undefined ? ["themes", i, "out"] : ["out"], "out is the project folder: the build would write its files, and a package.json, over yours", 'write a folder of its own: out: "refract"');
      return {
        ...base,
        out,
        alias: link ?? (r["alias"] as string | undefined) ?? topAlias,
        linked: link !== undefined,
        ...(pkg !== undefined && { package: pkg }),
        ...(packaged && { packageDir: pkgDir(out) }),
      };
    }
    if (!own && namedByInstance.has(name)) return { ...base, ...(firstUnscoped && { builtBy: firstUnscoped.name }) };
    // The alias is never taken from `package`: the package is the name it is published under, the alias the name this project imports the folder by.
    const pkg = r["package"] as string | undefined;
    const out = normalizeFolder((r["out"] as string | undefined) ?? `./refract-${name}`);
    if (!pkg && out === ".") add("config.out-project-root", ["themes", i, "out"], "out is the project folder: the build would write its files, and a package.json, over yours", `write a folder of its own: out: "refract-${name}"`);
    return {
      ...base,
      out,
      alias: (r["alias"] as string | undefined) ?? `@refract-${name}`,
      ...(pkg !== undefined && { package: pkg, packageDir: pkgDir(out) }),
    };
  });

  // Folders and aliases: no two themes share one, and none is inside another (Q314, Q468). Names are compared case-folded: two folders that differ in case are one folder on macOS and Windows.
  const fold = (x: string): string => x.toLowerCase();
  const built = themes.filter((t) => t.out !== undefined);
  for (let a = 0; a < built.length; a++)
    for (let b = a + 1; b < built.length; b++) {
      const x = built[a]!;
      const y = built[b]!;
      const at: Path = ["themes", themes.indexOf(y), "out"];
      const xo = fold(x.out!);
      const yo = fold(y.out!);
      if (xo === yo) add("config.shared-output", at, `${x.name} and ${y.name} both print into ${x.out}`, "give each theme its own out", { sources: [{ path: formatPath(["themes", themes.indexOf(x), "out"]) }] });
      else if (inside(yo, xo) || inside(xo, yo))
        add("config.shared-output", at, `the folder of ${inside(yo, xo) ? y.name : x.name} (${inside(yo, xo) ? y.out : x.out}) is inside the folder of ${inside(yo, xo) ? x.name : y.name} (${inside(yo, xo) ? x.out : y.out})`, "use sibling folders: a theme's output holds subpaths of its own, and a folder inside it would meet them");
    }
  // Import names: the aliases and the package names are one list; none is used twice.
  const names: { value: string; theme: ResolvedTheme; key: "alias" | "package" }[] = [];
  for (const t of themes) {
    if (t.alias !== undefined) names.push({ value: t.alias, theme: t, key: "alias" });
    if (t.package !== undefined) names.push({ value: t.package, theme: t, key: "package" });
  }
  for (let a = 0; a < names.length; a++)
    for (let b = a + 1; b < names.length; b++) {
      const x = names[a]!;
      const y = names[b]!;
      if (fold(x.value) !== fold(y.value) || (x.theme === y.theme && x.value === y.value)) continue;
      add("config.shared-alias", ["themes", themes.indexOf(y.theme), y.key], `${y.theme.name}'s ${y.key} and ${x.theme.name}'s ${x.key} are both ${x.value}`, `give one of them another name`, { sources: [{ path: formatPath(["themes", themes.indexOf(x.theme), x.key]) }] });
    }

  // An island may not share a name with a brand of the theme that builds it (both are values of data-<prefix>-brand).
  for (const t of themes)
    if (t.kind === "island" && t.builtBy !== undefined && options.brands?.[t.builtBy]?.includes(t.name))
      add("name.clash", ["themes", themes.indexOf(t), "name"], `the island ${t.name} has the name of a brand of ${t.builtBy}: both are values of data-${prefix === "" ? "" : `${prefix}-`}brand`, "rename the island or the brand");

  // ---- content and include (both read by the CLI)
  const contentDefault = w["content"] === undefined;
  const content = (w["content"] as string[] | undefined) ?? [];
  // a scan is expected when `content` lists globs or is not written (the whole project); `content: []` and a run that found nothing to read are no scan
  const scanning = options.noScan !== true && (contentDefault || content.length > 0);

  // ---- adapter instances (short forms expanded)
  // An instance that names no theme builds every unscoped theme that has a folder; one that names a theme builds that one.
  const withFolder = themes.filter((t) => t.kind === "unscoped" && t.out !== undefined).map((t) => t.name);
  const resolvedInstances: ResolvedInstance[] = instances.map((a, i) => {
    const r: Rec = typeof a === "string" ? { use: a } : (a as Rec);
    const { use, name, theme, out, minify, banner, tokens, ...rest } = r as { use: string; name?: string; theme?: string; out?: string; minify?: boolean; banner?: string; tokens?: "used" | "all" | { keep: string[] } } & Rec;
    const named = theme === undefined ? undefined : themes.find((t) => t.name === theme);
    if (named && named.kind !== "unscoped")
      add("config.scoped-output", ["adapters", i, "theme"], `${theme} is ${named.kind === "island" ? "an island" : "a brand-mode child"}: it prints into the output of ${named.builtBy ?? "the theme that builds it"}, so an adapter instance cannot build from it`, `name ${named.builtBy ?? "the theme that builds it"}, or remove theme`);
    const builds = theme !== undefined ? [theme] : withFolder;
    // `used` is the default of an app build: not under `package` or `link` (the variables are the override surface there), and not without a `content` scan to read
    const published = themes.some((t) => builds.includes(t.name) && (t.package !== undefined || t.linked));
    const keep = typeof tokens === "object" ? tokens.keep : undefined;
    const asked = tokens === "used" || keep !== undefined;
    if (asked && !scanning)
      add("config.tokens-used-without-scan", ["adapters", i, "tokens"], `tokens: ${keep === undefined ? '"used"' : "{ keep }"} is set on ${instanceName(use, name)} and there is no scan of the content to read (${options.noScan === true ? "no file was read" : "content is []"}): every token is printed`, "write content: the files that read the variables (the default is the whole project), or remove tokens");
    const resolvedTokens: "used" | "all" = asked ? (scanning ? "used" : "all") : tokens === "all" || published || !scanning ? "all" : "used";
    return {
      use,
      name: instanceName(use, name, rest["for"]),
      first: false,
      subpath: "",
      ...(theme !== undefined && { theme }),
      themes: builds,
      ...(out !== undefined && { out: normalizeFolder(out) }),
      minify: minify ?? false,
      ...(banner !== undefined && { banner }),
      tokens: resolvedTokens,
      ...(keep !== undefined && resolvedTokens === "used" && { keep }),
      options: rest,
    };
  });
  resolvedInstances.forEach((x, i) => {
    x.first = resolvedInstances.findIndex((y) => y.use === x.use) === i;
    x.subpath = (x.out ?? (x.first ? "" : x.name)).split("/").filter((p) => p !== "" && p !== ".").join("/");
  });
  // Two instances of one adapter that build one theme and write into one folder would overwrite each other.
  for (let a = 0; a < resolvedInstances.length; a++)
    for (let b = a + 1; b < resolvedInstances.length; b++) {
      const x = resolvedInstances[a]!;
      const y = resolvedInstances[b]!;
      if (x.use !== y.use || x.out === undefined || y.out === undefined || fold(x.out) !== fold(y.out) || !x.themes.some((t) => y.themes.includes(t))) continue;
      add("config.shared-output", ["adapters", b, "out"], `the ${y.use} instances ${x.name} and ${y.name} both write into ${x.out}`, "give each instance its own out", { sources: [{ path: formatPath(["adapters", a, "out"]) }] });
    }

  // ---- build --only: the names of unscoped themes and of instances; a name that is both is both; a scoped child names the theme that builds it; [] is not given
  let only: ResolvedConfig["only"];
  if (options.only !== undefined && options.only.length > 0) {
    const known = [...new Set([...resolvedInstances.map((x) => x.name), ...themes.map((t) => t.name)])];
    const onlyThemes: string[] = [];
    const onlyInstances: string[] = [];
    for (const n of options.only) {
      const t = themes.find((x) => x.name === n);
      const isInstance = resolvedInstances.some((x) => x.name === n);
      if (t === undefined && !isInstance) {
        const near = nearest(n, known);
        add("config.unknown-only", ["only"], `${JSON.stringify(n)} names no adapter instance or theme`, near ? `did you mean "${near}"? the names are ${known.join(", ")}` : `the names are ${known.join(", ")}`);
        continue;
      }
      if (t !== undefined && t.kind !== "unscoped" && !isInstance) {
        add("config.unknown-only", ["only"], `${n} is ${t.kind === "island" ? "an island" : "a brand-mode child"}: it is built with ${t.builtBy ?? "the theme that builds it"}`, `write --only ${t.builtBy ?? "<theme>"}`);
        continue;
      }
      if (t !== undefined && t.kind === "unscoped" && !onlyThemes.includes(n)) onlyThemes.push(n);
      if (isInstance && !onlyInstances.includes(n)) onlyInstances.push(n);
    }
    only = { themes: onlyThemes, instances: onlyInstances };
  }

  if (messages.some((m) => m.level === "error")) return { messages, ...(prefixSuggested !== undefined && { prefixSuggestion: prefixSuggested }) };
  return {
    messages,
    config: {
      ...(options.dir !== undefined && { dir: options.dir }),
      prefix,
      prefixFrom,
      strategy: (w["strategy"] as "composed" | "atomic" | undefined) ?? D.strategy!,
      root: (w["root"] as string | undefined) ?? D.root!,
      out: topOut,
      alias: topAlias,
      ...(link !== undefined && { link }),
      ...(topPackage !== undefined && { package: topPackage }),
      ...(typeof w["raw"] === "boolean" && { raw: w["raw"] }),
      ...(typeof w["fontsBase"] === "string" && { fontsBase: w["fontsBase"] }),
      content,
      contentDefault,
      additions: topAdditions,
      brands: topBrands,
      themes,
      adapters: resolvedInstances,
      ...(w["budget"] !== undefined && { budget: w["budget"] as RefractConfig["budget"] }),
      messages: topMessages,
      ...(w["cssProperties"] !== undefined && { cssProperties: w["cssProperties"] as readonly string[] }),
      strictTokens: (w["strictTokens"] as boolean | undefined) ?? D.strictTokens!,
      ...(only !== undefined && { only }),
    },
  };
}
