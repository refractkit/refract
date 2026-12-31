// wire-sass: the SCSS half of `refract init`'s app wiring (ADR 0010 decision 4 "One spelling per route"; ADR 0006 decision 1). `sassDecision` says, from the files as they are, how the app's Sass loads the theme;
// `planSass` adds the edits to a plan of wire.ts / wire-more.ts, under their rules: reads only, a second run finds everything present, what can't be edited safely is printed, an edit that does not parse is not written.
//
// Rules decided here:
//  - The root stylesheet is the first `.scss`/`.sass` file the entry imports (Next, Vite; `@/` is read as `src/` or the root), else its first `.css` one; `*.module.*` and the theme's own files are not it. A plain
//    project (the `sass` CLI) takes the input file of its `sass` script, else a usual name. Other frameworks have none init can tell.
//  - The page loads the theme once: a `.scss` root gets `@use "<base>/scss/theme";` as its first rule (the `theme.css` wiring is skipped); with a `.css` root, or none, and the css adapter, `theme.css` stays and Sass is
//    for the app's own files; without the css adapter the line is printed. Init renames and creates no stylesheet. Where `theme.css` is already imported it is left, and the swap is printed (init removes no line).
//  - `<base>` is the output folder (the project root is put on Sass's load paths), or the package's name under `link` and `package` (no load path where the tool resolves packages; `node_modules` for the `sass` CLI).
//    Under `package` without `link` init adds no dependency, so the line is written only when the package resolves from the app.
//  - Load paths: Vite `css.preprocessorOptions.scss.loadPaths`, Next `sassOptions.loadPaths` (`["."]`); the `sass` CLI's `--load-path` is printed, never edited into a script.
//  - The font faces' line follows `fonts.css`: added after the theme's line once the build has written `scss/_fonts.scss`.
import { existsSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { loadTypescriptFrom } from "./fix.js";
import { boxOf, entries, eolOf, findProp, firstFile, insertMember, nameOf, parses, read, render, scriptStyle, viteObject, VITE_CONFIGS } from "./wire.js";
import type { Obj, SourceFile, Style, Ts, WireInput, WireItem, WirePlan } from "./wire.js";
import { configObject, NEXT_CONFIG_FILES } from "./wire-more.js";

const THEME_CSS = /import\s+["'][^"']*(?:@refract-theme|\brefract)\/theme\.css["']/;
const THEME_LINK = /<link[^>]*href=["']\/?(?:\.\/)?refract\/theme\.css["'][^>]*>/;
const posix = (p: string): string => p.split(sep).join("/");

export interface SassSheet {
  file: string;
  syntax: "scss" | "sass" | "css";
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
export function rootStylesheet(i: Pick<WireInput, "cwd" | "pkg" | "framework" | "router">): SassSheet | undefined {
  const { cwd } = i;
  const found: string[] = [];
  const candidates = entries(i.framework, i.router);
  if (candidates !== undefined) {
    const entry = firstFile(cwd, candidates);
    for (const m of (entry === undefined ? "" : (read(cwd, entry) ?? "")).matchAll(/^[ \t]*import\s+(?:[^"'\n]*\sfrom\s+)?["']((?:\.{1,2}\/|@\/)[^"'\n]*\.(?:s?css|sass))["']/gm)) {
      const spec = m[1]!;
      if (!own(spec)) continue;
      const places = spec.startsWith("@/") ? [`src/${spec.slice(2)}`, spec.slice(2)] : [posix(relative(cwd, resolve(cwd, dirname(entry!), spec)))];
      const at = places.find((p) => !p.startsWith("..") && existsSync(join(cwd, p)));
      if (at !== undefined) found.push(at);
    }
  } else if (i.framework === "plain") {
    const scripts = typeof i.pkg["scripts"] === "object" && i.pkg["scripts"] !== null ? Object.values(i.pkg["scripts"] as Record<string, unknown>) : [];
    for (const s of scripts) {
      const m = typeof s === "string" ? /(?:^|[\s;&|])sass\s+(?:(?:-I\s+|--load-path\s+)\S+\s+|-\S+\s+)*([^\s:"']+\.(?:scss|sass))(?=[\s:"']|$)/.exec(s) : null;
      if (m !== null && existsSync(join(cwd, m[1]!))) found.push(posix(m[1]!).replace(/^\.\//, ""));
    }
    const usual = firstFile(cwd, PLAIN_SHEETS);
    if (usual !== undefined) found.push(usual);
  }
  const file = found.find((f) => syntaxOf(f) !== "css") ?? found[0];
  return file === undefined ? undefined : { file, syntax: syntaxOf(file) };
}

export function sassDecision(i: WireInput, css: boolean): SassDecision {
  const { cwd } = i;
  const out = i.outDir ?? "refract";
  const named = i.link ?? i.published;
  const sheet = rootStylesheet(i);
  const entry = firstFile(cwd, entries(i.framework, i.router) ?? (i.framework === "plain" ? ["index.html"] : []));
  const loads = entry !== undefined && (THEME_CSS.test(read(cwd, entry) ?? "") || (entry === "index.html" && THEME_LINK.test(read(cwd, entry) ?? "")));
  const cssLoadedBy = loads ? entry : sheet !== undefined && /@import\s+(?:url\()?["'][^"']*\brefract\/theme\.css/.test(uncommented(read(cwd, sheet.file) ?? "")) ? sheet.file : undefined;
  let blocked: string | undefined;
  if (i.link === undefined && i.published !== undefined && !resolvable(cwd, i.published.name)) blocked = `install ${i.published.name} first (init adds no dependency on a published package)`;
  else if (named === undefined && (out.startsWith("..") || isAbsolute(out))) blocked = `${out} is outside the app`;
  return {
    css,
    base: named?.name ?? out,
    route: named !== undefined ? "package" : "folder",
    dir: named?.dir ?? out,
    ...(blocked !== undefined && { blocked }),
    ...(sheet !== undefined && { sheet }),
    ...(cssLoadedBy !== undefined && { cssLoadedBy }),
  };
}

/** Is the `theme.css` wiring left out? Without the css adapter there is none; with it, when the root stylesheet takes the Sass line. */
export const noCssEntry = (d: SassDecision): boolean => !d.css || (d.blocked === undefined && d.sheet !== undefined && d.sheet.syntax !== "css" && d.cssLoadedBy === undefined);

/** Sass and CSS text without comments (strings are not parsed). */
const uncommented = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'\\])\/\/[^\n]*/g, "$1");
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const loadsModule = (text: string, base: string, name: string): boolean => new RegExp(`@(?:use|import|forward)\\s+["'](?:\\.{1,2}/)*${escapeRe(base)}/scss/_?${name}(?:\\.scss)?["']`).test(uncommented(text));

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
  if (fonts && !loadsModule(text, d.base, "fonts")) lines.push(useLine(text, d.base, "fonts", semi));
  if (lines.length === 0) {
    items.push({ kind: "keep", path: sheet.file, reason: "the theme's @use present" });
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
  if (!hadTheme && /@layer\s+[\w-]+\s*,[^;{]*\brefract\b/.test(uncommented(text))) items.push({ kind: "warn", what: `${sheet.file}: its \`@layer … refract\` order now comes after the theme's @use, so it no longer puts your layer first: move it to a partial and \`@use\` that before the theme` });
  items.push({ kind: "edit", path: sheet.file, what: hadTheme ? "the theme's font faces, after its @use (the theme has font faces)" : d.css ? "the Sass theme, loaded once, here: theme.css is not imported" : "the Sass theme, loaded once, first in the root stylesheet", lines });
}

/** The line a `scss` init prints or writes into every other stylesheet. */
export const apiLine = (base: string, prefix: string): string => `@use "${base}/scss/api" as ${/^[A-Za-z_][\w-]*$/.test(prefix) ? prefix : "theme"};`;

function wireRoot(i: WireInput, d: SassDecision, cur: (rel: string) => string | undefined, files: Map<string, string>, items: WireItem[]): void {
  const theme = `@use "${d.base}/scss/theme";`;
  const { sheet } = d;
  const sass = sheet !== undefined && sheet.syntax !== "css";
  const once = "your .scss files take `scss/api` only";
  if (d.blocked !== undefined) {
    items.push({ kind: "not-yet", what: `add \`${theme}\` first in your root .scss stylesheet${d.css ? ", instead of the theme.css import" : ""} (${d.blocked})` });
    return;
  }
  if (sheet !== undefined && sass) {
    const text = cur(sheet.file)!;
    if (d.css && d.cssLoadedBy !== undefined) {
      // theme.css is there already: two loads of the theme would be one too many, and init removes no line
      if (loadsModule(text, d.base, "theme")) items.push({ kind: "warn", what: `the theme loads twice, from ${d.cssLoadedBy} (theme.css) and from ${sheet.file} (@use): remove one` });
      else items.push({ kind: "not-yet", what: `the theme loads from theme.css (${d.cssLoadedBy}) and is left so; to load the Sass theme instead, remove that line and add \`${theme}\` first in ${sheet.file}` });
      return;
    }
    wireSheet(i, d, sheet, files, items, text);
    if (!d.css && d.cssLoadedBy !== undefined) items.push({ kind: "not-yet", what: `${d.cssLoadedBy} still loads theme.css: remove that line, the Sass theme replaces it` });
    return;
  }
  const why = sheet === undefined ? "no root stylesheet was found" : `${sheet.file} is CSS`;
  if (d.css) items.push({ kind: "keep", path: sheet?.file ?? "theme.css", reason: `${why}: the theme loads once, from theme.css, and ${once}` });
  else
    items.push({
      kind: "not-yet",
      what:
        sheet === undefined
          ? `no root stylesheet was found: add \`${theme}\` first in the .scss file your app loads for every page (init creates none)`
          : `${sheet.file} is CSS, which can't load the Sass theme: rename it to .scss, update its import and add \`${theme}\` as its first rule (init renames no file)`,
    });
}

// ---- load paths ----
/** Adds `"."` to the `loadPaths` array found by `path` in the config object, creating what is missing. `present`, a reason it can't be done, or the new text and the line shown. */
function addLoadPath(ts: Ts, sf: SourceFile, text: string, obj: Obj, path: readonly string[]): "present" | { why: string } | { text: string; line: string } {
  const style: Style = { ...scriptStyle(text), trailing: true };
  let o = obj;
  for (let d = 0; d < path.length; d++) {
    const key = path[d]!;
    const prop = findProp(ts, o, key);
    if (prop === undefined) {
      if (o.properties.some((p) => nameOf(p) === key)) return { why: `${key} is not a plain property` };
      if (o.properties.some((p) => ts.isSpreadAssignment(p))) return { why: `the object with ${key} spreads another one, which may set it` };
      let value: unknown = ["."];
      for (let k = path.length - 1; k > d; k--) value = { [path[k]!]: value };
      const member = (ind: string | null): string => `${style.key(key)}: ${render(value, ind, style)}`;
      return { text: insertMember(text, boxOf(sf, o), member, style.unit), line: member(null) };
    }
    if (d === path.length - 1) {
      const list = prop.initializer;
      if (!ts.isArrayLiteralExpression(list)) return { why: `${path.join(".")} is not an array` };
      if (list.elements.some((e) => ts.isStringLiteralLike(e) && /^\.\/?$/.test(e.text))) return "present";
      return { text: insertMember(text, boxOf(sf, list), () => style.str("."), style.unit), line: `${path.join(".")}: ${style.str(".")}` };
    }
    if (!ts.isObjectLiteralExpression(prop.initializer)) return { why: `${path.slice(0, d + 1).join(".")} is not a plain object` };
    o = prop.initializer;
  }
  return "present";
}

function loadPathInConfig(ts: Ts | undefined, tool: "Vite" | "Next", file: string | undefined, path: readonly string[], cur: (rel: string) => string | undefined, files: Map<string, string>, items: WireItem[]): void {
  const shown = `${path.join(".")}: ["."]`;
  if (file === undefined) {
    items.push({ kind: "not-yet", what: `${tool}: no ${tool === "Vite" ? "vite" : "next"}.config found: add one with \`${shown}\`, so Sass finds the theme` });
    return;
  }
  const text = cur(file)!;
  const fail = (why: string): void => void items.push({ kind: "not-yet", what: `${file}: add \`${shown}\` to the config, so Sass finds the theme (${why})` });
  const done = (next: string, line: string): void => {
    files.set(file, next);
    items.push({ kind: "edit", path: file, what: "Sass load path: the project root, so `@use` finds the theme from any folder", lines: [line] });
  };
  if (/\.c[jt]s$/.test(file)) return fail("a CommonJS config");
  if (ts === undefined) {
    // no compiler API: only the stock Vite shape with no `css` of its own is edited as text
    const open = tool === "Vite" ? /\bexport\s+default\s+defineConfig\(\s*\{/.exec(text) : null;
    if (/\bloadPaths\s*:\s*\[\s*["']\.\/?["']/.test(uncommented(text))) return void items.push({ kind: "keep", path: file, reason: "Sass load path present" });
    if (open === null || /\bcss\b|\.\.\./.test(uncommented(text))) return fail("TypeScript could not be loaded, and the config is not a shape that can be edited without it");
    const st = scriptStyle(text);
    const member = `css: { preprocessorOptions: { ${path[2]}: { loadPaths: [${st.str(".")}] } } },`;
    const at = open.index + open[0].length;
    return done(`${text.slice(0, at)}${eolOf(text)}${st.unit}${member}${text.slice(at)}`, member);
  }
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const obj = tool === "Vite" ? viteObject(ts, sf) : configObject(ts, sf);
  if (obj === undefined) return fail("the config is not a plain object");
  const r = addLoadPath(ts, sf, text, obj, path);
  if (r === "present") items.push({ kind: "keep", path: file, reason: "Sass load path present" });
  else if ("why" in r) fail(r.why);
  else done(r.text, r.line);
}

function wireLoadPath(ts: Ts | undefined, i: WireInput, d: SassDecision, cur: (rel: string) => string | undefined, files: Map<string, string>, items: WireItem[]): void {
  const pkg = d.route === "package";
  const where = pkg ? "node_modules" : ".";
  if (i.framework === "vite" || i.framework === "next") {
    // both resolve a package by its name
    if (pkg) return;
    if (i.framework === "vite") loadPathInConfig(ts, "Vite", firstFile(i.cwd, VITE_CONFIGS), ["css", "preprocessorOptions", d.sheet?.syntax === "sass" ? "sass" : "scss", "loadPaths"], cur, files, items);
    else loadPathInConfig(ts, "Next", [...files.keys()].find((f) => NEXT_CONFIG_FILES.includes(f)) ?? firstFile(i.cwd, NEXT_CONFIG_FILES), ["sassOptions", "loadPaths"], cur, files, items);
    return;
  }
  if (i.framework === "plain") {
    const scripts = typeof i.pkg["scripts"] === "object" && i.pkg["scripts"] !== null ? Object.values(i.pkg["scripts"] as Record<string, unknown>) : [];
    const has = new RegExp(`(?:--load-path(?:=|\\s+)|\\s-I\\s*)(?:\\./)?${pkg ? "node_modules" : "\\."}/?(?=\\s|$)`);
    if (scripts.some((s) => typeof s === "string" && /\bsass\b/.test(s) && has.test(s))) items.push({ kind: "keep", path: "package.json", reason: `the sass script has --load-path=${where}` });
    else items.push({ kind: "not-yet", what: `add \`--load-path=${where}\` to your \`sass\` command (in the script that runs it; init does not edit it), so \`@use "${d.base}/…"\` is found` });
    return;
  }
  if (!pkg) items.push({ kind: "not-yet", what: "put the project root on Sass's load paths in your framework's config (Vite-based: `css.preprocessorOptions.scss.loadPaths: [\".\"]`; Angular: `stylePreprocessorOptions.includePaths`), so `@use` finds the theme" });
}

/** Adds the Sass wiring to a plan of the app's. Reads files only. */
export async function planSass(i: WireInput, base: WirePlan, d: SassDecision): Promise<WirePlan> {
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
  part("root stylesheet", `add \`@use "${d.base}/scss/theme";\``, (f, it) => wireRoot(i, d, cur, f, it));
  part("Sass load path", "add the project root to Sass's load paths", (f, it) => {
    // `files` holds a next.config the bundler plugin may have just created: the lookup sees both
    const seen = new Map(files);
    wireLoadPath(ts, i, d, cur, seen, it);
    for (const [k, v] of seen) if (files.get(k) !== v) f.set(k, v);
  });
  return { items, files };
}
