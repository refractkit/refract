// `@refractkit/vite`: the bundler plugin for Vite (ADR 0006 decision 1/3, ADR 0010 decision 10 "One package per bundler"). It runs core's own build, in this process, through the `build` and `watch` of
// `@refractkit/core/node` (the core the app has installed, found from the app's folder): no child process, so none is left behind, and it builds exactly as `refract build` does (a file whose content is unchanged
// is not rewritten). It adds no transform: resolution stays with the alias.
//
//   // vite.config.ts
//   import { refract } from "@refractkit/vite";
//   export default defineConfig({ plugins: [refract()] });
//
// What it does:
//  - one build per start: the dev server's first build is the first run of the watch, `vite build` and Vitest build once, `vite preview` builds nothing. The build runs when the config is read, so `resolve.dedupe` and
//    `server.fs.allow` can hold what the manifests say, and `vite build` fails at `buildStart` with the build's messages;
//  - dev: the watch rebuilds on save (core watches the config, the theme and every file the build read); an invalid theme goes to the terminal (Vite's logger) and to the error overlay, and the server keeps serving the
//    last output; the next valid save logs the recovery and clears the overlay (a full reload). Warnings go to the terminal too, in dev and in `vite build`. When a save changes the packages to dedupe or the output
//    folders, the dev server restarts itself;
//  - one watch per project folder: a server that starts while another is still closing (Vite creates the new server before it closes the old one) takes the watch over, so two never run at once;
//  - two `refract()` in one config (an app's `vite.config` and a Storybook's `viteFinal`) run once: the later one does nothing;
//  - under Vitest (`process.env.VITEST`) it builds once, never watches, and an invalid theme fails the run with the messages;
//  - `resolve.dedupe` lists every package in the manifests' `peers`; `server.fs.allow` gains an output folder outside the app;
//  - a core outside the range this plugin was built against is an error naming both versions.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { isAbsolute, join, relative, resolve } from "node:path";
import type { Logger, Plugin, ViteDevServer } from "vite";
import type { Report, Watch } from "@refractkit/core/node";

/** Written into the bundle at build time: this package's own `peerDependencies["@refractkit/core"]` as it is published (`scripts/core-range.mjs`). */
declare const __CORE_RANGE__: string;
/** The range of `@refractkit/core` this plugin was built against: its own published peer range. */
export const CORE_RANGE: string = __CORE_RANGE__;

/** The options of `refract()`; none is needed. */
export interface RefractOptions {
  /** The app's folder: where `refract.config.*` and the theme are read from. Default: Vite's `root`. */
  cwd?: string;
  /** Build only these themes or adapter instances (`refract build --only`). */
  only?: string | readonly string[];
}

interface Outcome {
  ok: boolean;
  /** The errors, formatted: one per line. */
  errors: string;
  /** The warnings, formatted: one per line. */
  warnings: string[];
  file?: string;
  line?: number;
  col?: number;
  /** `peers` of every manifest in the output folders. */
  peers: Record<string, string>;
  /** The output folders, absolute. */
  folders: string[];
}
type Msg = Report["messages"][number];

/** One message as `refract build` prints it (core's `formatMessage`; a test compares the two). */
export function formatOne(m: Msg): string {
  const at = m.file === undefined ? "" : `${m.file}${m.line !== undefined ? `:${m.line}${m.col !== undefined ? `:${m.col}` : ""}` : ""}: `;
  const also = m.sources?.length ? ` (also: ${m.sources.map((s) => (s.path === "" ? "(root)" : s.path) + (s.theme ? ` in ${s.theme}` : "")).join(", ")})` : "";
  return `${at}${m.level}[${m.code}] ${m.path ? m.path : "(root)"}${m.theme ? ` in ${m.theme}` : ""}: ${m.problem}${m.fix ? `; ${m.fix}` : ""}${also}`;
}
const failure = (text: string): Outcome => ({ ok: false, errors: text, warnings: [], peers: {}, folders: [] });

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
    throw new Error(`@refractkit/vite: @refractkit/core is not installed in ${root} (npm install -D @refractkit/core)`);
  }
  const version = (JSON.parse(readFileSync(pkgFile, "utf8")) as { version?: string }).version ?? "";
  if (!satisfiesCaret(version, CORE_RANGE)) throw new Error(`@refractkit/vite was built against @refractkit/core ${CORE_RANGE} and ${root} has @refractkit/core ${version}: install matching versions (npm install -D @refractkit/core@${CORE_RANGE} @refractkit/vite@latest)`);
  let node: Node;
  try {
    node = req("@refractkit/core/node") as Node;
  } catch {
    throw new Error(`@refractkit/vite: @refractkit/core ${version} has no ./node entry with build and watch`);
  }
  if (typeof node.build !== "function" || typeof node.watch !== "function") throw new Error(`@refractkit/vite: @refractkit/core ${version} has no ./node entry with build and watch`);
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
    ...(first !== undefined && { file: first.file, ...(first.line !== undefined && { line: first.line }), ...(first.col !== undefined && { col: first.col }) }),
    peers,
    folders: [...(report.folders ?? [])],
  };
}

