// The message shape and its text form (conventions C1). Every pass reports through this one shape.

export type Level = "error" | "warning" | "note";

/**
 * A safe fix at `path` (raw-theme segments). "Safe" is the contract `--fix` relies on: applying it gives a theme that passes every check this fault belonged to, and applying it
 * again changes nothing. One edit per message; a fault with several places is one message each. Two shapes:
 *  - `value`: replace the value at `path` with `value`; a `path` that names a key the object lacks adds it (a missing `format`).
 *  - `rename`: the last segment of `path` is a key; give it the name `rename`, keeping its value, its position and its comments (`background-color` to `backgroundColor`).
 *    Chosen over an edit of the parent object because a parent's `value` would replace the whole object's text, losing the comments and the formatting inside it.
 * @experimental Experimental until an adapter needs it frozen: a 0.2.x patch may change it, with a changelog note.
 */
export interface Edit {
  path: readonly (string | number)[];
  /** The new value (a `value` edit). */
  value?: unknown;
  /** The new name of the key at `path` (a rename; no `value`). */
  rename?: string;
}
/** A change the author may want, never applied by `--fix` (a did-you-mean is a suggestion, not a fix). @experimental Experimental until an adapter needs it frozen: a 0.2.x patch may change it, with a changelog note. */
export interface Suggestion {
  text: string;
  edit?: Edit;
}

/** @experimental Experimental until an adapter needs it frozen: a 0.2.x patch may change it, with a changelog note. */
export interface Message {
  /** Stable id `<area>.<name>`, registered in codes.ts (C5–C7). */
  code: string;
  /** The effective level: the code's registered level, or the one a rule sets for this message (`additions: "error"` makes `merge.addition` an error). The config's `messages` map is applied over it by the build. */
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
  /** Every name a message about several is about, with its line and its own fix. */
  names?: readonly { name: string; line: number; fix: string; file?: string }[];
}

/**
 * Text form: `[<file>:<line>:<col>: ]<level>[<code>] <path>[ in <theme>]: <problem>[; <fix>][ (also: <source>[ in <theme>], …)]`
 * (C1 with the level and code before the path). The ` (<condition>)` part after the path is left out until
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
