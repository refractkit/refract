// wire: the app wiring of `refract init` (step 197, M1.T8.S15; step 198b's second half is wire-more.ts, run after this plan; ADR 0006 decision 1's wiring bullets, Q321, Q470, Q471, Q1098; R-OUT-10). It plans every edit up front, in memory, from the files as they are: the plan lists
// each edit with the exact lines it adds (`--dry-run` prints them and writes nothing) and holds the new text of each changed file, which `init` writes in one go. Every edit checks first, so a second run finds
// everything present and changes nothing. Each part is planned on its own: one that throws, or whose result does not parse, is printed as lines to add and the rest is still wired.
//
// Rules decided here:
//  - Scripts (`package.json`): `prepare` is `refract build --soft || exit 0` (tolerant: an install without a theme or without dev dependencies never fails, Q1098); an existing `prepare` runs first:
//    `<it> && (refract build --soft || exit 0)` (the parentheses work in sh and in cmd). `prebuild` and (only where a `typecheck` script exists) `pretypecheck` are the strict `refract build`, and an existing one becomes
//    `refract build && <it>`. `theme:build` is added when absent. Where the package manager does not run `pre*` scripts (Yarn 2+, pnpm before 9 unless its `.npmrc` sets `enable-pre-post-scripts=true`, any pnpm whose
//    `.npmrc` sets it false) `refract build && <script>` is inlined into `build` and `typecheck` instead, and Yarn 2+, which does not run `prepare` on install either, gets the tolerant form as `postinstall`. `dev` is
//    wrapped as `refract dev -- <original>` only when it is one known command (`next dev`, `vite`, `astro dev`) with its flags and none of `& ; | < > $` or a quote; otherwise it is left alone and the closing lines say
//    to run `<exec> refract build --watch` beside it. No `dev` script: nothing.
//  - JSON and JSONC files (`package.json`, tsconfig, jsconfig, Biome) are edited as text with a small JSONC reader of our own (no TypeScript needed, so a fresh JavaScript app is wired too): comments, key order,
//    indentation, line ends and a final newline stay, and a new member goes after the last one (a comma is looked for past comments). The Vite config and the ESLint config are read with the TypeScript compiler API (the
//    optional peer `fix.ts` loads); without it the ESLint array is found by a text scan, the CSS import is inserted line by line, and the Vite alias is printed.
//  - tsconfig (Next and Vite only; the other frameworks are printed): `tsconfig.json`, else `jsconfig.json`; for Vite the `tsconfig.app.json` its `references` point to. The effective config is walked through `extends`
//    (relative paths and packages): `paths` and `include` are found where they are defined and never edited in a base. When the leaf defines `paths`, the two alias entries are added to it; when it inherits them (TypeScript
//    replaces `paths`, it does not merge), the inherited entries are copied into the leaf with the alias added, their targets rewritten when the leaf resolves them from another folder (a target that is not relative
//    cannot be rewritten: printed). Alias targets are relative to the effective `baseUrl` (else the config's folder). `baseUrl: "."` is added only for TypeScript older than 4.1. `include` (else a non-empty `files`)
//    gets `theme.tokens.d.ts` unless the effective patterns already match it; the default include (none anywhere in the chain) matches it. A file under a dot-folder (`.svelte-kit`, `.nuxt`) or outside the project is
//    never edited. An alias key already mapped is "present", even to another path.
//  - Vite: without a paths plugin that the config uses (`tsconfigPaths()` from `vite-tsconfig-paths`, or `resolve.tsconfigPaths`) or an `@refract-theme` alias already there, `resolve.alias["@refract-theme"]` is added
//    (`fileURLToPath(new URL("./refract", import.meta.url))`, plus the `node:url` import) to a config that is `defineConfig({ … })` or `export default { … }` with an object `resolve.alias` or none; any other shape,
//    a `.cjs` config or no TypeScript is printed.
//  - The CSS import goes first among the entry file's imports (after directives and leading comments), so the app's and the components' CSS come after the theme's: a line inserted before the first import line, in the
//    file's quote and semicolon style, found without a parser. `import "@refract-theme/theme.css"` only when the alias is read (tsconfig paths for Next, a Vite alias or a used paths plugin for Vite); otherwise the relative
//    path, which always works, and the alias lines stay to do. Plain HTML: `<link rel="stylesheet" href="/refract/theme.css">` before `</head>`.
//  - Ignores: `.gitignore` (created when missing) gets `/refract/` and `*.tokens.d.ts` under `# refract`; `.prettierignore` and `.eslintignore` the same when they exist; Biome's `files.ignore` (v1) or `files.includes` with
//    `!` entries (v2), chosen by the installed `@biomejs/biome` version (unknown: printed); an ESLint flat config that is an array, `defineConfig([…])`, `tseslint.config(…)` or an identifier bound to one of them gets
//    `{ ignores: [...] }` appended, any other shape is printed.
//  - `sort-keys`: an ESLint flat config of those shapes that turns the rule on (not commented out, not another plugin's `x/sort-keys`) gets `{ files: ["theme.ts", "**/*.theme.ts"], rules: { "sort-keys": "off" } }`.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, resolve, sep, posix as posixPath } from "node:path";
import { loadTypescriptFrom } from "./fix.js";

export type Ts = typeof import("typescript");
type Node = import("typescript").Node;
export type Obj = import("typescript").ObjectLiteralExpression;
type Arr = import("typescript").ArrayLiteralExpression;
export type SourceFile = import("typescript").SourceFile;

/** One line of the plan: an edit (with the lines it adds), a thing already right (or skipped, with the reason), or a line the user still does. */
export type WireItem =
  | { kind: "edit"; path: string; what: string; lines: string[]; created?: boolean }
  | { kind: "keep"; path: string; reason: string }
  | { kind: "warn"; what: string }
  | { kind: "not-yet"; what: string };
export interface WirePlan {
  items: WireItem[];
  /** The new text of each changed or created file, by path relative to the app folder. */
  files: Map<string, string>;
  /** `@refract-theme` is read by the bundler and the type check (planWiring says). */
  alias?: boolean;
}
export interface WireInput {
  cwd: string;
  pkg: Record<string, unknown>;
  framework: string;
  router?: "app" | "pages";
  /** The package manager of the project (init's detection). */
  manager: "npm" | "pnpm" | "yarn" | "bun";
  /** The runner of the package manager (`npx`, `pnpm exec`, …), for the lines printed. */
  exec: string;
  /** A test hook: plan as if TypeScript could not be loaded (a fresh JavaScript app has none). */
  noTypescript?: boolean;
  /** The app's theme is in another package: its token types are not this package's (no tsconfig include, no `*.tokens.d.ts` ignore). */
  sharedTheme?: boolean;
  /** The workspace root above the package, when it is in a workspace: its `packageManager`, `.npmrc` and Yarn files count when the package's own say nothing. */
  root?: string;
  /** The theme package an app depends on: the devDependency to add, unless a dependency list names it. */
  themeDep?: { name: string; spec: string };
  /** The files the build needs, absolute, when the caller knows them better than the folder shows (an app of a monorepo: its theme, the theme package's theme file, its config): the `.dockerignore` warnings name them. */
  buildInputs?: string[];
  /** The folder the app's build writes, relative to the app and with `/`: `refract` unless the config says another `out`, or `link` (the package at `<out>/manifest`). The alias, the CSS import and Jest's mapper point there. */
  outDir?: string;
  /** Under `link`: the package's name and the folder it is written to. */
  link?: { name: string; dir: string };
  /** `init` is about to write a config here (it is a build input of the image too). */
  writesConfig?: boolean;
  /** Single-app `init`: one script per job: `prebuild` only where the package has a `build` script, and `theme:dev` (a watch) where there is no `dev` script to wrap. */
  jobScripts?: boolean;
  /** `init` without the css adapter: the scripts and the ignores only (no alias, no token-type wiring of the tsconfig, no stylesheet import). */
  noCss?: boolean;
  /** The `theme.css` import (or link) is not this run's to write: the app loads the theme from Sass, or no css adapter builds it (wire-sass.ts). */
  noCssEntry?: boolean;
  /** styled-components alone: no stylesheet of the theme's is loaded at all. */
  styledOnly?: boolean;
  /** Under `package` (not `link`): the published package's name and the folder it is written to. */
  published?: { name: string; dir: string };
}

const ALIAS = "@refract-theme";
const CSS = "@refract-theme/theme.css";
const TOKENS = "theme.tokens.d.ts";
const IGNORES = ["/refract/", "*.tokens.d.ts"];
/** What a package's ignores and token-type wiring cover: the build output folder, the token types, or both. A theme package (no output folder) takes only the tokens; an app whose theme lives in another package (the token types are beside the theme) only the folder. */
export interface Scope {
  refract: boolean;
  tokens: boolean;
}
const BOTH: Scope = { refract: true, tokens: true };
/** The tolerant build of `prepare` and `postinstall`: warns and exits 0 on a missing theme or a theme with errors; `|| exit 0` covers an install without dev dependencies, where `refract` is not found. */
export const SOFT = "refract build --soft || exit 0";
export const read = (cwd: string, rel: string): string | undefined => {
  try {
    return readFileSync(join(cwd, rel), "utf8");
  } catch {
    return undefined;
  }
};
export const firstFile = (cwd: string, names: readonly string[]): string | undefined => names.find((n) => existsSync(join(cwd, n)));
export const eolOf = (t: string): string => (t.includes("\r\n") ? "\r\n" : "\n");
export const quote = (v: unknown): string => JSON.stringify(v);
const posix = (p: string): string => p.split(sep).join("/");
/** `a/b` as a path that starts with `./` or `../`. */
const dotted = (p: string): string => (p.startsWith(".") ? p : `./${p}`);

