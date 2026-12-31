// wire-more: the second half of the app wiring of `refract init` (step 198b, M1.T8.S5 part b; ADR 0006 decision 1's bullets on Jest, unlayered element rules, `.dockerignore` and `link: true`, Q315, Q474, Q1102).
// `planMore` runs after `planWiring` (wire.ts) and builds on its plan: the same WireItem lines, the same new-file map (a `package.json` the first part edited is edited further, never read again from disk), the same rules that
// an edit whose result does not parse is printed and never written, and that a second run finds everything present. It reads files only; `init` writes.
//
// Rules decided here:
//  - Jest (where a `jest.config.{js,cjs,mjs,ts,cts,mts,json}` or a `jest` key in package.json exists; the config file wins when both do): Jest takes the FIRST key of `moduleNameMapper` that matches, so the style key
//    `\.(css|scss)$` -> `<rootDir>/test/style-stub.cjs` (a file `init` writes, `module.exports = {};`, outside the output folder) goes before the alias keys `^@refract-theme$` -> `<rootDir>/<out>/index` and
//    `^@refract-theme/(.*)$` -> `<rootDir>/<out>/$1` (the entry's `@refract-theme/theme.css` must hit the stub), and each goes before the first existing key that captures what it maps (`^(.*)$`, `^@/(.*)$` does not).
//    A project key that names css and matches `a.css` and the theme's CSS (`\.(css|less)$` -> identity-obj-proxy) covers style imports: no stub, and our alias keys go after it. `<out>` is the build's own (`out`, or
//    `<out>/manifest` under `link`). A key already there is present, even mapped elsewhere. A plain object config (`module.exports = {…}`, `export default {…}`, an identifier bound to one, the one argument of a call
//    such as `createJestConfig(config)`) is edited with the TypeScript compiler API (JSON as text); a function, another shape, `projects`, `rootDir`, no TypeScript, or Jest with no config at all is printed with the lines
//    to add (the stub is still written, once). Vitest needs nothing (it reads the Vite alias or the tsconfig paths).
//  - Unlayered app rules (ADR 0006 decision 1, Q1103): the stylesheets the entry imports and every `.css` and `.scss` under `src/`, `app/` and `styles/` (not `node_modules`, not the output folder, not a dot-folder; by code
//    point) are scanned for rules outside any `@layer` or `@starting-style` that reach elements: a compound that is a bare element or `*` (`button`, `a:hover`, `:root button`, `.card *`, `:where(button)`, a nested `a {}`; not `.btn`,
//    `a.link`, `input[type=text]`). Files that use Tailwind, and files an `@import … layer(…)` pulls in, are skipped. One warning per file (three files, then "and N more"): the count, the first two selectors with their lines
//    and the fix: wrap them in `@layer app { … }` and put `@layer app, refract;` at the top of the first stylesheet, before the theme import (`refract` is the theme's top-level layer, always); for an untouched create-vite
//    (`src/index.css`, `src/App.css`) or create-next-app (`app/globals.css`) stylesheet, recognised by two of their lines, "delete these template rules". No stylesheet is ever edited.
//  - `.dockerignore` (Q1102): never written or changed. Where one exists (the app's folder, the workspace root, the git top-level: check.ts's matcher, `dockerHidden`), each build input it hides gets a warning with the `!`
//    line, shown from that file's folder: the theme file, the config (also one `init` is about to write), and for an app of a monorepo the theme package's theme file (`buildInputs`); a pattern that hides a whole
//    other package gets `!<package folder>`.
//  - `link: true` or `link: "<name>"` in the app's config: the package the build writes at `<out>/manifest` (name and folder from `resolveConfig`: `@refractkit/manifest`, `theme/out` by default) is added to the app's
//    devDependencies by the relative path (`file:` on npm, `link:` on pnpm, Yarn and Bun: Bun installs `file:` as a copy), unless a dependency list names it; a line says to run `<manager> install` once the first build has written the folder
//    (init does not install it). The helper lines for the bundlers found (Next, Vite, Storybook, Jest `moduleDirectories`, Metro) are printed, never written.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { resolveConfig } from "../config.js";
import { dockerHidden } from "./check.js";
import { CONFIG_FILES, loadConfig } from "./config.js";
import { loadTypescriptFrom } from "./fix.js";
import {
  boxOf,
  ensureIn,
  entries,
  eolOf,
  findProp,
  firstFile,
  indentUnit,
  insertMember,
  jbox,
  jprop,
  jsonRoot,
  jsonStyle,
  lineIndent,
  nameOf,
  parses,
  quote,
  read,
  render,
  scriptStyle,
  insertFirstImport,
} from "./wire.js";
import type { Box, JObj, Obj, SourceFile, Style, Ts, WireInput, WireItem, WirePlan } from "./wire.js";

const ALIAS = "@refract-theme";
const JEST_FILES = ["jest.config.js", "jest.config.cjs", "jest.config.mjs", "jest.config.ts", "jest.config.cts", "jest.config.mts", "jest.config.json"] as const;
const STUB = "test/style-stub.cjs";
const STUB_TEXT = "module.exports = {};\n";
const STYLE_KEY = String.raw`\.(css|scss)$`;
const ADAPTER = "@refractkit/css";
const THEME_FILES = ["theme.ts", "theme.js", "theme.json"] as const;
const posix = (p: string): string => p.split(sep).join("/");

/** What `init` adds to a project after `planWiring`: Jest, the unlayered-rules warning, the `.dockerignore` warnings and `link: true`. The returned plan holds the first plan's items and files plus these. */
export async function planMore(i: WireInput, base: WirePlan): Promise<WirePlan> {
  const { cwd } = i;
  const files = new Map(base.files);
  const items: WireItem[] = [...base.items];
  let ts: Ts | undefined;
  if (i.noTypescript !== true) {
    try {
      ts = await loadTypescriptFrom(cwd);
    } catch {
      ts = undefined;
    }
  }
  const cur = (rel: string): string | undefined => files.get(rel) ?? read(cwd, rel);
  const added = new Set<string>();
  /** Plans one part on its own: a throw prints that part and leaves the rest. */
  const part = (label: string, manual: string, fn: (f: Map<string, string>, it: WireItem[]) => void | Promise<void>): Promise<void> => {
    const f = new Map<string, string>();
    const it: WireItem[] = [];
    return Promise.resolve()
      .then(() => fn(f, it))
      .then(() => {
        for (const [k, v] of f) {
          files.set(k, v);
          added.add(k);
        }
        items.push(...it);
      })
      .catch((e: unknown) => {
        items.push({ kind: "not-yet", what: `${label}: ${manual} (could not be planned: ${e instanceof Error ? e.message.split("\n")[0] : String(e)})` });
      });
  };

  if (i.noCss !== true) {
    await part("jest", `map ${ALIAS} and the style imports in moduleNameMapper`, (f, it) => wireJest(ts, i, cur, f, it));
    await part("link", "add the linked package to devDependencies", (f, it) => wireLink(i, cur, f, it));
    await part("stylesheets", "wrap the element rules in @layer", (_f, it) => warnUnlayered(i, it));
    await part(".dockerignore", "keep the build's inputs out of the patterns", (_f, it) => warnDocker(i, it));
  }
  // the bundler plugin (M2.8.T1.S2): a Vite app, or a Storybook with the Vite builder, gets `refract()` from @refractkit/vite instead of the `dev` wrapper
  await part("bundler plugin", `add refract() from ${VITE_PLUGIN} to the Vite plugins`, (f, it) => wireVitePlugin(ts, i, cur, f, it, items));
  // and a Next app gets `withRefract(…)` from @refractkit/next around the export of next.config (M2.8.T1.S3)
  await part("bundler plugin", `wrap the export of next.config in withRefract(…) from ${NEXT_PLUGIN}`, (f, it) => wireNextPlugin(ts, i, cur, f, it, items));

  // an edit whose result does not parse is not written: it is printed as the lines to add
  for (const rel of added) {
    const text = files.get(rel)!;
    if (parses(ts, rel, text)) continue;
    files.set(rel, base.files.get(rel) as string);
    if (!base.files.has(rel)) files.delete(rel);
    const bad = items.filter((x, n) => x.kind === "edit" && x.path === rel && n >= base.items.length);
    for (const b of bad) items.splice(items.indexOf(b), 1);
    items.push({ kind: "not-yet", what: `${rel}: add ${bad.flatMap((b) => (b.kind === "edit" ? b.lines : [])).join("; ")} (the edit would not parse, so nothing was changed)` });
  }
  // a file this plan changed back to what is on disk (the `dev` wrapper the first plan wrote and the bundler plugin took out) is not a write
  for (const [rel, text] of [...files]) if (text === read(cwd, rel)) files.delete(rel);
  return { items, files };
}

