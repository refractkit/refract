// `refract migrate <file>` (ADR 0009 decision 5, ADR 0011 decision 8; step 215a, Q1178, Q1179).
//
//  - `refract migrate <file> [--axes <axes.json>] [--parent <migrated parent>] [--draft-axes] [--out <path>] [--format json|ts] [--force] [--delta-e <n>] [--json]`. The file is a 0.1 raw theme: `.json` (read with positions) or
//    `.ts`, `.mts`, `.js`, `.mjs` (imported by Node; the default export, else the one exported object). `--axes`, `--draft-axes` and `--delta-e` are parsed here; the passes that read them come with
//    215b and 217, and until then `--axes` and `--draft-axes` are `cli.not-yet` (exit 2).
//  - The output is `--out` (default `theme.json`, or `theme.ts` with `--format ts`, in the current folder; the format is `--out`'s extension and must agree with `--format`), and `migrate-report.md`
//    beside it. An existing output or report needs `--force`; the output is never the input. Both are written atomically.
//  - The written theme goes through core's check (the build with no adapter, as `refract import` does). Both files are written even when the check has errors (the author fixes them): each error is a
//    report item of kind `check`, and the exit code is 1. Exit 0 otherwise, 2 for a usage error, 70 for an internal error (the bin).
//  - A 0.1 build config as the input (`theme.config.ts` with `raw` and `targets`, step 218) also writes `refract.config.ts` beside the theme (TS even for a JSON theme: it holds comments; an existing one needs
//    `--force`), and `extends`, `queryUnit`, `rootSize` and `globals.reducedMotion` go into the theme; see `config.ts`. The scripts of the nearest `package.json` that call 0.1's build flags are report items.
//  - `--json`: one envelope on stdout, as every command prints it: `{ refract, command, ok, counts, messages, findings, result: { out, report, config?, items } }`.
import { styledTable } from "./styled.js";
import type { Modules, StyledFacts } from "./styled.js";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { build, formatMessage, parseJson } from "@refractkit/core/build";
import type { Message } from "@refractkit/core/build";
import { checkAxes, draftAxes } from "./axes.js";
import { namingItems } from "./naming.js";
import type { Naming } from "./naming.js";
import { resolveConfig } from "@refractkit/core/config";
import { migrateConfig, nearestPackage, scriptItems, withConfigKeys } from "./config.js";
import type { ConfigResult } from "./config.js";
import { loadInput } from "./load.js";
import type { Loaded } from "./load.js";
import { probeV1 } from "./v1/read.js";
import type { V1Read } from "./v1/read.js";
import { childFiles, v1Items } from "./v1/items.js";
import { formatPath, isObj } from "./path.js";
import { compareWinners, equalise, firstWhere, generalLines, rawValue, showValue } from "./winners.js";
import { childExtends } from "./scopes.js";
import { DEFAULT_DELTA_E, MigrateUsageError, migrate } from "./migrate.js";
import { coverage } from "./coverage.js";
import { oldFileNames, wroteName } from "./files.js";
import { sassNames } from "./sass.js";
import { itemLines, orderItems, renderReportParts } from "./report.js";
import { manifestFactsOf, scan, variableRenames } from "./scan.js";
import type { ManifestFacts } from "./scan.js";
import type { AxisMap, ColourChange, Dict, ReportItem } from "./types.js";

export interface MigrateCliOptions {
  cwd: string;
  stdout: { write(text: string): unknown };
  stderr: { write(text: string): unknown };
}

/**
 * One context of a v1 file, migrated as a child theme: the run the CLI makes for it with the flags of the run that read the file. It is given the context's partial 0.1 theme and the base as its parent
 * (migrated in memory, as 222's child path does), and instead of writing it hands back the theme text and its report items; the run that read the file writes the files and the one report.
 */
export interface V1Job {
  loaded: Extract<Loaded, { data: unknown }>;
  /** The child's file name as its items name it (they are grouped by it). */
  named: string;
  /** The flags of the child's run over those parsed from the arguments: its output file, and the base as its parent. */
  patch: { out: string; parent: string; scan: string[]; draftAxes: false };
  /** What the run produced (set when it returns 0). */
  done?: { outPath: string; out: string; text: string; items: ReportItem[]; messages: Message[]; rewrites: Readonly<Record<string, number>>; colours: ColourChange[] };
}

export const REPORT_FILE = "migrate-report.md";
export const CONFIG_FILE = "refract.config.ts";
export const GUESSES_FILE = "axes-guesses.md";
/** What to write when a file written beside the output (the report, the class map, the guesses) exists: another `--out` name in the same folder meets it again. */
const BESIDE = "write --force to replace it, or --out <path> in another folder (it is written beside the output)";
export const CLASSES_FILE = "migrate-classes.json";

const HELP = `usage: refract migrate <file> [--axes <axes.json>] [--parent <file>] [--draft-axes] [--out <path>] [--format json|ts] [--force] [--delta-e <n>] [--keep-tones] [--shades-follow-modes] [--scan <glob>]... [--json]

Converts a 0.1 raw theme (JSON, or TS/JS with a default export) once into a 0.2 raw theme and writes migrate-report.md beside it, then checks the written theme.
A 0.1 build config (theme.config.ts with raw and targets) also writes refract.config.ts beside the theme; --force replaces it.
A DTCG file written to 0.1's profile (version 1: a token file, or a resolver and its token files) is read back to the 0.1 theme it was written from and migrated the same way; each context of a modifier marked as "themes" is a child theme written beside the theme (theme.<context>.json). Any other DTCG file is not a 0.1 theme: use refract import.
  --axes <file>    the axis map of the components (axes.json); without it a map is drafted from the theme and each guess is listed in the report
  --parent <file>  for a theme written as extendTheme(parent, ...): the migrated parent theme, which \`extends\` names and whose axes the child's variants are read against
  --draft-axes     write the drafted axis map (to axes.json, or --out) instead of migrating, to edit and feed back with --axes
  --out <path>     the file to write; its extension (.json or .ts) is the format. Default: theme.json, or theme.ts with --format ts
  --format <f>     json or ts (it must agree with --out's extension)
  --force          replace an existing output or report
  --delta-e <n>    the colour-change threshold of the report (default ${DEFAULT_DELTA_E.toFixed(1)})
  --keep-tones     write every 0.1 named tone (light, lighter, dark, darker), not only the ones the theme reads
  --shades-follow-modes  0.1's generated shades followed a mode's seed (its shadesFollowModes option; a build config's is read)
  --scan <glob>    read the app's files (a glob from the current folder; repeat it) for the call sites of 0.1's output and the 0.1 utility classes in markup: each is an item with its file and line, and
                   migrate-classes.json maps every class found to its 0.2 name (or null). Default: the targets' content globs of a 0.1 config. No file is edited
  --json           one JSON envelope on stdout
The report lists what needs a decision, one checkbox each. Exit 1 when the written theme has check errors (both files are still written), 2 for a usage error.
`;

interface Flags {
  file?: string;
  axes?: string;
  parent?: string;
  draftAxes: boolean;
  out?: string;
  format?: "json" | "ts";
  force: boolean;
  deltaE?: number;
  keepTones: boolean;
  shadesFollowModes: boolean;
  scan: string[];
  json: boolean;
}

/** The flags; the first one it does not know, or a missing or bad value, is a string saying so. */
function parse(args: readonly string[]): Flags | string {
  const f: Flags = { draftAxes: false, force: false, keepTones: false, shadesFollowModes: false, scan: [], json: false };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    const value = (name: string): string | undefined => (a === name ? args[++i] : a.slice(name.length + 1));
    const is = (name: string): boolean => a === name || a.startsWith(`${name}=`);
    if (a === "--force") f.force = true;
    else if (a === "--json") f.json = true;
    else if (a === "--draft-axes") f.draftAxes = true;
    else if (a === "--keep-tones") f.keepTones = true;
    else if (a === "--shades-follow-modes") f.shadesFollowModes = true;
    else if (is("--axes")) {
      const v = value("--axes");
      if (v === undefined || v === "" || v.startsWith("-")) return "--axes needs the path of the axis map (a JSON file)";
      f.axes = v;
    } else if (is("--parent")) {
      const v = value("--parent");
      if (v === undefined || v === "" || v.startsWith("-")) return "--parent needs the path of the migrated parent theme";
      f.parent = v;
    } else if (is("--scan")) {
      const v = value("--scan");
      if (v === undefined || v === "" || v.startsWith("-")) return "--scan needs a glob, relative to the current folder (for example --scan \"src/**/*.{ts,tsx,scss}\")";
      f.scan.push(v);
    } else if (is("--out")) {
      const v = value("--out");
      if (v === undefined || v === "" || v.startsWith("-")) return "--out needs the path of the file to write";
      f.out = v;
    } else if (is("--format")) {
      const v = value("--format");
      if (v !== "json" && v !== "ts") return `--format takes json or ts${v === undefined ? "" : `, not ${v}`}`;
      f.format = v;
    } else if (is("--delta-e")) {
      const v = value("--delta-e");
      const n = v !== undefined && /^\d+(\.\d+)?$/.test(v) ? Number(v) : Number.NaN;
      if (!Number.isFinite(n)) return `--delta-e takes a plain decimal number of 0 or more (3 or 2.5)${v === undefined ? "" : `, not ${v}`}`;
      f.deltaE = n;
    } else if (a.startsWith("-")) return `unknown option ${a}`;
    else if (f.file === undefined) f.file = a;
    else return `unexpected argument ${a}: migrate takes one file`;
  }
  return f;
}

