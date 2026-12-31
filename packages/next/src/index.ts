// `@refractkit/next`: the bundler plugin for Next.js (ADR 0006 decision 1/3, ADR 0010 decision 10 "One package per bundler"). It runs core's own build, in this process, through the `build` and `watch` of
// `@refractkit/core/node` (the core the app has installed, found from the app's folder): no child process, so none is left behind, and it builds exactly as `refract build` does. It adds no transform:
// resolution stays with the alias.
//
//   // next.config.ts
//   import { withRefract } from "@refractkit/next";
//   export default withRefract({ /* your config */ });
//
// `withRefract(nextConfig, options?)` takes the config as an object or as Next's function form (`(phase, { defaultConfig }) => config`, sync or async) and returns the function form: Next reads the phase from it.
//
// What it does:
//  - `next dev` (`phase-development-server` in the dev server Next starts, `__NEXT_DEV_SERVER`): builds once, then watches (core watches the config, the theme and every file the build read); `next build`
//    (`phase-production-build` with `build` in `process.argv`) builds once and throws with the messages when the theme is invalid; every other phase and command (`next start`, `next typegen`, `next upgrade`,
//    `next request-insights`, a custom server, …) does nothing;
//  - one build and one watch per process and per project folder: Next loads the config more than once (Turbopack loads it twice in the dev server), and the later loads share the first one's result. The first load also
//    leaves a marker in `process.env` (keyed by a hash of the folder: pid, folder, mode and peers), so a process forked afterwards by Next, while that process is alive, builds and watches nothing and only reads the
//    aliases from it;
//  - webpack (`next dev --webpack`): a plugin adds the last invalid result to the client compilation as an error, which Next's overlay shows, and clears it on the next valid result (it invalidates the compilation
//    itself, since an invalid theme writes nothing for webpack to see). Turbopack (the default in Next 16) has no build hook: the terminal gets the messages (failed, valid again, each warning once) and the server keeps
//    serving the last output. Setting `webpack` would turn off Next's webpack build worker, so `experimental.webpackBuildWorker` is `true` unless the config sets it or has a `webpack` function of its own;
//  - `resolve.alias` (webpack) and `turbopack.resolveAlias` hold every package in the manifests' `peers` but `react` and `react-dom` (Next resolves one React per layer), resolved from the app's folder; a key the user's
//    config already has is never replaced, and a Turbopack key (`turbopack: {}` at least) is always set, as Next 16 refuses a `webpack` key beside none. The aliases are the first result's: a later change of the peers
//    prints a line asking for a restart;
//  - under Vitest (`process.env.VITEST`) it builds once and never watches; an invalid theme throws with the messages;
//  - a core outside the range this plugin was built against is an error naming both versions.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve, sep } from "node:path";
import type { NextConfig } from "next";
import type { Report, Watch } from "@refractkit/core/node";

/** Written into the bundle at build time: this package's own `peerDependencies["@refractkit/core"]` as it is published (`scripts/core-range.mjs`). */
declare const __CORE_RANGE__: string;
/** The range of `@refractkit/core` this plugin was built against: its own published peer range. */
export const CORE_RANGE: string = __CORE_RANGE__;

/** The options of `withRefract`; none is needed. */
export interface RefractOptions {
  /** The app's folder: where `refract.config.*` and the theme are read from. Default: the process's working folder (Next's project folder). */
  cwd?: string;
  /** Build only these themes or adapter instances (`refract build --only`). */
  only?: string | readonly string[];
}

/** What Next accepts as a config: an object, or a function of the phase (sync or async). */
export type NextConfigInput = NextConfig | ((phase: string, context: { defaultConfig: NextConfig }) => NextConfig | Promise<NextConfig>);

