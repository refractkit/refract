// `refract import <file>` (ADR 0009 decision 3, Q265, Q1155, Q1169–Q1173; step 212).
//
// `import` is core's verb: each installed importer package declares its kind and file patterns (`"refract": { "importers": [{ "kind", "patterns" }] }`), the bin runs the one whose pattern
// matches the file's name, `--with <kind>` overrides, and no match (or two) is an error naming the packages. An importer is loaded only when it is run: its entry stays inside its package, its
// CommonJS build is read first (as an adapter's is), and its main export, called as `(input, options) → { raw, messages, themes?, pins? }`, is the default export (a compiled `exports.default`
// too). The input is `{ resolver, files }`: the file as text, and every file its `$ref`s name. A `$ref` is a relative path to a regular file whose real path is inside the project folder (the one
// with `refract.config.*`, or the nearest `package.json`) and at most 50 MB; an absolute path, a URL or anything else is refused, with no content echoed. `options` is `{ load, file }`: the
// loader of `extends` (the one `build` uses) and the file the raw theme is written to; `extendsFrom` says where a relative `extends` leads from the written files.
// The result is checked before anything is written: it must be `{ raw: object, messages: array }`, and the raw theme goes through core's check (the build with no adapters). A message with level
// error writes nothing (exit 1). The raw theme is written as JSON or TS (by `--out`'s extension), atomically; the `themes` children as `theme.<name>.json|ts` beside it, never into the config.
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "../build.js";
import { checkConfig } from "../config.js";
import type { Message } from "../config.js";
import { importerCodes, importers, matchesPattern, packageDir } from "./commands.js";
import type { ImporterEntry } from "./commands.js";
import { makeLoad } from "./extends-loader.js";
import { CONFIG_FILES, configFileOf, loadConfig } from "./config.js";
import { entryOf, nativeImport } from "./project.js";

/** One child theme's `themes` entry, in the syntax of the config the project has. */
const childLine = (root: string, name: string, c: { route: unknown; selector?: unknown }, file: string): string => {
  const j = JSON.stringify;
  return configFileOf(root).json
    ? `  { "name": ${j(name)}, "route": ${j(c.route)}${c.selector !== undefined ? `, "selector": ${j(c.selector)}` : ""}, "theme": ${j(file)} },`
    : `  { name: ${j(name)}, route: ${j(c.route)}${c.selector !== undefined ? `, selector: ${j(c.selector)}` : ""}, theme: ${j(file)} },`;
};

/** The closing line that says where the theme goes, in the syntax of the config the project has. */
const configLine = (root: string, name: string, out: string): string => {
  const { file, json } = configFileOf(root);
  const n = JSON.stringify(name);
  return `next: add it to ${file}: ${json ? `"themes": [{ "name": ${n}, "theme": ${JSON.stringify(`./${out}`)} }]` : `themes: [{ name: ${n}, theme: ${JSON.stringify(`./${out}`)} }]`}`;
};

/** The name of the config's first theme of its own (an entry with no route), else `main`. */
const themeName = (themes: unknown): string => {
  const own: unknown = Array.isArray(themes) ? themes.find((t) => isObj(t) && t["route"] === undefined && typeof t["name"] === "string") : undefined;
  return isObj(own) ? (own["name"] as string) : "main";
};


/** The config's `messages` levels over import's own messages: an error is never lowered, `"off"` drops the message (core's rule, kept local: cli/ reaches core only through ../index.js). */
function effectiveLevels(messages: readonly Message[], levels: Readonly<Record<string, string>>): Message[] {
  const out: Message[] = [];
  for (const m of messages) {
    const wanted = Object.prototype.hasOwnProperty.call(levels, m.code) ? levels[m.code] : undefined;
    const level = wanted !== undefined && m.level !== "error" ? wanted : m.level;
    if (level === "off") continue;
    out.push(level === m.level ? m : ({ ...m, level } as Message));
  }
  return out;
}


/** What `import` needs from the bin: the messages-and-summary printer, and the core's package name for the TS form. */
export interface ImportHooks {
  json: boolean;
  finish: (code: number, messages: Message[], result?: unknown, summary?: string) => number;
  core: () => string;
}

