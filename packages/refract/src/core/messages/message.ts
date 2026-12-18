// The message shape and its text form (conventions C1). Every pass reports through this one shape.

export type Level = "error" | "warning" | "note";

/**
 * A safe fix: replace the value at `path` (raw-theme segments) with `value`. "Safe" is the contract `--fix` relies on: applying it gives a theme
 * that passes every check this fault belonged to, and applying it again changes nothing (ADR 0011 decision 10). One edit per message; a fault
 * with several places is one message each.
 */
export interface Edit {
  path: readonly (string | number)[];
  value: unknown;
}
/** A change the author may want, never applied by `--fix` (ADR 0011: a did-you-mean is a suggestion, not a fix). */
export interface Suggestion {
  text: string;
  edit?: Edit;
}

export interface Message {
  /** Stable id `<area>.<name>`, registered in codes.ts (C5–C7). */
  code: string;
  /** The effective level: the code's registered level, or the one a rule sets for this message (`additions: "error"` makes `merge.addition` an error). The config's `messages` map is applied over it by M1.T2.S12, which settles the order. */
  level: Level;
  /** Raw-theme path (C9); "" for the theme root. */
  path: string;
  /** Lower-case start, no final full stop. */
  problem: string;
  /** Required for error and warning; optional for a note. */
  fix?: string;
  theme?: string;
  /** A safe fix `--fix` may apply: only on a code registered `fixable`. */
  edit?: Edit;
  /** Changes that are not safe to apply on their own. */
  suggestions?: Suggestion[];
  /** The other entries a message is about (C3). */
  sources?: { path: string; theme?: string }[];
  file?: string;
  line?: number;
  col?: number;
}

/**
 * Text form: `[<file>:<line>:<col>: ]<level>[<code>] <path>[ in <theme>]: <problem>[; <fix>][ (also: <source>[ in <theme>], …)]`
 * (C1 with the level and code before the path, Q523). The ` (<condition>)` part after the path is left out until
 * conditions exist. The theme root path "" prints as `(root)`.
 */
export function formatMessage(m: Message): string {
  let out = "";
  // C1: `file:line:col: ` with the colon at the end, as gcc and eslint print it, so editor problem matchers read it
  if (m.file !== undefined) out += `${m.file}${m.line !== undefined ? `:${m.line}${m.col !== undefined ? `:${m.col}` : ""}` : ""}: `;
  out += `${m.level}[${m.code}] ${m.path === "" ? "(root)" : m.path}`;
  if (m.theme) out += ` in ${m.theme}`;
  out += `: ${m.problem}`;
  if (m.fix) out += `; ${m.fix}`;
  if (m.sources?.length) out += ` (also: ${m.sources.map((s) => (s.path === "" ? "(root)" : s.path) + (s.theme ? ` in ${s.theme}` : "")).join(", ")})`;
  return out;
}
