// The content scan (ADR 0007 decision 8, Q1008, Q1032): the files read for the custom properties they name. It is the Node side's job: core's `build` runs in a browser and never reads a disk, so the CLI hands it
// `BuildOptions.scan`. A name is found wherever it is written (`var(--x-a)`, `getPropertyValue("--x-a")`, `bg-(--x-a)`), not only inside `var(`. For a theme with `utilities` the build also asks what else the files hold (`scanText`): the utility classes, and the words an override is written with.
//
// The files (ADR 0006 decision 2, Q1083, Q1087, Q1088; Tailwind v4's rules): the PROJECT (`scanAll`) is every text file under the folder the build runs against, and a written `content` ADDS to it:
//  - the lister: in a git work tree `git ls-files -co --exclude-standard -z` run in that folder decides (tracked and untracked, never ignored, paths relative to the folder; a tracked `.storybook/` is read, `.git`
//    never; a submodule is one entry that is no file, so its files are not read). Without git, or when it fails, a walk: never `node_modules`, a dot-folder, an output folder or a build folder (`dist`, `build`, `.next`,
//    `out`), and what the folder's own `.gitignore` names. The check line names the lister (`git` or `walk`).
//  - never read, whatever the lister says: `node_modules`, `.git`, the output folders, files with a known binary extension (images, fonts, archives, lock files), a file with a NUL byte in its first 8 KB, a file over 1 MB.
//  - a written entry is a glob (a folder is its files) relative to the folder; it may point into `node_modules` or outside the folder (`../ui/src`) and is honoured there, with no size limit; a `!glob` entry leaves matching
//    files out of the whole scan; a written glob that matches nothing is reported by the caller.
// `scanContent` is the written globs alone (no project). A watch run passes a cache so a rebuild reads only the files that changed.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, existsSync, globSync, openSync, readdirSync, readFileSync, readSync, realpathSync, statSync } from "node:fs";
import { matchesGlob, relative, resolve } from "node:path";
import type { ClassUse, ScanText } from "../build.js";

export interface Scan {
  /** How many files were read. */
  files: number;
  /** The custom-property names found that start with `--<prefix>-` (`--x-space-md`), sorted, each once. */
  vars: string[];
  /** The first file each name was found in, by name. */
  where: Record<string, string>;
  /** A name that ends in `-` (`--x-size-` of a template literal): dropped, once per file and text. */
  partial: { file: string; text: string }[];
  /** The globs that matched no file, as written. */
  unmatched: string[];
  /** The files read (relative to the folder, `/` separators) with the hash of what was read (a watch run only, else ""): the watcher's sources, so an edit to one rebuilds. */
  read: { file: string; hash: string; stamp: string }[];
  /** The imports of a `fonts.css` (an `import`, an `@import` or a `<link href>`) in the files read, each with the path as written and the file (relative to the folder): the build keeps the theme's `fonts.css` when its faces go, the caller picks the ones that name the theme's own. */
  fontsImports: { file: string; spec: string }[];
  /** What listed the project's files: `git`, or `walk`. Absent for `scanContent`. */
  lister?: "git" | "walk";
}

const NAME = "[\\p{L}\\p{N}_-]";
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const GLOB = /[*?[\]{}()!]/;
const slash = (p: string): string => p.replace(/\\/g, "/");
export const BUILD_FOLDERS = ["dist", "build", ".next", "out"];
/** Files that are not project sources whatever their first bytes (binaries, and logs a tool writes while the build runs): not read at all. */
const BINARY = /\.(?:png|jpe?g|gif|webp|avif|ico|icns|bmp|tiff?|psd|woff2?|ttf|otf|eot|zip|gz|tgz|bz2|xz|7z|rar|jar|pdf|mp[34]|m4[av]|mov|avi|webm|wav|ogg|flac|wasm|exe|dll|so|dylib|node|class|sqlite3?|db|lock|lockb|tsbuildinfo|map)$|\.log(?:\.\d+)?$|(?:^|\/)(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|npm-shrinkwrap\.json)$|\.timestamp-\d+/i;
/** A path (relative to the folder) the project scan never reads, and the watcher never counts as a new file: a known binary, a log or a build's temporary file. */
export const binaryPath = (p: string): boolean => BINARY.test(slash(p));