export const IMPORT_HELP = `usage: refract import <file> [--with <kind>] [--out <path>] [--format json|ts] [--force] [--json]

Reads a file with the importer whose pattern matches its name (an installed package that declares "refract": { "importers" }) and writes the raw theme it returns.
  --with <kind>   run the importer of that kind on any file
  --out <path>    the file to write; its extension (.json or .ts) is the format. Default: theme.json, or theme.ts with --format ts, the names build reads
  --format <f>    json or ts (it must agree with --out's extension)
  --force         replace an existing output
  --json          one JSON envelope on stdout
A theme the file adds as a child (a brand, an island) is written beside the output as theme.<name>.json (or .ts); the line to add to themes in refract.config.ts is printed.
An edit another tool made to a value that is generated is pinned into the raw theme, one line each with how to undo it.
`;

interface ImportFlags {
  file?: string;
  with?: string;
  format?: "json" | "ts";
  out?: string;
  force: boolean;
  json: boolean;
}

const usage = (problem: string, fix: string): Message => ({ code: "cli.usage", level: "error", path: "", problem, fix });
const MAX_BYTES = 50 * 1024 * 1024;

/** The flags of `import`; the first one it does not know, or a missing value, is a usage error. */
function importFlags(args: readonly string[]): ImportFlags | string {
  const f: ImportFlags = { force: false, json: false };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    const value = (name: string): string | undefined => (a === name ? args[++i] : a.slice(name.length + 1));
    if (a === "--force") f.force = true;
    else if (a === "--json") f.json = true;
    else if (a === "--with" || a.startsWith("--with=")) {
      const v = value("--with");
      if (v === undefined || v === "" || v.startsWith("-")) return "--with needs the kind of the importer to run (for example dtcg)";
      f.with = v;
    } else if (a === "--format" || a.startsWith("--format=")) {
      const v = value("--format");
      if (v !== "json" && v !== "ts") return `--format takes json or ts${v === undefined ? "" : `, not ${v}`}`;
      f.format = v;
    } else if (a === "--out" || a.startsWith("--out=")) {
      const v = value("--out");
      if (v === undefined || v === "" || v.startsWith("-")) return "--out needs the path of the file to write";
      f.out = v;
    } else if (a.startsWith("-")) return `unknown option ${a}`;
    else if (f.file === undefined) f.file = a;
    else return `unexpected argument ${a}: import takes one file`;
  }
  return f;
}

/** The project folder of `cwd`: the nearest folder above it (or itself) with `refract.config.*` or a `package.json`; `cwd` when there is none. */
export function projectRoot(cwd: string): string {
  for (let d = resolve(cwd); ; d = dirname(d)) {
    if (existsSync(join(d, "package.json")) || CONFIG_FILES.some((f) => existsSync(join(d, f)))) return d;
    if (dirname(d) === d) return resolve(cwd);
  }
}

const installedLine = (all: readonly ImporterEntry[]): string => all.map((i) => `${i.kind} (${i.name})`).join(", ");

/** Picks the importer: `--with <kind>`, else the one package whose pattern matches the file's name. An error message when there is none or more than one. */
function pick(all: readonly ImporterEntry[], file: string, kind: string | undefined): ImporterEntry | Message {
  const name = basename(file);
  if (kind !== undefined) {
    const of = all.filter((i) => i.kind === kind);
    if (of.length === 0)
      return usage(`no installed importer has the kind ${kind}${all.length === 0 ? " (none is installed)" : `: the installed ones are ${installedLine(all)}`}`, all.length === 0 ? "install an importer package, for example @refractkit/dtcg-import" : "write --with <kind> with one of those");
    if (new Set(of.map((i) => i.name)).size > 1) return usage(`the kind ${kind} is declared by ${[...new Set(of.map((i) => i.name))].join(" and ")}`, "remove one of them from the project's dependencies");
    return of[0]!;
  }
  const hit = all.filter((i) => i.patterns.some((p) => matchesPattern(p, name)));
  const packages = [...new Set(hit.map((i) => i.name))];
  if (packages.length === 1) return hit[0]!;
  if (packages.length > 1) return usage(`${name} matches the importers of ${packages.join(" and ")}`, `choose one: refract import ${name} --with ${[...new Set(hit.map((i) => i.kind))].join(" or --with ")}`);
  return usage(
    `no installed importer reads ${name}${all.length === 0 ? " (none is installed)" : `: the installed ones are ${all.map((i) => `${i.kind} for ${i.patterns.join(", ")} (${i.name})`).join("; ")}`}`,
    all.length === 0 ? "install an importer package, for example @refractkit/dtcg-import" : "name the file as an importer expects, or write --with <kind> to run one on this file",
  );
}

