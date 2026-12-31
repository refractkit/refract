// What an app file takes from 0.1's styled output (step 206b): its own imports of the generated files, and the names it reads through files of the app that re-export them (a barrel), followed to any depth.
// Text only, as the scan is: an export this cannot tell is not guessed, and the file that reads it says so.
import { existsSync, readFileSync, statSync } from "node:fs";
import { scanText, tailMatch } from "./call-sites.js";
import type { OutDir, ScanNames } from "./call-sites.js";
import { lex, lineOf } from "./styled.js";

export interface OldName {
  /** 0.1's own name (`theme`, `media`, `componentsButtonRoot`). */
  name: string;
  /** What the file calls it (of a re-export: what it exports it as). */
  local: string;
}

export interface Stmt {
  kind: "import" | "export";
  from: number;
  to: number;
  /** Where the statement's line is told: its `from`. */
  at: number;
  spec: string;
  /** The app's file the statement reads 0.1's names through; `undefined`: the generated file itself. */
  through?: string;
  /** The folder of 0.1's the names come from (absolute, `/`). */
  dir?: string;
  old: OldName[];
  /** The specifiers that are the app's own and stay, as written. */
  keep: string[];
  keepDefault?: string;
  /** `* as ns`: the members that are 0.1's (`undefined`: every member, the file is 0.1's). */
  namespace?: { local: string; members?: ReadonlyMap<string, string> };
  /** Names taken from a barrel that are made from 0.1's there: not converted. */
  made: string[];
  /** `const { … } = require("…")`. */
  require?: true;
  /** A path that could not be followed to a file. */
  unfollowed?: string[];
}

export interface Graph {
  names: ScanNames;
  /** Every file the scan read, absolute, `/`. */
  files: readonly string[];
  /** 0.1's recipe constants. */
  recipes: readonly string[];
  cache: Map<string, Exports>;
  /** How many times a cycle of files was cut: what was read across a cut is not kept for the next reader. */
  cuts?: number;
}

interface Exports {
  /** Exported name -> 0.1's name. */
  names: Map<string, string>;
  /** The namespaces it exports, each with its members. */
  spaces: Map<string, Map<string, string>>;
  made: Set<string>;
  dir?: string;
}

