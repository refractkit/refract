// The watch loop of `refract build --watch` and `refract dev -- <cmd>` (ADR 0006 "The watch loop" and "Writes", ADR 0011 decision 8). The CLI hands it one build run that prints
// itself (`rebuild`) and the files that run read (`Sources`); the loop rebuilds when one of them changes.
//
// Rules decided here:
//  - the watcher is Node's own `fs.watch`, no dependency, and never recursive: a recursive watch of a glob base such as the project folder would watch `node_modules` and `.git`. It
//    watches the folder of every file the last build read (the config, each theme file and every module they import, the files `extends` names, every include file), so an editor that
//    saves by renaming a new file over the old one still shows; and for each include glob, every folder under its base that `include.ts` would not skip (no `node_modules`, `.git`, `dist`,
//    `build`, `.next`, `out`): a new file that matches the glob (and no `!` entry) rebuilds, and so does a new folder, which is watched from the next run on. A folder event counts only when it
//    names a read file, or such a path. A read file is checked first: a source inside an output folder still rebuilds; any other path in an output folder never does, so the loop cannot feed
//    itself. The config and theme files a folder could hold (`refract.config.*`, `theme.*`) are watched even when the last run found none: a first valid file shows.
//  - a folder that is not there (a glob base not made yet, a folder deleted) is watched through its nearest existing parent, and that watcher is replaced by the real one after the next run; a
//    folder that disappears while watched is dropped and re-watched the same way. A watcher's 'error' is logged, the watcher dropped, and the folders re-watched half a second later.
//  - the set is recomputed after every run: a file that a rebuild starts to read is watched from then on. A change is known by content, never by a clock (file times are coarse): each run
//    keeps a hash of every file when it first names it; an event whose file still has that hash is dropped (a rewrite of the same text, or an event from before the run that read it), and a
//    file that differs from it when the run ends queues one more run, so an edit made during a build, before the watcher stood, is not lost.
//  - an edit made while the watchers were being set up (a file changes, or a file or folder comes into a glob's folder) shows in the comparison of what each run read with what is there when it ends, and
//    queues one more run. Some systems report no event for a change made in the first moments after a watcher starts (macOS, longer on a busy machine), so a second after new watchers stand
//    the files are compared once more, and the names in the newly watched folders.
//  - changes are debounced (50 ms); a rebuild in flight queues one more, never two. Each run is told its number and the files that triggered it (`start` for the first).
//  - each run prints `[refract]` lines (`index.ts`: the per-output counts and time, then the errors with the messages); one NDJSON envelope under `--json` (with `seq` and `trigger`), stdout
//    carrying nothing else. A theme with an error keeps its last output (the CLI writes nothing of it) and the loop goes on.
//  - every rebuild loads the config and the themes in a fresh worker thread (`fresh-loader.ts`), so every module they import is fresh and none piles up in this process's module cache; the
//    modules the worker loaded under the project become sources. (Where the loaded value cannot cross to this thread, the run loads that file here instead.)
//  - `dev` starts the child after the first build (a failed one too), with stdin inherited; its stdout goes to stderr under `--json`, so stdout stays the envelopes. On POSIX the child is
//    its own process group (`detached`), so the terminal's SIGINT reaches refract only and is forwarded once, to the group; on Windows it runs through the shell. The child's PATH has the
//    project's `node_modules/.bin` first. The run ends with the child's code when it exits by itself; a stop by SIGINT is 130 and by SIGTERM 143 whatever the child returns: the signal goes to
//    the group, the child is waited for, and a second signal, or 5 s after the first, is SIGKILL to the group. Whatever is left in the group is killed when the run ends. A command that
//    cannot start is 127. With no child (`build --watch`) a signal ends the run after the build in flight.
//  - for tests: `MainOptions.signal` stops the loop (exit 0 after the rebuild in flight, the child stopped with SIGTERM), and `watchLoop` takes the watcher and the timer as
//    arguments, so its logic runs with neither the file system nor real time.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, fstatSync, readdirSync, readFileSync, realpathSync, statSync, watch as fsWatch } from "node:fs";
import { constants as osConstants } from "node:os";
import { delimiter, dirname, isAbsolute, join, matchesGlob, relative, resolve, sep } from "node:path";
import { hiddenPath } from "./include.js";
import { gitignore, notProject, stampOf } from "./scan.js";
import type { Imported } from "./load-module.js";
import type { MainOptions, Writer } from "./index.js";