/** What a resolver's modifiers say about its files: the `modifier=context` pairs that name each file its sets do not. */
function modeRefs(doc: unknown): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (!isObj(doc) || !isObj(doc["modifiers"])) return out;
  const inSets = refsOf(doc["sets"] ?? {});
  for (const [m, mod] of Object.entries(doc["modifiers"])) {
    if (!isObj(mod) || !isObj(mod["contexts"])) continue;
    for (const [c, sources] of Object.entries(mod["contexts"])) for (const ref of refsOf(sources)) if (!inSets.has(ref)) out.set(ref, [...(out.get(ref) ?? []), `${m}=${c}`]);
  }
  return out;
}

const parsed = (file: string): unknown => {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return undefined; // not there, or not JSON
  }
};

/** A `themes` entry of the project's config that names its theme by a path. */
interface Entry {
  name: string;
  route: unknown;
  file: string;
}
const entriesOf = (root: string, themes: unknown): Entry[] =>
  Array.isArray(themes) ? themes.flatMap((t: unknown) => (isObj(t) && typeof t["theme"] === "string" && typeof t["name"] === "string" ? [{ name: t["name"], route: t["route"], file: resolve(root, t["theme"]) }] : [])) : [];

/**
 * Where a relative `extends` of an export leads from the written files. A child theme's or an island's parent that this import writes too is that written file; any other path is read from the folder
 * of the theme that wrote it (the config's themes, then the project) and written relative to the output folder. `lost` collects the paths that lead to no file.
 */
function extendsFrom(root: string, outPath: string, childFile: (name: string) => string, entries: readonly Entry[], lost: Set<string>): (spec: string, child?: string) => string {
  const outDir = dirname(outPath);
  const to = (file: string): string => {
    const r = relative(outDir, file).split(sep).join("/");
    return r.startsWith("../") ? r : `./${r}`;
  };
  return (spec, child) => {
    if (!/^\.{1,2}(\/|$)/.test(spec)) return spec; // a package or a named theme
    if (child !== undefined) {
      const mine = entries.find((e) => e.name === child);
      if (mine === undefined) return to(outPath);
      const target = resolve(dirname(mine.file), spec);
      const parent = entries.find((e) => e.file === target);
      if (parent !== undefined) return to(parent.route === undefined ? outPath : childFile(parent.name));
      return existsSync(target) ? to(target) : to(outPath);
    }
    const dirs = [...entries.filter((e) => e.route === undefined).map((e) => dirname(e.file)), ...entries.map((e) => dirname(e.file)), root, outDir];
    const hit = dirs.map((d) => resolve(d, spec)).find((f) => f !== outPath && existsSync(f));
    if (hit !== undefined) return to(hit);
    lost.add(spec);
    return spec;
  };
}

/** Every `$ref` of the document that names a file (not `#…`), in order, once. */
function refsOf(doc: unknown, found: Set<string> = new Set()): Set<string> {
  if (Array.isArray(doc)) for (const x of doc) refsOf(x, found);
  else if (typeof doc === "object" && doc !== null)
    for (const [k, v] of Object.entries(doc)) {
      if (k === "$ref" && typeof v === "string") {
        if (!v.startsWith("#")) found.add(v);
      } else refsOf(v, found);
    }
  return found;
}

const inside = (root: string, file: string): boolean => file === root || file.startsWith(root + sep);
const shownPath = (cwd: string, p: string): string => {
  const r = relative(cwd, p).split(sep).join("/");
  return r === "" ? "." : isAbsolute(r) ? p : r;
};
const refused = (file: string, problem: string, fix: string, code = "import.ref-refused"): Message => ({ code, level: "error", path: "", problem, fix, file });

/** The deepest nest of objects and arrays a JSON token file may have, as a theme or config file: the walks over a document call themselves once a level. */
const MAX_DEPTH = 64;
/** Whether a JSON text nests deeper than `MAX_DEPTH`: the brackets outside strings, counted without a call a level. */
function tooDeep(text: string): boolean {
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === "{" || c === "[") {
      if (++depth > MAX_DEPTH) return true;
    } else if (c === "}" || c === "]") depth--;
  }
  return false;
}
const deep = (shown: string): Message => refused(shown, `${shown} is nested deeper than ${MAX_DEPTH} levels`, "flatten the groups of the file", "shape.json-syntax");