const EXTENSIONS = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", "/index.ts", "/index.tsx", "/index.js", "/index.jsx"];
const MATH = ["lighten", "darken", "alpha", "setL", "rotateHue", "complement", "adjust", "rgbToOklch", "oklchToRgb", "toHexColor", "toOklchColor", "convertHexToRGB", "convertRgbToHex"];
const isFile = (p: string): boolean => existsSync(p) && statSync(p).isFile();
export const join = (from: string, rel: string): string => {
  const parts = from.split("/").slice(0, -1);
  for (const seg of rel.replace(/[?#].*$/, "").split("/")) {
    if (seg === "..") parts.pop();
    else if (seg !== "." && seg !== "") parts.push(seg);
  }
  return parts.join("/");
};
const stemOf = (spec: string): string => spec.replace(/[?#].*$/, "").split("/").pop()!.replace(/\.[cm]?[jt]sx?$/, "");

/** What `export * from` a file of 0.1's gives, by the file's name. */
function starNames(spec: string, recipes: readonly string[]): string[] {
  const stem = stemOf(spec);
  if (stem === "media" || stem === "scheme") return [stem];
  if (stem === "color-math") return MATH;
  if (stem === "global") return ["GlobalStyle"];
  if (stem === "recipes") return ["recipes", "classNames", ...recipes];
  // the single file, or a folder's index
  return ["theme", "recipes", "classNames", "GlobalStyle", ...recipes, ...(stem === "theme" ? [] : ["media", "scheme"])];
}
/** 0.1's name for the default export of one of its files. */
const defaultName = (spec: string): string | undefined => (/^(?:media|scheme)$/.test(stemOf(spec)) ? stemOf(spec) : undefined);

function folderOf(spec: string, file: string, names: ScanNames): OutDir | undefined {
  const dirs = names.outDirs ?? [];
  if (spec.startsWith(".")) {
    const abs = join(file, spec);
    return dirs.find((d) => abs === d.abs || abs.startsWith(`${d.abs}/`));
  }
  return tailMatch(spec, dirs);
}

const ALIAS = /^(?:[@~#$]\/|~|#)/;
/** Whether a specifier names a package: one in `node_modules` above the file, or 0.2's own alias. Any other bare path is an alias of the app's. */
function installed(spec: string, file: string): boolean {
  if (/^(?:node:|@refract-theme(?:\/|$)|@refractkit\/|@theme-registry\/)/.test(spec)) return true;
  const name = spec.split("/").slice(0, spec.startsWith("@") ? 2 : 1).join("/");
  const parts = file.split("/");
  for (let i = parts.length - 1; i > 0; i--) if (existsSync(`${parts.slice(0, i).join("/")}/node_modules/${name}`)) return true;
  return false;
}
/** The app's file a specifier names. */
function resolve(spec: string, file: string, g: Graph): string | undefined {
  if (spec.startsWith(".")) {
    const base = join(file, spec);
    const bare = base.replace(/\.[cm]?jsx?$/, "");
    for (const b of bare === base ? [base] : [base, bare]) for (const e of EXTENSIONS) if (isFile(`${b}${e}`)) return `${b}${e}`;
    return undefined;
  }
  // an alias (`@/styles`) or a path from a base folder (`styles/index`): the one scanned file whose path ends so
  if (!ALIAS.test(spec) && !spec.includes("/")) return undefined;
  const rest = spec.replace(ALIAS, "").replace(/^\//, "");
  if (rest === "") return undefined;
  const hits = g.files.filter((f) => {
    const stem = f.replace(/\.[cm]?[jt]sx?$/, "");
    return stem.endsWith(`/${rest}`) || stem.endsWith(`/${rest}/index`);
  });
  return hits.length === 1 ? hits[0] : undefined;
}

const STATEMENT = /(?<![\w$.])(import|export)(\s+type)?(?![\w$])\s*((?:[\w$]+\s*,\s*)?(?:\{[^{}]*\}|\*(?:\s*as\s+[\w$]+)?|[\w$]+))\s*(?<![\w$])from\s*(["'])([^"'\n]+)\4;?/g;
const REQUIRE = /(?<![\w$.])(?:const|let|var)\s+(\{[^{}]*\}|[\w$]+)\s*=\s*require\(\s*(["'])([^"'\n]+)\2\s*\)(?=[ \t]*(?:;|\r?\n|$));?/g;

interface Raw {
  kind: "import" | "export";
  from: number;
  to: number;
  at: number;
  spec: string;
  clause: string;
  require?: boolean;
}

function rawStatements(text: string, code: string): Raw[] {
  const out: Raw[] = [];
  for (const m of text.matchAll(STATEMENT)) {
    if (code.slice(m.index!, m.index! + 6) !== m[1]) continue;
    out.push({ kind: m[1] as Raw["kind"], from: m.index!, to: m.index! + m[0].length, at: m.index! + m[0].lastIndexOf("from"), spec: m[5]!, clause: m[3]! });
  }
  for (const m of text.matchAll(REQUIRE)) {
    if (!/^(?:const|let|var)/.test(code.slice(m.index!))) continue;
    out.push({ kind: "import", from: m.index!, to: m.index! + m[0].length, at: m.index! + m[0].lastIndexOf("require"), spec: m[3]!, clause: m[1]!.replace(/:/g, " as "), require: true });
  }
  return out.sort((a, b) => a.from - b.from);
}

interface Clause {
  def?: string;
  star?: string | true;
  names: { imported: string; local: string; text: string }[];
}
function clause(written: string): Clause {
  const src = written.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  const braces = /\{([^}]*)\}/.exec(src)?.[1];
  const star = /\*(?:\s*as\s+([\w$]+))?/.exec(src);
  const def = /^\s*([\w$]+)\s*(?:,|$)/.exec(src)?.[1];
  const names = (braces ?? "").split(",").flatMap((x) => {
    const n = /^\s*(?:type\s+)?([\w$]+)(?:\s+as\s+([\w$]+))?\s*$/.exec(x);
    return n === null ? [] : [{ imported: n[1]!, local: n[2] ?? n[1]!, text: x.trim() }];
  });
  return { ...(def !== undefined && { def }), ...(star !== null && { star: star[1] ?? true }), names };
}

/** The lines of a text that import a file of 0.1's, as the scan's import rows tell them. */
const directLines = (text: string, file: string, names: ScanNames): Set<number> => new Set(scanText(text, names, file).filter((h) => h.row.id === "import-styled").map((h) => h.line));

/** What a file of the app takes from 0.1's output, statement by statement. */
export function appImports(text: string, file: string, g: Graph, direct = directLines(text, file, g.names), seen: ReadonlySet<string> = new Set()): Stmt[] {
  const { code } = lex(text);
  const out: Stmt[] = [];
  for (const r of rawStatements(text, code)) {
    const c = clause(r.clause);
    const s: Stmt = { kind: r.kind, from: r.from, to: r.to, at: r.at, spec: r.spec, old: [], keep: [], made: [], ...(r.require === true && { require: true as const }) };
    if (direct.has(lineOf(text, r.at))) {
      const dir = folderOf(r.spec, file, g.names)?.abs;
      if (dir !== undefined) s.dir = dir;
      if (c.def !== undefined) {
        const name = r.require === true ? undefined : defaultName(r.spec);
        if (name !== undefined) s.old.push({ name, local: c.def });
        else if (r.require === true) s.namespace = { local: c.def };
      }
      if (c.star === true) s.old.push(...starNames(r.spec, g.recipes).map((n) => ({ name: n, local: n })));
      else if (c.star !== undefined) s.namespace = { local: c.star };
      for (const n of c.names) {
        const name = n.imported === "default" ? defaultName(r.spec) : n.imported;
        if (name !== undefined) s.old.push({ name, local: n.local });
      }
      out.push(s);
      continue;
    }
    const target = resolve(r.spec, file, g);
    if (target === undefined) {
      const risky = !r.spec.startsWith(".") && !installed(r.spec, file) ? c.names.filter((n) => /^(?:theme|media|scheme)$/.test(n.imported)).map((n) => n.local) : [];
      if (risky.length > 0) out.push({ ...s, unfollowed: risky });
      continue;
    }
    if (seen.has(target) || target === file) {
      g.cuts = (g.cuts ?? 0) + 1;
      continue;
    }
    const e = exportsOf(target, g, seen);
    if (e === undefined || (e.names.size === 0 && e.spaces.size === 0 && e.made.size === 0)) continue;
    s.through = target;
    if (e.dir !== undefined) s.dir = e.dir;
    // `export * from` another file of the app's: that file is the one to change
    if (c.star === true) continue;
    if (c.star !== undefined) s.namespace = { local: c.star, members: e.names };
    const take = (imported: string, local: string, written: string): void => {
      const name = e.names.get(imported);
      const space = e.spaces.get(imported);
      if (name !== undefined) s.old.push({ name, local });
      else if (space !== undefined) s.namespace = { local, members: space };
      else {
        if (e.made.has(imported)) s.made.push(local);
        if (written !== "") s.keep.push(written);
      }
    };
    if (c.def !== undefined) {
      const known = e.names.has("default") || e.made.has("default");
      take("default", c.def, "");
      if (!known || e.made.has("default")) s.keepDefault = c.def;
    }
    for (const n of c.names) take(n.imported, n.local, n.text);
    if (s.old.length > 0 || s.made.length > 0 || s.namespace !== undefined) out.push(s);
  }
  return out;
}

/** What a file of the app re-exports of 0.1's. */
function exportsOf(file: string, g: Graph, seen: ReadonlySet<string>): Exports | undefined {
  const cached = g.cache.get(file);
  if (cached !== undefined) return cached;
  if (seen.has(file) || seen.size > 8) {
    g.cuts = (g.cuts ?? 0) + 1;
    return undefined;
  }
  const cuts = g.cuts ?? 0;
  const inside = new Set([...seen, file]);
  if (!/\.[cm]?[jt]sx?$/.test(file) || folderOf(`./${file.split("/").pop()!}`, file, g.names) !== undefined) return undefined;
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
  const out: Exports = { names: new Map(), spaces: new Map(), made: new Set() };
  const direct = directLines(text, file, g.names);
  const { code } = lex(text);
  const imports = appImports(text, file, g, direct, inside);
  /** The file's own locals that are 0.1's. */
  const locals = new Map(imports.filter((s) => s.kind === "import").flatMap((s) => s.old.map((o) => [o.local, o.name] as const)));
  const spaces = new Map(imports.flatMap((s) => (s.kind === "import" && s.namespace !== undefined ? [[s.namespace.local, s.namespace.members] as const] : [])));
  const from = (dir: string | undefined): void => {
    if (dir !== undefined) out.dir ??= dir;
  };
  const stars: Exports[] = [];
  for (const r of rawStatements(text, code)) {
    if (r.kind !== "export") continue;
    const c = clause(r.clause);
    const known = imports.find((s) => s.from === r.from);
    if (direct.has(lineOf(text, r.at))) {
      from(known?.dir);
      if (c.star === true) stars.push({ names: new Map(starNames(r.spec, g.recipes).map((n) => [n, n])), spaces: new Map(), made: new Set() });
      else if (c.star !== undefined) out.spaces.set(c.star, new Map(starNames(r.spec, g.recipes).map((n) => [n, n])));
      for (const n of c.names) {
        const name = n.imported === "default" ? defaultName(r.spec) : n.imported;
        if (name !== undefined) out.names.set(n.local, name);
      }
      continue;
    }
    const target = resolve(r.spec, file, g);
    const e = target === undefined ? undefined : exportsOf(target, g, inside);
    if (e === undefined) continue;
    from(e.dir);
    if (c.star === true) stars.push(e);
    else if (c.star !== undefined) out.spaces.set(c.star, e.names);
    for (const n of c.names) {
      const name = e.names.get(n.imported);
      if (name !== undefined) out.names.set(n.local, name);
      else if (e.spaces.has(n.imported)) out.spaces.set(n.local, e.spaces.get(n.imported)!);
      else if (e.made.has(n.imported)) out.made.add(n.local);
    }
  }
  const made = (name: string, value: string): void => {
    const v = value.trim();
    if (locals.has(v)) out.names.set(name, locals.get(v)!);
    else if (spaces.has(v)) out.spaces.set(name, new Map(spaces.get(v) ?? starNames(v, g.recipes).map((n) => [n, n])));
    else if ([...locals.keys(), ...spaces.keys()].some((l) => new RegExp(String.raw`^(?:${l.replace(/\$/g, "\\$")}(?![\w$])(?!\s*\()|\{[^]*(?:[{,]|:|\.\.\.)\s*${l.replace(/\$/g, "\\$")}(?![\w$]))`).test(v))) out.made.add(name);
  };
  for (const m of code.matchAll(/(?<![\w$.])export\s*(?:type\s*)?\{([^{}]*)\}(?!\s*from)/g))
    for (const n of clause(`{${m[1]!}}`).names) {
      if (locals.has(n.imported) || spaces.has(n.imported)) made(n.local, n.imported);
    }
  // CommonJS: `module.exports = { theme, dark: theme }`, `exports.theme = theme`
  for (const m of code.matchAll(/(?<![\w$.])module\.exports\s*=\s*\{([^{}]*)\}/g))
    for (const n of m[1]!.split(",")) {
      const k = /^\s*([\w$]+)(?:\s*:\s*([\w$]+))?\s*$/.exec(n);
      if (k !== null) made(k[1]!, k[2] ?? k[1]!);
    }
  for (const m of code.matchAll(/(?<![\w$.])(?:module\.)?exports\.([\w$]+)\s*=\s*([\w$]+)\s*(?=;|\n|$)/g)) made(m[1]!, m[2]!);
  for (const m of code.matchAll(/(?<![\w$.])export\s+default\s+([\w$]+)\s*(?=;|\n|$)/g)) made("default", m[1]!);
  for (const m of code.matchAll(/(?<![\w$.])export\s+(?:const|let|var)\s+([\w$]+)(?:\s*:[^=;]+)?\s*=\s*/g)) made(m[1]!, code.slice(m.index! + m[0].length).split(/;|\n(?=\s*(?:export|import|const|let|function)\b)/)[0]!);
  for (const e of stars) {
    from(e.dir);
    for (const [k, v] of e.names) if (k !== "default" && !out.names.has(k)) out.names.set(k, v);
    for (const [k, v] of e.spaces) if (!out.spaces.has(k)) out.spaces.set(k, v);
    for (const k of e.made) out.made.add(k);
  }
  // a name the file declares itself shadows what `export *` brings
  for (const m of code.matchAll(/(?<![\w$.])export\s+(?:default\s+)?(?:const|let|var|function|class)\s+([\w$]+)/g)) {
    const own = new RegExp(String.raw`(?<![\w$.])export\s+(?:const|let|var)\s+${m[1]!.replace(/\$/g, "\\$")}(?:\s*:[^=;]+)?\s*=\s*(?:${[...locals.keys(), "$^"].join("|")})\s*(?:;|\n|$)`).test(code);
    if (!own) out.names.delete(m[1]!);
  }
  if (seen.size === 0 || (g.cuts ?? 0) === cuts) g.cache.set(file, out);
  return out;
}