const GLOB = /[*?[\]{}()!]/;
/** The names core reads when it finds the config and the theme in a folder: watched even before they exist. */
const CANDIDATES = ["refract.config.ts", "refract.config.js", "refract.config.json", "theme.ts", "theme.js", "theme.json"];
export const DEBOUNCE_MS = 50;
/** After new watchers stand, what is there is compared once more: a change made before a watcher reports is not lost. */
export const RECHECK_MS = 1000;
/** After the first SIGINT or SIGTERM a child that has not gone is killed. */
export const KILL_AFTER_MS = 5000;

/** What one build run read: the files, the include globs (their folder and pattern, relative to the project) and the folders it wrote to. */
export interface Sources {
  files: Set<string>;
  /** What each file held when the run first named it (null: it was not there): the run's baseline, so a change is known by content, not by a clock. */
  hashes: Map<string, string | null>;
  globs: { base: string; pattern: string; negated: string[]; /** What the base held when the run expanded the glob. */ listing: string }[];
  ignored: string[];
  /** The folder whose text files the run scanned for token trimming (no `content` written): a new file in it, not hidden, is a change. */
  scanRoot?: string;
  /** Every folder the project scan watches: the folders of the listed files and every folder a walk reaches (an empty one too), so a file made later in one is seen. */
  scanFolders?: string[];
  /** The files the content scan read, with their stamp: after the first run they are checked for an edit made during the run by size and modified time (the scan hashed them as it read them), not hashed again. */
  fromScan: Map<string, string>;
  /** How this run imports a theme, config or include module (a fresh worker's); absent: in this process. */
  load?: (file: string) => Promise<Imported>;
  /** `check --fix`: the text a JSON theme, config or include file has in memory instead of on disk. */
  text?: (abs: string) => string | undefined;
  /** The theme file the run builds first, as the messages name it: the start line shows it. */
  main?: string;
  file(abs: string): void;
  /** A file the content scan read, with the hash of what it read: a source without reading it again. */
  scanned(abs: string, hash: string, stamp: string): void;
  includeEntries(cwd: string, entries: readonly string[]): void;
  ignore(abs: string): void;
  /** The run wrote this file itself (the token types): what it holds now is the run's baseline, so the write is not a change that starts another run. A file the run did not read is left alone. */
  rebase(abs: string): void;
}
export const hashOf = (file: string): string | null => {
  try {
    return createHash("sha1").update(readFileSync(file)).digest("hex");
  } catch {
    return null;
  }
};
export function newSources(): Sources {
  const s: Sources = {
    files: new Set(),
    fromScan: new Map(),
    hashes: new Map(),
    globs: [],
    ignored: [],
    file: (abs) => {
      const f = resolve(abs);
      s.files.add(f);
      if (!s.hashes.has(f)) s.hashes.set(f, hashOf(f));
    },
    scanned: (abs, hash, stamp) => {
      const f = resolve(abs);
      s.files.add(f);
      s.fromScan.set(f, stamp);
      s.hashes.set(f, hash);
    },
    ignore: (abs) => void s.ignored.push(resolve(abs)),
    rebase: (abs) => {
      const f = resolve(abs);
      if (!s.files.has(f)) return;
      s.hashes.set(f, hashOf(f));
      if (s.fromScan.has(f)) s.fromScan.set(f, stampOf(f) ?? "");
    },
    includeEntries: (cwd, entries) => {
      const negated = entries.filter((e) => e.startsWith("!")).map((e) => e.slice(1).replace(/^\.\//, "").replace(/\\/g, "/"));
      for (const raw of entries) {
        if (raw.startsWith("!")) continue;
        const entry = raw.replace(/^\.\//, "").replace(/\\/g, "/");
        let isFile = false;
        try {
          isFile = statSync(resolve(cwd, entry)).isFile();
        } catch {
          // a glob, or a path that is not there yet
        }
        if (isFile || !GLOB.test(entry)) {
          s.file(resolve(cwd, entry));
          continue;
        }
        // the folder a glob starts in: its leading segments with no glob character
        const base: string[] = [];
        for (const seg of entry.split("/")) {
          if (GLOB.test(seg)) break;
          base.push(seg);
        }
        const at = resolve(cwd, ...base);
        s.globs.push({ base: at, pattern: entry, negated, listing: listing(at) });
      }
    },
  };
  return s;
}

export interface Watcher {
  close(): void;
}
/** Why a run happens: its number, and the files that changed since the last one (absolute; `start` for the first run). */
export interface RunInfo {
  seq: number;
  trigger: string[];
  /** Every file that triggered the run was read only by the content scan (not the theme, the config, an include or a module): a run that then changes nothing prints nothing, so a log piped into the project (`| tee watch.log`) cannot feed the loop. */
  scanOnly?: boolean;
}
export interface LoopDeps {
  cwd: string;
  /** One build run, printing itself; it names the files it reads in `sources`. */
  rebuild(sources: Sources, info: RunInfo): Promise<void>;
  /** Watches `dir` (not its subfolders); `onEvent` gets the name of what changed, or null; `onError` gets a failure of the watcher. Returns undefined when the folder cannot be watched. */
  watch(dir: string, onEvent: (name: string | null) => void, onError: (e: Error) => void): Watcher | undefined;
  /** Runs `fn` after `ms`; returns the way to cancel it. */
  timer(fn: () => void, ms: number): () => void;
  /** Resolves when the loop must stop. */
  stop: Promise<unknown>;
  /** A file this process writes its own output to (`refract build --watch > watch.log` inside the project): a write to it is never a change, or the loop would feed itself. */
  own?(abs: string): boolean;
  /** Called once, after the first run and the first watchers. */
  started?(sources: Sources): void;
  /** Called once, after `started` (`dev` starts its child here). */
  afterFirst?(): void;
  /** A watcher failed: said to the person. */
  warn?(text: string): void;
  /** A rebuild threw: an internal error. The loop ends. */
  fatal(e: unknown): void;
}

const inside = (dir: string, p: string): boolean => p === dir || p.startsWith(dir + sep);
const isDir = (p: string): boolean => {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
};
/** `base` and every folder under it that an include glob never searches. */
function folders(base: string): string[] {
  const out = [base];
  try {
    for (const e of readdirSync(base, { withFileTypes: true })) if (e.isDirectory() && !hiddenPath(e.name)) out.push(...folders(join(base, e.name)));
  } catch {
    // gone while reading
  }
  return out;
}
/** Every name under `base` an include glob could match, with its folder: two listings differ when a file or a folder came or went. */
function listing(base: string): string {
  const out: string[] = [];
  for (const dir of folders(base)) {
    try {
      for (const e of readdirSync(dir)) out.push(join(dir, e));
    } catch {
      // gone
    }
  }
  return out.sort().join("\n");
}
const nearest = (dir: string): string => {
  let d = dir;
  while (!existsSync(d) && dirname(d) !== d) d = dirname(d);
  return d;
};

/** The loop: build, watch, rebuild on change until `stop` resolves; then wait for the run in flight and close the watchers. */
export async function watchLoop(d: LoopDeps): Promise<void> {
  const watchers = new Map<string, Watcher>();
  /** The folders watched in place of one that is not there. */
  const standIns = new Set<string>();
  // what the project's root `.gitignore` covers (read once, here): a change under it is no change of the project
  // in a git work tree git itself decides (`git check-ignore`, nested files and the global excludes included), as the scan's `git ls-files` lister does; elsewhere a small matcher reads the root file
  const inGit = ((): boolean => {
    try {
      return spawnSync("git", ["rev-parse", "--is-inside-work-tree"], { cwd: d.cwd, encoding: "utf8" }).stdout.trim() === "true";
    } catch {
      return false;
    }
  })();
  const gitIgnores = gitignore(d.cwd);
  /** Which of these absolute paths git ignores, in one call; a path that is gone is asked as a folder too. A failure of git says none (they stay watched). */
  const gitIgnoredAmong = (paths: readonly string[]): Set<string> => {
    const rel = new Map(paths.map((p) => [p, relative(d.cwd, p).split(sep).join("/")] as const));
    const asked = [...rel.values()].flatMap((r, i) => (r === "" || r.startsWith("..") ? [] : existsSync(paths[i]!) ? [r] : [r, `${r}/`]));
    const out = new Set<string>();
    if (asked.length === 0) return out;
    const r = spawnSync("git", ["check-ignore", "--stdin", "-z"], { cwd: d.cwd, input: `${asked.join("\0")}\0`, encoding: "utf8" });
    if (r.status !== 0 && r.status !== 1) return out;
    const hit = new Set(r.stdout.split("\0"));
    for (const [p, q] of rel) if (hit.has(q) || hit.has(`${q}/`)) out.add(p);
    return out;
  };
  /** Events of git projects wait here for one `check-ignore` call. */
  const asking = new Map<string, string>();
  let asked: (() => void) | undefined;
  const askGit = (abs: string, name: string): void => {
    asking.set(abs, name);
    if (asked !== undefined) return;
    asked = d.timer(() => {
      asked = undefined;
      const batch = [...asking];
      asking.clear();
      const ignored = gitIgnoredAmong(batch.map(([p]) => p));
      for (const [p] of batch) if (!ignored.has(p)) trigger(p);
    }, 0);
  };
  const gitIgnored = (abs: string): boolean => {
    const segs = relative(d.cwd, abs).split(sep);
    if (segs[0] === "" || segs[0] === ".." || isAbsolute(segs[0]!)) return false;
    try {
      return segs.some((_, i) => gitIgnores(segs.slice(0, i + 1).join("/"), i < segs.length - 1 || isDir(abs)));
    } catch {
      return false; // a pattern the matcher cannot read: the path stays watched
    }
  };
  let sources = newSources();
  let inflight: Sources | undefined;
  let current: Promise<void> | undefined;
  let queued = false;
  let stopping = false;
  let seq = 0;
  const pending = new Set<string>();
  let cancel: (() => void) | undefined;
  let cancelSync: (() => void) | undefined;
  let cancelCheck: (() => void) | undefined;
  /** The folders whose watcher is new since the last check, with the names each held when it started. */
  const fresh = new Map<string, Set<string>>();

  const relevant = (dir: string, name: string | null): boolean | "git" => {
    if (name === null) return true;
    const abs = resolve(dir, name);
    if (d.own?.(abs)) return false;
    // a file a run read comes first, so a source inside an output folder still counts; its content must differ from what the latest run read (a rewrite of the same text, or an event from
    // just before the run that already read it, is not a change)
    const base = inflight ?? sources;
    if (base.files.has(abs)) return base.hashes.get(abs) !== hashOf(abs);
    if (sources.ignored.some((i) => inside(i, abs))) return false;
    if (CANDIDATES.some((c) => resolve(d.cwd, c) === abs)) return true;
    // a file or folder that appeared (or went) in the scanned project: the next run lists it again, unless the project's `.gitignore` covers it (decided last)
    const listed = sources.scanRoot !== undefined && inside(sources.scanRoot, abs) && abs !== sources.scanRoot && !notProject(relative(sources.scanRoot, abs));
    if (listed) {
      if (inGit) return "git";
      if (!gitIgnored(abs)) return true;
    }
    // in a stand-in's folder: the folder it stands for, or one above it, appearing
    if (standIns.has(dir) && [...[...sources.files].map((f) => dirname(f)), ...sources.globs.map((g) => g.base)].some((w) => inside(abs, w))) return true;
    for (const g of sources.globs) {
      if (!inside(g.base, abs) || abs === g.base) continue;
      const rel = relative(d.cwd, abs).split(sep).join("/");
      if (hiddenPath(relative(g.base, abs)) || rel.startsWith("..")) continue;
      if (isDir(abs) || (matchesGlob(rel, g.pattern) && !g.negated.some((x) => matchesGlob(rel, x)))) return true;
    }
    return false;
  };
  // a file named by its real path (a module the build imported) and by the project's path is one file: both are said as the project's
  let real = d.cwd;
  try {
    real = realpathSync(d.cwd);
  } catch {
    // not there
  }
  const same = (abs: string): string => (real !== d.cwd && inside(real, abs) ? resolve(d.cwd, relative(real, abs)) : abs);
  const trigger = (abs?: string): void => {
    if (stopping) return;
    if (abs !== undefined) pending.add(same(abs));
    cancel?.();
    cancel = d.timer(() => {
      cancel = undefined;
      if (current !== undefined) queued = true;
      else current = run();
    }, DEBOUNCE_MS);
  };
  const drop = (key: string): void => {
    watchers.get(key)?.close();
    watchers.delete(key);
  };
  const namesIn = (dir: string): Set<string> => {
    try {
      return new Set(readdirSync(dir));
    } catch {
      return new Set();
    }
  };
  const onEvent = (dir: string, name: string | null): void => {
    const hit = relevant(dir, name);
    // a watched folder that is gone (deleted, or moved): its watcher is dead; the folders are watched again after the run it triggers
    if (!existsSync(dir)) {
      drop(dir);
      trigger();
      return;
    }
    if (hit === "git" && name !== null) askGit(resolve(dir, name), name);
    else if (hit) trigger(name === null ? undefined : resolve(dir, name));
  };
  /** The files the last run read that no longer hold what it read. */
  const changed = (): string[] =>
    [...sources.files].filter((f) => d.own?.(f) !== true && !(sources.fromScan.get(f) !== undefined && stampOf(f) === sources.fromScan.get(f)) && sources.hashes.get(f) !== hashOf(f));
  const recheck = (): void => {
    if (fresh.size === 0 || stopping) return;
    cancelCheck?.();
    cancelCheck = d.timer(() => {
      cancelCheck = undefined;
      if (stopping) return;
      // a run in flight reads the files anew; the check follows it
      if (current !== undefined) return;
      const dirs = [...fresh];
      fresh.clear();
      for (const f of changed()) trigger(f);
      for (const [dir, before] of dirs) {
        const now = namesIn(dir);
        for (const n of new Set([...before, ...now])) if (before.has(n) !== now.has(n)) onEvent(dir, n);
      }
    }, RECHECK_MS);
  };
  const sync = (): void => {
    const want = new Map<string, boolean>();
    const add = (dir: string): void => {
      const target = nearest(dir);
      want.set(target, target !== dir);
    };
    for (const f of [...sources.files, ...CANDIDATES.map((c) => resolve(d.cwd, c))]) add(dirname(f));
    for (const f of sources.scanFolders ?? []) add(f);
    for (const g of sources.globs) {
      if (existsSync(g.base)) for (const f of folders(g.base)) add(f);
      else add(g.base);
    }
    standIns.clear();
    for (const [dir, standIn] of want) if (standIn) standIns.add(dir);
    for (const key of [...watchers.keys()]) if (!want.has(key)) drop(key);
    for (const dir of want.keys()) {
      if (watchers.has(dir)) continue;
      const names = namesIn(dir);
      const w = d.watch(
        dir,
        (name) => onEvent(dir, name),
        (e) => {
          d.warn?.(`watching ${relative(d.cwd, dir) || "."} failed: ${e.message}; watching it again shortly`);
          drop(dir);
          if (!stopping && cancelSync === undefined)
            cancelSync = d.timer(() => {
              cancelSync = undefined;
              if (stopping) return;
              sync();
              recheck();
            }, 500);
        },
      );
      if (w === undefined) continue;
      watchers.set(dir, w);
      fresh.set(dir, names);
    }
  };
  async function run(): Promise<void> {
    try {
      do {
        queued = false;
        const mine = newSources();
        inflight = mine;
        // the files core looks for are baselined too (absent, until made), so one made while the watchers were being set up is not lost
        for (const c of CANDIDATES) mine.file(resolve(d.cwd, c));
        const trig = [...pending];
        pending.clear();
        seq++;
        const scanOnly = trig.length > 0 && trig.every((f) => sources.fromScan.has(f) && !CANDIDATES.some((c) => resolve(d.cwd, c) === f));
        await d.rebuild(mine, { seq, trigger: trig.length > 0 ? trig : seq === 1 ? ["start"] : [], ...(scanOnly && { scanOnly }) });
        sources = mine;
        inflight = undefined;
        if (!stopping) sync();
        if (seq === 1) d.started?.(sources);
        // a file edited while the run was reading it, before its watcher stood (the first run's), is not lost: it queues one more run
        for (const f of changed()) {
          queued = true;
          pending.add(same(f));
        }
        // the same for a file or folder that came into an include glob's folder while the watchers were being set up
        for (const g of sources.globs) {
          if (listing(g.base) === g.listing) continue;
          queued = true;
          pending.add(g.base);
        }
      } while (queued && !stopping);
    } catch (e) {
      d.fatal(e);
    } finally {
      inflight = undefined;
      current = undefined;
      recheck();
    }
  }

  current = run();
  await current;
  d.afterFirst?.();
  await d.stop;
  stopping = true;
  cancel?.();
  cancelSync?.();
  cancelCheck?.();
  if (current !== undefined) await current;
  for (const w of watchers.values()) w.close();
  watchers.clear();
}

/** What the CLI gives the loop. */
export interface WatchDeps {
  cwd: string;
  json: boolean;
  rebuild(sources: Sources, info: RunInfo): Promise<{ code: number }>;
  /** Said once, after the first run: what is being watched. */
  started(sources: Sources): void;
  stdout: Writer;
  stderr: Writer;
}

/** The files this process's stdout and stderr are redirected to, as `own` tells them (by device and inode, so a link or a relative path is the same file). */
export function ownOutput(fds: readonly number[] = [1, 2]): (abs: string) => boolean {
  const ids = new Set<string>();
  for (const fd of fds) {
    try {
      const st = fstatSync(fd);
      if (st.isFile()) ids.add(`${st.dev}:${st.ino}`);
    } catch {
      // closed
    }
  }
  return (abs) => {
    if (ids.size === 0) return false;
    try {
      const st = statSync(abs);
      return ids.has(`${st.dev}:${st.ino}`);
    } catch {
      return false;
    }
  };
}

const SIGNALS = [["SIGINT", 130], ["SIGTERM", 143]] as const;
type Stop = { code: number; signal?: "SIGINT" | "SIGTERM" | "abort" | undefined; childExited?: true };

/** `build --watch` (no `command`) and `dev -- <command>`: runs the loop with the file system, real time and the process; returns the exit code. */
export async function runWatch(deps: WatchDeps, o: MainOptions, command: readonly string[] | undefined): Promise<number> {
  let settle!: (s: Stop) => void;
  let stopped: Stop | undefined;
  const stop = new Promise<Stop>((r) => (settle = r));
  const end = (s: Stop): void => {
    if (stopped !== undefined) return;
    stopped = s;
    settle(s);
  };

  let child: ReturnType<typeof spawn> | undefined;
  let childDone: Promise<number> | undefined;
  let childExited = false;
  const posix = process.platform !== "win32";
  /** A signal to the child's process group (the child on Windows). */
  const signalChild = (sig: NodeJS.Signals): void => {
    if (child === undefined || childExited || child.pid === undefined) return;
    try {
      if (posix) process.kill(-child.pid, sig);
      else child.kill(sig);
    } catch {
      // already gone
    }
  };
  let asked = false;
  let killTimer: NodeJS.Timeout | undefined;
  /** The first stop asks the child to go (once, to the group, and SIGKILL after 5 s); a second one is SIGKILL now. */
  const stopChild = (sig: NodeJS.Signals): void => {
    if (child === undefined || childExited) return;
    if (asked) return signalChild("SIGKILL");
    asked = true;
    signalChild(sig);
    killTimer = setTimeout(() => signalChild("SIGKILL"), KILL_AFTER_MS);
  };

  // the bin's own signals (a test passes `signal` instead); a stop by one is 130 or 143. A second one while the child is going is SIGKILL.
  const handlers = o.inherit === true ? SIGNALS.map(([sig, code]) => {
    const f = (): void => {
      end({ code, signal: sig });
      stopChild(sig);
    };
    process.on(sig, f);
    return [sig, f] as const;
  }) : [];
  const onAbort = (): void => {
    end({ code: 0, signal: "abort" });
    stopChild("SIGTERM");
  };
  if (o.signal?.aborted === true) onAbort();
  else o.signal?.addEventListener("abort", onAbort, { once: true });

  const startChild = (): void => {
    if (command === undefined || stopped !== undefined) return;
    const toStderr = deps.json;
    // the project's own binaries first, as npm scripts have them
    const key = Object.keys(process.env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
    const env = { ...process.env, [key]: `${join(deps.cwd, "node_modules", ".bin")}${delimiter}${process.env[key] ?? ""}` };
    child = spawn(command[0]!, command.slice(1), {
      cwd: deps.cwd,
      env,
      detached: posix,
      shell: !posix,
      stdio: o.inherit === true ? ["inherit", toStderr ? 2 : "inherit", "inherit"] : ["inherit", "pipe", "pipe"],
    });
    if (o.inherit !== true) {
      child.stdout?.on("data", (b: Buffer) => (toStderr ? deps.stderr : deps.stdout).write(b.toString()));
      child.stderr?.on("data", (b: Buffer) => deps.stderr.write(b.toString()));
    }
    const c = child;
    childDone = new Promise<number>((done) => {
      c.on("error", (e) => {
        childExited = true;
        deps.stderr.write(`could not run ${command[0]}: ${e.message}\n`);
        done(127);
      });
      c.on("close", (code, sig) => {
        childExited = true;
        done(code ?? 128 + (sig !== null ? ((osConstants.signals as Record<string, number>)[sig] ?? 0) : 0));
      });
    });
    void childDone.then((code) => end({ code, childExited: true }));
  };

  let failure: unknown;
  try {
    await watchLoop({
      cwd: deps.cwd,
      rebuild: async (sources, info) => void (await deps.rebuild(sources, info)),
      watch: (dir, onEvent, onError) => {
        try {
          const w = fsWatch(dir, { persistent: true }, (_e, name) => onEvent(name === null ? null : String(name)));
          w.on("error", onError);
          return w;
        } catch {
          return undefined;
        }
      },
      timer: (fn, ms) => {
        const t = setTimeout(fn, ms);
        return () => clearTimeout(t);
      },
      stop,
      own: ownOutput(),
      started: (sources) => deps.started(sources),
      afterFirst: startChild,
      warn: (t) => void deps.stderr.write(`[refract] ${t}\n`),
      fatal: (e) => {
        failure = e;
        end({ code: 70 });
      },
    });
    if (failure !== undefined) throw failure;
    const why = stopped as Stop | undefined;
    // stopped from outside: the child was asked to go (to its group, once); it is waited for, and its own code is not used
    if (child !== undefined && childDone !== undefined && why?.childExited !== true) {
      // a signal or an abort already asked it to go (a second ask is SIGKILL): only a stop that asked nothing (an internal error) asks here
      if (!asked) stopChild("SIGTERM");
      await childDone;
    }
    return why?.code ?? 0;
  } finally {
    for (const [sig, f] of handlers) process.off(sig, f);
    o.signal?.removeEventListener("abort", onAbort);
    if (killTimer !== undefined) clearTimeout(killTimer);
    // whatever the child left in its group (a server's workers) goes with it
    if (child !== undefined && child.pid !== undefined) {
      childExited = false;
      signalChild("SIGKILL");
    }
  }
}