/** Reads the document and the files its `$ref`s name (relative paths to regular files inside the project, at most 50 MB each). The messages say what was refused or missing, and the importer is not run then. */
function readDocument(cwd: string, root: string, path: string, shown: string, optional: ReadonlySet<string>): { resolver: string; files: Record<string, string> } | Message[] {
  const text = readFileSync(path, "utf8");
  if (Buffer.byteLength(text) > MAX_BYTES) return [refused(shown, `${shown} is larger than 50 MB`, "split the tokens into smaller files", "import.too-big")];
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    doc = undefined;
  }
  if (doc !== undefined && tooDeep(text)) return [deep(shown)];
  const files: Record<string, string> = {};
  const problems: Message[] = [];
  const base = realpathSync(root);
  for (const ref of refsOf(doc)) {
    if (isAbsolute(ref) || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(ref) || ref.startsWith("//")) {
      problems.push(refused(shown, `${shown} names ${JSON.stringify(ref)}, an absolute path or a URL: only files next to the resolver (relative paths) are read`, "put the file next to the resolver, or below it, and name it by a relative path"));
      continue;
    }
    const f = resolve(dirname(path), ref);
    let real: string;
    try {
      real = realpathSync(f);
    } catch {
      if (!optional.has(ref)) problems.push(refused(shown, `${shown} names ${JSON.stringify(ref)}, but ${shownPath(cwd, f)} does not exist`, "put the file there, or correct the $ref", "import.missing-file"));
      continue;
    }
    if (!inside(base, real)) {
      problems.push(refused(shown, `${shown} names ${JSON.stringify(ref)}, which is outside the project folder (${shownPath(cwd, root)})`, "move the file into the project, or copy it next to the resolver"));
      continue;
    }
    const st = statSync(real);
    if (!st.isFile()) {
      problems.push(refused(shown, `${shown} names ${JSON.stringify(ref)}, which is not a regular file`, "name a JSON file"));
      continue;
    }
    if (st.size > MAX_BYTES) {
      problems.push(refused(shown, `${shown} names ${JSON.stringify(ref)}, which is larger than 50 MB`, "split the tokens into smaller files", "import.too-big"));
      continue;
    }
    const content = readFileSync(real, "utf8");
    if (tooDeep(content)) problems.push(deep(shownPath(cwd, f)));
    files[ref] = content;
  }
  return problems.length > 0 ? problems : { resolver: text, files };
}

const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
/** An alias string, JSON's form of a reference (the same pattern as core's grammar). */
const ALIAS = /^\{([A-Za-z0-9][A-Za-z0-9_-]*(?:\.[A-Za-z0-9][A-Za-z0-9_-]*)*)\}$/;
/** A reference that TS source writes as `ref("path")`. */
class RefCall {
  constructor(readonly path: string) {}
}
/** A raw theme with each alias string replaced by `to(path)`. `$extensions` and `$description` are data and `{ literal }` is text: they are left as they are. */
const aliases = (v: unknown, to: (path: string) => unknown): unknown => {
  if (typeof v === "string") {
    const path = ALIAS.exec(v)?.[1];
    return path === undefined ? v : to(path);
  }
  if (Array.isArray(v)) return v.map((x) => aliases(x, to));
  if (!isObj(v) || "literal" in v) return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "$extensions" || k === "$description" ? x : aliases(x, to)]));
};

/** A value as TS source: JSON with the keys that are names written bare, two spaces a level. `__proto__` is written as a computed key: a plain one would set the prototype. */
export function literal(v: unknown, indent = ""): string {
  if (v instanceof RefCall) return `ref(${JSON.stringify(v.path)})`;
  if (Array.isArray(v)) return v.length === 0 ? "[]" : `[\n${v.map((x) => `${indent}  ${literal(x, `${indent}  `)},`).join("\n")}\n${indent}]`;
  if (typeof v === "object" && v !== null) {
    const e = Object.entries(v).filter(([, x]) => x !== undefined);
    const key = (k: string): string => (k === "__proto__" ? `[${JSON.stringify(k)}]` : IDENT.test(k) ? k : JSON.stringify(k));
    return e.length === 0 ? "{}" : `{\n${e.map(([k, x]) => `${indent}  ${key(k)}: ${literal(x, `${indent}  `)},`).join("\n")}\n${indent}}`;
  }
  return JSON.stringify(v) ?? "null";
}

/** The text of the raw theme in the form asked for; the TS form is the one `init` writes, with an alias string (JSON's form, which TS refuses) written as `ref()`. */
export const rawText = (rawIn: unknown, format: "json" | "ts", core: string): string => {
  const raw = withFormat(rawIn);
  if (format === "json") return `${JSON.stringify(raw, null, 2)}\n`;
  let refs = false;
  const code = literal(aliases(raw, (path) => ((refs = true), new RefCall(path))));
  return `${refs ? `import { ref } from "${core}";\n` : ""}import type { RawThemeInput } from "${core}";\n\nexport default ${code} satisfies RawThemeInput;\n`;
};