// ---- text editing helpers (a member is inserted after the last one; nothing else in the file moves) ----
export const lineIndent = (t: string, pos: number): string => /^[ \t]*/.exec(t.slice(t.lastIndexOf("\n", pos - 1) + 1))![0];
export const indentUnit = (t: string): string => {
  const m = /^(\t| +)\S/m.exec(t);
  return m === null ? "  " : m[1]!;
};
/** A value as text: inline when `indent` is null, else objects one member per line. `raw` values are printed as given. */
export class Raw {
  constructor(readonly text: string) {}
}
export interface Style {
  key: (k: string) => string;
  str: (s: string) => string;
  trailing: boolean;
  unit: string;
}
export function render(v: unknown, indent: string | null, s: Style): string {
  if (v instanceof Raw) return v.text;
  if (Array.isArray(v)) return `[${v.map((x) => render(x, null, s)).join(", ")}]`;
  if (typeof v === "object" && v !== null) {
    const entries = Object.entries(v);
    if (indent === null) return `{ ${entries.map(([k, x]) => `${s.key(k)}: ${render(x, null, s)}`).join(", ")} }`;
    const inner = indent + s.unit;
    return `{\n${entries.map(([k, x]) => `${inner}${s.key(k)}: ${render(x, inner, s)}`).join(",\n")}${s.trailing ? "," : ""}\n${indent}}`;
  }
  return typeof v === "string" ? s.str(v) : JSON.stringify(v);
}
/** The quote and the semicolon a script file uses, read from its first import line (double quotes and semicolons when it has none). */
export function scriptStyle(text: string): Style & { semi: string } {
  const line = (/^[ \t]*import\b[^\n]*$/m.exec(text)?.[0] ?? "").replace(/\r$/, "");
  const q = /(["'])[^"']*\1[ \t]*;?[ \t]*(?:\/\/.*)?$/.exec(line)?.[1] ?? '"';
  const semi = line === "" || /;[ \t]*(?:\/\/.*)?$/.test(line) ? ";" : "";
  return { key: (k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : `${q}${k}${q}`), str: (s) => `${q}${s}${q}`, trailing: /,\s*\n\s*[}\]]/.test(text), unit: indentUnit(text), semi };
}
export interface Box {
  open: number;
  close: number;
  starts: number[];
  ends: number[];
}
export const boxOf = (sf: SourceFile, n: Obj | Arr): Box => {
  const items = "properties" in n ? n.properties : n.elements;
  return { open: n.getStart(sf), close: n.end - 1, starts: items.map((i) => i.getStart(sf)), ends: items.map((i) => i.end) };
};
/** The next index past whitespace and comments. */
function skipTrivia(t: string, from: number): number {
  let i = from;
  for (;;) {
    while (i < t.length && /\s/.test(t[i]!)) i++;
    if (t.startsWith("//", i)) {
      const n = t.indexOf("\n", i);
      i = n === -1 ? t.length : n;
    } else if (t.startsWith("/*", i)) {
      const n = t.indexOf("*/", i + 2);
      i = n === -1 ? t.length : n + 2;
    } else return i;
  }
}
/** Inserts a member (`make(indent)` gives its text; indent is null when the container is on one line) after the last one, keeping a trailing comma's style, a trailing comment on the last line, and any comment before a comma. */
export function insertMember(t: string, box: Box, make: (indent: string | null) => string, unit: string): string {
  const eol = eolOf(t);
  const text = (indent: string | null): string => make(indent).replace(/\r?\n/g, eol);
  if (box.ends.length === 0) {
    const base = lineIndent(t, box.open);
    // an empty object or array may still hold a comment: it stays above the new member
    return `${t.slice(0, box.open + 1)}${t.slice(box.open + 1, box.close).trimEnd()}${eol}${base}${unit}${text(base + unit)}${eol}${base}${t.slice(box.close)}`;
  }
  const last = box.ends[box.ends.length - 1]!;
  const c = skipTrivia(t, last);
  const hasComma = c < box.close && t[c] === ",";
  const sameLine = !t.slice(last, box.close).includes("\n") && !t.slice(box.open, box.starts[0]).includes("\n");
  if (sameLine) return `${t.slice(0, last)}, ${text(null)}${t.slice(last)}`;
  const indent = lineIndent(t, box.starts[box.starts.length - 1]!);
  const from = hasComma ? c + 1 : last;
  const nl = t.indexOf("\n", from);
  let lineEnd = nl === -1 ? t.length : nl;
  if (lineEnd > 0 && t[lineEnd - 1] === "\r") lineEnd--;
  if (lineEnd > box.close) lineEnd = from;
  const withNew = `${t.slice(0, lineEnd)}${eol}${indent}${text(indent)}${hasComma ? "," : ""}${t.slice(lineEnd)}`;
  return hasComma ? withNew : `${withNew.slice(0, last)},${withNew.slice(last)}`;
}

export const nameOf = (p: Node): string | undefined => {
  const n = (p as { name?: { text?: string } }).name;
  return typeof n?.text === "string" ? n.text : undefined;
};
export const findProp = (ts: Ts, o: Obj, key: string): import("typescript").PropertyAssignment | undefined => o.properties.find((p): p is import("typescript").PropertyAssignment => ts.isPropertyAssignment(p) && nameOf(p) === key);
const diagnostics = (sf: SourceFile): number => (sf as unknown as { parseDiagnostics?: unknown[] }).parseDiagnostics?.length ?? 0;

