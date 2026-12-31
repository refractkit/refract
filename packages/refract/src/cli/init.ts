// init: `refract init` (step 194b, M1.T8.S4b; ADR 0006 decision 1 as amended by Q1089, decision 2's theme block and "Co-located partials", decision 4's first bullet). In an app folder it detects the framework and the
// package manager, prints the change list, and then (not with `--dry-run`) installs what is missing (the core and the CSS adapter as dev dependencies), writes a tiny values-only `theme.ts` (or, with `--starter`, a theme
// that extends the starter plus the five component partials in `src/components/`), writes `refract.config.<fmt>` naming the theme and the adapters (R66; a config is optional for the build, but init always writes one), runs the first build into `./refract/`, and prints the prefix, the command
// to keep the output fresh and the lines the app still needs. The app wiring (step 197, M1.T8.S15) is planned in `wire.ts`: for a single app built to CSS the scripts (`prepare`, `prebuild`, `pretypecheck`, `theme:build`, the `dev`
// wrapper), the `@refract-theme` alias and the token types in the tsconfig, `resolve.alias` for Vite, the CSS import, the ignores and `sort-keys` are each listed with the lines they add before anything is written (`--dry-run`
// writes nothing), and a re-run finds them "present" and changes nothing. What could not be wired (an unknown entry, a config of another shape) stays a "do this yourself for now" line naming the file. Other adapters and
// headless libraries keep the old printed lines; styled-components (`--adapter styled-components`) is planned in `wire-styled.ts`: `<GlobalStyle />` at a Vite app's root, the style registry and the compiler option in a Next app. SCSS (`--adapter scss`, or a kept config listing it) is planned in `wire-sass.ts`: the Sass load path, the `@use` line in the root
// stylesheet (the theme loads once, so no `theme.css` import then), and `sass` installed when the project has no compiler. Step 198b (`wire-more.ts`, run after `planWiring` by `planApp`) adds Jest's `moduleNameMapper` and style stub, the warning about unlayered element rules in the app's stylesheets, the
// `.dockerignore` warnings (init writes no line, Q1102) and, for a config with `link: true`, the linked devDependency with the printed bundler helper lines. Monorepos (`--theme`/`--app`, step 198a, M1.T8.S5 part a) are below.
//
// The bundler plugin (M2.8.T1.S2, ADR 0006 decision 1): a Vite app, or a Storybook that builds with Vite, also gets `@refractkit/vite` as a dev dependency and `refract()` in its `plugins` (`vite.config`) or in `viteFinal` (`.storybook/main`), and its `dev` script is
// not wrapped in `refract dev --` (the plugin runs the watch); the wrapper stays for Astro, Nuxt, SvelteKit and Remix commands (wire-more.ts `planMore`). A Next app (M2.8.T1.S3) gets `@refractkit/next` and `withRefract(…)` around the export of
// `next.config.{js,mjs,ts,mts}` the same way, outermost (below Next 16 the wrapper stays and nothing Next is written); a `@storybook/nextjs` Storybook (webpack) gets no wiring and a line saying it relies on `prebuild` and `refract build --watch`.
//
// Rules decided here for monorepos (step 198a; ADR 0006 decision 1):
//  - `init --theme packages/ui` (a bare `--theme` is `packages/ui`) wires the theme package: the core and the CSS adapter as its dev dependencies, `theme.ts` (kept when a theme file exists), its own tolerant `prepare`
//    (`refract build --soft || exit 0`, wire.ts's `planThemePackage`: it writes `theme.tokens.d.ts` beside the theme, step 199; the tsconfig `include` entry is added by `init`), the ignores, the `sort-keys`
//    override. `init --app apps/web` (repeatable, or `--app=apps/web`) is step 197's single-app wiring run in the app's folder, plus a `refract.config.ts` with the theme package's prefix written in (`prefix: "acme"`: the
//    config of the theme package, else its package name, else the suggestion) and `themes: [{ theme: "<relative path>" }]` (POSIX separators). One run may name both flags and any number of apps: one plan, one change list.
//  - The theme package's config holds `adapters: []` (Q1099, ADR 0001: "the model and the messages only"), plus `prefix` when its name gives none, so its `prepare` checks the theme and prints no CSS or JS. It gets the
//    `@refract-theme` alias, its theme file and the token types in its tsconfig `include`, and `/refract/` + `*.tokens.d.ts` in the ignores (its folder holds declarations only, Q1101, step 199). An app gets the theme
//    package as a devDependency (`workspace:*` for pnpm, Yarn 2+ and Bun, `*` for npm and Yarn 1; any listed spec counts as present, Q1100) so a task runner's graph and `turbo prune` see the edge, and a printed line for
//    `turbo.json` / `nx.json` to declare `refract/**` as outputs. An app whose built theme is in another package gets no token types in its tsconfig `include` or `.gitignore` (Q320); one whose own theme file extends the
//    shared one (its config names `./theme.ts`) gets them. A kept config whose prefix differs, or whose theme does not import the theme package, gets a warning line; the config is never rewritten.
//  - Every `--theme` / `--app` folder must be a member of the workspace (its patterns in `pnpm-workspace.yaml` or `workspaces`), else exit 2 naming the file to add it to. Scripts follow the workspace root's `packageManager`,
//    `.npmrc` and Yarn files when the package's own say nothing. The theme package `--app` finds when none is named: the theme an app's config points out of its folder, or a package whose config lists no adapter, else
//    `packages/ui`, all from the workspace root; two found is exit 2 naming both. After the writes each app is built once (skipped under `--dry-run` and where the packages are not yet installed); pnpm and npm take every
//    package that needs the same list in one install command, the other managers one command per package.
//  - `--app` without `--theme` takes the theme of the app's own config (a config pointing at another folder's theme), else `packages/ui` when that has a theme file, else exit 2 naming `--theme`. An app folder or theme
//    folder without `package.json` is exit 2 naming it; a workspace root is never a package (exit 2). `init` with no flags in an app folder whose config points at another package's theme is a re-run of `--app` there:
//    the wiring is repaired, the config kept. `--starter`, `--force` and `--adapter` other than css are exit 2 with the flags (part b / later: a monorepo's `scss` included). No first build runs: each app's `prepare` and `prebuild` do it.
//  - One install command per package with the workspace's manager (`pnpm add -D --filter <name>`, `npm install -D -w <path>`, `yarn workspace <name> add -D` from the workspace root; `bun add -d` in the folder; a package
//    outside any workspace, or a nameless one under pnpm/Yarn, installs from its own folder). The installs run first, then the files are planned again and written; nothing is written when an install fails.
//
// Rules decided here:
//  - Detection reads files only and never runs the app (the one exception: a `refract.config.ts` beside an app is loaded, as `build` loads it, to find the theme it points at and the prefix it writes). Next.js (`next`; router `app` when `app/` or `src/app/` exists, else `pages`), Astro, Nuxt, SvelteKit, Remix and Angular by their dependency (named in the output: the
//    import is the user's for now), Vite (`vite` or a `vite.config.*`, unless the package has `exports` and no `index.html`: that is a library), a headless library (`exports`, or a peer dependency on a UI framework; `main`
//    alone is what `npm init -y` writes, so it is plain), else plain.
//  - The package manager is read where the project says it: in the folder (the `packageManager` field, then the lockfile, `.pnp.cjs` = Yarn PnP), else in the nearest parent that is a workspace root (`workspaces` or
//    `pnpm-workspace.yaml`) with the same rule, else `npm_config_user_agent`, else npm. The install runs in the app folder with that manager. A workspace root that is not itself an app is exit 2 naming the app folders.
//  - The packages are this repo's own names at this core's version (`^<version>`): the core, the CSS adapter (or the one `--adapter` names) and, with `--starter`, the starter. A package is "present" when a dependency list
//    names it at a satisfying version and `node_modules` (this folder or a parent; Yarn PnP has none, so the list alone) holds a satisfying copy; else it is installed. The install goes through `MainOptions.init.run`
//    (tests never install); the real one spawns without a shell and sends the child's stdout to stderr, so `--json` keeps stdout for the envelope. A failure is exit 1 naming the command; nothing is written after it.
//  - An existing theme file is kept (Q1089): a re-run installs what is missing, builds and prints the next steps, so a fresh clone or a run that stopped halfway is repaired by running `init` again. Everything present and
//    built is "nothing to do", exit 0. `--force` replaces `theme.ts` after saving `theme.ts.bak` (`.bak2` …), never a config; another theme file next to it is exit 2 (two theme files fail the build).
//  - R66-R68: a config is always written (`refract.config.ts|js|json`, `--config-format`; `themes`, `adapters` by name, and `prefix` when the package name gives none: `resolveConfig`'s `prefixSuggestion`); an existing one is kept, never
//    replaced. `--theme-format ts|js|json` picks the theme file; `--adapter css,scss,styled-components,json,dtcg` (repeatable, comma separated; `react-native`, `swift` and `kotlin` have no working package yet: exit 2). Scripts: one per job (`wire.ts`, `jobScripts`).
//  - `--starter`: the five templates come from the starter's own `templates` and `templatesDir` exports, resolved from this package's location first and then the project (so Yarn PnP, which has no `node_modules`, still
//    finds a starter this CLI ships with); neither resolving after the install is exit 1 (`cli.init-starter-missing`).
//  - The change list is printed before any write or install; `--json` gives `{ framework, router?, packageManager, prefix, changes }` (plus `dryRun`, `yarnPnp`, `build`) and the plan's step ids; the text never names a plan
//    step. Init never prompts. A write error (a file where a folder goes, no permission) is exit 1, `cli.init-write-failed`, listing what was written.
//  - The first build runs in-process through `ctx.build`; a build error is exit 1 after the files are written (they stay) and the text says to fix it and run `<exec> refract build`; the closing `refract dev` line is for a
//    build that worked. Commands are printed per manager: `npx`, `pnpm exec`, `yarn`, `bunx`. The CSS line to paste names a file that exists (and a path that works before the alias is wired: relative to that file).
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { PlatformPath } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveConfig } from "../config.js";
import type { Message } from "../config.js";
import { isPnpmWorkspace } from "./commands.js";
import { CONFIG_FILES, loadConfig } from "./config.js";
import { planThemePackage, planWiring, workspaceSpec } from "./wire.js";
import type { WireInput, WirePlan } from "./wire.js";
import { needsNextPlugin, needsVitePlugin, nextConfigHasPlugin, NEXT_PLUGIN, NEXT_PLUGIN_RANGE, outInfo, planDeployFiles, planLinkOnly, planMore, viteConfigHasPlugin, VITE_PLUGIN, VITE_PLUGIN_RANGE } from "./wire-more.js";
import { listCommand } from "./nearest.js";
import { apiLine, noCssEntry, planSass, rootStylesheet, sassDecision } from "./wire-sass.js";
import { planStyled, styledBlocked, STYLED_RANGE } from "./wire-styled.js";

/** Which of the adapters that change the wiring the app is on. */
interface Wanted {
  /** The css adapter is wired too (read with `sass` or `styled`). */
  css: boolean;
  sass?: boolean;
  styled?: boolean;
}
/** The wiring of an app: the single-app plan, then the monorepo one (Jest, unlayered rules, `.dockerignore`, `link: true`) built on it; with `sass`, the Sass one on top, and with `styled`, the styled-components one. */
const planApp = async (i: WireInput, want?: Wanted): Promise<WirePlan> => {
  const info = await outInfo(i.cwd, i.pkg);
  const styled = want?.styled === true;
  const full: WireInput = { ...i, ...(info.outDir !== undefined && { outDir: info.outDir }), ...(info.link !== undefined && { link: info.link }), ...(info.published !== undefined && { published: info.published }), ...(styled && !want.css && want.sass !== true && { noCssEntry: true, styledOnly: true }) };
  /** Is `@refract-theme` read (the last plan's)? */
  let alias = false;
  const wiring = async (w: WireInput): Promise<WirePlan> => {
    const plan = await planWiring(w);
    alias = plan.alias === true;
    return planMore(w, plan);
  };
  const withStyled = async (plan: WirePlan, loadedBy: "css" | "sass" | undefined): Promise<WirePlan> => ({ ...(styled ? await planStyled(full, plan, { alias, ...(loadedBy !== undefined && { loadedBy }) }) : plan), alias });
  if (want?.sass !== true) return withStyled(await wiring(full), want?.css === true ? "css" : undefined);
  const decision = sassDecision(full, want.css);
  const plan = async (d: typeof decision): ReturnType<typeof planSass> => {
    const wired: WireInput = noCssEntry(d) ? { ...full, noCssEntry: true } : full;
    return planSass(wired, await wiring(wired), d);
  };
  const first = await plan(decision);
  // no load path to write: the root stylesheet takes no line, so the css adapter's theme.css must be wired: planned again
  const without = { ...decision, noLoadPath: true };
  const sassPlan = first.noLoadPath && noCssEntry(decision) && !noCssEntry(without) ? await plan(without) : first;
  const bySass = decision.sheet !== undefined && decision.sheet.syntax !== "css" && (decision.hasTheme || (decision.blocked === undefined && !first.noLoadPath && decision.cssLoadedBy === undefined));
  return withStyled(sassPlan, want.css ? "css" : bySass ? "sass" : undefined);
};

