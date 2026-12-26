// The loader of a watch rebuild (ADR 0006 "The watch loop"): one worker thread per run imports the config, the theme files and the include modules, so each rebuild sees every module they
// import as it is on disk, and nothing piles up in this process's module cache (a main-thread `import()` keeps every module it ever loaded). The worker (`load-worker.ts`) reports the
// project files it loaded; they become sources. A value that cannot cross to this thread (a function in a config's inline adapter) is loaded here instead, with the cache busted for the
// file itself only. Plain `refract build` does not use this: one load, in this process.
import { existsSync } from "node:fs";
import { Worker } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { exportOf, failureOf, importConfigModule } from "./load-module.js";
import type { Imported } from "./load-module.js";

export interface FreshLoader {
  /** Imports a module afresh; never throws. */
  load(file: string): Promise<Imported>;
  /** The project files the worker loaded, with what each held then. */
  loaded: Map<string, string | null>;
  /** Ends the worker. */
  close(): Promise<void>;
}

interface Answer {
  id: number;
  loaded?: { file: string; hash: string | null }[];
  hasDefault?: boolean;
  data?: unknown;
  error?: { message: string; stack?: string; code?: string };
  unclonable?: true;
}

let nonce = 0;
/** The worker's file: `.ts` when this one is (the tests run the sources), else `.cjs` beside the bundle. */
const workerFile = (): string => {
  const beside = fileURLToPath(new URL(import.meta.url.endsWith(".ts") ? "./load-worker.ts" : "./load-worker.cjs", import.meta.url));
  // the `./node` entry is bundled at the package's `dist/`, the worker is at `dist/cli/`
  return existsSync(beside) ? beside : fileURLToPath(new URL("./cli/load-worker.cjs", import.meta.url));
};

export function startLoader(root: string): FreshLoader {
  let worker: Worker | undefined;
  let id = 0;
  const waiting = new Map<number, { file: string; done: (a: Answer | undefined) => void }>();
  const loaded = new Map<string, string | null>();
  const give = (a: Answer | undefined): void => {
    for (const w of waiting.values()) w.done(a);
    waiting.clear();
  };
  const open = (): Worker => {
    if (worker !== undefined) return worker;
    const w = new Worker(workerFile(), { workerData: { root } });
    w.on("message", (a: Answer) => {
      for (const l of a.loaded ?? []) loaded.set(l.file, l.hash);
      const p = waiting.get(a.id);
      waiting.delete(a.id);
      p?.done(a);
    });
    // a worker that dies answers nothing: every waiting load falls back to this thread
    w.on("error", () => give(undefined));
    w.on("exit", () => give(undefined));
    worker = w;
    return w;
  };
  return {
    loaded,
    load: async (file) => {
      const answer = await new Promise<Answer | undefined>((done) => {
        const n = ++id;
        waiting.set(n, { file, done });
        try {
          open().postMessage({ id: n, file });
        } catch {
          waiting.delete(n);
          done(undefined);
        }
      });
      if (answer === undefined || answer.unclonable === true) return importConfigModule(file, ++nonce);
      if (answer.error !== undefined) {
        const e = Object.assign(new Error(answer.error.message), { ...(answer.error.code !== undefined && { code: answer.error.code }) });
        if (answer.error.stack !== undefined) e.stack = answer.error.stack;
        return { failure: failureOf(e, file) };
      }
      return answer.hasDefault === true ? { data: answer.data } : exportOf({}, file);
    },
    close: async () => {
      const w = worker;
      worker = undefined;
      if (w !== undefined) await w.terminate();
    },
  };
}
