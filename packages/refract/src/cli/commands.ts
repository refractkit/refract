// Command discovery (ADR 0011 decision 8): core's bin runs `init`, `build` and `check`; every other command is a package that declares
// `"refract": { "commands": ["diff"] }` in its `package.json`. Core finds the installed ones among the project's direct dependencies and devDependencies,
// each looked up from the project folder upwards (its `node_modules`, then the parents') as far as the project or workspace root, so a pnpm or workspace layout works.
// An adapter the config names is looked up as Node looks a package up, with no such limit (`adapterDir`).
// An unknown command names the package to install when it is one of ours (Q243); a command two packages claim is a usage error naming both.
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import type { Message } from "../config.js";

/** What an installed package says about itself: the commands it adds and the script that runs them. */
export interface CommandPackage {
  name: string;
  commands: readonly string[];
  /** Absolute path of the script `node` runs; absent when the package declares commands and no bin. */
  bin?: string;
  /** The bin was written so that it leaves the package folder: it is not run (F13). */
  binOutside?: string;
}

/** Commands of the first-party packages, for the "install this" line. */
export const FIRST_PARTY: Readonly<Record<string, string>> = {
  explain: "@refractkit/tools",
  audit: "@refractkit/tools",
  migrate: "@refractkit/migrate",
};

/** Commands no 0.2.0 package runs yet, and the package that will run each: they answer a usage error (exit 2) that names the later release, never an install line. */
export const NOT_YET_COMMANDS: Readonly<Record<string, string>> = {
  names: "@refractkit/tools",
  add: "@refractkit/tools",
  requires: "@refractkit/tools",
  lint: "@refractkit/tools",
  diff: "@refractkit/tools",
  skills: "@refractkit/skills",
  serve: "@refractkit/core",
};

/** The commands core's own bin runs, and the ones it will run later (said `cli.not-yet` until then). */
export const CORE_COMMANDS: readonly string[] = ["init", "build", "check", "dev", "import", "export"];