/** This file's folder: `__dirname` of the CommonJS bin (and of the test runner); the ES build has none, and the current folder stands in (the version then reads "unknown"). */
const HERE = typeof __dirname === "string" ? __dirname : process.cwd();
const VERSION = ((): string => {
  try {
    return (JSON.parse(readFileSync(join(HERE, "..", "package.json"), "utf8")) as { version: string }).version;
  } catch {
    return "unknown";
  }
})();

/** Core's package name, for the `import type` line of a TS output: read from the peer, never guessed. */
function corePackage(): string {
  const name = (createRequire(join(HERE, "x.js"))("@refractkit/core/package.json") as { name?: unknown }).name;
  if (typeof name !== "string" || name === "") throw new Error("cannot read the package name of the core");
  return name;
}

const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
/** A value as TS source: JSON with the keys that are names written bare, two spaces a level. `__proto__` is a computed key. */
export function literal(v: unknown, indent = ""): string {
  if (Array.isArray(v)) return v.length === 0 ? "[]" : `[\n${v.map((x) => `${indent}  ${literal(x, `${indent}  `)},`).join("\n")}\n${indent}]`;
  if (typeof v === "object" && v !== null) {
    const e = Object.entries(v).filter(([, x]) => x !== undefined);
    const key = (k: string): string => (k === "__proto__" ? `[${JSON.stringify(k)}]` : IDENT.test(k) ? k : JSON.stringify(k));
    return e.length === 0 ? "{}" : `{\n${e.map(([k, x]) => `${indent}  ${key(k)}: ${literal(x, `${indent}  `)},`).join("\n")}\n${indent}}`;
  }
  return JSON.stringify(v) ?? "null";
}

export const themeText = (raw: unknown, format: "json" | "ts", core: string): string =>
  format === "json" ? `${JSON.stringify(raw, null, 2)}\n` : `import type { RawThemeInput } from "${core}";\n\nexport default ${literal(raw)} satisfies RawThemeInput;\n`;

/** The loader of `extends` for core's check of the written theme: a file or an installed package (found from the written theme's folder), read as a JSON file or as a module's default export. It throws for one it cannot read; core says so. */
function parentLoader(theme: string, memory?: unknown): (target: { kind: string; path?: string; name?: string; spec?: string }) => Promise<unknown> {
  return async (target) => {
    // the parent migrated in memory is what the written theme extends
    if (memory !== undefined) return { theme: memory, format: "json" };
    const file = target.kind === "package" ? createRequire(theme).resolve(target.name ?? "") : resolve(dirname(theme), target.path ?? "");
    if (!existsSync(file)) throw new Error(`${target.spec ?? file} does not exist`);
    if (extname(file).toLowerCase() === ".json") return { theme: JSON.parse(readFileSync(file, "utf8")) as unknown, format: "json" };
    return ((await import(/* @vite-ignore */ pathToFileURL(file).href)) as { default?: unknown }).default;
  };
}

/** Writes a file atomically (a temporary file in the folder, then a rename). */
function writeAtomic(target: string, text: string): void {
  mkdirSync(dirname(target), { recursive: true });
  const tmp = join(dirname(target), `.${basename(target)}.${process.pid}.tmp`);
  try {
    writeFileSync(tmp, text);
    renameSync(tmp, target);
  } catch (e) {
    try {
      unlinkSync(tmp);
    } catch {
      // never written
    }
    throw e;
  }
}

/** Whether two paths are one file: the same device and inode (a symlink followed, and `A.JSON` for `a.json` on a disk that ignores case); false when either is not there. */
const same = (a: string, b: string): boolean => {
  try {
    const x = statSync(a, { bigint: true });
    const y = statSync(b, { bigint: true });
    return x.dev === y.dev && x.ino === y.ino && x.ino !== BigInt(0);
  } catch {
    return false;
  }
};
const present = (p: string): boolean => {
  try {
    lstatSync(p);
    return true;
  } catch {
    return false;
  }
};
const shownPath = (cwd: string, p: string): string => {
  const r = relative(cwd, p).split(sep).join("/");
  return r === "" ? "." : isAbsolute(r) || r.startsWith("..") ? p : r;
};

const usage = (problem: string, fix: string): Message => ({ code: "cli.usage", level: "error", path: "", problem, fix });
const counts = (ms: readonly Message[]): { error: number; warning: number; note: number } => ({
  error: ms.filter((m) => m.level === "error").length,
  warning: ms.filter((m) => m.level === "warning").length,
  note: ms.filter((m) => m.level === "note").length,
});
const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? "" : "s"}`;
const countsLine = (c: { error: number; warning: number; note: number }): string => [plural(c.error, "error"), ...(c.warning > 0 ? [plural(c.warning, "warning")] : []), ...(c.note > 0 ? [plural(c.note, "note")] : [])].join(", ");

/** The axis map file: parsed with positions and checked against the theme. The messages when it is not a map `migrate` takes (each with the file, and the line where the map's path is). */
function readAxes(path: string, shown: string, theme: unknown, child = false): AxisMap | Message[] {
  // a child with no 0.1 parent to check the map against takes it as given
  const unchecked = theme === undefined;
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return [usage(`${shown} does not exist or cannot be read`, "pass the axis map: refract migrate <file> --axes axes.json (refract migrate <file> --draft-axes writes one)")];
  }
  const parsed = parseJson(text, shown);
  if (parsed.data === undefined) return parsed.messages.length > 0 ? parsed.messages : [usage(`${shown} is not valid JSON`, "fix the JSON syntax")];
  const faults = unchecked ? [] : checkAxes(parsed.data, theme, child);
  if (faults.length === 0) return parsed.data as AxisMap;
  return faults.map((m) => {
    const at = parsed.locate(m.path, "key");
    return { ...m, file: shown, ...(at !== undefined && { line: at.line, col: at.col }) };
  });
}

/** `--draft-axes`: writes the drafted map (axes.json, or `--out`) and lists each guess; nothing is migrated. */
function draftAxesCommand(preloaded: Extract<Loaded, { data: unknown }> | undefined, flags: Flags, input: string, shown: string, o: MigrateCliOptions, finish: (code: number, messages: Message[], result?: unknown, summary?: string[], quiet?: boolean) => number, stop: (problem: string, fix: string) => number): Promise<number> | number {
  if (flags.format === "ts" || (flags.out !== undefined && extname(flags.out).toLowerCase() !== ".json")) return stop("the drafted axis map is a JSON file", "write --out <file>.json, or drop --out for axes.json");
  const outPath = resolve(o.cwd, flags.out ?? "axes.json");
  const out = shownPath(o.cwd, outPath);
  if (outPath === input || same(outPath, input)) return stop(`--out is the file being migrated (${out})`, "write --out <another file>");
  const guessesPath = join(dirname(outPath), GUESSES_FILE);
  const guessesShown = shownPath(o.cwd, guessesPath);
  if (guessesPath === input || same(guessesPath, input) || outPath === guessesPath || same(outPath, guessesPath)) return stop(`the guesses file ${guessesShown} would replace ${outPath === guessesPath || same(outPath, guessesPath) ? "the axis map" : "the file being migrated"}`, `write --out with another name than ${GUESSES_FILE}`);
  if (!flags.force)
    for (const [p, s, fix] of [[outPath, out, ""], [guessesPath, guessesShown, BESIDE]] as const) if (present(p)) return stop(`${s} exists: it is not overwritten`, fix || "write --force to replace it, or --out <path> for another place");
  return (preloaded !== undefined ? Promise.resolve(preloaded as Loaded) : loadInput(input, shown)).then((loaded) => {
    if ("problem" in loaded) return finish(2, [...(loaded.messages ?? []), usage(loaded.problem, loaded.fix)]);
    const rel = relative(dirname(outPath), input).split(sep).join("/");
    const named = rel.startsWith("..") || isAbsolute(rel) ? basename(input) : rel;
    const draft = draftAxes(loaded.data, { file: named, ...(loaded.locate !== undefined && { locate: loaded.locate }) });
    const items = orderItems(draft.items);
    const text = `${JSON.stringify(draft.map, null, 2)}\n`;
    const guesses = `# axes guesses: ${named} (drafted axis map)\n\n${items.length === 0 ? "No guesses: the theme has no components.\n" : `${items.flatMap(itemLines).join("\n")}\n`}`;
    const written: string[] = [];
    for (const [path, shownAs, content] of [[outPath, out, text], [guessesPath, guessesShown, guesses]] as const) {
      try {
        writeAtomic(path, content);
        written.push(shownAs);
      } catch (e) {
        return finish(1, [{ code: "cli.write-failed", level: "error", path: "", problem: `${shownAs} could not be written (${errorCode(e)}); ${written.length === 0 ? "nothing was written" : `${written.join(" and ")} was written`}`, fix: "check the folder's permissions and space, or write --out <path>" }]);
      }
    }
    const lines = [`wrote ${out}: the drafted axis map of ${Object.keys(draft.map).length} components, ${items.length} guesses listed in ${guessesShown} (edit the map, then refract migrate ${shown} --axes ${out})`];
    return finish(0, [], { out, guesses: guessesShown, axes: draft.map, items }, lines, true);
  });
}

