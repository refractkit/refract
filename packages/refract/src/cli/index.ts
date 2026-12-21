// cli: the `refract` command (ADR 0011 decision 8: "core's bin runs `init`, `build`, `check`; every other command is a package declaring
// `"refract": { "commands": [...] }`; an unknown command names the package to install", Q243). `main` is the whole bin without a process: it takes the
// arguments, the project folder and two writers, and returns the exit code (conventions C32), so a test runs it in memory.
//
// Rules decided here:
//  - `build`, `dev`, `check` and `init` run. `init` (step 194b, `init.ts`) detects the framework and the package manager, prints its change list, installs the core and the CSS adapter, writes the theme (and the starter's
//    components), and runs the first build in-process; the wiring it leaves is listed as "not yet wired" (M1.T8.S15). `--json` gives one envelope with `{ framework, packageManager, prefix, changes }`; exit codes as below (2 for a
//    refusal or usage, 1 for a failed install or build).
//  - `check` (step 193a, `check.ts`) runs the same build as `refract build` in memory (same config, `--only` honoured, nothing written), prints the theme messages and the build summary as `build`
//    does, and adds the project findings `build()` never runs: `project.folder-missing` (warning), `project.dockerignore` (an error when git tracks the output folder, else a note: the image must run `refract build`, Q1077), `project.peer-copies` (Q1076: the built manifest's peers, from the output folder and the workspace packages that use the theme) and `project.scss-unlayered` (warnings; every .scss/.sass file, matched to the manifests' parts). A theme whose build stopped still gets the folder and .dockerignore findings.
//    No freshness comparison (that is `build --check`). Exit 0 with no error, 1 with any error, 2 for usage; `--strict` is the conventions' (C31, C33): it raises the unbuilt-feature warnings (`build.not-yet` and the per-key codes) to errors, and no other warning fails a run (`--watch` and `--check` are usage errors here).
//    Under `--json` the result is `{ summary, scanned }`; the project messages (area `project`) are the envelope's top-level `findings` (conventions C30), never in `messages`, and `counts` counts both; the text form prints them with the messages, in order.
//  - `check --fix` (step 193b, `fix.ts`) applies the fixes the messages carry as an `edit` (the codes marked fixable: `ref.literal-path`, `ref.literal-var`, `ref.literal-braced`, `name.kebab-property`, a missing `format`) to
//    the theme, its include files and child themes, JSON (by text range) or TS (through the TypeScript compiler API, the optional peer `typescript`, loaded only then), keeping comments and formatting. It rebuilds in memory
//    from the edited texts after each round and writes nothing unless every fixed message is gone and no new error appeared (else `cli.fix-diverged`, exit 1); an edit it cannot place (a spread, a computed key, no
//    `typescript`) is printed as a ready-to-paste change and counted as left. A suggestion (a did-you-mean) is never applied. The run then checks as `check` does and prints `fixed N problems in <file> (M left: see above)`;
//    `--json` adds `fixed: [{ file, code, path }]` and `left: [{ file, code, path, change }]`. `--dry-run` (with `--fix`) writes nothing and prints each change. `--fix` with `--watch` or `--check` is `cli.usage` (exit 2), as is `--fix` or `--dry-run` on `build` and `dev`, and `--dry-run` without `--fix`.
//  - `check --list[=modes,seeds,tokens,mapped] [prefix]` (step 193c, `list.ts`) prints, after the messages and the summary, what the theme defines: its modes, the generator seeds, every token with its value per mode and CSS variable, and the colours mapped into sRGB
//    with the source of each; the prefix limits the tokens and mapped entries to paths at or under it (whole segments). `--json` adds `result.list`. Exit codes are `check`'s. `--list` or a prefix on `build` or `dev` is `cli.usage` (exit 2).
//  - `build --check` (step 192b, `check.ts`) runs the same build as `refract build` (same config, `--only` honoured) and compares, per output file, the bytes it would write with the bytes
//    on disk, plus the files the ledger says the build owns that it would no longer write. It writes nothing, not even the ledger. Messages `project.stale`, `project.folder-missing`,
//    `project.folder-ignored`, `project.line-endings` (errors) and `project.dockerignore` (a warning; an error under `--strict`). The ledger is part of the compared output (outside `--only`). Exit 0 when fresh, 1 on any error above or any theme error; `--check` with
//    `--watch` is `cli.usage` (exit 2). Its project messages are the envelope's `findings` too. Under `--json` the result carries `stale: [{ folder, changed[], missing[], extra[] }]`, `lineEndings: [{ folder, files[] }]` and no `files`.
//  - the watch loop (`build --watch`, `dev -- <cmd>`) is `watch.ts`; this file hands it one build run (`buildOnce`) and the files that run read (`Sources`). A watch run prints `readable`
//    comments by default and writes nothing when the run has an error (the last output stays); a file whose content is unchanged is not written, and writes are atomic (ADR 0006 "Writes").
//  - `--json` (C30): stdout carries one envelope and nothing else, whatever the exit code; the text form goes to stdout and logs to stderr. `ok` is true exactly
//    when the exit code is 0. At exit 2 and 70 the envelope has no `result` and one `cli.usage`, `cli.not-yet` or `cli.internal` message.
//  - exit codes (C32): 0 no errors; 1 any error message of the theme, the build or an adapter instance (the other instances' files are still written, ADR 0006
//    decision 2); 2 usage: an unknown command or flag, no config and no theme, a config that does not load or check; 70 an internal error (the stack to stderr).
//  - with no config file the defaults apply (ADR 0006 decision 2) when `theme.ts` or `theme.json` is in the folder; with neither it is a usage error.
//  - a file an adapter instance prints goes under the theme's folder: the first instance of an adapter prints where the adapter says (`theme.css` is
//    `<out>/theme.css`), a later instance of the same adapter under `<out>/<name>/`, an instance with `out` under `<out>/<its out>/` (ADR 0010 decision 11).
//  - Q769: a config that loads and fails its shape check is messages at exit 1; exit 2 is for what stops the run before a build can start: `cli.usage`, `cli.not-yet`, a config
//    that can't be read (`config.load-failed`, `shape.json-syntax`, `config.two-files`), no theme found. A theme file the config names that is missing is exit 1 (the project's fault).
//  - Q770: the defaults are core's: `CONFIG_DEFAULTS` and `resolveConfig`. The CLI only says which file is the theme when `themes` is not written (`theme.ts`, `theme.js` or
//    `theme.json`; two present is an error naming both).
//  - Q771: an adapter is loaded with `import()` from the project: a built-in short name (`css`) is `@refractkit/<name>` (then 0.1's `@theme-registry/refract-<name>` until the
//    0.2 packages are published); anything else is a package name (scoped or not) or a path, as written. A module that throws while loading is one `adapter.failed`.
//  - Q768: a dispatched command runs the package's `refract.bin` (or its `bin.refract`) as `node <bin> <command> <args>`, as git and oclif do: one bin serves every command the
//    package declares. Stdio is passed through; SIGINT and SIGTERM are forwarded to the child and the run ends with its code (128 + the signal when it dies of one).
//    A package that declares a command core runs itself gets a `cli.usage` warning and is not dispatched to.
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { constants as osConstants } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { brotliCompressSync, constants as zlibConstants, gzipSync } from "node:zlib";
import { build, formatMessage, mergeIncludes, packageFiles, parseJson } from "../build.js";
import type { BuildResult, BuildSummary, CssSummary, Locator } from "../build.js";
import { CONFIG_DEFAULTS, resolveConfig } from "../config.js";
import type { Message, RefractConfig, ResolvedConfig, ResolvedTheme } from "../config.js";
import { CORE_COMMANDS, coreClaims, lookup, packageDir } from "./commands.js";
import { checkFolder, checkProject, manifestPeers, partsOf, peerCopies, peerStarts, scssUnlayered } from "./check.js";
import type { PartInfo, Stale } from "./check.js";
import { CONFIG_FILES, loadConfig } from "./config.js";
import { importConfigModule } from "./load-module.js";
import { startLoader } from "./fresh-loader.js";
import { overlaySources, runFix } from "./fix.js";
import { listLines, listTheme, SECTIONS } from "./list.js";
import type { Section, ThemeList } from "./list.js";
import type { FixResult, Planned } from "./fix.js";
import { expandIncludes } from "./include.js";
import { runInit } from "./init.js";
import type { InitHooks } from "./init.js";
import { contentGlobs, projectFolders, scanAll } from "./scan.js";
import type { Scan, ScanCache } from "./scan.js";