/** Test hooks of `init` (MainOptions.init): what runs an install command, and the user agent to read. */
export interface InitHooks {
  /** Runs an install command (the plain manager name, e.g. `pnpm`); the exit code (a rejection or a throw is a failure). `log` is where its output goes (stderr). The real one spawns without a shell. */
  run?: (cmd: string, args: string[], cwd: string, log: { write(text: string): unknown }) => number | Promise<number>;
  /** The `npm_config_user_agent` to read (default: the process's). */
  userAgent?: string;
  /** Plan the wiring as if TypeScript could not be loaded (a test of a fresh JavaScript app). */
  noTypescript?: boolean;
}

export interface InitIo {
  cwd: string;
  stdout: { write(text: string): unknown };
  stderr: { write(text: string): unknown };
  init?: InitHooks;
}
/** What `index.ts` hands in: its `finish` (messages, the envelope) and the build path. */
export interface InitCtx {
  json: boolean;
  finish: (code: number, messages: Message[], result?: unknown) => number;
  /** Runs the first build into `./refract/`; with `capture` its output is returned instead of printed. */
  build: (capture: boolean, dir?: string) => Promise<{ code: number; envelope?: unknown }>;
}

export type Framework = "next" | "astro" | "nuxt" | "sveltekit" | "remix" | "angular" | "vite" | "library" | "plain";
export type Manager = "npm" | "pnpm" | "yarn" | "bun";
export type Change =
  | { kind: "install"; command: string; packages: string[] }
  | { kind: "write"; path: string; what: string }
  | { kind: "keep"; path?: string; package?: string; reason: string }
  | { kind: "edit"; path: string; what: string; lines: string[]; created?: boolean }
  | { kind: "build"; command: string }
  | { kind: "warn"; what: string }
  | { kind: "not-yet"; what: string; step: string };

/** This package's name and version; a package.json that cannot be read is an internal error (never a made-up version). */
/** The range init installs the packages at: the release line of core (`^0.2.0` for 0.2.x), not core's own patch: the packages release apart, so an adapter need not have core's patch version (0.2.1 found it). */
export function lineRange(version: string): string {
  const [major, minor] = version.split(".");
  return `^${major}.${minor}.0`;
}

/** The range one package is installed at: the plugin has its own release line, every other package takes core's. */
const rangeOf = (name: string, coreRange: string): string => (name === "sass" ? SASS_RANGE : name === "styled-components" ? STYLED_RANGE : name === VITE_PLUGIN ? VITE_PLUGIN_RANGE : name === NEXT_PLUGIN ? NEXT_PLUGIN_RANGE : coreRange);

function ownPackage(): { name: string; version: string; range: string } {
  const j = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "package.json"), "utf8")) as { name?: string; version?: string };
  if (typeof j.name !== "string" || typeof j.version !== "string") throw new Error("refract's own package.json has no name or version");
  return { name: j.name, version: j.version, range: lineRange(j.version) };
}

/** The adapters this repo has a working package for (0.1's names, as `build` loads them); `css` is the default and needs no config. */
const ADAPTERS: Readonly<Record<string, string>> = {
  css: "@refractkit/css",
  json: "@refractkit/json",
  scss: "@refractkit/scss",
  "styled-components": "@refractkit/styled-components",
  dtcg: "@refractkit/dtcg",
};
/** The range `sass` is installed at when the project has no compiler: the adapter's optional peer is `>=1.50.0`. */
const SASS_RANGE = "^1.50.0";
/** Can a declared range hold a version from 1.50.0 on? What is not a version range (a tag, a path, a protocol) counts as able. */
function reachesSass(declared: string): boolean {
  return declared.split("||").some((part) => {
    const range = part.trim().replace(/^npm:.*@/, "");
    if (/^[a-z]+:/i.test(range)) return true;
    const hyphen = /\s-\s+v?([\d.x*]+)/.exec(range);
    const terms = hyphen !== null ? [`<=${hyphen[1]!}`] : [...range.matchAll(/(<=|<|>=|>|\^|~|=)?\s*v?(\d+(?:\.(?:\d+|x|\*))*)/g)].map((m) => `${m[1] ?? ""}${m[2]!}`);
    return terms.every((term) => {
      const op = /^[<>=^~]*/.exec(term)![0];
      const [major = 0, minor, patch] = term.slice(op.length).split(".").map((n) => (/^\d+$/.test(n) ? Number(n) : undefined));
      if (op.startsWith(">")) return true;
      if (op === "<") return major > 1 || (major === 1 && ((minor ?? 0) > 50 || ((minor ?? 0) === 50 && (patch ?? 0) > 0)));
      // `^1.2`, `1`, `~1`, `1.x`: any 1.x from there on
      if (major !== 1) return major > 1;
      if (op === "^" || minor === undefined) return true;
      return minor >= 50;
    });
  });
}
type Format = "ts" | "js" | "json";
const FORMATS: readonly Format[] = ["ts", "js", "json"];
const THEME_SCHEMA = "./node_modules/@refractkit/core/schema/theme.schema.json";
const CONFIG_SCHEMA = "./node_modules/@refractkit/core/schema/refract-config.schema.json";
const THEME_VALUES = { colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" }, typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 }, layout: { spacing: 4 } };
const STARTER = "@refractkit/starter";
const THEME_FILES = ["theme.ts", "theme.js", "theme.json"] as const;
const UI_PEERS = ["react", "react-dom", "vue", "svelte", "solid-js", "preact", "lit", "@angular/core"];
/** What each script init writes does, for the closing lines. */
const SCRIPT_JOBS: Record<string, string> = {
  prepare: "builds the theme after an install, and never fails the install",
  postinstall: "builds the theme after an install, and never fails the install",
  prebuild: "builds the theme before your build script, strictly",
  pretypecheck: "builds the theme before your typecheck script, strictly",
  build: "builds the theme first, then your build",
  typecheck: "builds the theme first, then your typecheck",
  "theme:build": "builds the theme once",
  "theme:dev": "rebuilds the theme on every change (a watch)",
  dev: "rebuilds the theme on every change, then runs your dev command",
};
const hasScript = (pkg: Record<string, unknown>, name: string): boolean => typeof pkg["scripts"] === "object" && pkg["scripts"] !== null && typeof (pkg["scripts"] as Record<string, unknown>)[name] === "string";
const LEDGER = join("refract", ".refract-files");
const STEP = "M1.T8.S15";

const msg = (code: string, problem: string, fix: string): Message => ({ code, level: "error", path: "", problem, fix }) as Message;

function readJson(file: string): Record<string, unknown> | undefined {
  try {
    const v: unknown = JSON.parse(readFileSync(file, "utf8"));
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}
const deps = (pkg: Record<string, unknown>): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const k of ["dependencies", "devDependencies", "optionalDependencies"]) {
    const v = pkg[k];
    if (typeof v === "object" && v !== null) for (const [n, r] of Object.entries(v)) if (typeof r === "string") out[n] = r;
  }
  return out;
};
const firstExisting = (cwd: string, names: readonly string[]): string | undefined => names.find((n) => existsSync(join(cwd, n)));

/** The framework (reads files only). */
export function detectFramework(cwd: string, pkg: Record<string, unknown>): { framework: Framework; router?: "app" | "pages" } {
  const all = deps(pkg);
  if (all["next"] !== undefined) return { framework: "next", router: existsSync(join(cwd, "app")) || existsSync(join(cwd, "src", "app")) ? "app" : "pages" };
  if (all["astro"] !== undefined) return { framework: "astro" };
  if (all["nuxt"] !== undefined) return { framework: "nuxt" };
  if (all["@sveltejs/kit"] !== undefined) return { framework: "sveltekit" };
  if (Object.keys(all).some((d) => d.startsWith("@remix-run/"))) return { framework: "remix" };
  if (all["@angular/core"] !== undefined) return { framework: "angular" };
  const peers = typeof pkg["peerDependencies"] === "object" && pkg["peerDependencies"] !== null ? Object.keys(pkg["peerDependencies"]) : [];
  const library = pkg["exports"] !== undefined || peers.some((p) => UI_PEERS.includes(p));
  const viteConfig = readdirSync(cwd).some((f) => /^vite\.config\./.test(f));
  if (all["vite"] !== undefined || viteConfig) return pkg["exports"] !== undefined && !existsSync(join(cwd, "index.html")) ? { framework: "library" } : { framework: "vite" };
  return { framework: library ? "library" : "plain" };
}

const MANAGERS: readonly Manager[] = ["npm", "pnpm", "yarn", "bun"];
const named = (s: string): Manager | undefined => MANAGERS.find((m) => s === m);
interface Marks {
  manager?: Manager;
  pnp: boolean;
  workspace: boolean;
}
/** What a folder says about the package manager and about being a workspace root. */
function marks(dir: string): Marks {
  const pkg = readJson(join(dir, "package.json"));
  const pnp = existsSync(join(dir, ".pnp.cjs"));
  const pnpmWorkspace = existsSync(join(dir, "pnpm-workspace.yaml"));
  const workspace = isPnpmWorkspace(dir) || (pkg !== undefined && pkg["workspaces"] !== undefined);
  const field = pkg !== undefined && typeof pkg["packageManager"] === "string" ? named(pkg["packageManager"].split("@")[0]!) : undefined;
  const lock: Manager | undefined = existsSync(join(dir, "pnpm-lock.yaml")) ? "pnpm" : existsSync(join(dir, "yarn.lock")) || pnp ? "yarn" : existsSync(join(dir, "bun.lock")) || existsSync(join(dir, "bun.lockb")) ? "bun" : existsSync(join(dir, "package-lock.json")) ? "npm" : undefined;
  const manager = field ?? lock ?? (pnpmWorkspace ? "pnpm" : undefined);
  return { ...(manager !== undefined && { manager }), pnp, workspace };
}

/** The package manager: where the folder says, else the nearest parent that is a workspace root says, else the user agent, else npm. `root` is that workspace root when the manager came from it; `isRoot`: this folder is one. */
export function detectManager(cwd: string, userAgent: string | undefined): { manager: Manager; yarnPnp: boolean; root?: string; isRoot: boolean } {
  const here = marks(cwd);
  const ua = userAgent !== undefined ? named(userAgent.split("/")[0]!) : undefined;
  if (here.manager !== undefined) return { manager: here.manager, yarnPnp: here.manager === "yarn" && here.pnp, isRoot: here.workspace };
  for (let dir = dirname(cwd); dir !== dirname(dir); dir = dirname(dir)) {
    const m = marks(dir);
    // a parent counts only when it is a workspace root: a stray lockfile higher up belongs to nothing here
    if (!m.workspace) continue;
    const manager = m.manager ?? ua ?? "npm";
    return { manager, yarnPnp: manager === "yarn" && (m.pnp || here.pnp), root: dir, isRoot: here.workspace };
  }
  return { manager: ua ?? "npm", yarnPnp: false, isRoot: here.workspace };
}

