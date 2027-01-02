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
//  - Q771: an adapter is loaded with `import()` from the project: a built-in short name (`css`) is `@refractkit/<name>`; anything else is a package name (scoped or not) or a path, as written. A module that throws while loading is one `adapter.failed`.
//  - Q768: a dispatched command runs the package's `refract.bin` (or its `bin.refract`) as `node <bin> <command> <args>`, as git and oclif do: one bin serves every command the
//    package declares. Stdio is passed through; SIGINT and SIGTERM are forwarded to the child and the run ends with its code (128 + the signal when it dies of one).
//    A package that declares a command core runs itself gets a `cli.usage` warning and is not dispatched to.
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { constants as osConstants } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { formatMessage, packageFiles, tokenTypes, tokenTypesName } from "../build.js";
import type { BuildResult, BuildSummary, CssSummary } from "../build.js";
import type { Message, RefractConfig, ResolvedConfig, ResolvedTheme } from "../config.js";
import { CORE_COMMANDS, installedVersion, lookup } from "./commands.js";
import { checkFolder, checkProject, gitIgnored, manifestPeers, partsOf, peerCopies, peerStarts, scssUnlayered, workspaceRoot } from "./check.js";
import type { PartInfo, Stale } from "./check.js";
import { startLoader } from "./fresh-loader.js";
import { overlaySources, runFix } from "./fix.js";
import { DEFAULT_SECTIONS, listLines, listTheme, SECTIONS } from "./list.js";
import type { Section, ThemeList } from "./list.js";
import type { FixResult, Planned } from "./fix.js";
import { keyOf, loadThemes, themeFile } from "./project.js";
import { listCommand } from "./nearest.js";
import { runnerOf } from "./init.js";
import type { LoadOptions } from "./project.js";
import { runInit } from "./init.js";
import { IMPORT_HELP, runImport } from "./import.js";
import { EXPORT_HELP, runExport } from "./export.js";
import type { LoadedConfig } from "./config.js";
import { nameConfigFile } from "./config.js";
import type { InitHooks } from "./init.js";
import { countMessages, kB, NOTE_CAP, detectStyle, plural, renderMessages, renderReport, renderWatchEvent, renderWatching, renderWatchStart } from "./pretty.js";
import type { Chunk, Report, Style, WatchEvent } from "./pretty.js";
import { classText, countsClasses, groupsOf, overridesText, trimText, utilitiesText } from "./report.js";
import type { ThemeFacts } from "./report.js";
import { runWatch } from "./watch.js";
import type { Sources, WatchDeps } from "./watch.js";

// The CLI's version and the core's package name (the module the token types augment, `<theme>.tokens.d.ts`) are the package's: `src/cli/` and `dist/cli/` are both two folders under the package.json. (core/version.ts is not reachable from cli/: the import-direction rule.)
// The CLI bundle (`dist/cli/bin.cjs`) and the source are two folders under it; the `./node` bundle (`dist/node.cjs`, which runs `main` for `build` and `watch`) is one: the first folder up that holds a package.json.
const PACKAGE_JSON = ((): string => {
  const here = dirname(fileURLToPath(import.meta.url));
  for (const up of [["..", ".."], [".."]]) {
    const file = join(here, ...up, "package.json");
    if (existsSync(file)) return file;
  }
  return join(here, "..", "..", "package.json");
})();
const VERSION = ((): string => {
  try {
    return (JSON.parse(readFileSync(PACKAGE_JSON, "utf8")) as { version: string }).version;
  } catch {
    return "unknown";
  }
})();
/** Core's own package name, read when the token types are written: a name that cannot be read is an error, never a guess (a file that augments the wrong module types nothing). */
function corePackageName(): string {
  const name = (readJson(PACKAGE_JSON) as { name?: unknown } | undefined)?.name;
  if (typeof name !== "string" || name === "") throw new Error(`cannot read the package name of the core from ${PACKAGE_JSON}: the token types name it`);
  return name;
}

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
  /** Called by every `build` run with the absolute folders its themes print to (the programmatic build of `./node` reads them; the envelope names only the first one written). */
  folders?: (dirs: string[]) => void;
  /** Test hooks of `check --fix`: the TypeScript loader (one that throws is a machine without `typescript`) and a way to change the edits before they apply. */
  /** Test hooks of `init`: the install command runner and the user agent. */
  init?: InitHooks;
  fix?: { loadTypescript?: () => Promise<typeof import("typescript")>; transform?: (edits: Planned[]) => Planned[]; maxRounds?: number };
  /**
   * What decides the form (`pretty.ts`). The pretty form (symbols, a block per message, one closing line) needs both stdout and stderr to be terminals (`isTTY`), or `FORCE_COLOR`;
   * anything else gets the line form, byte for byte what 0.2 always printed. `env` is what `NO_COLOR`, `FORCE_COLOR`, `TERM` and `COLUMNS` are read from (the bin passes the process's; absent: none),
   * `now` is the clock of a watch line. Tests pass their own, so no real terminal is needed.
   */
  isTTY?: boolean;
  columns?: number;
  env?: Record<string, string | undefined>;
  platform?: string;
  now?: () => Date;
}

const HELP = `refract ${VERSION}

usage: refract <command> [options]

commands:
  build        print the theme with the adapters of refract.config.* into ./refract/ (or the config's out)
  dev          rebuild on every change of the theme and run a command: refract dev -- <command>
  check        build every theme in memory, print the messages and the project findings; write nothing
  init         detect the project, install the core and the CSS adapter, write the theme and a config and run the first build (--dry-run, --starter, --force, --theme-format, --config-format, --adapter <names>); in a monorepo --theme <folder> and --app <folder> (repeatable)
  import       write the raw theme an installed importer reads from a file (refract import refract/dtcg/theme.resolver.json): theme.json, or --format ts; --out <path>, --with <kind>, --force
  export       refract export dtcg: build the project's dtcg adapter instance (refract build --only dtcg), into <out>/dtcg/
  other commands come from installed packages that declare them (for example @refractkit/tools: audit)

options for build and check:
  --json       one JSON envelope on stdout
  --strict     warnings about unbuilt features become errors
  --only <n>   build only the named themes or adapter instances (comma separated)
  --watch      rebuild on every change of the theme (dev always does)
  --check      write nothing; exit 1 when the output on disk differs from what a build would write
  --brotli     show the Brotli size of the CSS too (quality 11; slow for a large theme)
  --soft       (build only) a missing theme or a build with errors prints its messages as warnings and exits 0; for the prepare script
  --fix        (check only) apply the mechanical fixes the messages carry to the theme files, then check; a suggestion is never applied
  --dry-run    (with --fix) print the changes and write nothing
  --list       (check only) after the check, list what the theme defines: modes, seeds, every token with its value per mode, the colours mapped into sRGB, the variable names an app may read (variables); --list=trimmed names the tokens a "used" build left out; --list=breakpoints and --list=containers give their widths; --list=strategies compares the CSS and class string sizes of composed and atomic; --list=utilities sums up the utility classes by family and property (--list=utilities p- names those that start so); --list=tokens,mapped picks sections; an optional path prefix limits the tokens: refract check --list colors.accent
  --help       this text
  --version    the version

run it in the project folder: the one with refract.config.* (optional) and theme.ts, theme.js or theme.json
`;