interface Outcome {
  ok: boolean;
  /** The errors, formatted: one per line. */
  errors: string;
  /** The warnings, formatted: one per line. */
  warnings: string[];
  file?: string;
  /** `peers` of every manifest in the output folders. */
  peers: Record<string, string>;
  folders: string[];
}
type Msg = Report["messages"][number];
/** One message as `refract build` prints it (core's `formatMessage`; a test compares the two). */
export function formatOne(m: Msg): string {
  const at = m.file === undefined ? "" : `${m.file}${m.line !== undefined ? `:${m.line}${m.col !== undefined ? `:${m.col}` : ""}` : ""}: `;
  const also = m.sources?.length ? ` (also: ${m.sources.map((s) => (s.path === "" ? "(root)" : s.path) + (s.theme ? ` in ${s.theme}` : "")).join(", ")})` : "";
  return `${at}${m.level}[${m.code}] ${m.path ? m.path : "(root)"}${m.theme ? ` in ${m.theme}` : ""}: ${m.problem}${m.fix ? `; ${m.fix}` : ""}${also}`;
}

/** `^0.2.0` holds `0.2.x` and `^1.2.0` holds `1.x`: the caret rule. */
export function satisfiesCaret(version: string, range: string): boolean {
  const v = /^(\d+)\.(\d+)\.(\d+)/.exec(version);
  const r = /^\^(\d+)\.(\d+)\.(\d+)/.exec(range);
  if (v === null || r === null) return false;
  const [va, vb, vc] = [Number(v[1]), Number(v[2]), Number(v[3])];
  const [ra, rb, rc] = [Number(r[1]), Number(r[2]), Number(r[3])];
  if (ra > 0) return va === ra && (vb > rb || (vb === rb && vc >= rc));
  if (rb > 0) return va === 0 && vb === rb && vc >= rc;
  return va === 0 && vb === 0 && vc === rc;
}

type Node = { build: (o: { cwd: string; only?: string | readonly string[] }) => Promise<Report>; watch: (o: { cwd: string; only?: string | readonly string[]; onResult(r: Report): void; onError?(e: unknown): void }) => Watch };

/** The core the app has: its `./node` entry and version, found from the app's folder. A core outside `CORE_RANGE` is an error naming both versions. */
export function findCore(root: string): { node: Node; version: string } {
  const req = createRequire(join(root, "package.json"));
  let pkgFile: string;
  try {
    pkgFile = req.resolve("@refractkit/core/package.json");
  } catch {
    throw new Error(`@refractkit/next: @refractkit/core is not installed in ${root} (npm install -D @refractkit/core)`);
  }
  const version = (JSON.parse(readFileSync(pkgFile, "utf8")) as { version?: string }).version ?? "";
  if (!satisfiesCaret(version, CORE_RANGE)) throw new Error(`@refractkit/next was built against @refractkit/core ${CORE_RANGE} and ${root} has @refractkit/core ${version}: install matching versions (npm install -D @refractkit/core@${CORE_RANGE} @refractkit/next@latest)`);
  let node: Node;
  try {
    node = req("@refractkit/core/node") as Node;
  } catch {
    throw new Error(`@refractkit/next: @refractkit/core ${version} has no ./node entry with build and watch`);
  }
  if (typeof node.build !== "function" || typeof node.watch !== "function") throw new Error(`@refractkit/next: @refractkit/core ${version} has no ./node entry with build and watch`);
  return { node, version };
}

/** What one report says: the messages, and the packages and folders the manifests name. */
function readOutcome(report: Report): Outcome {
  const messages = [...(report.messages ?? []), ...(report.findings ?? [])].filter((m) => m.level === "error" || m.level === "warning");
  const errs = messages.filter((m) => m.level === "error");
  const first = errs.find((m) => m.file !== undefined);
  const peers: Record<string, string> = {};
  for (const folder of report.folders ?? []) {
    const m = join(folder, "manifest.json");
    if (!existsSync(m)) continue;
    try {
      for (const [name, range] of Object.entries((JSON.parse(readFileSync(m, "utf8")) as { peers?: Record<string, string> }).peers ?? {})) peers[name] = range;
    } catch {
      // a manifest that is not JSON is core's to report, not this plugin's
    }
  }
  return {
    ok: report.ok === true,
    errors: errs.map(formatOne).join("\n") || messages.map(formatOne).join("\n") || (report.ok === true ? "" : "the build failed"),
    warnings: messages.filter((m) => m.level === "warning").map(formatOne),
    ...(first !== undefined && { file: first.file }),
    peers,
    folders: [...(report.folders ?? [])],
  };
}