const readJson = (file: string): Record<string, unknown> | undefined => {
  try {
    const v: unknown = JSON.parse(readFileSync(file, "utf8"));
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
};

/** A `pnpm-workspace.yaml` that makes `dir` a workspace root: one with a `packages` list. pnpm also writes the file into a single project to hold settings alone (`minimumReleaseAgeExclude`, `onlyBuiltDependencies`, …): that one is no workspace. */
export function isPnpmWorkspace(dir: string): boolean {
  try {
    return /^packages\s*:/m.test(readFileSync(join(dir, "pnpm-workspace.yaml"), "utf8"));
  } catch {
    return false;
  }
}

/** The top of the lookup: the project folder, or the workspace root above it (a `pnpm-workspace.yaml` with `packages`, or a `package.json` with `workspaces`), where hoisted packages live. */
export function lookupRoot(dir: string): string {
  const start = resolve(dir);
  for (let d = dirname(start); ; d = dirname(d)) {
    if (isPnpmWorkspace(d) || readJson(join(d, "package.json"))?.["workspaces"] !== undefined) return d;
    if (dirname(d) === d) break;
  }
  return start;
}

/** The folder of an installed package, looked up from `dir` upwards to the project (or its workspace root), never beyond; undefined when it is not installed. */
export function packageDir(dir: string, name: string): string | undefined {
  const top = lookupRoot(dir);
  for (let d = resolve(dir); ; d = dirname(d)) {
    const p = join(d, "node_modules", name);
    if (existsSync(join(p, "package.json"))) return p;
    if (d === top || dirname(d) === d) return undefined;
  }
}

/** The folders Node looks a package up in from `dir`: the `node_modules` of `dir` and of every folder above it, up to the file system root (a folder named `node_modules` gets none inside it). */
export function nodeModulesFolders(dir: string): string[] {
  const found: string[] = [];
  for (let d = resolve(dir); ; d = dirname(d)) {
    if (basename(d) !== "node_modules") found.push(join(d, "node_modules"));
    if (dirname(d) === d) return found;
  }
}

/** The folder of an adapter package the config names: looked up as Node does, so a folder above with no workspace counts too (`packageDir` stops at the project or workspace root). */
export function adapterDir(dir: string, name: string): string | undefined {
  return nodeModulesFolders(dir).map((f) => join(f, name)).find((p) => existsSync(join(p, "package.json")));
}

/** The version of an installed package, `undefined` when it is not installed. */
export function installedVersion(dir: string, name: string): string | undefined {
  const where = packageDir(dir, name);
  const v = where === undefined ? undefined : readJson(join(where, "package.json"))?.["version"];
  return typeof v === "string" ? v : undefined;
}

/** The `refract` field of a package's `package.json`, as a `CommandPackage`; undefined when it adds no command. */
function describe(name: string, dir: string): CommandPackage | undefined {
  const json = readJson(join(dir, "package.json"));
  const field = json?.["refract"];
  const commands = typeof field === "object" && field !== null ? (field as Record<string, unknown>)["commands"] : undefined;
  if (!Array.isArray(commands)) return undefined;
  const list = commands.filter((c): c is string => typeof c === "string" && c !== "");
  if (list.length === 0) return undefined;
  const own = (field as Record<string, unknown>)["bin"];
  const bin = json?.["bin"];
  const rel = typeof own === "string" ? own : typeof bin === "object" && bin !== null && typeof (bin as Record<string, unknown>)["refract"] === "string" ? ((bin as Record<string, unknown>)["refract"] as string) : undefined;
  if (rel === undefined) return { name, commands: list };
  const abs = resolve(dir, rel);
  // a package's bin stays inside the package: `"../../x"` would run a file the package does not own
  return abs.startsWith(resolve(dir) + sep) ? { name, commands: list, bin: abs } : { name, commands: list, binOutside: rel };
}

/** One message code an importer declares. */
interface ImporterCode {
  level: "note" | "warning" | "error";
  doc?: string;
}
/** One importer an installed package declares in `"refract": { "importers": [{ "kind", "patterns" }] }`. */
export interface ImporterEntry {
  /** The package that declares it. */
  name: string;
  /** The package's folder. */
  dir: string;
  kind: string;
  /** Basename globs, `*` only. */
  patterns: readonly string[];
  /** The message codes the importer reports, each `import.<name>` with its level and, if it has one, its doc: the config's `messages` can set them. An entry of another shape is left out, with a message (`importers`). */
  codes?: Readonly<Record<string, ImporterCode>>;
}

/** An importer's code: in the `import` area, as the config's `messages` keys are written. */
const IMPORT_CODE = /^import\.[a-z][a-z0-9-]*$/;

/** The codes the importers declare, by code with the declaring package: what `build` and `import` add to the codes the config's `messages` may set. */
export const importerCodes = (all: readonly ImporterEntry[]): Record<string, ImporterCode & { package: string }> =>
  Object.fromEntries(all.flatMap((i) => Object.entries(i.codes ?? {}).map(([k, d]) => [k, { ...d, package: i.name }] as const)).reverse());

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isImporterCode = (k: string, d: unknown): d is ImporterCode =>
  IMPORT_CODE.test(k) && isRecord(d) && ["note", "warning", "error"].includes(d["level"] as string) && (d["doc"] === undefined || (typeof d["doc"] === "string" && d["doc"] !== ""));

/**
 * Every importer the project's direct dependencies declare, in the order `package.json` lists the packages. A package that is not installed or declares none adds nothing.
 * A code declared in a form that can't be read is left out, with one `cli.usage` warning in `problems` naming the package and the key.
 */
export function importers(dir: string, problems: Message[] = []): ImporterEntry[] {
  const json = readJson(join(dir, "package.json"));
  if (json === undefined) return [];
  const names = new Set<string>();
  for (const key of ["dependencies", "devDependencies"]) {
    const deps = json[key];
    if (typeof deps === "object" && deps !== null) for (const n of Object.keys(deps)) names.add(n);
  }
  const found: ImporterEntry[] = [];
  for (const name of names) {
    const where = packageDir(dir, name);
    const field = where === undefined ? undefined : readJson(join(where, "package.json"))?.["refract"];
    const list = typeof field === "object" && field !== null ? (field as Record<string, unknown>)["importers"] : undefined;
    if (where === undefined || !Array.isArray(list)) continue;
    for (const [i, e] of list.entries()) {
      if (typeof e !== "object" || e === null) continue;
      const { kind, patterns, codes } = e as { kind?: unknown; patterns?: unknown; codes?: unknown };
      if (typeof kind !== "string" || kind === "" || !Array.isArray(patterns)) continue;
      const bad = (key: string): void => {
        problems.push({ code: "cli.usage", level: "warning", path: "", problem: `the package.json of ${name} declares refract.importers[${i}].codes${key} in a form that can't be read: it is not used`, fix: `report it to the authors of ${name}: codes is { "import.<name>": { "level": "note", "warning" or "error", "doc": optional text } }` });
      };
      if (codes !== undefined && !isRecord(codes)) bad("");
      const declared: Record<string, ImporterCode> = {};
      for (const [k, d] of Object.entries(isRecord(codes) ? codes : {}))
        if (isImporterCode(k, d)) declared[k] = d;
        else bad(`[${JSON.stringify(k)}]`);
      found.push({ name, dir: where, kind, patterns: patterns.filter((p): p is string => typeof p === "string" && p !== ""), ...(Object.keys(declared).length > 0 && { codes: declared }) });
    }
  }
  return found;
}

/** Whether a file's basename matches a pattern: `*` stands for any run of characters, everything else is itself. No regular expression: a run of stars is one, and the match backs up to the last star only, so it is linear in the pattern times the name. */
export function matchesPattern(pattern: string, file: string): boolean {
  const p = pattern.replace(/\*+/g, "*");
  let pi = 0;
  let si = 0;
  let star = -1;
  let mark = 0;
  while (si < file.length) {
    if (pi < p.length && p[pi] === "*") {
      star = pi++;
      mark = si;
    } else if (pi < p.length && p[pi] === file[si]) {
      pi++;
      si++;
    } else if (star >= 0) {
      pi = star + 1;
      si = ++mark;
    } else return false;
  }
  while (p[pi] === "*") pi++;
  return pi === p.length;
}

/** Every installed package among the project's direct dependencies that declares commands, in the order `package.json` lists them. */
export function discover(dir: string): CommandPackage[] {
  const json = readJson(join(dir, "package.json"));
  if (json === undefined) return [];
  const names = new Set<string>();
  for (const key of ["dependencies", "devDependencies"]) {
    const deps = json[key];
    if (typeof deps === "object" && deps !== null) for (const n of Object.keys(deps)) names.add(n);
  }
  const found: CommandPackage[] = [];
  for (const name of names) {
    const where = packageDir(dir, name);
    const d = where === undefined ? undefined : describe(name, where);
    if (d !== undefined) found.push(d);
  }
  return found;
}

export type Lookup = { kind: "package"; package: CommandPackage } | { kind: "conflict"; packages: string[] } | { kind: "unknown"; install?: string; notYet?: string };

/** Who runs `command`: one installed package, two that claim it, or nobody (with the first-party package to install, when it is one of ours). */
export function lookup(dir: string, command: string): Lookup {
  const claimed = discover(dir).filter((p) => p.commands.includes(command));
  if (claimed.length === 1) return { kind: "package", package: claimed[0]! };
  if (claimed.length > 1) return { kind: "conflict", packages: claimed.map((p) => p.name) };
  const install = Object.prototype.hasOwnProperty.call(FIRST_PARTY, command) ? FIRST_PARTY[command] : undefined;
  return { kind: "unknown", ...(install !== undefined && { install }), ...(Object.prototype.hasOwnProperty.call(NOT_YET_COMMANDS, command) && { notYet: NOT_YET_COMMANDS[command]! }) };
}

/** The installed packages that declare a command core runs itself: they are never dispatched to, and the CLI says so. Pairs of package and command. */
export const coreClaims = (dir: string): { package: string; command: string }[] =>
  discover(dir).flatMap((p) => p.commands.filter((c) => CORE_COMMANDS.includes(c)).map((c) => ({ package: p.name, command: c })));
