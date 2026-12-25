// The one envelope every `--json` prints (ADR 0011 decision 8): `{ refract, command, ok, counts, messages, findings, result? }`. It is core's, built at `finish()` in `packages/refract/src/cli/index.ts`; the same field names,
// order and rules are copied here because core does not export it (a core export would grow `./build`, whose size is budgeted): `ok` is true exactly when the exit code is 0, `counts` counts every message by level, a message
// with a `project.` code is a finding and the rest are messages, and `result` is left out on a usage error (exit 2).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import type { Message } from "./audit.js";

export interface Counts {
  error: number;
  warning: number;
  note: number;
}
export interface Envelope {
  refract: string;
  command: string;
  ok: boolean;
  counts: Counts;
  messages: Message[];
  findings: Message[];
  result?: unknown;
}

/**
 * The version of the core that ran: the one a built model carries (`ThemeModel.version`, passed in), else the one this module's own `require` resolves (the CommonJS bin, so the core tools imports),
 * else the project's folder (the function form in an ES module), never a guess: "unknown" when none can be read.
 */
function coreVersion(fromModel: string | undefined, cwd: string): string {
  if (fromModel !== undefined) return fromModel;
  try {
    const file = typeof require === "function" ? require.resolve("@theme-registry/refract/package.json") : createRequire(join(cwd, "noop.js")).resolve("@theme-registry/refract/package.json");
    return (JSON.parse(readFileSync(file, "utf8")) as { version: string }).version;
  } catch {
    return "unknown";
  }
}

/** The envelope of a run: `result` is kept for exit 0 and 1, left out for a usage error (2). */
export function envelope(command: string, code: number, messages: readonly Message[], result?: unknown, version?: { model?: string; cwd?: string }): Envelope {
  const count = (level: string): number => messages.filter((m) => m.level === level).length;
  return {
    refract: coreVersion(version?.model, version?.cwd ?? process.cwd()),
    command,
    ok: code === 0,
    counts: { error: count("error"), warning: count("warning"), note: count("note") },
    messages: messages.filter((m) => !m.code.startsWith("project.")),
    findings: messages.filter((m) => m.code.startsWith("project.")),
    ...(result !== undefined && code <= 1 && { result }),
  };
}