/** A JSON or JSONC value with the positions of its text (no TypeScript needed: comments and trailing commas are read). */
export type JNode = { kind: "obj"; start: number; end: number; props: JProp[] } | { kind: "arr"; start: number; end: number; items: JNode[] } | { kind: "str"; start: number; end: number; value: string } | { kind: "other"; start: number; end: number; raw: string };
export interface JProp {
  key: string;
  start: number;
  end: number;
  value: JNode;
}
export type JObj = Extract<JNode, { kind: "obj" }>;
export type JArr = Extract<JNode, { kind: "arr" }>;
/** Parses JSONC; undefined when the text is not valid (an object or array at the top is expected by the callers). */
function parseJsonc(text: string): JNode | undefined {
  let i = 0;
  const trivia = (): void => void (i = skipTrivia(text, i));
  const value = (): JNode | undefined => {
    trivia();
    const start = i;
    const ch = text[i];
    if (ch === "{") {
      i++;
      const props: JProp[] = [];
      for (;;) {
        trivia();
        if (text[i] === "}") return { kind: "obj", start, end: ++i, props };
        const ks = i;
        const k = str();
        if (k === undefined) return undefined;
        trivia();
        if (text[i++] !== ":") return undefined;
        const v = value();
        if (v === undefined) return undefined;
        props.push({ key: k.value, start: ks, end: v.end, value: v });
        trivia();
        if (text[i] === ",") i++;
        else if (text[i] !== "}") return undefined;
      }
    }
    if (ch === "[") {
      i++;
      const items: JNode[] = [];
      for (;;) {
        trivia();
        if (text[i] === "]") return { kind: "arr", start, end: ++i, items };
        const v = value();
        if (v === undefined) return undefined;
        items.push(v);
        trivia();
        if (text[i] === ",") i++;
        else if (text[i] !== "]") return undefined;
      }
    }
    if (ch === '"') return str();
    const m = /^(?:-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(text.slice(i, i + 40));
    if (m === null) return undefined;
    i += m[0].length;
    return { kind: "other", start, end: i, raw: m[0] };
  };
  const str = (): Extract<JNode, { kind: "str" }> | undefined => {
    const start = i;
    if (text[i] !== '"') return undefined;
    i++;
    while (i < text.length && text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
    if (i >= text.length) return undefined;
    i++;
    try {
      return { kind: "str", start, end: i, value: JSON.parse(text.slice(start, i)) as string };
    } catch {
      return undefined;
    }
  };
  const v = value();
  if (v === undefined) return undefined;
  trivia();
  return i === text.length ? v : undefined;
}
const toValue = (n: JNode): unknown => (n.kind === "obj" ? Object.fromEntries(n.props.map((p) => [p.key, toValue(p.value)])) : n.kind === "arr" ? n.items.map(toValue) : n.kind === "str" ? n.value : (JSON.parse(n.raw) as unknown));
export const jprop = (o: JObj, key: string): JProp | undefined => o.props.find((p) => p.key === key);
const jstrings = (a: JArr): string[] => a.items.flatMap((x) => (x.kind === "str" ? [x.value] : []));
export const jbox = (n: JObj | JArr): Box => {
  const items = n.kind === "obj" ? n.props : n.items;
  return { open: n.start, close: n.end - 1, starts: items.map((x) => x.start), ends: items.map((x) => x.end) };
};
/** The root object of a JSON or JSONC text; undefined when it does not parse or is not an object. */
export function jsonRoot(text: string): JObj | undefined {
  const n = parseJsonc(text);
  return n !== undefined && n.kind === "obj" ? n : undefined;
}
export const jsonStyle = (text: string): Style => ({ key: quote, str: quote, trailing: false, unit: indentUnit(text) });

/** Sets a member of an object found by a path of keys (created as needed). Returns the new text, or undefined when the shape is not a plain object. */
export function ensureIn(text: string, path: readonly string[], key: string, value: unknown, style: Style): string | undefined {
  const root = jsonRoot(text);
  if (root === undefined) return undefined;
  let obj = root;
  for (let d = 0; d < path.length; d++) {
    const prop = jprop(obj, path[d]!);
    if (prop === undefined) {
      // the rest of the path is created in one go
      let v: unknown = { [key]: value };
      for (let k = path.length - 1; k >= d; k--) v = { [path[k]!]: v };
      const [k0, v0] = Object.entries(v as Record<string, unknown>)[0]!;
      return insertMember(text, jbox(obj), (ind) => `${style.key(k0)}: ${render(v0, ind, style)}`, style.unit);
    }
    if (prop.value.kind !== "obj") return undefined;
    obj = prop.value;
  }
  if (jprop(obj, key) !== undefined) return text;
  return insertMember(text, jbox(obj), (ind) => `${style.key(key)}: ${render(value, ind, style)}`, style.unit);
}

// ---- package.json scripts ----
const RUNS_BUILD = /\brefract\s+build\b/;
const RUNS_SOFT = /\brefract\s+build\s+--soft\b/;
const FORBIDDEN = /[&;|<>$`'"()\\]/;
/** `dev` as `refract dev -- <original>`: the original must be one known command with its flags. */
export function wrapDev(original: string): string | undefined {
  const t = original.trim();
  if (FORBIDDEN.test(t) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(t)) return undefined;
  const w = t.split(/\s+/);
  const known = (w[0] === "next" && w[1] === "dev") || (w[0] === "astro" && w[1] === "dev") || (w[0] === "vite" && (w.length === 1 || w[1]!.startsWith("-") || w[1] === "dev" || w[1] === "serve"));
  return known ? `refract dev -- ${t}` : undefined;
}
/** The tolerant script text: `<existing> && (refract build --soft || exit 0)` (the parentheses work in sh and cmd), or the bare soft build. */
export const softScript = (was: string | undefined): string => (was === undefined || was.trim() === "" || was.trim() === "refract build" ? SOFT : `${was} && (${SOFT})`);

/** What the package manager runs on its own: `pre*` scripts around `build` and `typecheck`, and `prepare` on install. */
export function scriptPolicy(i: Pick<WireInput, "cwd" | "pkg" | "manager"> & { root?: string }): { pre: boolean; installScript: "prepare" | "postinstall"; why?: string } {
  const rootPkg = ((): Record<string, unknown> => {
    try {
      return i.root === undefined ? {} : (JSON.parse(read(i.root, "package.json") ?? "{}") as Record<string, unknown>);
    } catch {
      return {};
    }
  })();
  // the package's own setting first, then the workspace root's (the manager a workspace is pinned to is the root's)
  const own = typeof i.pkg["packageManager"] === "string" ? (i.pkg["packageManager"] as string) : undefined;
  const field = own ?? (typeof rootPkg["packageManager"] === "string" ? (rootPkg["packageManager"] as string) : "");
  const major = Number(/@(\d+)/.exec(field)?.[1] ?? NaN);
  const dirs = i.root === undefined ? [i.cwd] : [i.cwd, i.root];
  if (i.manager === "yarn") {
    const berry = (field.startsWith("yarn@") && major >= 2) || dirs.some((d) => existsSync(join(d, ".yarnrc.yml")) || existsSync(join(d, ".yarn", "releases")));
    if (berry) return { pre: false, installScript: "postinstall", why: "Yarn 2+ runs neither pre* scripts nor prepare on install" };
  }
  if (i.manager === "pnpm") {
    const flag = dirs.map((d) => /^\s*enable-pre-post-scripts\s*=\s*(\w+)/m.exec(read(d, ".npmrc") ?? "")?.[1]).find((f) => f !== undefined);
    if (flag === "false") return { pre: false, installScript: "prepare", why: "pnpm's .npmrc sets enable-pre-post-scripts=false" };
    if (flag !== "true" && field.startsWith("pnpm@") && major < 9) return { pre: false, installScript: "prepare", why: `pnpm ${major} does not run pre* scripts without enable-pre-post-scripts=true in .npmrc` };
  }
  return { pre: true, installScript: "prepare" };
}

/** The version a workspace dependency on a package of the same workspace is written with: `workspace:*` for pnpm, Yarn 2+ and Bun, `*` for npm and Yarn 1. */
export function workspaceSpec(i: Pick<WireInput, "cwd" | "pkg" | "manager"> & { root?: string }): string {
  if (i.manager === "npm") return "*";
  if (i.manager === "yarn") return scriptPolicy(i).installScript === "postinstall" ? "workspace:*" : "*";
  return "workspace:*";
}

type ScriptEdit = { key: string; value: string; was?: string };
function scriptItems(i: WireInput): { edits: ScriptEdit[]; items: WireItem[] } {
  const scripts = typeof i.pkg["scripts"] === "object" && i.pkg["scripts"] !== null ? (i.pkg["scripts"] as Record<string, unknown>) : {};
  const get = (k: string): string | undefined => (typeof scripts[k] === "string" ? (scripts[k] as string) : undefined);
  const policy = scriptPolicy(i);
  const edits: ScriptEdit[] = [];
  const items: WireItem[] = [];
  const keep = (reason: string): void => void items.push({ kind: "keep", path: "package.json", reason });
  // the tolerant build on install
  const inst = get(policy.installScript);
  if (inst !== undefined && RUNS_SOFT.test(inst)) keep(`script ${policy.installScript} present`);
  else edits.push({ key: policy.installScript, value: softScript(inst), ...(inst !== undefined && { was: inst }) });
  // the strict build before the app's own scripts
  const strict = (key: string, before: string | undefined): void => {
    if (before !== undefined && RUNS_BUILD.test(before)) keep(`script ${key} present`);
    else edits.push({ key, value: before === undefined ? "refract build" : `refract build && ${before}`, ...(before !== undefined && { was: before }) });
  };
  if (policy.pre) {
    if (i.jobScripts !== true || get("build") !== undefined || get("prebuild") !== undefined) strict("prebuild", get("prebuild"));
    if (get("typecheck") !== undefined) strict("pretypecheck", get("pretypecheck"));
  } else {
    // no pre* scripts here: the build runs inside the script itself
    const inline = (key: string): void => {
      const s = get(key);
      if (s !== undefined) strict(key, s);
    };
    inline("build");
    inline("typecheck");
    keep(`refract build is inlined into build and typecheck: ${policy.why}`);
  }
  const tb = get("theme:build");
  if (tb === undefined) edits.push({ key: "theme:build", value: "refract build" });
  else keep(RUNS_BUILD.test(tb) ? "script theme:build present" : "script theme:build exists: kept");
  const dev = get("dev");
  if (dev === undefined && i.jobScripts === true) {
    // no dev script to wrap: a watch of its own (`refract dev` needs a command to run, so the watch is `build --watch`)
    const td = get("theme:dev");
    if (td === undefined) edits.push({ key: "theme:dev", value: "refract build --watch" });
    else keep("script theme:dev present");
  }
  if (dev !== undefined) {
    if (/^\s*refract\s+dev\b/.test(dev)) keep("script dev present");
    else {
      const wrapped = wrapDev(dev);
      if (wrapped !== undefined) edits.push({ key: "dev", value: wrapped, was: dev });
      else items.push({ kind: "not-yet", what: `your \`dev\` script (\`${dev}\`) is not one command refract can wrap: run \`${i.exec} refract build --watch\` beside it` });
    }
  }
  return { edits, items };
}

function editScripts(text: string, edits: ScriptEdit[]): string | undefined {
  if (edits.length === 0) return text;
  let t = text;
  const style = jsonStyle(text);
  for (const e of edits) {
    const root = jsonRoot(t);
    if (root === undefined) return undefined;
    const scripts = jprop(root, "scripts");
    const existing = scripts !== undefined && scripts.value.kind === "obj" ? jprop(scripts.value, e.key) : undefined;
    if (existing !== undefined) t = `${t.slice(0, existing.value.start)}${quote(e.value)}${t.slice(existing.value.end)}`;
    else {
      const next = ensureIn(t, ["scripts"], e.key, e.value, style);
      if (next === undefined) return undefined;
      t = next;
    }
  }
  return t;
}

// ---- tsconfig: the effective config, walked through `extends` ----
interface Cfg {
  file: string;
  dir: string;
  json: Record<string, unknown>;
}
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
function readCfg(file: string): Cfg | undefined {
  try {
    const n = jsonRoot(readFileSync(file, "utf8"));
    return n === undefined ? undefined : { file, dir: dirname(file), json: toValue(n) as Record<string, unknown> };
  } catch {
    return undefined;
  }
}
/** The configs a config extends, in the order TypeScript applies them (a later one overrides an earlier); `unknown` when one cannot be found. */
function bases(cfg: Cfg): { list: Cfg[]; unknown: boolean } {
  const ext = cfg.json["extends"];
  const names = typeof ext === "string" ? [ext] : Array.isArray(ext) ? ext.filter((e): e is string => typeof e === "string") : [];
  const list: Cfg[] = [];
  let unknown = false;
  for (const e of names) {
    let found: string | undefined;
    if (/^[./]/.test(e) || isAbsolute(e)) found = [resolve(cfg.dir, e), `${resolve(cfg.dir, e)}.json`, join(resolve(cfg.dir, e), "tsconfig.json")].find((f) => existsSync(f) && /\.json$/.test(f));
    else {
      const req = createRequire(join(cfg.dir, "x.js"));
      for (const c of [e, `${e}.json`, `${e}/tsconfig.json`]) {
        try {
          found = req.resolve(c);
          break;
        } catch {
          /* next */
        }
      }
    }
    const b = found !== undefined ? readCfg(found) : undefined;
    if (b === undefined) unknown = true;
    else list.push(b);
  }
  return { list, unknown };
}
type Found<T> = { value: T; cfg: Cfg } | "unknown" | undefined;
/** The value of a field where the chain defines it (the leaf first, then the last extended config first). */
function findField<T>(cfg: Cfg, pick: (j: Record<string, unknown>) => T | undefined, depth = 0): Found<T> {
  const own = pick(cfg.json);
  if (own !== undefined) return { value: own, cfg };
  if (depth > 12) return "unknown";
  const b = bases(cfg);
  for (const base of [...b.list].reverse()) {
    const r = findField(base, pick, depth + 1);
    if (r !== undefined) return r;
  }
  return b.unknown ? "unknown" : undefined;
}
const compilerString = (k: string) => (j: Record<string, unknown>): string | undefined => {
  const v = isRecord(j["compilerOptions"]) ? (j["compilerOptions"] as Record<string, unknown>)[k] : undefined;
  return typeof v === "string" ? v : undefined;
};
const compilerPaths = (j: Record<string, unknown>): Record<string, unknown> | undefined => {
  const v = isRecord(j["compilerOptions"]) ? (j["compilerOptions"] as Record<string, unknown>)["paths"] : undefined;
  return isRecord(v) ? v : undefined;
};
const patternList = (k: string) => (j: Record<string, unknown>): string[] | undefined => (Array.isArray(j[k]) ? (j[k] as unknown[]).filter((x): x is string => typeof x === "string") : undefined);

