// The message shape and its text form (conventions C1). Every pass reports through this one shape.

export type Level = "error" | "warning" | "note";

export interface Message {
  /** Stable id `<area>.<name>`, registered in codes.ts (C5–C7). */
  code: string;
  level: Level;
  /** Raw-theme path (C9); "" for the theme root. */
  path: string;
  /** Lower-case start, no final full stop. */
  problem: string;
  /** Required for error and warning; optional for a note. */
  fix?: string;
  theme?: string;
  /** The other entries a message is about (C3). */
  sources?: { path: string; theme?: string }[];
  file?: string;
  line?: number;
  col?: number;
}

/**
 * Text form: `[<file>:<line>:<col> ]<level>[<code>] <path>[ in <theme>]: <problem>[; <fix>][ (also: <source>[ in <theme>], …)]`
 * (C1 with the level and code before the path, Q523). The ` (<condition>)` part after the path is left out until
 * conditions exist. The theme root path "" prints as `(root)`.
 */
export function formatMessage(m: Message): string {
  let out = "";
  if (m.file !== undefined) out += `${m.file}${m.line !== undefined ? `:${m.line}${m.col !== undefined ? `:${m.col}` : ""}` : ""} `;
  out += `${m.level}[${m.code}] ${m.path === "" ? "(root)" : m.path}`;
  if (m.theme) out += ` in ${m.theme}`;
  out += `: ${m.problem}`;
  if (m.fix) out += `; ${m.fix}`;
  if (m.sources?.length) out += ` (also: ${m.sources.map((s) => (s.path === "" ? "(root)" : s.path) + (s.theme ? ` in ${s.theme}` : "")).join(", ")})`;
  return out;
}
