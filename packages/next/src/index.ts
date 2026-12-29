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
//  - `next dev` (`phase-development-server`): builds once, then watches (core watches the config, the theme and every file the build read); `next build` (`phase-production-build`) builds once and throws with the
//    messages when the theme is invalid; every other phase (`next start`, `next export`, `next info`) does nothing;
//  - one build and one watch per process and per project folder: Next loads the config more than once (Turbopack loads it twice in the dev server), and the later loads share the first one's result. The first load also
//    leaves a marker in `process.env` (keyed by the folder), so a process forked afterwards by Next builds and watches nothing and only reads the aliases from it;
//  - webpack (`next dev --webpack`): a plugin adds the last invalid result to the client compilation as an error, which Next's overlay shows, and clears it on the next valid result (it invalidates the compilation
//    itself, since an invalid theme writes nothing for webpack to see). Turbopack (the default in Next 16) has no build hook: the terminal gets the messages (failed, valid again, each warning once) and the server keeps
//    serving the last output;
//  - `resolve.alias` (webpack) and `turbopack.resolveAlias` hold every package in the manifests' `peers`, resolved from the app's folder; a key the user's config already has is never replaced, and a Turbopack key
//    (`turbopack: {}` at least) is always set, as Next 16 refuses a `webpack` key beside none;
//  - under Vitest (`process.env.VITEST`) it builds once and never watches; an invalid theme throws with the messages;
//  - a core outside the range this plugin was built against is an error naming both versions.
import { existsSync, readFileSync } from "node:fs";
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
const one = (m: Msg): string => `${m.file !== undefined ? `${m.file}${m.line !== undefined ? `:${m.line}${m.col !== undefined ? `:${m.col}` : ""}` : ""}: ` : ""}${m.level} ${m.code}: ${m.problem}${m.fix !== undefined && m.fix !== "" ? ` (${m.fix})` : ""}`;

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
    errors: errs.map(one).join("\n") || messages.map(one).join("\n") || (report.ok === true ? "" : "the build failed"),
    warnings: messages.filter((m) => m.level === "warning").map(one),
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
}
const REGISTRY = Symbol.for("@refractkit/next.registry");
type Registry = Map<string, Entry>;
// kept on `globalThis`: a bundler may load this module twice, and the one-build rule holds across copies
const registry: Registry = ((globalThis as { [REGISTRY]?: Registry })[REGISTRY] ??= new Map());
/** The project folders being watched now. @internal (a test asks it) */
export const activeWatches = (): string[] => [...registry].filter(([, e]) => e.watch !== undefined).map(([k]) => k);
/** The name of the environment variable that marks a project folder as owned by a process. @internal */
export const markerName = (root: string): string => `REFRACT_NEXT_OWNER_${Buffer.from(root).toString("hex").slice(-24)}`;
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
  const e: Entry = { root, mode, ready: undefined as never, latest: undefined, watch: undefined, listeners: new Set(), webpack: false, lastWarned: "" };
  registry.set(root, e);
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
              done(o);
              report(e, o, undefined);
              return;
            }
            report(e, o, before);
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
interface Compiler {
  hooks: { afterCompile: { tap(n: string, f: (c: { errors: unknown[] }) => void): void } };
  watching?: { invalidate(): void };
  webpack?: { WebpackError?: new (m: string) => Error };
}
/** Adds the last invalid result to the compilation as an error, and asks webpack to compile again when the result changes (an invalid theme writes nothing for it to see). */
const want = (o: Outcome | undefined): string => (o === undefined || o.ok ? "" : o.errors);
class RefractWebpackPlugin {
  constructor(private readonly entry: Entry) {}
  apply(compiler: Compiler): void {
    const e = this.entry;
    e.webpack = true;
    /** What the last compilation showed: nothing, or the messages. */
    let shown = "";
    e.listeners.add(() => {
      // a valid result rewrites the output and webpack sees it; an invalid one writes nothing, so webpack is asked to compile again
      if (want(e.latest) !== shown) compiler.watching?.invalidate();
    });
    compiler.hooks.afterCompile.tap("refract", (compilation) => {
      const o = e.latest;
      shown = want(o);
      if (o === undefined || o.ok) return;
      const Err = compiler.webpack?.WebpackError ?? Error;
      const err = new Err(`[refract] the theme is invalid; the last output is kept:\n${o.errors}`);
      if (o.file !== undefined) (err as { file?: string }).file = resolve(e.root, o.file);
      compilation.errors.push(err);
    });
  }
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
    const at = installedAt(root, p);
    if (at === undefined) continue;
    out.webpack[p] = at;
    const rel = posix(relative(root, at));
    out.turbopack[p] = rel.startsWith("..") ? rel : `./${rel}`;
  }
  return out;
}