/** The output folders of the themes, relative to the project with `/` separators (a path the scan and the include globs compare as text). */
const outputFolders = (cwd: string, rc: ResolvedConfig): string[] => rc.themes.flatMap((x) => [x.out, x.packageDir]).filter((f): f is string => f !== undefined).map((f) => (isAbsolute(f) ? relative(cwd, f) : f).split(sep).join("/"));

/** What a watch run read of each scanned file (by size and modified time), so a rebuild reads only the files that changed. */
const scanCache: ScanCache = new Map();
import { runWatch } from "./watch.js";
import type { Sources, WatchDeps } from "./watch.js";

// The CLI's version is the package's: `src/cli/` and `dist/cli/` are both two folders under the package.json. (core/version.ts is not reachable from cli/: the import-direction rule.)
const VERSION = ((): string => {
  try {
    return (JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "package.json"), "utf8")) as { version: string }).version;
  } catch {
    return "unknown";
  }
})();

export interface Writer {
  write(text: string): unknown;
}
export interface MainOptions {
  /** The project folder. */
  cwd: string;
  stdout: Writer;
  stderr: Writer;
  /** Hand a dispatched command the real stdio (the bin does); false pipes its output into the writers (tests). */
  inherit?: boolean;
  /** Stops `build --watch` and `dev` (a test's way out; the bin uses the process signals): the loop ends with exit 0 after the rebuild in flight, and a child is stopped. */
  signal?: AbortSignal;
  /** Test hooks of `check --fix` (step 193b): the TypeScript loader (one that throws is a machine without `typescript`) and a way to change the edits before they apply. */
  /** Test hooks of `init` (step 194b): the install command runner and the user agent. */
  init?: InitHooks;
  fix?: { loadTypescript?: () => Promise<typeof import("typescript")>; transform?: (edits: Planned[]) => Planned[]; maxRounds?: number };
}

const HELP = `refract ${VERSION}

usage: refract <command> [options]

commands:
  build        print the theme with the adapters of refract.config.* into ./refract/ (or the config's out)
  dev          rebuild on every change of the theme and run a command: refract dev -- <command>
  check        build every theme in memory, print the messages and the project findings; write nothing
  init         detect the project, install the core and the CSS adapter, write theme.ts and run the first build (--dry-run, --starter, --force, --adapter <name>)
  other commands come from installed packages that declare them (for example @refractkit/tools: diff, lint, names)

options for build and check:
  --json       one JSON envelope on stdout
  --strict     warnings about unbuilt features become errors
  --only <n>   build only the named themes or adapter instances (comma separated)
  --watch      rebuild on every change of the theme (dev always does)
  --check      write nothing; exit 1 when the output on disk differs from what a build would write
  --fix        (check only) apply the mechanical fixes the messages carry to the theme files, then check; a suggestion is never applied
  --dry-run    (with --fix) print the changes and write nothing
  --list       (check only) after the check, list what the theme defines: modes, seeds, every token with its value per mode, the colours mapped into sRGB; --list=tokens,mapped picks sections; an optional path prefix limits the tokens: refract check --list colors.accent
  --help       this text
  --version    the version

run it in the project folder: the one with refract.config.* (optional) and theme.ts or theme.json
`;

const msg = (code: "cli.usage" | "cli.internal" | "cli.not-yet", problem: string, fix: string, level: Message["level"] = "error"): Message => ({ code, level, path: "", problem, fix });
const counts = (ms: readonly Message[]): { error: number; warning: number; note: number } => ({
  error: ms.filter((m) => m.level === "error").length,
  warning: ms.filter((m) => m.level === "warning").length,
  note: ms.filter((m) => m.level === "note").length,
});
const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? "" : "s"}`;
/** C31's counts line: `1 error, 2 warnings`. */
const countsLine = (c: { error: number; warning: number; note: number }): string => [plural(c.error, "error"), ...(c.warning > 0 ? [plural(c.warning, "warning")] : []), ...(c.note > 0 ? [plural(c.note, "note")] : [])].join(", ");

/** What a watch run tells `finish`: its number, what triggered it, when it began, and what the build says about it. */
interface WatchRun {
  seq: number;
  /** The changed files, relative to the project; `start` for the first run. */
  trigger: string[];
  t0: number;
  /** The files this run wrote, counted by output (an adapter instance, or core). */
  byOutput: Record<string, number>;
  /** The themes with an error, and how many errors each has. */
  errors: Record<string, number>;
}
interface Run {
  json: boolean;
  command: string;
  out: MainOptions;
  watch?: WatchRun;
}
/** The text form of the summary (Q793): one line per padded mode. */
function paddingLines(summary: BuildSummary, prefix = ""): string[] {
  return Object.entries(summary.modes)
    .filter(([, m]) => m.padded)
    .map(([name, m]) => {
      const shown = m.nonColourTokens.slice(0, 5).join(", ") + (m.nonColourTokens.length > 5 ? `, and ${m.nonColourTokens.length - 5} more` : "");
      const because = m.why === "pad" ? "pad: true" : `non-colour tokens: ${shown}`;
      return `${prefix}${name}: padded (${because}) — speeds up WebKit mode flips`;
    });
}

/** The text form of the live trees (Q800): one line per theme that has any, each tree by its seed and size. */
function liveLines(summary: BuildSummary, prefix = ""): string[] {
  if (summary.live.length === 0) return [];
  return [`${prefix}live: ${summary.live.map((t) => `${t.seed} (${plural(t.tokens, "token")})`).join(", ")}: printed over the seed's variable, re-resolved by the browser`];
}

/** The text form of the brand-mode brands: one line per brand (the tokens it changes), then the rebuild note once. */
function brandLines(summary: BuildSummary, prefix = ""): string[] {
  if (summary.brands.length === 0) return [];
  return [...summary.brands.map((b) => `${prefix}brand ${b.name}: changes ${plural(b.tokens.length, "token")}`), ...(summary.brandRebuildsMain === true ? [`${prefix}a brand change rebuilds the main sheet: every brand's values are folded into it (goal 6's exception); use islands where each brand needs its own file`] : [])];
}

/** The text form of the islands: one line each (its depth and tokens), then one line on the deepest depth, which sets every file's layer statement (Q812). What an island does not extend stays data for the lint. */
function scopeLines(summary: BuildSummary, prefix = ""): string[] {
  if (summary.scopes.length === 0) return [];
  const deepest = summary.scopes.reduce((n, x) => Math.max(n, x.depth), 1);
  return [
    ...summary.scopes.map((x) => `${prefix}island ${x.name}: depth ${x.depth}, re-declares ${plural(x.tokens.length, "token")}`),
    `${prefix}islands: deepest depth ${deepest}; a deeper island changes every file's layer statement`,
  ];
}

/** The text form of the derivations module: its file and size, raw and gzip. */
function derivationLines(summary: BuildSummary, prefix = ""): string[] {
  const d = summary.derivations;
  return d === undefined ? [] : [`${prefix}derivations: ${d.file.replace(/^[^/]+\//, "")}, ${d.raw} bytes${d.gzip === undefined ? "" : ` (${d.gzip} gzip)`}`];
}

/** The text form of each CSS instance's main sheet: `css: 26.1 kB, 3.3 kB gzip, 2.8 kB brotli, 45 rules`. */
const kB = (n: number): string => `${(n / 1000).toFixed(1)} kB`;
const cssLine = (c: CssSummary): string => `${c.instance}: ${kB(c.raw)}${c.gzip !== undefined ? `, ${kB(c.gzip)} gzip` : ""}${c.brotli !== undefined ? `, ${kB(c.brotli)} brotli` : ""}, ${plural(c.rules, "rule")}`;
function cssLines(summary: BuildSummary, prefix = ""): string[] {
  return (summary.css ?? []).map((c) => `${prefix}${cssLine(c)}`);
}

/** The text form of the trimmed tokens: `css: 412 of 640 tokens printed (content scan: git, 83 files); tokens: "all" prints every one (…)`, one line per instance that left some out. */
function trimLines(summary: BuildSummary, prefix = "", scanNote = ""): string[] {
  return (summary.trimmed ?? []).filter((t) => t.tokens.length > 0).map((t) => `${prefix}${t.instance}: ${t.kept} of ${t.total} tokens printed${scanNote === "" ? "" : ` (${scanNote})`}; tokens: "all" prints every one (refract build --json lists the ${t.tokens.length} left out; tokens: { keep } keeps some)`);
}