// ---- one process, one folder: the registry, and the marker a forked process reads ----
interface Entry {
  root: string;
  mode: "dev" | "build" | "once";
  /** The result of the first build, once it is in. */
  ready: Promise<Outcome>;
  /** The newest result. */
  latest: Outcome | undefined;
  watch: Watch | undefined;
  /** Called after every result of the watch after the first. */
  listeners: Set<() => void>;
  /** The webpack plugin has been applied in this process: Next's overlay shows the messages, so the terminal does not repeat them. */
  webpack: boolean;
  lastWarned: string;
  /** The compilers the webpack plugin is registered on. */
  compilers: WeakSet<object>;
  /** The aliased peers of the first result (the config holds these), and the last ones seen since. */
  aliased: string;
  seen: string;
}
const REGISTRY = Symbol.for("@refractkit/next.registry");
type Registry = Map<string, Entry>;
// kept on `globalThis`: a bundler may load this module twice, and the one-build rule holds across copies
const registry: Registry = ((globalThis as { [REGISTRY]?: Registry })[REGISTRY] ??= new Map());
/** The project folders being watched now. @internal (a test asks it) */
export const activeWatches = (): string[] => [...registry].filter(([, e]) => e.watch !== undefined).map(([k]) => k);
/** How many watch listeners a project folder has. @internal (a test asks it) */
export const listenerCount = (root: string): number => registry.get(root)?.listeners.size ?? 0;
/** The name of the environment variable that marks a project folder as owned by a process: a hash of the whole path. @internal */
export const markerName = (root: string): string => `REFRACT_NEXT_OWNER_${createHash("sha256").update(root).digest("hex").slice(0, 24)}`;

/** Is a process running? (`EPERM`: it is, and belongs to someone else.) */
const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
};
/** Stops every watch of this process and forgets its folders. @internal (a test closes what it started) */
export async function closeAll(): Promise<void> {
  for (const [root, e] of [...registry]) {
    registry.delete(root);
    delete process.env[markerName(root)];
    await e.watch?.close();
  }
}

const vitest = (): boolean => process.env["VITEST"] !== undefined;
const turbopack = (e: Entry): boolean => process.env["TURBOPACK"] !== undefined && !e.webpack;

/** Next resolves one React per layer (RSC, SSR, client), so these two are never aliased. */
const NEXT_OWNS: readonly string[] = ["react", "react-dom"];
const aliasable = (peers: Record<string, string>): string[] => Object.keys(peers).filter((p) => !NEXT_OWNS.includes(p)).sort();

/** The config holds the first result's aliases: a later change of the peers needs a restart, said once per change. */
const peersChanged = (e: Entry, o: Outcome): void => {
  if (e.mode !== "dev" || !o.ok) return;
  const now = aliasable(o.peers);
  const key = now.join(", ");
  if (key === e.seen) return;
  e.seen = key;
  if (key === e.aliased) return;
  const had = e.aliased === "" ? [] : e.aliased.split(", ");
  const changes = [...now.filter((p) => !had.includes(p)).map((p) => `+${p}`), ...had.filter((p) => !now.includes(p)).map((p) => `-${p}`)];
  console.warn(`[refract] restart next dev to pick up the changed packages of the theme's output: ${changes.join(", ")}`);
};

const report = (e: Entry, o: Outcome, before: Outcome | undefined): void => {
  if (e.mode === "dev" && turbopack(e)) {
    if (!o.ok) console.error(`[refract] the theme is invalid; the last output is kept:\n${o.errors}`);
    else if (before !== undefined && !before.ok) console.log("[refract] the theme is valid again: rebuilt");
  }
  const text = o.warnings.join("\n");
  if (text !== e.lastWarned) {
    e.lastWarned = text;
    if (text !== "" && (e.mode !== "dev" || turbopack(e))) console.warn(`[refract] ${text}`);
  }
};

