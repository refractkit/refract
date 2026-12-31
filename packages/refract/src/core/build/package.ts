// The package writer (ADR 0006 decision 3, ADR 0010 decision 12, plan M1.T6.S14): the files of one theme's folder, assembled from a build's result. Pure: it returns the paths (relative to the folder)
// and their contents; the CLI writes them. The folder is `./refract/` by default (the files, no `package.json`: the alias reaches them), and with `link` or `package` a package at `<out>/manifest`
// with a `package.json` whose `exports` list only what the build wrote.
//  - core's modules (`_runtime.js`, `index.js`, `components/*.js`, `structures/*.js` and their types) sit at the package root, whatever folder the class side's instance prints into (`out: "web"`
//    puts that adapter's own files in `web/`, never the modules: the exports of core are fixed names);
//  - every other file is the instance's, under its folder (`BuildResult.layout` tells which files are core's);
//  - `raw.js` and `raw.d.ts` hold the raw theme the package was built from, so an app can `extends` it.
import type { ResolvedConfig, ResolvedTheme } from "../config/resolve.js";
import type { Message } from "../messages/index.js";
import { CODES } from "../messages/codes.js";
import type { BuildResult, Files } from "./build.js";

export interface PackageOptions {
  /** Build only these instances' files (`--only`); default every instance the result holds. The exports still list every configured instance: the files of the others stay on disk. */
  instances?: readonly string[];
  /** The folder's existing `package.json`, for `package`: its keys other than `name`, `type`, `sideEffects`, `exports` and `files` are kept (`version`, `license`, `repository`, `publishConfig`), the build never bumps the version. */
  existing?: Readonly<Record<string, unknown>>;
  /** Files an earlier build wrote that this one may not (the ledger): they count as present for `exports` and `files` when `instances` leaves some out. */
  keep?: ReadonlySet<string>;
}

/** Without it a bundler keeps every module of the folder a page touches: only a stylesheet does something by being imported. */
const SIDE_EFFECTS = ["**/*.css", "**/*.scss"];
const RAW_HEADER = "// The raw theme this package was built from, so an app can `extends` it.\n";
const RAW_TYPES = "/** The raw theme as data (format 2). The build writes the schema's `RawTheme` type here; this stand-in is loose. */\ndeclare const raw: { readonly format: 2; readonly [domain: string]: unknown };\nexport default raw;\n";

const join = (...parts: string[]): string => parts.flatMap((p) => p.split("/")).filter((p) => p !== "" && p !== ".").join("/");
/** A glob of an `exports` target as a test: `*` is one path segment's text. */
const globTest = (g: string): ((p: string) => boolean) => {
  const re = new RegExp(`^${g.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*")}$`);
  return (p) => re.test(p);
};