/** A written theme file says its grammar (`format: 2`, first), as `init` writes it and the file loader asks: an importer returns the theme's data, core's verb owns the file. A `format` the importer wrote is kept. */
const withFormat = (raw: unknown): unknown => {
  if (!isObj(raw)) return raw;
  const has = Object.prototype.hasOwnProperty.call(raw, "format");
  // a child theme's `extends` is written by the importer ahead of its layer: `format` still comes first
  if (has && !Object.prototype.hasOwnProperty.call(raw, "extends")) return raw;
  return { format: has ? raw["format"] : 2, ...raw };
};

/** Writes a file atomically (a temporary file in the folder, then a rename), as the build writes its files. */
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

/** Whether something is at the path, a dangling symlink included. */
const present = (p: string): boolean => {
  try {
    lstatSync(p);
    return true;
  } catch {
    return false;
  }
};

interface Result {
  raw: unknown;
  messages: Message[];
  themes?: Record<string, { route: string; selector?: string; theme: unknown }>;
  pins?: { path: string; cell: string; old: string; new: string; unpin: string }[];
}
type Importer = (input: unknown, options?: unknown) => Promise<unknown> | unknown;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The importer function of a loaded module: its default export, a compiled `exports.default`, or the module itself when it is the function. */
function importerOf(mod: unknown): Importer | undefined {
  if (typeof mod === "function") return mod as Importer;
  if (!isObj(mod)) return undefined;
  const d = mod["default"];
  if (typeof d === "function") return d as Importer;
  const dd = isObj(d) ? d["default"] : undefined;
  return typeof dd === "function" ? (dd as Importer) : undefined;
}

/** The result shape an importer must return; the message says what is wrong, naming the package. */
function checkResult(pkg: string, r: unknown): Result | Message {
  const bad = (what: string): Message => ({ code: "import.bad-result", level: "error", path: "", problem: `${pkg} returned ${what}`, fix: `the importer must return { raw: object, messages: array }: update ${pkg}, or report it to its authors` });
  if (!isObj(r)) return bad("something that is not an object");
  if (!isObj(r["raw"])) return bad("no raw theme object (raw)");
  if (!Array.isArray(r["messages"]) || r["messages"].some((m) => !isObj(m) || typeof m["code"] !== "string" || typeof m["level"] !== "string")) return bad("no messages array (each message has a code and a level)");
  if (r["themes"] !== undefined && !isObj(r["themes"])) return bad("themes that is not an object");
  if (r["pins"] !== undefined && !Array.isArray(r["pins"])) return bad("pins that is not an array");
  return r as unknown as Result;
}

/** The names the DTCG export gives its resolver: the current one, and the one up to 0.2.9. */
const RESOLVERS = ["theme.resolver.json", "resolver.json"];

/** The importer's messages in the user's words: a message about a document names the user's file (path relative to the folder), not the importer's internal name. */
function userMessages(ms: readonly Message[], cwd: string, input: string): Message[] {
  const shown = shownPath(cwd, input);
  return ms.map((m) => {
    const name = /^files\.(.+)$/.exec(m.path)?.[1];
    if (name === undefined) return m;
    const file = RESOLVERS.includes(name) ? shown : shownPath(cwd, resolve(dirname(input), name));
    const swap = (t: string): string => t.split(`\`${name}\``).join(file);
    const { path: _p, ...rest } = m;
    const out: Message = { ...rest, path: "", file, problem: swap(m.problem) };
    if (m.fix !== undefined) out.fix = swap(m.fix);
    if (m.code === "import.bad-json") out.fix = `fix the JSON syntax in ${file}`;
    if (m.code === "import.bad-file") out.fix = `${file} must be a JSON object of groups and tokens`;
    return out;
  });
}