/** Prints the end of a run: the envelope under --json, else the messages (stderr, always) then the summary and the counts line (stdout). Returns the exit code. */
function finish(r: Run, code: number, messages: Message[], result?: unknown, summary?: string): number {
  const c = counts(messages);
  const w = r.watch;
  if (r.json) {
    const envelope = { refract: VERSION, command: r.command, ...(w !== undefined && { seq: w.seq, trigger: w.trigger }), ok: code === 0, counts: c, messages: messages.filter((m) => !m.code.startsWith("project.")), findings: messages.filter((m) => m.code.startsWith("project.")), ...(result !== undefined && code <= 1 && { result }) };
    r.out.stdout.write(`${JSON.stringify(envelope)}\n`);
    return code;
  }
  if (w !== undefined) return watchLines(r, w, code, messages);
  // the note about having no config file is data for a tool (kept in --json), not a line a person needs
  for (const m of messages) if (m.code !== "config.no-config") r.out.stderr.write(`${formatMessage(m)}\n`);
  if (summary !== undefined) r.out.stdout.write(`${summary}\n`);
  if (code <= 1) r.out.stdout.write(`${countsLine(c)}\n`);
  return code;
}

const fileCount = (n: number): string => `${n} file${n === 1 ? "" : "s"}`;
/** The text of a watch run (Q1072): one `[refract]` line with the trigger, the files written per output and the time; then, for a theme with errors, its count and the messages. */
function watchLines(r: Run, w: WatchRun, code: number, messages: Message[]): number {
  const ms = Math.round(performance.now() - w.t0);
  const first = w.trigger[0] ?? "";
  const what = first === "start" ? "built" : `${first}${w.trigger.length > 1 ? ` (+${w.trigger.length - 1} more)` : ""} changed`;
  const outputs = Object.entries(w.byOutput).map(([name, n]) => `${name}: ${fileCount(n)}`);
  const result = code > 1 ? "not built, kept the last output" : outputs.length > 0 ? outputs.join(", ") : "no changes";
  r.out.stdout.write(`[refract] ${what} → ${result} (${ms} ms)\n`);
  for (const [theme, n] of Object.entries(w.errors)) r.out.stderr.write(`[refract] ${n} error(s) in ${theme}${w.seq > 1 ? ", kept the last output" : ""}\n`);
  for (const m of messages) if (m.code !== "config.no-config") r.out.stderr.write(`${formatMessage(m)}\n`);
  return code;
}

interface BuildFlags {
  json: boolean;
  strict: boolean;
  only: string[];
  watch: boolean;
  check: boolean;
  fix: boolean;
  dryRun: boolean;
  /** `check --list` (step 193c), and its optional path prefix. */
  list: boolean;
  /** The sections `--list=a,b` picks; all of them for a bare `--list`. */
  sections: Section[];
  prefix?: string;
}
/** The flags of `build`; the first one it does not know is a usage error. */
function buildFlags(args: readonly string[]): BuildFlags | string {
  const f: BuildFlags = { json: false, strict: false, only: [], watch: false, check: false, fix: false, dryRun: false, list: false, sections: [...SECTIONS] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--json") f.json = true;
    else if (a === "--strict") f.strict = true;
    else if (a === "--watch") f.watch = true;
    else if (a === "--check") f.check = true;
    else if (a === "--fix") f.fix = true;
    else if (a === "--dry-run") f.dryRun = true;
    else if (a === "--list") f.list = true;
    else if (a.startsWith("--list=")) {
      f.list = true;
      const picked = a.slice("--list=".length).split(",").filter((n) => n !== "");
      const bad = picked.find((n) => !(SECTIONS as readonly string[]).includes(n));
      if (picked.length === 0 || bad !== undefined) return `--list takes ${SECTIONS.join(", ")} (a comma list): ${bad === undefined ? "none given" : `${bad} is not one`}`;
      f.sections = SECTIONS.filter((n) => picked.includes(n));
    }
    else if (a === "--only" || a.startsWith("--only=")) {
      const v = a === "--only" ? args[++i] : a.slice("--only=".length);
      if (v === undefined || v === "" || v.startsWith("-")) return "--only needs the names of the themes or adapter instances to build";
      f.only.push(...v.split(",").filter((n) => n !== ""));
    } else if (!a.startsWith("-") && f.prefix === undefined) f.prefix = a;
    else return a.startsWith("-") ? `unknown option ${a}` : `unexpected argument ${a}`;
  }
  return f;
}

const readPackageName = (cwd: string): { name?: string } | undefined => {
  try {
    const v = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8")) as { name?: unknown };
    return typeof v.name === "string" ? { name: v.name } : {};
  } catch {
    return undefined;
  }
};