// ---- Jest ----
const ident = /^[A-Za-z_$][\w$]*$/;
/** The quote a script file uses for its strings: the first string literal's, else double. */
const quoteOf = (text: string): string => /(["'])(?:(?!\1)[^\\\n])*\1/.exec(text)?.[1] ?? '"';
const literal = (q: string) => (s: string): string => `${q}${s.replace(/\\/g, "\\\\").split(q).join(`\\${q}`)}${q}`;
/** Does the mapper key (a regular expression) capture this module name? Jest takes the first key that does. */
const captures = (key: string, name: string): boolean => {
  try {
    return new RegExp(key).test(name);
  } catch {
    return false;
  }
};
const P_CSS = "@refract-theme/theme.css";
const P_ROOT = "@refract-theme";
const P_DEEP = "@refract-theme/components/button";

/** Inserts members before the member at index `k` of an object (`box`), on their own lines when the object spans lines; after the last member when `k` is past it; as the only members of an empty one. */
function insertAt(t: string, box: Box, k: number, members: readonly [string, string][], style: Style): string {
  const eol = eolOf(t);
  const line = ([key, v]: [string, string]): string => `${style.key(key)}: ${style.str(v)}`;
  if (k >= box.starts.length) return insertMember(t, box, (ind) => members.map(line).join(ind === null ? ", " : `,\n${ind}`), style.unit);
  const at = box.starts[k]!;
  if (!t.slice(box.open, box.starts[0]!).includes("\n")) return `${t.slice(0, at)}${members.map(line).join(", ")}, ${t.slice(at)}`;
  const indent = lineIndent(t, at);
  return `${t.slice(0, at)}${members.map(line).join(`,${eol}${indent}`)},${eol}${indent}${t.slice(at)}`;
}

/** The object a Jest script config exports, when it is a plain one (see the rules above); undefined for a function or another shape. */
function jestObject(ts: Ts, sf: SourceFile): Obj | undefined {
  const unwrap = (e: import("typescript").Expression): import("typescript").Expression => {
    for (;;) {
      if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e)) e = e.expression;
      else if ("isSatisfiesExpression" in ts && (ts as unknown as { isSatisfiesExpression(n: unknown): boolean }).isSatisfiesExpression(e)) e = (e as unknown as { expression: import("typescript").Expression }).expression;
      else return e;
    }
  };
  const resolveObj = (e0: import("typescript").Expression, depth: number): Obj | undefined => {
    const e = unwrap(e0);
    if (ts.isObjectLiteralExpression(e)) return e;
    if (depth > 4) return undefined;
    if (ts.isCallExpression(e) && e.arguments.length === 1) return resolveObj(e.arguments[0]!, depth + 1);
    if (ts.isIdentifier(e)) {
      for (const st of sf.statements) {
        if (!ts.isVariableStatement(st)) continue;
        for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name) && d.name.text === e.text && d.initializer !== undefined) return resolveObj(d.initializer, depth + 1);
      }
    }
    return undefined;
  };
  for (const st of sf.statements) {
    if (ts.isExportAssignment(st)) return resolveObj(st.expression, 0);
    if (ts.isExpressionStatement(st) && ts.isBinaryExpression(st.expression) && st.expression.operatorToken.kind === ts.SyntaxKind.EqualsToken && st.expression.left.getText(sf) === "module.exports") return resolveObj(st.expression.right, 0);
  }
  return undefined;
}

interface Mapper {
  /** The keys of the mapper in order, with their string values (undefined for a value that is not a string). */
  existing: [string, string | undefined][];
  /** The new text with each group of members inserted before the key at its index (past the last: appended); or the whole `moduleNameMapper` member added when there is none. */
  apply: (edits: { at: number; members: [string, string][] }[]) => string | undefined;
}

function wireJest(ts: Ts | undefined, i: WireInput, cur: (rel: string) => string | undefined, files: Map<string, string>, items: WireItem[]): void {
  const { cwd } = i;
  const out = i.outDir ?? "refract";
  const file = firstFile(cwd, JEST_FILES);
  let target: string;
  let mapper: Mapper | undefined;
  let why = "";
  if (file === undefined) {
    const text = cur("package.json");
    const root = text === undefined ? undefined : jsonRoot(text);
    const prop = root === undefined ? undefined : jprop(root, "jest");
    if (prop === undefined) {
      // Jest is a dependency and has no config: the lines are printed
      if (!["dependencies", "devDependencies"].some((k) => typeof i.pkg[k] === "object" && i.pkg[k] !== null && "jest" in (i.pkg[k] as object))) return;
      target = "jest.config.js";
      why = "no Jest config found";
    } else {
      target = "package.json";
      if (prop.value.kind !== "obj") why = "its jest key is not an object";
      else if (jprop(prop.value, "projects") !== undefined) why = "it sets projects: each project has its own mapper";
      else if (jprop(prop.value, "rootDir") !== undefined) why = "it sets rootDir, which <rootDir> below would follow";
      else mapper = jsonMapper(text!, prop.value);
    }
  } else if (file.endsWith(".json")) {
    target = file;
    const text = cur(file)!;
    const root = jsonRoot(text);
    if (root === undefined) why = "it is not a JSON object";
    else if (jprop(root, "projects") !== undefined) why = "it sets projects: each project has its own mapper";
    else if (jprop(root, "rootDir") !== undefined) why = "it sets rootDir, which <rootDir> below would follow";
    else mapper = jsonMapper(text, root);
  } else {
    target = file;
    const text = cur(file)!;
    if (ts === undefined) why = "TypeScript could not be loaded";
    else {
      const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
      const obj = jestObject(ts, sf);
      if (obj === undefined) why = "the config is a function or another shape than an object";
      else if (findProp(ts, obj, "projects") !== undefined) why = "it sets projects: each project has its own mapper";
      else if (findProp(ts, obj, "rootDir") !== undefined) why = "it sets rootDir, which <rootDir> below would follow";
      else {
        const q = quoteOf(text);
        const style: Style = { key: (k) => (ident.test(k) ? k : literal(q)(k)), str: literal(q), trailing: /,\s*\n\s*[}\]]/.test(text), unit: indentUnit(text) };
        const prop = findProp(ts, obj, "moduleNameMapper");
        if (prop === undefined) {
          mapper = {
            existing: [],
            apply: (edits) => insertMember(text, boxOf(sf, obj), (ind) => `moduleNameMapper: ${render(Object.fromEntries(edits.flatMap((e) => e.members)), ind, style)}`, style.unit),
          };
        } else if (ts.isObjectLiteralExpression(prop.initializer)) {
          const inner = prop.initializer;
          mapper = {
            existing: inner.properties.flatMap((p): [string, string | undefined][] => {
              if (!ts.isPropertyAssignment(p)) return [];
              const k = nameOf(p);
              return k === undefined ? [] : [[k, ts.isStringLiteralLike(p.initializer) ? p.initializer.text : undefined]];
            }),
            apply: (edits) => [...edits].sort((a, b) => b.at - a.at).reduce<string>((acc, e) => insertAt(acc, boxOf(sf, inner), e.at, e.members, style), text),
          };
        } else why = "moduleNameMapper is not an object written in place";
      }
    }
  }
  const stub = `<rootDir>/${STUB}`;
  const stubOnDisk = existsSync(join(cwd, STUB)) || files.has(STUB);
  const lines = (m: [string, string][]): string[] => m.map(([k, v]) => `${quote(k)}: ${quote(v)}`);
  const stubItem = (): WireItem => ({ kind: "edit", path: STUB, what: "a stub for .css and .scss imports in Jest (outside the gitignored output folder)", lines: [STUB_TEXT.trim()], created: true });
  const aliases = (existing: [string, string | undefined][]): [string, string][] => {
    const m: [string, string][] = [];
    if (!existing.some(([k]) => k === "^@refract-theme$")) m.push(["^@refract-theme$", `<rootDir>/${out}/index`]);
    if (!existing.some(([k]) => k === "^@refract-theme/(.*)$")) m.push(["^@refract-theme/(.*)$", `<rootDir>/${out}/$1`]);
    return m;
  };
  if (mapper === undefined) {
    const members: [string, string][] = [[STYLE_KEY, stub], ...aliases([])];
    items.push({ kind: "not-yet", what: `${target}: add to Jest's moduleNameMapper, in this order and before any key that captures them: ${lines(members).join(", ")} (${why}; init does not edit it)` });
    if (!stubOnDisk) {
      files.set(STUB, STUB_TEXT);
      items.push(stubItem());
    }
    return;
  }
  // Jest takes the first key that matches: the style key goes before the alias keys (the entry's `@refract-theme/theme.css` must hit the stub, not the real file), and both before any key that would capture their names
  const keys = mapper.existing.map(([k]) => k);
  const firstCapturing = (names: string[]): number => {
    const n = keys.findIndex((k) => names.some((s) => captures(k, s)));
    return n < 0 ? 0 : n;
  };
  const cssAt = keys.findIndex((k) => k.includes("css") && captures(k, "a.css"));
  const themeCssAt = keys.findIndex((k) => captures(k, P_CSS));
  const covered = cssAt >= 0 && themeCssAt === cssAt;
  const styleAt = firstCapturing(["a.css", "a.module.css", P_CSS]);
  const aliasAt = Math.max(firstCapturing([P_ROOT, P_DEEP]), covered ? cssAt + 1 : styleAt);
  const addAliases = aliases(mapper.existing);
  const edits: { at: number; members: [string, string][] }[] = [];
  const members: [string, string][] = [];
  if (!covered) members.push([STYLE_KEY, stub]);
  if (!covered && aliasAt === styleAt) edits.push({ at: styleAt, members: [[STYLE_KEY, stub], ...addAliases] });
  else {
    if (!covered) edits.push({ at: styleAt, members: [[STYLE_KEY, stub]] });
    if (addAliases.length > 0) edits.push({ at: aliasAt, members: addAliases });
  }
  const all = edits.flatMap((e) => e.members);
  if (covered) items.push({ kind: "keep", path: target, reason: `style imports already map to ${mapper.existing[cssAt]![1] ?? "a mock"} (${keys[cssAt]}): reused, no stub` });
  if (all.length === 0) items.push({ kind: "keep", path: target, reason: `moduleNameMapper has the ${ALIAS} alias` });
  else {
    const next = mapper.apply(edits);
    if (next === undefined) items.push({ kind: "not-yet", what: `${target}: add to moduleNameMapper, in this order and before any key that captures them: ${lines(all).join(", ")}` });
    else {
      files.set(target, next);
      items.push({ kind: "edit", path: target, what: `moduleNameMapper: ${all.some(([k]) => k === STYLE_KEY) ? "a stub for .css and .scss, then " : ""}the ${ALIAS} alias (before any key that captures them)`, lines: lines(all) });
    }
  }
  const usesOurs = !covered || mapper.existing.some(([, v]) => v === stub);
  if (usesOurs && !stubOnDisk) {
    files.set(STUB, STUB_TEXT);
    items.push(stubItem());
  } else if (usesOurs) items.push({ kind: "keep", path: STUB, reason: "exists: kept" });
}
function jsonMapper(text: string, obj: JObj): Mapper | undefined {
  const style = jsonStyle(text);
  const prop = jprop(obj, "moduleNameMapper");
  if (prop === undefined) return { existing: [], apply: (edits) => insertMember(text, jbox(obj), (ind) => `"moduleNameMapper": ${render(Object.fromEntries(edits.flatMap((e) => e.members)), ind, style)}`, style.unit) };
  if (prop.value.kind !== "obj") return undefined;
  const inner = prop.value;
  return {
    existing: inner.props.map((p): [string, string | undefined] => [p.key, p.value.kind === "str" ? p.value.value : undefined]),
    apply: (edits) => [...edits].sort((a, b) => b.at - a.at).reduce<string>((acc, e) => insertAt(acc, jbox(inner), e.at, e.members, style), text),
  };
}