/** Loads an importer package's entry: inside the package, its CommonJS build first (an ES build in a package with no `"type"` makes Node print a warning on every run), else `import()`. */
async function loadImporter(root: string, dir: string, name: string): Promise<{ module: unknown } | Message> {
  const inPkg = (f: string | undefined): f is string => f !== undefined && f.startsWith(resolve(dir) + sep);
  const esm = entryOf(dir);
  const cjs = entryOf(dir, ["require", "node", "default", "import"]);
  if (esm === undefined || !existsSync(esm)) return usage(`${name} has no entry to load`, `reinstall ${name}`);
  if (!inPkg(esm) || (cjs !== undefined && !inPkg(cjs))) return usage(`${name} declares an entry outside its folder: it is not run`, `update ${name}`);
  try {
    if (cjs !== undefined && !cjs.endsWith(".mjs") && existsSync(cjs)) {
      try {
        return { module: createRequire(join(root, "package.json"))(cjs) as unknown };
      } catch (e) {
        const c = (e as { code?: string }).code;
        if (c !== "ERR_REQUIRE_ESM" && c !== "ERR_REQUIRE_ASYNC_MODULE") throw e;
      }
    }
    return { module: await nativeImport(pathToFileURL(esm).href) };
  } catch (e) {
    return usage(`${name} could not be loaded: ${e instanceof Error ? e.message.split("\n")[0]! : String(e)}`, `reinstall ${name}, and check that its peer dependencies are installed`);
  }
}

