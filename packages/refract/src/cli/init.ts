// init: `refract init` (step 194b, M1.T8.S4b; ADR 0006 decision 1 as amended by Q1089, decision 2's theme block and "Co-located partials", decision 4's first bullet). In an app folder it detects the framework and the
// package manager, prints the change list, and then (not with `--dry-run`) installs what is missing (the core and the CSS adapter as dev dependencies), writes a tiny values-only `theme.ts` (or, with `--starter`, a theme
// that extends the starter plus the five component partials in `src/components/`), writes no config for one theme printed to CSS (Q278, Q1082), runs the first build into `./refract/`, and prints the prefix, the command
// to keep the output fresh and the lines the app still needs. The app wiring (step 197, M1.T8.S15) is planned in `wire.ts`: for a single app built to CSS the scripts (`prepare`, `prebuild`, `pretypecheck`, `theme:build`, the `dev`
// wrapper), the `@refract-theme` alias and the token types in the tsconfig, `resolve.alias` for Vite, the CSS import, the ignores and `sort-keys` are each listed with the lines they add before anything is written (`--dry-run`
// writes nothing), and a re-run finds them "present" and changes nothing. What could not be wired (an unknown entry, a config of another shape) stays a "do this yourself for now" line naming the file. Other adapters and
// headless libraries keep the old printed lines; monorepos (`--theme`/`--app`), SCSS and styled-components wiring and the unlayered-rules warning are M1.T8.S5's.
//
// Rules decided here:
//  - Detection reads files only and never runs the app. Next.js (`next`; router `app` when `app/` or `src/app/` exists, else `pages`), Astro, Nuxt, SvelteKit, Remix and Angular by their dependency (named in the output: the
//    import is the user's for now), Vite (`vite` or a `vite.config.*`, unless the package has `exports` and no `index.html`: that is a library), a headless library (`exports`, or a peer dependency on a UI framework; `main`
//    alone is what `npm init -y` writes, so it is plain), else plain.
//  - The package manager is read where the project says it: in the folder (the `packageManager` field, then the lockfile, `.pnp.cjs` = Yarn PnP), else in the nearest parent that is a workspace root (`workspaces` or
//    `pnpm-workspace.yaml`) with the same rule, else `npm_config_user_agent`, else npm. The install runs in the app folder with that manager. A workspace root that is not itself an app is exit 2 naming the app folders.
//  - The packages are this repo's own names at this core's version (`^<version>`): the core, the CSS adapter (or the one `--adapter` names) and, with `--starter`, the starter. A package is "present" when a dependency list
//    names it at a satisfying version and `node_modules` (this folder or a parent; Yarn PnP has none, so the list alone) holds a satisfying copy; else it is installed. The install goes through `MainOptions.init.run`
//    (tests never install); the real one spawns without a shell and sends the child's stdout to stderr, so `--json` keeps stdout for the envelope. A failure is exit 1 naming the command; nothing is written after it.
//  - An existing theme file is kept (Q1089): a re-run installs what is missing, builds and prints the next steps, so a fresh clone or a run that stopped halfway is repaired by running `init` again. Everything present and
//    built is "nothing to do", exit 0. `--force` replaces `theme.ts` after saving `theme.ts.bak` (`.bak2` …), never a config; another theme file next to it is exit 2 (two theme files fail the build).
//  - A config is written for `--adapter json` (`adapters: [{ use }]`; `scss`, `styled-components` and the rest have no working package yet: exit 2) and when the package name gives no usable prefix (the value comes from
//    `resolveConfig`'s `prefixSuggestion`). An existing config is kept, never replaced.
//  - `--starter`: the five templates come from the starter's own `templates` and `templatesDir` exports, resolved from this package's location first and then the project (so Yarn PnP, which has no `node_modules`, still
//    finds a starter this CLI ships with); neither resolving after the install is exit 1 (`cli.init-starter-missing`).
//  - The change list is printed before any write or install; `--json` gives `{ framework, router?, packageManager, prefix, changes }` (plus `dryRun`, `yarnPnp`, `build`) and the plan's step ids; the text never names a plan
//    step. Init never prompts. A write error (a file where a folder goes, no permission) is exit 1, `cli.init-write-failed`, listing what was written.
//  - The first build runs in-process through `ctx.build`; a build error is exit 1 after the files are written (they stay) and the text says to fix it and run `<exec> refract build`; the closing `refract dev` line is for a
//    build that worked. Commands are printed per manager: `npx`, `pnpm exec`, `yarn`, `bunx`. The CSS line to paste names a file that exists (and a path that works before the alias is wired: relative to that file).
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveConfig } from "../config.js";
import type { Message } from "../config.js";
import { CONFIG_FILES } from "./config.js";
import { planWiring } from "./wire.js";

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
  build: (capture: boolean) => Promise<{ code: number; envelope?: unknown }>;
}