const OPT_JSON = "  --json       one JSON envelope on stdout\n";
/** `refract <command> --help`: the command's own flags (import and export have theirs beside their code). */
const COMMAND_HELP: Readonly<Record<string, string>> = {
  build: `usage: refract build [options]

Builds every theme with the adapters of refract.config.* and writes ./refract/ (or the config's out).
${OPT_JSON}  --only <n>   build only the named themes or adapter instances (comma separated)
  --watch      rebuild on every change of the theme
  --check      write nothing; exit 1 when the output on disk differs from what a build would write
  --brotli     show the Brotli size of the CSS too (quality 11; slow for a large theme)
  --soft       a missing theme or a build with errors prints its messages as warnings and exits 0; for the prepare script
  --strict     warnings about unbuilt features become errors
`,
  check: `usage: refract check [options]

Builds every theme in memory, prints the messages and the project findings, and writes nothing.
${OPT_JSON}  --only <n>   check only the named themes or adapter instances (comma separated)
  --strict     warnings about unbuilt features become errors
  --brotli     show the Brotli size of the CSS too (quality 11; slow for a large theme)
  --fix        apply the mechanical fixes the messages carry to the theme files, then check; a suggestion is never applied
  --dry-run    (with --fix) print the changes and write nothing
  --list       after the check, list what the theme defines: --list=tokens,mapped,variables,breakpoints,containers,trimmed,utilities,strategies pick sections (strategies builds once more, under the other strategy); a path prefix limits the tokens: refract check --list colors.accent
`,
  dev: `usage: refract dev [options] [-- <command>]

Rebuilds on every change of the theme and runs the command after the --: refract dev -- vite
${OPT_JSON}  --only <n>   build only the named themes or adapter instances (comma separated)
  --strict     warnings about unbuilt features become errors
`,
  init: `usage: refract init [options]

Detects the project, installs the core and the CSS adapter, writes the theme and refract.config.*, wires the app (one package.json script per job) and runs the first build.
  --dry-run                     print the changes and write nothing
  --starter                     start from the starter theme package (a ts or js theme, or json with "extends"); its component partials are TypeScript files whatever the theme format
  --force                       repair or replace what init wrote before
  --theme-format <ts|js|json>   the theme file: theme.ts (default), theme.js or theme.json
  --config-format <ts|js|json>  the config file: refract.config.ts (default), .js or .json
  --adapter <names>             the adapters to install and list in the config: css (default), scss, styled-components, json, dtcg; repeat the flag or separate with commas
  --yes                         accepted and ignored (init never prompts)
  --theme [folder]              monorepo: wire the theme package (default packages/ui)
  --app <folder>                monorepo: wire an app (repeatable)
  --json                        one JSON envelope on stdout

examples:
  refract init --theme-format json --adapter css,dtcg
  refract init --starter
`,
};

const msg = (code: "cli.usage" | "cli.internal" | "cli.not-yet", problem: string, fix: string, level: Message["level"] = "error"): Message => ({ code, level, path: "", problem, fix });
const counts = (ms: readonly Message[]): { error: number; warning: number; note: number } => ({
  error: ms.filter((m) => m.level === "error").length,
  warning: ms.filter((m) => m.level === "warning").length,
  note: ms.filter((m) => m.level === "note").length,
});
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
  /** Only files the content scan read changed (see `RunInfo.scanOnly`). */
  scanOnly?: boolean;
}
interface Run {
  json: boolean;
  command: string;
  out: MainOptions;
  /** Set when the run prints the pretty form (a terminal, or `FORCE_COLOR`) and not `--json`; absent: the line form. */
  style?: Style;
  watch?: WatchRun;
  /** A watch's memory across runs: whether the last run failed, the notes last listed, the last CSS size per instance, and the first run's header. */
  seen?: { failed: boolean; notes: string; css: Record<string, number>; trim?: string };
  /** The trimmed-tokens lines of the run being finished (a watch prints them when they change). */
  trim?: string[];
  /** `build --soft`: a run that would exit 1 prints its errors as warnings and exits 0 (the `prepare` script's form). */
  soft?: boolean;
}
/** The text form of the summary: one line per padded mode. */
function paddingLines(summary: BuildSummary, prefix = ""): string[] {
  return Object.entries(summary.modes)
    .filter(([, m]) => m.padded)
    .map(([name, m]) => {
      const shown = m.nonColourTokens.slice(0, 5).join(", ") + (m.nonColourTokens.length > 5 ? `, and ${m.nonColourTokens.length - 5} more` : "");
      const because = m.why === "pad" ? "pad: true" : `non-colour tokens: ${shown}`;
      return `${prefix}${name}: padded (${because}) — speeds up WebKit mode flips`;
    });
}

/** The text form of the live trees: one line per theme that has any, each tree by its seed and size. */
function liveLines(summary: BuildSummary, prefix = ""): string[] {
  if (summary.live.length === 0) return [];
  return [`${prefix}live: ${summary.live.map((t) => `${t.seed} (${plural(t.tokens, "token")})`).join(", ")}: printed over the seed's variable, re-resolved by the browser`];
}

/** The text form of the brand-mode brands: one line per brand (the tokens it changes), then the rebuild note once. */
function brandLines(summary: BuildSummary, prefix = ""): string[] {
  if (summary.brands.length === 0) return [];
  return [...summary.brands.map((b) => `${prefix}brand ${b.name}: changes ${plural(b.tokens.length, "token")}`), ...(summary.brandRebuildsMain === true ? [`${prefix}a brand change rebuilds the main sheet: every brand's values are folded into it; use islands where each brand needs its own file`] : [])];
}

/** The text form of the islands: one line each (its depth and tokens), then one line on the deepest depth, which sets every file's layer statement. What an island does not extend stays data for the lint. */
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

/** The text form of the floor: `floor (Refract's output): Chrome 111, Safari 16.4 (range media), Firefox 113` (user `css` text is not scanned); a browser's line names the feature only when it is not the base. */
function floorLines(summary: BuildSummary, prefix = ""): string[] {
  const f = summary.floor;
  if (f === undefined) return [];
  const one = (name: string, b: "chrome" | "safari" | "firefox"): string => `${name} ${f[b]}${f.by[b] === "base" ? "" : ` (${f.by[b]})`}`;
  return [`${prefix}floor (Refract's output): ${one("Chrome", "chrome")}, ${one("Safari", "safari")}, ${one("Firefox", "firefox")}`];
}

/** The text form of each CSS instance's main sheet: `css: 26.1 kB, 3.3 kB gzip, 45 rules` (`--brotli` adds its size after gzip). */
const cssLine = (c: CssSummary): string => `${c.instance}: ${kB(c.raw)}${c.gzip !== undefined ? `, ${kB(c.gzip)} gzip` : ""}${c.brotli !== undefined ? `, ${kB(c.brotli)} brotli` : ""}, ${plural(c.rules, "rule")}`;
/** The text form of the class strings under `strategy: "atomic"`: `shared classes: 195 (80 on two or more parts), 4 per part (median), 19 at most (button.root)`. */
const classLines = ({ classStrings: s }: BuildSummary, prefix: string): string[] => (s === undefined || s.parts === 0 ? [] : [`${prefix}shared classes: ${s.atoms} (${s.reused} on two or more parts), ${s.perPart.median} per part (median), ${s.perPart.max} at most (${s.most[0]!.part})`]);
function cssLines(summary: BuildSummary, prefix = ""): string[] {
  return [...(summary.css ?? []).flatMap((c) => [`${prefix}${cssLine(c)}`, ...(c.utilities === undefined ? [] : [`${prefix}${c.instance} utilities: ${utilitiesText(c.utilities)}`])]), ...classLines(summary, prefix)];
}

