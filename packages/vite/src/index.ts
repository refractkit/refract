// `@refractkit/vite`: the bundler plugin for Vite (ADR 0006 decision 1/3, ADR 0010 decision 10 "One package per bundler"). It runs core's own build (`refract build --json`, and
// `refract build --watch --json` in dev: the `refract` command of the `@refractkit/core` the app has installed, found from the app's folder) in a child process, so the plugin carries
// no compiler, never loads a theme into the dev server's process, and builds exactly as the command does (unchanged files are not rewritten). It adds no transform: resolution stays with the alias.
//
//   // vite.config.ts
//   import { refract } from "@refractkit/vite";
//   export default defineConfig({ plugins: [refract()] });
//
// What it does:
//  - the first build runs when the config is read (so `resolve.dedupe` and `server.fs.allow` can hold what the manifest says) and is awaited at `buildStart`: `vite build` fails there with the build's messages;
//  - dev: a watch child rebuilds on save (core watches the config, the theme and every file the build read); an invalid theme sends the messages to the error overlay and the server keeps serving the
//    last output; the next valid save clears the overlay (a full reload). The child is stopped when the server closes;
//  - under Vitest (`process.env.VITEST`) it builds once, never watches, and an invalid theme fails the run with the messages;
//  - `resolve.dedupe` lists every package in the manifest's `peers`; `server.fs.allow` gains the folder of a manifest outside the app;
//  - a core outside the range this plugin was built against is an error naming both versions.
import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import type { Plugin, ViteDevServer } from "vite";

/** The range of `@refractkit/core` this plugin was built against: the release line of the core it was written with (`peerDependencies` says the same; a test keeps them equal). */
export const CORE_RANGE = "^0.2.0";

/** The options of `refract()`; none is needed. */
export interface RefractOptions {
  /** The app's folder: where `refract.config.*` and the theme are read from. Default: Vite's `root`. */
  cwd?: string;
  /** Build only these themes or adapter instances (`refract build --only`). */
  only?: string | readonly string[];
}

interface Msg {
  code: string;
  level: string;
  problem: string;
  fix?: string;
  file?: string;
  line?: number;
  col?: number;
}
interface Outcome {
  ok: boolean;
  /** Every message, formatted: one per line. */
  text: string;
  /** What the failure shows first: the errors only. */
  errors: string;
  file?: string;
  line?: number;
  col?: number;
  peers: Record<string, string>;
  /** The folders the manifests were written to, absolute. */
  folders: string[];
}

const one = (m: Msg): string => `${m.file !== undefined ? `${m.file}${m.line !== undefined ? `:${m.line}${m.col !== undefined ? `:${m.col}` : ""}` : ""}: ` : ""}${m.level} ${m.code}: ${m.problem}${m.fix !== undefined && m.fix !== "" ? ` (${m.fix})` : ""}`;
const failure = (text: string): Outcome => ({ ok: false, text, errors: text, peers: {}, folders: [] });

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

/** The core the app has: its `refract` command and version, found from the app's folder. A core outside `CORE_RANGE` is an error naming both versions. */
export function findCore(root: string): { bin: string; version: string } {
  let pkgFile: string;
  try {
    pkgFile = createRequire(join(root, "package.json")).resolve("@refractkit/core/package.json");
  } catch {
    throw new Error(`@refractkit/vite: @refractkit/core is not installed in ${root} (npm install -D @refractkit/core)`);
  }
  const pkg = JSON.parse(readFileSync(pkgFile, "utf8")) as { version?: string; bin?: string | Record<string, string> };
  const version = pkg.version ?? "";
  if (!satisfiesCaret(version, CORE_RANGE)) throw new Error(`@refractkit/vite was built against @refractkit/core ${CORE_RANGE} and ${root} has @refractkit/core ${version}: install matching versions (npm install -D @refractkit/core@${CORE_RANGE} @refractkit/vite@latest)`);
  const bin = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.["refract"];
  if (bin === undefined) throw new Error(`@refractkit/vite: @refractkit/core ${version} declares no refract command`);
  return { bin: join(dirname(pkgFile), bin), version };
}

/** The packages and folders one build report names: the manifests it wrote (`peers`, and where they sit). */
function readOutcome(root: string, envelope: { ok?: boolean; messages?: Msg[]; findings?: Msg[]; result?: { files?: { path: string }[]; out?: string } }): Outcome {
  const messages = [...(envelope.messages ?? []), ...(envelope.findings ?? [])].filter((m) => m.level === "error" || m.level === "warning");
  const errs = messages.filter((m) => m.level === "error");
  const first = errs.find((m) => m.file !== undefined);
  const manifests = new Set<string>();
  for (const f of envelope.result?.files ?? []) if (/(^|\/)manifest\.json$/.test(f.path)) manifests.add(resolve(root, f.path));
  if (manifests.size === 0 && envelope.result?.out !== undefined) manifests.add(resolve(root, envelope.result.out, "manifest.json"));
  const peers: Record<string, string> = {};
  const folders: string[] = [];
  for (const m of manifests) {
    if (!existsSync(m)) continue;
    folders.push(dirname(m));
    try {
      const p = (JSON.parse(readFileSync(m, "utf8")) as { peers?: Record<string, string> }).peers ?? {};
      for (const [name, range] of Object.entries(p)) peers[name] = range;
    } catch {
      // a manifest that is not JSON is core's to report, not this plugin's
    }
  }
  const text = messages.map(one).join("\n");
  return { ok: envelope.ok === true, text, errors: errs.map(one).join("\n") || text, ...(first !== undefined && { file: first.file, ...(first.line !== undefined && { line: first.line }), ...(first.col !== undefined && { col: first.col }) }), peers, folders };
}