/** The nearest folder above `cwd` (or itself) with a `package.json` or a `refract.config.*`; `cwd` when there is none. */
function projectRoot(cwd: string): string {
  for (let d = resolve(cwd); ; d = dirname(d)) {
    if (existsSync(join(d, "package.json")) || readdirSync(d).some((f) => /^refract\.config\./.test(f))) return d;
    if (dirname(d) === d) return resolve(cwd);
  }
}
const inside = (root: string, file: string): boolean => file === root || file.startsWith(root + sep);
const errorCode = (e: unknown): string => (typeof e === "object" && e !== null && typeof (e as { code?: unknown }).code === "string" ? (e as { code: string }).code : "error");

/** `refract migrate <file> ...`: returns the exit code. */
export async function runMigrate(args: readonly string[], o: MigrateCliOptions, job?: V1Job): Promise<number> {
  if (args.includes("--help") || args.includes("-h")) {
    o.stdout.write(HELP);
    return 0;
  }
  const flags = parse(args);
  if (job !== undefined && typeof flags !== "string") Object.assign(flags, job.patch);
  const json = typeof flags === "string" ? args.includes("--json") : flags.json;
  const finish = (code: number, messages: Message[], result?: unknown, summary?: string[], quiet = false): number => {
    const c = counts(messages);
    if (json) {
      o.stdout.write(`${JSON.stringify({ refract: VERSION, command: "migrate", ok: code === 0, counts: c, messages, findings: [], ...(result !== undefined && code <= 1 && { result }) })}\n`);
      return code;
    }
    // the check's errors are in the report, one item each: the terminal gets the counts and where to read them
    for (const m of messages) if (!quiet || m.level !== "error") o.stderr.write(`${formatMessage(m)}\n`);
    for (const line of summary ?? []) o.stdout.write(`${line}\n`);
    if (code <= 1) o.stdout.write(`${countsLine(c)}\n`);
    return code;
  };
  const stop = (problem: string, fix: string): number => finish(2, [usage(problem, fix)]);
  if (typeof flags === "string") return stop(flags, "run refract migrate --help for the options");
  if (flags.file === undefined) return stop("migrate needs the 0.1 raw theme to migrate", "write refract migrate <file>, for example refract migrate theme.raw.json");
  if (flags.axes !== undefined && flags.draftAxes) return stop("--axes and --draft-axes together: one says the map, the other drafts it", "write --draft-axes to get a map to edit, then --axes <file> with the edited one");

  const input = resolve(o.cwd, flags.file);
  const shown = shownPath(o.cwd, input);
  let st;
  try {
    st = statSync(input);
  } catch {
    return stop(`${flags.file} does not exist`, "pass the 0.1 raw theme to migrate");
  }
  if (!st.isFile()) return stop(`${flags.file} is not a file`, "pass the 0.1 raw theme to migrate (a JSON, TS or JS file)");

  // a `.json` file with 0.1's profile (version 1) is a 0.1 raw theme in DTCG form (Q1238): it is read back to that theme, which is migrated as any 0.1 theme; a DTCG file without it is `refract import`'s
  let v1: V1Read | undefined;
  let preloaded: Extract<Loaded, { data: unknown }> | undefined;
  if (job === undefined && [".json", ".tokens"].includes(extname(input).toLowerCase())) {
    const probe = probeV1(input, { project: projectRoot(o.cwd) });
    if (probe.kind === "dtcg") return stop(`${shown} is a DTCG file, not a 0.1 theme${probe.hint === undefined ? "" : `; ${probe.hint}`}`, "use `refract import <file>` for a DTCG file; `refract migrate` reads a 0.1 raw theme, or a file written to 0.1's profile (version 1)");
    if (probe.kind === "error") return stop(`${shown}: ${probe.problem}`, probe.fix);
    if (probe.kind === "v1") {
      v1 = probe.read;
      preloaded = { data: v1.raw };
    }
  }

  if (flags.draftAxes) return draftAxesCommand(preloaded, flags, input, shown, o, finish, stop);

  // the output: the format is `--out`'s extension (`--format` must agree), else json
  const ext = flags.out === undefined ? undefined : extname(flags.out).toLowerCase();
  const byExt = ext === ".ts" ? "ts" : ext === ".json" ? "json" : undefined;
  if (flags.out !== undefined && byExt === undefined && flags.format === undefined) return stop(`--out ${flags.out} has no .json or .ts extension to take the format from`, "name the file theme.json or theme.ts, or write --format json|ts");
  if (byExt !== undefined && flags.format !== undefined && flags.format !== byExt) return stop(`--format ${flags.format} does not agree with --out ${flags.out}`, `write --out with a .${flags.format} name, or drop --format`);
  const format = byExt ?? flags.format ?? "json";
  const outPath = resolve(o.cwd, flags.out ?? `theme.${format}`);
  const reportPath = join(dirname(outPath), REPORT_FILE);
  const classesPath = join(dirname(outPath), CLASSES_FILE);
  const out = shownPath(o.cwd, outPath);
  const reportShown = shownPath(o.cwd, reportPath);
  if (outPath === input || same(outPath, input)) return stop(`--out is the file being migrated (${out})`, "write --out <another file>");
  if (reportPath === input || same(reportPath, input)) return stop(`the report would replace the file being migrated (${reportShown})`, "write --out <a file in another folder>");
  if (outPath === reportPath || same(outPath, reportPath)) return stop(`--out ${out} is the report's own file`, `write --out with another name than ${REPORT_FILE}`);
  if (!flags.force) {
    for (const [p, s, fix] of [[outPath, out, ""], [reportPath, reportShown, BESIDE]] as const) if (present(p)) return stop(`${s} exists: it is not overwritten`, fix || "write --force to replace it, or --out <path> for another place");
    if (flags.scan.length > 0 && present(classesPath)) return stop(`${shownPath(o.cwd, classesPath)} exists: it is not overwritten`, BESIDE);
  }
  const loaded = preloaded ?? job?.loaded ?? (await loadInput(input, shown));
  if ("problem" in loaded) return finish(2, [...(loaded.messages ?? []), usage(loaded.problem, loaded.fix)]);
  let given: AxisMap | undefined;
  if (flags.axes !== undefined) {
    const read = readAxes(resolve(o.cwd, flags.axes), shownPath(o.cwd, resolve(o.cwd, flags.axes)), loaded.child === true ? loaded.parent01 : loaded.data, false);
    if (Array.isArray(read)) return finish(2, read);
    given = read;
  }
  // the report names the input as the output folder sees it; one outside that folder is named by its file name alone (a machine's paths stay out of a file that is committed)
  const rel = relative(dirname(outPath), input).split(sep).join("/");
  const named = job?.named ?? (rel.startsWith("..") || isAbsolute(rel) ? basename(input) : rel);
  // each non-default context of a modifier marked `as: "themes"` is a child theme (ADR 0009 decision 5): the context's partial theme is migrated by the child path (the base is its parent, migrated in memory), beside the base
  const kids: (NonNullable<V1Job["done"]> & { modifier: string; context: string; file: string; renamed: boolean })[] = [];
  const kidNames = v1 === undefined ? [] : childFiles(outPath, v1.contexts);
  if (typeof kidNames === "string") return stop(`${shown}: ${kidNames}`, "rename a context in the resolver");
  for (const [k, c] of kidNames.entries()) {
    const sub: V1Job = { loaded: { data: v1!.contexts[k]!.partial, child: true, parent01: v1!.raw }, named: basename(c.path), patch: { out: c.path, parent: outPath, scan: [], draftAxes: false } };
    const code = await runMigrate(args, o, sub);
    if (code !== 0 || sub.done === undefined) return code;
    kids.push({ ...sub.done, modifier: c.modifier, context: c.context, file: basename(c.path), renamed: c.renamed });
  }
  // a child (`extendTheme(parent, ...patches)`): its parent, found by identity, or named by --parent (Q1270, Q1271)
  // the parent is a 0.1 theme: it is migrated in memory with the same passes (and the axis map, when one is given: it is the parent's), and its axes are the child's (Q1275)
  let mem: ReturnType<typeof migrate> | undefined;
  if (loaded.child === true && loaded.parent01 !== undefined) {
    try {
      mem = migrate(loaded.parent01, { file: named, ...(given !== undefined && { axes: given }), ...(flags.shadesFollowModes ? { shadesFollowModes: true } : {}) });
    } catch (e) {
      if (e instanceof MigrateUsageError) return stop(`${shown}: the parent: ${e.message}`, e.fix);
      throw e;
    }
  }
  const childParent = loaded.child === true ? await childExtends(loaded.parent, flags.parent, dirname(input), dirname(outPath), named, o.cwd, mem?.raw) : undefined;
  const options = { file: named, ...(childParent?.data !== undefined && { parent: childParent.data }), ...(mem !== undefined && { parentAxes: mem.axes, parentOld: loaded.parent01 }), ...(loaded.parent01 !== undefined && { below: loaded.parent01 }), ...(given !== undefined && mem === undefined && { axes: given }), ...(flags.deltaE !== undefined && { deltaE: flags.deltaE }), ...(flags.shadesFollowModes || loaded.shadesFollowModes === true ? { shadesFollowModes: true, shadesSource: flags.shadesFollowModes ? ("flag" as const) : ("config" as const) } : {}), ...(flags.keepTones && { keepTones: true }), ...(loaded.child === true && { child: true, ...(loaded.readded !== undefined && { readded: loaded.readded }) }), ...(loaded.locate !== undefined && { locate: loaded.locate }) };
  let result;
  try {
    result = migrate(loaded.data, options);
  } catch (e) {
    if (e instanceof MigrateUsageError) return stop(`${shown}: ${e.message}`, e.fix);
    throw e;
  }

  const items: ReportItem[] = [...result.items];
  const messages: Message[] = [];
  let raw = result.raw;
  const bareStrings = new Set<string>();
  // `extendTheme(parent, ...patches)`: the file's own patches are the theme, and the parent is its `extends` (Q1231)
  if (childParent !== undefined) {
    items.push(...(job === undefined ? childParent.items : childParent.items.map((i) => (i.kind === "done" && i.path === "extends" ? { ...i, what: `${named} extends the base of the v1 file (each modifier at its default context), migrated in memory with the axis map of --axes (or the one migrating it alone drafts): the child's variants are placed on its axes` } : i))));
    // a bare colour string over a token the parent holds more under: 0.1 replaced the whole token (its `text` and variants were dropped); 0.2's scalar re-seeds the parent's token and keeps the rest
    const pc = isObj(childParent.data?.["colors"]) ? (childParent.data!["colors"] as Record<string, unknown>) : {};
    const oc = isObj((loaded.data as Record<string, unknown>)["colors"]) ? ((loaded.data as Record<string, unknown>)["colors"] as Record<string, unknown>) : {};
    for (const [k, v] of Object.entries(oc)) {
      const p = pc[k];
      const extra = isObj(p) ? Object.keys(p as Record<string, unknown>).filter((x) => x !== "ladder" && x !== "base" && !x.startsWith("$")) : [];
      if (typeof v === "string" && extra.length > 0) {
        bareStrings.add(`colors.${k}`);
        items.push({ kind: "check", path: `colors.${k}`, source: { file: named }, what: `0.1 replaced the whole token with the bare string: the parent's ${extra.join(", ")} of ${k} were dropped; 0.2's scalar re-seeds the parent's ${k} and keeps them`, fix: `write ${extra.map((x) => `${x}: null`).join(", ")} in the child's ${k} (and the seed as base) to drop them as 0.1 did, or keep them`, entries: [] });
      }
    }
    raw = { format: raw["format"], extends: childParent.value, ...Object.fromEntries(Object.entries(raw).filter(([k]) => k !== "format")) };
  }
  // a top-level key written beside a spread of the result replaced the parent's whole key in 0.1: each thing the parent has under it that the child lacks is null in the child, or listed
  if (childParent?.data !== undefined && loaded.replaced !== undefined) {
    const pdata = childParent.data;
    for (const k of loaded.replaced) {
      const was = pdata[k];
      if (!isObj(was)) continue;
      const left: string[] = [];
      let count = 0;
      type Dict = Record<string, unknown>;
      const nulls: { into: Dict; key: string; path: string[] }[] = [];
      const mine = (isObj(raw[k]) ? (raw[k] as Record<string, unknown>) : {}) as Dict;
      const fill = (from: Dict, into: Dict, path: string[]): void => {
        for (const [key, v] of Object.entries(from).sort(([x], [y]) => (x === "when" ? 1 : 0) - (y === "when" ? 1 : 0))) {
          if (key.startsWith("$") || key === "format") continue;
          // the default value of an axis is the base, which stays
          if (from["$default"] === key) continue;
          const here = [...path, key];
          const mineV = into[key];
          if (key === "states" && isObj(v)) {
            // a state's block cannot be null: its declarations are
            const sts = (isObj(mineV) ? mineV : (into[key] = {})) as Dict;
            for (const [st, blk] of Object.entries(v)) {
              if (!isObj(blk)) continue;
              if (isObj(blk["css"])) {
                const b2 = (sts[st] = isObj(sts[st]) ? sts[st] : {}) as Dict;
                const css = (b2["css"] = isObj(b2["css"]) ? b2["css"] : {}) as Dict;
                for (const d of Object.keys(blk["css"]))
                  if (!(d in css)) {
                    css[d] = null;
                    nulls.push({ into: css, key: d, path: [...here, st, "css", d] });
                  }
              }
              if (Object.keys(blk).some((x) => x !== "css")) left.push(`${here.join(".")}.${st}`);
            }
            continue;
          }
          if (key === "when" && Array.isArray(v)) {
            // an entry that reads an axis the child nulls goes with the axis (core drops it)
            const nulledAxes = isObj(into["axes"]) ? Object.entries(into["axes"] as Dict).filter(([, a]) => a === null).map(([a]) => a) : [];
            const stays = v.filter((e) => !(isObj(e) && isObj(e["if"]) && isObj((e["if"] as Dict)["axis"]) && Object.keys((e["if"] as Dict)["axis"] as Dict).some((a) => nulledAxes.includes(a))));
            if (stays.length > 0 && mineV === undefined) left.push(here.join("."));
            continue;
          }
          if (key === "pseudo" || key === "mixins" || key === "use" || key === "extends") {
            if (mineV === undefined) left.push(here.join("."));
            continue;
          }
          if (mineV === undefined) {
            into[key] = null;
            nulls.push({ into, key, path: here });
          } else if (isObj(v) && isObj(mineV)) fill(v, mineV as Dict, here);
        }
      };
      fill(was, mine, [k]);
      // a null core refuses (a key that takes none, or a token others read) is not written: it is listed
      for (const n of nulls) {
        const probe: Dict = { format: 2, extends: "./parent.json" };
        let at = probe;
        for (const p of n.path.slice(0, -1)) at = (at[p] = {}) as Dict;
        at[n.path[n.path.length - 1]!] = null;
        const b = await build(probe as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [], file: outPath, load: async () => ({ theme: pdata, format: "json" }) } as never).catch(() => undefined);
        if (b === undefined || b.messages.some((m) => m.level === "error")) {
          delete n.into[n.key];
          left.push(n.path.join("."));
        } else count++;
      }
      raw = { ...raw, [k]: mine };
      items.push({ kind: left.length > 0 ? "unmigrated" : "done", path: k, source: { file: named }, what: `${k} is written beside a spread of the result, so 0.1 replaced the parent's ${k} whole: ${count} thing${count === 1 ? "" : "s"} of the parent that the child lacks ${count === 1 ? "is" : "are"} null in the child${left.length > 0 ? `; ${left.join(", ")} of the parent stay (a null cannot remove them here)` : ""}`, fix: left.length > 0 ? "remove them by their own entry in the written theme if 0.1's replacement mattered" : "", entries: [] });
    }
  }
  // a value put back over a null an earlier patch wrote: 0.1 replaced the parent's whole, which is `$replace: true` on the object (an axis value, a part and a component are written by the component pass); a scalar replaces by itself
  for (const path of loaded.readded ?? []) {
    if (path[0] === "components" && path[1] === "recipes") continue;
    const at = path.length === 2 && isObj(raw[path[0]!]) ? (raw[path[0]!] as Record<string, unknown>)[path[1]!] : undefined;
    if (isObj(at)) {
      (raw[path[0]!] as Record<string, unknown>)[path[1]!] = { $replace: true, ...at };
      continue;
    }
    if (path.length === 2 || (at === undefined && path.length > 2 && !isObj(raw[path[0]!]))) continue;
    items.push({ kind: "check", path: path.join("."), source: { file: named }, what: `${path.join(".")} is written again after an earlier patch removed it: 0.1 replaced the parent's whole, and 0.2 merges what is written into the parent's`, fix: "write null for what the parent has there that the new value should not keep, or $replace: true on the object", entries: [] });
  }
  if (flags.parent !== undefined && childParent === undefined)
    items.push({ kind: "check", path: "extends", source: { file: named }, what: `--parent ${flags.parent} is not used: ${loaded.standalone === true ? "the parent of extendTheme is named by no import of the file, so the theme is written as 0.1's merge of the parent and the patches" : "the file is not an extendTheme child"}`, fix: loaded.standalone === true ? "import the parent in the file (import base from \"./base.ts\") for it to be a child, or leave the theme standalone" : "remove --parent", entries: [] });
  if (loaded.standalone === true)
    items.push({ kind: "done", path: "(theme)", source: { file: named }, what: "the parent of extendTheme is named by no import of the file (a local object or an expression), so the theme is 0.1's own merge of the parent and the patches, written as a theme of its own", fix: "", entries: [] });
  // the 0.1 build config is written as the 0.2 one beside the theme (Q1219): `refract.config.ts`, TS even for a JSON theme, since it holds comments
  const configPath = join(dirname(outPath), CONFIG_FILE);
  const configShown = shownPath(o.cwd, configPath);
  let configText: string | undefined;
  let next: string[] = [];
  let migratedPlan: import("./scopes.js").Plan | undefined;
  let migratedParent: import("./scopes.js").ParentInfo | undefined;
  let naming: Naming | undefined;
  let contentGlobs: string[] = [];
  let outputs: string[] = [];
  let targetEmits: ConfigResult["targets"] = [];
  let manifestFacts: ManifestFacts | undefined;
  /** The v1 file's generated tokens the written theme's rules do not make (undefined: not known, the theme has no model). */
  let generatedGone: string[] | undefined;
  /** The rules of the written theme as built (none while it has an error). */
  let builtRules: { owner?: { kind?: string; name?: string } }[] | undefined;
  const setManifest = (b: { files?: Record<string, unknown> }): void => {
    const t = b.files?.["manifest.json"];
    if (typeof t !== "string") return;
    try {
      manifestFacts = manifestFactsOf(JSON.parse(t) as Dict, naming?.now ?? "");
    } catch {
      // a manifest that does not read leaves the names unknown, which the items say
    }
  };
  let customNaming = false;
  let removedClasses = false;
  let configFacts: NonNullable<Parameters<typeof coverage>[0]["config"]> | undefined;
  let outTargets: ConfigResult["targets"] = [];
  let scssFolders: ConfigResult["sass"] = [];
  let disabled: Set<string> = new Set();
  let styledModules: Modules | undefined;
  if (loaded.config !== undefined) {
    if (configPath === input || same(configPath, input)) return stop(`the config would replace the file being migrated (${configShown})`, "write --out <a file in another folder>");
    const others = ["refract.config.js", "refract.config.json"].filter((f) => present(join(dirname(outPath), f)));
    if (others.length > 0) return stop(`${others[0]} is a config already, and refract.config.ts would be a second one`, `remove ${others[0]}, or write --out <a file in another folder>`);
    if (!flags.force && present(configPath)) return stop(`${configShown} exists: it is not overwritten`, BESIDE);
    const migrated = await migrateConfig({ config: loaded.config, inputDir: dirname(input), outDir: dirname(outPath), themeRef: `./${basename(outPath)}`, raw: loaded.data, file: named, core: corePackage() });
    configText = migrated.text;
    next = migrated.next;
    migratedPlan = migrated.plan;
    migratedParent = migrated.parent;
    naming = migrated.naming;
    contentGlobs = migrated.contentGlobs;
    outputs = migrated.outputs;
    targetEmits = migrated.targets;
    outTargets = migrated.targets;
    scssFolders = migrated.sass;
    styledModules = migrated.styled;
    disabled = new Set(migrated.instances.filter((x) => x.comment !== undefined && !migrated.instances.some((y) => y.use === x.use && y.comment === undefined)).map((x) => x.use));
    customNaming = migrated.theme.customNaming === true;
    const live = migrated.instances.filter((x) => x.comment === undefined);
    const liveAt = new Set(live.map((x) => x.from));
    configFacts = {
      instances: live.length,
      instancesNotYet: migrated.instances.filter((x) => x.comment !== undefined).map((x) => `config.adapters[${x.from}] (${x.use})`),
      scopeEntries: migrated.plan?.entries.filter((e) => e.comment === undefined).length ?? 0,
      scopeNotYet: (migrated.plan?.entries ?? []).filter((e) => e.comment !== undefined).map((e) => `config.themes (${e.name})`),
      adapterEntries: migrated.items.filter((x) => x.kind === "done" && /^config\.adapters\[\d+\]$/.test(x.path) && liveAt.has(Number(/\[(\d+)\]/.exec(x.path)![1]))).reduce((n, x) => n + x.entries.length, 0),
    };
    items.push(...migrated.items);
    raw = withConfigKeys(raw, migrated.theme, items, named, migrated.naming?.classPrefix ?? migrated.naming?.was ?? "", result.utilityNames);
    for (const m of migrated.messages) {
      const fix = m.fix ?? "fix it in the written config";
      messages.push({ ...m, fix, file: configShown });
      items.push({ kind: "check", path: `config.${m.path === "" ? "(config)" : m.path}`, source: { file: named }, what: m.problem, fix, entries: [] });
    }
  }
  // the scripts of the nearest package.json that call 0.1's build flags (Q1222): listed, never edited
  const pkg = nearestPackage(dirname(input));
  naming ??= { was: "dt", now: resolveConfig(undefined, { ...(pkg?.json !== undefined && { packageJson: pkg.json as { name?: string } }) }).config?.prefix ?? "df" };
  if (pkg !== undefined) {
    const rel = relative(dirname(outPath), pkg.file).split(sep).join("/");
    items.push(...scriptItems(pkg, rel.startsWith("..") || isAbsolute(rel) ? "package.json" : rel));
  }
  // core's check of the written theme (the build with no adapter): its errors are report items, and the files are still written
  // the parent's own named tones are not this file's to report: a child lists no "Dropped" section
  let dropped = childParent !== undefined ? [] : result.dropped;
  // a path in a message is seen from the written theme's folder: a committed report holds no machine path
  const scrub = (t: string): string => t.split(`${dirname(outPath)}${sep}`).join("").split(`${dirname(input)}${sep}`).join("");
  if (childParent?.checked === false) {
    // the parent is not a 0.2 theme yet: core cannot read what the theme extends (the item says so)
  } else
  try {
    const built = await build(raw, { prefix: "df", adapters: [] } as never, { json: format === "json", adapters: [], file: outPath, load: parentLoader(outPath, mem?.raw) } as never);
    setManifest(built as never);
    // a tone 0.1 named that the built theme prints (a parent has it, or something reads it) is not dropped
    const printed = new Set(((built.model as { tokens?: { path: string }[] } | undefined)?.tokens ?? []).map((t) => t.path));
    dropped = dropped
      .map((d) => ({ ...d, names: d.names.filter((n) => !printed.has(`${d.token}.${n.split(":")[0]!.trim()}`)) }))
      .filter((d) => d.names.length > 0);
    const removedReaders: string[] = [];
    // core builds no model while an error stands, and the comparison of the winners reads one: a copy of the theme with each tied pair made equal (the tie is its own `overlap` item) is built instead (Q1234)
    let probeRaw: Dict = raw;
    let model: unknown = built.model;
    const tied = new Set<string>();
    for (let k = 0, last = built; model === undefined && k < 8; k++) {
      const ties = last.messages.filter((m) => m.level === "error");
      if (ties.length === 0 || ties.some((m) => m.code !== "cascade.overlap")) break;
      probeRaw = JSON.parse(JSON.stringify(probeRaw)) as Dict;
      let changed = false;
      for (const m of ties) {
        const prop = /both set (\S+) on/.exec(m.problem)?.[1];
        const first = m.sources?.[0]?.path;
        if (prop !== undefined && first !== undefined && equalise(probeRaw, m.path, first, prop)) {
          changed = true;
          const at = /^components\.([^.[]+)(?:\.parts\.([^.[]+))?/.exec(m.path);
          if (at !== null) tied.add(`${at[1]!}.${at[2] ?? "root"}|${prop}`);
        }
      }
      if (!changed) break;
      last = await build(probeRaw, { prefix: "df", adapters: [] } as never, { json: format === "json", adapters: [], file: outPath, load: parentLoader(outPath, mem?.raw) } as never);
      model = last.model;
      setManifest(last as never);
    }
    builtRules = (model as { rules?: typeof builtRules } | undefined)?.rules;
    if (v1 !== undefined) {
      // which generated tokens the written theme's rules make: the model of the written theme, or (while it has errors) of its tokens alone
      let tokenModel = model as { tokens?: { path: string }[] } | undefined;
      if (tokenModel === undefined) {
        const only: Dict = {};
        for (const k of Object.keys(raw)) if (!["components", "globals", "utilities", "elements", "scopes", "extends", "external", "modes"].includes(k)) only[k] = raw[k];
        try {
          const tb = await build(only, { prefix: "df", adapters: [] } as never, { json: format === "json", adapters: [], file: outPath, load: parentLoader(outPath, mem?.raw) } as never);
          tokenModel = tb.model as { tokens?: { path: string }[] } | undefined;
        } catch {
          // not known
        }
      }
      const ids = new Set((tokenModel?.tokens ?? []).map((t) => t.path));
      const tones = new Set(result.dropped.flatMap((d) => d.names.map((n) => `${d.token}.${n.split(":")[0]!.trim()}`)));
      generatedGone = tokenModel === undefined ? undefined : v1.report.generated.filter((g) => !ids.has(g) && !tones.has(g));
    }
    // the names need a manifest, and a theme with an error builds none: the tokens alone (no components, globals or utilities) are built for them
    if (manifestFacts === undefined) {
      const tokensOnly: Dict = {};
      for (const k of Object.keys(raw)) if (!["components", "globals", "utilities", "elements", "scopes", "extends", "external"].includes(k)) tokensOnly[k] = raw[k];
      try {
        setManifest((await build(tokensOnly, { prefix: "df", adapters: [] } as never, { json: format === "json", adapters: [], file: outPath, load: parentLoader(outPath, mem?.raw) } as never)) as never);
      } catch {
        // the names stay unknown
      }
    }
    for (const m0 of built.messages) {
      const m = { ...m0, problem: scrub(m0.problem), ...(m0.fix !== undefined && { fix: scrub(m0.fix) }) };
      // every error and every warning of the build is a check line (Q1227, B11): none is hidden; the notes are not decisions
      if (m.level === "note") {
        if (m.code === "merge.removed-condition") removedReaders.push(m.path);
        continue;
      }
      const fix = m.fix ?? "fix it in the written theme";
      messages.push({ ...m, fix, file: out });
      // a base written over a token the parent holds more under, where the parent hides nothing: the child keeps the parent's literals, as 0.1's merge of the two objects did
      if (m.code === "merge.hidden-base" && !m.problem.includes("hides") && !bareStrings.has(m.path)) {
        items.push({ kind: "done", path: m.path, source: { file: named }, what: `${m.problem}: 0.1's merge kept them the same way`, fix: "", entries: [] });
        continue;
      }
      // a warning at an entry that reads a state alias is the line of the 0.1 state that first read it (the alias was written from there)
      const alias = m.code === "cascade.hover-loses" ? /\.states\.([A-Za-z0-9]+)$/.exec(m.path)?.[1] : undefined;
      const at = alias !== undefined && result.sourceOf(`states.${alias}`) !== `states.${alias}` ? result.sourceOf(`states.${alias}`) : result.sourceOf(m.path);
      const line = loaded.locate?.(at, "key")?.line;
      const src = { file: named, ...(line !== undefined && { line }) };
      // two entries 0.2 can't order (migrate closes what 0.1's cascade decided; what is left is a pair the comparison could not close: the item names both entries and the value 0.1 showed there, Q1234)
      if (m.code === "cascade.overlap") {
        const first = m.sources?.[0]?.path;
        const prop = /both set (\S+) on/.exec(m.problem)?.[1];
        const val = (p: string | undefined): string => (p === undefined || prop === undefined ? "?" : showValue(rawValue(raw, p, prop)?.value));
        const kept = first !== undefined && prop !== undefined ? firstWhere(result.winners, probeRaw, model, [first, m.path], prop) : undefined;
        const both = [first, m.path].filter((x): x is string => x !== undefined);
        items.push({ kind: "overlap", path: m.path, source: src, what: `${m.problem}: ${first === undefined ? "" : `${first} sets ${val(first)}, `}${m.path} sets ${val(m.path)}; ${kept === undefined ? "0.1's rule order picked one of them, and 0.2 needs the combination written" : `0.1 showed ${showValue(kept.v1)} (${kept.rule.from.join(".")}) where both hold (${kept.config})`}`, fix: `${fix}${kept === undefined ? "" : `, with ${showValue(kept.v1)} to keep 0.1's look`}`, entries: both });
      }
      // a disabled look another state paints through: 0.1 printed the same when its winner there is that state's value, and then it is a check (Q1279); where 0.1 painted the disabled look over it, a changed winner
      else if (m.code === "cascade.disabled-paint") {
        const prop = /sets (\S+), which disabled doesn't/.exec(m.problem)?.[1];
        const same = prop === undefined ? undefined : firstWhere(result.winners, probeRaw, model, [m.path], prop, (c) => c.atoms.some((a) => a.kind === "self" && a.state === "disabled"));
        const equal = same === undefined || same.v2 === undefined ? undefined : JSON.stringify(same.v1) === JSON.stringify(same.v2);
        items.push({
          kind: equal === false ? "changed-winner" : "check",
          path: m.path,
          source: src,
          what: `${m.problem}${equal === true ? " (0.1 showed it the same way: its disabled rule set no such property either)" : equal === false ? ` (0.1 showed ${showValue(same!.v1)} there, 0.2 shows ${showValue(same!.v2)})` : ""}`,
          fix: `${fix}, if a disabled control should not show it`,
          entries: [],
        });
      } else items.push({ kind: "check", path: m.path === "" ? "(theme)" : m.path, source: src, what: m.level === "error" ? m.problem : `warning: ${m.problem}`, fix, entries: [] });
    }
    // the changed winners the combination entries did not close, and the three general lines (Q1235, Q1280, Q1282)
    for (const w of [...(model === undefined ? [{ kind: "check" as const, path: "components", from: ["components", "recipes"] as (string | number)[], what: "the winners of the states were not compared with 0.1's cascade: core builds no model while the written theme has errors (other than a tie of two entries, which the comparison reads past)", fix: "fix the errors, then check which state wins in each component by hand: 0.1's order is in the `states.ts` of its core, and 0.2's in the states page of the docs", entries: [] as string[] }] : compareWinners(result.winners, probeRaw, model, tied)), ...generalLines(raw)]) {
      let ln: number | undefined;
      for (let up = w.from === undefined ? undefined : formatPath(w.from); up !== undefined && ln === undefined; ) {
        ln = loaded.locate?.(up, "key")?.line;
        const cut = /(?:\.[A-Za-z0-9_-]+|\[(?:\d+|"(?:[^"\\]|\\.)*")\])$/.exec(up);
        up = cut === null ? undefined : up.slice(0, cut.index);
      }
      items.push({ kind: w.kind, path: w.path, source: { file: named, ...(ln !== undefined && { line: ln }) }, what: w.what, fix: w.fix, entries: w.entries });
    }
    // a null on an axis value (or on an axis) removes what read it: one line says which entries went (core's notes), so nothing goes unsaid
    if (removedReaders.length > 0) items.push({ kind: "done", path: "components", source: { file: named }, what: `a null on an axis value or an axis drops the ${removedReaders.length} entr${removedReaders.length === 1 ? "y" : "ies"} of the parent that read it (${removedReaders.join(", ")}): the built theme has no rule for it`, fix: "", entries: [] });
  } catch (e) {
    const problem = `the written theme could not be checked: ${e instanceof Error ? e.message : String(e)}`;
    messages.push({ code: "migrate.check-failed", level: "error", path: "", problem, fix: "report it", file: out });
    items.push({ kind: "check", path: "(theme)", source: { file: named }, what: problem, fix: "report it", entries: [] });
  }
  // a scoped child may change tokens only: with a parent that loads as a 0.2 theme, the tokens the child adds are listed (merge.scoped-structure would fail the build, ADR 0001 §9)
  const parent = migratedParent;
  if (migratedPlan !== undefined && !migratedPlan.isolate && parent?.state === "v2" && parent.file !== undefined) {
    try {
      const paths = (b: { model?: unknown }): string[] => ((b.model as { tokens?: { path: string }[] } | undefined)?.tokens ?? []).map((t) => t.path);
      const mine = await build(raw, { prefix: "df", adapters: [] } as never, { json: format === "json", adapters: [], file: outPath, load: parentLoader(outPath, mem?.raw) } as never);
      const theirs = await build(parent.data, { prefix: "df", adapters: [] } as never, { json: parent.file.endsWith(".json"), adapters: [], file: parent.file, load: parentLoader(parent.file) } as never);
      const had = new Set(paths(theirs));
      for (const p of paths(mine).filter((x) => !had.has(x)))
        items.push({ kind: "config", path: p, source: { file: named }, what: `the scoped child adds the token ${p}, which the parent ${parent.spec ?? ""} does not have: a scoped child changes tokens only, and the build fails (merge.scoped-structure)`, fix: "add it to the parent, or make the child unscoped (white-label)", entries: [] });
    } catch {
      // the parent could not be built here: the standing line of "Next steps" stands
    }
  }
  // the names the written theme prints that 0.1 printed another way (a mode's attribute, a container's class and name), with the prefix the build will use
  items.push(...namingItems(raw, naming, named));
  for (const it of items) {
    if (!/^(modes|containers|utilities)(\.|$)/.test(it.path)) continue;
    const was = naming.classPrefix ?? naming.was;
    const fill = (t: string): string => t.replace(/<was>-/g, was === "" ? "" : `${was}-`).replace(/<prefix>-/g, naming!.now === "" ? "" : `${naming!.now}-`).replace(/<prefix>/g, naming!.now);
    it.what = fill(it.what);
    it.fix = fill(it.fix);
    it.entries = it.entries.map(fill);
  }
  // a context of a v1 file stops here: the run that read the file writes its theme and lists its items in the one report
  if (job !== undefined) {
    job.done = { outPath, out, text: themeText(raw, format, format === "ts" ? corePackage() : ""), items, messages, rewrites: result.rewrites, colours: result.colours };
    return 0;
  }
  // the variables are spelled another way (Q1286): one rename item, with the pairs the written theme prints
  if (manifestFacts !== undefined && naming !== undefined && outTargets.some((t) => t.use === "css" || t.use === "scss" || t.use === "styled-components")) {
    const pairs = variableRenames(manifestFacts, naming.classPrefix ?? naming.was);
    if (pairs.length > 0)
      items.push({ kind: "rename", path: "variables", source: { file: named }, what: `the CSS variables and Sass variables are spelled another way: 0.1 printed --<prefix>-<subsystem>-<path> (colors, layout, typography), 0.2 prints --<prefix>-<namespace>-<path> in kebab case (colors -> color, layout.spacing -> spacing, typography.fontSize -> text); ${pairs.length} of the written theme's ${Object.keys(manifestFacts.tokens).length} tokens change name`, fix: "rename the variables in your own CSS, Sass and styles (--scan lists each use and migrate-classes.json maps every variable found to its 0.2 name); a Sass variable has no prefix and is read through the module (--<prefix>-color-brand is <namespace>.$color-brand)", entries: pairs.length > 40 ? [...pairs.slice(0, 40), `and ${pairs.length - 40} more (manifest.json lists every token's variable after refract build)`] : pairs });
  }
  // the instance's own folder is in the module's name
  if (styledModules !== undefined) for (const it of items) if (it.path === "theme.media") it.fix = it.fix.split("@refract-theme/styled").join(styledModules.styled);
  // 0.1's styled-components: what an app can have written and the 0.2 line of each, with this theme's names; the scan says them place by place
  const styled: StyledFacts | undefined = styledModules === undefined || manifestFacts === undefined ? undefined : { modules: styledModules, tokens: Object.keys(manifestFacts.tokens), components: manifestFacts.components, raw: result.merged ?? raw, old: loaded.data, axisClasses: result.axisClasses, guessed: items.filter((x) => x.kind === "axis-guess").map((x) => x.path) };
  const table = styled === undefined ? undefined : { ...styledTable(styled), source: { file: named } };
  if (table !== undefined) items.push(table);
  else if (styledModules !== undefined) items.push({ kind: "call-site", path: "styled.usages", source: { file: named }, what: "the lines that replace 0.1's styled-components usages are not listed, and the scan leaves out reads of a token (theme.colors.brand): the written theme has errors, so its names are not known", fix: "fix the errors and run migrate again", entries: [] });
  // the call-site scan (Q1236, Q1283): `--scan` globs, else the targets' content globs; no file is edited
  const globs = flags.scan.length > 0 ? flags.scan : contentGlobs;
  let scanned: ReturnType<typeof scan> | undefined;
  const asPosix = (p: string): string => p.split(sep).join("/");
  /** A rename entry `<0.1 file> → <0.2 file> (note)` counts when 0.2 writes a file and its path differs from 0.1's. */
  const realRename = (e: string): boolean => {
    const m = /^(.*?) → (.*?)(?: \(|$)/.exec(e);
    return m !== null && m[2] !== "no file" && m[1]!.replace(/^\.\//, "") !== m[2]!.replace(/^\.\//, "");
  };
  if (globs.length > 0) {
    // a folder that is the project itself (0.1 wrote beside the config) holds the app too: it is not an import's target. Only the files 0.1 wrote are left out of the scan, never a whole folder (B1): the rest of an output folder is the app's
    const root = (d: string): boolean => d === resolve(o.cwd) || resolve(o.cwd).startsWith(d + sep) || dirname(input).startsWith(d + sep) || d === dirname(input);
    const oldOut = new Set(outTargets.flatMap((t) => (t.outAbs === undefined ? [] : [resolve(t.outAbs)])));
    const skip = [...outputs.slice(0, 1).filter((d) => !oldOut.has(resolve(d))), resolve(dirname(outPath), "refract"), outPath, reportPath, classesPath, join(dirname(outPath), CONFIG_FILE)];
    const project = dirname(input);
    const sass = sassNames(naming.now, scssFolders[0]?.base);
    const outDirs = outTargets.flatMap((t) => {
      const scss = t.use === "scss" ? scssFolders.find((f) => f.outAbs === t.outAbs)?.base : undefined;
      return t.outAbs === undefined || root(t.outAbs) ? [] : [{ abs: asPosix(t.outAbs), rel: asPosix(relative(project, t.outAbs)), use: t.use, ...(scss !== undefined && { sass: scss }) }];
    });
    const oldNames = oldFileNames(targetEmits, loaded.data);
    const wroters = outTargets.flatMap((t) => (t.outAbs === undefined ? [] : [{ dir: asPosix(resolve(t.outAbs)), is: wroteName(t.use, t.emit, t.options, t.flags, oldNames) }]));
    // the Sass module a build of the written config has printed already (a second run): its `_guard.scss` is the mark
    const modules = scssFolders.map((f) => resolve(project, f.base, "scss")).filter((d) => present(join(d, "_guard.scss"))).map(asPosix);
    const printed = (a: string): boolean => modules.some((d) => a.startsWith(`${d}/`) && /^(?:(?:components|mixins|scopes)\/|_(?:api|theme|tokens|maps|functions|media|conditions|mixins|layers|root|structures|utilities|keyframes|globals|fonts|part|errors|guard)\.scss$)/.test(a.slice(d.length + 1)));
    const wrote = (abs: string): boolean => {
      const a = asPosix(abs);
      return printed(a) || wroters.some((w) => a.startsWith(`${w.dir}/`) && w.is(a.slice(w.dir.length + 1).split("/")[0] ?? "") && !a.slice(w.dir.length + 1).includes("/"));
    };
    scanned = scan({ globs, cwd: o.cwd, skip, wrote, names: { files: oldNames, adapters: new Set(outTargets.map((t) => t.use)), outDirs, roots: [...new Set([project, resolve(o.cwd)])].map(asPosix), disabled, sass, ...(styledModules !== undefined && { modules: styledModules }) }, ...(styled !== undefined && { styled }), was: naming.classPrefix ?? naming.was, prefix: naming.now, customNaming, utilityNames: result.utilityNames, axisClasses: result.axisClasses, raw: result.merged ?? raw, ...(manifestFacts !== undefined && { manifest: manifestFacts }) });
    // beside the places, the table holds only what no place says
    if (styled !== undefined && table !== undefined) {
      const said = new Set(scanned.items.flatMap((x) => (x.path.startsWith("calls.") && x.source.line !== undefined ? [x.path.slice("calls.".length)] : [])));
      if (said.size > 0) {
        const rest = styledTable(styled, said);
        const at = items.indexOf(table);
        if (rest.entries.length === 0) items.splice(at, 1);
        else items[at] = { ...rest, source: { file: named } };
      }
    }
    items.push(...scanned.items);
    for (const g of scanned.empty) {
      const what = `the glob ${JSON.stringify(g)} matches no file`;
      messages.push({ code: "migrate.scan-empty", level: "warning", path: "", problem: what, fix: "check the glob: it is read from the current folder", file: reportShown });
      items.push({ kind: "check", path: "scan", source: {}, what, fix: "check the glob: it is read from the current folder (a glob from a config's content is read from the config's folder)", entries: [] });
    }
  } else if (present(classesPath)) {
    // an earlier run's class map is not this run's: removed with --force (the flag that replaces what migrate wrote), else listed as stale
    if (flags.force) {
      unlinkSync(classesPath);
      removedClasses = true;
    } else items.push({ kind: "check", path: "classes", source: {}, what: `${shownPath(o.cwd, classesPath)} is from an earlier run: this run scanned nothing, so it is stale`, fix: "run with --force to remove it, or --scan to write it again", entries: [] });
  }
  const baseFile = `./${basename(outPath)}`;
  if (v1 !== undefined) {
    items.push(...v1Items(v1, named, baseFile, kids.map((k) => ({ modifier: k.modifier, context: k.context, out: k.out, file: k.file, renamed: k.renamed })), generatedGone === undefined ? undefined : { notProduced: generatedGone }));
    // a child's check line the base already has (the parent's own errors repeat in every child that extends it) is one line per child
    const baseLines = new Set(items.filter((i) => i.kind === "check" || i.kind === "unmigrated").map((i) => `${i.kind}|${i.path}`));
    for (const k of kids) {
      const same = k.items.filter((i) => (i.kind === "check" || i.kind === "unmigrated") && baseLines.has(`${i.kind}|${i.path}`));
      items.push(...k.items.filter((i) => !same.includes(i)));
      if (same.length > 0) items.push({ kind: "done", path: k.file, source: { file: k.file }, what: `${k.file} has the same ${same.length} check line${same.length === 1 ? "" : "s"} as the base (${[...new Set(same.map((i) => i.path))].join(", ")}): fix them in the base`, fix: "", entries: [] });
      messages.push(...k.messages);
    }
    if (kids.length > 0) next = [...next, `each child theme extends ${baseFile}: build it as a theme of its own (a \`themes\` entry in refract.config.ts naming the file, or refract build on it); this run wrote no config for a v1 file`];
  }
  const rewritesAll: Record<string, number> = { ...result.rewrites };
  for (const k of kids) for (const [kind, n] of Object.entries(k.rewrites)) rewritesAll[kind] = (rewritesAll[kind] ?? 0) + n;
  const coloursAll: ColourChange[] = [...result.colours, ...kids.flatMap((k) => k.colours.map((c) => ({ ...c, token: `${c.token} (${k.file})` })))];
  const ordered = orderItems(items);
  const callsListed = ordered.filter((x) => x.kind === "call-site" && true).length;
  // how many utility classes the migrated theme has: the trial build's, a theme with errors has none
  const made = new Set((builtRules ?? []).flatMap((r) => (r.owner?.kind === "utility" && r.owner.name !== undefined ? [r.owner.name] : [])));
  const counted = result.headline === undefined || made.size === 0 ? result.headline : `The migrated theme has ${made.size} utility classes. ${result.headline}`;
  const was = naming.classPrefix ?? naming.was;
  const headline = counted === undefined || was === naming.now ? counted : `${counted}. The class prefix is ${naming.now === "" ? "empty" : `${naming.now}-`} now (0.1: ${was === "" ? "none" : `${was}-`}): set prefix in refract.config.ts to keep ${was === "" ? "none" : was}`;
  const rows = coverage({ old: loaded.data, raw, rewrites: rewritesAll, items: ordered, ...(kids.length > 0 && { children: kids.length }), ...(configFacts !== undefined && { config: configFacts }), ...(loaded.child === true && { child: true }), ...(scanned !== undefined && { scan: { files: scanned.files, listed: callsListed } }), renamed: ordered.filter((x) => x.kind === "rename" && x.path.endsWith(".files")).reduce((n, x) => n + x.entries.filter(realRename).length, 0) });
  const { text: report, summary: reportSummary } = renderReportParts({ file: named, items: ordered, scan: scanned === undefined ? false : { files: scanned.files, hits: scanned.hits, empty: scanned.empty }, ...(scanned === undefined && outTargets.some((t) => t.use === "scss") && { sassScan: `refract migrate ${shown}${[["--out", flags.out], ["--axes", flags.axes], ["--parent", flags.parent]].map(([f, v]) => (v === undefined ? "" : ` ${f} ${v}`)).join("")} --scan "src/**/*.scss" --force` }), coverage: rows, ...(styledModules !== undefined && { readAsText: true }), colours: coloursAll, rewrites: rewritesAll, deltaE: options.deltaE ?? DEFAULT_DELTA_E, dropped, shades: result.shades, next, ...(headline !== undefined && { headline }), ...(result.tonesReadByUtilities === true && { tonesReadByUtilities: true }) });
  const text = themeText(raw, format, format === "ts" ? corePackage() : "");
  const written: string[] = [];
  const files: (readonly [string, string, string])[] = [[outPath, out, text], ...kids.map((k) => [k.outPath, k.out, k.text] as const), [reportPath, reportShown, report], ...(configText === undefined ? [] : [[configPath, configShown, configText] as const]), ...(scanned === undefined ? [] : [[classesPath, shownPath(o.cwd, classesPath), `${JSON.stringify({ classes: scanned.classes, variables: scanned.variables, ...(scanned.markers !== undefined && { markers: scanned.markers }) }, null, 2)}\n`] as const])];
  for (const [path, shownAs, content] of files) {
    try {
      writeAtomic(path, content);
      written.push(shownAs);
    } catch (e) {
      const done = written.length === 0 ? "nothing was written" : `${written.join(" and ")} was written`;
      return finish(1, [{ code: "cli.write-failed", level: "error", path: "", problem: `${shownAs} could not be written (${errorCode(e)}); ${done}`, fix: "check the folder's permissions and space, or write --out <path>" }]);
    }
  }
  if (!inside(realpathSync(projectRoot(o.cwd)), realpathSync(dirname(outPath)))) messages.push({ code: "migrate.outside-project", level: "note", path: "", problem: `${out} is outside the project folder (${shownPath(o.cwd, projectRoot(o.cwd))})`, file: out });
  // a theme core could not check is not "0 errors": the first line says so and the run exits 1
  const unchecked = childParent?.checked === false;
  const lines = [...(unchecked ? [`the written theme was not checked: its parent is not a 0.2 theme core can read here (see the report)`] : []), ...(headline !== undefined ? [headline] : []), `wrote ${out} (${Buffer.byteLength(text)} bytes)${kids.map((k) => `, ${k.out}`).join("")} and ${reportShown}${configText === undefined ? "" : ` and ${configShown}`}${scanned === undefined ? "" : ` and ${shownPath(o.cwd, classesPath)}`} from ${shown}`, ...(removedClasses ? [`removed ${shownPath(o.cwd, classesPath)} from an earlier run (this run scanned nothing)`] : []), reportSummary];
  const errorsIn = (f: string): boolean => messages.some((m) => m.level === "error" && m.file === f);
  if (errorsIn(out)) lines.push(`the written theme has check errors: see ${reportShown}`);
  for (const k of kids) if (errorsIn(k.out)) lines.push(`the written child theme ${k.out} has check errors: see ${reportShown}`);
  if (errorsIn(configShown)) lines.push(`the written config has check errors: see ${reportShown}`);
  const code = unchecked || messages.some((m) => m.level === "error") ? 1 : 0;
  return finish(code, messages, { out, report: reportShown, ...(kids.length > 0 && { children: kids.map((k) => k.out) }), ...(configText !== undefined && { config: configShown }), ...(scanned !== undefined && { classes: shownPath(o.cwd, classesPath) }), items: ordered }, lines, true);
}