/** The app folders of a workspace root (the patterns of `workspaces` or `pnpm-workspace.yaml`, `dir/*` and literal paths): the ones that are an app, else every package. */
function workspaceApps(cwd: string): string[] {
  const pkg = readJson(join(cwd, "package.json"));
  const patterns: string[] = [];
  const w = pkg?.["workspaces"];
  if (Array.isArray(w)) patterns.push(...w.filter((x): x is string => typeof x === "string"));
  else if (typeof w === "object" && w !== null && Array.isArray((w as { packages?: unknown }).packages)) patterns.push(...(w as { packages: unknown[] }).packages.filter((x): x is string => typeof x === "string"));
  try {
    for (const line of readFileSync(join(cwd, "pnpm-workspace.yaml"), "utf8").split("\n")) {
      const m = /^\s*-\s*["']?([^"'#\s]+)["']?/.exec(line);
      if (m !== null) patterns.push(m[1]!);
    }
  } catch {
    /* no pnpm-workspace.yaml */
  }
  const folders: string[] = [];
  for (const p of patterns) {
    if (p.startsWith("!")) continue;
    const star = /^(.*)\/\*\*?$/.exec(p);
    const base = star !== null ? star[1]! : p;
    if (star === null) {
      if (existsSync(join(cwd, base, "package.json"))) folders.push(base);
      continue;
    }
    try {
      for (const e of readdirSync(join(cwd, base), { withFileTypes: true })) if (e.isDirectory() && existsSync(join(cwd, base, e.name, "package.json"))) folders.push(`${base}/${e.name}`);
    } catch {
      /* the folder is not there */
    }
  }
  const apps = folders.filter((f) => {
    const j = readJson(join(cwd, f, "package.json"));
    const fw = j === undefined ? "plain" : detectFramework(join(cwd, f), j).framework;
    return fw !== "plain" && fw !== "library";
  });
  return (apps.length > 0 ? apps : folders).sort();
}

const INSTALL: Record<Manager, string[]> = { npm: ["install", "-D"], pnpm: ["add", "-D"], yarn: ["add", "-D"], bun: ["add", "-d"] };
/** What runs a binary of the package manager without the app's scripts: the line printed for `refract dev`. */
export const execOf = (m: Manager): string => ({ npm: "npx", pnpm: "pnpm exec", yarn: "yarn", bun: "bunx" })[m];
/** The package runner a project uses, as `init` prints it (`npx`, `pnpm exec`, `yarn`, `bunx`): its lockfile or `packageManager`, else the user agent, else npm. */
export const runnerOf = (cwd: string): string => execOf(detectManager(cwd, process.env["npm_config_user_agent"]).manager);
/** The install command for packages (name with range): the plain manager name and its arguments, and the text shown. */
export function installCommand(manager: Manager, packages: readonly string[], runtime = false): { cmd: string; args: string[]; display: string } {
  // `runtime`: the app's own code imports it (styled-components), so it is not a dev dependency
  const args = [...(runtime ? INSTALL[manager].slice(0, 1) : INSTALL[manager]), ...packages];
  return { cmd: manager, args, display: [manager, ...args].join(" ") };
}
/**
 * How a manager is spawned. POSIX and Bun: the executable with its arguments, no shell. npm, pnpm and Yarn on Windows are
 * `.cmd` shims, which Node refuses to spawn without a shell since 18.20 (CVE-2024-27980), so they run through `cmd.exe /d /s /c`
 * with each argument in double quotes and the whole line quoted once more, verbatim (cross-spawn's form): inside quotes cmd.exe
 * keeps the `^` of `pkg@^1.2.3`, and no argument list is handed to a shell (DEP0190). Package names and ranges hold no `"`.
 */
export function spawnSpec(cmd: string, args: readonly string[], platform: NodeJS.Platform = process.platform, comspec = process.env["ComSpec"] ?? "cmd.exe"): { file: string; args: string[]; verbatim: boolean } {
  if (platform !== "win32") return { file: cmd, args: [...args], verbatim: false };
  if (cmd === "bun") return { file: "bun.exe", args: [...args], verbatim: false };
  const line = [`${cmd}.cmd`, ...args].map((a) => `"${a}"`).join(" ");
  return { file: comspec, args: ["/d", "/s", "/c", `"${line}"`], verbatim: true };
}

/** `^x.y.z` satisfied by a declared range (its leading `^`/`~`/`>=` dropped, compared by the caret rule); a tag or protocol range counts as present. */
function satisfies(declared: string, wanted: string): boolean {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(declared);
  if (m === null) return /^(\*|latest|next|workspace:|file:|link:|portal:|npm:)/.test(declared);
  const w = /(\d+)\.(\d+)\.(\d+)/.exec(wanted)!;
  const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const [x, y, z] = [Number(w[1]), Number(w[2]), Number(w[3])];
  if (x === 0) return a === 0 && b === y && c >= z;
  return a === x && (b > y || (b === y && c >= z));
}
/** The copy of a package in `node_modules` of the folder or a parent, when it satisfies the wanted range. */
function installedOk(cwd: string, name: string, wanted: string): boolean {
  for (let dir = cwd; ; dir = dirname(dir)) {
    const v = readJson(join(dir, "node_modules", ...name.split("/"), "package.json"))?.["version"];
    if (typeof v === "string") return satisfies(v, wanted);
    if (dir === dirname(dir)) return false;
  }
}

/** The starter block, as a `ts` theme (default), a `js` one (a JSDoc type) or a `json` one (the schema). */
export function themeText(core: string, format: Format = "ts", esm = true): string {
  const body = `export default {
  colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
}`;
  if (format === "js") return `/** @type {import("${core}").RawThemeInput} */\n${esm ? body : body.replace("export default", "module.exports =")};\n`;
  if (format === "json") return `${JSON.stringify({ $schema: THEME_SCHEMA, format: 2, ...THEME_VALUES }, null, 2)}\n`;
  return `import type { RawThemeInput } from "${core}";\n\n${body} satisfies RawThemeInput;\n`;
}
const STARTER_NOTE = `// The starter derives its colours, type and spacing from a few seeds: change the brand and every role follows.
// \`refract check --list\` prints the starter's other seeds and its modes.`;
/** `--starter`: the starter, a brand seed, one commented dark value. A `json` theme names the starter's package in `extends`. */
export function starterThemeText(core: string, format: Format = "ts", esm = true): string {
  const body = `export default {
  format: 2,
  extends: starter,
  colors: {
    brand: "#3b5bdb",
    // a dark value is the second of a pair: surface: ["#ffffff", "#0b0b0f"],
  },
}`;
  if (format === "json") return `${JSON.stringify({ $schema: THEME_SCHEMA, format: 2, extends: STARTER, colors: { brand: "#3b5bdb" } }, null, 2)}\n`;
  if (format === "js")
    return esm
      ? `import starter from "${STARTER}";\n\n${STARTER_NOTE}\n/** @type {import("${core}").RawThemeInput} */\n${body};\n`
      : `const { starter } = require("${STARTER}");\n\n${STARTER_NOTE}\n/** @type {import("${core}").RawThemeInput} */\n${body.replace("export default", "module.exports =")};\n`;
  return `import type { RawThemeInput } from "${core}";\nimport starter from "${STARTER}";\n\n${STARTER_NOTE}\n${body} satisfies RawThemeInput;\n`;
}
/** The config init writes: the prefix when the package name gives none, the theme file, the adapters (a name each). */
export function configText(core: string, format: Format, themeFile: string, adapters: readonly string[], prefix: string | undefined, esm = true): string {
  const fields: [string, unknown][] = [...(prefix !== undefined ? [["prefix", prefix] as [string, unknown]] : []), ["themes", [`./${themeFile}`]], ["adapters", [...adapters]]];
  if (format === "json") return `${JSON.stringify({ $schema: CONFIG_SCHEMA, ...Object.fromEntries(fields) }, null, 2)}\n`;
  const body = `export default {\n${fields.map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`).join("\n")}\n}`;
  if (format === "js") return `/** @type {import("${core}/config").RefractConfig} */\n${esm ? body : body.replace("export default", "module.exports =")};\n`;
  return `import type { RefractConfig } from "${core}/config";\n\n${body} satisfies RefractConfig;\n`;
}

interface Flags {
  dryRun: boolean;
  starter: boolean;
  force: boolean;
  /** `--adapter`, repeatable and comma separated: the adapters to install and list in the config (default `css`). */
  adapters: string[];
  /** Was `--adapter` given? */
  adapterGiven: boolean;
  /** `--theme-format`, `--config-format`: the file formats of the theme and the config (default `ts`). */
  themeFormat: Format;
  configFormat: Format;
  themeFormatGiven: boolean;
  configFormatGiven: boolean;
  /** `--theme <folder>` (a bare `--theme` is `packages/ui`): the theme package of a monorepo. */
  theme?: string;
  /** `--app <folder>`, repeatable: the apps of a monorepo. */
  apps: string[];
}
const THEME_PACKAGE = "packages/ui";
function parseFlags(args: readonly string[]): Flags | string {
  const f: Flags = { dryRun: false, starter: false, force: false, adapters: ["css"], adapterGiven: false, themeFormat: "ts", configFormat: "ts", themeFormatGiven: false, configFormatGiven: false, apps: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--json") continue;
    else if (a === "--dry-run") f.dryRun = true;
    else if (a === "--starter") f.starter = true;
    else if (a === "--force") f.force = true;
    else if (a === "--yes") continue; // accepted and ignored: init never prompts (forward-compatible with prompts later)
    else if (a === "--adapter" || a.startsWith("--adapter=")) {
      const v = a === "--adapter" ? args[++i] : a.slice("--adapter=".length);
      if (v === undefined || v === "" || v.startsWith("-")) return "--adapter needs a name: css, scss, styled-components, json or dtcg (repeat the flag or separate with commas)";
      const names = v.split(",").map((n) => n.trim());
      if (names.some((n) => n === "")) return `--adapter ${v}: an empty name (css, scss, styled-components, json or dtcg, separated by commas)`;
      if (!f.adapterGiven) f.adapters = [];
      f.adapterGiven = true;
      for (const n of names) if (!f.adapters.includes(n)) f.adapters.push(n);
    } else if (a === "--theme-format" || a.startsWith("--theme-format=") || a === "--config-format" || a.startsWith("--config-format=")) {
      const flag = a.split("=")[0]!;
      const v = a === flag ? args[++i] : a.slice(flag.length + 1);
      if (v === undefined || !FORMATS.includes(v as Format)) return `${flag} takes ts, js or json${v !== undefined ? ` (got ${v})` : ""}`;
      if (flag === "--theme-format") {
        f.themeFormat = v as Format;
        f.themeFormatGiven = true;
      } else {
        f.configFormat = v as Format;
        f.configFormatGiven = true;
      }
    } else if (a === "--app" || a.startsWith("--app=")) {
      const v = a === "--app" ? args[++i] : a.slice("--app=".length);
      if (v === undefined || v === "" || v.startsWith("-")) return "--app needs an app folder (refract init --app apps/web)";
      f.apps.push(v);
    } else if (a === "--theme" || a.startsWith("--theme=")) {
      // a bare `--theme` is the default theme package
      const next = args[i + 1];
      const v = a === "--theme" ? (next !== undefined && !next.startsWith("-") ? args[++i] : THEME_PACKAGE) : a.slice("--theme=".length);
      if (v === undefined || v === "") return "--theme needs a folder (refract init --theme packages/ui)";
      f.theme = v;
    } else if (["--from", "--commit"].includes(a) || /^--(from|commit)=/.test(a)) return `${a.split("=")[0]} is not available yet`;
    else return a.startsWith("-") ? `unknown option ${a}` : `unexpected argument ${a}`;
  }
  return f;
}

/** `./`-relative posix path from the folder of `file` to `refract/theme.css`. */
const cssPath = (file: string): string => {
  const r = relative(dirname(file), "refract/theme.css").split(sep).join("/");
  return r.startsWith(".") ? r : `./${r}`;
};
const NAMES: Partial<Record<Framework, string>> = { astro: "Astro", nuxt: "Nuxt", sveltekit: "SvelteKit", remix: "Remix", angular: "Angular" };

/** What the app still needs: the exact line to paste for the CSS, checked against the files that exist, and the rest. */
function notYet(framework: Framework, router: "app" | "pages" | undefined, cwd: string, adapters: readonly string[] = ["css"], outFolder = "refract", hasBuild = true): Change[] {
  const out: Change[] = [];
  const scss = adapters.includes("scss");
  const styled = adapters.includes("styled-components");
  if (styled && framework !== "vite" && framework !== "next" && !adapters.includes("css")) {
    // planApp says what a plain project or another framework still needs; a library has no root of its own
    if (framework === "library") out.push({ kind: "not-yet", what: `the app that uses the library renders \`<GlobalStyle />\` from its styled module once, at its root; add \`${outFolder}/\` to .gitignore${hasBuild ? " and `refract build` before your build script" : ""}`, step: STEP });
    return out;
  }
  if (scss && framework === "library") out.push({ kind: "not-yet", what: `load the Sass theme once, from the app that uses the library: \`@use "${outFolder}/scss/theme";\` (the project root on Sass's load paths)`, step: STEP });
  if (!adapters.includes("css")) {
    if (scss) {
      if (framework === "library") out.push({ kind: "not-yet", what: `add \`${outFolder}/\` to .gitignore${hasBuild ? " and `refract build` before your build script" : ""}`, step: STEP });
      return out;
    }
    const files = adapters.map((a) => (a === "json" ? `${outFolder}/theme.json` : `${outFolder}/${a === "styled-components" ? "styled" : a}/`)).join(", ");
    return [{ kind: "not-yet", what: `no css adapter, so no stylesheet is built or linked: the build writes ${files}: read it from your code${framework === "library" ? `, and add \`${outFolder}/\` to .gitignore${hasBuild ? " and `refract build` before your build script" : ""}` : ""}`, step: STEP }];
  }
  const entry = (names: string[]): string | undefined => firstExisting(cwd, names);
  const importIn = (file: string | undefined): string => (file !== undefined ? `add \`import "${cssPath(file)}";\` to \`${file}\`` : `import "./refract/theme.css" in your app's entry (the path is relative to that file)`);
  if (framework === "next") {
    const names = router === "app" ? ["app", "src/app"].flatMap((d) => ["tsx", "jsx", "js"].map((e) => `${d}/layout.${e}`)) : ["pages", "src/pages"].flatMap((d) => ["tsx", "jsx", "js"].map((e) => `${d}/_app.${e}`));
    out.push({ kind: "not-yet", what: importIn(entry(names)), step: STEP });
  } else if (framework === "vite") out.push({ kind: "not-yet", what: importIn(entry(["tsx", "ts", "jsx", "js"].map((e) => `src/main.${e}`))), step: STEP });
  else if (framework === "library") out.push({ kind: "not-yet", what: "a library's own wiring is not available yet: the theme is written and built", step: "M3.1" });
  else if (framework === "plain") out.push({ kind: "not-yet", what: existsSync(join(cwd, "index.html")) ? 'add `<link rel="stylesheet" href="/refract/theme.css">` to `index.html` (serve the refract folder as static files)' : 'link `/refract/theme.css` from your page\'s <head>: `<link rel="stylesheet" href="/refract/theme.css">`', step: STEP });
  else out.push({ kind: "not-yet", what: `${NAMES[framework]}: add the import yourself: ${importIn(undefined)}`, step: STEP });
  out.push({ kind: "not-yet", what: `add \`refract/\` to .gitignore, ${hasBuild ? "run `refract build` before your build script, " : ""}and map \`@refract-theme\` in your tsconfig \`paths\` if you want that import name`, step: STEP });
  return out;
}