type Hook = (config: unknown, options: { dev?: boolean; isServer?: boolean; dir?: string }) => unknown;
type Cfg = NextConfig & { turbopack?: { resolveAlias?: Record<string, unknown>; [k: string]: unknown }; webpack?: Hook | null };

/** The user's config with the aliases and the webpack plugin added; keys the user already has stay. */
function merge(user: NextConfig, root: string, peers: string[], entry: Entry | undefined): NextConfig {
  const u = user as Cfg;
  const alias = aliasesFor(root, peers);
  const resolveAlias: Record<string, unknown> = { ...(u.turbopack?.resolveAlias ?? {}) };
  for (const [k, v] of Object.entries(alias.turbopack)) if (!(k in resolveAlias)) resolveAlias[k] = v;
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
    // the overlay shows an error of the client compilation; the server ones would show it twice
    if (entry !== undefined && entry.mode === "dev" && options.dev === true && options.isServer !== true) (cfg.plugins ??= []).push(new RefractWebpackPlugin(entry));
    return cfg;
  };
  return { ...u, turbopack: { ...(u.turbopack ?? {}), resolveAlias }, webpack: hook } as NextConfig;
}

const DEV = "phase-development-server";
const BUILD = "phase-production-build";

/** The invalid theme as one error: `next build` and Vitest stop with it. */
const invalid = (o: Outcome): Error => new Error(`[refract] the theme is invalid:\n${o.errors}`);

/**
 * The Refract plugin for Next.js: wraps the config (an object, or Next's function form) so that `next dev` builds the theme and watches it, and `next build` builds it once and fails with the messages on an invalid theme.
 * It returns Next's function form; every phase but the dev server and the production build returns the config unchanged.
 */
export function withRefract(nextConfig: NextConfigInput = {}, options: RefractOptions = {}): (phase: string, context: { defaultConfig: NextConfig }) => Promise<NextConfig> {
  return async (phase, context) => {
    const user = typeof nextConfig === "function" ? await nextConfig(phase, context) : nextConfig;
    const root = options.cwd === undefined ? process.cwd() : resolve(options.cwd);
    const mode: Entry["mode"] | undefined = vitest() ? "once" : phase === DEV ? "dev" : phase === BUILD ? "build" : undefined;
    if (mode === undefined) return user;
    // a process that Next forked after the first load: nothing to build or watch, the aliases come from the marker
    const marker = process.env[markerName(root)];
    if (marker !== undefined && !registry.has(root)) {
      try {
        const m = JSON.parse(marker) as { pid: number; peers: string[] };
        if (m.pid !== process.pid) return merge(user, root, m.peers, undefined);
      } catch {
        // an unreadable marker is no marker
      }
    }
    const entry = start(root, mode, options.only);
    const first = await entry.ready;
    process.env[markerName(root)] = JSON.stringify({ pid: process.pid, peers: Object.keys(first.peers).sort() });
    // `next build` and Vitest stop on an invalid theme; the dev server starts, shows the messages and recovers on the next valid save
    if (mode !== "dev" && !first.ok) throw invalid(first);
    return merge(user, root, Object.keys(first.peers).sort(), entry);
  };
}