/** A glob of tsconfig `include` as a regex over absolute posix paths (a pattern with no extension and no wildcard is a folder). */
function globRegex(baseDir: string, pattern: string): RegExp {
  const abs = posix(resolve(baseDir, pattern)).replace(/\/$/, "");
  const last = abs.slice(abs.lastIndexOf("/") + 1);
  const folder = !/[*?.]/.test(last);
  let out = "";
  for (let i = 0; i < abs.length; i++) {
    const ch = abs[i]!;
    if (abs.startsWith("**/", i)) {
      out += "(?:.*/)?";
      i += 2;
    } else if (abs.startsWith("**", i) && i + 2 === abs.length) {
      out += ".*";
      i += 1;
    } else if (ch === "*") out += "[^/]*";
    else if (ch === "?") out += "[^/]";
    else out += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${out}${folder ? "(?:/.*)?" : ""}$`);
}
const covers = (patterns: readonly string[], baseDir: string, target: string): boolean => patterns.some((p) => globRegex(baseDir, p).test(posix(target)));

/** The tsconfig the app's `tsc` reads: `tsconfig.json`, else `jsconfig.json`; for Vite the app one its `references` point to (a split config). */
function findTsconfig(cwd: string, framework: string): string | undefined {
  const base = firstFile(cwd, ["tsconfig.json", "jsconfig.json"]);
  if (base === undefined) return undefined;
  if (framework !== "vite") return base;
  const cfg = readCfg(join(cwd, base));
  const refs = cfg?.json["references"];
  if (cfg === undefined || !Array.isArray(refs)) return base;
  const files = cfg.json["files"];
  if (!(Array.isArray(files) && files.length === 0) && cfg.json["include"] !== undefined) return base;
  const found = refs
    .flatMap((r) => (isRecord(r) && typeof r["path"] === "string" ? [r["path"] as string] : []))
    .map((p) => posix(relative(cwd, resolve(cwd, /\.json$/.test(p) ? p : join(p, "tsconfig.json")))))
    .filter((p) => existsSync(join(cwd, p)));
  return found.find((p) => /app/i.test(p.slice(p.lastIndexOf("/") + 1))) ?? found[0] ?? base;
}
/** A path a wiring edit may touch: inside the project and in no dot-folder. */
const editable = (rel: string): boolean => !rel.startsWith("..") && !isAbsolute(rel) && !rel.split("/").some((s) => s.startsWith(".") && s !== "." && s !== "..");

function wireTsconfig(cwd: string, file: string, files: Map<string, string>, items: WireItem[], withAlias = true, cover: readonly string[] = [TOKENS], out = "refract"): boolean {
  const manual = (why: string): boolean => {
    items.push({ kind: "not-yet", what: `${file}: add \`"paths": { "${ALIAS}": ["./${out}/index"], "${ALIAS}/*": ["./${out}/*"] }\` to compilerOptions and \`${TOKENS}\` to include (${why})` });
    return false;
  };
  if (!editable(file)) return manual("a generated file under a dot-folder is never edited");
  let text = read(cwd, file)!;
  if (jsonRoot(text) === undefined) return manual("the file is not valid JSON with comments");
  const leaf = readCfg(join(cwd, file));
  if (leaf === undefined) return manual("the file could not be read as a tsconfig");
  const style = jsonStyle(text);
  const baseUrl = findField(leaf, compilerString("baseUrl"));
  const pathsF = findField(leaf, compilerPaths);
  if (pathsF === "unknown" || baseUrl === "unknown") return manual("a config it extends could not be found");
  const effBase = baseUrl === undefined ? undefined : resolve(baseUrl.cfg.dir, baseUrl.value);
  const leafDir = effBase ?? leaf.dir;
  const target = (t: string): string => dotted(posix(relative(leafDir, join(cwd, t))));
  // a theme package (step 198a) has no output folder to alias: only the token types are wired
  const alias: Record<string, string[]> = withAlias ? { [ALIAS]: [target(`${out}/index`)], [`${ALIAS}/*`]: [target(`${out}/*`)] } : {};
  const existing = pathsF === undefined ? {} : pathsF.value;
  const inherited = pathsF !== undefined && pathsF.cfg.file !== leaf.file;
  const missing = Object.keys(alias).filter((k) => existing[k] === undefined);
  let aliasOk = true;
  if (!withAlias) {
    /* a theme package has no alias */
  } else if (missing.length === 0) items.push({ kind: "keep", path: file, reason: "paths present" });
  else {
    let next: string | undefined;
    let shown: string;
    if (inherited) {
      // TypeScript replaces `paths`, so the inherited entries are copied into the leaf: relative to where the leaf resolves them from
      const from = effBase ?? pathsF.cfg.dir;
      const copied: Record<string, unknown> = {};
      let rewritable = true;
      for (const [k, v] of Object.entries(existing)) {
        const list = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
        copied[k] = list.map((t) => {
          if (from === leafDir) return t;
          if (!/^\.\.?\//.test(t) && !isAbsolute(t)) {
            rewritable = false;
            return t;
          }
          return dotted(posix(relative(leafDir, resolve(from, t))));
        });
      }
      if (!rewritable) return manual(`its paths come from ${posix(relative(cwd, pathsF.cfg.file))} with targets that cannot be moved to this folder`);
      const all = { ...copied, ...alias };
      next = ensureIn(text, ["compilerOptions"], "paths", all, style);
      shown = `"paths": ${render(all, null, style)}`;
    } else {
      next = text;
      for (const k of missing) next = next === undefined ? undefined : ensureIn(next, ["compilerOptions", "paths"], k, alias[k], style);
      shown = `"paths": { ${missing.map((k) => `${quote(k)}: ${render(alias[k], null, style)}`).join(", ")} }`;
    }
    // `paths` without `baseUrl` needs TypeScript 4.1 or later (the installed one, when there is one)
    const [major, minor] = (installedVersion(cwd, "typescript") ?? "5.0.0").split(".").map(Number) as [number, number];
    if (next !== undefined && baseUrl === undefined && (major < 4 || (major === 4 && minor < 1))) next = ensureIn(next, ["compilerOptions"], "baseUrl", ".", style);
    if (next === undefined) {
      items.push({ kind: "not-yet", what: `${file}: add \`${shown}\` to compilerOptions (its compilerOptions or paths is not a plain object)` });
      aliasOk = false;
    } else {
      text = next;
      items.push({ kind: "edit", path: file, what: inherited ? `compilerOptions.paths: the ${ALIAS} alias and the entries inherited from ${posix(relative(cwd, pathsF.cfg.file))}` : `compilerOptions.paths: the ${ALIAS} alias`, lines: [shown] });
    }
  }
  // the files that must be covered (the token types; in a theme package also the theme file): the effective include (else a non-empty `files`) must match them; no include anywhere is the default include, which does
  if (cover.length > 0) {
    const inc = findField(leaf, patternList("include"));
    const fil = findField(leaf, patternList("files"));
    const list = cover.map((c) => quote(c)).join(", ");
    if (inc === "unknown" || fil === "unknown") items.push({ kind: "not-yet", what: `${file}: add ${list} to include (a config it extends could not be found)` });
    else if (inc === undefined && (fil === undefined || fil.value.length === 0)) items.push({ kind: "keep", path: file, reason: `${cover.join(", ")} ${cover.length > 1 ? "are" : "is"} covered by the default include` });
    else {
      const need = cover.filter((c) => !(inc !== undefined ? covers(inc.value, inc.cfg.dir, join(cwd, c)) : fil !== undefined && fil.value.includes(c)));
      if (need.length === 0) items.push({ kind: "keep", path: file, reason: `${inc !== undefined ? "include" : "files"} holds ${cover.join(", ")}` });
      else if (inc === undefined && fil !== undefined && fil.cfg.file !== leaf.file) items.push({ kind: "not-yet", what: `${file}: add ${need.map((c) => quote(c)).join(", ")} to files (it is inherited from ${posix(relative(cwd, fil.cfg.file))})` });
      else {
        const key = inc !== undefined ? "include" : "files";
        const own = jprop(jsonRoot(text)!, key);
        if (own !== undefined && own.value.kind === "arr") {
          for (const c of need) {
            const cur = jprop(jsonRoot(text)!, key)!;
            text = insertMember(text, jbox(cur.value as JArr), () => quote(c), style.unit);
          }
          items.push({ kind: "edit", path: file, what: `${key}: ${need.map((c) => (c === TOKENS ? "the token types" : "the theme file")).join(" and ")}`, lines: need.map((c) => quote(c)) });
        } else if (inc !== undefined) {
          // an inherited include that does not match: the leaf gets its own, the inherited patterns moved to this folder
          const moved = inc.value.map((q) => (inc.cfg.dir === leaf.dir ? q : posix(relative(leaf.dir, resolve(inc.cfg.dir, q))) || "."));
          const all = [...moved, ...need];
          const next = ensureIn(text, [], "include", all, style);
          if (next === undefined) items.push({ kind: "not-yet", what: `${file}: add ${need.map((c) => quote(c)).join(", ")} to include` });
          else {
            text = next;
            items.push({ kind: "edit", path: file, what: `include: the inherited patterns from ${posix(relative(cwd, inc.cfg.file))} and ${need.length > 1 ? "the files" : need[0] === TOKENS ? "the token types" : "the theme file"}`, lines: [`"include": ${render(all, null, style)}`] });
          }
        }
      }
    }
  }
  if (text !== read(cwd, file)) files.set(file, text);
  return aliasOk;
}