/** Starts the build (and the watch, in dev) of one project folder, once per process. */
function start(root: string, mode: Entry["mode"], only: RefractOptions["only"]): Entry {
  const have = registry.get(root);
  if (have !== undefined) return have;
  const core = findCore(root);
  const e: Entry = { root, mode, ready: undefined as never, latest: undefined, watch: undefined, listeners: new Set(), webpack: false, lastWarned: "", compilers: new WeakSet(), aliased: "", seen: "" };
  registry.set(root, e);
  // one line for each watch opened, so that two of them would be seen
  if (mode === "dev") console.info("[refract] watching the theme");
  const opts = { cwd: root, ...(only !== undefined && { only }) };
  e.ready =
    mode === "dev"
      ? new Promise<Outcome>((done) => {
          let got = false;
          const result = (o: Outcome): void => {
            const before = e.latest;
            e.latest = o;
            if (!got) {
              got = true;
              e.aliased = e.seen = aliasable(o.peers).join(", ");
              done(o);
              report(e, o, undefined);
              return;
            }
            report(e, o, before);
            peersChanged(e, o);
            for (const l of [...e.listeners]) l();
          };
          e.watch = core.node.watch({
            ...opts,
            onResult: (r) => result(readOutcome(r)),
            onError: (err) => result({ ok: false, errors: `refract build --watch stopped: ${err instanceof Error ? err.message : String(err)}`, warnings: [], peers: e.latest?.peers ?? {}, folders: [] }),
          });
        })
      : core.node.build(opts).then((r) => {
          const o = readOutcome(r);
          e.latest = o;
          report(e, o, undefined);
          return o;
        });
  // a build that throws (core itself failed) is not kept: the next load tries again
  e.ready.catch(() => registry.delete(root));
  return e;
}

// ---- the webpack plugin ----
interface Compilation {
  errors: unknown[];
  warnings: unknown[];
  compiler?: { isChild?(): boolean };
}
interface Compiler {
  hooks: {
    afterCompile: { tap(n: string, f: (c: Compilation) => void): void };
    shutdown?: { tap(n: string, f: () => void): void };
    watchClose?: { tap(n: string, f: () => void): void };
  };
  watching?: { invalidate(): void };
  webpack?: { WebpackError?: new (m: string) => Error };
}
const want = (o: Outcome | undefined): string => (o === undefined || o.ok ? "" : o.errors);
const warningsOf = (o: Outcome | undefined): string => o?.warnings.join("\n") ?? "";
/**
 * Adds the last invalid result to the compilation as an error, and each distinct set of warnings once as a warning; asks webpack to compile again when either changes (an invalid theme writes nothing for it to see).
 * Its watch listener is registered once per compiler and removed when the compiler closes.
 */
class RefractWebpackPlugin {
  constructor(private readonly entry: Entry) {}
  apply(compiler: Compiler): void {
    const e = this.entry;
    if (e.compilers.has(compiler)) return;
    e.compilers.add(compiler);
    e.webpack = true;
    /** What the last compilation showed: nothing, or the messages; and the last set of warnings handed to webpack. */
    let shown = "";
    let warned = "";
    const listener = (): void => {
      // a valid result rewrites the output and webpack sees it; an invalid one writes nothing, so webpack is asked to compile again
      const warnings = warningsOf(e.latest);
      if (want(e.latest) !== shown || (warnings !== "" && warnings !== warned)) compiler.watching?.invalidate();
    };
    e.listeners.add(listener);
    const off = (): void => {
      e.listeners.delete(listener);
      e.compilers.delete(compiler);
    };
    compiler.hooks.shutdown?.tap("refract", off);
    compiler.hooks.watchClose?.tap("refract", off);
    compiler.hooks.afterCompile.tap("refract", (compilation) => {
      // a child compilation (a loader's own) would use up the once-only warning, which Next never shows from there
      if (compilation.compiler?.isChild?.() === true) return;
      const o = e.latest;
      const Err = compiler.webpack?.WebpackError ?? Error;
      const warnings = warningsOf(o);
      if (warnings !== warned) {
        warned = warnings;
        if (warnings !== "") compilation.warnings.push(new Err(`[refract] ${warnings}`));
      }
      shown = want(o);
      if (o === undefined || o.ok) return;
      const err = new Err(`[refract] the theme is invalid; the last output is kept:\n${o.errors}`);
      if (o.file !== undefined) (err as { file?: string }).file = resolve(e.root, o.file);
      compilation.errors.push(err);
    });
  }
}