const describe = (c: Change): string => {
  switch (c.kind) {
    case "install":
      return `install   ${c.command}`;
    case "write":
      return `write     ${c.path}  (${c.what})`;
    case "keep":
      return `keep      ${c.path ?? c.package}  (${c.reason})`;
    case "edit":
      return `edit      ${c.path}  (${c.what})${c.lines.map((l) => `\n            + ${l}`).join("")}`;
    case "build":
      return `run       ${c.command}`;
    case "not-yet":
      return `do this yourself for now: ${c.what}`;
    case "warn":
      return `warning   ${c.what}`;
  }
};

/** The starter's `templates` and `templatesDir`: from this package's location first (a CLI that ships with the starter), then the project (after the install). */
function loadStarter(cwd: string): { templates: readonly string[]; dir: string } | undefined {
  for (const base of [fileURLToPath(import.meta.url), join(cwd, "package.json")]) {
    try {
      const mod = createRequire(base)(`${STARTER}/templates`) as { templates?: unknown; templatesDir?: unknown };
      if (Array.isArray(mod.templates) && typeof mod.templatesDir === "string" && existsSync(mod.templatesDir)) return { templates: mod.templates as string[], dir: mod.templatesDir };
    } catch {
      /* try the next place */
    }
  }
  return undefined;
}

/** Spawns an install command as `spawnSpec` says (no shell; on Windows the `.cmd` shims through `cmd.exe /c`); the child's stdout and stderr both go to `log` (stderr), so `--json` keeps stdout for the envelope. Resolves with the exit code (127 when it cannot start). */
export function spawnRun(cmd: string, args: string[], cwd: string, log: { write(text: string): unknown }, platform: NodeJS.Platform = process.platform): Promise<number> {
  return new Promise((done) => {
    const spec = spawnSpec(cmd, args, platform);
    const child = spawn(spec.file, spec.args, { cwd, stdio: ["inherit", "pipe", "pipe"], windowsVerbatimArguments: spec.verbatim });
    child.stdout.on("data", (d: Buffer) => log.write(d.toString()));
    child.stderr.on("data", (d: Buffer) => log.write(d.toString()));
    child.on("error", () => done(127));
    child.on("close", (code) => done(code ?? 1));
  });
}

// ---- monorepos (step 198a, M1.T8.S5 part a): `init --theme <folder>` and `init --app <folder>` (repeatable) ----

const posixPath = (p: string): string => p.split(sep).join("/");
/** A folder as the user reads it: relative to where `refract` was run (`.` for the folder itself). */
const pathIn = (cwd: string, dir: string): string => posixPath(relative(cwd, dir)) || ".";
const hostPath: Pick<PlatformPath, "relative" | "isAbsolute" | "sep"> = { relative, isAbsolute, sep };
/** `to` seen from `from` with `/` separators on every OS; undefined when there is no relative path (another drive on Windows). */
export function posixRelative(from: string, to: string, lib: Pick<PlatformPath, "relative" | "isAbsolute" | "sep"> = hostPath): string | undefined {
  const r = lib.relative(from, to);
  return lib.isAbsolute(r) ? undefined : r.split(lib.sep).join("/");
}