/** `content` as globs: an entry that is a folder is the folder's files (`src` is `src/**\/*`). */
export function contentGlobs(dir: string, content: readonly string[]): string[] {
  return content.map((g) => {
    if (g.startsWith("!") || GLOB.test(g)) return g;
    try {
      if (statSync(resolve(dir, g)).isDirectory()) return `${g.replace(/\/+$/, "")}/**/*`;
    } catch {
      // not there: the glob reports it
    }
    return g;
  });
}

export const skipped = (p: string): boolean => p.split(/[\\/]/).some((s) => s === "node_modules" || s === ".git");
const clean = (p: string): string => slash(p).replace(/^\.\//, "");
const inOutput = (f: string, out: readonly string[]): boolean => out.some((o) => f === o || f.startsWith(`${o}/`));
const outputs = (skip: readonly string[]): string[] => skip.map((f) => clean(f).replace(/\/+$/, "")).filter((f) => f !== "" && f !== ".");

/** The size and modified time of a file as the scan took them. */
export const stampOf = (abs: string): string | undefined => {
  try {
    const st = statSync(abs, { bigint: true });
    return `${st.size}:${st.mtimeNs}`;
  } catch {
    return undefined;
  }
};

/** What a watch run remembers of a file, by path and prefix: it is read again only when its size or modified time changed, and never for a file that triggered the run. */
export type ScanCache = Map<string, { stamp: string; hash: string; names: string[]; partial: string[]; fonts?: string[]; text?: FileText }>;
const MAX_BYTES = 1024 * 1024;
const HEAD = 8192;
/** An import of a `fonts.css`: `import "…/fonts.css"`, `@import url(…/fonts.css)`, `<link href="…/fonts.css">`; the capture is the path as written. */
const FONTS_IMPORT = /(?:@import|\bimport\b|\bhref\s*=|\brequire\()[^\n;]*?["'`(]((?:[^"'`()\s]*\/)?fonts\.css)(?![\w.-])/g;
/** A file's text without its comments, or nothing for a Markdown file (a README line shows how to import, it does not import). */
const liveText = (file: string, text: string): string => (/\.md$/i.test(file) ? "" : text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/^[ \t]*\/\/.*$/gm, ""));
/** The `fonts.css` paths a file imports, as written. */
export function fontsSpecs(file: string, text: string): string[] {
  return [...liveText(file, text).matchAll(FONTS_IMPORT)].map((m) => m[1]!);
}

interface Listed {
  file: string;
  /** Written by the config: no size limit, no binary extension. */
  written: boolean;
}
/** The files `refract migrate` writes: reports about the project, not project text, so the scan never reads them, wherever they are (the names they quote would keep tokens from trimming). */
const MIGRATE_FILES = new Set(["migrate-report.md", "migrate-classes.json"]);
function readFiles(dir: string, list: readonly Listed[], prefix: string, unmatched: string[], cache: ScanCache | undefined): Scan {
  const lead = prefix === "" ? "--" : `--${prefix}-`;
  const re = new RegExp(`(?<!${NAME})${escape(lead)}${NAME}*`, "gu");
  const vars = new Set<string>();
  const where: Record<string, string> = {};
  const partial: Scan["partial"] = [];
  const done: Scan["read"] = [];
  const touched = new Set<string>();
  const fontsImports: Scan["fontsImports"] = [];
  let read = 0;
  for (const { file: f, written } of list) {
    if (MIGRATE_FILES.has(f.split(/[\\/]/).pop()!)) continue;
    const abs = resolve(dir, f);
    const key = `${prefix}\0${abs}`;
    let names: string[];
    let partials: string[];
    let hash: string;
    let stamp: string;
    let fonts: string[];
    try {
      const st = statSync(abs, { bigint: true });
      if (!st.isFile()) continue;
      if (!written && (st.size > BigInt(MAX_BYTES) || binaryPath(f))) continue;
      stamp = `${st.size}:${st.mtimeNs}`;
      const hit = cache?.get(key);
      if (hit !== undefined && hit.stamp === stamp) {
        ({ names, partial: partials, hash } = hit);
        fonts = hit.fonts ?? [];
      } else {
        let bytes: Buffer;
        const fd = openSync(abs, "r");
        try {
          const head = Buffer.alloc(Math.min(HEAD, Number(st.size)));
          const n = readSync(fd, head, 0, head.length, 0);
          if (head.subarray(0, n).includes(0)) continue; // not text
          bytes = Number(st.size) <= HEAD ? head.subarray(0, n) : readFileSync(abs);
        } finally {
          closeSync(fd);
        }
        names = [];
        partials = [];
        for (const m of bytes.toString("utf8").matchAll(re)) (m[0].endsWith("-") ? partials : names).push(m[0]);
        hash = cache === undefined ? "" : createHash("sha1").update(bytes).digest("hex");
        fonts = fontsSpecs(f, bytes.toString("utf8"));
        cache?.set(key, { stamp, hash, names, partial: partials, fonts });
      }
    } catch {
      continue; // a folder the glob matched, or a file that went away
    }
    touched.add(key);
    read++;
    done.push({ file: f, hash, stamp });
    for (const spec of new Set(fonts)) fontsImports.push({ file: f, spec });
    for (const name of names) {
      vars.add(name);
      where[name] ??= f;
    }
    for (const text of new Set(partials)) partial.push({ file: f, text });
  }
  // what is no longer listed is forgotten
  if (cache !== undefined) for (const k of cache.keys()) if (k.startsWith(`${prefix}\0`) && !touched.has(k)) cache.delete(k);
  return { files: read, vars: [...vars].sort(), where, partial, unmatched, read: done, fontsImports };
}

// ---- the utility classes

interface FileText {
  words: string[];
  classes: string[];
  /** What the file imports, as written. */
  imports: string[];
  /** The names that may be meant as utility classes (see `namesOf`), and the classes the file defines itself. */
  names: string[];
  defined: string[];
}
/** A file whose words are no override: styles, prose and pictures. A page is one too, unless it has a script. The classes in it count all the same. */
const NO_OVERRIDES = /\.(?:css|scss|sass|less|styl|md|txt|svg)$/i;
const noOverrides = (file: string, text: string): boolean => NO_OVERRIDES.test(file) || (/\.html$/i.test(file) && !/<script/i.test(text));
/** An import of any kind (`import`, `export … from`, `require(`, `@import`, `@use`, `<link href`, `<script src`); the capture is the path as written. */
const IMPORT = /(?:@(?:import|use|forward)\b|\bimport\b|\bfrom\b|\bhref\s*=|\bsrc\s*=|\brequire\s*\()[^\n;"'`]*["'`(]([^"'`()\s]+)/g;
/** The longest class or word looked for: a longer one counts as found. */
const LONGEST = 256;
/** What ends a run in any language's text: space, quotes, brackets and the operators no class or token path holds. Fast, and right for ASCII; a run with any other character is cut again by `TEXT_RUN`. */
const RUN = /[^\s\0"'`,;(){}[\]<>&|\\!?+*^~$#%]+/g;
/** A run of name characters and what joins them in a class or a token path (`md:p-lg`, `@card/md`, `data-state=open`, `layout.spacing.md`). */
const TEXT_RUN = /[\p{L}\p{N}_\-.:/=@]+/gu;
const SEARCHABLE = /^[\p{L}\p{N}_\-.:/=@]+$/u;
const JOIN = /[.:/=@]/;
const trimJoins = (s: string): string => s.replace(/^[.:/=@]+/, "").replace(/(?<![.:/=@])[.:/=@]+$/, "");

// ---- the places a utility class is written, for reporting a name that is none

/** Files whose names are not read for this: prose and data. */
const NOT_CODE = /\.(?:md|mdx|txt|svg|json|jsonc|ya?ml|toml|snap)$/i;
const SHEET = /\.(?:css|scss|sass|less|styl)$/i;
/** The text before a name that puts it in a class position: a `class` or `className` attribute (or its expression), a class-list call, `@apply`. */
const CLASS_AT = /(?:\bclass(?:Name)?\s*=\s*(?:"[^"]*|'[^']*|`[^`$]*|\{[^{}]*["'`][^"'`]*)|\b(?:clsx|cn|cx|classnames|classNames|twMerge)\([^()]*["'`][^"'`]*|\bclassList\.(?:add|toggle|replace)\([^()]*["'][^"']*|@apply\s[^;{}\n]*)$/;
/** The text before a name in a string of code. */
const STRING_AT = /["'`][\w\-:./@=[\] ]*$/;
/** An attribute, a property or an import whose value is no class, whatever it looks like. */
const OTHER_AT = /(?:(?:\b(?:id|name|key|href|src|for|htmlFor|type|role|title|alt|slot|is|testId|testid)|(?<![\w-])(?:data|aria)-[\w-]+)\s*[=:]\s*\{?\s*["'`][^"'`]*|\b(?:from|import)\s*\(?\s*["'][^"']*|\b(?:require|getElementById|getByTestId|createElement|define)\(\s*["'`][^"'`]*)$/;
const BACK = 300;

/** A file's code with each comment blanked to its line breaks, so the lines stay. */
const codeOf = (text: string): string => (/\/[*/]|<!--/.test(text) ? text.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|^[ \t]*\/\/.*$/gm, (m) => m.replace(/[^\n]+/g, "")) : text);
/** A name that stands alone between spaces or quotes and starts with `lead`. The literal comes first, so a file is searched for it and not tried at every character. */
const nameIn = (lead: string): RegExp => {
  const start = lead === "" ? "(?<![^\\s\"'`])" : `${escape(lead)}(?<![^\\s"'\`]${escape(lead)})`;
  return new RegExp(`${start}[^\\s"'\`<>{}(),;\\\\$]+(?=$|[\\s"'\`;]|\\$\\{)`, "gm");
};
const trimName = (s: string): string => s.replace(/[.:]+$/, "");

/** The names a file writes that could be utility classes, each once, and the classes its own selectors define (with no prefix, every word of a file that has a class position). */
function namesOf(file: string, text: string, lead: string): Pick<FileText, "names" | "defined"> {
  if (NOT_CODE.test(file) || (lead === "" ? !/class|@apply/.test(text) : !text.includes(lead))) return { names: [], defined: [] };
  const code = codeOf(text);
  const defined: string[] = [];
  const selector = new RegExp(`\\.${escape(lead)}(?:[\\p{L}\\p{N}_-]|\\\\.)*`, "gu");
  for (const m of code.match(selector) ?? []) defined.push(m.slice(1).replace(/\\(.)/g, "$1"));
  return { names: [...new Set((code.match(nameIn(lead)) ?? []).map(trimName))], defined };
}

/**
 * Where a file writes `name` as a class could be written: in a class position, or in a string of code. In a stylesheet only `@apply` counts, and with no prefix only a class position. An attribute that takes
 * no class (`id`, `data-…`) and an import are none. Asked only for a name that is no class.
 */
function placesOf(file: string, text: string, lead: string, name: string): ClassUse[] {
  const out: ClassUse[] = [];
  const code = codeOf(text);
  const sheet = SHEET.test(file);
  let line = 1;
  let at = 0;
  for (const m of code.matchAll(nameIn(lead))) {
    if (trimName(m[0]) !== name) continue;
    const end = m.index + m[0].length;
    const before = code.slice(Math.max(0, m.index - BACK), m.index);
    const inClass = CLASS_AT.test(before);
    if (!inClass && (sheet || lead === "" || !STRING_AT.test(before))) continue;
    if (OTHER_AT.test(before)) continue;
    for (; at < m.index; at++) if (code.charCodeAt(at) === 10) line++;
    // built from parts: `"x-p-" + size`, `x-p-${size}`
    const built = m[0].endsWith("-") && /^(?:\$\{|["'`]\s*\+)/.test(code.slice(end, end + 8));
    out.push({ line, ...(inClass && { inClass }), ...(built && { built }) });
  }
  return out;
}

/**
 * The words and the classes in a file's text. A word is a run of letters, digits, `-` and `_` with none beside it (`lg` in `sizes.lg`, not in `kind-lg`); a run joined by `.`, `:`, `/`, `=` or `@` is a word too,
 * whole and from each `:` and `=` on (`layout.spacing.md`). A class starts at `lead` with no name character before it and ends where no name character follows, so of `acme-p-lg:hover` both `acme-p-lg` and the
 * whole are kept, and of `acme-p-lg-x` only the whole.
 */
export function textOf(file: string, text: string, lead: string): FileText {
  const words = new Set<string>();
  const classes = new Set<string>();
  const add = (run: string): void => {
    if (!JOIN.test(run)) {
      words.add(run);
      if (run.startsWith(lead)) classes.add(run);
      return;
    }
    for (const piece of run.split(JOIN)) if (piece !== "") words.add(piece);
    for (let i = 0, n = 0; n >= 0; i += n + 1) {
      if (run.length - i <= LONGEST) {
        const word = `${/^\.\d/.test(run.slice(i)) ? "0." : ""}${trimJoins(run.slice(i))}`; // `gap: .5` is the token `0.5`
        words.add(word);
        if (word.includes(".")) words.add(word.replace(/\./g, "-")); // a component's helper reads `brand.500` as `brand-500`
      }
      n = run.slice(i).search(/[:=]/);
    }
    if (!run.includes(lead)) return;
    for (let i = 0; i < run.length; i++) {
      if ((i > 0 && !JOIN.test(run[i - 1]!)) || !run.startsWith(lead, i)) continue;
      const end = Math.min(run.length, i + LONGEST);
      for (let j = i + 1; j <= end; j++) if (j === run.length || JOIN.test(run[j]!)) classes.add(run.slice(i, j));
    }
  };
  const collect = (t: string): void => {
    // eslint-disable-next-line no-control-regex
    for (const run of t.match(RUN) ?? []) for (const part of /^[\x00-\x7f]*$/.test(run) ? [run] : (run.match(TEXT_RUN) ?? [])) add(part);
  };
  collect(text);
  // an escape in a string or a selector: `"\nacme-p-lg"`, `.acme-md\:p-lg`
  if (text.includes("\\")) collect(text.replace(/\\+[nrtfv]/g, " ").replace(/\\+/g, ""));
  return { words: noOverrides(file, text) ? [] : [...words], classes: [...classes], imports: [...new Set([...liveText(file, text).matchAll(IMPORT)].map((m) => m[1]!))], ...namesOf(file, text, lead) };
}

/**
 * What the files of a scan hold beside the variable names (`ScanText`): read a second time, only when a theme has utilities. In a watch run a file the scan did not read again is not read here either.
 * `own`: the theme's files (it, what it extends, its include files), scanned or not: their properties and values are theme data, no overrides, so only a class written in one counts.
 * `isOutput`: whether a path a file imports is in the theme's output.
 */
export function scanText(dir: string, read: Scan["read"], prefix: string, o: { own?: readonly string[]; isOutput?: (spec: string, file: string) => boolean; cache?: ScanCache | undefined; report?: boolean } = {}): ScanText {
  const words = new Set<string>();
  const classes = new Set<string>();
  const themeClasses = new Set<string>();
  let imports = false;
  const uses: { name: string; file: string }[] = [];
  const defined = new Set<string>();
  const lead = prefix === "" ? "" : `${prefix}-`;
  const textIn = (abs: string): FileText | undefined => {
    const entry = o.cache?.get(`${prefix}\0${abs}`);
    if (entry?.text !== undefined) return entry.text;
    try {
      const text = textOf(abs, readFileSync(abs, "utf8"), lead);
      if (entry !== undefined) entry.text = text;
      return text;
    } catch {
      return undefined; // it went away since the scan
    }
  };
  const real = (abs: string): string => (existsSync(abs) ? realpathSync(abs) : abs);
  const own = new Set((o.own ?? []).map((f) => real(resolve(dir, f))));
  for (const abs of own) for (const c of textIn(abs)?.classes ?? []) themeClasses.add(c);
  for (const { file } of read) {
    const abs = resolve(dir, file);
    if (own.size > 0 && own.has(real(abs))) continue;
    const found = textIn(abs);
    if (found === undefined) continue;
    for (const w of found.words) words.add(w);
    for (const c of found.classes) classes.add(c);
    for (const name of found.names) uses.push({ name, file });
    for (const c of found.defined) defined.add(c);
    imports ||= o.isOutput !== undefined && found.imports.some((spec) => o.isOutput!(spec, file));
  }
  const holds = (s: string, ...sets: ReadonlySet<string>[]): boolean => s.length > LONGEST || !SEARCHABLE.test(s) || sets.some((x) => x.has(s));
  return { files: read.length, classes, themeClasses, imports, ...(o.report !== false && { uses, defined, places: (file: string, name: string) => placesOf(file, readFileSync(resolve(dir, file), "utf8"), lead, name) }), has: (name) => holds(name, classes, themeClasses), word: (text) => holds(trimJoins(text), words) };
}

/** The files the written globs name (relative to `dir`, `..` allowed), and the globs that matched none; `!` entries are returned as matchers. */
function writtenFiles(dir: string, content: readonly string[], skip: readonly string[]): { files: string[]; unmatched: string[]; negated: string[] } {
  const globs = contentGlobs(dir, content);
  const negated = globs.filter((g) => g.startsWith("!")).map((g) => clean(g.slice(1)));
  const out = outputs(skip);
  const files = new Set<string>();
  const unmatched: string[] = [];
  for (const glob of globs.filter((g) => !g.startsWith("!"))) {
    const entry = clean(glob);
    // an entry that names node_modules (or .git) is honoured there; any other never walks into them
    const into = entry.split("/").includes("node_modules");
    const found = globSync(entry, { cwd: dir, exclude: (p: string) => (into ? false : skipped(String(p))) }).map(slash).filter((f) => (into || !skipped(f)) && !inOutput(f, out) && !negated.some((x) => matchesGlob(f, x)));
    if (found.length === 0) unmatched.push(glob);
    for (const f of found) files.add(f);
  }
  return { files: [...files], unmatched, negated };
}

/** The written `content` alone: expands the globs (a `!` entry leaves files out; `skip` are the output folders), reads each text file once and collects the `--<prefix>-…` names in it. */
export function scanContent(dir: string, content: readonly string[], prefix: string, skip: readonly string[] = [], cache?: ScanCache): Scan {
  const w = writtenFiles(dir, content, skip);
  return readFiles(dir, w.files.sort().map((file) => ({ file, written: true })), prefix, w.unmatched, cache);
}

// ---- the project

/** A `.gitignore` as a test of a path (relative to the folder, `/` separators); the folder's own file only. A pattern it cannot read as a glob matches nothing (that path stays watched or scanned). */
export function gitignore(dir: string): (rel: string, isDir: boolean) => boolean {
  let text: string;
  try {
    text = readFileSync(resolve(dir, ".gitignore"), "utf8");
  } catch {
    return () => false;
  }
  const rules = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+$/, ""))
    // a pattern with `{`, `}` or `\` means something to git that a glob does not: it is not read here, so what it covers stays watched and scanned
    .filter((l) => l !== "" && !l.startsWith("#") && !/[{}\\]/.test(l))
    .map((l) => {
      const neg = l.startsWith("!");
      let p = neg ? l.slice(1) : l;
      const dirOnly = p.endsWith("/");
      p = p.replace(/\/+$/, "");
      const anchored = p.startsWith("/") || p.includes("/");
      return { neg, dirOnly, anchored, pattern: p.replace(/^\//, "") };
    });
  // an ignored folder is not entered, so only the path itself is tested; a pattern with no slash names a basename at any depth
  return (rel, isDir) => {
    let ignored = false;
    for (const r of rules) {
      if (r.dirOnly && !isDir) continue;
      const hit = r.anchored ? matchesGlob(rel, r.pattern) : matchesGlob(rel.slice(rel.lastIndexOf("/") + 1), r.pattern);
      if (hit) ignored = !r.neg;
    }
    return ignored;
  };
}

const hiddenWalk = (p: string): boolean => p.split("/").some((s) => s === "node_modules" || s.startsWith(".") || BUILD_FOLDERS.includes(s));

/** The folders a walk reads: never `node_modules`, a dot-folder, a build folder, an output folder or an ignored one. */
function walk(dir: string, skip: readonly string[]): { files: string[]; folders: string[] } {
  const out = outputs(skip);
  const ignored = gitignore(dir);
  const files: string[] = [];
  const folders: string[] = [];
  const go = (rel: string): void => {
    let entries;
    try {
      entries = readdirSync(rel === "" ? dir : resolve(dir, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const f = rel === "" ? e.name : `${rel}/${e.name}`;
      if (hiddenWalk(f) || inOutput(f, out)) continue;
      if (e.isDirectory()) {
        if (ignored(f, true)) continue;
        folders.push(f);
        go(f);
      } else if (e.isFile() && !ignored(f, false)) files.push(f);
    }
  };
  go("");
  return { files: files.sort(), folders };
}

/** The ledger a build keeps in its folder: the paths it wrote, one a line. */
const LEDGER = ".refract-files";
/**
 * The files a Refract build wrote, by the ledger in their folder (`.refract-files`): an old `out` keeps its ledger, so its files are no app reading variable names. Only the files the ledger lists are left out, never
 * the folder: a file of yours beside them is read.
 */
function written(dir: string, files: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const folder of new Set(files.map((f) => f.slice(0, Math.max(0, f.lastIndexOf("/")))))) {
    let text: string;
    try {
      text = readFileSync(resolve(dir, folder, LEDGER), "utf8");
    } catch {
      continue;
    }
    for (const p of text.split("\n").map((l) => l.replace(/\r$/, ""))) if (p !== "" && p !== LEDGER && !p.startsWith("/") && !p.split("/").some((x) => x === ".." || x === "." || x === "")) out.add(folder === "" ? p : `${folder}/${p}`);
  }
  return out;
}
/** `files` without the ones a build's ledger lists. */
const withoutWritten = (dir: string, files: string[]): string[] => {
  const own = written(dir, files);
  return own.size === 0 ? files : files.filter((f) => !own.has(f));
};

/** The project's files and what listed them. `git ls-files -co --exclude-standard -z` in a git work tree (paths below the folder), else a walk. */
export function projectFiles(dir: string, skip: readonly string[] = []): { files: string[]; lister: "git" | "walk" } {
  const out = outputs(skip);
  try {
    const text = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: dir, stdio: ["ignore", "pipe", "ignore"], maxBuffer: 512 * 1024 * 1024 }).toString("utf8");
    const files = [...new Set(text.split("\0").filter((f) => f !== ""))].filter((f) => !skipped(f) && !inOutput(f, out)).sort();
    return { files: withoutWritten(dir, files), lister: "git" };
  } catch {
    return { files: withoutWritten(dir, walk(dir, skip).files), lister: "walk" };
  }
}

/** The folders a watcher stands in for the project scan: every folder a walk reaches (an empty one too, so a file made in it is seen), and those of the listed files. */
export function projectFolders(dir: string, skip: readonly string[], listed: readonly string[]): string[] {
  const all = new Set<string>(walk(dir, skip).folders.map((f) => resolve(dir, f)));
  for (const f of listed) {
    const i = f.lastIndexOf("/");
    if (i > 0) all.add(resolve(dir, f.slice(0, i)));
  }
  all.add(resolve(dir));
  return [...all];
}

/**
 * The whole scan: the project's text files plus the written globs, minus the `!` entries. `cache` is a watch run's. `leave` are the files that are no reader of a name: the theme sources and the config
 * (a name in a comment there says nothing about the app); a file a written glob names is still read.
 */
export function scanAll(dir: string, content: readonly string[], prefix: string, skip: readonly string[] = [], cache?: ScanCache, leave: readonly string[] = []): Scan {
  const project = projectFiles(dir, skip);
  // by real path: a loader reports the files it read as the system names them (`/private/var` for `/var`), the lister as the folder holds them
  const real = (p: string): string => {
    try {
      return realpathSync(p);
    } catch {
      return resolve(p);
    }
  };
  const root = real(dir);
  const away = new Set(leave.map((f) => slash(relative(root, real(resolve(dir, f))))));
  const w = writtenFiles(dir, content, skip);
  const seen = new Set<string>();
  const list: Listed[] = [];
  for (const file of w.files.sort()) {
    seen.add(file);
    list.push({ file, written: true });
  }
  for (const file of project.files) if (!seen.has(file) && !away.has(file) && !w.negated.some((x) => matchesGlob(file, x))) list.push({ file, written: false });
  list.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  return { ...readFiles(dir, list, prefix, w.unmatched, cache), lister: project.lister };
}

/** Whether a path (relative to the folder) is one the project scan never reads, so a new file at it is no change: under `node_modules` or a dot-folder, or a known binary or temporary file. */
export const notProject = (p: string): boolean => p.split(/[\\/]/).some((s) => s === "node_modules" || s.startsWith(".")) || binaryPath(p) || MIGRATE_FILES.has(p.split(/[\\/]/).pop()!);