/** The `package.json` of a folder, when it has one that is an object. */
const readJson = (file: string): Record<string, unknown> | undefined => {
  try {
    const v: unknown = JSON.parse(readFileSync(file, "utf8"));
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
};
/** The file a build keeps in its folder: the paths it wrote, one a line (Q990). */
const LEDGER = ".refract-files";
const readLedger = (dir: string): Set<string> => {
  try {
    // only paths inside the folder: a ledger someone edited never reaches a file outside it
    return new Set(readFileSync(join(dir, LEDGER), "utf8").split("\n").map((p) => p.replace(/\r$/, "")).filter((p) => p !== "" && p !== LEDGER && !isAbsolute(p) && !p.split("/").some((x) => x === ".." || x === "." || x === "")));
  } catch {
    return new Set();
  }
};
/** Removes a file the ledger names, then the folders that file emptied (never the folder itself). A file already gone, or a folder that is not empty, is left. */
const removeFile = (dir: string, rel: string): void => {
  try {
    const file = resolve(dir, rel);
    if (!statSync(file).isFile()) return;
    unlinkSync(file);
    for (let d = dirname(file); d !== resolve(dir) && d.startsWith(resolve(dir) + sep) && readdirSync(d).length === 0; d = dirname(d)) rmdirSync(d);
  } catch {
    // already gone
  }
};

/** The `use` values that are a first-party adapter's short name (ADR 0010 decision 11): core's table of them, as the config check reads it. */
const SHORT_NAMES = ["css", "scss", "styled-components", "json", "dtcg", "react-native", "swift", "kotlin"];
/** What an adapter name stands for, in the order it is tried: a short name is `@refractkit/<name>`, then 0.1's name; a path or a package name is itself. */
const adapterPackages = (use: string): string[] => (SHORT_NAMES.includes(use) ? [`@refractkit/${use}`, `@theme-registry/refract-${use}`] : [use]);
/** The package a person can install for a short name today (0.2's names are not published). */
const installable = (use: string): string => (SHORT_NAMES.includes(use) ? `@theme-registry/refract-${use}` : use);

/** The file a package folder loads as: its `exports["."]` under the conditions in `order`, else `module`, `main`, `index.js`. */
function entryOf(dir: string, order: readonly string[] = ["import", "node", "default", "require"]): string | undefined {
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
const nativeImport = (url: string): Promise<{ default?: unknown }> => import(/* @vite-ignore */ url) as Promise<{ default?: unknown }>;

/**
 * Imports each named adapter from the project. A name that is not installed is left out (`build` reports it as a failed instance); one that throws while it loads is one
 * `adapter.failed`, and its `adapter.not-installed` is dropped (Q771). Returns the adapters by `use`, and the `use` values that failed.
 */
async function loadAdapters(cwd: string, uses: readonly string[], messages: Message[]): Promise<{ adapters: Record<string, unknown>; failed: Set<string> }> {
  const found: Record<string, unknown> = {};
  const failed = new Set<string>();
  for (const use of uses) {
    let file: string | undefined;
    let cjs: string | undefined;
    if (use.startsWith(".") || isAbsolute(use)) file = existsSync(resolve(cwd, use)) ? resolve(cwd, use) : undefined;
    else
      for (const p of adapterPackages(use)) {
        const dir = packageDir(cwd, p);
        file = dir === undefined ? undefined : entryOf(dir);
        if (file !== undefined) {
          cjs = entryOf(dir!, ["require", "node", "default", "import"]);
          break;
        }
      }
    if (file === undefined) continue;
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
    } catch (e) {
      failed.add(use);
      messages.push({ code: "adapter.failed", level: "error", path: "adapters", problem: `the adapter ${JSON.stringify(use)} could not be loaded: ${e instanceof Error ? e.message.split("\n")[0]! : String(e)}`, fix: "reinstall the package, or remove the instance" });
    }
  }
  return { adapters: found, failed };
}

const usesOf = (list: readonly unknown[]): string[] =>
  list.flatMap((a) => (typeof a === "string" ? [a] : typeof a === "object" && a !== null && typeof (a as { use?: unknown }).use === "string" ? [(a as { use: string }).use] : []));

interface ThemeSource {
  raw: unknown;
  json: boolean;
  file?: string;
  locate?: Locator;
  messages: Message[];
}
let themeLoads = 0;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** A message about a JSON include file gets the line of its path in that file. */
const placeOwn = (m: Message, locators: ReadonlyMap<string, Locator>): Message => {
  const at = m.file === undefined || m.line !== undefined ? undefined : locators.get(m.file)?.(m.path, "key");
  return at === undefined ? m : { ...m, line: at.line, col: at.col };
};
/** The summary of one theme in `--json`: the core summary, the theme's name, and the include files that were read (in merge order). */
export interface ThemeSummary extends BuildSummary {
  theme: string;
  includes?: string[];
}
/** Whether a child's `extends` names this theme: the theme's file (a path from the child's folder), the entry's name, or an object equal to the theme as written. */
function extendsParent(cwd: string, ext: unknown, childFile: string | undefined, parent: ResolvedTheme, parentSrc: ThemeSource): boolean {
  if (typeof ext === "string") {
    if (ext === parent.name) return true;
    return typeof parent.theme === "string" && childFile !== undefined && resolve(cwd, dirname(childFile), ext) === resolve(cwd, parent.theme);
  }
  return isDeepStrictEqual(ext, parentSrc.raw);
}
/** An include file of a child that repeats a name an include file of its parent wrote: `config.include-duplicate` naming both files. */
function repeated(parent: string, parentOrigins: Readonly<Record<string, string>>, child: string, childOrigins: Readonly<Record<string, string>>, messages: Message[], locators: ReadonlyMap<string, Locator>): void {
  for (const [key, file] of Object.entries(childOrigins)) {
    const first = parentOrigins[key];
    if (first === undefined) continue;
    messages.push(placeOwn({ code: "config.include-duplicate", level: "error", path: key, problem: `${key} is written in ${first} (included by ${parent}) and in ${file} (included by ${child})`, fix: `keep it in one file: remove it from ${file} or from ${first}`, file, sources: [{ path: key, theme: first }] }, locators));
  }
}
/** Expands, reads and merges the include files of a theme entry (a theme, an island or a brand-mode child) into its raw theme. Each file is read in its own format. */
async function withIncludes(cwd: string, rc: ResolvedConfig, t: ResolvedTheme, src: ThemeSource, messages: Message[], locators: Map<string, Locator>, sources?: Sources, never: Never = NOTHING): Promise<{ raw: {} | null; files: string[]; origins: Record<string, string> }> { // eslint-disable-line @typescript-eslint/no-empty-object-type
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
/** What is never a partial (Q1085): every theme file of the config, every file an `extends` names as a path, and every project file a theme file imports (an `extends: base` import, however it is spread or wrapped): the loader says which it loaded. Absolute paths. */
interface Never {
  files: string[];
}
const NOTHING: Never = { files: [] };
async function neverPartials(cwd: string, rc: ResolvedConfig): Promise<Never> {
  const found = new Set<string>();
  const loader = startLoader(cwd);
  try {
    for (const t of rc.themes) {
      if (typeof t.theme !== "string") continue;
      const file = resolve(cwd, t.theme);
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
/** Reads one file as a theme file: a `.json` with positions, a `.ts` or `.js` as a module. `kind` names it in the message of a file that is missing. */
async function readFile(cwd: string, path: string, kind = "theme", sources?: Sources): Promise<ThemeSource> {
  const file = resolve(cwd, path);
  sources?.file(file);
  const shown = relative(cwd, file).split(sep).join("/");
  if (!existsSync(file)) return { raw: undefined, json: false, messages: [{ code: "config.load-failed", level: "error", path: "", problem: `the ${kind} file ${shown} does not exist`, fix: kind === "include" ? "fix the path in include, or add the file" : "write the path of the theme in themes, or add the file", file: shown }] };
  if (file.endsWith(".json")) {
    const parsed = parseJson(sources?.text?.(file) ?? readFileSync(file, "utf8"), shown);
    return parsed.data === undefined ? { raw: undefined, json: true, file: shown, messages: parsed.messages } : { raw: parsed.data, json: true, file: shown, locate: parsed.locate, messages: [] };
  }
  const r = await (sources?.load ?? ((f: string) => importConfigModule(f, ++themeLoads)))(file);
  if ("failure" in r) return { raw: undefined, json: false, file: shown, messages: [{ code: "config.load-failed", level: "error", path: "", problem: r.failure.problem, fix: r.failure.fix, file: shown, ...(r.failure.line !== undefined && { line: r.failure.line }) }] };
  return { raw: r.data, json: false, file: shown, messages: [] };
}
/** The files a theme names with `extends` as a path (and the ones those name in turn): watched like the theme's own file. A name that is not a path to a file is left to the build. */
async function followExtends(cwd: string, from: ThemeSource, sources: Sources | undefined): Promise<void> {
  const seen = new Set<string>();
  for (let cur = from; sources !== undefined && isRecord(cur.raw) && typeof cur.raw["extends"] === "string" && cur.file !== undefined; ) {
    const f = resolve(cwd, dirname(cur.file), cur.raw["extends"]);
    if (seen.has(f) || !existsSync(f) || !statSync(f).isFile()) return;
    seen.add(f);
    cur = await readFile(cwd, relative(cwd, f), "theme", sources);
  }
}
/** Reads one theme entry: a file, or an object as it is. */
async function readTheme(cwd: string, t: ResolvedTheme, sources?: Sources): Promise<ThemeSource | undefined> {
  return typeof t.theme !== "string" ? { raw: t.theme, json: false, messages: [] } : readFile(cwd, t.theme, "theme", sources);
}

/**
 * Writes an instance's file under `dir`, atomically (a temporary file in the same folder, then a rename) and only when the content differs from what is there: a rewrite of the same
 * content touches nothing, so a dev server watching the folder sees no change (ADR 0006 "Writes"). A path that would leave the folder is refused (the build already normalises them).
 * Returns the size and whether the file was written.
 */
function write(dir: string, rel: string, contents: string | Uint8Array): { bytes: number; changed: boolean } {
  const target = resolve(dir, rel);
  const inside = relative(dir, target);
  if (inside === "" || inside.startsWith("..") || isAbsolute(inside)) throw new Error(`a file path leaves the output folder: ${rel}`);
  const data = typeof contents === "string" ? Buffer.from(contents) : Buffer.from(contents.buffer, contents.byteOffset, contents.byteLength);
  let mode: number | undefined;
  try {
    if (readFileSync(target).equals(data)) return { bytes: data.byteLength, changed: false };
    mode = statSync(target).mode & 0o777;
  } catch {
    // not there yet
  }
  mkdirSync(dirname(target), { recursive: true });
  const tmp = join(dirname(target), `.${rel.split("/").pop()}.${process.pid}.tmp`);
  try {
    writeFileSync(tmp, data);
    // the file keeps the mode it had (a tool or a person may have set one)
    if (mode !== undefined) chmodSync(tmp, mode);
    // Windows answers EPERM or EBUSY while a reader (a dev server, an antivirus scan) has the target open: a few tries, a short wait between
    for (let attempt = 0; ; attempt++) {
      try {
        renameSync(tmp, target);
        break;
      } catch (e) {
        const code = (e as { code?: string }).code;
        if ((code !== "EPERM" && code !== "EBUSY") || attempt >= 4) throw e;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10 * 2 ** attempt);
      }
    }
  } catch (e) {
    try {
      unlinkSync(tmp);
    } catch {
      // never written
    }
    throw e;
  }
  return { bytes: data.byteLength, changed: true };
}

/** Removes the `.<name>.<pid>.tmp` files that a write left behind when its process died (its pid is not running). */
function sweepTemps(dir: string): void {
  let entries: import("node:fs").Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) sweepTemps(full);
    else {
      const m = /^\..+\.(\d+)\.tmp$/.exec(e.name);
      if (m === null) continue;
      const pid = Number(m[1]);
      let alive = pid === process.pid;
      if (!alive)
        try {
          process.kill(pid, 0);
          alive = true;
        } catch (err) {
          alive = (err as { code?: string }).code === "EPERM";
        }
      if (!alive) {
        try {
          unlinkSync(full);
        } catch {
          // gone
        }
      }
    }
  }
}

/** Codes of a config that could not be read at all: exit 2 (conventions C32: "a config that doesn't load"). A config that loads and fails its check is exit 1 (Q769). */
const UNREADABLE = new Set(["config.load-failed", "shape.json-syntax", "config.two-files"]);
/** Codes about the config or an adapter instance, not a theme: said once however many themes are built. */
const ONCE = /^(?:config|adapter|cli)\./;
const keyOf = (m: Message): string => JSON.stringify(ONCE.test(m.code) ? [m.code, m.path, m.problem] : [m.code, m.path, m.problem, m.theme ?? "", m.file ?? "", m.line ?? 0, m.col ?? 0]);

const probeTheme = (cwd: string): { file?: string; both?: string[] } => {
  const have = ["theme.ts", "theme.js", "theme.json"].filter((f) => existsSync(join(cwd, f)));
  return have.length > 1 ? { both: have } : have.length === 1 ? { file: have[0]! } : {};
};

/** `readable` is on for a CSS or SCSS instance that does not say (and does not minify) when `on`: the watch and dev default (ADR 0006's `readable` row). */
function readableDefault(list: unknown[], on: boolean): unknown[] {
  if (!on) return list;
  return list.map((a) => {
    const o = typeof a === "string" ? { use: a } : a;
    if (!isRecord(o) || (o["use"] !== "css" && o["use"] !== "scss") || "readable" in o || o["minify"] === true) return a;
    return { ...o, readable: true };
  });
}

/** What one build run does differently under `build --watch` and `dev` (ADR 0006 "The watch loop"). */
interface BuildContext {
  /** The `readable` default of the CSS-family instances: true in watch and dev, false in `refract build`. */
  readable?: boolean;
  /** An invalid theme keeps the last output: a run with any error writes and removes nothing. */
  keepOnError?: boolean;
  /** Collects the files and folders the run reads, for the watcher. */
  sources?: Sources;
  /** The first run of a watch removes the temporary files a build that died left in the output folders. */
  sweep?: boolean;
  /** `build --check`: compare what the build would write with the disk; write and remove nothing. */
  check?: boolean;
  /** `refract check`: the project findings instead of the freshness comparison; write and remove nothing (with `check`). */
  project?: boolean;
  /** `check --fix`'s inner builds: no files written or compared and no project findings; the envelope carries the messages. */
  dry?: boolean;
  /** `check --fix`'s report: its messages join the run's, its result keys and lines are printed with the summary. */
  fix?: FixReport;
}

async function runBuild(r: Run, args: readonly string[], o: MainOptions): Promise<number> {
  const flags = buildFlags(args);
  if (typeof flags === "string") return finish(r, 2, [msg("cli.usage", flags, "run refract --help for the options")]);
  r.json = flags.json;
  if (flags.list || flags.prefix !== undefined) return finish(r, 2, [msg("cli.usage", flags.list ? "build takes no --list" : `unexpected argument ${flags.prefix}`, "run refract check --list to see what the theme defines")]);
  if (flags.dryRun) return finish(r, 2, [msg("cli.usage", "build takes no --dry-run", "run refract check --fix --dry-run to see the fixes without writing them")]);
  if (flags.fix) return finish(r, 2, [msg("cli.usage", "build takes no --fix", "run refract check --fix to apply the fixes the messages carry")]);
  if (flags.check && flags.watch) return finish(r, 2, [msg("cli.usage", "build takes no --watch with --check: a check is one comparison", "run refract build --check, or refract build --watch")]);
  if (flags.watch) return runWatch(watchDeps(r, flags), o, undefined);
  return buildOnce(r, flags, flags.check ? { check: true } : {});
}

/** `refract check [--json] [--strict] [--only <n>]`: the build in memory, its messages and summary, and the project findings (step 193a). */
async function runCheck(r: Run, args: readonly string[]): Promise<number> {
  const flags = buildFlags(args);
  if (typeof flags === "string") return finish(r, 2, [msg("cli.usage", flags, "run refract --help for the options")]);
  r.json = flags.json;
  if (flags.watch || flags.check) return finish(r, 2, [msg("cli.usage", `check takes no ${flags.watch ? "--watch" : "--check"}`, flags.watch ? "run refract dev, or refract build --watch" : "run refract build --check to compare the output with the build")]);
  if (flags.dryRun && !flags.fix) return finish(r, 2, [msg("cli.usage", "--dry-run needs --fix", "run refract check --fix --dry-run")]);
  if (flags.prefix !== undefined && !flags.list) return finish(r, 2, [msg("cli.usage", `unexpected argument ${flags.prefix}`, "a path prefix goes with --list: refract check --list colors.accent")]);
  if (flags.fix) return buildOnce(r, flags, { check: true, project: true, fix: await fixThemes(r, flags) });
  return buildOnce(r, flags, { check: true, project: true });
}

/** What `--fix` tells the run that prints: its messages, the result keys for `--json`, and the text lines. */
interface FixReport {
  messages: Message[];
  result: { fixed: FixResult["fixed"]; left: FixResult["left"] };
  lines: string[];
}
/** `check --fix` (step 193b, `fix.ts`): builds in memory with edited texts until the fixes converge, then writes the files that changed. The run that follows prints what is left. */
async function fixThemes(r: Run, flags: BuildFlags): Promise<FixReport> {
  const cwd = r.out.cwd;
  const result = await runFix({
    cwd,
    build: async (overlay) => {
      let text = "";
      const quiet = { write: (): void => undefined };
      const inner: Run = { json: true, command: "check", out: { cwd, stdout: { write: (t) => void (text += t) }, stderr: quiet } };
      await buildOnce(inner, { ...flags, json: true, fix: false, dryRun: false }, { dry: true, sources: overlaySources(overlay) });
      return (JSON.parse(text) as { messages: Message[] }).messages;
    },
    dryRun: flags.dryRun,
    ...(r.out.fix?.loadTypescript !== undefined && { loadTypescript: r.out.fix.loadTypescript }),
    ...(r.out.fix?.transform !== undefined && { transform: r.out.fix.transform }),
    ...(r.out.fix?.maxRounds !== undefined && { maxRounds: r.out.fix.maxRounds }),
  });
  const lines: string[] = [];
  const byFile = new Map<string, number>();
  for (const f of result.fixed) byFile.set(f.file, (byFile.get(f.file) ?? 0) + 1);
  if (flags.dryRun) lines.push(...result.changes);
  lines.push(...result.left.map((l) => l.change));
  // a reason is said once, however many edits share it
  lines.push(...[...new Set(result.left.map((l) => l.reason))].map((why) => `left: ${why}`));
  for (const [file, n] of byFile) lines.push(`${flags.dryRun ? "would fix" : "fixed"} ${plural(n, "problem")} in ${file}${flags.dryRun ? " (nothing written)" : ""}`);
  if (byFile.size === 0 && result.left.length > 0) lines.push(`${flags.dryRun ? "would fix" : "fixed"} 0 problems`);
  if (result.left.length > 0) lines.push(`${result.left.length} left: see above`);
  const messages: Message[] = [];
  if (result.diverged !== undefined) messages.push({ code: "cli.fix-diverged", level: "error", path: "", problem: `--fix did not converge: ${result.diverged}; nothing was written`, fix: "apply the fixes by hand (the messages say how), or run refract check without --fix" });
  if (result.writeFailed !== undefined) messages.push({ code: "cli.write-failed", level: "error", path: result.writeFailed.file, problem: `could not write ${result.writeFailed.file}: ${result.writeFailed.problem}; no file was changed`, fix: "check the files are writable, then run refract check --fix again", file: result.writeFailed.file });
  return { messages, result: { fixed: result.fixed, left: result.left }, lines };
}

/** What the watch loop needs of the CLI: one build run that prints itself, and the files it read. */
function watchDeps(r: Run, flags: BuildFlags): WatchDeps {
  const cwd = r.out.cwd;
  return {
    cwd,
    json: flags.json,
    rebuild: async (sources, info) => {
      // each run loads the config and the themes in a fresh worker, and the project files it loaded are sources
      const loader = startLoader(cwd);
      sources.load = loader.load;
      r.watch = { seq: info.seq, trigger: info.trigger.map((t) => (isAbsolute(t) ? relative(cwd, t).split(sep).join("/") : t)), t0: performance.now(), byOutput: {}, errors: {} };
      try {
        const code = await buildOnce(r, flags, { readable: true, keepOnError: info.seq > 1, sources, sweep: info.seq === 1 });
        for (const [f, h] of loader.loaded) {
          sources.files.add(f);
          if (!sources.hashes.has(f)) sources.hashes.set(f, h);
        }
        return { code };
      } finally {
        await loader.close();
      }
    },
    started: (sources) => {
      if (!flags.json) r.out.stdout.write(`[refract] watching ${sources.main ?? "the theme"} (${[...sources.files].filter((f) => sources.hashes.get(f) !== null).length} files)\n`);
    },
    stdout: r.out.stdout,
    stderr: r.out.stderr,
  };
}

async function buildOnce(r: Run, flags: BuildFlags, ctx: BuildContext = {}): Promise<number> {
  const t0 = performance.now();
  const sources = ctx.sources;
  const cwd = r.out.cwd;
  // the config is named before it is read, so the baseline is what the run reads
  for (const f of CONFIG_FILES) if (existsSync(join(cwd, f))) sources?.file(join(cwd, f));
  const loaded = await loadConfig(cwd, sources?.load);
  if (loaded.file !== undefined) sources?.file(loaded.file);
  if (loaded.config === undefined) return finish(r, loaded.messages.some((m) => UNREADABLE.has(m.code)) ? 2 : 1, loaded.messages);
  const messages: Message[] = [...loaded.messages, ...(ctx.fix?.messages ?? [])];
  for (const c of coreClaims(cwd)) messages.push(msg("cli.usage", `${c.package} declares ${c.command}, which core runs itself: it is not used`, `remove ${c.command} from the commands of ${c.package}, or use another name`, "warning"));
  const config = loaded.config;
  // no `themes` written: the theme is the file the folder holds (Q770); core's defaults decide everything else
  let defaultTheme: string | undefined;
  if ((config as { themes?: unknown }).themes === undefined) {
    const probe = probeTheme(cwd);
    if (probe.both !== undefined) return finish(r, 2, [{ code: "config.two-files", level: "error", path: "", problem: `two theme files: ${probe.both.join(" and ")}`, fix: "keep one of them, or name the theme in themes" }]);
    if (probe.file === undefined) return finish(r, 2, [...messages, msg("cli.usage", "no theme found: no theme.ts, theme.js or theme.json in this folder", "create theme.ts (or theme.json) here, or run refract from the project root")]);
    defaultTheme = `./${probe.file}`;
  }
  const written = (config as { adapters?: unknown[] }).adapters;
  const instances = readableDefault(written !== undefined && written.length > 0 ? written : (CONFIG_DEFAULTS.adapters as unknown[]), ctx.readable === true);
  // `build` prints with no adapter when none is written: the list core's defaults name is handed to it
  const full = { ...config, adapters: instances } as RefractConfig;
  const packageJson = readPackageName(cwd);
  const resolved = resolveConfig(full, { dir: cwd, ...(packageJson !== undefined && { packageJson }), ...(defaultTheme !== undefined && { defaultTheme }), ...(flags.only.length > 0 && { only: flags.only }) });
  if (resolved.config === undefined) return finish(r, 1, [...messages, ...resolved.messages]);
  const rc: ResolvedConfig = resolved.config;
  const { adapters, failed } = await loadAdapters(cwd, usesOf(instances), messages);
  // an instance that builds a theme with no folder of its own (`theme: "native"`) is not built yet: it would print into the first theme's folder
  rc.adapters.forEach((instance, i) => {
    const target = instance.theme === undefined ? undefined : rc.themes.find((t) => t.name === instance.theme);
    if (target === undefined || target.kind !== "unscoped" || target.out !== undefined) return;
    if (adapters[instance.use] === undefined && !failed.has(instance.use)) {
      messages.push({ code: "adapter.not-installed", level: "error", path: `adapters[${i}]`, problem: `the adapter "${instance.use}" is not installed (the package is ${adapterPackages(instance.use)[0]}): the instance ${instance.name} writes nothing`, fix: `install it: npm install -D ${installable(instance.use)}; or remove the instance` });
      return;
    }
    messages.push({ code: "build.not-yet", level: flags.strict ? "error" : "warning", path: `adapters[${i}].theme`, problem: `the instance ${instance.name} builds the theme ${target.name}, which has no folder: not built yet`, fix: `give the theme ${target.name} an out, or remove the instance for now` });
  });

  // `--only`: the themes named (all when only instances are named) and the instances named (all when only themes are named)
  const only = rc.only;
  const wantTheme = (t: ResolvedTheme): boolean => only === undefined || only.themes.length === 0 ? true : only.themes.includes(t.name);
  const built = rc.themes.filter((t) => t.kind === "unscoped" && t.out !== undefined && wantTheme(t));
  const seen = new Set(messages.map(keyOf));
  // the scan (Q1083, Q1087): every text file of the project, plus the written `content` globs, read for `var(--<prefix>-…)`; only when some CSS instance trims (ADR 0007 decision 8). `content: []` is no scan. A scan that finds no
  // variable of the prefix is no scan (the build is told `files: 0`, so every token prints): a project always holds some text file, and trimming everything would help nobody. A written glob that matches nothing is a warning
  // naming it. A watch run keeps what it read of each file, except the files that triggered it.
  let scan: Scan | undefined;
  let contentLine: string | undefined;
  let scanNote = "";
  if ((rc.contentDefault || rc.content.length > 0) && rc.adapters.some((a) => a.tokens === "used")) {
    // the build's own output is never scanned: an old theme.css holds every variable
    const outFolders = outputFolders(cwd, rc);
    const cache = sources !== undefined ? scanCache : undefined;
    if (cache !== undefined) for (const t of r.watch?.trigger ?? []) for (const k of [...cache.keys()]) if (k.endsWith(`\0${resolve(cwd, t)}`)) cache.delete(k);
    scan = scanAll(cwd, rc.content, rc.prefix, outFolders, cache);
    for (const f of scan.read) sources?.scanned(resolve(cwd, f.file), f.hash, f.stamp);
    const lister = scan.lister ?? "walk";
    if (sources !== undefined) {
      sources.scanRoot = cwd;
      sources.scanFolders = projectFolders(cwd, outFolders, scan.read.map((f) => f.file));
      if (!rc.contentDefault) sources.includeEntries(cwd, contentGlobs(cwd, rc.content));
    }
    const read = scan.files;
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
  const summaries: ThemeSummary[] = [];
  const originsBy = new Map<string, Record<string, string>>();
  const locators = new Map<string, Locator>();
  const results: { theme: ResolvedTheme; result: BuildResult }[] = [];
  const toMessage = (m: Message): Message => {
    if (m.code === "adapter.not-installed") {
      const use = (/the adapter "([^"]+)"/.exec(m.problem) ?? [])[1];
      // the package a person can install today, and no init line until init exists; an adapter message is not about the theme file
      const { file: _file, ...rest } = m;
      return use === undefined ? rest : { ...rest, fix: `install it: npm install -D ${installable(use)}; or remove the instance` };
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
    messages.push(...(src?.messages ?? []));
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
    if (pre === undefined) continue;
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
    const result = await build(themeRaw, full, {
      ...(only !== undefined && only.instances.length > 0 && { instances: only.instances }),
      theme: t.name,
      dir: cwd,
      scoped,
      adapters,
      json: src.json,
      strict: flags.strict,
      ...(scan !== undefined && { scan: { files: scan.files, vars: scan.vars } }),
      gzipSize: (bytes) => gzipSync(bytes, { level: 9 }).length,
      brotliSize: (bytes) => brotliCompressSync(bytes, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 } }).length,
      ...(defaultTheme !== undefined && { defaultTheme }),
      ...(src.file !== undefined && { file: src.file }),
      ...(src.locate !== undefined && { locate: src.locate }),
      ...(packageJson !== undefined && { packageJson }),
    });
    for (const raw of result.messages) {
      const m = placed(toMessage(raw));
      // an adapter that failed to load is said once, as `adapter.failed`
      if (m.code === "adapter.not-installed" && [...failed].some((u) => new RegExp(`the adapter "${u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`).test(raw.problem))) continue;
      const k = keyOf(m);
      if (seen.has(k)) continue;
      seen.add(k);
      messages.push(m);
    }
    results.push({ theme: t, result });
    // a scanned name no printed file holds names no token: a typo, or a variable of another system
    if (scan !== undefined && scan.files > 0 && result.model !== undefined) {
      const known = new Set<string>();
      for (const text of [...Object.values(result.outputs).flatMap((f) => Object.values(f)), ...Object.values(result.files)]) if (typeof text === "string") for (const m of text.matchAll(/--[\p{L}\p{N}_-]+/gu)) known.add(m[0]);
      for (const v of scan.vars)
        if (!known.has(v)) {
          const m: Message = { code: "cli.content-unknown-var", level: "warning", path: "config.content", problem: `${scan.where[v]} reads ${v}, which no token or printed variable is called`, fix: "check the name, or remove it", file: scan.where[v]! };
          if (!seen.has(keyOf(m))) {
            seen.add(keyOf(m));
            messages.push(m);
          }
        }
    }
    if (result.summary !== undefined) summaries.push({ theme: t.name, ...(includes.length > 0 && { includes }), ...(result.summary.derivations !== undefined && { derivations: result.summary.derivations }), ...(result.summary.css !== undefined && { css: result.summary.css }), ...(result.summary.trimmed !== undefined && { trimmed: result.summary.trimmed }), modes: result.summary.modes, live: result.summary.live, brands: result.summary.brands, scopes: result.summary.scopes, ...(result.summary.brandRebuildsMain === true && { brandRebuildsMain: true as const }) });
  }

  // the files: the package writer places them (core's modules and the derivations module at the folder root, each instance's files under its folder, `raw.js`, and `package.json` under `link` or `package`);
  // whatever the instances printed is written, even when another instance failed (ADR 0006 decision 2). A build that stopped has no layout and writes nothing: the last good output stays.
  // A ledger (`.refract-files`) lists what a build wrote, so the next one removes only its own stale files (Q990).
  const files: { path: string; bytes: number }[] = [];
  const stale: Stale[] = [];
  const lineEndings: { folder: string; files: string[] }[] = [];
  const freshLines: string[] = [];
  const findings: Message[] = [];
  const checked: { out: string; files: number | undefined }[] = [];
  const addFinding = (m: Message): void => {
    if (seen.has(keyOf(m))) return;
    seen.add(keyOf(m));
    findings.push(m);
    messages.push(m);
  };
  const wroteTo: string[] = [];
  // errors by the theme that owns them (a mode child or island belongs to the theme that builds it); an error that names no theme is the config's or an adapter's, and counts against all
  const errorsBy: Record<string, number> = {};
  let unowned = 0;
  for (const m of messages) {
    if (m.level !== "error") continue;
    const entry = m.theme === undefined ? undefined : rc.themes.find((x) => x.name === m.theme);
    if (entry === undefined) unowned++;
    else errorsBy[entry.builtBy ?? entry.name] = (errorsBy[entry.builtBy ?? entry.name] ?? 0) + 1;
  }
  if (r.watch !== undefined) r.watch.errors = { ...errorsBy, ...(unowned > 0 && { config: unowned }) };
  /** The labels of a theme's files in `byOutput`: the adapter instance that prints a file, else core. */
  const outputOf = (theme: ResolvedTheme, result: BuildResult, path: string): string => {
    for (const a of [...rc.adapters].sort((x, y) => y.subpath.length - x.subpath.length)) {
      if (a.subpath !== "" ? path.startsWith(`${a.subpath}/`) : path in (result.outputs[a.name] ?? {})) return a.name;
    }
    void theme;
    return "core";
  };
  const manifests: (string | Uint8Array)[] = [];
  let scanned = 0;
  if (ctx.project === true) {
    // the project findings (step 193a): per theme folder, from the files the build would write; a theme whose build stopped has none, so only the findings that need paths
    for (const t of built) {
      const result = results.find((x) => x.theme === t)?.result;
      const dir = resolve(cwd, t.packageDir ?? t.out!);
      let files: Record<string, string | Uint8Array> = {};
      if (result?.layout !== undefined) {
        const partial = only !== undefined && only.instances.length > 0;
        const before = readLedger(dir);
        const existing = t.package === undefined || t.linked ? undefined : readJson(join(dir, "package.json"));
        const placed = packageFiles(result, rc, t, { ...(partial && { instances: only.instances, keep: before }), ...(existing !== undefined && { existing }) });
        messages.push(...placed.messages);
        files = placed.files;
      }
      const manifest = files["manifest.json"];
      if (manifest !== undefined) manifests.push(manifest);
      const names = [t.package, t.alias, packageJson?.name].filter((n): n is string => n !== undefined);
      for (const m of [...checkProject({ cwd, dir, files }), ...(manifest === undefined ? [] : peerCopies(cwd, dir, manifestPeers(manifest), peerStarts(cwd, names)))]) addFinding(m);
      checked.push({ out: relative(cwd, dir).split(sep).join("/") || ".", files: result?.layout === undefined ? undefined : Object.keys(files).length });
    }
  }
  for (const { theme, result } of ctx.project === true || ctx.dry === true ? [] : results) {
    // a watch run keeps the last output of a theme with an error (the first run writes what `refract build` would, ADR 0006 decision 2); the other themes still write
    if (result.layout === undefined || (ctx.keepOnError === true && (unowned > 0 || (errorsBy[theme.name] ?? 0) > 0))) continue;
    const dir = resolve(cwd, theme.packageDir ?? theme.out!);
    const partial = only !== undefined && only.instances.length > 0;
    const before = readLedger(dir);
    const existing = theme.package === undefined || theme.linked ? undefined : readJson(join(dir, "package.json"));
    const placed = packageFiles(result, rc, theme, { ...(partial && { instances: only.instances, keep: before }), ...(existing !== undefined && { existing }) });
    messages.push(...placed.messages);
    if (ctx.check === true) {
      const c = checkFolder({ cwd, dir, files: placed.files, ledger: before, partial, strict: flags.strict, hasErrors: (errorsBy[theme.name] ?? 0) > 0 });
      messages.push(...c.messages);
      if (c.stale !== undefined) stale.push(c.stale);
      if (c.lineEndings !== undefined) lineEndings.push(c.lineEndings);
      if (c.fresh !== undefined) freshLines.push(`${relative(cwd, dir).split(sep).join("/") || "."}/ is up to date (${plural(c.fresh, "file")})`);
      continue;
    }
    const wrote: string[] = [];
    if (ctx.sweep === true) sweepTemps(dir);
    for (const [path, contents] of Object.entries(placed.files)) {
      // a write that fails (a file where a folder must go, a folder where a file must) is its own message; the other files are still written
      try {
        const w = write(dir, path, contents);
        wrote.push(path);
        // a file whose content is what is already there is not written, and not counted
        if (w.changed) {
          files.push({ path: relative(cwd, join(dir, path)).split(sep).join("/"), bytes: w.bytes });
          if (r.watch !== undefined) {
            const label = outputOf(theme, result, path);
            r.watch.byOutput[label] = (r.watch.byOutput[label] ?? 0) + 1;
          }
        }
      } catch (e) {
        messages.push({ code: "cli.write-failed", level: "error", path, problem: `could not write ${path}: ${e instanceof Error ? e.message : String(e)}`, fix: "check the output folder is writable, and that no file of the build is another's folder" });
      }
    }
    // the files the last build wrote and this one did not (a removed component, an instance moved to another folder); `--only` leaves the others' files alone
    if (!partial) for (const stale of before) if (!(stale in placed.files)) removeFile(dir, stale);
    const next = partial ? [...new Set([...before, ...wrote])] : wrote;
    if (next.length > 0) {
      try {
        write(dir, LEDGER, `${next.sort().join("\n")}\n`);
      } catch {
        // the ledger is bookkeeping: without it the next build removes nothing
      }
    }
    if (wrote.length > 0) wroteTo.push(theme.packageDir ?? theme.out!);
  }
  for (const t of rc.themes) for (const f of [t.out, t.packageDir]) if (f !== undefined) sources?.ignore(resolve(cwd, f));
  if (rc.out !== undefined) sources?.ignore(resolve(cwd, rc.out));
  if (ctx.project === true) {
    const skip = rc.themes.flatMap((t) => [t.out, t.packageDir]).filter((f): f is string => f !== undefined).map((f) => (isAbsolute(f) ? relative(cwd, f) : f));
    const parts = new Map<string, PartInfo>();
    for (const m of manifests) for (const [k, v] of partsOf(m)) parts.set(k, v);
    const found = scssUnlayered(cwd, skip, parts);
    scanned = found.scanned;
    for (const m of found.messages) addFinding(m);
  }
  const ms = Math.round(performance.now() - t0);
  const code = messages.some((m) => m.level === "error") ? 1 : 0;
  if (ctx.dry === true) return finish(r, code, messages, { summary: { themes: summaries } });
  const outs = wroteTo;
  const out = outs[0] ?? rc.out;
  const padded = summaries.flatMap((x) => [...paddingLines(x, summaries.length > 1 ? `${x.theme}: ` : ""), ...liveLines(x, summaries.length > 1 ? `${x.theme}: ` : ""), ...brandLines(x, summaries.length > 1 ? `${x.theme}: ` : ""), ...scopeLines(x, summaries.length > 1 ? `${x.theme}: ` : ""), ...derivationLines(x, summaries.length > 1 ? `${x.theme}: ` : ""), ...cssLines(x, summaries.length > 1 ? `${x.theme}: ` : ""), ...trimLines(x, summaries.length > 1 ? `${x.theme}: ` : "", scanNote)]);
  if (ctx.project === true) {
    const would = checked.map((c) => (c.files === undefined ? `checked ${c.out}/ (the build stopped: folder findings only; nothing written)` : `checked ${plural(c.files, "file")} for ${c.out}/ (nothing written)`));
    // `--list` (step 193c, `list.ts`): what the models define, after the messages and the summary
    const lists = flags.list ? results.flatMap((x) => listTheme(x.theme.name, x.result, flags.sections, flags.prefix) ?? []) : undefined;
    return finish(r, code, messages, { summary: { themes: summaries }, scanned, ...(contentLine !== undefined && { content: contentLine }), ...ctx.fix?.result, ...(lists !== undefined && { list: { themes: lists satisfies ThemeList[] } }) }, [...(ctx.fix?.lines ?? []), ...padded, ...would, `scanned ${scanned} .scss/.sass file${scanned === 1 ? "" : "s"}`, ...(contentLine === undefined ? [] : [contentLine]), ...(lists === undefined ? [] : listLines(lists))].join("\n"));
  }
  if (ctx.check === true) return finish(r, code, messages, { stale, lineEndings, out: rc.out, summary: { themes: summaries } }, [...padded, ...freshLines].join("\n") || undefined);
  const summaryText = files.length === 0 && code !== 0 ? undefined : [...padded, `wrote ${plural(files.length, "file")} to ${(outs.length > 0 ? outs : [rc.out]).join(", ")} (${ms} ms)`].join("\n");
  return finish(r, code, messages, { files, out, summary: { themes: summaries } }, summaryText);
}

/** `refract dev [flags] -- <cmd> [args]`: the watch loop with a child. No command is a usage error. */
async function runDev(r: Run, rest: readonly string[], o: MainOptions): Promise<number> {
  const at = rest.indexOf("--");
  const before = at < 0 ? rest : rest.slice(0, at);
  r.json = before.includes("--json");
  const flags = buildFlags(before);
  if (typeof flags === "string") return finish(r, 2, [msg("cli.usage", flags, "run refract --help for the options")]);
  if (flags.list || flags.prefix !== undefined) return finish(r, 2, [msg("cli.usage", flags.list ? "dev takes no --list" : `unexpected argument ${flags.prefix}`, "run refract check --list to see what the theme defines")]);
  if (flags.dryRun) return finish(r, 2, [msg("cli.usage", "dev takes no --dry-run", "run refract check --fix --dry-run to see the fixes without writing them")]);
  if (flags.fix) return finish(r, 2, [msg("cli.usage", "dev takes no --fix", "run refract check --fix to apply the fixes the messages carry")]);
  if (flags.check || flags.watch) return finish(r, 2, [msg("cli.usage", `dev takes no ${flags.check ? "--check" : "--watch"}: it always watches`, "run refract --help for the options")]);
  const command = at < 0 ? [] : rest.slice(at + 1);
  if (command.length === 0) return finish(r, 2, [msg("cli.usage", "dev needs a command to run after --", "write refract dev -- <command>, for example refract dev -- vite")]);
  return runWatch(watchDeps(r, flags), o, command);
}

/** The signals the bin answers: forwarded to a child command, else the run ends with the shell's code for it. */
const SIGNALS = [["SIGINT", 130], ["SIGTERM", 143]] as const;

/** Runs a package's command as `node <bin> <command> <args>`; resolves with the code the child exits with, rejects when it cannot be started. */
function dispatch(bin: string, command: string, args: readonly string[], o: MainOptions): Promise<number> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [bin, command, ...args], { cwd: o.cwd, stdio: o.inherit === true ? "inherit" : ["inherit", "pipe", "pipe"] });
    if (o.inherit !== true) {
      child.stdout?.on("data", (d: Buffer) => o.stdout.write(d.toString()));
      child.stderr?.on("data", (d: Buffer) => o.stderr.write(d.toString()));
    }
    // a signal the bin gets goes to the child; the run ends on the child's own exit, with its code
    const forward = SIGNALS.map(([sig]) => {
      const f = (): void => void child.kill(sig);
      if (o.inherit === true) process.on(sig, f);
      return [sig, f] as const;
    });
    const clear = (): void => forward.forEach(([sig, f]) => process.off(sig, f));
    child.on("error", (e) => (clear(), fail(e)));
    child.on("close", (code, signal) => (clear(), done(code ?? 128 + (signal !== null ? ((osConstants.signals as Record<string, number>)[signal] ?? 0) : 0))));
  });
}