const isReact = (request: string): boolean => NEXT_OWNS.some((n) => request === n || request.startsWith(`${n}/`));
/**
 * React for the theme's modules (`Scope` and the layout components import it). Next owns the choice, so it is no alias: an import of it from an output folder is looked up as if the app's folder had written it, and
 * Next's own rules follow. Without it a theme outside the app, with a React installed beside it, would bring that one.
 */
class AppReactPlugin {
  private readonly from: string[];
  constructor(private readonly root: string, folders: readonly string[]) {
    this.from = [...new Set(folders.flatMap((f) => (existsSync(f) ? [resolve(f), realpathSync(f)] : [resolve(f)])))];
  }
  apply(compiler: { hooks: { normalModuleFactory: { tap(n: string, f: (nmf: ModuleFactory) => void): void } } }): void {
    compiler.hooks.normalModuleFactory.tap("refract", (nmf) =>
      nmf.hooks.beforeResolve.tap("refract", (data) => {
        if (isReact(data.request) && this.from.some((f) => data.context === f || data.context.startsWith(f + sep))) data.context = this.root;
      }),
    );
  }
}
interface ModuleFactory {
  hooks: { beforeResolve: { tap(n: string, f: (data: { request: string; context: string }) => void): void } };
}

// ---- the aliases ----
/** The folder of an installed package, found from the app's folder up (the copy the app resolves). */
function installedAt(root: string, name: string): string | undefined {
  for (let dir = root; ; dir = dirname(dir)) {
    const at = join(dir, "node_modules", name);
    if (existsSync(join(at, "package.json"))) return at;
    if (dirname(dir) === dir) return undefined;
  }
}
const posix = (p: string): string => p.split(sep).join("/");

/** The aliases for the peers, as the app resolves them: absolute folders (webpack) and project-relative ones (Turbopack). */
function aliasesFor(root: string, peers: string[]): { webpack: Record<string, string>; turbopack: Record<string, string> } {
  const out = { webpack: {} as Record<string, string>, turbopack: {} as Record<string, string> };
  for (const p of peers) {
    if (NEXT_OWNS.includes(p)) continue;
    const at = installedAt(root, p);
    if (at === undefined) continue;
    out.webpack[p] = at;
    const rel = posix(relative(root, at));
    out.turbopack[p] = rel.startsWith("..") ? rel : `./${rel}`;
  }
  return out;
}

type Hook = (config: unknown, options: { dev?: boolean; isServer?: boolean; dir?: string }) => unknown;
type Cfg = NextConfig & { transpilePackages?: string[]; serverExternalPackages?: string[]; turbopack?: { resolveAlias?: Record<string, unknown>; [k: string]: unknown }; webpack?: Hook | null };