/** `refract import <file> [--with <kind>] [--out <path>] [--format json|ts] [--force]`. Returns the exit code. */
export async function runImport(args: readonly string[], cwd: string, hooks: ImportHooks): Promise<number> {
  const flags = importFlags(args);
  if (typeof flags === "string") return hooks.finish(2, [usage(flags, "run refract import --help for the options")]);
  if (flags.file === undefined) return hooks.finish(2, [usage("import needs the file to import", "write refract import <file>, for example refract import out/dtcg/theme.resolver.json")]);
  const input = resolve(cwd, flags.file);
  const shown = shownPath(cwd, input);
  let st;
  try {
    st = statSync(input);
  } catch {
    return hooks.finish(2, [usage(`${flags.file} does not exist`, "pass the file to import")]);
  }
  if (!st.isFile()) return hooks.finish(2, [usage(`${flags.file} is not a file`, "pass the file to import (a resolver, or a tokens file)")]);
  const root = projectRoot(cwd);
  const malformed: Message[] = [];
  const installed = importers(root, malformed);
  const found = pick(installed, input, flags.with);
  if ("problem" in found) return hooks.finish(2, [found]);

  // the output: the format is `--out`'s extension (`--format` must agree), else json; the default names are the ones build reads
  const ext = flags.out === undefined ? undefined : extname(flags.out).toLowerCase();
  const byExt = ext === ".ts" ? "ts" : ext === ".json" ? "json" : undefined;
  if (flags.out !== undefined && byExt === undefined && flags.format === undefined) return hooks.finish(2, [usage(`--out ${flags.out} has no .json or .ts extension to take the format from`, "name the file theme.json or theme.ts, or write --format json|ts")]);
  if (byExt !== undefined && flags.format !== undefined && flags.format !== byExt) return hooks.finish(2, [usage(`--format ${flags.format} does not agree with --out ${flags.out}`, `write --out with a .${flags.format} name, or drop --format`)]);
  const format = byExt ?? flags.format ?? "json";
  const outPath = resolve(cwd, flags.out ?? `theme.${format}`);
  const out = shownPath(cwd, outPath);
  if (outPath === input || same(outPath, input)) return hooks.finish(2, [usage(`--out is the file being imported (${out})`, "write --out <another file>")]);
  if (present(outPath) && !flags.force) return hooks.finish(2, [usage(`${out} exists: it is not overwritten`, "write --force to replace it, or --out <path> for another file")]);

  // the default name sits where build looks for the theme: a second theme file there fails the next build (config.two-files)
  if (["theme.ts", "theme.js", "theme.json"].includes(basename(outPath))) {
    const other = ["theme.ts", "theme.js", "theme.json"].find((n) => n !== basename(outPath) && present(resolve(dirname(outPath), n)));
    if (other !== undefined) return hooks.finish(2, [usage(`${other} is already here: ${out} beside it makes the next build fail with config.two-files`, `write --out <another file>, for example --out imported/theme.json, then add it to themes in refract.config.ts; or move ${other} away first`)]);
  }

  const dir = packageDir(root, found.name) ?? found.dir;
  const loaded = await loadImporter(root, dir, found.name);
  if ("code" in loaded) return hooks.finish(2, [loaded]);
  const run = importerOf(loaded.module);
  if (run === undefined) return hooks.finish(2, [usage(`${found.name} has no importer function as its default export`, `update ${found.name}`)]);

  // a DTCG mode file that is missing is the importer's warning, not a stop
  const doc = readDocument(cwd, root, input, shown, found.kind === "dtcg" ? new Set(modeRefs(parsed(input)).keys()) : new Set());
  if (Array.isArray(doc)) return hooks.finish(1, doc);
  const load = makeLoad(root);
  const cfg = CONFIG_FILES.some((f) => existsSync(join(root, f))) ? ((await loadConfig(root)).config as { messages?: Record<string, "off" | "error" | "warning" | "note">; themes?: unknown } | undefined) : undefined;
  const childFile = (name: string): string => join(dirname(outPath), `${basename(outPath, `.${format}`)}.${name.replace(/[^A-Za-z0-9._-]/g, "-")}.${format}`);
  const lost = new Set<string>();
  let raw: unknown;
  try {
    // the `extends` that leads to a file this import writes: the theme's, or a child's (all in one folder)
    const written = (child?: string): string => `./${basename(child === undefined ? outPath : childFile(child))}`;
    raw = await run(doc, { load, file: outPath, written, extendsFrom: extendsFrom(root, outPath, childFile, entriesOf(root, cfg?.themes), lost) });
  } catch (e) {
    return hooks.finish(1, [{ code: "import.failed", level: "error", path: "", problem: `${found.name} failed on ${shown}: ${e instanceof Error ? e.message : String(e)}`, fix: "check the file, or run another importer with --with <kind>; report it to the importer's authors if the file is valid" }]);
  }
  const checked = checkResult(found.name, raw);
  if ("code" in checked) return hooks.finish(1, [checked]);
  const result = checked;
  const messages = [...malformed, ...userMessages(result.messages, cwd, input)];
  // a token file a resolver beside it names holds the base values only: the modes and the brands are in the resolver
  const beside = RESOLVERS.includes(basename(input)) ? undefined : RESOLVERS.map((n) => join(dirname(input), n)).find((p) => [...refsOf(parsed(p))].some((r) => !isAbsolute(r) && resolve(dirname(p), r) === input));
  if (beside !== undefined) {
    // a file only a mode's context names holds that mode's values alone
    const cells = [...modeRefs(parsed(beside))].find(([r]) => resolve(dirname(beside), r) === input)?.[1];
    const holds = cells === undefined ? `the base values only, and the modes and brands are in ${basename(beside)}` : `only the values of ${cells.join(", ")}, and the other values are in the files ${basename(beside)} names`;
    messages.push({ code: "import.resolver-beside", level: "note", path: "", file: shown, problem: `${shown} is a token file that ${shownPath(cwd, beside)} names: it holds ${holds}`, fix: `import the resolver: refract import ${shownPath(cwd, beside)}` });
  }
  const children = Object.entries(result.themes ?? {});
  // core's check of the raw theme (the build with no adapters), as a hand-written one is checked: its errors stop the write
  if (!messages.some((m) => m.level === "error")) {
    try {
      // each theme is checked as the file it will be written to is read: a JSON file with `"{path}"` aliases as JSON, a TS file with them as references. One with no alias keeps the check it had
      // (a theme exported from TS may hold what only TS takes, a preset object)
      const asRead = (raw: unknown): object => (format === "json" ? withFormat(raw) : aliases(withFormat(raw), (ref) => ({ ref }))) as object;
      const hasAlias = (raw: unknown): boolean => {
        const found: string[] = [];
        aliases(raw, (ref) => found.push(ref));
        return found.length > 0;
      };
      const inputs = (raw: unknown): Record<string, unknown> => ({ load, adapters: [], ...(format === "json" && hasAlias(raw) ? { json: true } : {}) });
      const built = await build(asRead(result.raw), { prefix: "df", adapters: [] } as never, { ...inputs(result.raw), file: outPath } as never);
      for (const m of built.messages) if (m.level === "error") messages.push({ ...m, fix: m.fix ?? "fix the importer's result", file: shown });
      // each child theme too, built from the file it will be written to (its `extends` is read from there; a parent this import writes is not on disk yet)
      const writes = new Map<string, object>([[outPath, asRead(result.raw)], ...children.flatMap(([name, c]): [string, object][] => (isObj(c) ? [[childFile(name), asRead(c.theme)]] : []))]);
      const pending: typeof load = async (target) => {
        const raw = target.path === undefined ? undefined : writes.get(resolve(root, target.path));
        if (raw === undefined) return load(target);
        return format === "json" ? { theme: raw, format: "json" } : raw;
      };
      for (const [name, c] of children) {
        if (!isObj(c) || !isObj(c.theme)) continue;
        const b = await build(asRead(c.theme), { prefix: "df", adapters: [] } as never, { ...inputs(c.theme), load: pending, file: childFile(name) } as never);
        for (const m of b.messages) if (m.level === "error") messages.push({ ...m, fix: m.fix ?? "fix the importer's result", file: shownPath(cwd, childFile(name)) });
      }
    } catch (e) {
      messages.push({ code: "import.failed", level: "error", path: "", problem: `the raw theme ${found.name} returned could not be checked: ${e instanceof Error ? e.message : String(e)}`, fix: "report it to the importer's authors" });
    }
  }
  // an `extends` that leads to no file: said as what the user has, not as the file the loader looked for
  for (const spec of lost)
    for (const [i, m] of messages.entries())
      if (m.code === "merge.extends-unresolved" && m.problem.includes(JSON.stringify(spec)))
        messages[i] = { ...m, problem: `the exported theme extends ${JSON.stringify(spec)}, a path next to the theme it was exported from, and no such file is found for ${out}`, fix: `write --out in the folder of that theme, or put the parent at ${JSON.stringify(spec)} next to ${out}` };
  // the config's `messages` levels apply to import's codes as they do to a build's (a registered import.* code can be lowered or switched off)
  const levels = cfg?.messages;
  // the map's `import.*` codes against core's and the installed importers' declared codes (an importer's error can't be lowered, a misspelling gets the nearest); the other areas are an adapter's or the build's to judge:
  // no adapter is loaded here, and `refract build` checks them
  const importOnly = Object.fromEntries(Object.entries(levels ?? {}).filter(([k]) => k.startsWith("import.")));
  if (levels !== undefined) messages.push(...checkConfig({ messages: importOnly }, undefined, importerCodes(installed)).filter((m) => m.code.startsWith("config.message-")));
  if (levels !== undefined) messages.splice(0, messages.length, ...effectiveLevels(messages, levels));
  const shownMessages = hooks.json ? messages : messages.filter((m) => m.level === "error" || (m.code !== "import.pinned" && m.code !== "import.pin-replaced"));
  const info = { input: shown, kind: found.kind, package: found.name, ...(result.pins !== undefined && { pins: result.pins }) };
  if (messages.some((m) => m.level === "error")) return hooks.finish(1, shownMessages, info);
  if (!flags.force)
    for (const [name] of children) {
      const f = childFile(name);
      if (present(f)) return hooks.finish(2, [usage(`${shownPath(cwd, f)} exists: it is not overwritten`, "write --force to replace it, or --out <path> in another folder (it is written beside the output)")]);
    }

  const core = hooks.core();
  const text = rawText(result.raw, format, core);
  const written: { file: string; bytes: number }[] = [];
  try {
    writeAtomic(outPath, text);
    written.push({ file: out, bytes: Buffer.byteLength(text) });
    for (const [name, c] of children) {
      const f = childFile(name);
      const t = rawText(c.theme, format, core);
      writeAtomic(f, t);
      written.push({ file: shownPath(cwd, f), bytes: Buffer.byteLength(t) });
    }
  } catch (e) {
    return hooks.finish(1, [{ code: "cli.write-failed", level: "error", path: "", problem: `${out} could not be written: ${e instanceof Error ? e.message : String(e)}`, fix: "check the folder's permissions, or write --out <path>" }]);
  }
  if (!inside(realpathSync(root), realpathSync(dirname(outPath)))) shownMessages.push(...effectiveLevels([{ code: "import.outside-project", level: "note", path: "", problem: `${out} is outside the project folder (${shownPath(cwd, root)})`, file: out }], levels ?? {}));
  const lines = [`wrote ${out} (${written[0]!.bytes} bytes) from ${shown} with ${found.name}; the raw theme is yours from here on`];
  for (const w of written.slice(1)) lines.push(`wrote ${w.file} (${w.bytes} bytes)`);
  for (const p of result.pins ?? []) lines.push(`pinned ${p.path} (${p.cell}): ${p.old} -> ${p.new}; to unpin: ${p.unpin}`);
  const own = basename(outPath) === `theme.${format}` && dirname(outPath) === cwd;
  lines.push(own && cfg?.themes === undefined ? "next: refract build reads it as it is" : configLine(root, themeName(cfg?.themes), out));
  if (children.length > 0) {
    lines.push("and these themes, each beside it:");
    children.forEach(([name, c], i) => lines.push(childLine(root, name, c, `./${written[i + 1]!.file}`)));
  }
  return hooks.finish(0, shownMessages, { ...info, input: shown, written: out, bytes: written[0]!.bytes, files: written.map((w) => w.file) }, lines.join("\n"));
}