const flags = (only: RefractOptions["only"]): string[] => (only === undefined ? [] : ["--only", typeof only === "string" ? only : only.join(",")]);

/** One `refract build --json` in the app's folder. Never rejects: a build that could not run is a failed outcome with what the child said. */
function buildOnce(core: { bin: string }, root: string, only: RefractOptions["only"]): Promise<Outcome> {
  return new Promise((done) => {
    const child = spawn(process.execPath, [core.bin, "build", "--json", ...flags(only)], { cwd: root, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NO_COLOR: "1" } });
    let out = "";
    let err = "";
    child.stdout.on("data", (d: Buffer) => (out += d.toString()));
    child.stderr.on("data", (d: Buffer) => (err += d.toString()));
    child.on("error", (e) => done(failure(`@refractkit/vite: could not run refract build: ${e.message}`)));
    child.on("close", (code) => {
      try {
        done(readOutcome(root, JSON.parse(out) as Parameters<typeof readOutcome>[1]));
      } catch {
        done(failure(`refract build exited with ${code ?? "a signal"} and printed no report${err.trim() === "" ? "" : `:\n${err.trim()}`}`));
      }
    });
  });
}

/** The Refract plugin for Vite. */
export function refract(options: RefractOptions = {}): Plugin {
  let root = options.cwd === undefined ? process.cwd() : resolve(options.cwd);
  let core: { bin: string; version: string } | undefined;
  let first: Promise<Outcome> | undefined;
  let command: "build" | "serve" = "serve";
  let child: ChildProcess | undefined;
  /** What the overlay shows now: the last build's errors, until a valid one. */
  let shown: Outcome | undefined;
  let closing = false;
  const vitest = (): boolean => process.env["VITEST"] !== undefined;

  const send = (server: ViteDevServer, o: Outcome): void => {
    const loc = o.file === undefined ? undefined : { file: isAbsolute(o.file) ? o.file : resolve(root, o.file), line: o.line ?? 1, column: o.col ?? 0 };
    server.ws.send({ type: "error", err: { message: `[refract] ${o.errors}`, stack: "", plugin: "refract", ...(loc !== undefined && { id: loc.file, loc }) } });
  };

  const stop = (): Promise<void> => {
    const c = child;
    child = undefined;
    closing = true;
    if (c === undefined || c.exitCode !== null || c.signalCode !== null) return Promise.resolve();
    return new Promise((done) => {
      const kill = setTimeout(() => c.kill("SIGKILL"), 5000);
      kill.unref();
      c.once("close", () => (clearTimeout(kill), done()));
      c.kill("SIGTERM");
    });
  };

  return {
    name: "refract",
    // the build, before the config is final: the manifest's peers and folder shape `resolve.dedupe` and `server.fs.allow`
    async config(user, env) {
      command = env.command;
      if (options.cwd === undefined && user.root !== undefined) root = resolve(user.root);
      core = findCore(root);
      first = buildOnce(core, root, options.only);
      const o = await first;
      // under Vitest an invalid theme fails the run here, with the messages
      if (vitest() && !o.ok) throw new Error(`[refract] the theme is invalid:\n${o.errors}`);
      const peers = Object.keys(o.peers).sort();
      const outside = o.folders.filter((f) => relative(root, f).startsWith("..") || isAbsolute(relative(root, f)));
      let allow: string[] | undefined;
      if (outside.length > 0) {
        const { searchForWorkspaceRoot } = await import("vite");
        allow = [...new Set([searchForWorkspaceRoot(root), ...outside])];
      }
      return { ...(peers.length > 0 && { resolve: { dedupe: peers } }), ...(allow !== undefined && { server: { fs: { allow } } }) };
    },
    // `vite build`: the first build's errors stop the build here, with the messages
    async buildStart() {
      const o = await first;
      if (o !== undefined && !o.ok && command === "build" && !vitest()) this.error({ message: `[refract] the theme is invalid:\n${o.errors}`, ...(o.file !== undefined && { id: resolve(root, o.file) }) });
    },
    configureServer(server) {
      if (vitest() || core === undefined) return;
      closing = false;
      const c = spawn(process.execPath, [core.bin, "build", "--watch", "--json", ...flags(options.only)], { cwd: root, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NO_COLOR: "1" } });
      child = c;
      let err = "";
      let buf = "";
      c.stderr!.on("data", (d: Buffer) => (err += d.toString()));
      c.stdout!.on("data", (d: Buffer) => {
        buf += d.toString();
        for (let nl = buf.indexOf("\n"); nl !== -1; nl = buf.indexOf("\n")) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (line === "") continue;
          let o: Outcome;
          try {
            o = readOutcome(root, JSON.parse(line) as Parameters<typeof readOutcome>[1]);
          } catch {
            continue;
          }
          if (!o.ok) {
            shown = o;
            send(server, o);
          } else if (shown !== undefined) {
            shown = undefined;
            server.ws.send({ type: "full-reload" });
          }
        }
      });
      c.on("error", (e) => send(server, failure(`could not run refract build --watch: ${e.message}`)));
      c.on("close", (code) => {
        if (closing || child !== c) return;
        child = undefined;
        shown = failure(`refract build --watch stopped (exit ${code ?? "signal"})${err.trim() === "" ? "" : `:\n${err.trim()}`}`);
        send(server, shown);
      });
      // a page that opens while the theme is invalid shows the messages too
      server.ws.on("connection", () => {
        if (shown !== undefined) send(server, shown);
      });
      server.httpServer?.once("close", () => void stop());
      process.once("exit", () => child?.kill("SIGTERM"));
    },
    async closeBundle() {
      if (command === "serve") await stop();
    },
  };
}