/** The text form of the utility classes and the tokens left out: `tokens: 11 of 17 printed (6 unread; content scan: git, 83 files; …)`, one line per instance that left some out (the instance is named when it is not `css`). */
function trimLines(summary: BuildSummary, prefix = "", scanNote = ""): string[] {
  return [...(summary.classes ?? []).filter(countsClasses).map((c) => `${prefix}${classText(c)}`), ...(summary.trimmed ?? []).filter((t) => t.tokens.length > 0).map((t) => `${prefix}${trimText(t, scanNote)}`)];
}

/** Prints the end of a run: the envelope under --json, else the messages (stderr, always) then the summary and the counts line (stdout). Returns the exit code. */
function finish(r: Run, code: number, messages: Message[], result?: unknown, summary?: string, view?: Report): number {
  messages = nameConfigFile(r.out.cwd, messages);
  let softened = 0;
  if (r.soft === true && code === 1) {
    softened = messages.filter((m) => m.level === "error").length;
    messages = messages.map((m) => (m.level === "error" ? { ...m, level: "warning" } : m));
    code = 0;
  }
  const c = counts(messages);
  const w = r.watch;
  // a run that only a scanned text file (a log, a note) started, and that changes nothing, says nothing: what it would print is written to that file again
  if (w?.scanOnly === true && code === 0 && Object.keys(w.byOutput).length === 0 && messages.every((m) => m.level === "note")) return code;
  if (r.json) {
    const envelope = { refract: VERSION, command: r.command, ...(w !== undefined && { seq: w.seq, trigger: w.trigger }), ok: code === 0, counts: c, messages: messages.filter((m) => !m.code.startsWith("project.")), findings: messages.filter((m) => m.code.startsWith("project.")), ...(result !== undefined && code <= 1 && { result }) };
    r.out.stdout.write(`${JSON.stringify(envelope)}\n`);
    return code;
  }
  if (r.style !== undefined) return finishPretty(r, r.style, code, messages, summary, view, softened);
  if (w !== undefined) return watchLines(r, w, code, messages);
  // the note about having no config file is data for a tool (kept in --json), not a line a person needs
  for (const m of messages) if (m.code !== "config.no-config") r.out.stderr.write(`${formatMessage(m)}\n`);
  if (summary !== undefined) r.out.stdout.write(`${summary}\n`);
  if (code <= 1) r.out.stdout.write(`${countsLine(c)}\n`);
  return code;
}

/** The pretty form: the messages and the summary as `pretty.ts` lays them out. A diagnostics chunk goes to stderr, the rest to stdout, in order. */
const NO_CONFIG = "(no config file: defaults)";
function finishPretty(r: Run, s: Style, code: number, messages: Message[], summary: string | undefined, view: Report | undefined, softened: number): number {
  // the note about having no config file is data for a tool (kept in --json), not a line a person needs: it is a fact of the header
  const shown = messages.filter((m) => m.code !== "config.no-config");
  const w = r.watch;
  if (w !== undefined) return watchPretty(r, s, w, code, shown, view, messages.length > shown.length);
  const chunks: Chunk[] = view === undefined ? renderMessages(s, shown, code, summary) : renderReport(s, { ...view, ...(messages.length > shown.length && { headNote: NO_CONFIG }), ...(softened > 0 && { soft: softened }) }, shown, code);
  for (const c of chunks) (c.to === "err" ? r.out.stderr : r.out.stdout).write(c.text);
  return code;
}

/** The pretty form of a watch run: one `[refract]` line (the tag stays: `refract dev` shares a terminal with the child, and `scripts/types-refresh.mjs` reads it), then the blocks of what needs a person. */
function watchPretty(r: Run, s: Style, w: WatchRun, code: number, shown: Message[], view: Report | undefined, noConfig: boolean): number {
  const seen = (r.seen ??= { failed: false, notes: "", css: {} });
  const counts = countMessages(shown);
  const first = w.trigger[0] === "start";
  const failed = code > 1 || counts.error > 0;
  const files = Object.values(w.byOutput).reduce((n, x) => n + x, 0);
  const outputs = Object.entries(w.byOutput).map(([name, n]) => `${name} ${fileCount(n)}`);
  // the size change of each CSS sheet since the last run that built it (kept per instance); nothing when it is new or the same
  const deltas: string[] = [];
  for (const [name, bytes] of Object.entries(view?.cssBytes ?? {})) {
    const before = seen.css[name];
    if (before !== undefined && before !== bytes) deltas.push(`${name} size ${bytes > before ? "+" : "-"}${Math.abs(bytes - before) < 50 ? `${Math.abs(bytes - before)} B` : kB(Math.abs(bytes - before))}`);
    seen.css[name] = bytes;
  }
  const notes = shown.filter((m) => m.level === "note").map((m) => `${m.code}|${m.path}|${m.file ?? ""}|${m.theme ?? ""}`).join("\n");
  // the note set is kept from runs that built: a failed run has no notes, and the run that fixes it must not list them again
  const trim = failed ? seen.trim ?? "" : (r.trim ?? []).join("\n");
  const trimmed = trim !== "" && same(trim) !== seen.trim ? trim.split("\n") : [];
  seen.trim = same(trim);
  const listNotes = !failed && counts.note > 0 && notes !== seen.notes;
  if (!failed) seen.notes = notes;
  const event: WatchEvent = {
    time: (r.out.now ?? (() => new Date()))(),
    what: first ? "built" : `${w.trigger[0] ?? ""}${w.trigger.length > 1 ? ` (+${w.trigger.length - 1} more)` : ""} changed`,
    first,
    ms: Math.round(performance.now() - w.t0),
    ...(first && files > 0 && { wrote: `wrote ${fileCount(files)}` }),
    outputs: first ? "" : failed ? "" : [...(outputs.length > 0 ? [outputs.join(" · ")] : ["no changes"]), ...deltas].join(" · "),
    failed,
    fixed: seen.failed && !failed,
    kept: failed && (code > 1 || w.seq > 1),
    counts,
    messages: shown,
    listNotes,
    trimmed,
    multiTheme: view?.multiTheme === true,
  };
  seen.failed = failed;
  const chunks: Chunk[] = [];
  if (first) chunks.push(...renderWatchStart(s, r.command === "dev" ? "dev" : "build --watch", VERSION, view?.headline ?? "", noConfig ? NO_CONFIG : undefined));
  chunks.push(...renderWatchEvent(s, event));
  for (const c of chunks) (c.to === "err" ? r.out.stderr : r.out.stdout).write(c.text);
  return code;
}