/** The adapter names a config lists (short names; `css` when it writes none); undefined when it cannot be loaded. */
async function configAdapters(dir: string): Promise<string[] | undefined> {
  try {
    const list = (await loadConfig(dir)).config?.adapters;
    if (list === undefined) return ["css"];
    if (!Array.isArray(list)) return undefined;
    return (list as unknown[]).map((x) => (typeof x === "string" ? x : typeof x === "object" && x !== null && typeof (x as { use?: unknown }).use === "string" ? (x as { use: string }).use : "")).map((n) => n.replace(/^@refractkit\//, ""));
  } catch {
    return undefined;
  }
}

/** What an app's config says: the file of its first theme (absolute), its prefix, and whether it lists no adapter. Undefined without a config; a config that cannot be loaded says nothing. */
interface FoundConfig {
  file?: string;
  prefix?: string;
  noAdapters: boolean;
  /** The config's `out`, when written. */
  out?: string;
}
async function readFoundConfig(dir: string): Promise<FoundConfig | undefined> {
  if (!CONFIG_FILES.some((f) => existsSync(join(dir, f)))) return undefined;
  let c: Awaited<ReturnType<typeof loadConfig>>["config"];
  try {
    c = (await loadConfig(dir)).config;
  } catch {
    return { noAdapters: false };
  }
  const entries = Array.isArray(c?.themes) ? (c!.themes as unknown[]) : [];
  const first = entries[0];
  const t = typeof first === "string" ? first : typeof first === "object" && first !== null ? (first as { theme?: unknown }).theme : undefined;
  return { ...(typeof t === "string" && { file: resolve(dir, t) }), ...(typeof c?.prefix === "string" && { prefix: c.prefix }), ...(typeof c?.out === "string" && { out: c.out }), noAdapters: Array.isArray(c?.adapters) && c!.adapters!.length === 0 };
}
const outside = (dir: string, file: string): boolean => {
  const r = relative(dir, file);
  return r === ".." || r.startsWith(`..${sep}`) || isAbsolute(r);
};
/** The theme file an app's config points at when it is in another folder (a shared theme package), else undefined: such an app is wired by `init --app`, even without the flag. */
async function linkedTheme(dir: string): Promise<string | undefined> {
  const c = await readFoundConfig(dir);
  return c?.file !== undefined && outside(dir, c.file) && existsSync(c.file) ? c.file : undefined;
}
/** Does a theme file of an app import the theme package (by its name, or by a relative path into its folder)? A text scan of the import specifiers; a file that cannot be read does not. */
function reaches(file: string, themeDir: string, themeName: string | undefined): boolean {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return false;
  }
  for (const m of text.matchAll(/(?:from|import|require)\s*\(?\s*["']([^"']+)["']/g)) {
    const spec = m[1]!;
    if (themeName !== undefined && (spec === themeName || spec.startsWith(`${themeName}/`))) return true;
    if (spec.startsWith(".") && !outside(themeDir, resolve(dirname(file), spec))) return true;
  }
  return false;
}

/** The patterns of the workspace at `root` (`workspaces` of package.json, array or `{ packages }`, and `packages` of pnpm-workspace.yaml), `!` ones included, and the file that holds them. */
function workspacePatterns(root: string): { patterns: string[]; file: string } {
  const pkg = readJson(join(root, "package.json"));
  const patterns: string[] = [];
  const w = pkg?.["workspaces"];
  if (Array.isArray(w)) patterns.push(...w.filter((x): x is string => typeof x === "string"));
  else if (typeof w === "object" && w !== null && Array.isArray((w as { packages?: unknown }).packages)) patterns.push(...(w as { packages: unknown[] }).packages.filter((x): x is string => typeof x === "string"));
  let file = "package.json";
  try {
    for (const line of readFileSync(join(root, "pnpm-workspace.yaml"), "utf8").split("\n")) {
      const m = /^\s*-\s*["']?([^"'#\s]+)["']?/.exec(line);
      if (m !== null) patterns.push(m[1]!);
    }
    file = "pnpm-workspace.yaml";
  } catch {
    /* no pnpm-workspace.yaml */
  }
  return { patterns, file };
}
const globRe = (p: string): RegExp =>
  new RegExp(`^${p.replace(/^\.\//, "").replace(/\/+$/, "").split("/").map((seg) => (seg === "**" ? ".*" : seg.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*"))).join("/")}$`);
/** Does a workspace's pattern list include the folder? (`dir/*`, `dir/**` and literal paths, `!` patterns excluding.) */
export function isWorkspaceMember(root: string, dir: string): boolean {
  const rel = posixPath(relative(root, dir));
  const { patterns } = workspacePatterns(root);
  const yes = patterns.filter((p) => !p.startsWith("!")).some((p) => globRe(p).test(rel));
  return yes && !patterns.filter((p) => p.startsWith("!")).some((p) => globRe(p.slice(1)).test(rel));
}
/** Every folder of the workspace that holds a package.json (the patterns' `dir/*` children and literal paths), as paths relative to the root. */
function workspaceFolders(root: string): string[] {
  const out: string[] = [];
  /** Every folder under `base` that holds a package.json, to `depth` levels (`**`: no limit); `node_modules` and dot folders are skipped. */
  const walk = (base: string, depth: number): void => {
    let entries;
    try {
      entries = readdirSync(join(root, base), { withFileTypes: true });
    } catch {
      return; // the folder is not there
    }
    for (const e of entries) {
      if (!e.isDirectory() || e.name === "node_modules" || e.name.startsWith(".")) continue;
      const rel = `${base}/${e.name}`;
      if (existsSync(join(root, rel, "package.json"))) out.push(rel);
      if (depth > 1) walk(rel, depth - 1);
    }
  };
  for (const p of workspacePatterns(root).patterns) {
    if (p.startsWith("!")) continue;
    const deep = /^(.*?)\/\*\*(?:\/\*)?$/.exec(p);
    const star = /^(.*)\/\*$/.exec(p);
    if (deep !== null) walk(deep[1]!, Number.MAX_SAFE_INTEGER);
    else if (star !== null) walk(star[1]!, 1);
    else if (existsSync(join(root, p, "package.json"))) out.push(p);
  }
  return [...new Set(out)];
}

/** The nearest folder above `dir` that is a workspace root. */
function workspaceRootAbove(dir: string): string | undefined {
  for (let d = dirname(dir); d !== dirname(d); d = dirname(d)) if (marks(d).workspace) return d;
  return undefined;
}

/**
 * The install command of one package of a workspace, run with that package's manager: `pnpm add -D --filter <name>`, `npm install -D -w <path>` and `yarn workspace <name> add -D` from the workspace root, `bun add -d` in the
 * package's folder. A package with no workspace above it, or (pnpm, Yarn) no name, is installed from its own folder, as a single app is. `selector` is the part that names the package (`--filter <name>`, `-w <path>`), for the managers
 * that take several in one command.
 */
export function packageInstall(manager: Manager, root: string | undefined, dir: string, name: string | undefined, packages: readonly string[], runtime = false): { cmd: string; args: string[]; display: string; cwd: string; selector?: string[]; list: string[] } {
  const add = runtime ? INSTALL[manager].slice(0, 1) : INSTALL[manager];
  let args: string[];
  let cwd = dir;
  let selector: string[] | undefined;
  if (root !== undefined && manager === "npm") {
    selector = ["-w", posixPath(relative(root, dir))];
    args = [...add, ...selector, ...packages];
    cwd = root;
  } else if (root !== undefined && manager === "pnpm" && name !== undefined) {
    selector = ["--filter", name];
    args = [...add, ...selector, ...packages];
    cwd = root;
  } else if (root !== undefined && manager === "yarn" && name !== undefined) {
    args = ["workspace", name, ...add, ...packages];
    cwd = root;
  } else args = [...add, ...packages];
  return { cmd: manager, args, display: [manager, ...args].join(" "), cwd, ...(selector !== undefined && { selector }), list: [...packages] };
}

/** `a/b` as a path that starts with `./` or `../`. */
const dotted = (p: string): string => (p.startsWith(".") ? p : `./${p}`);
const themeConfigText = (core: string, prefix: string | undefined): string =>
  `import type { RefractConfig } from "${core}/config";\n\nexport default {\n${prefix !== undefined ? `  prefix: ${JSON.stringify(prefix)},\n` : ""}  // this package prints nothing: each app builds its own output from the theme\n  adapters: [],\n} satisfies RefractConfig;\n`;
const appConfigText = (core: string, prefix: string, theme: string): string =>
  `import type { RefractConfig } from "${core}/config";\n\nexport default {\n  prefix: ${JSON.stringify(prefix)},\n  themes: [{ theme: ${JSON.stringify(theme)} }],\n} satisfies RefractConfig;\n`;

/** The prefix a package's config writes, else the one its package name gives (the same rule as the build), else the suggestion for a name that gives none. */
async function themePrefix(dir: string): Promise<string> {
  const written = (await readFoundConfig(dir))?.prefix;
  if (written !== undefined) return written;
  const name = readJson(join(dir, "package.json"))?.["name"];
  const r = resolveConfig({}, { dir, packageJson: typeof name === "string" ? { name } : {}, defaultTheme: "./theme.ts" });
  return r.prefixSuggestion ?? r.config?.prefix ?? "rf";
}

interface InstallPlan {
  cmd: string;
  args: string[];
  display: string;
  cwd: string;
  selector?: string[];
  list: string[];
}
interface PackagePlan {
  /** The folder as the user reads it. */
  path: string;
  role: "theme" | "app" | "dependent";
  framework?: Framework;
  packageManager: Manager;
  prefix?: string;
  changes: Change[];
  /** The new text of each file to write, by path relative to the package. */
  writes: Map<string, string>;
  install?: InstallPlan;
  /** styled-components: a dependency, installed by a command of its own. */
  runtime?: InstallPlan;
}

/** Installs of the same list into several packages, by a manager that takes several packages in one command (pnpm `--filter`, npm `-w`), become one command, shown at the first package. */
function groupInstalls(plans: PackagePlan[]): void {
  const groups = new Map<string, PackagePlan[]>();
  for (const p of plans) if (p.install?.selector !== undefined) groups.set(`${p.install.cmd}|${p.install.cwd}|${p.install.list.join(",")}`, [...(groups.get(`${p.install.cmd}|${p.install.cwd}|${p.install.list.join(",")}`) ?? []), p]);
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const first = g[0]!.install!;
    const args = [...INSTALL[first.cmd as Manager], ...g.flatMap((p) => p.install!.selector!), ...first.list];
    const merged: InstallPlan = { ...first, args, display: [first.cmd, ...args].join(" ") };
    for (const [n, p] of g.entries()) {
      const at = p.changes.findIndex((c) => c.kind === "install");
      if (n === 0) p.changes[at] = { kind: "install", command: merged.display, packages: first.list.map((x) => x.replace(/@\^.*$/, "")) };
      else p.changes.splice(at, 1);
      if (n === 0) p.install = merged;
      else delete p.install;
    }
  }
}

async function runMonorepo(flags: Flags, io: InitIo, ctx: InitCtx, own: { name: string; version: string; range: string }, hooks: InitHooks): Promise<number> {
  const { cwd } = io;
  const fail = (code: number, id: string, problem: string, fix: string): number => ctx.finish(code, [msg(id, problem, fix)]);
  const odd = flags.starter ? "--starter" : flags.force ? "--force" : flags.adapters.join() !== "css" ? "--adapter" : flags.themeFormatGiven ? "--theme-format" : flags.configFormatGiven ? "--config-format" : undefined;
  if (odd !== undefined) return fail(2, "cli.usage", `${odd} is not available with --theme or --app yet`, "run it in the package's own folder, without --theme or --app");
  const ua = hooks.userAgent ?? process.env["npm_config_user_agent"];
  const core = own.name;
  const adapterPkg = ADAPTERS["css"]!;

  const open = (arg: string, flag: string): { dir: string; pkg: Record<string, unknown> } | number => {
    const dir = resolve(cwd, arg);
    const shown = pathIn(cwd, dir);
    const pkg = existsSync(join(dir, "package.json")) ? readJson(join(dir, "package.json")) : undefined;
    if (pkg === undefined) return fail(2, "cli.init-no-package", existsSync(join(dir, "package.json")) ? `${shown}/package.json is not a JSON object (${flag} ${arg})` : `no package.json in ${shown} (${flag} ${arg})`, `create it (npm init -y in ${shown}) or name the right folder, then run refract init again`);
    if (marks(dir).workspace) return fail(2, "cli.init-workspace-root", `${shown} is a workspace root, which never gets a theme or a config (${flag} ${arg})`, `name a package of the workspace: refract init --theme packages/ui --app ${workspaceApps(dir)[0] ?? "apps/web"}`);
    // a folder the workspace's patterns do not list is installed by nothing (`pnpm --filter` matches no package and exits 0)
    const root = workspaceRootAbove(dir);
    if (root !== undefined && !isWorkspaceMember(root, dir)) {
      const file = workspacePatterns(root).file;
      return fail(2, "cli.init-not-in-workspace", `${shown} is not a package of the workspace: no pattern in ${pathIn(cwd, join(root, file))} matches it (${flag} ${arg})`, `add "${posixPath(relative(root, dir))}" to ${file === "pnpm-workspace.yaml" ? "packages in pnpm-workspace.yaml" : "workspaces in package.json"}, then run refract init again; nothing was written`);
    }
    return { dir, pkg };
  };
  const themeArg = flags.theme !== undefined ? open(flags.theme, "--theme") : undefined;
  if (typeof themeArg === "number") return themeArg;
  const appArgs: { arg: string; dir: string; pkg: Record<string, unknown> }[] = [];
  for (const a of [...new Set(flags.apps)]) {
    const o = open(a, "--app");
    if (typeof o === "number") return o;
    if (themeArg !== undefined && o.dir === themeArg.dir) return fail(2, "cli.usage", `${pathIn(cwd, o.dir)} is both the theme package and an app`, "name the theme package and the apps as different folders");
    appArgs.push({ arg: a, ...o });
  }

  // the theme of each app: its own config's link (a re-run), else the named theme package, else the one the workspace holds
  const themeFileIn = (dir: string): string | undefined => THEME_FILES.map((f) => join(dir, f)).find((f) => existsSync(f));
  const found = new Map<string, string[]>();
  /** The theme packages a workspace shows: the theme an app's config points out of its folder, and a package whose config lists no adapter; `packages/ui` when it has a theme and none of those. */
  const discover = async (root: string): Promise<string[]> => {
    const hit = found.get(root);
    if (hit !== undefined) return hit;
    const files = new Set<string>();
    for (const f of workspaceFolders(root)) {
      const dir = join(root, f);
      const c = await readFoundConfig(dir);
      if (c?.file !== undefined && outside(dir, c.file) && existsSync(c.file)) files.add(c.file);
      else if (c?.noAdapters === true && themeFileIn(dir) !== undefined) files.add(themeFileIn(dir)!);
    }
    const out = [...files];
    if (out.length === 0 && themeFileIn(join(root, THEME_PACKAGE)) !== undefined) out.push(themeFileIn(join(root, THEME_PACKAGE))!);
    found.set(root, out);
    return out;
  };
  const themeOf = new Map<string, string>();
  for (const a of appArgs) {
    const linked = await linkedTheme(a.dir);
    let file = themeArg !== undefined ? (themeFileIn(themeArg.dir) ?? join(themeArg.dir, "theme.ts")) : linked;
    if (file === undefined) {
      const root = workspaceRootAbove(a.dir) ?? cwd;
      const all = await discover(root);
      if (all.length === 0) return fail(2, "cli.init-no-theme-package", `no theme package for ${pathIn(cwd, a.dir)}: its folder has no config pointing at one, no package of the workspace has a config with adapters: [], and ${THEME_PACKAGE} has no theme file`, `name it: refract init --theme ${THEME_PACKAGE} --app ${a.arg}`);
      if (all.length > 1) return fail(2, "cli.init-no-theme-package", `${pathIn(cwd, a.dir)}: the workspace shows more than one theme package (${all.map((f) => pathIn(cwd, dirname(f))).join(", ")})`, `name one: refract init --theme ${pathIn(cwd, dirname(all[0]!))} --app ${a.arg}`);
      file = all[0]!;
    }
    themeOf.set(a.dir, file);
  }
  // an app and its theme on different drives (Windows) have no relative path
  for (const a of appArgs) if (posixRelative(a.dir, themeOf.get(a.dir)!) === undefined) return fail(2, "cli.init-different-drives", `the theme and the app are on different drives: ${pathIn(cwd, a.dir)} cannot point at ${themeOf.get(a.dir)} with a relative path`, "keep the app and the theme package on one drive");

  const plan = async (): Promise<PackagePlan[]> => {
    const out: PackagePlan[] = [];
    const room = (dir: string): { manager: Manager; yarnPnp: boolean; root: string | undefined } => {
      const m = detectManager(dir, ua);
      return { manager: m.manager, yarnPnp: m.yarnPnp, root: workspaceRootAbove(dir) };
    };
    /** The dev dependencies a package is missing (the core and the CSS adapter), as `keep` lines and one install. */
    const needs = (dir: string, pkg: Record<string, unknown>, m: ReturnType<typeof room>, changes: Change[], app = false, more: readonly string[] = []): InstallPlan | undefined => {
      const have = deps(pkg);
      const missing: string[] = [];
      for (const n of [core, adapterPkg, ...more, ...(app && needsVitePlugin(dir, pkg, detectFramework(dir, pkg).framework) ? [VITE_PLUGIN] : []), ...(app && needsNextPlugin(detectFramework(dir, pkg).framework, dir, pkg) ? [NEXT_PLUGIN] : [])]) {
        const range = rangeOf(n, own.range);
        if (have[n] !== undefined && satisfies(have[n], range) && (m.yarnPnp || installedOk(dir, n, range))) changes.push({ kind: "keep", package: n, reason: "present" });
        else missing.push(n);
      }
      if (missing.length === 0) return undefined;
      const name = typeof pkg["name"] === "string" ? pkg["name"] : undefined;
      const cmd = packageInstall(m.manager, m.root, dir, name, missing.map((n) => `${n}@${rangeOf(n, own.range)}`));
      changes.push({ kind: "install", command: cmd.display, packages: missing });
      return cmd;
    };
    const wired = (items: Awaited<ReturnType<typeof planWiring>>["items"], changes: Change[]): void => {
      for (const it of items) changes.push(it.kind === "not-yet" ? { kind: "not-yet", what: it.what, step: STEP } : it);
    };
    if (themeArg !== undefined) {
      const { dir, pkg } = themeArg;
      const m = room(dir);
      const changes: Change[] = [];
      const writes = new Map<string, string>();
      const install = needs(dir, pkg, m, changes);
      const name = typeof pkg["name"] === "string" ? pkg["name"] : undefined;
      const resolved = resolveConfig({}, { dir, packageJson: name !== undefined ? { name } : {}, defaultTheme: "./theme.ts" });
      const suggested = resolved.prefixSuggestion;
      const configs = CONFIG_FILES.filter((f) => existsSync(join(dir, f)));
      if (configs.length > 0) changes.push({ kind: "keep", path: configs[0]!, reason: "a config exists: kept" });
      else {
        writes.set("refract.config.ts", themeConfigText(core, suggested));
        changes.push({ kind: "write", path: "refract.config.ts", what: `adapters: []: the package prints nothing, its apps build their own output${suggested !== undefined ? `; prefix ${JSON.stringify(suggested)}: the package name ${JSON.stringify(name)} gives none` : ""}` });
      }
      const themes = THEME_FILES.filter((f) => existsSync(join(dir, f)));
      if (themes.length > 0) changes.push({ kind: "keep", path: themes[0]!, reason: "exists: kept" });
      else {
        writes.set("theme.ts", themeText(core));
        changes.push({ kind: "write", path: "theme.ts", what: "values only, shared by the apps" });
      }
      const w = await planThemePackage({ cwd: dir, pkg, manager: m.manager, exec: execOf(m.manager), themeFile: themes[0] ?? "theme.ts", ...(m.root !== undefined && { root: m.root }), ...(hooks.noTypescript === true && { noTypescript: true }) });
      wired(w.items, changes);
      for (const [k, v] of w.files) writes.set(k, v);
      out.push({ path: pathIn(cwd, dir), role: "theme", packageManager: m.manager, prefix: await themePrefix(dir), changes, writes, ...(install !== undefined && { install }) });
      // `link: true` in the theme package: every other package of the workspace that depends on it (a library the apps import in place, `workspace:*`; reported as a "dependent package", since an app that depends on the theme is linked the same way) resolves `@refractkit/manifest` from its own node_modules, which is the stub, so each links the manifest itself
      const info = await outInfo(dir, pkg);
      const wsRoot = workspaceRootAbove(dir);
      if (info.link !== undefined && name !== undefined && wsRoot !== undefined) {
        for (const f of workspaceFolders(wsRoot)) {
          const ldir = join(wsRoot, f);
          if (ldir === dir || appArgs.some((a) => a.dir === ldir)) continue;
          const lpkg = readJson(join(ldir, "package.json"));
          const dependsOn = lpkg !== undefined && ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"].some((k) => typeof lpkg[k] === "object" && lpkg[k] !== null && name in (lpkg[k] as object));
          if (lpkg === undefined || !dependsOn || marks(ldir).workspace) continue;
          const lm = room(ldir);
          const rel = posixRelative(ldir, join(dir, info.link.dir));
          if (rel === undefined) continue;
          const lw = planLinkOnly({ cwd: ldir, pkg: lpkg, framework: "library", manager: lm.manager, exec: execOf(lm.manager), link: { name: info.link.name, dir: rel } });
          const lchanges: Change[] = [];
          wired(lw.items, lchanges);
          out.push({ path: pathIn(cwd, ldir), role: "dependent", packageManager: lm.manager, changes: lchanges, writes: new Map(lw.files) });
        }
      }
    }
    for (const a of appArgs) {
      const m = room(a.dir);
      const changes: Change[] = [];
      const writes = new Map<string, string>();
      // the app's kept config says whether it is on styled-components: its adapter and the library are installed, and its root is wired
      const listed = CONFIG_FILES.some((f) => existsSync(join(a.dir, f))) ? await configAdapters(a.dir) : undefined;
      const styled = listed?.includes("styled-components") === true;
      const install = needs(a.dir, a.pkg, m, changes, true, styled ? [ADAPTERS["styled-components"]!] : []);
      let runtime: InstallPlan | undefined;
      if (styled && styledBlocked(a.dir, a.pkg) === undefined) {
        if ({ ...deps(a.pkg), ...(a.pkg["peerDependencies"] as Record<string, string> | undefined) }["styled-components"] !== undefined) changes.push({ kind: "keep", package: "styled-components", reason: "present" });
        else {
          const name = typeof a.pkg["name"] === "string" ? a.pkg["name"] : undefined;
          runtime = packageInstall(m.manager, m.root, a.dir, name, [`styled-components@${STYLED_RANGE}`], true);
          changes.push({ kind: "install", command: runtime.display, packages: ["styled-components"] });
        }
      }
      const themeFile = themeOf.get(a.dir)!;
      // the theme package's folder: the nearest folder holding a package.json, from the theme file up
      let tdir = dirname(themeFile);
      while (!existsSync(join(tdir, "package.json")) && tdir !== dirname(tdir)) tdir = dirname(tdir);
      if (!existsSync(join(tdir, "package.json"))) tdir = dirname(themeFile);
      const tname = readJson(join(tdir, "package.json"))?.["name"];
      const themeName = typeof tname === "string" ? tname : undefined;
      const prefix = await themePrefix(tdir);
      const configs = CONFIG_FILES.filter((f) => existsSync(join(a.dir, f)));
      const own_ = themeFileIn(a.dir);
      // the theme the app builds: the first of its config, else its own theme file, else the shared one
      let actual: string;
      if (configs.length > 0) {
        changes.push({ kind: "keep", path: configs[0]!, reason: "a config exists: kept" });
        const c = await readFoundConfig(a.dir);
        actual = c?.file ?? own_ ?? themeFile;
        const names = readJson(join(a.dir, "package.json"))?.["name"];
        const derived = (c?.prefix ?? (() => { const r = resolveConfig({}, { dir: a.dir, packageJson: typeof names === "string" ? { name: names } : {}, defaultTheme: "./theme.ts" }); return r.prefixSuggestion ?? r.config?.prefix; })());
        if (derived !== undefined && derived !== prefix) changes.push({ kind: "warn", what: `${pathIn(cwd, a.dir)}/${configs[0]} is kept, and its prefix is ${JSON.stringify(derived)}: the theme package's is ${JSON.stringify(prefix)}, so this app prints other classes than the apps that write it` });
      } else {
        actual = own_ ?? themeFile;
        const rel = dotted(posixRelative(a.dir, actual)!);
        writes.set("refract.config.ts", appConfigText(core, prefix, rel));
        changes.push({ kind: "write", path: "refract.config.ts", what: `prefix ${JSON.stringify(prefix)} (the theme package's), theme ${rel}${own_ !== undefined ? " (the app's own theme)" : ""}` });
      }
      const sharedTheme = outside(a.dir, actual);
      if (!sharedTheme && tdir !== a.dir && !reaches(actual, tdir, themeName)) changes.push({ kind: "warn", what: `${pathIn(cwd, a.dir)}: its theme ${pathIn(cwd, actual)} does not import the theme package ${themeName ?? pathIn(cwd, tdir)}: the shared theme is not part of what this app builds` });
      else if (sharedTheme && resolve(actual) !== resolve(themeFile) && configs.length > 0) changes.push({ kind: "warn", what: `${pathIn(cwd, a.dir)}: its config points at ${pathIn(cwd, actual)}, not at the theme package ${themeName ?? pathIn(cwd, tdir)}` });
      const { framework, router } = detectFramework(a.dir, a.pkg);
      let themeDep: { name: string; spec: string } | undefined;
      if (themeName !== undefined && tdir !== a.dir) themeDep = { name: themeName, spec: workspaceSpec({ cwd: a.dir, pkg: a.pkg, manager: m.manager, ...(m.root !== undefined && { root: m.root }) }) };
      else if (tdir !== a.dir) changes.push({ kind: "warn", what: `the theme package ${pathIn(cwd, tdir)} has no name: ${pathIn(cwd, a.dir)} cannot depend on it, so a task runner sees no edge` });
      const buildInputs = [...new Set([actual, themeFile, join(a.dir, "refract.config.ts")])];
      const w = await planApp({ cwd: a.dir, pkg: a.pkg, framework, ...(router !== undefined && { router }), manager: m.manager, exec: execOf(m.manager), ...(m.root !== undefined && { root: m.root }), ...(hooks.noTypescript === true && { noTypescript: true }), ...(sharedTheme && { sharedTheme: true }), ...(themeDep !== undefined && { themeDep }), buildInputs }, styled ? { css: listed!.includes("css"), styled } : undefined);
      wired(w.items, changes);
      for (const [k, v] of w.files) writes.set(k, v);
      // `pnpm deploy` drops the gitignored output unless the app's `files` lists it
      if (m.manager === "pnpm" && m.root !== undefined) {
        const d = planDeployFiles({ cwd: a.dir, pkg: a.pkg }, (await outInfo(a.dir, a.pkg)).outDir ?? "refract", writes, writes.has("refract.config.ts"));
        wired(d.items, changes);
        for (const [k, v] of d.files) writes.set(k, v);
      }
      out.push({ path: pathIn(cwd, a.dir), role: "app", framework, packageManager: m.manager, prefix, changes, writes, ...(install !== undefined && { install }), ...(runtime !== undefined && { runtime }) });
    }
    groupInstalls(out);
    return out;
  };

  const plans = await plan();
  // a task runner caches by declared outputs: the app's folder is gitignored, so it is declared (printed, never edited)
  const extra: Change[] = [];
  for (const r of new Set(appArgs.map((a) => workspaceRootAbove(a.dir)).filter((x): x is string => x !== undefined))) {
    const apps = appArgs.filter((a) => workspaceRootAbove(a.dir) === r).map((a) => pathIn(cwd, a.dir));
    if (existsSync(join(r, "turbo.json"))) extra.push({ kind: "not-yet", what: `${pathIn(cwd, join(r, "turbo.json"))}: add "refract/**" to the outputs of the build task (an app's build writes ./refract/, which the cache restores: ${apps.join(", ")})`, step: STEP });
    if (existsSync(join(r, "nx.json"))) extra.push({ kind: "not-yet", what: `${pathIn(cwd, join(r, "nx.json"))}: add "{projectRoot}/refract" to the outputs of the build target (targetDefaults.build.outputs; ${apps.join(", ")})`, step: STEP });
  }
  const at = (p: PackagePlan, rel: string): string => (p.path === "." ? rel : `${p.path}/${rel}`);
  const shown = (p: PackagePlan): Change[] => p.changes.map((c) => (c.kind === "write" || c.kind === "edit" ? { ...c, path: at(p, c.path) } : c.kind === "keep" && c.path !== undefined ? { ...c, path: at(p, c.path) } : c));
  const flat = [...plans.flatMap(shown), ...extra];
  const nothingToDo = plans.every((p) => p.writes.size === 0 && p.install === undefined && p.runtime === undefined);
  const warnings = flat.filter((c) => c.kind === "warn").length;
  const result: Record<string, unknown> = {
    monorepo: true,
    packageManager: plans[0]!.packageManager,
    packages: plans.map((p) => ({ path: p.path, role: p.role, ...(p.framework !== undefined && { framework: p.framework }), packageManager: p.packageManager, ...(p.prefix !== undefined && { prefix: p.prefix }), changes: shown(p) })),
    changes: flat,
    dryRun: flags.dryRun,
    ...(nothingToDo && warnings === 0 && { nothingToDo: true }),
    ...(warnings > 0 && { warnings }),
  };
  const heading = (p: PackagePlan): string => `${p.path}  (${p.role === "theme" ? "theme package" : p.role === "dependent" ? "dependent package" : `app: ${p.framework === "next" ? "Next.js" : (NAMES[p.framework!] ?? (p.framework === "vite" ? "Vite" : "a plain project"))}`}, ${p.packageManager}${p.prefix !== undefined ? `, prefix: ${p.prefix}` : ""})`;
  if (!ctx.json) {
    io.stdout.write(`refract init: ${nothingToDo ? `nothing to ${warnings > 0 ? "change" : "do"}: everything is present\n` : "a monorepo\n"}${plans.map((p) => `${heading(p)}\n${shown(p).map((c) => `  ${describe(c)}`).join("\n")}\n`).join("")}${extra.map((c) => `${describe(c)}\n`).join("")}`);
    if (flags.dryRun) io.stdout.write("dry run: nothing installed or written\n");
  }
  if (flags.dryRun || nothingToDo) return ctx.json ? ctx.finish(0, [], result) : 0;

  // install: one command per package (one for all packages that take the same list, where the manager allows it)
  const run = hooks.run ?? spawnRun;
  for (const one of plans.flatMap((p) => [p.install, p.runtime]).filter((x): x is InstallPlan => x !== undefined)) {
    let code: number;
    try {
      code = await run(one.cmd, one.args, one.cwd, io.stderr);
    } catch {
      code = 127;
    }
    if (code !== 0) return ctx.finish(1, [msg("cli.init-install-failed", `${one.display} failed (exit ${code})`, `run it by hand: ${one.display}, then run refract init again; no file was written`)], result);
  }
  // write: planned again from the files now, since the installs changed the package.json files
  const written: string[] = [];
  try {
    for (const p of await plan()) {
      const dir = resolve(cwd, p.path);
      for (const [rel, text] of p.writes) {
        mkdirSync(dirname(join(dir, rel)), { recursive: true });
        writeFileSync(join(dir, rel), text);
        written.push(at(p, rel));
      }
    }
  } catch (e) {
    return ctx.finish(1, [msg("cli.init-write-failed", `could not write: ${e instanceof Error ? e.message : String(e)}${written.length > 0 ? ` (written before it: ${written.join(", ")})` : " (nothing was written)"}`, "fix the folder or its permissions, then run refract init again: it keeps what exists")], result);
  }
  if (!ctx.json && written.length > 0) io.stdout.write(`wrote ${written.join(", ")}\n`);
  // the first build of each app, as a single app's init runs it; an app whose packages are not installed (nothing resolves them yet) is left to its install
  const exec = execOf(plans[0]!.packageManager);
  const builds: Record<string, unknown> = {};
  let failed = false;
  for (const p of plans) {
    if (p.role !== "app") continue;
    const dir = resolve(cwd, p.path);
    if (!installedOk(dir, core, own.range) || !installedOk(dir, adapterPkg, own.range)) {
      if (!ctx.json) io.stdout.write(`${p.path}: not built: install its packages first, then run \`${exec} refract build\` there\n`);
      continue;
    }
    const first = await ctx.build(ctx.json, dir);
    if (ctx.json) builds[p.path] = first.envelope;
    if (first.code !== 0) failed = true;
  }
  if (ctx.json) result["builds"] = builds;
  if (failed) {
    if (ctx.json) return ctx.finish(1, [], result);
    io.stderr.write(`files written; fix the error above, then run \`${exec} refract build\` in the app\n`);
    return 1;
  }
  if (!ctx.json) {
    io.stdout.write(`each app builds its own ./refract/ folder: its prepare and prebuild scripts keep it fresh (or run \`${exec} refract build\` in it); the theme package's \`prepare\` writes theme.tokens.d.ts and the declarations, and an app's \`refract dev\` keeps that theme's token types fresh while you edit\nthe variable names an app reads are listed by \`${listCommand(exec)}\` and in the "tokens" of the manifest.json in its ./refract/ folder; an unknown one in its CSS is a \`check.unknown-variable\` warning with the nearest name\n`);
    for (const c of flat) if (c.kind === "not-yet") io.stdout.write(`${describe(c)}\n`);
  }
  return ctx.finish(0, [], result);
}

export async function runInit(args: readonly string[], io: InitIo, ctx: InitCtx): Promise<number> {
  const flags = parseFlags(args);
  if (typeof flags === "string") return ctx.finish(2, [msg("cli.usage", flags, "run refract init --help for the options")]);
  const { cwd } = io;
  const hooks = io.init ?? {};
  const own = ownPackage();
  if (flags.theme !== undefined || flags.apps.length > 0) return runMonorepo(flags, io, ctx, own, hooks);
  const unknown = flags.adapters.filter((a) => ADAPTERS[a] === undefined);
  if (unknown.length > 0)
    return ctx.finish(2, [msg("cli.init-adapter", `no package for the adapter ${unknown.map((a) => JSON.stringify(a)).join(", ")} in this version (usable now: ${Object.keys(ADAPTERS).join(", ")}; react-native, swift and kotlin are not built yet)`, "run refract init --adapter css,scss,styled-components,json,dtcg with the ones you want, and add another adapter when its package exists")]);
  const pkgFile = join(cwd, "package.json");
  if (!existsSync(pkgFile)) return ctx.finish(2, [msg("cli.init-no-package", "no package.json in this folder", "run `npm init -y` first, then refract init")]);
  const pkg = readJson(pkgFile);
  if (pkg === undefined) return ctx.finish(2, [msg("cli.init-no-package", "package.json is not a JSON object", "fix package.json, then run refract init")]);

  const { framework, router } = detectFramework(cwd, pkg);
  const { manager, yarnPnp, isRoot } = detectManager(cwd, hooks.userAgent ?? process.env["npm_config_user_agent"]);
  if (isRoot && framework === "plain") {
    const apps = workspaceApps(cwd);
    return ctx.finish(2, [msg("cli.init-workspace-root", `this folder is a workspace root, not an app${apps.length > 0 ? ` (folders found: ${apps.join(", ")})` : ""}`, `run refract init in the app folder${apps.length > 0 ? `: cd ${apps[0]} && refract init` : ""}, or name the packages from here: refract init --theme packages/ui --app ${apps[0] ?? "apps/web"}`)]);
  }
  // a config here that points at another package's theme: this is an app of a monorepo, and a re-run of `--app` repairs its wiring (step 198a)
  if ((await linkedTheme(cwd)) !== undefined) return runMonorepo({ ...flags, apps: ["."] }, io, ctx, own, hooks);
  const exec = execOf(manager);
  const themeFile = `theme.${flags.themeFormat}` as (typeof THEME_FILES)[number];
  const esm = pkg["type"] === "module";
  const theme = flags.starter ? starterThemeText(own.name, flags.themeFormat, esm) : themeText(own.name, flags.themeFormat, esm);

  // the prefix, as the build derives it (ADR 0006 decision 1, Q608); a name that gives none comes back as a suggestion to write to a config
  const pkgName = typeof pkg["name"] === "string" ? pkg["name"] : undefined;
  const resolved = resolveConfig({}, { dir: cwd, packageJson: pkgName !== undefined ? { name: pkgName } : {}, defaultTheme: "./theme.ts" });
  const configPrefix = resolved.prefixSuggestion;
  let prefix: { value: string; from: "package" | "fallback" | "config"; name?: string };
  if (configPrefix !== undefined) prefix = { value: configPrefix, from: "config", name: pkgName! };
  else if (resolved.config !== undefined) prefix = { value: resolved.config.prefix, from: resolved.config.prefixFrom === "fallback" ? "fallback" : "package", ...(pkgName !== undefined && { name: pkgName }) };
  else prefix = { value: "rf", from: "fallback" };

  // existing files
  const themes = THEME_FILES.filter((f) => existsSync(join(cwd, f)));
  const configs = CONFIG_FILES.filter((f) => existsSync(join(cwd, f)));
  const others = themes.filter((f) => f !== themeFile);
  // the adapters a kept config lists. An app on `scss` is wired by its config: a re-run without the flag adds no CSS, and a flag the config lacks wires no Sass
  const kept = configs.length > 0 ? await configAdapters(cwd) : undefined;
  if (!flags.adapterGiven && kept?.some((a) => a === "scss" || a === "styled-components") === true) flags.adapters = kept.filter((a) => ADAPTERS[a] !== undefined);
  const withScss = kept !== undefined ? kept.includes("scss") : flags.adapters.includes("scss");
  const withStyled = kept !== undefined ? kept.includes("styled-components") : flags.adapters.includes("styled-components");
  const withCss = (withScss || withStyled || flags.adapters.includes("styled-components")) && kept !== undefined ? kept.includes("css") : flags.adapters.includes("css");
  const adapterPkgs = flags.adapters.map((a) => ADAPTERS[a]!);
  if (flags.force && themes.includes(themeFile) && others.length > 0) return ctx.finish(2, [msg("cli.init-exists", `${others.join(" and ")} exists next to the ${themeFile} init would replace: two theme files fail the build`, `remove ${others.join(" and ")}, or run refract init without --force`)]);
  const replace = flags.force && themes.includes(themeFile);
  const themeKept = themes.length > 0 && !replace;
  if (flags.force && themes.length > 0 && !themes.includes(themeFile)) return ctx.finish(2, [msg("cli.init-exists", `${themes[0]} exists: init writes ${themeFile}, and two theme files fail the build`, `remove ${themes[0]}, or run refract init without --force`)]);

  // the change list
  const changes: Change[] = [];
  // a kept theme is not rewritten, so the starter is not started from (its partials would not build against a theme that does not extend it): a line says so below
  const starterOn = flags.starter && !themeKept;
  const wanted = [own.name, ...adapterPkgs, ...(needsVitePlugin(cwd, pkg, framework) ? [VITE_PLUGIN] : []), ...(needsNextPlugin(framework, cwd, pkg) ? [NEXT_PLUGIN] : []), ...(starterOn ? [STARTER] : [])];
  const have = deps(pkg);
  const missing: string[] = [];
  for (const n of wanted) {
    const range = rangeOf(n, own.range);
    if (have[n] !== undefined && satisfies(have[n], range) && (yarnPnp || installedOk(cwd, n, range))) changes.push({ kind: "keep", package: n, reason: "present" });
    else missing.push(n);
  }
  // `sass` is the adapter's optional peer: installed with the rest when the project has no compiler of its own
  let sassWarning: string | undefined;
  if (flags.adapters.includes("scss")) {
    const compiler = ["sass", "sass-embedded"].find((n) => have[n] !== undefined);
    if (compiler !== undefined) {
      changes.push({ kind: "keep", package: compiler, reason: "present" });
      // init changes no dependency of the project's: an old compiler is a warning
      let installed: string | undefined;
      for (let dir = cwd; installed === undefined; dir = dirname(dir)) {
        const v = readJson(join(dir, "node_modules", compiler, "package.json"))?.["version"];
        if (typeof v === "string") installed = v;
        if (dir === dirname(dir)) break;
      }
      const old = !reachesSass(have[compiler]!) ? `${compiler} ${JSON.stringify(have[compiler])}` : installed !== undefined && !reachesSass(installed) ? `the installed ${compiler} ${installed}` : undefined;
      if (old !== undefined) sassWarning = `${old} is older than the Sass theme needs (1.50.0): set ${compiler} to ${JSON.stringify(SASS_RANGE)} and install it (init changes no dependency of yours)`;
    } else missing.push("sass");
  }
  // styled-components is what the app's own code runs on: a dependency, never a dev one. One that is declared is kept (too old a one is the wiring's to say)
  let runtime: string | undefined;
  // a kept config that does not list it gets no library (the warning says to list it), and an app init can't wire gets none either
  if (withStyled && styledBlocked(cwd, pkg) === undefined) {
    const all = { ...have, ...(pkg["peerDependencies"] as Record<string, string> | undefined) };
    if (all["styled-components"] !== undefined) changes.push({ kind: "keep", package: "styled-components", reason: "present" });
    else runtime = "styled-components";
  }
  const install = installCommand(manager, missing.map((n) => `${n}@${rangeOf(n, own.range)}`));
  if (missing.length > 0) changes.push({ kind: "install", command: install.display, packages: missing });
  const runtimeInstall = runtime === undefined ? undefined : installCommand(manager, [`${runtime}@${rangeOf(runtime, own.range)}`], true);
  if (runtimeInstall !== undefined) changes.push({ kind: "install", command: runtimeInstall.display, packages: [runtime!] });
  // the config (R66): always written, holding what init chose; an existing one is kept
  const configFile = `refract.config.${flags.configFormat}`;
  const themeInConfig = themeKept ? themes[0]! : themeFile;
  if (configs.length === 0) changes.push({ kind: "write", path: configFile, what: `themes ./${themeInConfig}, adapters ${flags.adapters.join(", ")}${configPrefix !== undefined ? `; prefix ${JSON.stringify(configPrefix)}: the package name ${JSON.stringify(pkgName)} gives none` : ""}` });
  else changes.push({ kind: "keep", path: configs[0]!, reason: "a config exists: kept" });
  let backup: string | undefined;
  if (themeKept) changes.push({ kind: "keep", path: themes[0]!, reason: "exists: kept" });
  else {
    if (replace) {
      let n = 1;
      backup = `${themeFile}.bak`;
      while (existsSync(join(cwd, backup))) backup = `${themeFile}.bak${++n}`;
      changes.push({ kind: "write", path: backup, what: "a copy of the theme being replaced" });
    }
    changes.push({ kind: "write", path: themeFile, what: (flags.starter ? "extends the starter, a brand seed" : "values only") + (replace ? ", replaces the existing file" : "") });
  }
  let starter = starterOn ? loadStarter(cwd) : undefined;
  if (starterOn) {
    if (starter === undefined) changes.push({ kind: "write", path: "src/components/*.theme.ts", what: "the starter's components, listed once the package is installed" });
    else
      for (const t of starter.templates) {
        const rel = `src/components/${t}`;
        changes.push(existsSync(join(cwd, rel)) ? { kind: "keep", path: rel, reason: "exists: kept" } : { kind: "write", path: rel, what: "starter component" });
      }
  }
  const built = existsSync(join(cwd, LEDGER));
  const place = (framework === "next" ? `Next.js (${router} router)` : NAMES[framework] ?? (framework === "vite" ? "Vite" : framework === "library" ? "a headless library" : "a plain project")) + `, ${manager}${yarnPnp ? " (Yarn PnP)" : ""}`;
  const prefixLine = `prefix: ${prefix.value} (${prefix.from === "package" ? `from the package name ${JSON.stringify(prefix.name)}` : prefix.from === "config" ? `written to ${configs[0] ?? configFile}: the package name ${JSON.stringify(prefix.name)} gives none` : "no package name: the default"})${withCss || withScss || withStyled ? `: your CSS variables are named --${prefix.value}-…` : ""}; set \`prefix\` in ${configs[0] ?? configFile} to change it`;
  const base = { framework, ...(router !== undefined && { router }), packageManager: manager, ...(yarnPnp && { yarnPnp: true }), prefix: { value: prefix.value, from: prefix.from } };
  // the app wiring: planned from the files as they are, written below with the rest
  let wiredFiles = new Map<string, string>();
  let wired = false;
  const todo: Change[] = [];
  if (sassWarning !== undefined) todo.push({ kind: "warn", what: sassWarning });
  const wireBase = (from: Record<string, unknown>): WireInput => ({ cwd, pkg: from, framework, jobScripts: true, ...(!withCss && !withScss && !withStyled && { noCss: true }), ...(router !== undefined && { router }), manager, exec, ...(hooks.noTypescript === true && { noTypescript: true }) });
  const wanting: Wanted | undefined = withScss || withStyled ? { css: withCss, sass: withScss, styled: withStyled } : undefined;
  if (framework !== "library") {
    const plan = await planApp({ ...wireBase(pkg), ...(configs.length === 0 && { writesConfig: true }) }, wanting);
    wiredFiles = plan.files;
    wired = true;
    for (const it of plan.items) {
      if (it.kind === "not-yet") todo.push({ kind: "not-yet", what: it.what, step: STEP });
      else if (it.kind === "warn") todo.push(it);
      else changes.push(it);
    }
    if (!withCss && !withScss && !withStyled) todo.push(...notYet(framework, router, cwd, kept ?? flags.adapters, ((await readFoundConfig(cwd))?.out ?? "refract").replace(/^\.\//, ""), hasScript(pkg, "build")));
  } else todo.push(...notYet(framework, router, cwd, kept ?? flags.adapters, ((await readFoundConfig(cwd))?.out ?? "refract").replace(/^\.\//, ""), hasScript(pkg, "build")));
  // a re-run with a flag that differs from what exists: the file is kept, so each flag not applied is a line saying the edit to make
  if (themeKept && flags.themeFormatGiven && themes[0] !== themeFile) todo.push({ kind: "warn", what: `--theme-format ${flags.themeFormat} not applied: ${themes[0]} exists and is kept; to change the format, move it to ${themeFile} and point \`themes\` in ${configs[0] ?? configFile} at it` });
  if (themeKept && flags.starter) todo.push({ kind: "warn", what: `--starter not applied: ${themes[0]} exists and is kept; to start from the starter add \`extends\` (the starter's package ${STARTER}) to it, or run refract init --starter --force` });
  if (configs.length > 0 && flags.configFormatGiven && configs[0] !== configFile) todo.push({ kind: "warn", what: `--config-format ${flags.configFormat} not applied: ${configs[0]} exists and is kept; to change the format, rewrite it as ${configFile} and delete it` });
  if (configs.length > 0 && flags.adapterGiven) {
    const absent = flags.adapters.filter((a) => kept?.includes(a) !== true);
    if (absent.length > 0) todo.push({ kind: "warn", what: `--adapter ${absent.join(",")} not applied to ${configs[0]}: it exists and is kept; add ${absent.map((a) => JSON.stringify(a)).join(", ")} to its \`adapters\`, then run refract init again` });
  }
  const nothingToDo = !flags.force && themeKept && built && changes.every((c) => c.kind === "keep");
  const warnings = todo.filter((c) => c.kind === "warn").length;
  if (nothingToDo) {
    if (!ctx.json) {
      io.stdout.write(`nothing to ${warnings > 0 ? "change" : "do"}: ${themes[0]} exists, the packages are installed and ./refract/ is built\n${changes.filter((c) => c.kind === "keep" && c.path !== themes[0] && c.package === undefined).map((c) => `  ${describe(c)}\n`).join("")}${todo.map((c) => `${describe(c)}\n`).join("")}`);
    }
    return ctx.finish(0, [], { ...base, changes: [...changes, ...todo], ...(warnings === 0 && { nothingToDo: true }), ...(warnings > 0 && { warnings }) });
  }
  changes.push({ kind: "build", command: "refract build" });
  changes.push(...todo);

  const result: Record<string, unknown> = { ...base, changes, dryRun: flags.dryRun, ...(warnings > 0 && { warnings }) };
  if (!ctx.json) {
    io.stdout.write(`refract init: ${place}\n${prefixLine}\nchanges:\n${changes.filter((c) => c.kind !== "not-yet").map((c) => `  ${describe(c)}`).join("\n")}\n`);
    if (flags.dryRun) io.stdout.write(`${changes.filter((c) => c.kind === "not-yet").map((c) => `${describe(c)}\n`).join("")}dry run: nothing installed or written\n`);
  }
  if (flags.dryRun) return ctx.json ? ctx.finish(0, [], result) : 0;

  // install
  for (const one of [...(missing.length > 0 ? [install] : []), ...(runtimeInstall !== undefined ? [runtimeInstall] : [])]) {
    const run = hooks.run ?? spawnRun;
    let code: number;
    try {
      code = await run(one.cmd, one.args, cwd, io.stderr);
    } catch {
      code = 127;
    }
    if (code !== 0) return ctx.finish(1, [msg("cli.init-install-failed", `${one.display} failed (exit ${code})`, `run it by hand: ${one.display}, then run refract init again; nothing was written`)], result);
  }
  // the starter's templates, read from the package (this CLI's copy or the installed one)
  if (starterOn) {
    starter = loadStarter(cwd);
    if (starter === undefined) return ctx.finish(1, [msg("cli.init-starter-missing", `${STARTER} is not resolvable from this project or from refract: its component templates cannot be copied`, `install ${STARTER}, then run refract init --starter again; nothing was written`)], result);
  }
  // write
  const written: string[] = [];
  try {
    const put = (rel: string, text: string): void => {
      mkdirSync(dirname(join(cwd, rel)), { recursive: true });
      writeFileSync(join(cwd, rel), text);
      written.push(rel);
    };
    if (backup !== undefined) {
      copyFileSync(join(cwd, themeFile), join(cwd, backup));
      written.push(backup);
    }
    if (configs.length === 0) put(configFile, configText(own.name, flags.configFormat, themeInConfig, flags.adapters, configPrefix, esm));
    if (!themeKept) put(themeFile, theme);
    if (starter !== undefined)
      for (const t of starter.templates) {
        const rel = `src/components/${t}`;
        if (!existsSync(join(cwd, rel))) put(rel, readFileSync(join(starter.dir, basename(t)), "utf8"));
      }
    // planned again from the files now: the install changed package.json since the plan above
    if (wiredFiles.size > 0 && framework !== "library") wiredFiles = (await planApp(wireBase(readJson(pkgFile) ?? pkg), wanting)).files;
    for (const [rel, text] of wiredFiles) put(rel, text);
  } catch (e) {
    return ctx.finish(1, [msg("cli.init-write-failed", `could not write: ${e instanceof Error ? e.message : String(e)}${written.length > 0 ? ` (written before it: ${written.join(", ")})` : " (nothing was written)"}`, "fix the folder or its permissions, then run refract init again: it keeps what exists")], result);
  }
  if (!ctx.json && written.length > 0) io.stdout.write(`wrote ${written.join(", ")}\n`);

  // the first build
  const first = await ctx.build(ctx.json);
  if (ctx.json) result["build"] = first.envelope;
  if (first.code !== 0) {
    if (ctx.json) return ctx.finish(1, [], result);
    io.stderr.write(`files written; fix the error above, then run \`${exec} refract build\`\n`);
    return 1;
  }
  // the build says whether the theme has font faces (`fonts.css`, ADR 0002 decision 9): a theme kept from before has them, a new one has none. The wiring is planned again from the files now, so it links the fonts beside the theme's sheet
  if (wiredFiles.size > 0 && framework !== "library") {
    const again = (await planApp(wireBase(readJson(pkgFile) ?? pkg), wanting)).files;
    const more = [...again].filter(([rel, text]) => readFileSync(join(cwd, rel), "utf8") !== text);
    for (const [rel, text] of more) {
      writeFileSync(join(cwd, rel), text);
      written.push(rel);
    }
    if (!ctx.json && more.length > 0) io.stdout.write(`wrote ${more.map(([rel]) => rel).join(", ")} (the theme's font faces)\n`);
  }
  // a theme whose parts wrap a library's components: the styled modules import it, so the app needs it installed
  if (withStyled && !ctx.json) {
    const peers = readJson(join(cwd, (await outInfo(cwd, pkg)).outDir ?? "refract", "manifest.json"))?.["peers"];
    const absent = Object.entries(typeof peers === "object" && peers !== null ? (peers as Record<string, string>) : {}).filter(([n]) => !["react", "react-dom", "styled-components"].includes(n) && deps(readJson(pkgFile) ?? pkg)[n] === undefined);
    if (absent.length > 0) io.stdout.write(`do this yourself for now: your theme's parts wrap ${absent.map(([n]) => n).join(", ")}, which the styled modules import: install ${absent.map(([n, r]) => `${n}@${r}`).join(" ")}\n`);
  }
  const sassInfo = withScss ? await outInfo(cwd, pkg) : {};
  // the indented syntax takes no semicolon
  const indented = withScss && rootStylesheet({ cwd, pkg, framework, ...(router !== undefined && { router }), ...(sassInfo.outDir !== undefined && { outDir: sassInfo.outDir }) })?.syntax === "sass";
  const sassUse = apiLine(sassInfo.link?.name ?? sassInfo.published?.name ?? sassInfo.outDir ?? "refract", prefix.value, indented ? "" : ";");
  const styledFrom = withStyled ? `${(await planApp(wireBase(readJson(pkgFile) ?? pkg), wanting)).alias === true ? "@refract-theme" : "./refract"}/styled` : "";
  // the command that keeps the output fresh is one init wrote: the wrapped dev, else theme:dev, else the watch itself
  const finalScripts = ((): Record<string, unknown> => {
    const sc = readJson(pkgFile)?.["scripts"];
    return typeof sc === "object" && sc !== null ? (sc as Record<string, unknown>) : {};
  })();
  const runScript = (n: string): string => (manager === "yarn" ? `yarn ${n}` : `${manager} run ${n}`);
  const viteWired = (framework === "vite" && (await viteConfigHasPlugin(cwd))) || (framework === "next" && (await nextConfigHasPlugin(cwd)));
  const watchCmd = typeof finalScripts["dev"] === "string" && (/^\s*refract\s+dev\b/.test(finalScripts["dev"]) || viteWired) ? runScript("dev") : typeof finalScripts["theme:dev"] === "string" ? runScript("theme:dev") : `${exec} refract build --watch`;
  const buildsBefore = [finalScripts["prebuild"], finalScripts["build"]].some((v) => typeof v === "string" && /\brefract\s+build\b/.test(v));
  if (!ctx.json) {
    const jobs = changes.filter((c): c is Extract<Change, { kind: "edit" }> => c.kind === "edit" && c.path === "package.json" && c.what.startsWith("script "));
    for (const c of jobs) io.stdout.write(`script ${c.what.slice(7)}: ${SCRIPT_JOBS[c.what.slice(7)] ?? "added"}\n`);
    for (const c of changes) if (c.kind === "not-yet") io.stdout.write(`${describe(c)}\n`);
    if (wired && buildsBefore) io.stdout.write(`note: \`${manager} ${manager === "npm" ? "ci && npm run build" : "install && " + manager + " run build"}\` builds twice, once from the install script and once before the build script; the second is cheap (nothing changed, nothing written)\n`);
    io.stdout.write(`the variable names (--${prefix.value}-…) are listed by \`${listCommand(exec)}\` and in the "tokens" of the manifest.json beside the output; an unknown one in your CSS is a \`check.unknown-variable\` warning with the nearest name\nnext: run \`${watchCmd}\` to keep the output and token types fresh${withCss ? `, and use var(--${prefix.value}-…) in your CSS` : ""}${withScss ? `${withCss ? "; in your Sass files" : ", and in your Sass files"} add \`${sassUse}\`` : ""}${withStyled && styledBlocked(cwd, pkg) === undefined ? `; import components from \`${styledFrom}\`` : ""}\n`);
    // the build printed its own counts line: init adds none
    return 0;
  }
  return ctx.finish(0, [], result);
}