/** The files of one theme's folder, and what could not be placed (a file two instances, or an instance and core, both write). */
export function packageFiles(result: BuildResult, config: ResolvedConfig, theme: ResolvedTheme, options: PackageOptions = {}): { files: Files; messages: Message[] } {
  const files: Files = {};
  const messages: Message[] = [];
  // a build that stopped has no layout and no files: nothing is written, the last good output stays (ADR 0006 decision 3)
  if (result.layout === undefined) return { files, messages };
  const keys = new Map<string, string>();
  const layout = result.layout;
  const CORE_DIRS = ["components", "structures", "utilities"];
  const clash = (path: string, who: string, at: string): boolean => {
    const key = path.toLowerCase();
    const hit = [...keys].find(([k]) => k === key || key.startsWith(`${k}/`) || k.startsWith(`${key}/`));
    if (hit === undefined) return false;
    messages.push({ code: "config.shared-output", level: CODES["config.shared-output"].level, path: at, problem: `${who} and ${hit[1]} both write ${path}`, fix: "set out on one instance, or change the file names" });
    return true;
  };
  const put = (path: string, contents: string | Uint8Array, who: string, at: string): void => {
    if (clash(path, who, at)) return;
    keys.set(path.toLowerCase(), who);
    files[path] = contents;
  };
  let derived = false;
  config.adapters.forEach((instance, i) => {
    const printed = result.outputs[instance.name];
    if (printed === undefined || (options.instances !== undefined && options.instances.length > 0 && !options.instances.includes(instance.name))) return;
    if (CORE_DIRS.includes(instance.subpath.split("/")[0]!)) {
      messages.push({ code: "config.shared-output", level: CODES["config.shared-output"].level, path: `adapters[${i}].out`, problem: `the instance ${instance.name} writes into ${instance.subpath}/, a folder of core's modules`, fix: "give the instance another out" });
      return;
    }
    const own = instance.name === layout.classSide;
    // the derivations module is core's, at the package root (ADR 0006 decision 3's tree), whatever folder the instance prints into; the first instance that prints one owns it
    const root = new Set(own ? layout.modules : []);
    if (!derived && "derivations.js" in printed) {
      derived = true;
      root.add("derivations.js").add("derivations.d.ts");
    }
    for (const [path, contents] of Object.entries(printed)) put(root.has(path) ? path : join(instance.subpath, path), contents, `the instance ${instance.name}`, `adapters[${i}]`);
  });
  for (const [path, contents] of Object.entries(result.files)) put(path, contents, "core", "manifest.json");
  // `raw.js` is for a package an app extends: written with `package` or `link`, or when the config says `raw: true`; `raw: false` leaves it out of a package (R18)
  if (result.raw !== undefined && (config.raw ?? theme.packageDir !== undefined)) {
    put("raw.js", `${RAW_HEADER}export default ${JSON.stringify(result.raw, null, 2)};\n`, "core", "raw.js");
    put("raw.d.ts", RAW_TYPES, "core", "raw.d.ts");
  }
  // no package folder: the output folder still says its `.js` files are modules, so Node prints no MODULE_TYPELESS_PACKAGE_JSON (R37)
  if (theme.packageDir === undefined) {
    if (Object.keys(files).some((f) => f.endsWith(".js"))) put("package.json", `${JSON.stringify({ type: "module", sideEffects: SIDE_EFFECTS }, null, 2)}\n`, "core", "package.json");
    return { files, messages };
  }

  // package.json: `exports` only for what was written (and what an earlier build wrote and this one left alone)
  const present = (p: string): boolean => p in files || options.keep?.has(p) === true;
  const has = (test: (p: string) => boolean): boolean => Object.keys(files).some(test) || [...(options.keep ?? [])].some(test);
  const typed = (target: string): boolean => has(globTest(target.replace(/\.js$/, ".d.ts")));
  const entry = (target: string): unknown => (target.endsWith(".js") && typed(target) ? { types: `./${target.replace(/\.js$/, ".d.ts")}`, default: `./${target}` } : `./${target}`);
  const exports: Record<string, unknown> = {};
  const add = (key: string, value: unknown, who: string): void => {
    if (key in exports) messages.push({ code: "config.shared-output", level: CODES["config.shared-output"].level, path: "manifest.json", problem: `${who} and another output both export ${key}`, fix: "give the instance a name or an out of its own" });
    else exports[key] = value;
  };
  const listed = config.adapters.filter((a) => layout.exports[a.name] !== undefined);
  const instanceKeys = (p: { name: string; subpath: string }): void => {
    for (const [k, target] of Object.entries(layout.exports[p.name] ?? {})) add(p.subpath === "" ? k : k === "." ? `./${p.subpath}` : `./${p.subpath}/${k.slice(2)}`, entry(join(p.subpath, target)), `the instance ${p.name}`);
  };
  const exported = (target: string): boolean => has(globTest(target));
  if (present("index.js")) add(".", entry("index.js"), "core");
  const side = listed.findIndex((p) => p.name === layout.classSide);
  listed.slice(0, side + 1).forEach(instanceKeys);
  for (const [key, target] of [["./components/*", "components/*.js"], ["./structures/*", "structures/*.js"], ["./utilities/*", "utilities/*.js"]] as const) if (exported(target)) add(key, entry(target), "core");
  if (present("derivations.js")) add("./derivations", "./derivations.js", "core");
  if (present("raw.js")) add("./raw", entry("raw.js"), "core");
  listed.slice(side + 1).forEach(instanceKeys);
  if (present("manifest.json")) add("./manifest.json", "./manifest.json", "core");
  // `./components/*.css` before `./components/*`, so a stylesheet never resolves to a `.css.js` module
  const ordered = Object.entries(exports);
  const css = ordered.findIndex(([k]) => k === "./components/*.css");
  const mod = ordered.findIndex(([k]) => k === "./components/*");
  if (css > mod && mod >= 0) ordered.splice(mod, 0, ...ordered.splice(css, 1));

  const published = theme.linked ? undefined : theme.package;
  const tops = [...new Set([...Object.keys(files), ...(options.keep ?? [])].map((p) => p.split("/")[0]!))].filter((t) => t !== "diagnostics.json" && t !== "package.json" && !t.startsWith(".")).sort();
  const old = published !== undefined ? options.existing ?? {} : {};
  const { name: _n, type: _t, sideEffects: _s, exports: _e, files: _f, version, ...others } = old as Record<string, unknown>;
  const finalVersion = typeof version === "string" ? version : "0.0.0";
  if (published !== undefined && finalVersion === "0.0.0") messages.push({ code: "cli.package-version", level: CODES["cli.package-version"].level, path: "package.json", problem: `the package ${published} is at version 0.0.0`, fix: `set version in ${join(theme.packageDir)}/package.json before publishing` });
  const json = {
    name: theme.linked ? theme.alias : theme.package,
    ...(published !== undefined && { version: finalVersion }),
    ...others,
    type: "module",
    sideEffects: SIDE_EFFECTS,
    exports: Object.fromEntries(ordered),
    ...(published !== undefined && { files: tops }),
  };
  put("package.json", `${JSON.stringify(json, null, 2)}\n`, "core", "package.json");
  return { files, messages };
}