/** A line of the classes or the tokens left out without the scan's file count (it moves with the output folder): what a watch compares to say it again only when the tokens change. */
const same = (trim: string): string => trim.replace(/content scan: [^;]*; | in \d+ files?\)$/gm, "");
const fileCount = (n: number): string => `${n} file${n === 1 ? "" : "s"}`;
/** The text of a watch run: one `[refract]` line with the trigger, the files written per output and the time; then, for a theme with errors, its count and the messages. */
function watchLines(r: Run, w: WatchRun, code: number, messages: Message[]): number {
  const ms = Math.round(performance.now() - w.t0);
  const first = w.trigger[0] ?? "";
  const what = first === "start" ? "built" : `${first}${w.trigger.length > 1 ? ` (+${w.trigger.length - 1} more)` : ""} changed`;
  const outputs = Object.entries(w.byOutput).map(([name, n]) => `${name}: ${fileCount(n)}`);
  const result = code > 1 ? "not built, kept the last output" : outputs.length > 0 ? outputs.join(", ") : "no changes";
  r.out.stdout.write(`[refract] ${what} → ${result} (${ms} ms)\n`);
  // the tokens a `tokens: "used"` build left out: said on the first run and again when they change
  const seen = (r.seen ??= { failed: false, notes: "", css: {} });
  const trim = code > 1 ? seen.trim ?? "" : (r.trim ?? []).join("\n");
  if (trim !== "" && same(trim) !== seen.trim) for (const l of trim.split("\n")) r.out.stdout.write(`[refract] ${l}\n`);
  seen.trim = same(trim);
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
  brotli: boolean;
  soft: boolean;
  fix: boolean;
  dryRun: boolean;
  /** `check --list`, and its optional path prefix. */
  list: boolean;
  /** The sections `--list=a,b` picks; all of them for a bare `--list`. */
  sections: Section[];
  prefix?: string;
}
/** The flags of `build`; the first one it does not know is a usage error. */
function buildFlags(args: readonly string[]): BuildFlags | string {
  const f: BuildFlags = { json: false, strict: false, only: [], watch: false, check: false, brotli: false, soft: false, fix: false, dryRun: false, list: false, sections: [...DEFAULT_SECTIONS] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--json") f.json = true;
    else if (a === "--strict") f.strict = true;
    else if (a === "--watch") f.watch = true;
    else if (a === "--check") f.check = true;
    else if (a === "--brotli") f.brotli = true;
    else if (a === "--soft") f.soft = true;
    else if (a === "--fix") f.fix = true;
    else if (a === "--dry-run") f.dryRun = true;
    else if (a === "--list") f.list = true;
    else if (a.startsWith("--list=")) {
      f.list = true;
      // `--list=utilities=-m-`: a start of a class that begins with a dash can't stand as an argument of its own
      const picked = a
        .slice("--list=".length)
        .split(",")
        .filter((n) => n !== "")
        .map((n) => (n.startsWith("utilities=") ? ((f.prefix ??= n.slice("utilities=".length)), "utilities") : n));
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


/** The `package.json` of a folder, when it has one that is an object. */
const readJson = (file: string): Record<string, unknown> | undefined => {
  try {
    const v: unknown = JSON.parse(readFileSync(file, "utf8"));
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
};
/** A build that names instances (`--only`, `export dtcg`) sizes the CSS of those instances only, so a `size` it wrote would differ from a full build's: it keeps the `size` the folder's `diagnostics.json` holds, whole (none when the file has none), so the next `build --check` sees the same bytes. With no file in the folder yet, its own stays. */
function keepSize(dir: string, files: Record<string, string | Uint8Array>): void {
  const text = files["diagnostics.json"];
  if (typeof text !== "string") return;
  const disk = readJson(join(dir, "diagnostics.json"));
  if (disk === undefined) return;
  const { size: _own, ...doc } = JSON.parse(text) as Record<string, unknown>;
  files["diagnostics.json"] = `${JSON.stringify({ ...doc, ...(disk["size"] !== undefined && { size: disk["size"] }) }, null, 2)}\n`;
}
/** The file a build keeps in its folder: the paths it wrote, one a line. */
const LEDGER = ".refract-files";
/** The file that lists the token types files a build wrote in the config's folder, one path a line, relative to that folder. It is a cache (`node_modules/.cache/refract/`), not part of the output folder: nothing is committed or compared, and a project with no `node_modules` has no orphan clean-up. */
const typesLedger = (dir: string): string | undefined => (existsSync(join(dir, "node_modules")) ? join(dir, "node_modules", ".cache", "refract", "token-types") : undefined);
/** Removes a token types file the types ledger names: only a file this build writes (the name and the first line say so), never one outside the config's folder. */
const removeTypes = (dir: string, rel: string): void => {
  if (isAbsolute(rel) || rel.split("/").some((x) => x === "..") || !rel.endsWith(".tokens.d.ts")) return;
  try {
    if (!readFileSync(resolve(dir, rel), "utf8").startsWith("// Generated by `refract build`")) return;
  } catch {
    return;
  }
  removeFile(dir, rel);
};
/** The `package.json` the build adds beside its `.js` files is the build's own only when the ledger lists it: one that is already there and is not listed is the project's, and is left as it is. */
function keepOwnPackageJson(cwd: string, dir: string, theme: ResolvedTheme, files: Record<string, string | Uint8Array>, ledger: ReadonlySet<string>, messages: Message[]): void {
  if (theme.packageDir !== undefined || files["package.json"] === undefined || ledger.has("package.json")) return;
  const file = join(dir, "package.json");
  if (!existsSync(file)) return;
  delete files["package.json"];
  let own: { type?: unknown; sideEffects?: unknown } = {};
  try {
    own = JSON.parse(readFileSync(file, "utf8")) as typeof own;
  } catch {
    // not JSON: left as it is too
  }
  const note = (key: string, value: string, why: string): number =>
    messages.push({ code: "build.package-json-kept", level: "note", path: "", problem: `${relative(cwd, file).split(sep).join("/") || "package.json"} is yours and says no "${key}", so ${why}`, fix: `add "${key}": ${value} to it, or write out: a folder of its own` });
  if (own?.type !== "module") note("type", '"module"', "Node may warn when it loads the .js files here");
  if (own?.sideEffects === undefined) note("sideEffects", '["**/*.css", "**/*.scss"]', "a bundler may keep the modules a page doesn't use");
}
const readLedger = (dir: string): Set<string> => {
  try {
    // only paths inside the folder: a ledger someone edited never reaches a file outside it
    return new Set(readFileSync(join(dir, LEDGER), "utf8").split("\n").map((p) => p.replace(/\r$/, "")).filter((p) => p !== "" && p !== LEDGER && !isAbsolute(p) && !p.split("/").some((x) => x === ".." || x === "." || x === "")));
  } catch {
    return new Set();
  }
};
/**
 * The ledger's files that the instances `--only` names wrote before and do not write now: those in a folder of theirs (the subpath, else the folders of what they print), not in the folder of
 * an instance left out. An instance that printed nothing (it failed) keeps its files.
 */
function ownStale(before: ReadonlySet<string>, rc: ResolvedConfig, result: BuildResult, names: readonly string[]): Set<string> {
  const mine: string[] = [];
  const written = new Set<string>();
  for (const a of rc.adapters) {
    const printed = names.includes(a.name) ? result.outputs[a.name] : undefined;
    if (printed === undefined) continue;
    for (const p of Object.keys(printed)) {
      const path = a.subpath === "" ? p : `${a.subpath}/${p}`;
      written.add(path);
      if (path.includes("/")) mine.push(a.subpath === "" ? path.slice(0, path.lastIndexOf("/") + 1) : `${a.subpath}/`);
    }
  }
  const others = rc.adapters.filter((a) => !names.includes(a.name) && a.subpath !== "").map((a) => `${a.subpath}/`);
  return new Set([...before].filter((p) => !written.has(p) && mine.some((d) => p.startsWith(d)) && !others.some((d) => p.startsWith(d))));
}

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

/** A token types file a build is to write: where, what, the theme file it types and the theme entry it belongs to. */
interface TypeTarget {
  file: string;
  text: string;
  source: string;
  entry: string;
}
/**
 * The token types a build writes for one theme: `<theme>.tokens.d.ts` beside each theme file of the theme, its islands' files included, each listing its model's whole merged path set (D17).
 * A build writes the files of the themes inside the config's folder (`root`): a theme reached outside it (`../../packages/ui/theme.ts`) is typed by its own package's build. A watch run (`--watch`,
 * `dev`) widens `root` to the workspace, so the shared theme being edited is typed where it is edited. Never under a `node_modules` folder; an object given in the config has no file. A mode brand's file is
 * not typed here (it has no model of its own).
 */
function tokenTypeTargets(cwd: string, root: string, rc: ResolvedConfig, theme: ResolvedTheme, result: BuildResult): TypeTarget[] {
  const out: TypeTarget[] = [];
  const entries = [{ entry: theme, model: result.model }, ...rc.themes.filter((x) => x.kind === "island" && x.builtBy === theme.name).map((entry) => ({ entry, model: result.model?.scopes?.find((s) => s.name === entry.name)?.model }))];
  for (const { entry, model } of entries) {
    if (typeof entry.theme !== "string" || model === undefined) continue;
    const file = themeFile(cwd, entry.theme);
    if (file === undefined) continue;
    const inside = relative(root, file);
    if (inside.startsWith("..") || isAbsolute(inside) || inside.split(sep).includes("node_modules")) continue;
    const paths = model.tokens.map((t) => t.path);
    out.push({ file: join(dirname(file), tokenTypesName(basename(file))), text: tokenTypes({ packageName: corePackageName(), source: basename(file), paths, strictTokens: rc.strictTokens }), source: file, entry: entry.name });
  }
  return out;
}

/** The summary of one theme in `--json`: the core summary, the theme's name, and the include files that were read (in merge order). */
export interface ThemeSummary extends BuildSummary {
  theme: string;
  includes?: string[];
}

/**
 * Writes an instance's file under `dir`, atomically (a temporary file in the same folder, then a rename) and only when the content differs from what is there: a rewrite of the same
 * content touches nothing, so a dev server watching the folder sees no change ("Writes"). A path that would leave the folder is refused (the build already normalises them).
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

/** What one build run does differently under `build --watch` and `dev` ("The watch loop"). */
interface BuildContext {
  /** The `readable` default of the CSS-family instances: true in watch and dev, false in `refract build`. */
  readable?: boolean;
  /** An invalid theme keeps the last output: a run with any error writes and removes nothing. */
  keepOnError?: boolean;
  /** Collects the files and folders the run reads, for the watcher. */
  sources?: Sources;
  /** The first run of a watch removes the temporary files a build that died left in the output folders. */
  sweep?: boolean;
  /** `export`: with `--only`, the files its instances wrote before and no longer write are removed (with `--check`, they are extra). */
  prune?: boolean;
  /** `build --check`: compare what the build would write with the disk; write and remove nothing. */
  check?: boolean;
  /** `refract check`: the project findings instead of the freshness comparison; write and remove nothing (with `check`). */
  project?: boolean;
  /** `check --fix`'s inner builds: no files written or compared and no project findings; the envelope carries the messages. */
  dry?: boolean;
  /** `check --fix`'s report: its messages join the run's, its result keys and lines are printed with the summary. */
  fix?: FixReport;
  /** `loadProject` (`./node`): called with each theme the run built, with its result and the project's prefix. Used with `dry`. */
  config?: RefractConfig;
  /** The messages the config's own load gave, when `config` was loaded by the caller (`export`). */
  initial?: Message[];
  capture?: (theme: ResolvedTheme, result: BuildResult, prefix: string) => void;
}

async function runBuild(r: Run, args: readonly string[], o: MainOptions, preloaded?: LoadedConfig, prune?: boolean): Promise<number> {
  const flags = buildFlags(args);
  if (typeof flags === "string") return finish(r, 2, [msg("cli.usage", flags, "run refract --help for the options")]);
  r.json = flags.json;
  if (flags.list || flags.prefix !== undefined) return finish(r, 2, [msg("cli.usage", flags.list ? "build takes no --list" : `unexpected argument ${flags.prefix}`, "run refract check --list to see what the theme defines")]);
  if (flags.dryRun) return finish(r, 2, [msg("cli.usage", "build takes no --dry-run", "run refract check --fix --dry-run to see the fixes without writing them")]);
  if (flags.fix) return finish(r, 2, [msg("cli.usage", "build takes no --fix", "run refract check --fix to apply the fixes the messages carry")]);
  if (flags.check && flags.watch) return finish(r, 2, [msg("cli.usage", "build takes no --watch with --check: a check is one comparison", "run refract build --check, or refract build --watch")]);
  if (flags.soft && (flags.watch || flags.check)) return finish(r, 2, [msg("cli.usage", `build takes no --soft with ${flags.watch ? "--watch" : "--check"}: --soft is for scripts that must not fail`, "run refract build --soft alone")]);
  if (flags.brotli && flags.watch) return finish(r, 2, [msg("cli.usage", "build takes no --brotli with --watch: it would slow every rebuild", "run refract build --brotli once")]);
  if (flags.soft) r.soft = true;
  if (flags.watch) return runWatch(watchDeps(r, flags), o, undefined);
  // soft: a theme with errors writes nothing (the last output stays), as a watch run does
  return buildOnce(r, flags, { ...(flags.check ? { check: true } : flags.soft ? { keepOnError: true } : {}), ...(preloaded?.config !== undefined && { config: preloaded.config, initial: preloaded.messages }), ...(prune === true && { prune }) });
}

/** `refract check [--json] [--strict] [--only <n>]`: the build in memory, its messages and summary, and the project findings. */
async function runCheck(r: Run, args: readonly string[]): Promise<number> {
  const flags = buildFlags(args);
  if (typeof flags === "string") return finish(r, 2, [msg("cli.usage", flags, "run refract --help for the options")]);
  r.json = flags.json;
  if (flags.soft) return finish(r, 2, [msg("cli.usage", "check takes no --soft", "--soft belongs to refract build")]);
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
/** `check --fix` (`fix.ts`): builds in memory with edited texts until the fixes converge, then writes the files that changed. The run that follows prints what is left. */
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
      r.watch = { seq: info.seq, trigger: info.trigger.map((t) => (isAbsolute(t) ? relative(cwd, t).split(sep).join("/") : t)), t0: performance.now(), byOutput: {}, errors: {}, ...(info.scanOnly === true && { scanOnly: true }) };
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
      const n = [...sources.files].filter((f) => sources.hashes.get(f) !== null).length;
      if (flags.json) return;
      if (r.style !== undefined) for (const c of renderWatching(r.style, n)) r.out.stdout.write(c.text);
      else r.out.stdout.write(`[refract] watching ${sources.main ?? "the theme"} (${n} files)\n`);
    },
    stdout: r.out.stdout,
    stderr: r.out.stderr,
  };
}

async function buildOnce(r: Run, flags: BuildFlags, ctx: BuildContext = {}): Promise<number> {
  const t0 = performance.now();
  const sources = ctx.sources;
  const cwd = r.out.cwd;
  // a watch run writes the token types as soon as a theme's model is final, before its CSS prints and is sized: the types depend only on the model, and the save-to-types time is R-CORE-8's (step 202). Only
  // while the run has no error so far and the file is the theme's alone; a run that ends with an error in it still keeps the last output the way it did (the later pass below writes nothing then, and this
  // one wrote only what a clean model had).
  const early: { path: string; bytes: number }[] = [];
  const onModel: LoadOptions["onModel"] = r.watch === undefined || ctx.check === true || ctx.project === true || ctx.dry === true ? undefined : (e) => {
    if (e.messages.some((m) => m.level === "error")) return;
    const targets = tokenTypeTargets(cwd, workspaceRoot(e.dir), e.rc, e.theme, { model: e.model } as BuildResult);
    for (const t of targets) {
      const shared = e.rc.themes.some((x) => x !== e.theme && x.builtBy !== e.theme.name && x.name !== e.theme.name && typeof x.theme === "string" && join(dirname(themeFile(cwd, x.theme) ?? ""), tokenTypesName(basename(x.theme))) === t.file);
      if (shared) continue;
      try {
        const w = write(dirname(t.file), basename(t.file), t.text);
        sources?.ignore(t.file);
        sources?.rebase(t.file);
        if (w.changed) {
          early.push({ path: relative(cwd, t.file).split(sep).join("/"), bytes: w.bytes });
          if (r.watch !== undefined) r.watch.byOutput["types"] = (r.watch.byOutput["types"] ?? 0) + 1;
        }
      } catch {
        // the pass after the build writes it again and reports a failure
      }
    }
  };
  const project = await loadThemes(cwd, { ...(ctx.project === true && { appCss: true }), ...(onModel !== undefined && { onModel }), strict: flags.strict, ...(flags.brotli && { brotli: true }), ...(ctx.project === true && flags.list && flags.sections.includes("strategies") && { otherStrategy: true }), only: flags.only, ...(ctx.readable !== undefined && { readable: ctx.readable }), ...(sources !== undefined && { sources }), ...(r.watch !== undefined && { trigger: r.watch.trigger }), ...(ctx.config !== undefined && { config: ctx.config }), ...((ctx.fix !== undefined || ctx.initial !== undefined) && { initial: ctx.fix?.messages ?? ctx.initial }) });
  // soft: a missing theme or a config that does not load is a warning too (the code 2 becomes 1, which soft turns into 0)
  if ("stop" in project) return finish(r, r.soft === true ? 1 : project.stop.code, project.stop.messages);
  const { messages, seen, rc, only, built, results, summaries, packageJson, contentLine, scanNote, declarations, dir: configDir } = project;
  const empty = rc.adapters.length === 0;

  // the files: the package writer places them (core's modules and the derivations module at the folder root, each instance's files under its folder, `raw.js`, and `package.json` under `link` or `package`);
  // whatever the instances printed is written, even when another instance failed (ADR 0006 decision 2). A build that stopped has no layout and writes nothing: the last good output stays.
  // A ledger (`.refract-files`) lists what a build wrote, so the next one removes only its own stale files (Q990).
  const files: { path: string; bytes: number }[] = [];
  /** The token types this run wrote (`<theme>.tokens.d.ts` beside a theme file), apart from the output folder's files. */
  const types: { path: string; bytes: number }[] = [...early];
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
  /** Every file each theme's folder would hold, by theme name: the pretty form's rows count them by output. */
  const placedBy = new Map<string, string[]>();
  let scanned = 0;
  if (ctx.project === true) {
    // the project findings (step 193a): per theme folder, from the files the build would write; a theme whose build stopped has none, so only the findings that need paths
    for (const t of built) {
      // `adapters: []` prints nothing: there is no folder to find (Q1099)
      if (rc.adapters.length === 0) continue;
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
        if (partial) keepSize(dir, files);
        keepOwnPackageJson(cwd, dir, t, files, before, messages);
      }
      placedBy.set(t.name, Object.keys(files));
      const manifest = files["manifest.json"];
      if (manifest !== undefined) manifests.push(manifest);
      const names = [t.package, t.alias, packageJson?.name].filter((n): n is string => n !== undefined);
      for (const m of [...checkProject({ cwd, dir, files }), ...(manifest === undefined ? [] : peerCopies(cwd, dir, manifestPeers(manifest), peerStarts(cwd, names)))]) addFinding(m);
      checked.push({ out: relative(cwd, dir).split(sep).join("/") || ".", files: result?.layout === undefined ? undefined : Object.keys(files).length });
    }
  }
  // the token types (ADR 0002 decision 2, step 199) are gated on the model, not on what an adapter printed: a good model with an adapter that failed or is not installed still types `ref()`.
  // A watch run (`--watch`, `dev`) widens the project to its workspace (Q1104); `refract build` writes the themes inside the config's folder only.
  const typed: TypeTarget[] = [];
  let collided = false;
  if (ctx.project !== true && ctx.dry !== true) {
    const root = r.watch !== undefined ? workspaceRoot(configDir) : configDir;
    const all: TypeTarget[] = [];
    for (const { theme, result } of results) {
      if (result.model === undefined || (ctx.keepOnError === true && (unowned > 0 || (errorsBy[theme.name] ?? 0) > 0))) continue;
      all.push(...tokenTypeTargets(cwd, root, rc, theme, result));
    }
    const byFile = new Map<string, TypeTarget[]>();
    for (const t of all) byFile.set(t.file, [...(byFile.get(t.file) ?? []), t]);
    for (const [file, list] of byFile) {
      const first = list[0]!;
      const other = list.find((x) => x.source !== first.source || x.text !== first.text);
      if (other === undefined) typed.push(first);
      else {
        collided = true;
        const shown = relative(cwd, file).split(sep).join("/");
        messages.push({ code: "config.shared-output", level: "error", path: "themes", problem: `the theme files ${relative(cwd, first.source).split(sep).join("/")} (${first.entry}) and ${relative(cwd, other.source).split(sep).join("/")} (${other.entry}) both write the token types ${shown}`, fix: "give the theme files different names: one types file is written per theme file", file: shown });
      }
    }
    for (const t of typed) {
      sources?.ignore(t.file);
      const shown = relative(cwd, t.file).split(sep).join("/");
      if (ctx.check === true) {
        // like any output: but a types file git ignores is not committed output (init ignores them), and with no output folder the missing folder is the finding
        if (!rc.themes.some((x) => x.out !== undefined && existsSync(resolve(cwd, x.out))) || gitIgnored(cwd, [shown])?.length === 1) continue;
        let disk: string | undefined;
        try {
          disk = readFileSync(t.file, "utf8");
        } catch {
          // not there
        }
        if (disk === t.text) continue;
        const name = basename(t.file);
        stale.push({ folder: relative(cwd, dirname(t.file)).split(sep).join("/") || ".", changed: disk === undefined ? [] : [name], missing: disk === undefined ? [name] : [], extra: [] });
        messages.push({ code: "project.stale", level: "error", path: "types", problem: `the token types ${shown} ${disk === undefined ? "are missing" : "differ"}`, fix: "run refract build", file: shown });
        continue;
      }
      try {
        const w = write(dirname(t.file), basename(t.file), t.text);
        // the content scan may have read the previous types file: what this run wrote is its baseline, so the write does not start a second, empty run (it doubled the latency of the next save)
        sources?.rebase(t.file);
        if (w.changed) {
          types.push({ path: shown, bytes: w.bytes });
          if (r.watch !== undefined) r.watch.byOutput["types"] = (r.watch.byOutput["types"] ?? 0) + 1;
        }
      } catch (e) {
        messages.push({ code: "cli.write-failed", level: "error", path: shown, problem: `could not write ${shown}: ${e instanceof Error ? e.message : String(e)}`, fix: "check the folder of the theme file is writable", file: shown });
      }
    }
  }
  for (const { theme, result } of ctx.project === true || ctx.dry === true ? [] : results) {
    // a watch run keeps the last output of a theme with an error (the first run writes what `refract build` would, ADR 0006 decision 2); the other themes still write
    // `adapters: []` has no layout (no instance prints): the model says the build did not stop
    if ((empty ? result.model === undefined : result.layout === undefined) || (ctx.keepOnError === true && (unowned > 0 || (errorsBy[theme.name] ?? 0) > 0))) continue;
    // `adapters: []` (Q1099, Q1101): the folder holds the declarations of `@refract-theme/…` only; with no css adapter to take them from, it is left as it is
    const declared = empty ? declarations.get(theme.name) : undefined;
    if (empty && declared === undefined) continue;
    const dir = resolve(cwd, theme.packageDir ?? theme.out!);
    const partial = only !== undefined && only.instances.length > 0;
    const ledger = readLedger(dir);
    const gone = ctx.prune === true && partial && declared === undefined ? ownStale(ledger, rc, result, only.instances) : new Set<string>();
    const before = new Set([...ledger].filter((p) => !gone.has(p)));
    const existing = theme.package === undefined || theme.linked ? undefined : readJson(join(dir, "package.json"));
    const placed = declared !== undefined ? { files: declared, messages: [] } : packageFiles(result, rc, theme, { ...(partial && { instances: only.instances, keep: before }), ...(existing !== undefined && { existing }) });
    messages.push(...placed.messages);
    if (partial && declared === undefined) keepSize(dir, placed.files);
    keepOwnPackageJson(cwd, dir, theme, placed.files, before, messages);
    placedBy.set(theme.name, Object.keys(placed.files));
    if (ctx.check === true) {
      const c = checkFolder({ cwd, dir, files: placed.files, ledger: before, partial, gone, strict: flags.strict, hasErrors: (errorsBy[theme.name] ?? 0) > 0 });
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
    for (const stale of gone) if (!(stale in placed.files)) removeFile(dir, stale);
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
  // the token types files this build wrote inside the config's folder are listed beside the output's ledger (paths relative to the config folder): a file whose theme is gone or renamed is removed. Only a whole,
  // clean build (every theme, no error, no `--only`) decides what is gone; a file outside the config's folder (a workspace theme, typed by a watch run) is never listed.
  const ledgerFile = typesLedger(configDir);
  if (ctx.project !== true && ctx.dry !== true && ctx.check !== true && ledgerFile !== undefined && !collided) {
    const clean = unowned === 0 && Object.keys(errorsBy).length === 0 && results.length === built.length && (only === undefined || (only.themes.length === 0 && only.instances.length === 0));
    if (clean) {
      const mine = typed.map((t) => relative(configDir, t.file).split(sep).join("/")).filter((p) => !p.startsWith("..") && !isAbsolute(p)).sort();
      let before: string[] = [];
      try {
        before = readFileSync(ledgerFile, "utf8").split("\n").map((p) => p.replace(/\r$/, "")).filter((p) => p !== "");
      } catch {
        // none yet
      }
      for (const old of before) if (!mine.includes(old)) removeTypes(configDir, old);
      try {
        if (mine.length > 0) write(dirname(ledgerFile), basename(ledgerFile), `${mine.join("\n")}\n`);
        else if (before.length > 0) unlinkSync(ledgerFile);
      } catch {
        // bookkeeping only
      }
    }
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
  // the pretty form's facts per theme (`report.ts`): the same summaries the line form prints, with the files each output produced
  const arrow = r.style !== undefined && !r.style.unicode ? "->" : "→";
  const facts: ThemeFacts[] = r.style === undefined ? [] : results.map(({ theme, result }) => {
    const x = summaries.find((y) => y.theme === theme.name);
    const byLabel: Record<string, string[]> = {};
    for (const p of placedBy.get(theme.name) ?? []) (byLabel[outputOf(theme, result, p)] ??= []).push(p);
    return {
      theme,
      ...(x !== undefined && { summary: x }),
      byLabel,
      types: typed.filter((t) => t.entry === theme.name).map((t) => basename(t.file)),
      extra: x === undefined ? { padded: [], live: [], brand: [], scope: [], } : { padded: paddingLines(x), live: liveLines(x), brand: brandLines(x), scope: scopeLines(x) },
    };
  });
  const shape = r.style === undefined ? undefined : groupsOf(rc, facts, arrow);
  const placedTotal = [...placedBy.values()].reduce((n, l) => n + l.length, 0);
  const cssBytes: Record<string, number> = {};
  for (const x of summaries) for (const c of x.css ?? []) cssBytes[summaries.length > 1 ? `${x.theme}/${c.instance}` : c.instance] = c.raw;
  const view = (more: Partial<Report> & Pick<Report, "command" | "done" | "failedTail">): Report | undefined =>
    shape === undefined ? undefined : { version: VERSION, headline: shape.headline, groups: shape.groups, multiTheme: shape.multiTheme, ms, cssBytes, ...more };
  const outs = wroteTo;
  const out = outs[0] ?? rc.out;
  // the programmatic build (`./node`): every folder a theme prints to, written this run or not (`out` above names only the first one written)
  r.out.folders?.([...new Set(built.flatMap((t) => (t.packageDir ?? t.out) === undefined ? [] : [resolve(cwd, (t.packageDir ?? t.out)!)]))]);
  const padded = summaries.flatMap((x) => [...paddingLines(x, summaries.length > 1 ? `${x.theme}: ` : ""), ...liveLines(x, summaries.length > 1 ? `${x.theme}: ` : ""), ...brandLines(x, summaries.length > 1 ? `${x.theme}: ` : ""), ...scopeLines(x, summaries.length > 1 ? `${x.theme}: ` : ""), ...derivationLines(x, summaries.length > 1 ? `${x.theme}: ` : ""), ...cssLines(x, summaries.length > 1 ? `${x.theme}: ` : ""), ...floorLines(x, summaries.length > 1 ? `${x.theme}: ` : ""), ...trimLines(x, summaries.length > 1 ? `${x.theme}: ` : "", scanNote)]);
  r.trim = summaries.flatMap((x) => trimLines(x, summaries.length > 1 ? `${x.theme}: ` : "", scanNote));
  if (ctx.project === true) {
    const would = checked.map((c) => (c.files === undefined ? `checked ${c.out}/ (the build stopped: folder findings only; nothing written)` : `checked ${plural(c.files, "file")} for ${c.out}/ (nothing written)`));
    // `--list` (step 193c, `list.ts`): what the models define, after the messages and the summary
    const lists = flags.list ? results.flatMap((x) => listTheme(x.theme.name, x.result, flags.sections, flags.prefix, rc.prefix, x.compare) ?? []) : undefined;
    const total = checked.reduce((n, c) => n + (c.files ?? 0), 0);
    const rows = [...checked.map((c) => (c.files === undefined ? { mark: "warn" as const, label: "Checked", text: `${c.out}/ (the build stopped: folder findings only)` } : { mark: "ok" as const, label: "Checked", text: `${plural(c.files, "file")} for ${c.out}/` })), { label: "Scanned", text: plural(scanned, ".scss/.sass file") }, ...(contentLine === undefined ? [] : [{ label: "Content", text: contentLine.replace(/^content: /, "") }])];
    // which families the component helpers carry override code for: a line for each theme
    const carried = new Map((lists ?? []).flatMap((l) => {
      const o = l.utilities === undefined || flags.prefix !== undefined ? undefined : project.helperOverrides(results.find((x) => x.theme.name === l.theme)!.result);
      return o === undefined ? [] : [[l.theme, o] as const];
    }));
    const listed = lists === undefined ? [] : [...listLines(lists, flags.prefix), ...[...carried].map(([theme, o]) => `  ${carried.size > 1 ? `${theme}: ` : ""}${overridesText(o)}`)];
    const raw = [...(ctx.fix?.lines ?? []), ...listed];
    const rep = view({ command: "check", done: checked.some((c) => c.files === undefined) ? "checked the theme" : `checked ${plural(total, "file")}`, doneNote: "nothing written", failedTail: "nothing written" });
    if (rep !== undefined) {
      const last = rep.groups[rep.groups.length - 1];
      if (last !== undefined && !rep.multiTheme) rep.groups[rep.groups.length - 1] = { ...last, rows: [...last.rows, ...rows], raw };
      else rep.groups.push({ rows, raw });
    }
    return finish(r, code, messages, { summary: { themes: summaries }, scanned, ...(contentLine !== undefined && { content: contentLine }), ...ctx.fix?.result, ...(lists !== undefined && { list: { themes: lists.map((l) => (l.utilities === undefined ? l : { ...l, ...(carried.has(l.theme) && { overrides: carried.get(l.theme) }), utilities: l.utilities.map(({ lines: _lines, ...f }) => f) })) satisfies ThemeList[] | object[] } }) }, [...(ctx.fix?.lines ?? []), ...padded, ...would, `scanned ${scanned} .scss/.sass file${scanned === 1 ? "" : "s"}`, ...(contentLine === undefined ? [] : [contentLine]), ...listed].join("\n"), rep);
  }
  if (ctx.check === true) {
    const rep = view({ command: "build --check", done: "output is up to date", doneNote: "nothing written", failedTail: "nothing written (--check)" });
    if (rep !== undefined) rep.groups = [...rep.groups, { rows: freshLines.map((text) => ({ mark: "ok" as const, label: "Fresh", text })) }];
    return finish(r, code, messages, { stale, lineEndings, out: rc.out, summary: { themes: summaries } }, [...padded, ...freshLines].join("\n") || undefined, rep);
  }
  // the token types written this run, one line: `token types: theme.tokens.d.ts`; none when the paths are the same as the last build's
  const typesLine = types.length === 0 ? [] : [`token types: ${types.map((t) => t.path).join(", ")}`];
  // `adapters: []` prints no CSS or JS (Q1099): the theme was checked, and the token types and the declarations of `@refract-theme/…` are written
  if (empty && code === 0) return finish(r, code, messages, { files, types, out, summary: { themes: summaries } }, [...padded, ...typesLine, `checked the theme; adapters: [] prints nothing but types: wrote ${plural(files.length, "file")} to ${(outs.length > 0 ? outs : [rc.out]).join(", ")} (${ms} ms)`].join("\n"), view({ command: "build", done: `checked the theme; adapters: [] prints nothing but types: wrote ${plural(files.length, "file")}`, failedTail: "nothing written" }));
  // where the variable names are listed (step 201): the check's list always, the manifest's `tokens` when this build made one
  const manifestAt = results.some((x) => x.result.files["manifest.json"] !== undefined) && (outs[0] ?? rc.out) !== undefined ? `${String(outs[0] ?? rc.out).replace(/\/+$/, "")}/manifest.json` : undefined;
  const namesText = `variable names ${r.style !== undefined && !r.style.unicode ? "->" : "→"} ${listCommand(runnerOf(cwd))}${manifestAt === undefined ? "" : ` (or "tokens" in ${manifestAt})`}`;
  const namesLine = code !== 0 ? [] : [`variable names: ${listCommand(runnerOf(cwd))}${manifestAt === undefined ? "" : ` (or "tokens" in ${manifestAt})`}`];
  const summaryText = files.length === 0 && code !== 0 ? undefined : [...padded, ...typesLine, `wrote ${plural(files.length, "file")} to ${(outs.length > 0 ? outs : [rc.out]).join(", ")} (${ms} ms)`, ...namesLine].join("\n");
  const rep = view({
    command: r.command === "export" ? "export dtcg" : "build",
    done: files.length > 0 ? `wrote ${plural(files.length, "file")}` : placedTotal > 0 ? `no changes (${plural(placedTotal, "file")} up to date)` : "nothing written",
    failedTail: files.length === 0 ? "nothing written" : `wrote ${plural(files.length, "file")} to ${(outs.length > 0 ? outs : [rc.out]).join(", ")}`,
    ...(code === 0 && files.length > 0 && { hint: namesText }),
    noteCap: NOTE_CAP,
    moreCommand: "refract check",
  });
  return finish(r, code, messages, { files, types, out, summary: { themes: summaries } }, summaryText, rep);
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
  if (flags.soft) return finish(r, 2, [msg("cli.usage", "dev takes no --soft", "--soft belongs to refract build")]);
  if (flags.brotli) return finish(r, 2, [msg("cli.usage", "dev takes no --brotli: it would slow every rebuild", "run refract build --brotli once")]);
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
  // the pretty form: a terminal (or FORCE_COLOR), and not --json; whatever is piped, redirected or tested gets the line form
  if (!argv.includes("--json")) {
    const style = detectStyle(o);
    if (style !== undefined) r.style = style;
  }
  try {
    if (command === "help" && rest[0] !== undefined && (CORE_COMMANDS.includes(rest[0]))) {
      o.stdout.write(rest[0] === "import" ? IMPORT_HELP : rest[0] === "export" ? EXPORT_HELP : COMMAND_HELP[rest[0]] ?? HELP);
      return 0;
    }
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
      o.stdout.write(command === "import" ? IMPORT_HELP : command === "export" ? EXPORT_HELP : COMMAND_HELP[command] ?? HELP);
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
      const build = async (capture: boolean, dir?: string): Promise<{ code: number; envelope?: unknown }> => {
        const at = dir === undefined ? o : { ...o, cwd: dir };
        if (!capture) return { code: await main(["build"], at) };
        let out = "";
        const code = await main(["build", "--json"], { ...at, stdout: { write: (t) => (out += t) }, stderr: { write: () => undefined } });
        return { code, envelope: JSON.parse(out) as unknown };
      };
      return await withSignals(o, () => runInit(rest, o, { json: r.json, finish: (code, messages, result) => finish(r, code, messages, result), build }));
    }
    if (command === "import") {
      r.json = rest.includes("--json");
      return await runImport(rest, o.cwd, { json: r.json, finish: (code, messages, result, summary) => finish(r, code, messages, result, summary), core: corePackageName });
    }
    if (command === "export") {
      r.json = rest.includes("--json");
      return await withSignals(o, () => runExport(rest, o.cwd, (a, loaded, prune) => runBuild(r, a, o, loaded, prune), (code, messages) => finish(r, code, messages)));
    }
    const found = lookup(o.cwd, command);
    r.json = rest.includes("--json");
    if (found.kind === "conflict") return finish(r, 2, [msg("cli.usage", `the command ${command} is declared by ${found.packages.join(" and ")}`, `remove one of them from the project's dependencies`)]);
    if (found.kind === "unknown" && found.notYet !== undefined) {
      const have = installedVersion(o.cwd, found.notYet);
      if (have !== undefined) return finish(r, 2, [msg("cli.usage", `${found.notYet} ${have} is installed; refract ${command} is not in it yet (a later release brings it)`, "run refract --help for the commands this version runs")]);
      return finish(r, 2, [msg("cli.usage", `refract ${command} is not in ${VERSION}: it arrives in a later release of ${found.notYet}`, `run refract --help for the commands ${VERSION} runs; there is nothing to install for it yet`)]);
    }
    if (found.kind === "unknown")
      return finish(r, 2, [msg("cli.usage", `unknown command ${command}`, found.install !== undefined ? `install ${found.install} (npm install -D ${found.install}) to get it` : "run refract --help for the commands")]);
    const p = found.package;
    if (p.binOutside !== undefined) return finish(r, 2, [msg("cli.usage", `${p.name} declares a bin outside its folder (${p.binOutside}): it is not run`, `update ${p.name}`)]);
    if (p.bin === undefined) return finish(r, 2, [msg("cli.usage", `${p.name} declares ${command} and has no bin to run it`, `update ${p.name}`)]);
    if (!existsSync(p.bin)) return finish(r, 2, [msg("cli.usage", `${p.name} declares ${command} and its bin ${relative(o.cwd, p.bin)} does not exist`, `reinstall ${p.name}`)]);
    return await dispatch(p.bin, command, rest, o);
  } catch (e) {
    const text = e instanceof Error ? (e.stack ?? e.message) : String(e);
    o.stderr.write(`${text}\nrefract hit an internal error: please report it at https://github.com/refractkit/refract/issues\n`);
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
