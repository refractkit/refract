// fix: `refract check --fix` (step 193b, ADR 0011 decision 10: "`--fix` applies the mechanical fixes only … A message carries its safe fix as data (`edit`, one per message) and any other as
// `suggestions`, which `--fix` never applies; `--fix` applies an edit only when its result passes every check and converges"). This file edits the source files the messages came from: the
// theme, its include files and the child themes' files, JSON or TS. Nothing here prints; `index.ts` runs the builds and prints the result.
//
// Decided here (the user's answer Q1078, and the rest by this step and its review):
//  - Which edits apply: those on messages that carry an `edit`, which only a code marked `fixable` in `codes.ts` may do (a test lists them; cli/ may not import core's table): `ref.literal-path`,
//    `ref.literal-var`, `ref.literal-braced`, `name.kebab-property`, and `shape.missing-key` for `format`. A suggestion (a did-you-mean) is never applied, even with one candidate: it is not an `edit`.
//    A file outside the project folder or under `node_modules` is never edited: its edits are left ("outside the project").
//  - The `Edit` of a key rename is `{ path, rename }`, not an edit of the parent object: a parent's value would replace the whole object's text and lose the comments and formatting inside it.
//    A missing `format` is `{ path: ["format"], value: 2 }`: a `value` edit whose key the object lacks adds it, first in the object. A JSON file gets it; a TS file never reports it (the build
//    injects `format` for TS), so there is no TS branch for it: that edit would be left.
//  - JSON is edited by text ranges: `parseJson`'s locator gives line and column, converted to offsets (a BOM is skipped, CRLF is a line end); a range is used only when the text there is what the
//    data says (a value parses to the data's value, a key is the quoted key), else the edit is left. Formatting and the rest of the file are untouched.
//  - TS is edited through the TypeScript compiler API (`typescript` is an optional peer dependency, loaded from the project first, then Refract's own; a load error other than "not found" is
//    reported as such): the file is parsed, the node of the edit's path is found in the exported object literal (through `export default { … }`, `satisfies`, `as`, `as const`, parentheses, a
//    `const theme = { … }; export default theme`, and an identifier bound to a top-level `const`), and only that node's text range is replaced, so comments and formatting stay. The last
//    duplicate key wins, as at run time. A leaf is replaced only when it is a string literal (or a template without substitutions) whose text is the value the module loaded: a conditional, an
//    identifier, a call or a template with substitutions is left ("the value is computed; change it by hand"). A path that cannot be located (a spread, a computed key, an imported value), or no
//    `typescript`, leaves the edit too: it is printed as a ready-to-paste change (`theme.ts: colors.brand.on: "colors.brand.900" → ref("colors.brand.900")`) and counted as left.
//  - A TS edit's value is printed as TS source: `{ ref: "x" }` is `ref("x")` when the file's own `ref` is the core package's (`import { ref as r }` gives `r(...)`); the import is added when missing,
//    under the first free name (`ref`, else `tokenRef`, `tokenRef2`, … imported `ref as tokenRef`) when something else in the file (an import from "vue", a const, a function, a class) already
//    owns `ref`, so a duplicate identifier is never produced. The specifier is the core package's own name (read from its package.json) when it resolves from the file's folder, else the object form
//    `{ ref: "x" }` is written. The import goes into an existing value import of the core package, else after the last import, else after the directives and shebang, before the first statement
//    and the comment attached to it. Line endings follow the file. Strings are double-quoted; any other object has the object form (`{ var: "--x", fallback: "1px" }`).
//  - Safety: the edits of a round are applied to the files' texts in memory (last range first; an edit that overlaps another waits for the next round) and the theme is rebuilt FROM THE EDITED
//    TEXTS: a JSON file from its text, a script from a sibling temp file `.<name>.fix-<n>.<ext>` holding the edited text (so its relative imports resolve), loaded fresh like a theme. A fixed message
//    that stays, or a new error at an edited path (or a file that no longer loads), makes that edit not kept: it is moved to `left` with the message as the reason, the round is undone and
//    retried without it, so one bad edit never blocks the others. The fixes come in layers (a shape error hides the literal checks behind it), so rounds repeat until one has nothing to apply
//    (the cap is 6). `cli.fix-diverged` is for the cap, for a theme that fails to load after the write, and for a run where no edit could be kept: nothing is written then.
//  - Writes: all the changed files are written to temp siblings first, then renamed; a failure removes the temps (or puts back the files already renamed) and is `cli.write-failed`. After the
//    write the theme is checked from the disk: a load failure or a fixed message still there puts the original bytes back and is `cli.fix-diverged`. Temp files are always removed.
//  - `--dry-run` (with `--fix` only) runs the same rounds and writes nothing; it prints every change as a ready-to-paste line.
import { chmodSync, existsSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseJson } from "../build.js";
import type { Message } from "../build.js";
import { importConfigModule } from "./load-module.js";
import type { Imported } from "./load-module.js";
import { newSources } from "./watch.js";
import type { Sources } from "./watch.js";