/** The user's config with the aliases and the webpack plugin added; keys the user already has stay. */
function merge(user: NextConfig, root: string, peers: string[], folders: string[], entry: Entry | undefined): NextConfig {
  const u = user as Cfg;
  const alias = aliasesFor(root, peers);
  const resolveAlias: Record<string, unknown> = { ...(u.turbopack?.resolveAlias ?? {}) };
  for (const [k, v] of Object.entries(alias.turbopack)) if (!(k in resolveAlias)) resolveAlias[k] = v;
  // in the pages router's server Turbopack leaves a package outside the bundle, each importer's own copy, where no alias reaches: compiled into the bundle, there is one. Next refuses a package named in both lists
  const own = new Set([...(u.transpilePackages ?? []), ...(u.serverExternalPackages ?? [])]);
  const transpile = [...(u.transpilePackages ?? []), ...Object.keys(alias.turbopack).filter((p) => !own.has(p))];
  const hook: Hook = (config, options) => {
    const cfg = (typeof u.webpack === "function" ? u.webpack(config, options) : config) as { resolve?: { alias?: unknown }; plugins?: unknown[] };
    cfg.resolve ??= {};
    const a = cfg.resolve.alias;
    if (Array.isArray(a)) {
      for (const [k, v] of Object.entries(alias.webpack)) if (!a.some((x: { name?: string }) => x.name === k)) a.push({ name: k, alias: v, onlyModule: false });
    } else {
      const obj = (a ?? {}) as Record<string, unknown>;
      for (const [k, v] of Object.entries(alias.webpack)) if (!(k in obj)) obj[k] = v;
      cfg.resolve.alias = obj;
    }
    if (folders.length > 0) (cfg.plugins ??= []).push(new AppReactPlugin(root, folders));
    // the overlay shows an error of the client compilation; the server ones would show it twice
    if (entry !== undefined && entry.mode === "dev" && options.dev === true && options.isServer !== true) (cfg.plugins ??= []).push(new RefractWebpackPlugin(entry));
    return cfg;
  };
  // Next turns its webpack build worker off for any `webpack` function. This plugin's own works in the worker, so it stays on; a user's own function may not, so Next's rule holds for it
  const experimental = typeof u.webpack === "function" ? u.experimental : { ...(u.experimental ?? {}), webpackBuildWorker: u.experimental?.webpackBuildWorker ?? true };
  return { ...u, ...(experimental !== undefined && { experimental }), ...(transpile.length > 0 && { transpilePackages: transpile }), turbopack: { ...(u.turbopack ?? {}), resolveAlias }, webpack: hook } as NextConfig;
}

const DEV = "phase-development-server";
const BUILD = "phase-production-build";

/** The invalid theme as one error: `next build` and Vitest stop with it. */
const invalid = (o: Outcome): Error => new Error(`[refract] the theme is invalid:\n${o.errors}`);

/** Is this load part of a command the plugin acts for: the dev server `next dev` starts, or `next build`? (`typegen`, `upgrade`, `request-insights` and others load the same phases.) */
const commandRuns = (mode: Entry["mode"]): boolean => (mode === "dev" ? process.env["__NEXT_DEV_SERVER"] !== undefined : process.argv.includes("build"));

/**
 * The Refract plugin for Next.js: wraps the config (an object, or Next's function form) so that `next dev` builds the theme and watches it, and `next build` builds it once and fails with the messages on an invalid theme.
 * It returns Next's function form, so it must be the outermost wrapper; every phase and command but `next dev` and `next build` returns the config unchanged.
 */
export function withRefract(nextConfig: NextConfigInput = {}, options: RefractOptions = {}): (phase: string, context: { defaultConfig: NextConfig }) => Promise<NextConfig> {
  return async (phase, context) => {
    const user = typeof nextConfig === "function" ? await nextConfig(phase, context) : nextConfig;
    const root = options.cwd === undefined ? process.cwd() : resolve(options.cwd);
    const mode: Entry["mode"] | undefined = vitest() ? "once" : phase === DEV ? "dev" : phase === BUILD ? "build" : undefined;
    if (mode === undefined) return user;
    // a process that Next forked after the first load, while that one lives: nothing to build or watch, the aliases come from the marker
    const marker = process.env[markerName(root)];
    if (marker !== undefined && !registry.has(root)) {
      try {
        const m = JSON.parse(marker) as { pid: number; root: string; mode: string; peers: string[]; folders: string[] };
        if (m.pid !== process.pid && m.root === root && m.mode === mode && alive(m.pid)) return merge(user, root, m.peers, m.folders, undefined);
      } catch {
        // an unreadable marker is no marker
      }
    }
    if (mode !== "once" && !registry.has(root) && !commandRuns(mode)) return user;
    const entry = start(root, mode, options.only);
    const first = await entry.ready;
    const peers = aliasable(first.peers);
    process.env[markerName(root)] = JSON.stringify({ pid: process.pid, root, mode, peers, folders: first.folders });
    // `next build` and Vitest stop on an invalid theme; the dev server starts, shows the messages and recovers on the next valid save
    if (mode !== "dev" && !first.ok) throw invalid(first);
    return merge(user, root, peers, first.folders, entry);
  };
}
