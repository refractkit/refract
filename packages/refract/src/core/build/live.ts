// Live trees (ADR 0003 decision 4, ADR 0011 decision 10, Q529 style: a field of the build summary, not a message). A live tree is the closure, over both kinds of edge (an alias and a derivation), of a seed marked `live` or of an
// `{ external }` / `{ var }` source: every token that reads a member of it is a member. The summary lists each tree by its seed and size; a live seed may not have a table on a user-flipped mode.
import type { Context, Token } from "../model/types.js";
import { exprsOf, refsOf, walk } from "./values.js";

export interface LiveTree {
  /** The seed's path: a token marked `live`, or the token that is itself an `{ external }` or `{ var }`. */
  seed: string;
  /** The tokens in the tree, the seed included. A token may sit in two trees (it reads a member of each): it is counted in both, so the sizes don't add up to the token count. */
  tokens: number;
}

/** What the live-seed rule says about one token: the user-flipped modes its own table sets. */
export interface LiveTable {
  path: string;
  modes: string[];
}

/** A source the build can't know, at any depth of any of the token's values (a join's part, a mode override): an `{ external }`, a `{ var }`, or a colour `join` (its text can hold a `color-mix()` the build doesn't resolve). */
const isSource = (t: Token): boolean => {
  let found = false;
  for (const e of exprsOf(t)) walk(e, (x) => void (found ||= x.kind === "external" || x.kind === "var" || (x.kind === "derive" && x.fn === "join" && t.kind === "color")));
  return found;
};
/** A seed is a token the author wrote: a step a generator made (its `source` is the generator's key) carries `live` from its seed and is part of its tree. */
const isSeed = (t: Token): boolean => t.live === true && (t.source === undefined || t.source === t.path);

/** The live trees of one token set, in the tokens' order. */
export function reportLive(tokens: readonly Token[]): LiveTree[] {
  const readers = new Map<string, string[]>();
  for (const t of tokens) for (const p of new Set(exprsOf(t).flatMap(refsOf))) (readers.get(p) ?? readers.set(p, []).get(p)!).push(t.path);
  const out: LiveTree[] = [];
  for (const root of tokens) {
    if (!isSeed(root) && !isSource(root)) continue;
    const seen = new Set<string>([root.path]);
    const queue = [root.path];
    for (let p = queue.pop(); p !== undefined; p = queue.pop()) for (const r of readers.get(p) ?? []) if (!seen.has(r)) {
        seen.add(r);
        queue.push(r);
      }
    out.push({ seed: root.path, tokens: seen.size });
  }
  return out;
}

/** The live seeds that have a table on a user-flipped mode (every mode but one marked `flip: false`, ADR 0003 decision 4). */
export function liveTables(tokens: readonly Token[], context: Context): LiveTable[] {
  const out: LiveTable[] = [];
  for (const t of tokens) {
    if (!isSeed(t)) continue;
    const modes = [...new Set(t.overrides.flatMap((o) => Object.keys(o.condition.mode ?? {})))].filter((m) => context.modes[m] !== undefined && context.modes[m]!.flip !== false);
    if (modes.length > 0) out.push({ path: t.path, modes });
  }
  return out;
}

/** The live seeds whose own value is not a literal (a `{ ref }` to a token with a table, a derivation): `live` goes on the seed the token reads. */
export const liveNotLiteral = (tokens: readonly Token[]): string[] => tokens.filter((t) => isSeed(t) && t.value.kind !== "literal").map((t) => t.path);

/** The tokens that write a path-form `{ external: "colors.surface" }` (a written variable starts with `--`), at any depth of any of their values. */
export function externalPaths(tokens: readonly Token[]): string[] {
  const out: string[] = [];
  for (const t of tokens) {
    let found = false;
    for (const e of exprsOf(t)) walk(e, (x) => void (found ||= x.kind === "external" && !x.name.startsWith("--")));
    if (found) out.push(t.path);
  }
  return out;
}