type Edit = NonNullable<Message["edit"]>;
type Seg = string | number;
/** A raw-theme path as the messages and the locator spell it (conventions C9): `components.button.parts[0]["a b"]`. */
function formatPath(path: readonly Seg[]): string {
  let out = "";
  for (const seg of path) {
    if (typeof seg === "number") out += `[${seg}]`;
    else if (/^[A-Za-z0-9_-]+$/.test(seg)) out += out ? `.${seg}` : seg;
    else out += `[${JSON.stringify(seg)}]`;
  }
  return out;
}
type Ts = typeof import("typescript");
type Node = import("typescript").Node;
type Obj = import("typescript").ObjectLiteralExpression;
type SourceFile = import("typescript").SourceFile;
const MAX_ROUNDS = 6;
const CORE_PACKAGE = /^(?:@refractkit\/core|@theme-registry\/refract)$/;

/** The core package's own name, read from its package.json (`src/cli` and `dist/cli` are both two folders under it). */
const corePackage = ((): string => {
  try {
    return (JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "package.json"), "utf8")) as { name: string }).name;
  } catch {
    return "@refractkit/core";
  }
})();
/** Whether `spec` is installed where the file's own `import` finds it: a `node_modules/<spec>` folder in the file's folder or above it (what Node's ESM resolution walks; no global folders). */
const resolvesFrom = (spec: string, file: string): boolean => {
  for (let dir = dirname(file); ; dir = dirname(dir)) {
    if (existsSync(join(dir, "node_modules", spec, "package.json"))) return true;
    if (dirname(dir) === dir) return false;
  }
};

/** One edit with the message it came from; the test hook may change the list. */
export interface Planned {
  /** The file as the message names it (relative to the project). */
  file: string;
  code: string;
  path: string;
  edit: Edit;
}
export interface Fixed {
  file: string;
  code: string;
  path: string;
}
export interface Left extends Fixed {
  /** The ready-to-paste change: `<file>: <path>: <old> → <new>`. */
  change: string;
  /** Why it was not applied. */
  reason: string;
}
export interface FixResult {
  fixed: Fixed[];
  left: Left[];
  /** The changes applied (or, under `--dry-run`, that would be), as ready-to-paste lines. */
  changes: string[];
  /** Why the fix did not converge; nothing was written. */
  diverged?: string;
  /** A write that failed (`cli.write-failed`): the file and what the system said; nothing was left written. */
  writeFailed?: { file: string; problem: string };
  /** The files written. */
  written: string[];
}

/** A file's text as `--fix` sees it: the original, the text after the rounds so far, and (a script) the temp sibling that holds the edited text for the builds. */
interface FileState {
  abs: string;
  rel: string;
  json: boolean;
  orig: string;
  text: string;
  temp?: string;
}
/** What the builds read instead of the disk. */
export interface Overlay {
  files: Map<string, FileState>;
  /** The data each script file loaded as (its current text), for the old value of a leaf. */
  loaded: Map<string, unknown>;
  /** Every temp sibling made, removed at the end. */
  temps: Set<string>;
}
export const newOverlay = (): Overlay => ({ files: new Map(), loaded: new Map(), temps: new Set() });

export interface FixDeps {
  cwd: string;
  /** The messages of a build that reads the overlay's texts (nothing written). */
  build(overlay: Overlay): Promise<Message[]>;
  /** Loads the TypeScript compiler API; absent: the project's, then Refract's own. */
  loadTypescript?: () => Promise<Ts>;
  /** Test hook: change the edits before they are applied (a bad edit proves the safety check). */
  transform?: (edits: Planned[]) => Planned[];
  /** Test hook: the round cap. */
  maxRounds?: number;
  /** `--dry-run`: write nothing. */
  dryRun?: boolean;
}