// ---- Vite ----
export const VITE_CONFIGS = ["vite.config.ts", "vite.config.mts", "vite.config.js", "vite.config.mjs", "vite.config.cts", "vite.config.cjs"];
export function viteObject(ts: Ts, sf: SourceFile): Obj | undefined {
  for (const st of sf.statements) {
    if (!ts.isExportAssignment(st) || st.isExportEquals === true) continue;
    let e: import("typescript").Expression = st.expression;
    if (ts.isCallExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === "defineConfig" && e.arguments.length === 1) e = e.arguments[0]!;
    return ts.isObjectLiteralExpression(e) ? e : undefined;
  }
  return undefined;
}
/** Inserts a line before the first import of a script file (after directives and leading comments), found line by line: no parser needed. Without an import it goes after the directives and comments. */
export function insertFirstImport(text: string, line: string): string {
  const eol = eolOf(text);
  let pos = 0;
  let inBlock = false;
  let after = 0;
  let sawDirective = false;
  // where the JSDoc type of the first statement starts: it stays on that statement, so the import goes above it
  let typed: number | undefined;
  while (pos <= text.length) {
    const nl = text.indexOf("\n", pos);
    const end = nl === -1 ? text.length : nl;
    const t = text.slice(pos, end).replace(/\r$/, "").trim();
    const next = nl === -1 ? text.length + 1 : nl + 1;
    if (t === "" && !inBlock) typed = undefined;
    if (!inBlock && t.startsWith("/**") && /@(?:type|satisfies)\b/.test(text.slice(pos, text.indexOf("*/", pos)))) typed = pos;
    if (inBlock) {
      if (t.includes("*/")) inBlock = false;
    } else if (t === "" || t.startsWith("//") || t.startsWith("#!")) {
      // blank, a comment or a shebang
    } else if (t.startsWith("/*")) {
      if (!t.includes("*/")) inBlock = true;
    } else if (/^(["'])use [a-z ]+\1;?[ \t]*(?:\/\/.*)?$/.test(t)) {
      after = end;
      sawDirective = true;
    } else if (/^import\b(?![ \t]*[(.])/.test(t)) {
      return `${text.slice(0, pos)}${line}${eol}${text.slice(pos)}`;
    } else {
      // code with no import before it
      if (sawDirective) return `${text.slice(0, after)}${eol}${line}${text.slice(after)}`;
      return `${text.slice(0, typed ?? pos)}${line}${eol}${eol}${text.slice(typed ?? pos)}`;
    }
    pos = next;
  }
  return sawDirective ? `${text.slice(0, after)}${eol}${line}${text.slice(after)}` : `${line}${eol}${text}`;
}
/** Inserts a line after the last import of a script file (the Vite config's `node:url`), found by the parser; after a trailing comment on that line, never inside it. */
export function addImportAfterLast(ts: Ts, file: string, text: string, line: string): string {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const imports = sf.statements.filter(ts.isImportDeclaration);
  if (imports.length === 0) return insertFirstImport(text, line);
  const at = imports[imports.length - 1]!.end;
  const nl = text.indexOf("\n", at);
  const rest = text.slice(at, nl === -1 ? text.length : nl).replace(/\r$/, "");
  const lineEnd = /^[ \t]*(\/\/.*)?$/.test(rest) ? at + rest.length : at;
  return `${text.slice(0, lineEnd)}${eolOf(text)}${line}${text.slice(lineEnd)}`;
}

/** Does the Vite config use a plugin or option that reads the tsconfig `paths`? (Listing the package in `package.json` is not use.) */
function readsTsconfigPaths(text: string): boolean {
  const imp = /import\s+(\w+)\s+from\s+["']vite-tsconfig-paths["']/.exec(text)?.[1];
  return (imp !== undefined && new RegExp(`\\b${imp}\\s*\\(`).test(text)) || /\btsconfigPaths\s*:\s*true\b/.test(text);
}

/** Returns true when `@refract-theme` is read from there (a paths plugin in use, or the alias added or already present). */
function wireVite(ts: Ts | undefined, cwd: string, files: Map<string, string>, items: WireItem[], out = "refract"): boolean {
  const file = firstFile(cwd, VITE_CONFIGS);
  const line = `resolve.alias["${ALIAS}"] = fileURLToPath(new URL("./${out}", import.meta.url))`;
  if (file === undefined) {
    items.push({ kind: "not-yet", what: `Vite: no vite.config found: add \`${line}\` (import { fileURLToPath } from "node:url") or use vite-tsconfig-paths` });
    return false;
  }
  const text = read(cwd, file)!;
  if (readsTsconfigPaths(text)) {
    items.push({ kind: "keep", path: file, reason: "the tsconfig paths are read: no alias needed" });
    return true;
  }
  if (text.includes(ALIAS)) {
    items.push({ kind: "keep", path: file, reason: "resolve.alias present" });
    return true;
  }
  const fail = (why: string): boolean => {
    items.push({ kind: "not-yet", what: `${file}: add \`${line}\` to the config (${why}; \`import { fileURLToPath } from "node:url"\`)` });
    return false;
  };
  if (/\.cts$|\.cjs$/.test(file)) return fail("a CommonJS config");
  if (ts === undefined) {
    // No compiler API (TypeScript 7 is the native compiler, a plain JavaScript app has none): the stock create-vite shape is edited as text, any other config is a line to add.
    const why = Number((installedVersion(cwd, "typescript") ?? "0").split(".")[0]) >= 7 ? "TypeScript 7 has no compiler API this edit needs" : "TypeScript could not be loaded";
    const open = /\bexport\s+default\s+defineConfig\(\s*\{/.exec(text);
    if (open === null || /\bresolve\b|\balias\b/.test(text) || text.indexOf("defineConfig(", open.index + open[0].length) !== -1) return fail(`${why}, and the config is not the stock \`defineConfig({ … })\` shape`);
    const st = scriptStyle(text);
    const unit = st.unit;
    const value = `fileURLToPath(new URL(${st.str(`./${out}`)}, import.meta.url))`;
    const member = `resolve: { alias: { ${st.key(ALIAS)}: ${value} } },`;
    let withAlias = `${text.slice(0, open.index + open[0].length)}${eolOf(text)}${unit}${member}${text.slice(open.index + open[0].length)}`;
    const lines = [member];
    if (!/\bfileURLToPath\b/.test(text)) {
      const imp = `import { fileURLToPath } from ${st.str("node:url")}${st.semi}`;
      withAlias = insertFirstImport(withAlias, imp);
      lines.unshift(imp);
    }
    files.set(file, withAlias);
    items.push({ kind: "edit", path: file, what: `resolve.alias: ${ALIAS} (Vite does not read tsconfig paths by itself; ${why})`, lines });
    return true;
  }
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const obj = viteObject(ts, sf);
  if (obj === undefined) return fail("the config is not a plain object");
  const style = { ...scriptStyle(text), trailing: true };
  const value = new Raw(`fileURLToPath(new URL(${style.str(`./${out}`)}, import.meta.url))`);
  const resolveProp = findProp(ts, obj, "resolve");
  let next: string;
  let shown: string;
  if (resolveProp === undefined) {
    next = insertMember(text, boxOf(sf, obj), (ind) => `resolve: ${render({ alias: { [ALIAS]: value } }, ind, style)}`, style.unit);
    shown = `resolve: { alias: { ${style.key(ALIAS)}: ${value.text} } }`;
  } else {
    if (!ts.isObjectLiteralExpression(resolveProp.initializer)) return fail("resolve is not a plain object");
    const alias = findProp(ts, resolveProp.initializer, "alias");
    if (alias === undefined) {
      next = insertMember(text, boxOf(sf, resolveProp.initializer), (ind) => `alias: ${render({ [ALIAS]: value }, ind, style)}`, style.unit);
      shown = `alias: { ${style.key(ALIAS)}: ${value.text} }`;
    } else {
      if (!ts.isObjectLiteralExpression(alias.initializer)) return fail("resolve.alias is not a plain object");
      next = insertMember(text, boxOf(sf, alias.initializer), () => `${style.key(ALIAS)}: ${value.text}`, style.unit);
      shown = `${style.key(ALIAS)}: ${value.text}`;
    }
  }
  const lines = [shown];
  if (!/\bfileURLToPath\b/.test(text)) {
    const imp = `import { fileURLToPath } from ${style.str("node:url")}${style.semi}`;
    next = addImportAfterLast(ts, file, next, imp);
    lines.unshift(imp);
  }
  files.set(file, next);
  items.push({ kind: "edit", path: file, what: `resolve.alias: ${ALIAS} (Vite does not read tsconfig paths by itself)`, lines });
  return true;
}

// ---- the CSS import ----
export const entries = (framework: string, router: "app" | "pages" | undefined): string[] | undefined => {
  const ext = (b: string, exts: string[]): string[] => exts.map((e) => `${b}.${e}`);
  if (framework === "next") return router === "app" ? ["app", "src/app"].flatMap((d) => ext(`${d}/layout`, ["tsx", "jsx", "js"])) : ["pages", "src/pages"].flatMap((d) => ext(`${d}/_app`, ["tsx", "jsx", "js"]));
  if (framework === "vite") return ext("src/main", ["tsx", "ts", "jsx", "js"]);
  return undefined;
};
const cssRel = (file: string, out = "refract"): string => dotted(posix(relative(dirname(file), `${out}/theme.css`)));
const NAMES: Record<string, string> = { astro: "Astro", nuxt: "Nuxt", sveltekit: "SvelteKit", remix: "Remix", angular: "Angular" };
/** The theme's output as an app names it: the file that names it, the output folder and, under `link` or `package`, the theme package. */
export interface ThemeAt {
  from: string;
  out: string;
  name?: string;
}
/** Is `spec` the output file `leaf`: by the alias, the package, any path ending in `refract/<leaf>`, or a path that resolves to `<out>/<leaf>`? `bare` (CSS and HTML): a path without `./` is relative too. */
export function isThemeFile(spec: string, at: ThemeAt, leaf: string, bare = false): boolean {
  if (spec === `${ALIAS}/${leaf}` || (at.name !== undefined && spec === `${at.name}/${leaf}`)) return true;
  if (new RegExp(`\\brefract/${leaf.replace(".", "\\.")}$`).test(spec)) return true;
  if (!spec.endsWith(`/${leaf}`)) return false;
  const places = spec.startsWith("@/") ? [`src/${spec.slice(2)}`, spec.slice(2)] : spec.startsWith("/") ? [spec.slice(1)] : bare || spec.startsWith(".") ? [`${dirname(at.from)}/${spec}`] : [];
  return places.some((p) => posixPath.normalize(posix(p)) === posixPath.normalize(`${at.out}/${leaf}`));
}
/** The first import (a script) or `<link>` (HTML) of the output file `leaf` in `text`, as a pattern that matches that one. */
export function themeRef(text: string, at: ThemeAt, leaf: string, kind: "import" | "link"): RegExp | undefined {
  const all = kind === "import" ? /import\s+["']([^"']+)["']/g : /<link[^>]*href=["']([^"']+)["'][^>]*>/g;
  for (const m of text.matchAll(all)) if (isThemeFile(m[1]!, at, leaf, kind === "link")) return new RegExp(m[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return undefined;
}
/** A line of `text` that matches `at`, as its range (without the end of line). */
const lineOf = (text: string, at: number): { start: number; end: number } => {
  const nl = text.indexOf("\n", at);
  const end = nl === -1 ? text.length : nl;
  return { start: text.lastIndexOf("\n", at) + 1, end: text[end - 1] === "\r" ? end - 1 : end };
};
/**
 * `fonts.css` beside the theme sheet ("Font faces": every CSS output prints the faces once to their own document-level file, `init` wires it next to the theme sheet). The file exists only when the
 * theme has font faces, which `init` does not know before a build (a new theme has none): the build's output says, so it is wired when `<out>/fonts.css` is on disk, on `init`'s run after its first build and on a re-run.
 * `link` is the line of the theme's sheet (an import or a `<link>`); the new line is that line with `theme.css` read as `fonts.css`, right after it, in the file's own style.
 */
function addFonts(text: string, link: RegExp, has: boolean): { text: string; line: string } | undefined {
  if (has) return undefined;
  const m = link.exec(text);
  if (m === null) return undefined;
  const { start, end } = lineOf(text, m.index);
  // the last `theme.css` of the line is the file (a folder or alias above it may hold the same text)
  const was = text.slice(start, end), at = was.lastIndexOf("theme.css");
  const line = at === -1 ? was : `${was.slice(0, at)}fonts.css${was.slice(at + "theme.css".length)}`;
  return { text: `${text.slice(0, end)}${eolOf(text)}${line}${text.slice(end)}`, line: line.trim() };
}

function wireEntry(i: WireInput, aliasRead: boolean, files: Map<string, string>, items: WireItem[]): void {
  const { cwd, framework, router } = i;
  const fonts = existsSync(join(cwd, i.outDir ?? "refract", "fonts.css"));
  if (framework === "plain") {
    const html = firstFile(cwd, ["index.html"]);
    const link = '<link rel="stylesheet" href="/refract/theme.css">';
    if (html === undefined) {
      items.push({ kind: "not-yet", what: `link \`/refract/theme.css\` from your page's <head>: \`${link}\`` });
      return;
    }
    const text = read(cwd, html)!;
    const at_: ThemeAt = { from: html, out: i.outDir ?? "refract", ...((i.link ?? i.published) !== undefined && { name: (i.link ?? i.published)!.name }) };
    const themeLink = (t: string): RegExp | undefined => themeRef(t, at_, "theme.css", "link");
    const hasFonts = (t: string): boolean => themeRef(t, at_, "fonts.css", "link") !== undefined;
    const present = themeLink(text);
    if (present !== undefined) {
      const more = fonts ? addFonts(text, present, hasFonts(text)) : undefined;
      if (more === undefined) items.push({ kind: "keep", path: html, reason: "stylesheet link present" });
      else {
        files.set(html, more.text);
        items.push({ kind: "edit", path: html, what: "the fonts link (the theme has font faces)", lines: [more.line] });
      }
      return;
    }
    const at = text.search(/<\/head>/i);
    if (at === -1) {
      items.push({ kind: "not-yet", what: `add \`${link}\` to \`${html}\` (no </head> found; serve the refract folder as static files)` });
      return;
    }
    // on its own line before </head>, one step deeper than it
    const eol = eolOf(text);
    const lineStart = text.lastIndexOf("\n", at - 1) + 1;
    const onOwnLine = text.slice(lineStart, at).trim() === "";
    const head = lineIndent(text, at);
    const linked = onOwnLine ? `${text.slice(0, lineStart)}${head}  ${link}${eol}${text.slice(lineStart)}` : `${text.slice(0, at)}${link}${text.slice(at)}`;
    const more = fonts ? addFonts(linked, themeLink(linked)!, hasFonts(linked)) : undefined;
    files.set(html, more?.text ?? linked);
    items.push({ kind: "edit", path: html, what: "the stylesheet link (serve the refract folder as static files)", lines: more === undefined ? [link] : [link, more.line] });
    return;
  }
  const candidates = entries(framework, router);
  if (candidates === undefined) {
    const sheet = framework === "angular" ? 'add `"refract/theme.css"` to the `styles` list of `angular.json`' : framework === "nuxt" ? `add \`./refract/theme.css\` to the \`css\` list of \`${["nuxt.config.ts", "nuxt.config.js", "nuxt.config.mjs"].find((f) => existsSync(join(cwd, f))) ?? "nuxt.config.ts"}\`` : `add the import yourself: import "${CSS}" (or "./refract/theme.css", relative to that file) in your app's entry`;
    items.push({ kind: "not-yet", what: `${NAMES[framework] ?? framework}: ${sheet}, map ${ALIAS} to ./refract/index and ${ALIAS}/* to ./refract/* in its config, and add ${TOKENS} to your tsconfig include` });
    return;
  }
  const file = firstFile(cwd, candidates);
  if (file === undefined) {
    items.push({ kind: "not-yet", what: `import "./refract/theme.css" in your app's entry (the path is relative to that file)` });
    return;
  }
  const text = read(cwd, file)!;
  const at: ThemeAt = { from: file, out: i.outDir ?? "refract", ...((i.link ?? i.published) !== undefined && { name: (i.link ?? i.published)!.name }) };
  const cssImport = (t: string): RegExp | undefined => themeRef(t, at, "theme.css", "import");
  const hasFonts = (t: string): boolean => themeRef(t, at, "fonts.css", "import") !== undefined;
  const present = cssImport(text);
  if (present !== undefined) {
    const more = fonts ? addFonts(text, present, hasFonts(text)) : undefined;
    if (more === undefined) items.push({ kind: "keep", path: file, reason: "CSS import present" });
    else {
      files.set(file, more.text);
      items.push({ kind: "edit", path: file, what: "the theme's font faces, after its CSS (the theme has font faces)", lines: [more.line] });
    }
    return;
  }
  const st = scriptStyle(text);
  const line = `import ${st.str(aliasRead ? CSS : cssRel(file, i.outDir))}${st.semi}`;
  const placed = insertFirstImport(text, line);
  const more = fonts ? addFonts(placed, cssImport(placed)!, hasFonts(placed)) : undefined;
  files.set(file, more?.text ?? placed);
  items.push({ kind: "edit", path: file, what: aliasRead ? "the theme's CSS, first among the imports" : "the theme's CSS, first among the imports (relative path: the alias is not wired)", lines: more === undefined ? [line] : [line, more.line] });
}

// ---- ignores and sort-keys ----
function ignoreFile(cwd: string, rel: string, create: boolean, files: Map<string, string>, items: WireItem[], scope: Scope = BOTH): void {
  const old = read(cwd, rel);
  if (old === undefined && !create) return;
  const have = new Set((old ?? "").split(/\r?\n/).map((l) => l.trim()));
  const has = (alts: string[]): boolean => alts.some((a) => have.has(a));
  const missing = [...(!scope.refract || has(["refract/", "/refract/", "refract", "/refract", "refract/*", "refract/**", "/refract/*", "/refract/**"]) ? [] : [IGNORES[0]!]), ...(!scope.tokens || has(["*.tokens.d.ts", "**/*.tokens.d.ts"]) ? [] : [IGNORES[1]!])];
  if (missing.length === 0) {
    items.push({ kind: "keep", path: rel, reason: "ignores present" });
    return;
  }
  const eol = eolOf(old ?? "");
  const header = have.has("# refract") ? [] : ["# refract"];
  const body = old === undefined || old === "" ? "" : `${old}${old.endsWith("\n") ? "" : eol}${header.length > 0 ? eol : ""}`;
  files.set(rel, `${body}${[...header, ...missing].join(eol)}${eol}`);
  items.push({ kind: "edit", path: rel, what: old === undefined ? "created" : "the build output", lines: [...header, ...missing], ...(old === undefined && { created: true }) });
}

/** The installed version of a package (its `node_modules` copy, here or in a parent folder). */
function installedVersion(cwd: string, name: string): string | undefined {
  for (let d = cwd; ; d = dirname(d)) {
    try {
      const v = (JSON.parse(readFileSync(join(d, "node_modules", ...name.split("/"), "package.json"), "utf8")) as { version?: unknown }).version;
      if (typeof v === "string") return v;
    } catch {
      /* not here */
    }
    if (dirname(d) === d) return undefined;
  }
}

function wireBiome(cwd: string, files: Map<string, string>, items: WireItem[], scope: Scope = BOTH): void {
  const file = firstFile(cwd, ["biome.json", "biome.jsonc"]);
  if (file === undefined) return;
  const text = read(cwd, file)!;
  const p = jsonRoot(text);
  const major = Number(/^(\d+)\./.exec(installedVersion(cwd, "@biomejs/biome") ?? "")?.[1] ?? NaN);
  const manual = (why: string): void => void items.push({ kind: "not-yet", what: `${file}: add \`refract\` and \`**/*.tokens.d.ts\` to files.ignore (Biome 1) or \`!refract\` and \`!**/*.tokens.d.ts\` to files.includes (Biome 2) (${why})` });
  if (p === undefined) return manual("the file is not valid JSON with comments");
  if (Number.isNaN(major)) return manual("the installed Biome version could not be read, and its ignore setting differs between 1 and 2");
  const v2 = major >= 2;
  const key = v2 ? "includes" : "ignore";
  const wanted = v2 ? ["!refract", "!**/*.tokens.d.ts"] : ["refract", "**/*.tokens.d.ts"];
  const files0 = jprop(p, "files");
  const arrProp = files0 !== undefined && files0.value.kind === "obj" ? jprop(files0.value, key) : undefined;
  const have = arrProp !== undefined && arrProp.value.kind === "arr" ? jstrings(arrProp.value) : [];
  const missing = wanted.filter((_w, n) => (n === 0 ? scope.refract : scope.tokens) && !have.some((h) => (n === 0 ? /refract/.test(h) && !/tokens/.test(h) : /tokens\.d\.ts/.test(h))));
  if (missing.length === 0) {
    items.push({ kind: "keep", path: file, reason: "ignores present" });
    return;
  }
  const style = jsonStyle(text);
  let next: string | undefined = text;
  if (arrProp === undefined) next = ensureIn(text, ["files"], key, v2 ? ["**", ...missing] : missing, style);
  else if (arrProp.value.kind === "arr") {
    for (const m of missing) {
      const q = jsonRoot(next!)!;
      const arr = jprop((jprop(q, "files")!.value as JObj), key)!.value as JArr;
      next = insertMember(next!, jbox(arr), () => quote(m), style.unit);
    }
  } else next = undefined;
  if (next === undefined) return manual("files.ignore is not a plain list");
  files.set(file, next);
  items.push({ kind: "edit", path: file, what: `files.${key}: the build output (Biome ${major})`, lines: missing.map(quote) });
}

const ESLINT_FLAT = ["eslint.config.js", "eslint.config.mjs", "eslint.config.cjs", "eslint.config.ts", "eslint.config.mts", "eslint.config.cts"];
const ESLINT_OLD = [".eslintrc.json", ".eslintrc.js", ".eslintrc.cjs", ".eslintrc.yml", ".eslintrc.yaml", ".eslintrc"];
/** A script's text without its comments (strings are not parsed: `//` inside one is rare in an ESLint config and only hides a match). */
const stripComments = (t: string): string => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const SORT_KEYS_ON = /(?<![\w/@.-])["']?sort-keys["']?\s*:\s*(?:\[\s*)?(?:["'](?:error|warn|2|1)["']|[12]\b)/;
const SORT_KEYS_OFF_FOR_THEME = /files\s*:\s*\[[^\]]*\*\*\/\*\.theme\.ts[^\]]*\][^}]*sort-keys["']?\s*:\s*["']off["']/s;

/** The container the config's flat entries go into: the array itself, `defineConfig([…])`, `tseslint.config(…)`, or an identifier bound to one of them. */
function eslintBox(ts: Ts, sf: SourceFile, text: string): Box | undefined {
  const unwrap = (e: import("typescript").Expression): import("typescript").Expression => {
    let x = e;
    while (ts.isParenthesizedExpression(x) || ts.isAsExpression(x) || ts.isSatisfiesExpression(x)) x = x.expression;
    return x;
  };
  const resolveId = (e: import("typescript").Expression): import("typescript").Expression => {
    const x = unwrap(e);
    if (!ts.isIdentifier(x)) return x;
    for (const st of sf.statements) {
      if (!ts.isVariableStatement(st)) continue;
      for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name) && d.name.text === x.text && d.initializer !== undefined) return unwrap(d.initializer);
    }
    return x;
  };
  let root: import("typescript").Expression | undefined;
  for (const st of sf.statements) {
    if (ts.isExportAssignment(st) && st.isExportEquals !== true) root = st.expression;
    else if (ts.isExpressionStatement(st) && ts.isBinaryExpression(st.expression) && st.expression.operatorToken.kind === ts.SyntaxKind.EqualsToken && st.expression.left.getText(sf) === "module.exports") root = st.expression.right;
  }
  if (root === undefined) return undefined;
  const e = resolveId(root);
  if (ts.isArrayLiteralExpression(e)) return boxOf(sf, e);
  if (ts.isCallExpression(e) && /(^|\.)(defineConfig|config)$/.test(e.expression.getText(sf))) {
    const only = e.arguments.length === 1 ? unwrap(e.arguments[0]!) : undefined;
    if (only !== undefined && ts.isArrayLiteralExpression(only)) return boxOf(sf, only);
    const open = text.indexOf("(", e.expression.end);
    return { open, close: e.end - 1, starts: e.arguments.map((a) => a.getStart(sf)), ends: e.arguments.map((a) => a.end) };
  }
  return undefined;
}

/** The flat config's array found without a parser (no TypeScript): `export default [`, `export default defineConfig([` / `x.config([`, or an identifier bound to one of them by `const x = …`. Strings, templates and comments are skipped; the elements are found at depth 0. */
function eslintBoxText(t: string): Box | undefined {
  const head = /export\s+default\s+(?:\w+\.)?(?:defineConfig|config)\s*\(\s*\[|export\s+default\s*\[|module\.exports\s*=\s*\[/.exec(t);
  let at = head === null ? -1 : head.index + head[0].length - 1;
  if (at < 0) {
    const id = /export\s+default\s+([A-Za-z_$][\w$]*)\s*;?\s*$/m.exec(t)?.[1];
    const decl = id === undefined ? null : new RegExp(`(?:const|let|var)\\s+${id}\\s*=\\s*(?:(?:\\w+\\.)?(?:defineConfig|config)\\s*\\(\\s*)?\\[`).exec(t);
    if (decl !== null) at = decl.index + decl[0].length - 1;
  }
  if (at < 0) return undefined;
  const starts: number[] = [];
  const ends: number[] = [];
  let depth = 0;
  let last = -1;
  let startOfEl = -1;
  for (let i = at; i < t.length; i++) {
    const ch = t[i]!;
    if (ch === "/" && (t[i + 1] === "/" || t[i + 1] === "*")) {
      i = skipTrivia(t, i) - 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const q = ch;
      let j = i + 1;
      while (j < t.length && t[j] !== q) j += t[j] === "\\" ? 2 : 1;
      if (depth === 1 && startOfEl < 0) startOfEl = i;
      last = j;
      i = j;
      continue;
    }
    if (/\s/.test(ch)) continue;
    if (ch === "[" || ch === "(" || ch === "{") {
      depth++;
      if (depth === 2 && startOfEl < 0) startOfEl = i;
      if (depth > 1) last = i;
      continue;
    }
    if (ch === "]" || ch === ")" || ch === "}") {
      depth--;
      if (depth === 0) {
        if (startOfEl >= 0) {
          starts.push(startOfEl);
          ends.push(last + 1);
        }
        return { open: at, close: i, starts, ends };
      }
      last = i;
      continue;
    }
    if (ch === "," && depth === 1) {
      if (startOfEl >= 0) {
        starts.push(startOfEl);
        ends.push(last + 1);
      }
      startOfEl = -1;
      continue;
    }
    if (depth === 1 && startOfEl < 0) startOfEl = i;
    last = i;
  }
  return undefined;
}

function wireEslint(ts: Ts | undefined, cwd: string, files: Map<string, string>, items: WireItem[], scope: Scope = BOTH): void {
  const flat = firstFile(cwd, ESLINT_FLAT);
  const old = firstFile(cwd, ESLINT_OLD);
  if (flat === undefined && old !== undefined) {
    items.push({ kind: "not-yet", what: `${old}: add \`refract/\` and \`*.tokens.d.ts\` to its ignore patterns, and turn sort-keys off for theme.ts if it is on` });
    return;
  }
  if (flat === undefined) return;
  let text = read(cwd, flat)!;
  const bare = stripComments(text);
  const ignoresDone = (!scope.refract || /refract\/(?:\*\*)?["']/.test(bare)) && (!scope.tokens || /tokens\.d\.ts/.test(bare));
  const sortOn = SORT_KEYS_ON.test(bare);
  const sortDone = !sortOn || SORT_KEYS_OFF_FOR_THEME.test(bare);
  if (ignoresDone) items.push({ kind: "keep", path: flat, reason: "ignores present" });
  if (sortOn && sortDone) items.push({ kind: "keep", path: flat, reason: "sort-keys off for theme files present" });
  const st = scriptStyle(text);
  const list = (xs: string[]): string => `[${xs.map(st.str).join(", ")}]`;
  const todo: { what: string; obj: string; manual: string }[] = [];
  if (!ignoresDone) todo.push({ what: "the build output ignores", obj: `{ ignores: ${list([...(scope.refract ? ["refract/"] : []), ...(scope.tokens ? ["*.tokens.d.ts"] : [])])} }`, manual: `add ${[...(scope.refract ? ["`refract/`"] : []), ...(scope.tokens ? ["`*.tokens.d.ts`"] : [])].join(" and ")} to the ignores` });
  if (!sortDone) {
    const obj = `{ files: ${list(["theme.ts", "**/*.theme.ts"])}, rules: { ${st.key("sort-keys")}: ${st.str("off")} } }`;
    todo.push({ what: "sort-keys off for the theme files (key order is meaning)", obj, manual: `append \`${obj}\` to the config array` });
  }
  if (todo.length === 0) return;
  const unit = indentUnit(text);
  const boxFor = (t: string): Box | undefined => (ts === undefined ? eslintBoxText(t) : eslintBox(ts, ts.createSourceFile(flat, t, ts.ScriptTarget.Latest, true), t));
  if (boxFor(text) === undefined) {
    for (const t of todo) items.push({ kind: "not-yet", what: `${flat}: ${t.manual} (the config is not an array, defineConfig([…]) or config(…))` });
    return;
  }
  for (const t of todo) {
    text = insertMember(text, boxFor(text)!, () => t.obj, unit);
    items.push({ kind: "edit", path: flat, what: t.what, lines: [t.obj] });
  }
  files.set(flat, text);
}

/** Does a planned file still parse? (Text files other than scripts and JSON always do.) */
export function parses(ts: Ts | undefined, rel: string, text: string): boolean {
  if (/\.jsonc?$/.test(rel)) return jsonRoot(text) !== undefined;
  if (ts !== undefined && /\.[cm]?[jt]sx?$/.test(rel)) return diagnostics(ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true)) === 0;
  return true;
}

/** Plans the wiring of a single app that builds to CSS. Reads files only. */
export async function planWiring(i: WireInput): Promise<WirePlan> {
  const { cwd } = i;
  const files = new Map<string, string>();
  const items: WireItem[] = [];
  let ts: Ts | undefined;
  if (i.noTypescript !== true) {
    try {
      ts = await loadTypescriptFrom(cwd);
    } catch {
      ts = undefined;
    }
  }
  /** Plans one part on its own: a throw (a TypeScript that fails inside its API, a file that cannot be read) prints that part and leaves the rest. */
  const part = <T>(label: string, manual: string, fn: (f: Map<string, string>, it: WireItem[]) => T): T | undefined => {
    const f = new Map<string, string>();
    const it: WireItem[] = [];
    try {
      const r = fn(f, it);
      for (const [k, v] of f) files.set(k, v);
      items.push(...it);
      return r;
    } catch (e) {
      items.push({ kind: "not-yet", what: `${label}: ${manual} (could not be planned: ${e instanceof Error ? e.message.split("\n")[0] : String(e)})` });
      return undefined;
    }
  };

  part("package.json", "add the scripts prepare (`refract build --soft || exit 0`), prebuild and theme:build", (f, it) => {
    const { edits, items: scriptKeeps } = scriptItems(i);
    const pkgText = read(cwd, "package.json")!;
    let text = pkgText;
    if (edits.length > 0) {
      const next = editScripts(text, edits);
      if (next === undefined) it.push({ kind: "not-yet", what: `package.json: add ${edits.map((e) => `"${e.key}": ${quote(e.value)}`).join(", ")} to scripts` });
      else {
        text = next;
        for (const e of edits) it.push({ kind: "edit", path: "package.json", what: `script ${e.key}`, lines: [e.was !== undefined ? `"${e.key}": ${quote(e.was)} -> ${quote(e.value)}` : `"${e.key}": ${quote(e.value)}`] });
      }
    }
    // the edge from the app to the theme package (Q1100): a task runner's graph, `turbo prune` and a filtered install follow it
    if (i.themeDep !== undefined) {
      const { name, spec } = i.themeDep;
      const listed = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"].some((k) => typeof i.pkg[k] === "object" && i.pkg[k] !== null && name in (i.pkg[k] as object));
      if (listed) it.push({ kind: "keep", path: "package.json", reason: `dependency ${name} present` });
      else {
        const next = ensureIn(text, ["devDependencies"], name, spec, jsonStyle(text));
        if (next === undefined) it.push({ kind: "not-yet", what: `package.json: add "${name}": ${quote(spec)} to devDependencies (the theme package: the app's task graph needs the edge)` });
        else {
          text = next;
          it.push({ kind: "edit", path: "package.json", what: "devDependencies: the theme package", lines: [`${quote(name)}: ${quote(spec)}`] });
        }
      }
    }
    if (text !== pkgText) f.set("package.json", text);
    it.push(...scriptKeeps);
  });

  // the alias and the token types: Next and Vite; the other frameworks are printed with their entry
  let aliasRead = false;
  let typesRead = true;
  if (i.noCss !== true && (i.framework === "next" || i.framework === "vite")) {
    const manual = `map ${ALIAS} in its paths and add ${TOKENS} to its include`;
    const tsconfig = part("tsconfig", manual, () => findTsconfig(cwd, i.framework));
    if (tsconfig === undefined) items.push({ kind: "keep", path: "tsconfig.json", reason: `none found (a plain JS app): the ${ALIAS} alias and the token types are not wired` });
    else aliasRead = typesRead = part(tsconfig, manual, (f, it) => wireTsconfig(cwd, tsconfig, f, it, true, i.sharedTheme === true ? [] : [TOKENS], i.outDir)) ?? false;
    if (i.framework === "vite") aliasRead = part("vite.config", `add resolve.alias["${ALIAS}"]`, (f, it) => wireVite(ts, cwd, f, it, i.outDir)) ?? false;
  }

  if (i.noCss !== true && i.noCssEntry !== true) part("entry", "import the theme's CSS", (f, it) => wireEntry(i, aliasRead, f, it));

  // ignores
  const scope: Scope = { refract: true, tokens: i.sharedTheme !== true };
  part(".gitignore", "add /refract/ and *.tokens.d.ts", (f, it) => ignoreFile(cwd, ".gitignore", true, f, it, scope));
  part(".prettierignore", "add /refract/ and *.tokens.d.ts", (f, it) => ignoreFile(cwd, ".prettierignore", false, f, it, scope));
  part(".eslintignore", "add /refract/ and *.tokens.d.ts", (f, it) => ignoreFile(cwd, ".eslintignore", false, f, it, scope));
  part("biome", "add the build output to its ignores", (f, it) => wireBiome(cwd, f, it, scope));
  part("eslint", "add the build output to its ignores and turn sort-keys off for the theme files", (f, it) => wireEslint(ts, cwd, f, it, scope));

  // an edit whose result does not parse is not written: it is printed as the lines to add
  for (const [rel, text] of [...files]) {
    if (parses(ts, rel, text)) continue;
    files.delete(rel);
    const bad = items.filter((x) => x.kind === "edit" && x.path === rel);
    for (const b of bad) items.splice(items.indexOf(b), 1);
    items.push({ kind: "not-yet", what: `${rel}: add ${bad.flatMap((b) => (b.kind === "edit" ? b.lines : [])).join("; ")} (the edit would not parse, so nothing was changed)` });
  }
  return { items, files, alias: aliasRead && typesRead };
}

/** What the wiring of a theme package needs: its folder, its package.json and the package manager. */
export type ThemeWireInput = Pick<WireInput, "cwd" | "pkg" | "manager" | "exec" | "noTypescript" | "root"> & { /** The theme file of the package (`theme.ts`): the tsconfig include must cover it. */ themeFile: string };

/**
 * Plans the wiring of a theme package of a monorepo (`init --theme packages/ui`): its own tolerant `prepare` (`refract build --soft || exit 0`; Yarn 2+ gets it as `postinstall`),
 * which writes `theme.tokens.d.ts` beside the theme; the token types and the theme file in the `include` of its tsconfig; the `@refract-theme` alias (the package prints no CSS or JS, `adapters: []`,
 * but its `refract/` folder will hold the declarations); the ignores (`/refract/`, `*.tokens.d.ts`); and the `sort-keys` override. It has no CSS import and no `prebuild`: an app's build writes only the app's folder. Reads files only.
 */
export async function planThemePackage(i: ThemeWireInput): Promise<WirePlan> {
  const { cwd } = i;
  const files = new Map<string, string>();
  const items: WireItem[] = [];
  let ts: Ts | undefined;
  if (i.noTypescript !== true) {
    try {
      ts = await loadTypescriptFrom(cwd);
    } catch {
      ts = undefined;
    }
  }
  const part = <T>(label: string, manual: string, fn: (f: Map<string, string>, it: WireItem[]) => T): T | undefined => {
    const f = new Map<string, string>();
    const it: WireItem[] = [];
    try {
      const r = fn(f, it);
      for (const [k, v] of f) files.set(k, v);
      items.push(...it);
      return r;
    } catch (e) {
      items.push({ kind: "not-yet", what: `${label}: ${manual} (could not be planned: ${e instanceof Error ? e.message.split("\n")[0] : String(e)})` });
      return undefined;
    }
  };
  part("package.json", `add the script prepare (\`${SOFT}\`)`, (f, it) => {
    const scripts = typeof i.pkg["scripts"] === "object" && i.pkg["scripts"] !== null ? (i.pkg["scripts"] as Record<string, unknown>) : {};
    const key = scriptPolicy({ cwd, pkg: i.pkg, manager: i.manager, ...(i.root !== undefined && { root: i.root }) }).installScript;
    const was = typeof scripts[key] === "string" ? (scripts[key] as string) : undefined;
    if (was !== undefined && RUNS_SOFT.test(was)) {
      it.push({ kind: "keep", path: "package.json", reason: `script ${key} present` });
      return;
    }
    const value = softScript(was);
    const next = editScripts(read(cwd, "package.json")!, [{ key, value, ...(was !== undefined && { was }) }]);
    if (next === undefined) it.push({ kind: "not-yet", what: `package.json: add "${key}": ${quote(value)} to scripts` });
    else {
      f.set("package.json", next);
      it.push({ kind: "edit", path: "package.json", what: `script ${key}`, lines: [was !== undefined ? `"${key}": ${quote(was)} -> ${quote(value)}` : `"${key}": ${quote(value)}`] });
    }
  });
  const manual = `map ${ALIAS} in its paths and add ${TOKENS} and ${i.themeFile} to its include`;
  const tsconfig = part("tsconfig", manual, () => findTsconfig(cwd, "library"));
  if (tsconfig === undefined) items.push({ kind: "keep", path: "tsconfig.json", reason: `none found (a plain JS package): the ${ALIAS} alias and the token types are not wired` });
  else part(tsconfig, manual, (f, it) => wireTsconfig(cwd, tsconfig, f, it, true, [TOKENS, i.themeFile]));
  const scope: Scope = BOTH;
  part(".gitignore", "add /refract/ and *.tokens.d.ts", (f, it) => ignoreFile(cwd, ".gitignore", true, f, it, scope));
  part(".prettierignore", "add *.tokens.d.ts", (f, it) => ignoreFile(cwd, ".prettierignore", false, f, it, scope));
  part(".eslintignore", "add *.tokens.d.ts", (f, it) => ignoreFile(cwd, ".eslintignore", false, f, it, scope));
  part("biome", "add the build output to its ignores", (f, it) => wireBiome(cwd, f, it, scope));
  part("eslint", "add the token types to its ignores and turn sort-keys off for the theme files", (f, it) => wireEslint(ts, cwd, f, it, scope));
  for (const [rel, text] of [...files]) {
    if (parses(ts, rel, text)) continue;
    files.delete(rel);
    const bad = items.filter((x) => x.kind === "edit" && x.path === rel);
    for (const b of bad) items.splice(items.indexOf(b), 1);
    items.push({ kind: "not-yet", what: `${rel}: add ${bad.flatMap((b) => (b.kind === "edit" ? b.lines : [])).join("; ")} (the edit would not parse, so nothing was changed)` });
  }
  return { items, files };
}
