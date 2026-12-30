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
import type { ScanText } from "../build.js";
import { classPlaces, nameIn, nestedRoots, NOT_CODE, trimName } from "./unknown.js";
import type { Place } from "./unknown.js";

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
  /** The words that every time stand before `:` or `=` and a literal (`padding: 8`), and those literals. */
  literals: ReadonlyMap<string, readonly string[]>;
  classes: string[];
  /** What the file imports, as written. */
  imports: string[];
  /** The names that may be meant as utility classes (see `namesOf`), the classes the file defines itself and those it nests under. */
  names: string[];
  defined: string[];
  roots: string[];
}
/** A file whose words are no override: styles, prose, data, pictures and the token types the build writes (every step of the theme is in them). A page is one too, unless it has a script. The classes in it count all the same. */
const NO_OVERRIDES = /\.(?:css|scss|sass|less|styl|md|txt|jsonc?|svg|tokens\.d\.ts)$/i;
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

// ---- a name and the literal after it

/** A `:` or `=` and what may be a literal after it: rarer than the names, so a file is searched for it and the name is read backwards. */
const SIGN = /[:=]\s*(?=["'\d.+{-]|(?:true|false|null|undefined)\b)/g;
/** What stands before a name that is a member (`o.padding =`) or a bound attribute (`:padding=`, `[padding]=`), whose string is code; and any other name character. */
const NOT_A_NAME = /[^\0-\x7f]|[\w$.?:@#\\[*-]/;
const STRING = /"([^"\\\n]*)"|'([^'\\\n]*)'/y;
const WORD = /(?:true|false|null|undefined)\b/y;
/** A number of a language or of a stylesheet (`8`, `.5rem`, `100%`, `2xl`). */
const FIGURE = /[+-]?(?:\d\w*(?:\.\d\w*)?|\.\d\w*)%?/y;
const PURE = /^[+-]?(?:0[xob]\w+|[\d_.]+(?:e\d+)?n?)$/i;
const BLANK = /(?:\s+|\/\*[^]*?\*\/|\/\/[^\n]*)/y;
const match = (re: RegExp, text: string, at: number): RegExpExecArray | null => ((re.lastIndex = at), re.exec(text));
/** Past the spaces and the comments. */
const past = (text: string, at: number): number => {
  for (let m; (m = match(BLANK, text, at)) !== null; ) at += m[0].length;
  return at;
};
/** The literal at `at`, when nothing after it could make another value of it (`"l" + x`, `8 ? a : b`): else undefined. `attribute`: right after a `=`, as markup writes it. */
function literalAt(text: string, at: number, attribute: boolean): string | undefined {
  if (text[at] === "{") {
    const start = past(text, at + 1);
    const m = match(STRING, text, start) ?? match(WORD, text, start) ?? match(FIGURE, text, start);
    return attribute && m !== null && text[past(text, start + m[0].length)] === "}" ? (m[1] ?? m[2] ?? m[0]) : undefined;
  }
  const string = match(STRING, text, at);
  const m = string ?? match(WORD, text, at) ?? match(FIGURE, text, at);
  if (m === null) return undefined;
  const value = m[1] ?? m[2] ?? m[0];
  const end = at + m[0].length;
  // a template's hole is code
  if (string !== null && /[{}$`]|<%/.test(value)) return undefined;
  // a unit makes it a stylesheet's, whatever follows
  if (string === null && /^[+\-.\d]/.test(value) && !PURE.test(value)) return /[\w.$/-]/.test(text[end] ?? "") ? undefined : value;
  const next = past(text, end);
  const rest = text[next] ?? "";
  if (rest === "" || /[,;})\]`]/.test(rest) || (next > end && /[\w"']/.test(rest))) return value;
  if (attribute && string !== null && (/[>{:@#\w]/.test(rest) || text.startsWith("/>", next))) return value;
  return text.startsWith("!important", next) ? value : undefined;
}
/** How often each name stands before a literal, and the literals, as an override may spell them (`.5` is the token `0.5`, or `0-5`). */
function literalsOf(text: string): Map<string, { count: number; values: Set<string> }> {
  const out = new Map<string, { count: number; values: Set<string> }>();
  for (const m of text.matchAll(SIGN)) {
    let end = m.index;
    while (end > 0 && /\s/.test(text[end - 1]!)) end--;
    const quote = /["']/.exec(text[end - 1] ?? "")?.[0];
    if (quote !== undefined) end--;
    let start = end;
    while (start > 0 && /[A-Za-z]/.test(text[start - 1]!)) start--;
    if (start === end || !/[a-z]/.test(text[start]!)) continue;
    const name = text.slice(start, end);
    if (quote !== undefined && text[--start] !== quote) continue;
    if (start > 0 && NOT_A_NAME.test(text[start - 1]!)) continue;
    let i = start - 1;
    while (i >= 0 && /\s/.test(text[i]!)) i--;
    const before = text[i] ?? "";
    // a quoted name is a key only at the start of an entry (`a ? "padding" : 8` is a value)
    if (quote === undefined ? /[?.:[&|]/.test(before) : !/[{,]/.test(before)) continue;
    const value = literalAt(text, m.index + m[0].length, m[0] === "=" && end === m.index);
    if (value === undefined) continue;
    let own = out.get(name);
    if (own === undefined) out.set(name, (own = { count: 0, values: new Set() }));
    own.count++;
    const number = PURE.test(value) ? String(Number(value.replace(/_|n$/g, ""))) : value;
    for (const v of [value, number]) own.values.add(v).add(v.replace(/\./g, "-"));
  }
  return out;
}

// ---- the names that may be meant as utility classes

/** The names a file writes that could be utility classes, each once, the classes its own selectors define and those it nests under. With no prefix, the names are those of a file that has a class position. */
function namesOf(file: string, text: string, lead: string): Pick<FileText, "names" | "defined" | "roots"> {
  if (NOT_CODE.test(file) || !text.includes(lead)) return { names: [], defined: [], roots: [] };
  const defined: string[] = [];
  const selector = new RegExp(`\\.${escape(lead)}(?:[\\p{L}\\p{N}_-]|\\\\.)*`, "gu");
  for (const m of text.match(selector) ?? []) defined.push(m.slice(1).replace(/\\(.)/g, "$1"));
  const writes = lead !== "" || /class|@apply|\b(?:clsx|cn|cx|twMerge|twJoin|cva|tv)\(/i.test(text);
  return { names: writes ? [...new Set((text.match(nameIn(lead)) ?? []).map(trimName))] : [], defined, roots: /&[-_]/.test(text) ? nestedRoots(text, lead) : [] };
}

/**
 * The words and the classes in a file's text. A word is a run of letters, digits, `-` and `_` with none beside it (`lg` in `sizes.lg`, not in `kind-lg`); a run joined by `.`, `:`, `/`, `=` or `@` is a word too,
 * whole and from each `:` and `=` on (`layout.spacing.md`). A class starts at `lead` with no name character before it and ends where no name character follows, so of `acme-p-lg:hover` both `acme-p-lg` and the
 * whole are kept, and of `acme-p-lg-x` only the whole.
 */
export function textOf(file: string, text: string, lead: string): FileText {
  const words = new Set<string>();
  const classes = new Set<string>();
  /** The names before a literal in the text being read, less one for each time they are met. */
  let named: ReturnType<typeof literalsOf> = new Map();
  const word = (s: string): void => {
    words.add(s);
    const own = named.get(s);
    if (own !== undefined) own.count--;
  };
  const add = (run: string): void => {
    if (!JOIN.test(run)) {
      word(run);
      if (run.startsWith(lead)) classes.add(run);
      return;
    }
    for (const piece of run.split(JOIN)) if (piece !== "") word(piece);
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
  let literals = new Map<string, string[]>();
  const quiet = noOverrides(file, text);
  const collect = (t: string): void => {
    const first = words.size === 0;
    const met = new Set(quiet ? [] : words);
    named = quiet ? named : literalsOf(t);
    // eslint-disable-next-line no-control-regex
    for (const run of t.match(RUN) ?? []) for (const part of /^[\x00-\x7f]*$/.test(run) ? [run] : (run.match(TEXT_RUN) ?? [])) add(part);
    // read again without the escapes: a name open in either reading is open
    literals = new Map([...named].filter(([name, x]) => x.count === 0 && (first || literals.has(name) || !met.has(name))).map(([name, x]) => [name, [...x.values]]));
  };
  collect(text);
  // an escape in a string or a selector: `"\nacme-p-lg"`, `.acme-md\:p-lg`
  if (text.includes("\\")) collect(text.replace(/\\+[nrtfv]/g, " ").replace(/\\+/g, ""));
  return { words: quiet ? [] : [...words], literals, classes: [...classes], imports: [...new Set([...liveText(file, text).matchAll(IMPORT)].map((m) => m[1]!))], ...namesOf(file, text, lead) };
}

/** A utility family's properties and what they take, as the manifest has them. */
export interface OverrideTable {
  properties: Readonly<Record<string, string>>;
  values: readonly { properties: readonly string[]; values: readonly string[] }[];
}
/** The names the files write that could be utility classes, and where. */
export interface Written {
  uses: readonly { name: string; file: string }[];
  defined: ReadonlySet<string>;
  roots: ReadonlySet<string>;
  /** The names one file writes as classes (the file is read for it). */
  places: (file: string) => Map<string, Place[]>;
}

/**
 * What the files of a scan hold beside the variable names (`ScanText`): read a second time, only when a theme has utilities. In a watch run a file the scan did not read again is not read here either.
 * `own`: the theme's files (it, what it extends, its include files), scanned or not: their properties and values are theme data, no overrides, so only a class written in one counts.
 * `isOutput`: whether a path a file imports is in the theme's output. `prefixed`: only the names that start with the prefix are asked for, so a file without one is left out.
 */
export function scanText(dir: string, read: Scan["read"], prefix: string, o: { own?: readonly string[]; isOutput?: (spec: string, file: string) => boolean; cache?: ScanCache | undefined; prefixed?: boolean } = {}): ScanText & { written: Written; causeOf: (family: OverrideTable) => string | undefined } {
  /** The words, and those that no file writes but before a literal, with the literals. */
  const words = new Set<string>();
  const literals = new Map<string, Set<string>>();
  const classes = new Set<string>();
  const themeClasses = new Set<string>();
  const texts: [file: string, text: FileText][] = [];
  let imports = false;
  const uses: { name: string; file: string }[] = [];
  const defined = new Set<string>();
  const roots = new Set<string>();
  const lead = prefix === "" ? "" : `${prefix}-`;
  const textIn = (abs: string): FileText | undefined => {
    const entry = o.cache?.get(`${prefix}\0${abs}`);
    if (entry?.text !== undefined) return entry.text;
    try {
      const source = readFileSync(abs, "utf8");
      if (o.prefixed === true && !source.includes(lead)) return undefined;
      const text = textOf(abs, source, lead);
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
    texts.push([file, found]);
    for (const w of found.words) if (!found.literals.has(w)) words.add(w);
    for (const [w, values] of found.literals) {
      let all = literals.get(w);
      if (all === undefined) literals.set(w, (all = new Set()));
      for (const v of values) all.add(v);
    }
    for (const c of found.classes) classes.add(c);
    for (const name of found.names) uses.push({ name, file });
    for (const c of found.defined) defined.add(c);
    for (const c of found.roots) roots.add(c);
    imports ||= o.isOutput !== undefined && found.imports.some((spec) => o.isOutput!(spec, file));
  }
  /** One place that says the files override a property of the family: a file with the property and a value of it (`src/App.tsx: padding, lg`), or one file for each, or the property beside a class of it. */
  const causeOf = ({ properties, values }: OverrideTable): string | undefined => {
    const words = texts.map(([file, t]) => ({ file, words: new Set(t.words), literals: t.literals }));
    let apart: string | undefined;
    for (const set of values)
      for (const p of set.properties) {
        const takes = (v: string): boolean => set.values.includes(v);
        const may = words.filter((x) => x.words.has(p) && (!x.literals.has(p) || x.literals.get(p)!.some(takes)));
        for (const x of may) {
          const value = x.literals.get(p)?.find(takes) ?? set.values.find((v) => x.words.has(v));
          if (value !== undefined) return `${x.file}: ${p}, ${value}`;
        }
        if (may.length === 0 || apart !== undefined) continue;
        for (const x of words) {
          const value = set.values.find((v) => x.words.has(v));
          if (value !== undefined) {
            apart = `${may[0]!.file}: ${p}; ${x.file}: ${value}`;
            break;
          }
        }
        const start = new RegExp(`^${escape(lead)}(?:.*:)?-?${escape(properties[p]!)}(?:-|$)`);
        if (apart === undefined && [...classes, ...themeClasses].some((c) => start.test(c))) apart = `${may[0]!.file}: ${p}`;
      }
    return apart;
  };
  const holds = (s: string, ...sets: { has(s: string): boolean }[]): boolean => s.length > LONGEST || !SEARCHABLE.test(s) || sets.some((x) => x.has(s));
  return { files: read.length, classes, themeClasses, imports, causeOf, written: { uses, defined, roots, places: (file) => classPlaces(file, readFileSync(resolve(dir, file), "utf8"), lead) }, has: (name) => holds(name, classes, themeClasses), word: (text) => holds(trimJoins(text), words, literals), literals: (text) => (words.has(text) ? undefined : literals.get(text)) };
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
