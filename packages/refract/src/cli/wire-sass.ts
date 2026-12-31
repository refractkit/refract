// wire-sass: the SCSS half of `refract init`'s app wiring (ADR 0010 decision 4 "One spelling per route"; ADR 0006 decision 1). `sassDecision` says, from the files as they are, how the app's Sass loads the theme;
// `planSass` adds the edits to a plan of wire.ts / wire-more.ts, under their rules: reads only, a second run finds everything present, what can't be edited safely is printed, an edit that does not parse is not written.
//
// Rules decided here:
//  - The root stylesheet is the first stylesheet the entry imports, whatever its type (Next, Vite; `@/` is read as `src/` or the root); `*.module.*` and the theme's own files are not it. A plain
//    project (the `sass` CLI) takes the input file of its `sass` script, else a usual name. Other frameworks have none init can tell.
//  - An app that built before `init` builds after it: when init can't make Sass find the theme (no load path it can write or see), no `@use` line is written; one item gives both, in order. With the css adapter the page
//    keeps or gets `theme.css` meanwhile.
//  - The page loads the theme once: a `.scss` root gets `@use "<base>/scss/theme";` as its first rule (the `theme.css` wiring is skipped); with a `.css` root, or none, and the css adapter, `theme.css` stays and Sass is
//    for the app's own files; without the css adapter the line is printed. Init renames and creates no stylesheet. Where `theme.css` is already imported it is left, and the swap is printed (init removes no line).
//  - `<base>` is the output folder (the project root is put on Sass's load paths), or the package's name under `link` and `package` (no load path where the tool resolves packages; `node_modules` for the `sass` CLI).
//    Under `package` without `link` init adds no dependency, so the line is written only when the package resolves from the app.
//  - Load paths: Vite `css.preprocessorOptions.scss.loadPaths` and `.sass.loadPaths` (Vite reads the two apart), absolute, from the config's folder; Next `sassOptions.loadPaths` (`["."]`); the `sass` CLI's `--load-path` is
//    printed, never edited into a script.
//  - The font faces' line follows `fonts.css`: added after the theme's line once the build has written `scss/_fonts.scss`.
import { existsSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { loadTypescriptFrom } from "./fix.js";
import { addImportAfterLast, boxOf, entries, eolOf, findProp, firstFile, insertFirstImport, insertMember, isThemeFile, nameOf, Raw, parses, read, render, scriptStyle, themeRef, viteObject, VITE_CONFIGS } from "./wire.js";
import type { Obj, SourceFile, Style, Ts, WireInput, WireItem, WirePlan } from "./wire.js";
import { configObject, NEXT_CONFIG_FILES } from "./wire-more.js";

const posix = (p: string): string => p.split(sep).join("/");

export interface SassSheet {
  file: string;
  syntax: "scss" | "sass" | "css";
  /** The inputs of other `sass` scripts: they are not the root. */
  others?: string[];
}
export interface SassDecision {
  /** Is the css adapter wired too? */
  css: boolean;
  /** What the `@use` lines start with: the output folder, or the package's name. */
  base: string;
  /** `folder`: needs the project root on the load paths; `package`: resolved by name. */
  route: "folder" | "package";
  /** The folder the theme's files are written to, relative to the app. */
  dir: string;
  /** Why no `@use` line can be written (printed instead). */
  blocked?: string;
  sheet?: SassSheet;
  /** The file that already loads `theme.css`. */
  cssLoadedBy?: string;
  /** The file the page's `theme.css` import is, or would be, in. */
  entry?: string;
  /** The root stylesheet has the theme's `@use` already. */
  hasTheme: boolean;
  /** Set after a first plan found no load path to write: the sheet takes no line, so the css adapter's `theme.css` is wired. */
  noLoadPath?: boolean;
}

/** Does `dir` or a folder above it hold `node_modules/<name>`? */
function resolvable(dir: string, name: string): boolean {
  for (let d = dir; ; d = dirname(d)) {
    if (existsSync(join(d, "node_modules", ...name.split("/"), "package.json"))) return true;
    if (dirname(d) === d) return false;
  }
}

const syntaxOf = (file: string): SassSheet["syntax"] => (file.endsWith(".scss") ? "scss" : file.endsWith(".sass") ? "sass" : "css");
/** A sheet the theme's own output is not. */
const own = (spec: string): boolean => !/\.module\.\w+$/.test(spec) && !/(?:^|\/)(?:@refract-theme|refract)\//.test(spec);

const PLAIN_SHEETS = ["src/main", "src/style", "src/styles", "src/index", "src/app", "styles/main", "styles/style", "styles/styles", "scss/main", "scss/style", "main", "style", "styles"].flatMap((n) => [`${n}.scss`, `${n}.sass`]);

/** The app's root stylesheet, when init can tell. */
export function rootStylesheet(i: Pick<WireInput, "cwd" | "pkg" | "framework" | "router" | "outDir">): SassSheet | undefined {
  const { cwd } = i;
  const built = (f: string): boolean => i.outDir !== undefined && f.startsWith(`${i.outDir}/`);
  const found: string[] = [];
  let usualAt = 0;
  const candidates = entries(i.framework, i.router);
  if (candidates !== undefined) {
    const entry = firstFile(cwd, candidates);
    for (const m of (entry === undefined ? "" : (read(cwd, entry) ?? "")).matchAll(/^[ \t]*import\s+(?:[^"'\n]*\sfrom\s+)?["']((?:\.{1,2}\/|@\/)[^"'\n]*\.(?:s?css|sass))["']/gm)) {
      const spec = m[1]!;
      if (!own(spec)) continue;
      const places = spec.startsWith("@/") ? [`src/${spec.slice(2)}`, spec.slice(2)] : [posix(relative(cwd, resolve(cwd, dirname(entry!), spec)))];
      const at = places.find((p) => !p.startsWith("..") && existsSync(join(cwd, p)));
      if (at !== undefined && !built(at)) found.push(at);
    }
  } else if (i.framework === "plain") {
    const scripts = typeof i.pkg["scripts"] === "object" && i.pkg["scripts"] !== null ? Object.values(i.pkg["scripts"] as Record<string, unknown>) : [];
    for (const s of scripts) {
      const m = typeof s === "string" ? /(?:^|[\s;&|])sass\s+(?:(?:-I\s+|--load-path\s+)\S+\s+|-\S+\s+)*([^\s:"']+\.(?:scss|sass))(?=[\s:"']|$)/.exec(s) : null;
      if (m !== null && existsSync(join(cwd, m[1]!))) found.push(posix(m[1]!).replace(/^\.\//, ""));
    }
    usualAt = found.length;
    const usual = firstFile(cwd, PLAIN_SHEETS);
    if (usual !== undefined) found.push(usual);
  }
  const file = found[0];
  if (file === undefined) return undefined;
  // `found` holds the scripts' inputs first, then the usual name
  const others = i.framework === "plain" ? [...new Set(found.slice(0, usualAt))].filter((f) => f !== file) : [];
  return { file, syntax: syntaxOf(file), ...(others.length > 0 && { others }) };
}

export function sassDecision(i: WireInput, css: boolean): SassDecision {
  const { cwd } = i;
  const out = i.outDir ?? "refract";
  const named = i.link ?? i.published;
  const sheet = rootStylesheet(i);
  const entry = firstFile(cwd, entries(i.framework, i.router) ?? (i.framework === "plain" ? ["index.html"] : []));
  const at = (from: string): { from: string; out: string; name?: string } => ({ from, out: named?.dir ?? out, ...(named !== undefined && { name: named.name }) });
  const loads = entry !== undefined && themeRef(read(cwd, entry) ?? "", at(entry), "theme.css", entry === "index.html" ? "link" : "import") !== undefined;
  const sheetText = sheet === undefined ? "" : uncommented(read(cwd, sheet.file) ?? "");
  const imported = sheet !== undefined && [...sheetText.matchAll(/@import\s+(?:url\()?["']([^"']+)["']/g)].some((m) => isThemeFile(m[1]!, at(sheet.file), "theme.css", true));
  const cssLoadedBy = loads ? entry : imported ? sheet.file : undefined;
  let blocked: string | undefined;
  if (i.link === undefined && i.published !== undefined && !resolvable(cwd, i.published.name)) blocked = `install ${i.published.name} first (init adds no dependency on a published package)`;
  else if (named === undefined && (out.startsWith("..") || isAbsolute(out))) blocked = `${out} is outside the app`;
  const base = named?.name ?? out;
  return {
    css,
    base,
    route: named !== undefined ? "package" : "folder",
    dir: named?.dir ?? out,
    hasTheme: sheet !== undefined && sheet.syntax !== "css" && loadsModule(sheetText, base, "theme"),
    ...(blocked !== undefined && { blocked }),
    ...(sheet !== undefined && { sheet }),
    ...(cssLoadedBy !== undefined && { cssLoadedBy }),
    ...(entry !== undefined && { entry }),
  };
}

/** Is the `theme.css` wiring left out? Without the css adapter there is none; with it, when the root stylesheet has or takes the Sass line, or loads `theme.css` itself. */
export const noCssEntry = (d: SassDecision): boolean =>
  !d.css || (d.sheet !== undefined && d.sheet.syntax !== "css" && (d.cssLoadedBy === d.sheet.file || (d.cssLoadedBy === undefined && (d.hasTheme || (d.blocked === undefined && d.noLoadPath !== true)))));

/** Sass and CSS text without comments (strings are not parsed). */
const uncommented = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'\\])\/\/[^\n]*/g, "$1");
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const loadsModule = (text: string, base: string, name: string): boolean => new RegExp(`@(?:use|import|forward)\\s+["'](?:\\.{1,2}/)*${escapeRe(base)}/scss/_?${name}(?:\\.scss)?["']`).test(uncommented(text));

/** `../` steps in front of the theme's line, when it names the module by a relative path. */
const relativePrefix = (text: string, base: string): string => new RegExp(`@(?:use|import|forward)\\s+["']((?:\\.{1,2}/)+)${escapeRe(base)}/scss/_?theme`).exec(uncommented(text))?.[1] ?? "";

/** The `@use` line of one of the module's files; a sheet that already has a module of that name (a `theme.scss` of its own) gets it under another one, which Sass would otherwise refuse. */
function useLine(text: string, base: string, name: "theme" | "fonts", semi: string): string {
  const taken = [...uncommented(text).matchAll(/@use\s+["']([^"']+)["'](?:\s+as\s+([\w*-]+))?/g)].some((m) => (m[2] ?? m[1]!.split("/").pop()!.replace(/^_|\.s?[ac]ss$/g, "")) === name);
  return `@use "${base}/scss/${name}"${taken ? ` as refract-${name}` : ""}${semi}`;
}

/** Where the first rule of a sheet starts: after a BOM, blank lines, comments and `@charset`. */
function sheetStart(text: string): number {
  const m = /^\uFEFF?(?:\s+|\/\/[^\n]*\n?|\/\*[\s\S]*?\*\/|@charset\s+["'][^"']*["'];?)*/.exec(text)!;
  // back to the start of the rule's line
  const nl = text.lastIndexOf("\n", m[0].length - 1);
  return m[0].length === text.length ? text.length : Math.max(nl + 1, text.startsWith("\uFEFF") ? 1 : 0);
}

function wireSheet(i: WireInput, d: SassDecision, sheet: SassSheet, files: Map<string, string>, items: WireItem[], text: string): void {
  const semi = sheet.syntax === "sass" ? "" : ";";
  const eol = eolOf(text);
  const fonts = existsSync(join(i.cwd, d.dir, "scss", "_fonts.scss"));
  const lines: string[] = [];
  let next: string;
  const hadTheme = loadsModule(text, d.base, "theme");
  if (!hadTheme) lines.push(useLine(text, d.base, "theme", semi));
  // the fonts are loaded the way the theme is (a relative line needs no load path)
  if (fonts && !loadsModule(text, d.base, "fonts")) lines.push(useLine(text, `${relativePrefix(text, d.base)}${d.base}`, "fonts", semi));
  // `@use` comes before every rule, so an `@layer` order statement after the theme's line cannot put the app's layer first
  const layerWarning = (now: string): void => {
    const bare = uncommented(now);
    const themeAt = bare.search(new RegExp(`@(?:use|import|forward)\\s+["'](?:\\.{1,2}/)*${escapeRe(d.base)}/scss/_?theme`));
    const layerAt = bare.search(sheet.syntax === "sass" ? /@layer\s+[\w-]+\s*,[^;{\n]*\brefract\b/ : /@layer\s+[\w-]+\s*,[^;{]*\brefract\b/);
    if (themeAt !== -1 && layerAt > themeAt) items.push({ kind: "warn", what: `${sheet.file}: its \`@layer … refract\` order comes after the theme's @use, so it does not put your layer first: move it to a partial and \`@use\` that before the theme` });
  };
  if (lines.length === 0) {
    items.push({ kind: "keep", path: sheet.file, reason: "the theme's @use present" });
    layerWarning(text);
    return;
  }
  if (hadTheme) {
    // the fonts go after the theme's line
    const at = text.search(new RegExp(`@(?:use|import|forward)\\s+["'][^"'\\n]*${escapeRe(d.base)}/scss/_?theme`));
    const nl = text.indexOf("\n", at);
    const end = nl === -1 ? text.length : text[nl - 1] === "\r" ? nl - 1 : nl;
    next = `${text.slice(0, end)}${eol}${lines[0]}${text.slice(end)}`;
  } else {
    const at = sheetStart(text);
    const head = text.slice(0, at);
    next = `${head}${head === "" || /[\n\uFEFF]$/.test(head) ? "" : eol}${lines.join(eol)}${eol}${text.slice(at)}`;
  }
  files.set(sheet.file, next);
  layerWarning(next);
  items.push({ kind: "edit", path: sheet.file, what: hadTheme ? "the theme's font faces, after its @use (the theme has font faces)" : d.css ? "the Sass theme, loaded once, here: theme.css is not imported" : "the Sass theme, loaded once, first in the root stylesheet", lines });
}

/** The line a `scss` init prints or writes into every other stylesheet. */
export const apiLine = (base: string, prefix: string, semi = ";"): string => `@use "${base}/scss/api" as ${/^[A-Za-z_][\w-]*$/.test(prefix) ? prefix : "theme"}${semi}`;

/** A load path init could not write: what to add, and why. */
interface Lack {
  add: string;
  why?: string;
}

function wireRoot(i: WireInput, d: SassDecision, lack: Lack | undefined, cur: (rel: string) => string | undefined, files: Map<string, string>, items: WireItem[]): void {
  const { sheet } = d;
  const sass = sheet !== undefined && sheet.syntax !== "css";
  const theme = `@use "${d.base}/scss/theme"${sheet?.syntax === "sass" ? "" : ";"}`;
  const once = "your Sass files take `scss/api` only";
  const add = lack === undefined ? "" : `${lack.add}, so Sass finds the theme${lack.why !== undefined ? ` (${lack.why})` : ""}`;
  const alone = (): void => {
    if (lack !== undefined) items.push({ kind: "not-yet", what: add });
  };
  if (sheet?.others !== undefined) for (const o of sheet.others) items.push({ kind: "keep", path: o, reason: `another sass script's input: init takes ${sheet.file} as the root stylesheet` });
  if (d.blocked !== undefined) {
    items.push({ kind: "not-yet", what: `add \`${theme}\` first in your root .scss stylesheet${d.css ? ", instead of the theme.css import" : ""} (${d.blocked})` });
    alone();
    return;
  }
  if (sheet !== undefined && sass) {
    const text = cur(sheet.file)!;
    if (lack !== undefined && !d.hasTheme) {
      // the line would stop the build: it waits for the load path
      const swap = d.css ? `remove the theme.css import from ${d.cssLoadedBy ?? d.entry ?? "your entry"} and ` : "";
      items.push({ kind: "not-yet", what: `${add}; then ${swap}run \`refract init\` again: it writes \`${theme}\` first in ${sheet.file}${d.css ? " (until then the page loads the theme from theme.css)" : ""}` });
      return;
    }
    if (lack !== undefined) {
      if (relativePrefix(text, d.base) === "") items.push({ kind: "warn", what: `${sheet.file} has the theme's @use and init sees no load path for it: without one Sass stops with \`Can't find stylesheet to import\`. ${add}` });
      else alone();
    }
    if (d.css && d.cssLoadedBy !== undefined) {
      // theme.css is there already: two loads of the theme would be one too many, and init removes no line
      if (d.hasTheme) items.push({ kind: "warn", what: `the theme loads twice, from ${d.cssLoadedBy} (theme.css) and from ${sheet.file} (@use): remove one` });
      else items.push({ kind: "not-yet", what: `the theme loads from theme.css (${d.cssLoadedBy}) and is left so; to load the Sass theme instead, remove that line and add \`${theme}\` first in ${sheet.file}` });
      return;
    }
    wireSheet(i, d, sheet, files, items, text);
    if (!d.css && d.cssLoadedBy !== undefined) items.push({ kind: "not-yet", what: `${d.cssLoadedBy} still loads theme.css: remove that line, the Sass theme replaces it` });
    return;
  }
  const why = sheet === undefined ? "no root stylesheet was found" : `${sheet.file} is CSS`;
  if (d.css) {
    items.push({ kind: "keep", path: sheet?.file ?? "theme.css", reason: `${why}: the theme loads once, from theme.css, and ${once}` });
    alone();
    return;
  }
  const where =
    sheet === undefined
      ? `no root stylesheet was found: add \`${theme}\` first in the .scss file your app loads for every page (init creates none)`
      : `${sheet.file} is CSS, which can't load the Sass theme: rename it to .scss, update its import and add \`${theme}\` as its first rule (init renames no file)`;
  items.push({ kind: "not-yet", what: lack === undefined ? where : `${add}; then ${where}` });
}

// ---- load paths ----
/** The config's folder as Vite's load path: a relative one is read from the folder the build runs in. */
const HERE = (q: string): string => `fileURLToPath(new URL(${q}.${q}, import.meta.url))`;
const HERE_TEXT = /^fileURLToPath\(\s*new URL\(\s*(["'])\.\/?\1\s*,\s*import\.meta\.url\s*,?\s*\)\s*,?\s*\)$/;
type Expr = import("typescript").Expression;
/** A load path that is the config's folder (or, written relative, the folder the build runs in). */
const isRoot = (ts: Ts, sf: SourceFile, e: Expr): boolean => (ts.isStringLiteralLike(e) ? /^\.\/?$/.test(e.text) : HERE_TEXT.test(e.getText(sf)));
/** Adds `value` to the `loadPaths` array found by `path` in the config object, creating what is missing. `present`, a reason it can't be done, or the new text and the line shown. */
function addLoadPath(ts: Ts, sf: SourceFile, text: string, obj: Obj, path: readonly string[], value: string): "present" | { why: string } | { text: string; line: string } {
  const style: Style = { ...scriptStyle(text), trailing: true };
  let o = obj;
  for (let d = 0; d < path.length; d++) {
    const key = path[d]!;
    const prop = findProp(ts, o, key);
    if (prop === undefined) {
      if (o.properties.some((p) => nameOf(p) === key)) return { why: `${key} is not a plain property` };
      if (o.properties.some((p) => ts.isSpreadAssignment(p))) return { why: `the object with ${key} spreads another one, which may set it` };
      let v: unknown = [new Raw(value)];
      for (let k = path.length - 1; k > d; k--) v = { [path[k]!]: v };
      const member = (ind: string | null): string => `${style.key(key)}: ${render(v, ind, style)}`;
      return { text: insertMember(text, boxOf(sf, o), member, style.unit), line: member(null) };
    }
    if (d === path.length - 1) {
      const list = prop.initializer;
      if (!ts.isArrayLiteralExpression(list)) return { why: `${path.join(".")} is not an array` };
      if (list.elements.some((e) => isRoot(ts, sf, e))) return "present";
      return { text: insertMember(text, boxOf(sf, list), () => value, style.unit), line: `${path.join(".")}: ${value}` };
    }
    if (!ts.isObjectLiteralExpression(prop.initializer)) return { why: `${path.slice(0, d + 1).join(".")} is not a plain object` };
    o = prop.initializer;
  }
  return "present";
}

/** Is the load path written somewhere in a config init can't edit (a function, a variable, a CommonJS file)? Each of `keys` must hold `loadPaths` with the root in it. */
function declaresLoadPath(ts: Ts | undefined, file: string, text: string, keys: readonly string[]): boolean {
  if (ts === undefined) {
    const bare = uncommented(text);
    return keys.every((k) => new RegExp(`\\b${k}\\s*:\\s*\\{[^{}]*?\\bloadPaths\\s*:\\s*\\[\\s*(?:["']\\./?["']|fileURLToPath\\(\\s*new URL\\(\\s*["']\\./?["'])`).test(bare));
  }
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const found = new Set<string>();
  const visit = (n: import("typescript").Node): void => {
    if (ts.isPropertyAssignment(n) && ts.isObjectLiteralExpression(n.initializer)) {
      const list = findProp(ts, n.initializer, "loadPaths")?.initializer;
      const name = nameOf(n);
      if (name !== undefined && list !== undefined && ts.isArrayLiteralExpression(list) && list.elements.some((e) => isRoot(ts, sf, e))) found.add(name);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return keys.every((k) => found.has(k));
}

/** The load path as the lines to paste into a config. */
const paste = (tool: "Vite" | "Next", value: string): string => (tool === "Vite" ? `css: { preprocessorOptions: { scss: { loadPaths: [${value}] }, sass: { loadPaths: [${value}] } } }` : `sassOptions: { loadPaths: [${value}] }`);
const NEEDS_URL = ' (with `import { fileURLToPath } from "node:url"`)';

function loadPathInConfig(ts: Ts | undefined, tool: "Vite" | "Next", file: string | undefined, cur: (rel: string) => string | undefined, files: Map<string, string>, items: WireItem[]): Lack | undefined {
  const vite = tool === "Vite";
  const value = (q: string): string => (vite ? HERE(q) : `${q}.${q}`);
  const pasted = `\`${paste(tool, value('"'))}\``;
  const tail = vite ? NEEDS_URL : "";
  if (file === undefined) return { add: `${tool}: no ${vite ? "vite" : "next"}.config found: add one with ${pasted}${tail}` };
  const text = cur(file)!;
  const keys = vite ? ["scss", "sass"] : ["sassOptions"];
  const present = (): undefined => void items.push({ kind: "keep", path: file, reason: "Sass load path present" });
  const fail = (why: string): Lack | undefined => (declaresLoadPath(ts, file, text, keys) ? present() : { add: `${file}: add ${pasted} to the config${tail}`, why });
  const done = (next: string, lines: string[]): Lack | undefined => {
    let out = next;
    if (vite && !/import\s*\{[^}]*\bfileURLToPath\b[^}]*\}\s*from/.test(text)) {
      const st = scriptStyle(text);
      const imp = `import { fileURLToPath } from ${st.str("node:url")}${st.semi}`;
      out = ts === undefined ? insertFirstImport(out, imp) : addImportAfterLast(ts, file, out, imp);
      lines.unshift(imp);
    }
    // an edit that does not parse is not written
    if (!parses(ts, file, out)) return fail("the edit would not parse, so nothing was changed");
    files.set(file, out);
    items.push({ kind: "edit", path: file, what: "Sass load path: the project root, so `@use` finds the theme from any folder", lines });
  };
  if (/\.c[jt]s$/.test(file)) return fail("a CommonJS config");
  const st = scriptStyle(text);
  const here = value(st.str(".").charAt(0));
  let next = text;
  const lines: string[] = [];
  if (ts === undefined) {
    // no compiler API: only the stock Vite shape with no `css` of its own is edited as text
    if (declaresLoadPath(ts, file, text, keys)) return present();
    const open = vite ? /\bexport\s+default\s+defineConfig\(\s*\{/.exec(text) : null;
    if (open === null || /\bcss\b|\.\.\./.test(uncommented(text))) return fail("TypeScript could not be loaded, and the config is not a shape that can be edited without it");
    const member = `${paste(tool, here)},`;
    const at = open.index + open[0].length;
    next = `${text.slice(0, at)}${eolOf(text)}${st.unit}${member}${text.slice(at)}`;
    lines.push(member);
  } else {
    for (const path of vite ? keys.map((k) => ["css", "preprocessorOptions", k, "loadPaths"]) : [["sassOptions", "loadPaths"]]) {
      const sf = ts.createSourceFile(file, next, ts.ScriptTarget.Latest, true);
      const obj = vite ? viteObject(ts, sf) : configObject(ts, sf);
      if (obj === undefined) return fail("the config is not a plain object");
      const r = addLoadPath(ts, sf, next, obj, path, here);
      if (r === "present") continue;
      if ("why" in r) return fail(r.why);
      next = r.text;
      lines.push(r.line);
    }
    if (lines.length === 0) return present();
  }
  return done(next, lines);
}

/** Puts the project root on Sass's load paths where init can; else says what to add. */
function wireLoadPath(ts: Ts | undefined, i: WireInput, d: SassDecision, cur: (rel: string) => string | undefined, files: Map<string, string>, made: ReadonlyMap<string, string>, items: WireItem[]): Lack | undefined {
  const pkg = d.route === "package";
  const where = pkg ? "node_modules" : ".";
  if (i.framework === "vite" || i.framework === "next") {
    // both resolve a package by its name
    if (pkg) return undefined;
    if (i.framework === "vite") return loadPathInConfig(ts, "Vite", firstFile(i.cwd, VITE_CONFIGS), cur, files, items);
    // a next.config the bundler plugin has just created counts
    return loadPathInConfig(ts, "Next", [...made.keys()].find((f) => NEXT_CONFIG_FILES.includes(f)) ?? firstFile(i.cwd, NEXT_CONFIG_FILES), cur, files, items);
  }
  if (i.framework === "plain") {
    const scripts = (typeof i.pkg["scripts"] === "object" && i.pkg["scripts"] !== null ? Object.values(i.pkg["scripts"] as Record<string, unknown>) : []).filter((s): s is string => typeof s === "string" && /\bsass\b/.test(s));
    const has = new RegExp(`(?:--load-path(?:=|\\s+)|\\s-I\\s*)(?:\\./)?${pkg ? "node_modules" : "\\."}/?(?=\\s|$)`);
    // the scripts that compile the root stylesheet; none names it (a folder form): any `sass` script
    const own = d.sheet === undefined ? [] : scripts.filter((s) => s.includes(d.sheet!.file));
    const used = own.length > 0 ? own : scripts;
    if (used.length > 0 && (own.length > 0 ? used.every((s) => has.test(s)) : used.some((s) => has.test(s)))) {
      items.push({ kind: "keep", path: "package.json", reason: `the sass script has --load-path=${where}` });
      return undefined;
    }
    return { add: `add \`--load-path=${where}\` to your \`sass\` command (in the script that runs it; init does not edit it)` };
  }
  if (pkg) return undefined;
  return { add: 'put the project root on Sass\'s load paths in your framework\'s config (Vite-based: `css: { preprocessorOptions: { scss: { loadPaths: ["."] }, sass: { loadPaths: ["."] } } }`; Angular: `"stylePreprocessorOptions": { "includePaths": ["."] }`)' };
}

/** Adds the Sass wiring to a plan of the app's. Reads files only. */
export async function planSass(i: WireInput, base: WirePlan, d: SassDecision): Promise<WirePlan & { noLoadPath: boolean }> {
  const files = new Map(base.files);
  const items: WireItem[] = [...base.items];
  let ts: Ts | undefined;
  if (i.noTypescript !== true) {
    try {
      ts = await loadTypescriptFrom(i.cwd);
    } catch {
      ts = undefined;
    }
  }
  const cur = (rel: string): string | undefined => files.get(rel) ?? read(i.cwd, rel);
  const part = (label: string, manual: string, fn: (f: Map<string, string>, it: WireItem[]) => void): void => {
    const f = new Map<string, string>();
    const it: WireItem[] = [];
    try {
      fn(f, it);
      const bad = [...f].filter(([rel, text]) => !parses(ts, rel, text));
      for (const [rel] of bad) {
        const edits = it.filter((x) => x.kind === "edit" && x.path === rel);
        for (const e of edits) it.splice(it.indexOf(e), 1);
        it.push({ kind: "not-yet", what: `${rel}: add ${edits.flatMap((e) => (e.kind === "edit" ? e.lines : [])).join("; ")} (the edit would not parse, so nothing was changed)` });
        f.delete(rel);
      }
      for (const [k, v] of f) files.set(k, v);
      items.push(...it);
    } catch (e) {
      items.push({ kind: "not-yet", what: `${label}: ${manual} (could not be planned: ${e instanceof Error ? e.message.split("\n")[0] : String(e)})` });
    }
  };
  // the load path first: without one the root stylesheet takes no line
  let lack: Lack | undefined;
  part("Sass load path", "add the project root to Sass's load paths", (f, it) => {
    // kept when planning throws: no line without a load path
    lack = { add: "add the project root to Sass's load paths" };
    lack = wireLoadPath(ts, i, d, cur, f, files, it);
  });
  part("root stylesheet", `add \`@use "${d.base}/scss/theme";\``, (f, it) => wireRoot(i, d, lack, cur, f, it));
  return { items, files, noLoadPath: lack !== undefined };
}