// ---- link: true ----
/** What the build writes for this app, from the config as the build resolves it: the output folder the alias and Jest point at, and under `link` the linked package. `undefined` fields when there is no config or it does not resolve (the defaults apply). */
export async function outInfo(cwd: string, pkg: Record<string, unknown>): Promise<{ outDir?: string; link?: { name: string; dir: string }; published?: { name: string; dir: string } }> {
  if (!CONFIG_FILES.some((f) => existsSync(join(cwd, f)))) return {};
  const cfg = (await loadConfig(cwd)).config;
  if (cfg === undefined) return {};
  const pkgName = typeof pkg["name"] === "string" ? pkg["name"] : undefined;
  const options = { dir: cwd, packageJson: pkgName !== undefined ? { name: pkgName } : {}, defaultTheme: "./theme.ts" };
  const first = resolveConfig(cfg, options);
  const resolved = first.config !== undefined ? first : resolveConfig({ ...cfg, prefix: first.prefixSuggestion ?? "rf" }, options);
  const theme = resolved.config?.themes.find((x) => x.kind === "unscoped");
  if (theme === undefined) return {};
  const clean = (p: string): string => posix(p).replace(/^\.\//, "").replace(/\/+$/, "");
  if (theme.linked && theme.packageDir !== undefined && theme.alias !== undefined) return { outDir: clean(theme.packageDir), link: { name: theme.alias, dir: clean(theme.packageDir) } };
  const published = theme.package !== undefined && theme.packageDir !== undefined ? { name: theme.package, dir: clean(theme.packageDir) } : undefined;
  return theme.out !== undefined ? { outDir: clean(theme.out), ...(published !== undefined && { published }) } : {};
}

/** The link of `link: true` alone, for a workspace package that depends on the theme package (a library the apps import in place): only the linked devDependency and its install line. */
export function planLinkOnly(i: WireInput): WirePlan {
  const files = new Map<string, string>();
  const items: WireItem[] = [];
  // only the devDependency is added or replaced: a peer written `"*"` (the form a shared library publishes) and the other sections stay as they are
  const dev = i.pkg["devDependencies"];
  wireLink({ ...i, pkg: { ...(dev !== undefined && { devDependencies: dev }) } }, (rel) => files.get(rel) ?? read(i.cwd, rel), files, items);
  return { items: items.filter((x) => !(x.kind === "not-yet" && /^(Next|Vite|Jest|Storybook|Metro)/.test(x.what))), files };
}

/** The Bun a project uses: `packageManager` of its package.json or of the workspace root (`bun@1.5.2`), else `bun --version` when Bun is on the PATH. A test replaces `read`. */
export const bunVersion = {
  read: (i: Pick<WireInput, "cwd" | "pkg" | "root">): string | undefined => {
    const named = (pkg: unknown): string | undefined => (typeof pkg === "object" && pkg !== null && typeof (pkg as Record<string, unknown>)["packageManager"] === "string" ? /^bun@(\d+\.\d+\.\d+)/.exec((pkg as Record<string, string>)["packageManager"]!)?.[1] : undefined);
    const own = named(i.pkg);
    if (own !== undefined) return own;
    if (i.root !== undefined) {
      try {
        const v = named(JSON.parse(read(i.root, "package.json") ?? "null"));
        if (v !== undefined) return v;
      } catch {
        /* no readable root package.json */
      }
    }
    try {
      const r = spawnSync("bun", ["--version"], { cwd: i.cwd, encoding: "utf8", timeout: 5000 });
      return r.status === 0 ? /^(\d+\.\d+\.\d+)/.exec(r.stdout.trim())?.[1] : undefined;
    } catch {
      return undefined;
    }
  },
};
/** Bun links a `link:<path>` folder from 1.5 on; older Bun refuses it ("not linked") and installs `file:` as a copy. */
const bunLinks = (i: Pick<WireInput, "cwd" | "pkg" | "root">): boolean => {
  const v = bunVersion.read(i);
  if (v === undefined) return false;
  const [maj, min] = v.split(".").map(Number) as [number, number];
  return maj > 1 || (maj === 1 && min >= 5);
};

/** `pnpm deploy` copies what the app would publish, and the gitignored output is not in it: when the app has a `files` list, its output folder is added to it. Without a list nothing is created (a list would drop every other file from the deploy); when `first` (the app is wired now) a line recommends an `.npmignore` or pnpm's `deployAllFiles`. */
export function planDeployFiles(i: Pick<WireInput, "cwd" | "pkg">, out: string, base: Map<string, string>, first = false): WirePlan {
  const files = new Map<string, string>();
  const items: WireItem[] = [];
  const text = base.get("package.json") ?? read(i.cwd, "package.json");
  const root = text === undefined ? undefined : jsonRoot(text);
  const list = root === undefined ? undefined : jprop(root, "files");
  const same = (e: string): boolean => {
    const n = e.replace(/^\.?\//, "").replace(/(\/\*\*)?(\/\*)?\/*$/, "");
    return n === out || out.startsWith(`${n}/`);
  };
  if (text === undefined || root === undefined) return { items, files };
  if (list === undefined) {
    if (first && !existsSync(join(i.cwd, ".npmignore"))) items.push({ kind: "not-yet", what: `\`pnpm deploy\` leaves out ${out}/ while it is gitignored: if the app reads it at run time instead of bundling it, add a \`.npmignore\` to the app (even an empty one: it replaces .gitignore when packing, so ${out}/ is kept) or set pnpm's \`deployAllFiles\`; do not add a \`files\` list for it, which would drop every file it does not name` });
    return { items, files };
  }
  if (list.value.kind !== "arr") {
    items.push({ kind: "not-yet", what: `package.json: files is not a list: add ${quote(out)} to it so \`pnpm deploy\` keeps the gitignored output` });
    return { items, files };
  }
  if (list.value.items.some((x) => x.kind === "str" && same(x.value))) {
    items.push({ kind: "keep", path: "package.json", reason: `files lists ${out}` });
    return { items, files };
  }
  const next = insertMember(text, jbox(list.value), () => quote(out), jsonStyle(text).unit);
  files.set("package.json", next);
  items.push({ kind: "edit", path: "package.json", what: `files: the output folder, which \`pnpm deploy\` drops while it is gitignored`, lines: [quote(out)] });
  return { items, files };
}

function wireLink(i: WireInput, cur: (rel: string) => string | undefined, files: Map<string, string>, items: WireItem[]): void {
  const { cwd } = i;
  if (i.link === undefined) return;
  const { name, dir } = i.link;
  // Bun 1.5+ links a `link:` folder, like pnpm and Yarn; older Bun installs `file:` as a copy (a rebuild is not seen) and refuses `link:`; npm keeps `file:`
  const oldBun = i.manager === "bun" && !bunLinks(i);
  const verb = i.manager === "npm" || oldBun ? "file" : "link";
  const spec = `${verb}:${dir}`;
  const pkgText = cur("package.json")!;
  const sections = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
  const specOf = (k: string): unknown => (typeof i.pkg[k] === "object" && i.pkg[k] !== null ? (i.pkg[k] as Record<string, unknown>)[name] : undefined);
  const listed = sections.some((k) => typeof i.pkg[k] === "object" && i.pkg[k] !== null && name in (i.pkg[k] as object));
  const present = sections.map((k) => ({ k, v: specOf(k) })).filter((x) => x.v !== undefined);
  const isLink = (v: unknown): boolean => typeof v === "string" && (v.startsWith("file:") || v.startsWith("link:"));
  const stale = listed && !present.every((x) => isLink(x.v));
  if (listed && !stale) items.push({ kind: "keep", path: "package.json", reason: `dependency ${name} present` });
  else if (stale) {
    // a range (`^0.2.0`, from installing the published stub) resolves to the stub, which throws on import: replace it with the link
    const root = jsonRoot(pkgText);
    let next = pkgText;
    const spots: { start: number; end: number }[] = [];
    for (const { k, v } of present) {
      if (isLink(v)) continue;
      const sec = root === undefined ? undefined : jprop(root, k);
      const p = sec !== undefined && sec.value.kind === "obj" ? jprop(sec.value, name) : undefined;
      if (p !== undefined && p.value.kind === "str") spots.push({ start: p.value.start, end: p.value.end });
    }
    if (spots.length === 0 || spots.length !== present.filter((x) => !isLink(x.v)).length) items.push({ kind: "not-yet", what: `package.json: set ${quote(name)} to ${quote(spec)} (it holds a version range, which installs the stub that throws; link: the build writes the package at ${dir})` });
    else {
      for (const sp of spots.sort((a, b) => b.start - a.start)) next = next.slice(0, sp.start) + quote(spec) + next.slice(sp.end);
      files.set("package.json", next);
      items.push({ kind: "edit", path: "package.json", what: `${name} replaces the stub's version range with the link (link: the build writes the package at ${dir})`, lines: [`${quote(name)}: ${quote(spec)}`] });
      items.push({ kind: "not-yet", what: `run \`${i.manager} install\` once ${dir} is built (the first build writes it; \`${verb}:\` to a folder that does not exist yet fails an install), so ${name} resolves${oldBun ? `; Bun before 1.5 copies a \`file:\` folder, so run \`bun install\` again after a build that changes it` : ""}` });
    }
  } else {
    const next = ensureIn(pkgText, ["devDependencies"], name, spec, jsonStyle(pkgText));
    if (next === undefined) items.push({ kind: "not-yet", what: `package.json: add ${quote(name)}: ${quote(spec)} to devDependencies (link: the build writes the package at ${dir})` });
    else {
      files.set("package.json", next);
      items.push({ kind: "edit", path: "package.json", what: `devDependencies: the linked package (link: the build writes it at ${dir})`, lines: [`${quote(name)}: ${quote(spec)}`] });
      items.push({ kind: "not-yet", what: `run \`${i.manager} install\` once ${dir} is built (the first build writes it; \`${verb}:\` to a folder that does not exist yet fails an install), so ${name} resolves${oldBun ? `; Bun before 1.5 copies a \`file:\` folder, so run \`bun install\` again after a build that changes it` : ""}` });
    }
  }
  // the helper lines, for the bundlers found: printed, never written
  const all = new Set(["dependencies", "devDependencies", "optionalDependencies"].flatMap((k) => (typeof i.pkg[k] === "object" && i.pkg[k] !== null ? Object.keys(i.pkg[k] as object) : [])));
  const later = "(the helper arrives in a later release; the peers of the linked package resolve from its real folder, outside this app)";
  if (all.has("next") && !oldNext(nextVersionOf(cwd, i.pkg))) items.push({ kind: "not-yet", what: `Next (next.config): wrap the config as withRefract(nextConfig) from ${NEXT_PLUGIN} (the peers of the linked package resolve from its real folder, outside this app: the plugin aliases them)` });
  if (all.has("vite") || firstFile(cwd, ["vite.config.ts", "vite.config.mts", "vite.config.js", "vite.config.mjs"]) !== undefined) items.push({ kind: "not-yet", what: `Vite (vite.config): add refract() from ${VITE_PLUGIN} to plugins (the peers of the linked package resolve from its real folder, outside this app: the plugin dedupes them)` });
  if (existsSync(join(cwd, ".storybook")) || [...all].some((d) => d === "storybook" || d.startsWith("@storybook/"))) items.push({ kind: "not-yet", what: `Storybook (.storybook/main): add refract() from ${VITE_PLUGIN} in viteFinal's plugins (the peers of the linked package resolve from its real folder, outside this app: the plugin dedupes them)` });
  if (firstFile(cwd, JEST_FILES) !== undefined || all.has("jest") || typeof i.pkg["jest"] === "object") items.push({ kind: "not-yet", what: `Jest: add moduleDirectories: ["node_modules", "<rootDir>/node_modules"] to the config ${later}` });
  if (firstFile(cwd, ["metro.config.js", "metro.config.cjs", "metro.config.mjs", "metro.config.ts"]) !== undefined || all.has("react-native") || all.has("expo")) items.push({ kind: "not-yet", what: `Metro (metro.config): export withRefract(getDefaultConfig(__dirname)) from ${ADAPTER}/metro ${later}` });
}

// ---- unlayered element rules ----
const SKIP_DIRS = new Set(["node_modules", "refract"]);
const byCodePoint = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
function stylesheetsUnder(root: string, rel: string, out: string[]): void {
  let dirents;
  try {
    dirents = readdirSync(join(root, rel), { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of dirents) {
    if (e.name.startsWith(".") || SKIP_DIRS.has(e.name)) continue;
    const p = `${rel}/${e.name}`;
    if (e.isDirectory()) stylesheetsUnder(root, p, out);
    else if (/\.s?css$/.test(e.name)) out.push(p);
  }
}
/** The app's own stylesheets, by code point: the relative `.css` and `.scss` imports of the entry, and every one under `src`, `app` and `styles`; not `node_modules`, not the output folder. */
function appStylesheets(i: WireInput): string[] {
  const { cwd } = i;
  const skip = new Set([...SKIP_DIRS, ...(i.outDir !== undefined ? [i.outDir.split("/")[0]!] : [])]);
  const found = new Set<string>();
  const entry = entries(i.framework, i.router);
  const file = entry === undefined ? undefined : firstFile(cwd, entry);
  if (file !== undefined) {
    const text = read(cwd, file) ?? "";
    for (const m of text.matchAll(/import\s+(?:[^"']*\sfrom\s+)?["'](\.[^"']*\.s?css)["']/g)) {
      const rel = posix(relative(cwd, resolve(cwd, dirname(file), m[1]!)));
      if (!rel.startsWith("..") && !rel.split("/").some((s) => skip.has(s)) && existsSync(join(cwd, rel))) found.add(rel);
    }
  }
  const under: string[] = [];
  for (const d of ["src", "app", "styles"]) stylesheetsUnder(cwd, d, under);
  for (const r of under) if (!r.split("/").some((s) => skip.has(s))) found.add(r);
  return [...found].sort(byCodePoint);
}

const AT_THROUGH = /^@(?:media|supports|container|scope|document)\b/i;
/** Selectors with `:is()`, `:where()`, `:not()` and `:has()` opened: an argument stands as its own selector when it starts a compound, else the call is dropped (`.a:is(button)` is a class rule). */
function flatten(selector: string): string {
  let s = selector;
  for (let guard = 0; guard < 20; guard++) {
    const m = /:(?:is|where|not|has|matches|-webkit-any|-moz-any)\(/.exec(s);
    if (m === null) break;
    let depth = 1;
    let end = m.index + m[0].length;
    while (end < s.length && depth > 0) {
      depth += s[end] === "(" ? 1 : s[end] === ")" ? -1 : 0;
      end++;
    }
    const inner = s.slice(m.index + m[0].length, end - 1);
    const before = s.slice(0, m.index);
    const starts = before === "" || /[\s>+~,]$/.test(before) || before === "&";
    s = `${before}${starts ? `,${inner},` : ""}${s.slice(end)}`;
  }
  return s;
}
/** Does one selector (a prelude) have a compound that reaches elements: a bare element (`button`, `a:hover`, `.card a`) or `*`, with no class, id or attribute on it? `&` of a nested rule is the parent. */
function bareElement(selector: string): boolean {
  let s = flatten(selector.replace(/\[[^\]]*\]/g, "[]"));
  for (let prev = ""; prev !== s; ) {
    prev = s;
    s = s.replace(/\([^()]*\)/g, "");
  }
  return s.split(",").some((one) =>
    one
      .trim()
      .split(/[\s>+~]+/)
      .some((c) => (/^[A-Za-z][\w-]*/.test(c) || c.startsWith("*")) && !/[.#[]/.test(c)),
  );
}
/** The rules of a stylesheet that reach elements outside any `@layer` (and `@starting-style`): the selector text and its line. Nested rules count; `scss` also reads `//` comments. */
export function unlayeredElementRules(css: string, scss = false): { selector: string; line: number }[] {
  const out: { selector: string; line: number }[] = [];
  const stack: ("layer" | "through" | "skip" | "rule")[] = [];
  let prelude = "";
  let line = 1;
  let preludeLine = 1;
  const start = (): void => {
    if (prelude.trim() === "") preludeLine = line;
  };
  for (let n = 0; n < css.length; n++) {
    const c = css[n]!;
    if (c === "/" && css[n + 1] === "*") {
      const end = css.indexOf("*/", n + 2);
      const stop = end === -1 ? css.length : end + 2;
      for (const ch of css.slice(n, stop)) if (ch === "\n") line++;
      n = stop - 1;
      continue;
    }
    if (scss && c === "/" && css[n + 1] === "/" && css[n - 1] !== ":") {
      const end = css.indexOf("\n", n);
      n = end === -1 ? css.length : end - 1;
      continue;
    }
    if (c === '"' || c === "'") {
      start();
      let m = n + 1;
      while (m < css.length && css[m] !== c && css[m] !== "\n") m += css[m] === "\\" ? 2 : 1;
      prelude += css.slice(n, m + 1);
      n = m;
      continue;
    }
    if (c === "{") {
      const p = prelude.trim().replace(/\s+/g, " ");
      const inside = stack.includes("layer") || stack.includes("skip");
      if (inside) stack.push("skip");
      else if (p.startsWith("@")) stack.push(/^@layer\b/i.test(p) ? "layer" : AT_THROUGH.test(p) ? "through" : "skip");
      else {
        if (bareElement(p)) out.push({ selector: p, line: preludeLine });
        stack.push("rule");
      }
      prelude = "";
      continue;
    }
    if (c === "}") {
      stack.pop();
      prelude = "";
      continue;
    }
    if (c === ";") {
      prelude = "";
      continue;
    }
    if (c === "\n") line++;
    if (!/\s/.test(c)) start();
    prelude += c;
  }
  return out;
}
const TAILWIND = /@tailwind\b|@import\s+(?:url\()?\s*["']tailwindcss(?:["'/])/;
/** The template stylesheets of create-vite and create-next-app, recognised by two or more of their distinctive lines. */
const TEMPLATES: { file: RegExp; name: string; marks: RegExp[] }[] = [
  { file: /(?:^|\/)src\/index\.css$/, name: "create-vite", marks: [/font-synthesis:\s*none/, /color-scheme:\s*light dark/, /#646cff/, /text-rendering:\s*optimizeLegibility/] },
  { file: /(?:^|\/)src\/App\.css$/, name: "create-vite", marks: [/#root\s*\{/, /@keyframes logo-spin/, /\.logo\.react:hover/, /\.read-the-docs/] },
  { file: /(?:^|\/)app\/globals\.css$/, name: "create-next-app", marks: [/--background:/, /--foreground:/, /prefers-color-scheme:\s*dark/, /Arial, Helvetica, sans-serif/] },
];
const templateOf = (rel: string, text: string): string | undefined => TEMPLATES.find((t) => t.file.test(rel) && t.marks.filter((m) => m.test(text)).length >= 2)?.name;
const MAX_FILES = 3;
function warnUnlayered(i: WireInput, items: WireItem[]): void {
  const sheets = appStylesheets(i);
  // a file pulled by `@import … layer(…)` is layered already
  const layered = new Set<string>();
  for (const rel of sheets) {
    for (const m of (read(i.cwd, rel) ?? "").matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s]+)["']?\s*\)?\s+layer\b/g)) layered.add(posix(relative(i.cwd, resolve(i.cwd, dirname(rel), m[1]!))));
  }
  const warns: string[] = [];
  for (const rel of sheets) {
    const text = read(i.cwd, rel);
    if (text === undefined || TAILWIND.test(text) || layered.has(rel)) continue;
    const rules = unlayeredElementRules(text, rel.endsWith(".scss"));
    if (rules.length === 0) continue;
    const first = rules.slice(0, 2).map((r) => `\`${r.selector}\` (line ${r.line})`);
    const count = `${rules.length} rule${rules.length === 1 ? "" : "s"} reaching elements outside any @layer, e.g. ${first.join(", ")}`;
    const template = templateOf(rel, text);
    warns.push(
      template !== undefined
        ? `${rel}: the untouched ${template} stylesheet: ${count}. An unlayered rule beats every layer of the theme: delete these template rules (init edits no stylesheet)`
        : `${rel}: ${count}. An unlayered rule beats every layer of the theme: wrap them in \`@layer app { … }\` and put \`@layer app, refract;\` ${i.styledOnly === true ? "at the top of the first stylesheet" : i.noCssEntry === true ? "in a partial of its own that is `@use`d before the theme (Sass takes no rule before `@use`)" : "at the top of the first stylesheet, before the theme import"}, so the theme wins over them (init edits no stylesheet)`,
    );
  }
  for (const what of warns.slice(0, MAX_FILES)) items.push({ kind: "warn", what });
  if (warns.length > MAX_FILES) items.push({ kind: "warn", what: `and ${warns.length - MAX_FILES} more stylesheet${warns.length - MAX_FILES === 1 ? "" : "s"} with unlayered rules that reach elements (the same fix)` });
}

// ---- .dockerignore ----
/** The nearest folder at or above `file` that holds a package.json. */
function packageOf(file: string): string | undefined {
  for (let d = dirname(file); ; d = dirname(d)) {
    if (existsSync(join(d, "package.json"))) return d;
    if (dirname(d) === d) return undefined;
  }
}
function warnDocker(i: WireInput, items: WireItem[]): void {
  const { cwd } = i;
  const inputs = new Set<string>();
  if (i.buildInputs === undefined) inputs.add(join(cwd, THEME_FILES.find((f) => existsSync(join(cwd, f))) ?? "theme.ts"));
  else for (const f of i.buildInputs) inputs.add(resolve(f));
  for (const f of CONFIG_FILES) if (existsSync(join(cwd, f))) inputs.add(join(cwd, f));
  if (i.writesConfig === true) inputs.add(join(cwd, "refract.config.ts"));
  const seen = new Set<string>();
  for (const file of inputs) {
    for (const h of dockerHidden(cwd, file, [])) {
      // a file of another package that the pattern hides with its folder: the whole package is the line to add (its package.json and imports go with it)
      const root = dirname(resolve(cwd, h.file));
      const pkg = packageOf(file);
      const pkgRel = pkg === undefined ? "" : posix(relative(root, pkg));
      const wholePackage = pkg !== undefined && pkgRel !== "" && !pkgRel.startsWith("..") && pkg !== resolve(cwd) && dockerHidden(cwd, pkg, []).some((x) => x.file === h.file);
      const add = wholePackage ? pkgRel : h.rel;
      const what = `${h.file}: the pattern ${JSON.stringify(h.pattern)} hides ${h.rel} from an image, and the build needs it; add the line !${add} after it (init writes no .dockerignore line)`;
      if (!seen.has(what)) items.push({ kind: "warn", what });
      seen.add(what);
    }
  }
}

// ---- the bundler plugin: Vite and a Vite Storybook (M2.8.T1.S2; ADR 0006 decision 1 "the thin plugins") ----
/** The package of the Vite bundler plugin: one package for every adapter. */
export const VITE_PLUGIN = "@refractkit/vite";
/** The range `init` installs the plugin at: its own release line (`packages/vite` releases apart from core, so core's line is not its line; a test keeps this equal to that package's version). */
export const VITE_PLUGIN_RANGE = "^0.2.0";
const VITE_CONFIG_FILES = ["vite.config.ts", "vite.config.mts", "vite.config.js", "vite.config.mjs", "vite.config.cts", "vite.config.cjs"];
const STORYBOOK_MAINS = ["main.ts", "main.mts", "main.js", "main.mjs", "main.cts", "main.cjs"].map((f) => `.storybook/${f}`);
export const configObject = jestObject;
/** The code without its comments (strings are not read: a plain scan for the import and the call). */
const uncommented = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
/**
 * Is `refract()` from the plugin package wired into `plugins`? An import of `refract` from it and a call of that import inside a `plugins` array: a comment, a string or an import nothing calls is not wired.
 * With the TypeScript compiler the file is parsed; without it the same two facts are read from the text with the comments removed.
 */
export function pluginWired(ts: Ts | undefined, file: string, text: string): boolean {
  if (ts === undefined) {
    const code = uncommented(text);
    const imp = /\bimport\s*\{([^}]*)\}\s*from\s*["']@refractkit\/vite["']/.exec(code);
    if (imp === null) return /\brequire\(\s*["']@refractkit\/vite["']\s*\)/.test(code) && /\bplugins\s*:\s*\[[^\]]*\.refract\s*\(/.test(code);
    const local = imp[1]!.split(",").map((x) => x.trim()).map((x) => /^refract(?:\s+as\s+(\w+))?$/.exec(x)).find((m) => m !== null);
    if (local === undefined || local === null) return false;
    return new RegExp(`\\bplugins\\s*:\\s*\\[[^\\]]*\\b${local[1] ?? "refract"}\\s*\\(`).test(code);
  }
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const names = new Set<string>();
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || st.moduleSpecifier.text !== VITE_PLUGIN) continue;
    const nb = st.importClause?.namedBindings;
    if (nb !== undefined && ts.isNamedImports(nb)) for (const e of nb.elements) if ((e.propertyName ?? e.name).text === "refract") names.add(e.name.text);
    if (nb !== undefined && ts.isNamespaceImport(nb)) names.add(`${nb.name.text}.refract`);
  }
  if (names.size === 0) return false;
  const called = (n: import("typescript").Node): boolean => {
    let found = false;
    const visit = (x: import("typescript").Node): void => {
      if (found) return;
      if (ts.isCallExpression(x) && names.has(x.expression.getText(sf))) found = true;
      else ts.forEachChild(x, visit);
    };
    visit(n);
    return found;
  };
  let wired = false;
  const walk = (n: import("typescript").Node): void => {
    if (wired) return;
    if (ts.isPropertyAssignment(n) && nameOf(n) === "plugins" && called(n.initializer)) wired = true;
    else ts.forEachChild(n, walk);
  };
  walk(sf);
  return wired;
}

/** Does the text already import `refract` (not renamed) from the plugin package? */
const importsRefract = (text: string): boolean => /\bimport\s*\{[^}]*\brefract\b(?!\s+as\b)[^}]*\}\s*from\s*["']@refractkit\/vite["']/.test(uncommented(text));

/** Does the project's Vite config wire the plugin? (The closing line of `init` names the `dev` script as the watch only then.) */
export const viteConfigHasPlugin = async (cwd: string): Promise<boolean> => {
  const f = firstFile(cwd, VITE_CONFIG_FILES);
  if (f === undefined) return false;
  let ts: Ts | undefined;
  try {
    ts = await loadTypescriptFrom(cwd);
  } catch {
    ts = undefined;
  }
  return pluginWired(ts, f, read(cwd, f) ?? "");
};

/** The Storybook main file of a project whose Storybook builds with Vite (`@storybook/react-vite` and its kin, or `@storybook/builder-vite`, in the dependencies or named by the main file); undefined for a webpack Storybook or none. */
export function storybookVite(cwd: string, pkg: Record<string, unknown>): string | undefined {
  const main = firstFile(cwd, STORYBOOK_MAINS);
  if (main === undefined) return undefined;
  const deps = ["dependencies", "devDependencies"].flatMap((k) => (typeof pkg[k] === "object" && pkg[k] !== null ? Object.keys(pkg[k] as object) : []));
  const named = deps.some((d) => /^@storybook\/(?:[\w-]+-vite|builder-vite)$/.test(d)) || /["']@storybook\/(?:[\w-]+-vite|builder-vite)["']/.test(read(cwd, main) ?? "");
  return named ? main : undefined;
}
/** Does the project need `@refractkit/vite`: a Vite app, or a Storybook that builds with Vite? */
export const needsVitePlugin = (cwd: string, pkg: Record<string, unknown>, framework: string | undefined): boolean => framework === "vite" || storybookVite(cwd, pkg) !== undefined;

/** Inserts an import line after the last import (found by the parser; before the first statement when there is none). */
function importAfterLast(ts: Ts | undefined, file: string, text: string, line: string): string {
  if (ts === undefined) return insertFirstImport(text, line);
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const imports = sf.statements.filter(ts.isImportDeclaration);
  if (imports.length === 0) return insertFirstImport(text, line);
  const at = imports[imports.length - 1]!.end;
  const nl = text.indexOf("\n", at);
  const rest = text.slice(at, nl === -1 ? text.length : nl).replace(/\r$/, "");
  const lineEnd = /^[ \t]*(\/\/.*)?$/.test(rest) ? at + rest.length : at;
  return `${text.slice(0, lineEnd)}${eolOf(text)}${line}${text.slice(lineEnd)}`;
}

function wireVitePlugin(ts: Ts | undefined, i: WireInput, cur: (rel: string) => string | undefined, files: Map<string, string>, items: WireItem[], all: WireItem[]): void {
  const { cwd } = i;
  const handled: string[] = [];
  const edit = (file: string, text: string, what: string, lines: string[]): void => {
    files.set(file, text);
    items.push({ kind: "edit", path: file, what, lines });
  };
  let viteWired = false;
  const failure = (file: string, line: string, why: string): void => void items.push({ kind: "not-yet", what: `${file}: add \`${line}\` (${why}; \`import { refract } from "${VITE_PLUGIN}"\`)` });

  if (i.framework === "vite") {
    const file = firstFile(cwd, VITE_CONFIG_FILES);
    if (file === undefined) items.push({ kind: "not-yet", what: `Vite: no vite.config found: add \`plugins: [refract()]\` (import { refract } from "${VITE_PLUGIN}") to it` });
    else {
      handled.push("Vite (vite.config)");
      const text = cur(file)!;
      const line = "plugins: [refract()]";
      const st = scriptStyle(text);
      const imp = `import { refract } from ${st.str(VITE_PLUGIN)}${st.semi}`;
      // an import nothing calls is already there: it is used, not added again
      const has = importsRefract(text);
      if (pluginWired(ts, file, text)) {
        items.push({ kind: "keep", path: file, reason: `${VITE_PLUGIN} present` });
        viteWired = true;
      } else if (/\.cts$|\.cjs$/.test(file)) failure(file, line, "a CommonJS config");
      else if (ts === undefined) {
        // No compiler API: the stock `defineConfig({ … })` shape is edited as text, any other config is a line to add.
        const open = /\bexport\s+default\s+defineConfig\(\s*\{/.exec(text);
        const why = "TypeScript could not be loaded, and the config is not the stock `defineConfig({ … })` shape";
        if (open === null || text.indexOf("defineConfig(", open.index + open[0].length) !== -1) failure(file, line, why);
        else {
          const list = /\bplugins\s*:\s*\[/.exec(text);
          if (list === null) {
            const member = `${line},`;
            const withPlugin = `${text.slice(0, open.index + open[0].length)}${eolOf(text)}${st.unit}${member}${text.slice(open.index + open[0].length)}`;
            edit(file, (has ? withPlugin : insertFirstImport(withPlugin, imp)), "plugins: refract() (the build and the watch run inside the dev server)", has ? [member] : [imp, member]);
            viteWired = true;
          } else {
            // an array on the stock config: the closing bracket is found by counting brackets (strings and comments are not read, so anything odd is a printed line)
            let depth = 0;
            let end = -1;
            for (let k = list.index + list[0].length - 1; k < text.length; k++) {
              const ch = text[k];
              if (ch === "[") depth++;
              else if (ch === "]" && --depth === 0) {
                end = k;
                break;
              } else if (ch === '"' || ch === "'" || ch === "`" || ch === "/") break;
            }
            if (end === -1) failure(file, "refract()", why);
            else {
              const inner = text.slice(list.index + list[0].length, end);
              const withPlugin = `${text.slice(0, end)}${inner.trim() === "" ? "" : inner.includes("\n") ? "" : ", "}refract()${text.slice(end)}`;
              if (inner.includes("\n") && inner.trim() !== "") failure(file, "refract()", why);
              else {
                edit(file, (has ? withPlugin : insertFirstImport(withPlugin, imp)), "plugins: refract() (the build and the watch run inside the dev server)", has ? ["refract()"] : [imp, "refract()"]);
                viteWired = true;
              }
            }
          }
        }
      } else {
        const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
        const obj = configObject(ts, sf);
        if (obj === undefined) failure(file, line, "the config is not a plain object");
        else {
          const p = findProp(ts, obj, "plugins");
          if (p === undefined) edit(file, (has ? insertMember(text, boxOf(sf, obj), () => line, st.unit) : importAfterLast(ts, file, insertMember(text, boxOf(sf, obj), () => line, st.unit), imp)), "plugins: refract() (the build and the watch run inside the dev server)", has ? [line] : [imp, line]);
          else if (ts.isArrayLiteralExpression(p.initializer)) edit(file, (has ? insertMember(text, boxOf(sf, p.initializer), () => "refract()", st.unit) : importAfterLast(ts, file, insertMember(text, boxOf(sf, p.initializer), () => "refract()", st.unit), imp)), "plugins: refract() (the build and the watch run inside the dev server)", has ? ["refract()"] : [imp, "refract()"]);
          if (p === undefined || ts.isArrayLiteralExpression(p.initializer)) viteWired = true;
          else failure(file, "refract()", "plugins is not an array in the config");
        }
      }
    }
    // the plugin runs the build and the watch: the dev script is not wrapped (where the plugin is not wired, the wrapper stays)
    const pkgText = cur("package.json");
    const wrapped = pkgText === undefined || !viteWired ? null : /("dev"\s*:\s*")refract dev -- (vite(?![\w-])[^"]*")/.exec(pkgText);
    if (pkgText !== undefined && wrapped !== null) {
      const next = pkgText.replace(/("dev"\s*:\s*")refract dev -- (vite(?![\w-])[^"]*")/, "$1$2");
      files.set("package.json", next);
      const was = /("dev"\s*:\s*")refract dev -- (vite(?![\w-])[^"]*)"/.exec(pkgText)![2]!;
      const n = all.findIndex((x) => x.kind === "edit" && x.path === "package.json" && x.what === "script dev");
      // planWiring's own edit of `dev` (the wrapper) is replaced in place by a note; a wrapper an earlier init wrote is unwrapped with an edit line
      if (n !== -1) all[n] = { kind: "keep", path: "package.json", reason: `script dev stays \`${was}\`: ${VITE_PLUGIN} runs the watch` };
      else items.push({ kind: "edit", path: "package.json", what: "script dev", lines: [`"dev": "refract dev -- ${was}" -> "${was}" (${VITE_PLUGIN} runs the watch)`] });
    }
  }

  const main = storybookVite(cwd, i.pkg);
  if (main !== undefined) {
    handled.push("Storybook (.storybook/main)");
    const text = cur(main)!;
    const line = "viteFinal: async (config) => ({ ...config, plugins: [...(config.plugins ?? []), refract()] })";
    const st = scriptStyle(text);
    const imp = `import { refract } from ${st.str(VITE_PLUGIN)}${st.semi}`;
    // the Storybook's Vite builder loads the app's vite.config: with the plugin wired there, a second one in viteFinal would run the build and the watch twice (the plugin no-ops the second, but init does not add it)
    const appConfig = firstFile(cwd, VITE_CONFIG_FILES);
    if (pluginWired(ts, main, text)) items.push({ kind: "keep", path: main, reason: `${VITE_PLUGIN} present` });
    else if (viteWired || (appConfig !== undefined && pluginWired(ts, appConfig, cur(appConfig) ?? ""))) items.push({ kind: "keep", path: main, reason: `the Storybook's Vite builder reads ${appConfig}, which has ${VITE_PLUGIN}: viteFinal gets none` });
    else if (/\.cts$|\.cjs$/.test(main)) failure(main, "refract()", "a CommonJS main file: add it to the plugins of viteFinal");
    else if (ts === undefined) failure(main, line, "TypeScript could not be loaded");
    else {
      const sf = ts.createSourceFile(main, text, ts.ScriptTarget.Latest, true);
      const obj = configObject(ts, sf);
      if (obj === undefined) failure(main, line, "the main file is not a plain object");
      else if (findProp(ts, obj, "viteFinal") !== undefined || obj.properties.some((m) => ts.isMethodDeclaration(m) && nameOf(m) === "viteFinal")) failure(main, "refract()", "viteFinal exists: add it to the plugins it returns");
      else edit(main, importAfterLast(ts, main, insertMember(text, boxOf(sf, obj), () => line, st.unit), imp), "viteFinal: refract() (the Storybook's Vite builder runs the build and the watch)", [imp, line]);
    }
  }
  // the link's printed helper lines for what this plan wrote are dropped
  for (const h of handled) for (let n = all.length - 1; n >= 0; n--) if (all[n]!.kind === "not-yet" && (all[n] as { what: string }).what.startsWith(h)) all.splice(n, 1);
}

// ---- the bundler plugin: Next (M2.8.T1.S3; ADR 0006 decision 1 "the thin plugins", "a `next.config` wrapper") ----
/** The package of the Next bundler plugin: one package for every adapter. */
export const NEXT_PLUGIN = "@refractkit/next";
/** The range `init` installs the Next plugin at: its own release line, like the Vite plugin's (a test keeps this equal to `packages/next`'s version line). */
export const NEXT_PLUGIN_RANGE = "^0.2.0";
/** Next's own list, in its order (it loads no `.cjs`). */
export const NEXT_CONFIG_FILES = ["next.config.js", "next.config.mjs", "next.config.ts", "next.config.mts"];

/** The export of a Next config file: `export default <expr>` or `module.exports = <expr>`. */
function nextExport(ts: Ts, sf: SourceFile): { expr: import("typescript").Expression; stmt: import("typescript").Statement; cjs: boolean } | undefined {
  for (const st of sf.statements) {
    if (ts.isExportAssignment(st) && st.isExportEquals !== true) return { expr: st.expression, stmt: st, cjs: false };
    if (ts.isExpressionStatement(st) && ts.isBinaryExpression(st.expression) && st.expression.operatorToken.kind === ts.SyntaxKind.EqualsToken && st.expression.left.getText(sf) === "module.exports") return { expr: st.expression.right, stmt: st, cjs: true };
  }
  return undefined;
}

/** `export default function …`: a shape that has an export but no expression to wrap. */
function exportsFunction(ts: Ts | undefined, file: string, text: string): boolean {
  if (ts === undefined) return /^\s*export\s+default\s+(?:async\s+)?function\b/m.test(uncommented(text));
  const has = (st: import("typescript").Statement, kind: number): boolean => ts.canHaveModifiers(st) && (ts.getModifiers(st) ?? []).some((m) => m.kind === kind);
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true).statements.some((st) => ts.isFunctionDeclaration(st) && has(st, ts.SyntaxKind.DefaultKeyword));
}

/** Where `withRefract(…)` sits: around the whole export, inside it (another wrapper is outside), or nowhere (with the call and the variable holding it, when the compiler found them). */
type NextWiring = { at: "outer" } | { at: "none" } | { at: "inside"; line?: string; variable?: string };

/**
 * Is the export of the Next config wrapped in `withRefract(…)` from the plugin package, outermost? It returns Next's function form, so a wrapper outside it gets a function it cannot spread and drops the config. An
 * import (or `require`) of it is needed and a call of that name: a comment, a string or an import nothing calls is not wired. With the TypeScript compiler the file is parsed; without it the same facts are read from
 * the text with the comments removed.
 */
export const nextPluginWired = (ts: Ts | undefined, file: string, text: string): boolean => nextWiring(ts, file, text).at === "outer";

function nextWiring(ts: Ts | undefined, file: string, text: string): NextWiring {
  const none: NextWiring = { at: "none" };
  if (ts === undefined) {
    const code = uncommented(text);
    const imp = /\bimport\s*\{([^}]*)\}\s*from\s*["']@refractkit\/next["']/.exec(code);
    const req = /\b(?:const|let|var)\s*\{([^}]*)\}\s*=\s*require\(\s*["']@refractkit\/next["']\s*\)/.exec(code);
    const list = imp?.[1] ?? req?.[1];
    if (list === undefined) return none;
    const local = list.split(",").map((x) => x.trim()).map((x) => /^withRefract(?:\s+as\s+(\w+)|\s*:\s*(\w+))?$/.exec(x)).find((m) => m !== null);
    if (local === undefined || local === null) return none;
    const call = `${local[1] ?? local[2] ?? "withRefract"}\\s*\\(`;
    if (!new RegExp(`\\b${call}`).test(code)) return none;
    const exported = `^\\s*(?:export\\s+default|module\\.exports\\s*=)\\s*`;
    if (new RegExp(`${exported}${call}`, "m").test(code)) return { at: "outer" };
    const name = new RegExp(`${exported}([A-Za-z_$][\\w$]*)\\s*;?[ \\t]*$`, "m").exec(code)?.[1];
    if (name !== undefined && new RegExp(`\\b(?:const|let|var)\\s+${name}\\b[^=;\n]*=\\s*${call}`).test(code)) return { at: "outer" };
    return { at: "inside" };
  }
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const names = new Set<string>();
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier) && st.moduleSpecifier.text === NEXT_PLUGIN) {
      const nb = st.importClause?.namedBindings;
      if (nb !== undefined && ts.isNamedImports(nb)) for (const e of nb.elements) if ((e.propertyName ?? e.name).text === "withRefract") names.add(e.name.text);
      if (nb !== undefined && ts.isNamespaceImport(nb)) names.add(`${nb.name.text}.withRefract`);
    }
    if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) {
        const init = d.initializer;
        if (init === undefined || !ts.isCallExpression(init) || init.expression.getText(sf) !== "require" || !ts.isStringLiteral(init.arguments[0] ?? init) || (init.arguments[0] as import("typescript").StringLiteral).text !== NEXT_PLUGIN) continue;
        if (ts.isObjectBindingPattern(d.name)) for (const e of d.name.elements) if (((e.propertyName ?? e.name) as import("typescript").Identifier).text === "withRefract") names.add((e.name as import("typescript").Identifier).text);
        if (ts.isIdentifier(d.name)) names.add(`${d.name.text}.withRefract`);
      }
    }
  }
  if (names.size === 0) return none;
  const target = nextExport(ts, sf);
  if (target === undefined) return none;
  type TsNode = import("typescript").Node;
  const initializerOf = (name: string): import("typescript").Expression | undefined => {
    for (const st of sf.statements) if (ts.isVariableStatement(st)) for (const d of st.declarationList.declarations) if (ts.isIdentifier(d.name) && d.name.text === name) return d.initializer;
    return undefined;
  };
  const isCall = (n: TsNode): n is import("typescript").CallExpression => ts.isCallExpression(n) && names.has(n.expression.getText(sf));
  /** The call is the export itself, through parentheses, `as`, `satisfies`, `!` and variables. */
  const outer = (n: TsNode, depth: number): boolean => {
    if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n) || ts.isSatisfiesExpression(n)) return outer(n.expression, depth);
    if (isCall(n)) return true;
    const init = ts.isIdentifier(n) && depth < 3 ? initializerOf(n.text) : undefined;
    return init !== undefined && outer(init, depth + 1);
  };
  if (outer(target.expr, 0)) return { at: "outer" };
  /** The first call inside the export, with the variable it was found in. */
  const find = (n: TsNode, depth: number, variable?: string): { call: import("typescript").CallExpression; variable?: string } | undefined => {
    if (isCall(n)) return { call: n, ...(variable !== undefined && { variable }) };
    if (ts.isIdentifier(n)) {
      const init = depth < 3 ? initializerOf(n.text) : undefined;
      return init === undefined ? undefined : find(init, depth + 1, n.text);
    }
    return ts.forEachChild(n, (x) => find(x, depth, variable));
  };
  const found = find(target.expr, 0);
  if (found === undefined) return none;
  const expr = text.slice(target.expr.getStart(sf), target.expr.end);
  const arg = found.call.arguments[0];
  // the call is written in the export: its argument takes its place; held in a variable, the export is wrapped and the inner call is dropped
  const rest = found.variable === undefined ? `${text.slice(target.expr.getStart(sf), found.call.getStart(sf))}${arg === undefined ? "{}" : arg.getText(sf)}${text.slice(found.call.end, target.expr.end)}` : expr;
  const line = `${target.cjs ? "module.exports =" : "export default"} withRefract(${rest.replace(/\s+/g, " ")})`;
  return { at: "inside", line, ...(found.variable !== undefined && { variable: found.variable }) };
}

const importsWithRefract = (text: string): boolean => /\bimport\s*\{[^}]*\bwithRefract\b(?!\s+as\b)[^}]*\}\s*from\s*["']@refractkit\/next["']/.test(uncommented(text)) || /\b(?:const|let|var)\s*\{[^}]*\bwithRefract\b(?!\s*:)[^}]*\}\s*=\s*require\(\s*["']@refractkit\/next["']\s*\)/.test(uncommented(text));

/** Does the project's Next config wrap its export in the plugin? (The closing line of `init` names the `dev` script as the watch only then.) */
export const nextConfigHasPlugin = async (cwd: string): Promise<boolean> => {
  const f = firstFile(cwd, NEXT_CONFIG_FILES);
  if (f === undefined) return false;
  let ts: Ts | undefined;
  try {
    ts = await loadTypescriptFrom(cwd);
  } catch {
    ts = undefined;
  }
  return nextPluginWired(ts, f, read(cwd, f) ?? "");
};

/** The Storybook main file of a project whose Storybook is `@storybook/nextjs` (webpack): it gets no bundler plugin. */
export function storybookNextjs(cwd: string, pkg: Record<string, unknown>): string | undefined {
  const main = firstFile(cwd, STORYBOOK_MAINS);
  if (main === undefined) return undefined;
  const deps = ["dependencies", "devDependencies"].flatMap((k) => (typeof pkg[k] === "object" && pkg[k] !== null ? Object.keys(pkg[k] as object) : []));
  return deps.includes("@storybook/nextjs") || /["']@storybook\/nextjs["']/.test(read(cwd, main) ?? "") ? main : undefined;
}

/** The plugin's peer is Next 16: below it `init` keeps the `refract dev --` wrapper. */
const NEXT_MAJOR = 16;
/** The Next an app has: the installed copy (found from the app's folder up), else the version its `package.json` declares; undefined when neither names a number. */
export function nextVersionOf(cwd: string, pkg: Record<string, unknown>): string | undefined {
  for (let dir = cwd; ; dir = dirname(dir)) {
    const text = read(dir, "node_modules/next/package.json");
    if (text !== undefined) {
      try {
        const v = (JSON.parse(text) as { version?: unknown }).version;
        if (typeof v === "string") return v;
      } catch {
        // not JSON: the declared range is read
      }
      break;
    }
    if (dirname(dir) === dir) break;
  }
  for (const k of ["dependencies", "devDependencies"]) {
    const declared = (pkg[k] as Record<string, unknown> | undefined)?.["next"];
    const m = typeof declared === "string" ? /\d+(?:\.\d+){0,2}/.exec(declared) : null;
    if (m !== null) return m[0];
  }
  return undefined;
}
const oldNext = (version: string | undefined): boolean => version !== undefined && Number(version.split(".")[0]) < NEXT_MAJOR;

/** Does the project need `@refractkit/next`: a Next app on Next 16 or later (an unknown version counts as current)? */
export const needsNextPlugin = (framework: string | undefined, cwd: string, pkg: Record<string, unknown>): boolean => framework === "next" && !oldNext(nextVersionOf(cwd, pkg));

function wireNextPlugin(ts: Ts | undefined, i: WireInput, cur: (rel: string) => string | undefined, files: Map<string, string>, items: WireItem[], all: WireItem[]): void {
  const { cwd } = i;
  const handled: string[] = [];
  let wired = false;
  const failure = (file: string, why: string): void => void items.push({ kind: "not-yet", what: `${file}: wrap the export in \`withRefract(…)\` (${why}; \`import { withRefract } from "${NEXT_PLUGIN}"\`)` });
  const version = i.framework === "next" ? nextVersionOf(cwd, i.pkg) : undefined;
  if (i.framework === "next" && oldNext(version)) {
    // no plugin below Next 16: nothing is installed or written, and `dev` stays as the first plan made it
    const wrapper = /"dev"\s*:\s*"(refract dev -- next(?![\w-])[^"]*)"/.exec(cur("package.json") ?? "")?.[1];
    items.push({ kind: "keep", path: "package.json", reason: `Next ${version} is below ${NEXT_MAJOR}: ${NEXT_PLUGIN} is not installed and next.config is not written; ${wrapper !== undefined ? `\`dev\` stays \`${wrapper}\`` : "run `refract build --watch` beside `next dev`"}` });
  } else if (i.framework === "next") {
    const file = firstFile(cwd, NEXT_CONFIG_FILES);
    if (file === undefined) {
      // a Next app may have no config at all: one is created (TypeScript where the project has a tsconfig)
      handled.push("Next (next.config)");
      const typed = cur("tsconfig.json") !== undefined;
      const name = typed ? "next.config.ts" : "next.config.mjs";
      const body = typed
        ? `import type { NextConfig } from "next";\nimport { withRefract } from "${NEXT_PLUGIN}";\n\nconst nextConfig: NextConfig = {};\n\nexport default withRefract(nextConfig);\n`
        : `import { withRefract } from "${NEXT_PLUGIN}";\n\nexport default withRefract({});\n`;
      files.set(name, body);
      items.push({ kind: "edit", path: name, what: "created: withRefract(…) (the build and the watch run inside the dev server)", lines: [`import { withRefract } from "${NEXT_PLUGIN}";`, typed ? "export default withRefract(nextConfig);" : "export default withRefract({});"], created: true });
      wired = true;
    }
    if (file !== undefined) {
      handled.push("Next (next.config)");
      const text = cur(file)!;
      const st = scriptStyle(text);
      const has = importsWithRefract(text);
      const lines = (cjs: boolean): string[] => (has ? ["export default withRefract(…)"] : [cjs ? `const { withRefract } = require(${st.str(NEXT_PLUGIN)})${st.semi}` : `import { withRefract } from ${st.str(NEXT_PLUGIN)}${st.semi}`, cjs ? "module.exports = withRefract(…)" : "export default withRefract(…)"]);
      const what = "next.config: withRefract(…) (the build and the watch run inside the dev server)";
      const wiring = nextWiring(ts, file, text);
      if (wiring.at === "outer") {
        items.push({ kind: "keep", path: file, reason: `${NEXT_PLUGIN} present` });
        wired = true;
      } else if (wiring.at === "inside") {
        // a wrapper outside `withRefract` gets a function and drops the config: the user moves it (no edit)
        const line = wiring.line ?? "export default withRefract(<the other wrappers and your config>)";
        items.push({ kind: "not-yet", what: `${file}: move \`withRefract(…)\` to the outside: \`${line}\`${wiring.variable !== undefined ? ` (and drop the call in \`${wiring.variable}\`)` : ""}` });
      } else if (exportsFunction(ts, file, text)) {
        failure(file, "the config is declared as `export default function`: give it a name and end with `export default withRefract(name)`");
      } else if (ts !== undefined) {
        const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
        const target = nextExport(ts, sf);
        if (target === undefined) failure(file, "the config has no `export default` or `module.exports =`");
        else {
          const expr = text.slice(target.expr.getStart(sf), target.expr.end);
          const wrapped = `${text.slice(0, target.expr.getStart(sf))}withRefract(${expr})${text.slice(target.expr.end)}`;
          let next: string;
          if (target.cjs) {
            const at = wrapped.lastIndexOf("\n", target.stmt.getStart(sf)) + 1;
            next = has ? wrapped : `${wrapped.slice(0, at)}const { withRefract } = require(${st.str(NEXT_PLUGIN)})${st.semi}${eolOf(text)}${wrapped.slice(at)}`;
          } else next = has ? wrapped : importAfterLast(ts, file, wrapped, `import { withRefract } from ${st.str(NEXT_PLUGIN)}${st.semi}`);
          files.set(file, next);
          items.push({ kind: "edit", path: file, what, lines: lines(target.cjs) });
          wired = true;
        }
      } else {
        // No compiler API: the stock `export default config;` / `module.exports = config;` is edited as text, any other shape is a printed line.
        const esm = /^(export\s+default\s+)(\w+)(\s*;?[ \t]*)$/m.exec(text);
        const cjs = /^(module\.exports\s*=\s*)(\w+)(\s*;?[ \t]*)$/m.exec(text);
        const m = esm ?? cjs;
        if (m === null) failure(file, "TypeScript could not be loaded, and the export is not the stock `export default config;`");
        else {
          const wrapped = `${text.slice(0, m.index)}${m[1]}withRefract(${m[2]})${m[3]}${text.slice(m.index + m[0].length)}`;
          let next: string;
          if (esm === null) next = has ? wrapped : `${wrapped.slice(0, m.index)}const { withRefract } = require(${st.str(NEXT_PLUGIN)})${st.semi}${eolOf(text)}${wrapped.slice(m.index)}`;
          else next = has ? wrapped : insertFirstImport(wrapped, `import { withRefract } from ${st.str(NEXT_PLUGIN)}${st.semi}`);
          files.set(file, next);
          items.push({ kind: "edit", path: file, what, lines: lines(esm === null) });
          wired = true;
        }
      }
    }
    // the plugin runs the build and the watch: the dev script is not wrapped (where the plugin is not wired, the wrapper stays)
    const pkgText = cur("package.json");
    const wrapRe = /("dev"\s*:\s*")refract dev -- (next(?![\w-])[^"]*")/;
    if (pkgText !== undefined && wired && wrapRe.test(pkgText)) {
      files.set("package.json", pkgText.replace(wrapRe, "$1$2"));
      const was = /("dev"\s*:\s*")refract dev -- (next(?![\w-])[^"]*)"/.exec(pkgText)![2]!;
      const n = all.findIndex((x) => x.kind === "edit" && x.path === "package.json" && x.what === "script dev");
      // planWiring's own edit of `dev` (the wrapper) is replaced in place by a note; a wrapper an earlier init wrote is unwrapped with an edit line
      if (n !== -1) all[n] = { kind: "keep", path: "package.json", reason: `script dev stays \`${was}\`: ${NEXT_PLUGIN} runs the watch` };
      else items.push({ kind: "edit", path: "package.json", what: "script dev", lines: [`"dev": "refract dev -- ${was}" -> "${was}" (${NEXT_PLUGIN} runs the watch)`] });
    }
  }
  // a Storybook on webpack (`@storybook/nextjs`) has no bundler plugin: it relies on `prebuild` and `refract build --watch`
  const main = storybookNextjs(cwd, i.pkg);
  if (main !== undefined) {
    handled.push("Storybook (.storybook/main)");
    items.push({ kind: "keep", path: main, reason: "a webpack Storybook (@storybook/nextjs) gets no bundler plugin: it relies on `prebuild` and `refract build --watch`" });
  }
  for (const h of handled) for (let n = all.length - 1; n >= 0; n--) if (all[n]!.kind === "not-yet" && (all[n] as { what: string }).what.startsWith(h)) all.splice(n, 1);
}