/** The `refract` bin without a process: arguments in, exit code out. */
export async function main(argv: readonly string[], o: MainOptions): Promise<number> {
  const [command, ...rest] = argv;
  const r: Run = { json: argv.includes("--json") && (command === "build" || command === "check"), command: command ?? "", out: o };
  try {
    if (command === undefined || command === "--help" || command === "-h" || command === "help") {
      o.stdout.write(HELP);
      return 0;
    }
    if (command === "--version" || command === "-v") {
      o.stdout.write(`${VERSION}\n`);
      return 0;
    }
    if (command.startsWith("-")) return finish(r, 2, [msg("cli.usage", `unknown option ${command}`, "run refract --help")]);
    if (CORE_COMMANDS.includes(command) && (rest.includes("--help") || rest.includes("-h"))) {
      o.stdout.write(HELP);
      return 0;
    }
    if (command === "build") {
      // a watch answers the signals itself (it stops its child first)
      if (rest.includes("--watch")) return await runBuild(r, rest, o);
      return await withSignals(o, () => runBuild(r, rest, o));
    }
    if (command === "dev") return await runDev(r, rest, o);
    if (command === "check") return await withSignals(o, () => runCheck(r, rest));
    if (command === "init") {
      r.json = rest.includes("--json");
      const build = async (capture: boolean): Promise<{ code: number; envelope?: unknown }> => {
        if (!capture) return { code: await main(["build"], o) };
        let out = "";
        const code = await main(["build", "--json"], { ...o, stdout: { write: (t) => (out += t) }, stderr: { write: () => undefined } });
        return { code, envelope: JSON.parse(out) as unknown };
      };
      return await withSignals(o, () => runInit(rest, o, { json: r.json, finish: (code, messages, result) => finish(r, code, messages, result), build }));
    }
    const found = lookup(o.cwd, command);
    r.json = rest.includes("--json");
    if (found.kind === "conflict") return finish(r, 2, [msg("cli.usage", `the command ${command} is declared by ${found.packages.join(" and ")}`, `remove one of them from the project's dependencies`)]);
    if (found.kind === "unknown")
      return finish(r, 2, [msg("cli.usage", `unknown command ${command}`, found.install !== undefined ? `install ${found.install} (npm install -D ${found.install}) to get it` : "run refract --help for the commands")]);
    const p = found.package;
    if (p.binOutside !== undefined) return finish(r, 2, [msg("cli.usage", `${p.name} declares a bin outside its folder (${p.binOutside}): it is not run`, `update ${p.name}`)]);
    if (p.bin === undefined) return finish(r, 2, [msg("cli.usage", `${p.name} declares ${command} and has no bin to run it`, `update ${p.name}`)]);
    if (!existsSync(p.bin)) return finish(r, 2, [msg("cli.usage", `${p.name} declares ${command} and its bin ${relative(o.cwd, p.bin)} does not exist`, `reinstall ${p.name}`)]);
    return await dispatch(p.bin, command, rest, o);
  } catch (e) {
    const text = e instanceof Error ? (e.stack ?? e.message) : String(e);
    o.stderr.write(`${text}\nrefract hit an internal error: please report it at https://github.com/theme-registry/refract/issues\n`);
    if (r.json) return finish(r, 70, [msg("cli.internal", e instanceof Error ? e.message : String(e), "please report it")]);
    return 70;
  }
}

/** While a run that has no child goes on, a signal ends it with 130 or 143 (the bin only). */
async function withSignals<T>(o: MainOptions, run: () => Promise<T>): Promise<T> {
  if (o.inherit !== true) return run();
  const handlers = SIGNALS.map(([sig, code]) => {
    const f = (): never => process.exit(code);
    process.on(sig, f);
    return [sig, f] as const;
  });
  try {
    return await run();
  } finally {
    for (const [sig, f] of handlers) process.off(sig, f);
  }
}