export type Framework = "next" | "astro" | "nuxt" | "sveltekit" | "remix" | "angular" | "vite" | "library" | "plain";
export type Manager = "npm" | "pnpm" | "yarn" | "bun";
export type Change =
  | { kind: "install"; command: string; packages: string[] }
  | { kind: "write"; path: string; what: string }
  | { kind: "keep"; path?: string; package?: string; reason: string }
  | { kind: "edit"; path: string; what: string; lines: string[]; created?: boolean }
  | { kind: "build"; command: string }
  | { kind: "not-yet"; what: string; step: string };

/** This package's name and version; a package.json that cannot be read is an internal error (never a made-up version). */
function ownPackage(): { name: string; version: string } {
  const j = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "package.json"), "utf8")) as { name?: string; version?: string };
  if (typeof j.name !== "string" || typeof j.version !== "string") throw new Error("refract's own package.json has no name or version");
  return { name: j.name, version: j.version };
}

/** The adapters this repo has a working package for (0.1's names, as `build` loads them); `css` is the default and needs no config. `scss` and `styled-components` are package.json stubs with no source yet (the build says
 *  `adapter.not-yet` for them), so they are refused like any other name until their steps land: add them here then. */
const ADAPTERS: Readonly<Record<string, string>> = {
  css: "@theme-registry/refract-css",
  json: "@theme-registry/refract-json",
};
const STARTER = "@theme-registry/refract-starter";
const THEME_FILES = ["theme.ts", "theme.js", "theme.json"] as const;
const UI_PEERS = ["react", "react-dom", "vue", "svelte", "solid-js", "preact", "lit", "@angular/core"];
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
  const workspace = pnpmWorkspace || (pkg !== undefined && pkg["workspaces"] !== undefined);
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
/** The install command for packages (name with range): the plain manager name and its arguments, and the text shown. */
export function installCommand(manager: Manager, packages: readonly string[]): { cmd: string; args: string[]; display: string } {
  const args = [...INSTALL[manager], ...packages];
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

/** ADR 0006 decision 2's block. */
export function themeText(core: string): string {
  return `import type { RawThemeInput } from "${core}";

export default {
  colors: { brand: "#4c6ef5", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
} satisfies RawThemeInput;
`;
}
/** `--starter`: the starter, a brand seed, one commented dark value. */
export function starterThemeText(core: string): string {
  return `import type { RawThemeInput } from "${core}";
import starter from "${STARTER}";

// The starter derives its colours, type and spacing from a few seeds: change the brand and every role follows.
// \`refract check --list\` prints the starter's other seeds and its modes.
export default {
  format: 2,
  extends: starter,
  colors: {
    brand: "#4c6ef5",
    // a dark value is the second of a pair: surface: ["#ffffff", "#0b0b0f"],
  },
} satisfies RawThemeInput;
`;
}
const configText = (core: string, adapter: string, prefix: string | undefined): string =>
  `import type { RefractConfig } from "${core}/config";\n\nexport default {\n${prefix !== undefined ? `  prefix: ${JSON.stringify(prefix)},\n` : ""}${adapter !== "css" ? `  adapters: [{ use: ${JSON.stringify(adapter)} }],\n` : ""}} satisfies RefractConfig;\n`;

interface Flags {
  dryRun: boolean;
  starter: boolean;
  force: boolean;
  adapter: string;
}
function parseFlags(args: readonly string[]): Flags | string {
  const f: Flags = { dryRun: false, starter: false, force: false, adapter: "css" };
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--json") continue;
    else if (a === "--dry-run") f.dryRun = true;
    else if (a === "--starter") f.starter = true;
    else if (a === "--force") f.force = true;
    else if (a === "--adapter" || a.startsWith("--adapter=")) {
      const v = a === "--adapter" ? args[++i] : a.slice("--adapter=".length);
      if (v === undefined || v === "" || v.startsWith("-")) return "--adapter needs a name";
      f.adapter = v;
    } else if (["--from", "--commit", "--app", "--theme"].includes(a) || /^--(from|app|theme)=/.test(a)) return `${a.split("=")[0]} is not available yet`;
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

/** What the app still needs (M1.T8.S15's wiring): the exact line to paste for the CSS, checked against the files that exist, and the rest. */
function notYet(framework: Framework, router: "app" | "pages" | undefined, cwd: string): Change[] {
  const out: Change[] = [];
  const entry = (names: string[]): string | undefined => firstExisting(cwd, names);
  const importIn = (file: string | undefined): string => (file !== undefined ? `add \`import "${cssPath(file)}";\` to \`${file}\`` : `import "./refract/theme.css" in your app's entry (the path is relative to that file)`);
  if (framework === "next") {
    const names = router === "app" ? ["app", "src/app"].flatMap((d) => ["tsx", "jsx", "js"].map((e) => `${d}/layout.${e}`)) : ["pages", "src/pages"].flatMap((d) => ["tsx", "jsx", "js"].map((e) => `${d}/_app.${e}`));
    out.push({ kind: "not-yet", what: importIn(entry(names)), step: STEP });
  } else if (framework === "vite") out.push({ kind: "not-yet", what: importIn(entry(["tsx", "ts", "jsx", "js"].map((e) => `src/main.${e}`))), step: STEP });
  else if (framework === "library") out.push({ kind: "not-yet", what: "a library's own wiring is not available yet: the theme is written and built", step: "M3.1" });
  else if (framework === "plain") out.push({ kind: "not-yet", what: existsSync(join(cwd, "index.html")) ? 'add `<link rel="stylesheet" href="/refract/theme.css">` to `index.html` (serve the refract folder as static files)' : 'link `/refract/theme.css` from your page\'s <head>: `<link rel="stylesheet" href="/refract/theme.css">`', step: STEP });
  else out.push({ kind: "not-yet", what: `${NAMES[framework]}: add the import yourself: ${importIn(undefined)}`, step: STEP });
  out.push({ kind: "not-yet", what: "add `refract/` to .gitignore, run `refract build` before your build script, and map `@refract-theme` in your tsconfig `paths` if you want that import name", step: STEP });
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

export async function runInit(args: readonly string[], io: InitIo, ctx: InitCtx): Promise<number> {
  const flags = parseFlags(args);
  if (typeof flags === "string") return ctx.finish(2, [msg("cli.usage", flags, "run refract --help for the options")]);
  const { cwd } = io;
  const hooks = io.init ?? {};
  const own = ownPackage();
  const adapterPkg = ADAPTERS[flags.adapter];
  if (adapterPkg === undefined)
    return ctx.finish(2, [msg("cli.init-adapter", `no package for the adapter "${flags.adapter}" in this version (usable now: ${Object.keys(ADAPTERS).join(", ")}; scss, styled-components and the rest wait for their own steps)`, "run refract init without --adapter and add the adapter when its package exists")]);
  const pkgFile = join(cwd, "package.json");
  if (!existsSync(pkgFile)) return ctx.finish(2, [msg("cli.init-no-package", "no package.json in this folder", "run `npm init -y` first, then refract init")]);
  const pkg = readJson(pkgFile);
  if (pkg === undefined) return ctx.finish(2, [msg("cli.init-no-package", "package.json is not a JSON object", "fix package.json, then run refract init")]);

  const { framework, router } = detectFramework(cwd, pkg);
  const { manager, yarnPnp, isRoot } = detectManager(cwd, hooks.userAgent ?? process.env["npm_config_user_agent"]);
  if (isRoot && framework === "plain") {
    const apps = workspaceApps(cwd);
    return ctx.finish(2, [msg("cli.init-workspace-root", `this folder is a workspace root, not an app${apps.length > 0 ? ` (folders found: ${apps.join(", ")})` : ""}`, `run refract init in the app folder${apps.length > 0 ? `: cd ${apps[0]} && refract init` : ""}`)]);
  }
  const exec = execOf(manager);
  const theme = flags.starter ? starterThemeText(own.name) : themeText(own.name);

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
  const others = themes.filter((f) => f !== "theme.ts");
  if (flags.force && themes.includes("theme.ts") && others.length > 0) return ctx.finish(2, [msg("cli.init-exists", `${others.join(" and ")} exists next to the theme.ts init would replace: two theme files fail the build`, `remove ${others.join(" and ")}, or run refract init without --force`)]);
  const replace = flags.force && themes.includes("theme.ts");
  const themeKept = themes.length > 0 && !replace;
  if (flags.force && themes.length > 0 && !themes.includes("theme.ts")) return ctx.finish(2, [msg("cli.init-exists", `${themes[0]} exists: init writes theme.ts, and two theme files fail the build`, `remove ${themes[0]}, or run refract init without --force`)]);

  // the change list
  const changes: Change[] = [];
  const wanted = [own.name, adapterPkg, ...(flags.starter ? [STARTER] : [])];
  const have = deps(pkg);
  const missing: string[] = [];
  for (const n of wanted) {
    const range = `^${own.version}`;
    if (have[n] !== undefined && satisfies(have[n], range) && (yarnPnp || installedOk(cwd, n, range))) changes.push({ kind: "keep", package: n, reason: "present" });
    else missing.push(n);
  }
  const install = installCommand(manager, missing.map((n) => `${n}@^${own.version}`));
  if (missing.length > 0) changes.push({ kind: "install", command: install.display, packages: missing });
  const needConfig = flags.adapter !== "css" || configPrefix !== undefined;
  if (needConfig) {
    if (configs.length === 0) changes.push({ kind: "write", path: "refract.config.ts", what: configPrefix !== undefined ? `prefix ${JSON.stringify(configPrefix)}: the package name ${JSON.stringify(pkgName)} gives none${flags.adapter !== "css" ? `; adapter ${flags.adapter}` : ""}` : `adapter ${flags.adapter}` });
    else changes.push({ kind: "keep", path: configs[0]!, reason: "a config exists: kept" });
  }
  let backup: string | undefined;
  if (themeKept) changes.push({ kind: "keep", path: themes[0]!, reason: "exists: kept" });
  else {
    if (replace) {
      let n = 1;
      backup = "theme.ts.bak";
      while (existsSync(join(cwd, backup))) backup = `theme.ts.bak${++n}`;
      changes.push({ kind: "write", path: backup, what: "a copy of the theme being replaced" });
    }
    changes.push({ kind: "write", path: "theme.ts", what: (flags.starter ? "extends the starter, a brand seed" : "values only") + (replace ? ", replaces the existing file" : "") });
  }
  let starter = flags.starter ? loadStarter(cwd) : undefined;
  if (flags.starter) {
    if (starter === undefined) changes.push({ kind: "write", path: "src/components/*.theme.ts", what: "the starter's components, listed once the package is installed" });
    else
      for (const t of starter.templates) {
        const rel = `src/components/${t}`;
        changes.push(existsSync(join(cwd, rel)) ? { kind: "keep", path: rel, reason: "exists: kept" } : { kind: "write", path: rel, what: "starter component" });
      }
  }
  const built = existsSync(join(cwd, LEDGER));
  const place = (framework === "next" ? `Next.js (${router} router)` : NAMES[framework] ?? (framework === "vite" ? "Vite" : framework === "library" ? "a headless library" : "a plain project")) + `, ${manager}${yarnPnp ? " (Yarn PnP)" : ""}`;
  const prefixLine = `prefix: ${prefix.value} (${prefix.from === "package" ? `from the package name ${JSON.stringify(prefix.name)}` : prefix.from === "config" ? `written to refract.config.ts: the package name ${JSON.stringify(prefix.name)} gives none` : "no package name: the default"})`;
  const base = { framework, ...(router !== undefined && { router }), packageManager: manager, ...(yarnPnp && { yarnPnp: true }), prefix: { value: prefix.value, from: prefix.from } };
  // the app wiring: planned from the files as they are, written below with the rest
  let wiredFiles = new Map<string, string>();
  let wired = false;
  const todo: Change[] = [];
  if (flags.adapter === "css" && framework !== "library") {
    const plan = await planWiring({ cwd, pkg, framework, ...(router !== undefined && { router }), manager, exec, ...(hooks.noTypescript === true && { noTypescript: true }) });
    wiredFiles = plan.files;
    wired = true;
    for (const it of plan.items) {
      if (it.kind === "not-yet") todo.push({ kind: "not-yet", what: it.what, step: STEP });
      else changes.push(it);
    }
  } else todo.push(...notYet(framework, router, cwd));
  const nothingToDo = !flags.force && themeKept && built && changes.every((c) => c.kind === "keep");
  if (nothingToDo) {
    if (!ctx.json) {
      io.stdout.write(`nothing to do: ${themes[0]} exists, the packages are installed and ./refract/ is built\n${changes.filter((c) => c.kind === "keep" && c.path !== themes[0] && c.package === undefined).map((c) => `  ${describe(c)}\n`).join("")}${todo.map((c) => `${describe(c)}\n`).join("")}`);
    }
    return ctx.finish(0, [], { ...base, changes: [...changes, ...todo], nothingToDo: true });
  }
  changes.push({ kind: "build", command: "refract build" });
  changes.push(...todo);

  const result: Record<string, unknown> = { ...base, changes, dryRun: flags.dryRun };
  if (!ctx.json) {
    io.stdout.write(`refract init: ${place}\n${prefixLine}\nchanges:\n${changes.filter((c) => c.kind !== "not-yet").map((c) => `  ${describe(c)}`).join("\n")}\n`);
    if (flags.dryRun) io.stdout.write(`${changes.filter((c) => c.kind === "not-yet").map((c) => `${describe(c)}\n`).join("")}dry run: nothing installed or written\n`);
  }
  if (flags.dryRun) return ctx.json ? ctx.finish(0, [], result) : 0;

  // install
  if (missing.length > 0) {
    const run = hooks.run ?? spawnRun;
    let code: number;
    try {
      code = await run(install.cmd, install.args, cwd, io.stderr);
    } catch {
      code = 127;
    }
    if (code !== 0) return ctx.finish(1, [msg("cli.init-install-failed", `${install.display} failed (exit ${code})`, `run it by hand: ${install.display}, then run refract init again; nothing was written`)], result);
  }
  // the starter's templates, read from the package (this CLI's copy or the installed one)
  if (flags.starter) {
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
      copyFileSync(join(cwd, "theme.ts"), join(cwd, backup));
      written.push(backup);
    }
    if (needConfig && configs.length === 0) put("refract.config.ts", configText(own.name, flags.adapter, configPrefix));
    if (!themeKept) put("theme.ts", theme);
    if (starter !== undefined)
      for (const t of starter.templates) {
        const rel = `src/components/${t}`;
        if (!existsSync(join(cwd, rel))) put(rel, readFileSync(join(starter.dir, basename(t)), "utf8"));
      }
    // planned again from the files now: the install changed package.json since the plan above
    if (wiredFiles.size > 0 && flags.adapter === "css" && framework !== "library") wiredFiles = (await planWiring({ cwd, pkg: readJson(pkgFile) ?? pkg, framework, ...(router !== undefined && { router }), manager, exec, ...(hooks.noTypescript === true && { noTypescript: true }) })).files;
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
  if (!ctx.json) {
    io.stdout.write(`${prefixLine}\nrun \`${exec} refract dev\` (or \`${exec} refract build --watch\`) to keep the output and token types fresh\n`);
    for (const c of changes) if (c.kind === "not-yet") io.stdout.write(`${describe(c)}\n`);
    if (wired) io.stdout.write(`note: \`${manager} ${manager === "npm" ? "ci && npm run build" : "install && " + manager + " run build"}\` builds twice, once from the install script and once before the build script; the second is cheap (nothing changed, nothing written)\n`);
    // the build printed its own counts line: init adds none
    return 0;
  }
  return ctx.finish(0, [], result);
}