/** What `resolve.dedupe` and `server.fs.allow` were built from: when a save changes it, the dev server restarts. */
const shapeOf = (o: Outcome): string => JSON.stringify([Object.keys(o.peers).sort(), [...o.folders].sort()]);

/** The one watch of each project folder. A new server takes the folder over: it closes the old watch first (Vite creates the new server before it closes the old one). */
const WATCHES = Symbol.for("@refractkit/vite.watches");
type Registry = Map<string, { owner: object; watch: Watch }>;
// kept on `globalThis`: a bundler may load this module twice (Vite inlines a linked copy into the bundled config), and the one-watch rule holds across copies
const watches: Registry = ((globalThis as { [WATCHES]?: Registry })[WATCHES] ??= new Map());
/** The project folders being watched now. @internal (a test asks it) */
export const activeWatches = (): string[] => [...watches.keys()];

const flat = (list: unknown): unknown[] => (Array.isArray(list) ? list.flatMap(flat) : [list]);

/** The Refract plugin for Vite. */
export function refract(options: RefractOptions = {}): Plugin {
  let root = options.cwd === undefined ? process.cwd() : resolve(options.cwd);
  let command: "build" | "serve" = "serve";
  /** False when this instance does nothing: another `refract()` is in the config, or this is `vite preview`. */
  let active = true;
  let first: Outcome | undefined;
  let shape = "";
  let logger: Logger | undefined;
  /** What the overlay shows now: the last build's errors, until a valid one. */
  let shown: Outcome | undefined;
  let lastWarned = "";
  let server: ViteDevServer | undefined;
  /** The result that came before the dev server was there to log it. */
  let late: Outcome[] = [];
  const vitest = (): boolean => process.env["VITEST"] !== undefined;

  const overlay = (o: Outcome): void => {
    const file = o.file === undefined ? undefined : isAbsolute(o.file) ? o.file : resolve(root, o.file);
    const loc = file === undefined ? undefined : { file, line: o.line ?? 1, column: o.col ?? 0 };
    server?.ws.send({ type: "error", err: { message: `[refract] ${o.errors}`, stack: "", plugin: "refract", ...(loc !== undefined && { id: loc.file, loc }) } });
  };
  const warn = (o: Outcome): void => {
    const text = o.warnings.join("\n");
    if (text === lastWarned) return;
    lastWarned = text;
    if (text !== "") logger?.warn(`[refract] ${text}`, { timestamp: true });
  };
  /** One result of the dev watch, after the first: the terminal, the overlay, a restart when the shape changed. */
  const handle = (o: Outcome): void => {
    if (server === undefined) {
      late.push(o);
      return;
    }
    if (o.ok && shapeOf(o) !== shape) {
      logger?.info("[refract] the packages to dedupe or the output folders changed: restarting the dev server", { timestamp: true });
      const s = server;
      server = undefined;
      void s.restart().catch((e: unknown) => logger?.error(`[refract] could not restart the dev server: ${e instanceof Error ? e.message : String(e)}`, { timestamp: true }));
      return;
    }
    if (!o.ok) {
      shown = o;
      logger?.error(`[refract] the theme is invalid; the last output is kept:\n${o.errors}`, { timestamp: true });
      overlay(o);
    } else if (shown !== undefined) {
      shown = undefined;
      logger?.info("[refract] the theme is valid again: rebuilt", { timestamp: true });
      server.ws.send({ type: "full-reload" });
    }
    warn(o);
  };

  const stop = async (): Promise<void> => {
    server = undefined;
    const mine = watches.get(root);
    if (mine === undefined || mine.owner !== self) return;
    watches.delete(root);
    await mine.watch.close();
  };

  const self: Plugin = {
    name: "refract",
    // the build, before the config is final: the manifests' peers and folders shape `resolve.dedupe` and `server.fs.allow`
    async config(user, env) {
      command = env.command;
      const others = flat(user.plugins).filter((p): p is Plugin => typeof p === "object" && p !== null && (p as Plugin).name === "refract");
      const at = others.indexOf(self);
      if ((env as { isPreview?: boolean }).isPreview === true || others.some((p, i) => p !== self && (at === -1 || i < at))) {
        active = false;
        return;
      }
      if (options.cwd === undefined && user.root !== undefined) root = resolve(user.root);
      const core = findCore(root);
      if (command === "build" || vitest()) first = readOutcome(await core.node.build({ cwd: root, ...(options.only !== undefined && { only: options.only }) }));
      else {
        // take the folder over from a server that is still closing
        const old = watches.get(root);
        if (old !== undefined) {
          watches.delete(root);
          await old.watch.close();
        }
        first = await new Promise<Outcome>((done) => {
          let got = false;
          const w = core.node.watch({
            cwd: root,
            ...(options.only !== undefined && { only: options.only }),
            onResult: (r) => {
              const o = readOutcome(r);
              if (got) handle(o);
              else {
                got = true;
                done(o);
              }
            },
            onError: (e) => {
              const o = failure(`refract build --watch stopped: ${e instanceof Error ? e.message : String(e)}`);
              if (got) handle(o);
              else {
                got = true;
                done(o);
              }
            },
          });
          watches.set(root, { owner: self, watch: w });
        });
      }
      // under Vitest an invalid theme fails the run here, with the messages
      if (vitest() && !first.ok) throw new Error(`[refract] the theme is invalid:\n${first.errors}`);
      shape = shapeOf(first);
      const peers = Object.keys(first.peers).sort();
      const outside = first.folders.filter((f) => relative(root, f).startsWith("..") || isAbsolute(relative(root, f)));
      let allow: string[] | undefined;
      if (outside.length > 0) {
        const { searchForWorkspaceRoot } = await import("vite");
        allow = [...new Set([searchForWorkspaceRoot(root), ...outside])];
      }
      return { ...(peers.length > 0 && { resolve: { dedupe: peers } }), ...(allow !== undefined && { server: { fs: { allow } } }) };
    },
    configResolved(c) {
      logger = c.logger;
      if (active && vitest() && first !== undefined) warn(first);
    },
    // `vite build`: the build's warnings, and its errors stop the build here, with the messages
    buildStart() {
      if (!active || command !== "build" || vitest() || first === undefined) return;
      for (const w of first.warnings) this.warn(`[refract] ${w}`);
      if (!first.ok) this.error({ message: `[refract] the theme is invalid:\n${first.errors}`, ...(first.file !== undefined && { id: resolve(root, first.file) }) });
    },
    configureServer(s) {
      if (!active || vitest() || first === undefined) return;
      server = s;
      logger = s.config.logger;
      if (!first.ok) {
        shown = first;
        logger.error(`[refract] the theme is invalid; the last output is kept:\n${first.errors}`, { timestamp: true });
        overlay(first);
      }
      warn(first);
      // a page that opens while the theme is invalid shows the messages too
      s.ws.on("connection", () => {
        if (shown !== undefined) overlay(shown);
      });
      s.httpServer?.once("close", () => void stop());
      const queued = late;
      late = [];
      for (const o of queued) handle(o);
    },
    async closeBundle() {
      if (active && command === "serve") await stop();
    },
  };
  return self;
}