// ---- the overlay as a build input
const NONCE = { n: 1_000_000 };
/** The `Sources` of a build that reads the overlay: a JSON file from its text, a script from its temp sibling (a fresh import, like a theme). */
export function overlaySources(overlay: Overlay): Sources {
  const s = newSources();
  s.text = (abs) => {
    const st = overlay.files.get(abs);
    return st?.json === true ? st.text : undefined;
  };
  const nonce = ++NONCE.n * 1000;
  let n = 0;
  s.load = async (file: string): Promise<Imported> => {
    const st = overlay.files.get(file);
    const r = await importConfigModule(st?.temp ?? file, nonce + ++n);
    if (!("failure" in r)) overlay.loaded.set(file, r.data);
    return r;
  };
  return s;
}
/** A `typescript` package that has the compiler API this CLI reads (TypeScript 7 is the native compiler and exports `version` only). */
const hasCompilerApi = (ts: unknown): ts is Ts => typeof (ts as Partial<Ts> | undefined)?.createSourceFile === "function" && (ts as Partial<Ts>).ScriptTarget !== undefined;
/** Loads the TypeScript compiler API from the project, then from Refract's own install; "not found" is the only error that falls through, and so is a copy with no compiler API (TypeScript 7). A project with no usable copy throws, and the callers plan without it. */
export async function loadTypescriptFrom(cwd: string, own: () => Promise<unknown> = () => import("typescript")): Promise<Ts> {
  try {
    const here = createRequire(join(cwd, "package.json"))("typescript") as unknown;
    if (hasCompilerApi(here)) return here;
  } catch (e) {
    if (!notFound(e)) throw e;
  }
  const mod = (await own()) as { default?: Ts } & Ts;
  const found = mod.default ?? mod;
  if (!hasCompilerApi(found)) throw new Error("the typescript package here has no compiler API (TypeScript 7 ships none)");
  return found;
}
const notFound = (e: unknown): boolean => {
  const code = (e as { code?: unknown }).code;
  return (code === "MODULE_NOT_FOUND" || code === "ERR_MODULE_NOT_FOUND") && /typescript/.test(e instanceof Error ? e.message.split("\n")[0]! : "");
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const valueAt = (data: unknown, path: readonly Seg[]): unknown => path.reduce<unknown>((cur, seg) => (cur === undefined || cur === null ? undefined : (cur as Record<Seg, unknown>)[seg]), data);

// ---- printing a value
const IDENT = /^[A-Za-z_$][\w$]*$/;
const keyText = (k: string): string => (IDENT.test(k) ? k : JSON.stringify(k));
const isRef = (v: unknown): v is { ref: string } => isObject(v) && Object.keys(v).length === 1 && typeof v["ref"] === "string";
/** TS source for a value; `ref` is the local name of the `ref` helper (the object form when absent). `used` is set when `ref(` was printed. */
function printTs(v: unknown, ref: string | undefined, used: { ref: boolean }): string {
  if (isRef(v) && ref !== undefined) {
    used.ref = true;
    return `${ref}(${JSON.stringify(v.ref)})`;
  }
  if (Array.isArray(v)) return `[${(v as unknown[]).map((x) => printTs(x, ref, used)).join(", ")}]`;
  if (isObject(v)) return `{ ${Object.entries(v).map(([k, x]) => `${keyText(k)}: ${printTs(x, ref, used)}`).join(", ")} }`;
  return JSON.stringify(v);
}
/** JSON text for a value on one line: `{ "ref": "colors.ink" }`. */
function printJson(v: unknown): string {
  if (Array.isArray(v)) return `[${(v as unknown[]).map(printJson).join(", ")}]`;
  if (isObject(v)) return `{ ${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${printJson(x)}`).join(", ")} }`;
  return JSON.stringify(v);
}

// ---- text replacements
interface Replacement {
  start: number;
  end: number;
  text: string;
}
type Plan = { replace: Replacement[]; usedRef?: boolean } | { left: string };

/** The offset of a 1-based line and column in `text` (a BOM is skipped and not counted; a line ends at LF, CRLF or a lone CR). */
function offsetOf(text: string, line: number, col: number): number {
  const bom = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  let l = 1;
  let i = bom;
  while (l < line && i < text.length) {
    const c = text.charCodeAt(i);
    if (c === 13 && text.charCodeAt(i + 1) === 10) i++;
    if (c === 10 || c === 13) l++;
    i++;
  }
  return i + col - 1;
}
const gapAfterBrace = (text: string, from: number, to: number): string => {
  const gap = text.slice(from, to);
  return gap.slice(gap.search(/\s*$/));
};

function planJson(st: FileState, edit: Edit): Plan {
  const parsed = parseJson(st.text, st.rel);
  if (parsed.data === undefined) return { left: "the file is not valid JSON" };
  const range = (path: readonly Seg[], kind: "key" | "value"): { start: number; end: number } | undefined => {
    const r = parsed.locate(formatPath(path), kind);
    return r === undefined ? undefined : { start: offsetOf(st.text, r.line, r.col), end: offsetOf(st.text, r.endLine, r.endCol) };
  };
  const last = edit.path[edit.path.length - 1];
  const parentPath = edit.path.slice(0, -1);
  const parent = valueAt(parsed.data, parentPath);
  if (edit.rename !== undefined) {
    if (typeof last !== "string" || !isObject(parent) || !(last in parent)) return { left: "the key is not in the file" };
    if (edit.rename in parent) return { left: `a sibling is already named ${JSON.stringify(edit.rename)}` };
    const at = range(edit.path, "key");
    if (at === undefined || st.text.slice(at.start, at.end) !== JSON.stringify(last)) return { left: "the key could not be located" };
    return { replace: [{ ...at, text: JSON.stringify(edit.rename) }] };
  }
  const exists = isObject(parent) ? typeof last === "string" && last in parent : Array.isArray(parent) && typeof last === "number" && last < parent.length;
  if (exists) {
    const at = range(edit.path, "value");
    const old = valueAt(parsed.data, edit.path);
    let same: boolean;
    try {
      same = at !== undefined && JSON.stringify(JSON.parse(st.text.slice(at.start, at.end))) === JSON.stringify(old);
    } catch {
      same = false;
    }
    return at === undefined || !same ? { left: "the value could not be located" } : { replace: [{ ...at, text: printJson(edit.value) }] };
  }
  // a key the object lacks: added first
  if (!isObject(parent) || typeof last !== "string") return { left: "the place for the key is not an object of the file" };
  const at = range(parentPath, "value");
  if (at === undefined || st.text[at.start] !== "{") return { left: "the object could not be located" };
  const after = at.start + 1;
  const first = st.text.slice(after).search(/\S/);
  const empty = first < 0 || st.text[after + first] === "}";
  const entry = `${JSON.stringify(last)}: ${printJson(edit.value)}`;
  if (empty) return { replace: [{ start: after, end: after + Math.max(first, 0), text: ` ${entry} ` }] };
  return { replace: [{ start: after, end: after, text: `${gapAfterBrace(st.text, after, after + first)}${entry},` }] };
}

// ---- TypeScript
const keyOf = (ts: Ts, n: import("typescript").PropertyName): string | undefined =>
  ts.isIdentifier(n) || ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isNumericLiteral(n) ? n.text : undefined;
const unwrap = (ts: Ts, n: Node): Node => {
  let cur = n;
  while (ts.isParenthesizedExpression(cur) || ts.isAsExpression(cur) || ts.isSatisfiesExpression(cur) || ts.isTypeAssertionExpression(cur) || ts.isNonNullExpression(cur)) cur = cur.expression;
  return cur;
};
/** The top-level `const` initialisers by name. */
const constants = (ts: Ts, sf: SourceFile): Map<string, Node> => {
  const out = new Map<string, Node>();
  for (const st of sf.statements)
    if (ts.isVariableStatement(st) && (st.declarationList.flags & ts.NodeFlags.Const) !== 0)
      for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name) && d.initializer !== undefined) out.set(d.name.text, d.initializer);
  return out;
};
const resolveNode = (ts: Ts, n: Node, consts: Map<string, Node>): Node => {
  let cur = unwrap(ts, n);
  for (let i = 0; i < 8 && ts.isIdentifier(cur) && consts.has(cur.text); i++) cur = unwrap(ts, consts.get(cur.text)!);
  return cur;
};
function rootOf(ts: Ts, sf: SourceFile, consts: Map<string, Node>): Obj | undefined {
  for (const st of sf.statements)
    if (ts.isExportAssignment(st) && st.isExportEquals !== true) {
      const n = resolveNode(ts, st.expression, consts);
      return ts.isObjectLiteralExpression(n) ? n : undefined;
    }
  return undefined;
}
/** What an object holds under a key: the LAST property of that name (as at run time), `unknown` when a spread or a computed key after it could hold or override it, or `none`. */
function member(ts: Ts, o: Obj, key: string): { prop: import("typescript").ObjectLiteralElementLike } | "unknown" | "none" {
  let found: import("typescript").ObjectLiteralElementLike | undefined;
  let unsure = false;
  for (const p of o.properties) {
    if (ts.isSpreadAssignment(p) || (p.name !== undefined && ts.isComputedPropertyName(p.name))) unsure = true;
    else if (p.name !== undefined && keyOf(ts, p.name) === key) {
      found = p;
      unsure = false;
    }
  }
  if (found !== undefined) return { prop: found };
  return unsure ? "unknown" : "none";
}
interface Found {
  /** The node of the value. */
  node: Node;
  prop?: import("typescript").PropertyAssignment;
  parent: Obj;
}
/** The value at a path: its node, or why it cannot be found. */
function locateTs(ts: Ts, sf: SourceFile, consts: Map<string, Node>, path: readonly Seg[]): { found: Found } | { left: string } {
  let cur: Node | undefined = rootOf(ts, sf, consts);
  if (cur === undefined) return { left: "the default export is not an object written in the file" };
  let parent = cur as Obj;
  let prop: Found["prop"];
  for (let i = 0; i < path.length; i++) {
    const seg = path[i]!;
    const node = resolveNode(ts, cur, consts);
    if (ts.isObjectLiteralExpression(node) && typeof seg === "string") {
      const m = member(ts, node, seg);
      if (m === "unknown") return { left: `${JSON.stringify(seg)} may come from a spread or a computed key` };
      if (m === "none") return { left: `${JSON.stringify(seg)} is not written in the file` };
      if (!ts.isPropertyAssignment(m.prop)) return { left: `${JSON.stringify(seg)} is not written as a plain property` };
      parent = node;
      prop = m.prop;
      cur = m.prop.initializer;
    } else if (ts.isArrayLiteralExpression(node) && typeof seg === "number") {
      if (node.elements.slice(0, seg + 1).some((e) => ts.isSpreadElement(e)) || node.elements[seg] === undefined) return { left: `item ${seg} is not written in the file` };
      cur = node.elements[seg]!;
      prop = undefined;
    } else return { left: "the value is built by an expression or imported, not written in the file" };
  }
  return { found: { node: cur, ...(prop && { prop }), parent } };
}

/** The names the file's top level binds (imports, consts, functions, classes, enums). */
function topLevelNames(ts: Ts, sf: SourceFile): Set<string> {
  const names = new Set<string>();
  const pattern = (n: import("typescript").BindingName): void => {
    if (ts.isIdentifier(n)) names.add(n.text);
    else for (const e of n.elements) if (ts.isBindingElement(e)) pattern(e.name);
  };
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st) && st.importClause !== undefined) {
      const c = st.importClause;
      if (c.name !== undefined) names.add(c.name.text);
      if (c.namedBindings !== undefined) {
        if (ts.isNamespaceImport(c.namedBindings)) names.add(c.namedBindings.name.text);
        else for (const e of c.namedBindings.elements) names.add(e.name.text);
      }
    } else if (ts.isImportEqualsDeclaration(st)) names.add(st.name.text);
    else if (ts.isVariableStatement(st)) for (const d of st.declarationList.declarations) pattern(d.name);
    else if ((ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st) || ts.isEnumDeclaration(st)) && st.name !== undefined) names.add(st.name.text);
  }
  return names;
}
/** How a file can write `ref("x")`: the local name, and the replacement that imports it when the file lacks it (undefined: the object form is used). */
interface RefBinding {
  local?: string;
  add?: Replacement;
}
function refBinding(ts: Ts, sf: SourceFile, text: string, abs: string): RefBinding {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  let valueSpec: string | undefined;
  let valueImport: import("typescript").NamedImports | undefined;
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || !CORE_PACKAGE.test(st.moduleSpecifier.text)) continue;
    const c = st.importClause;
    if (c === undefined || c.isTypeOnly) continue;
    valueSpec ??= st.moduleSpecifier.text;
    if (c.namedBindings === undefined || !ts.isNamedImports(c.namedBindings)) continue;
    valueImport ??= c.namedBindings;
    for (const e of c.namedBindings.elements) if (!e.isTypeOnly && (e.propertyName ?? e.name).text === "ref") return { local: e.name.text };
  }
  const names = topLevelNames(ts, sf);
  let local = "ref";
  for (let i = 1; names.has(local); i++) local = i === 1 ? "tokenRef" : `tokenRef${i}`;
  const item = local === "ref" ? "ref" : `ref as ${local}`;
  if (valueImport !== undefined && valueImport.elements.length > 0) {
    const end = valueImport.elements[valueImport.elements.length - 1]!.end;
    return { local, add: { start: end, end, text: `, ${item}` } };
  }
  const spec = valueSpec ?? (resolvesFrom(corePackage, abs) ? corePackage : undefined);
  if (spec === undefined) return {};
  return { local, add: newImportLine(ts, sf, text, eol, `import { ${item} } from ${JSON.stringify(spec)};`) };
}
/** Where a new import line goes: after the last import, else after the directives ("use client") and shebang, before the first statement and the comment attached to it. */
function newImportLine(ts: Ts, sf: SourceFile, text: string, eol: string, line: string): Replacement {
  let lastImport: Node | undefined;
  for (const st of sf.statements) if (ts.isImportDeclaration(st)) lastImport = st;
  if (lastImport !== undefined) return { start: lastImport.end, end: lastImport.end, text: `${eol}${line}` };
  let directive: Node | undefined;
  for (const st of sf.statements) {
    if (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression)) directive = st;
    else break;
  }
  if (directive !== undefined) return { start: directive.end, end: directive.end, text: `${eol}${eol}${line}` };
  const first = sf.statements[0];
  if (first === undefined) return { start: text.length, end: text.length, text: `${line}${eol}` };
  const ranges = ts.getLeadingCommentRanges(text, first.getFullStart()) ?? [];
  let at = first.getStart(sf);
  // the comments with no blank line between them and the statement belong to it
  for (let i = ranges.length - 1; i >= 0; i--) {
    const gap = text.slice(ranges[i]!.end, at);
    if ((gap.match(/\n/g) ?? []).length > 1) break;
    at = ranges[i]!.pos;
  }
  if (text.startsWith("#!")) at = Math.max(at, text.search(/\r?\n/) + (text.includes("\r\n") ? 2 : 1));
  return { start: at, end: at, text: `${line}${eol}${eol}` };
}

function planTs(ts: Ts, sf: SourceFile, edit: Edit, ref: string | undefined, old: unknown): Plan {
  const at = locateTs(ts, sf, constants(ts, sf), edit.path);
  if (!("found" in at)) return { left: at.left };
  const used = { ref: false };
  if (edit.rename !== undefined) {
    if (at.found.prop === undefined) return { left: "the key is not written in the file" };
    if (member(ts, at.found.parent, edit.rename) !== "none") return { left: `a sibling may already be named ${JSON.stringify(edit.rename)}` };
    const name = at.found.prop.name;
    return { replace: [{ start: name.getStart(sf), end: name.end, text: keyText(edit.rename) }] };
  }
  const n = at.found.node;
  const leaf = unwrap(ts, n);
  const literal = ts.isStringLiteral(leaf) || ts.isNoSubstitutionTemplateLiteral(leaf);
  if (!literal || typeof old !== "string" || leaf.text !== old) return { left: "the value is computed; change it by hand" };
  return { replace: [{ start: n.getStart(sf), end: n.end, text: printTs(edit.value, ref, used) }], usedRef: used.ref };
}

/** Applies replacements last range first; one that overlaps another is not applied. */
function applyReplacements(text: string, list: Replacement[]): { text: string; skipped: Set<Replacement> } {
  const sorted = [...list].sort((a, b) => b.start - a.start || b.end - a.end);
  const skipped = new Set<Replacement>();
  let floor = Infinity;
  let out = text;
  for (const r of sorted) {
    if (r.end > floor) {
      skipped.add(r);
      continue;
    }
    out = out.slice(0, r.start) + r.text + out.slice(r.end);
    floor = r.start;
  }
  return { text: out, skipped };
}

// ---- writing
/** Writes every file to a temp sibling, then renames them all; a failure removes the temps and puts back what was already renamed. */
function writeAll(files: { abs: string; text: string; orig: string }[]): void {
  const temps: { tmp: string; f: (typeof files)[number] }[] = [];
  const clean = (): void => {
    for (const t of temps)
      try {
        unlinkSync(t.tmp);
      } catch {
        // renamed or never written
      }
  };
  try {
    for (const f of files) {
      const tmp = join(dirname(f.abs), `.${basename(f.abs)}.fix-${process.pid}.tmp`);
      temps.push({ tmp, f });
      writeFileSync(tmp, f.text);
      chmodSync(tmp, statSync(f.abs).mode & 0o777);
    }
  } catch (e) {
    clean();
    throw e;
  }
  const done: typeof files = [];
  try {
    for (const t of temps) {
      renameSync(t.tmp, t.f.abs);
      done.push(t.f);
    }
  } catch (e) {
    for (const f of done) writeFileSync(f.abs, f.orig);
    clean();
    throw e;
  }
}

// ---- the rounds
const keyOfMessage = (m: { code: string; file?: string; path: string }): string => `${m.code}|${m.file ?? ""}|${m.path}`;
const underPath = (path: string, edited: string): boolean => path === edited || path.startsWith(`${edited}.`) || path.startsWith(`${edited}[`);
const LOAD_FAILURES = new Set(["config.load-failed", "shape.json-syntax"]);
/** The change as a person pastes it: JSON text for a JSON file, TS source (`ref("x")`) for a script. */
const showEdit = (edit: Edit, old: unknown, json: boolean): string => {
  if (edit.rename !== undefined) return `rename ${JSON.stringify(edit.path[edit.path.length - 1])} → ${JSON.stringify(edit.rename)}`;
  const to = json ? printJson(edit.value) : printTs(edit.value, "ref", { ref: false });
  return old === undefined ? `add ${to}` : `${json ? printJson(old) : JSON.stringify(old)} → ${to}`;
};
const inProject = (cwd: string, abs: string): boolean => {
  const rel = relative(cwd, abs);
  return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel) && !rel.split(sep).includes("node_modules");
};
const tempName = (abs: string, n: number): string => join(dirname(abs), `.${basename(abs, extname(abs))}.fix-${process.pid}-${n}${extname(abs)}`);

export async function runFix(deps: FixDeps): Promise<FixResult> {
  const overlay = newOverlay();
  try {
    return await rounds(deps, overlay);
  } finally {
    for (const t of overlay.temps)
      try {
        unlinkSync(t);
      } catch {
        // gone
      }
  }
}

type TsState = { ts: Ts } | { why: string };
interface PlanEntry {
  p: Planned;
  replace: Replacement[];
  usedRef: boolean;
  change: string;
}

async function rounds(deps: FixDeps, overlay: Overlay): Promise<FixResult> {
  const cap = deps.maxRounds ?? MAX_ROUNDS;
  const fixed: Fixed[] = [];
  const changes: string[] = [];
  const banned = new Map<string, Left>();
  let tsState: TsState | undefined;
  const typescript = async (): Promise<TsState> => {
    if (tsState === undefined)
      try {
        const mod = (await (deps.loadTypescript ?? (() => loadTypescriptFrom(deps.cwd)))()) as unknown as { default?: Ts } & Ts;
        tsState = { ts: mod.default ?? mod };
      } catch (e) {
        tsState = { why: notFound(e) ? "typescript is not installed here: npm install -D typescript, then run --fix again" : `typescript could not be loaded: ${e instanceof Error ? e.message.split("\n")[0]! : String(e)}` };
      }
    return tsState;
  };
  const known = new Map<string, FileState>();
  const stateOf = (rel: string): FileState | undefined => {
    const abs = resolve(deps.cwd, rel);
    let st = known.get(abs);
    if (st === undefined) {
      if (!existsSync(abs)) return undefined;
      const text = readFileSync(abs, "utf8");
      st = { abs, rel: relative(deps.cwd, abs).split(sep).join("/"), json: abs.endsWith(".json"), orig: text, text };
      known.set(abs, st);
    }
    return st;
  };
  const editKey = (p: Planned): string => `${p.code}|${p.file}|${p.path}`;
  let messages = await deps.build(overlay);
  const initial = new Set(messages.map(keyOfMessage));
  let left: Left[] = [];
  let count = 0;
  for (;;) {
    let cands: Planned[] = messages.flatMap((m) => (m.edit !== undefined && m.file !== undefined ? [{ file: m.file, code: m.code, path: m.path, edit: m.edit }] : []));
    if (deps.transform !== undefined) cands = deps.transform(cands);
    cands = cands.filter((p) => !banned.has(editKey(p)));
    left = [];
    const perFile = new Map<FileState, { plans: PlanEntry[]; sf?: SourceFile; bind?: RefBinding }>();
    for (const p of cands) {
      const st = stateOf(p.file);
      const old = st === undefined ? undefined : valueAt(st.json ? parseJson(st.text).data : overlay.loaded.get(st.abs), p.edit.path);
      const change = `${p.file}: ${formatPath(p.edit.path)}: ${showEdit(p.edit, old, st === undefined || st.json)}`;
      const leave = (reason: string): void => void left.push({ file: p.file, code: p.code, path: p.path, change, reason });
      if (st === undefined) {
        leave("the file is not on disk");
        continue;
      }
      if (!inProject(deps.cwd, st.abs)) {
        leave("the file is outside the project");
        continue;
      }
      let entry = perFile.get(st);
      let plan: Plan;
      if (st.json) plan = planJson(st, p.edit);
      else {
        const t = await typescript();
        if ("why" in t) {
          leave(t.why);
          continue;
        }
        if (entry?.sf === undefined) {
          const sf = t.ts.createSourceFile(st.abs, st.text, t.ts.ScriptTarget.Latest, true);
          entry = { plans: entry?.plans ?? [], sf, bind: refBinding(t.ts, sf, st.text, st.abs) };
          perFile.set(st, entry);
        }
        plan = planTs(t.ts, entry.sf!, p.edit, entry.bind!.local, old);
      }
      if ("left" in plan) {
        leave(plan.left);
        continue;
      }
      if (entry === undefined) {
        entry = { plans: [] };
        perFile.set(st, entry);
      }
      entry.plans.push({ p, replace: plan.replace, usedRef: plan.usedRef === true, change });
    }
    if (perFile.size === 0) break;
    // apply this round's edits to the texts
    const before = new Map<FileState, { text: string; temp: string | undefined }>();
    const loadedBefore = new Map(overlay.loaded);
    const applied: PlanEntry[] = [];
    const undo = (): void => {
      for (const [f, b] of before) {
        f.text = b.text;
        if (b.temp === undefined) delete f.temp;
        else f.temp = b.temp;
        overlay.files.set(f.abs, f);
      }
      overlay.loaded.clear();
      for (const [k, v] of loadedBefore) overlay.loaded.set(k, v);
    };
    const reject = (plans: PlanEntry[], reason: string): void => {
      for (const pl of plans) banned.set(editKey(pl.p), { file: pl.p.file, code: pl.p.code, path: pl.p.path, change: pl.change, reason });
    };
    let broken = false;
    for (const [st, { plans, bind }] of perFile) {
      before.set(st, { text: st.text, temp: st.temp });
      const all: Replacement[] = [];
      const owner = new Map<Replacement, PlanEntry>();
      for (const pl of plans)
        for (const r of pl.replace) {
          all.push(r);
          owner.set(r, pl);
        }
      const addImport = plans.some((pl) => pl.usedRef) && bind?.add !== undefined ? [bind.add] : [];
      const done = applyReplacements(st.text, [...all, ...addImport]);
      const skipped = new Set([...done.skipped].map((r) => owner.get(r)).filter((x) => x !== undefined));
      const kept = plans.filter((pl) => !skipped.has(pl));
      if (kept.length === 0) {
        before.delete(st);
        continue;
      }
      // when some edits waited, redo without them
      const text = skipped.size > 0 ? applyReplacements(st.text, [...kept.flatMap((pl) => pl.replace), ...(kept.some((pl) => pl.usedRef) ? addImport : [])]).text : done.text;
      let syntaxOk: boolean;
      if (st.json) syntaxOk = parseJson(text).data !== undefined;
      else {
        const t = (await typescript()) as { ts: Ts };
        syntaxOk = (t.ts.transpileModule(text, { fileName: st.abs, reportDiagnostics: true, compilerOptions: { target: t.ts.ScriptTarget.ESNext, module: t.ts.ModuleKind.ESNext } }).diagnostics ?? []).length === 0;
      }
      if (!syntaxOk) {
        reject(kept, `the edit would leave ${st.rel} unreadable as ${st.json ? "JSON" : "TypeScript"}`);
        broken = true;
        continue;
      }
      st.text = text;
      if (!st.json) {
        st.temp = tempName(st.abs, ++NONCE.n);
        overlay.temps.add(st.temp);
        writeFileSync(st.temp, text);
      }
      overlay.files.set(st.abs, st);
      applied.push(...kept);
    }
    if (broken) {
      undo();
      continue;
    }
    if (applied.length === 0) break;
    const next = await deps.build(overlay);
    const had = new Set(messages.map(keyOfMessage));
    const nextByKey = new Map(next.map((m) => [keyOfMessage(m), m]));
    const edited = (pl: PlanEntry): string => formatPath(pl.p.edit.rename !== undefined ? [...pl.p.edit.path.slice(0, -1), pl.p.edit.rename] : pl.p.edit.path);
    const offenders = new Map<PlanEntry, string>();
    for (const pl of applied) {
      const stays = nextByKey.get(keyOfMessage({ code: pl.p.code, file: pl.p.file, path: pl.p.path }));
      if (stays !== undefined) offenders.set(pl, `it did not remove the message: ${stays.problem}`);
    }
    for (const m of next) {
      // an error the edit uncovered that `--fix` itself fixes (a shape error hides the literal checks behind it) is the next round's
      if (m.level !== "error" || had.has(keyOfMessage(m)) || m.edit !== undefined) continue;
      const load = LOAD_FAILURES.has(m.code);
      let owners = load ? [] : applied.filter((pl) => (m.file === undefined || m.file === pl.p.file) && underPath(m.path, edited(pl)));
      // a file that no longer loads or parses is every edit of that file's; any other error away from the edited paths was only hidden before
      if (load) owners = applied.filter((pl) => m.file === undefined || m.file === pl.p.file);
      if (load && owners.length === 0) owners = applied;
      for (const pl of owners) if (!offenders.has(pl)) offenders.set(pl, `it gives ${m.code} at ${m.path || "(root)"}: ${m.problem}`);
    }
    if (offenders.size > 0) {
      undo();
      for (const [pl, reason] of offenders) reject([pl], reason);
      continue;
    }
    count++;
    if (count > cap) return { fixed: [], left, changes: [], diverged: `the fixes were still producing edits after ${cap} round${cap === 1 ? "" : "s"}`, written: [] };
    for (const pl of applied) {
      fixed.push({ file: pl.p.file, code: pl.p.code, path: pl.p.path });
      changes.push(pl.change);
    }
    messages = next;
  }
  left = [...left, ...banned.values()];
  if (fixed.length === 0 && banned.size > 0) return { fixed: [], left, changes: [], diverged: "no edit could be kept: each one gave a new error or left its message in place", written: [] };
  const changed = [...known.values()].filter((st) => st.text !== st.orig);
  if (deps.dryRun === true || changed.length === 0) return { fixed, left, changes, written: [] };
  try {
    writeAll(changed.map((st) => ({ abs: st.abs, text: st.text, orig: st.orig })));
  } catch (e) {
    return { fixed: [], left, changes: [], writeFailed: { file: relative(deps.cwd, (e as { path?: string }).path ?? changed[0]!.abs).split(sep).join("/"), problem: e instanceof Error ? e.message.split("\n")[0]! : String(e) }, written: [] };
  }
  // the theme from the disk: a load failure, or a fixed message still there, puts the original bytes back
  const final = await deps.build(newOverlay());
  const stays = fixed.find((f) => final.some((m) => keyOfMessage(m) === keyOfMessage(f)));
  const broke = final.find((m) => m.level === "error" && LOAD_FAILURES.has(m.code) && !initial.has(keyOfMessage(m)));
  if (stays !== undefined || broke !== undefined) {
    try {
      writeAll(changed.map((st) => ({ abs: st.abs, text: st.orig, orig: st.text })));
    } catch {
      // the originals could not be put back: the diverged message says the files were written
    }
    const why = broke !== undefined ? `the theme no longer loads (${broke.code} in ${broke.file ?? "the project"})` : `${stays!.code} at ${stays!.path || "(root)"} in ${stays!.file} is still there`;
    return { fixed: [], left, changes: [], diverged: `after the write ${why}; the original files were put back`, written: [] };
  }
  return { fixed, left, changes, written: changed.map((st) => st.rel) };
}
