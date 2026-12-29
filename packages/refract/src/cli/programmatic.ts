// The build and the watch of `refract build` and `refract build --watch`, as functions (`@refractkit/core/node`; the Vite plugin calls them in its own process, so no child process is left behind). They run the CLI's own
// `main` with `--json` and read the envelope it prints: what these return is what `refract build --json` prints (`Report`), plus `folders` (every folder the themes print to, absolute, written this run or not). Nothing is
// decided here: a change to what the CLI builds is a change to these.
import { main } from "./index.js";
import type { Message } from "../config.js";

/** The envelope `refract build --json` prints for one run, and the folders the build prints to. */
export interface Report {
  refract: string;
  command: string;
  ok: boolean;
  counts: { error: number; warning: number; note: number };
  messages: Message[];
  findings: Message[];
  result?: { files: { path: string; bytes: number }[]; types: { path: string; bytes: number }[]; out?: string; summary?: unknown };
  /** A watch run: its number (1 is the first build) and what changed (`start` for the first). */
  seq?: number;
  trigger?: string[];
  /** Every folder the themes print to, absolute, written this run or not. Empty when the config did not load. */
  folders: string[];
}

export interface BuildOptions {
  /** The project folder (where `refract.config.*` and the theme are read from). */
  cwd: string;
  /** Build only these themes or adapter instances (`refract build --only`). */
  only?: string | readonly string[];
}
export interface WatchOptions extends BuildOptions {
  /** Called after every run, the first build included, with that run's report. Runs one at a time. */
  onResult(report: Report): void;
  /** Called when a run failed inside core (not an invalid theme: that is a report with `ok: false`). The watch has stopped. */
  onError?(error: unknown): void;
}
export interface Watch {
  /** Stops the watch: waits for the run in flight and closes the watchers. Safe to call twice. */
  close(): Promise<void>;
}

const onlyArgs = (only: BuildOptions["only"]): string[] => (only === undefined ? [] : ["--only", typeof only === "string" ? only : only.join(",")]);
const none = { write: (): void => undefined };

/** Reads the envelopes out of what the CLI writes, a line at a time (a watch prints one per run). */
function reader(at: () => string[], each: (r: Report) => void): { write(t: string): void } {
  let buf = "";
  return {
    write(t) {
      buf += t;
      for (let nl = buf.indexOf("\n"); nl !== -1; nl = buf.indexOf("\n")) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (line === "") continue;
        let env: Omit<Report, "folders">;
        try {
          env = JSON.parse(line) as Omit<Report, "folders">;
        } catch {
          continue;
        }
        each({ ...env, folders: at() });
      }
    },
  };
}

/**
 * `refract build`, in this process: builds the project in `cwd` and writes its output folders, as the command does (a file whose content is unchanged is not rewritten). An invalid theme is not an exception: the report says `ok: false` with the messages and nothing is written. Rejects only when core itself fails.
 * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
 */
export async function build(options: BuildOptions): Promise<Report> {
  let folders: string[] = [];
  let report: Report | undefined;
  await main(["build", "--json", ...onlyArgs(options.only)], { cwd: options.cwd, stdout: reader(() => folders, (r) => (report = r)), stderr: none, folders: (d) => (folders = d) });
  if (report === undefined) throw new Error("refract build printed no report");
  return report;
}

/**
 * `refract build --watch`, in this process: builds once (the first `onResult`), then rebuilds on every change of the config, the theme and the files the build read, keeping the last output while the theme is invalid. `close()` stops it.
 * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
 */
export function watch(options: WatchOptions): Watch {
  let folders: string[] = [];
  const stop = new AbortController();
  const run = main(["build", "--watch", "--json", ...onlyArgs(options.only)], {
    cwd: options.cwd,
    stdout: reader(() => folders, (r) => options.onResult(r)),
    stderr: none,
    signal: stop.signal,
    folders: (d) => (folders = d),
  }).then(
    () => undefined,
    (e: unknown) => options.onError?.(e),
  );
  return {
    async close() {
      stop.abort();
      await run;
    },
  };
}
