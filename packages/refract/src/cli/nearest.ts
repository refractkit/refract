// nearest: the one rule behind `check.unknown-variable` (`refract check`) and `cli.content-unknown-var` (the build's content scan), step 201 (M1.T8.S17; ADR 0011 decision 10 "App CSS names"; Q1108-Q1110).
//
// Decided here:
//  - Only a name with the project's prefix (`--<prefix>-`) is judged; any other variable is the app's own. An empty prefix judges nothing (every `--x` would be a theme variable).
//  - Two sets, both from every theme built in the run (one merged set, so a name another theme prints is never unknown): `names` is every `--name` any instance printed (its CSS-family files and the core files, never the
//    `.json` ones): a printed name is a valid one. `readable` is what an app is meant to read and the only source of suggestions, taken from the build's manifest (parsed, not searched as text): the token variables, the
//    component and mixin variables, and the private padding variables (suggested last, the fix says so). Mode toggles and the generated `--_<prefix>-…` part variables are printed but never suggested.
//  - Nearest name, in order, public names before private ones: (1) by segments (the name split at `-`, `_`, `.` and camelCase, lowercased, the prefix dropped): the same segments in another order (`--app-ink-color`), or the
//    name's segments in order inside a printed name (`--app-ink` for `--app-color-ink`; the fewest extra segments win); a token path is a second key for its variable (`--app-typography-font-family` for `typography.fontFamily`).
//    (2) by edit distance on the segments joined, at most max(2, a third of the length); a printed name that is the name's own segments without the last ones (`--app-spacing` for `--app-spacing-lg`) is not a match.
//    A tie names every name tied (up to three; more is no suggestion). No match: the fix names the list command with a filter.
//  - The list the fix points at is `<runner> refract check --list=variables [filter]` (the runner is the project's package runner, as `init` prints it).
import type { BuildResult } from "../build.js";

/** What kind of variable an app may read: a token's, a component or mixin variable, a private padding variable. */
export type VarKind = "token" | "component" | "private";
export interface Readable {
  kind: VarKind;
  /** What made it: a token path, a component path, `mode <name>`. */
  source: string;
  /** The token or component path, for the filter of `--list=variables`. */
  path?: string;
}

/** What a build printed: every name (valid), and the names an app is meant to read with their source. */
export interface PrintedNames {
  /** Every name printed, with `--`. */
  names: Set<string>;
  readable: Map<string, Readable>;
}

/** The command that lists every variable name an app may read, with the runner the project uses (`npx`, `pnpm exec`, …). */
export const listCommand = (runner: string): string => `${runner} refract check --list=variables`;

const NAME = /--[\p{L}\p{N}_-]+/gu;

/** The readable variables of one build, from its manifest: the token variables, and the component and private ones of `variables`. */
export function readableOf(files: BuildResult["files"]): Map<string, Readable> {
  const out = new Map<string, Readable>();
  const text = files["manifest.json"];
  if (typeof text !== "string") return out;
  try {
    const parsed = JSON.parse(text) as { variables?: { name?: string; kind?: string; owner?: { property?: string; mode?: string } }[]; tokens?: Record<string, { variable?: string | null }> };
    for (const [path, t] of Object.entries(parsed.tokens ?? {})) if (typeof t.variable === "string") out.set(t.variable, { kind: "token", source: path, path });
    for (const v of parsed.variables ?? []) {
      if (typeof v.name !== "string" || out.has(v.name)) continue;
      if (v.kind === "component") out.set(v.name, { kind: "component", source: v.owner?.property ?? "", ...(v.owner?.property !== undefined && { path: v.owner.property }) });
      else if (v.kind === "private") out.set(v.name, { kind: "private", source: v.owner?.mode === undefined ? "" : `mode ${v.owner.mode}` });
    }
  } catch {
    // no manifest, nothing to suggest: the printed text still says which names are valid
  }
  return out;
}

/** The names a build printed (see the header). */
export function printedOf(result: BuildResult): PrintedNames {
  const names = new Set<string>();
  const texts = [...Object.values(result.outputs).flatMap((f) => Object.entries(f)), ...Object.entries(result.files)];
  for (const [file, text] of texts) if (typeof text === "string" && !file.endsWith(".json")) for (const m of text.matchAll(NAME)) names.add(m[0]);
  const readable = readableOf(result.files);
  for (const n of readable.keys()) names.add(n);
  return { names, readable };
}

/** Several themes' names as one set: a name printed by any theme is printed, and readable when any theme says so. */
export function merged(all: readonly PrintedNames[]): PrintedNames {
  const out: PrintedNames = { names: new Set(), readable: new Map() };
  for (const p of all) {
    for (const n of p.names) out.names.add(n);
    for (const [k, v] of p.readable) if (!out.readable.has(k) || (out.readable.get(k)!.kind === "private" && v.kind !== "private")) out.readable.set(k, v);
  }
  return out;
}

/** The words of a name or a token path: the prefix dropped, camelCase split, lowercased, split at `-`, `_`, `.`. */
export function segments(text: string, prefix: string): string[] {
  let t = text.replace(/^--/, "");
  for (const lead of [`_${prefix}-`, `${prefix}-`]) {
    if (prefix !== "" && t.startsWith(lead)) {
      t = t.slice(lead.length);
      break;
    }
  }
  return t.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[-_.\s]+/).filter((s) => s !== "");
}
/** The text a name is compared by in the edit distance: its segments joined. */
export const normalise = (text: string, prefix: string): string => segments(text, prefix).join("");

export const edit = (a: string, b: string): number => {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length]!;
};
const sameSet = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && [...a].sort().join("\0") === [...b].sort().join("\0");
const inOrder = (small: readonly string[], big: readonly string[]): boolean => {
  let i = 0;
  for (const s of big) if (s === small[i]) i++;
  return i === small.length;
};
/** `head` is the first segments of `long`, and `long` has more. */
const startsWith = (long: readonly string[], head: readonly string[]): boolean => head.length > 0 && head.length < long.length && head.every((s, i) => long[i] === s);

/** Whether a name is one this rule judges: it starts with `--<prefix>-` (never with an empty prefix). */
export const judged = (name: string, prefix: string): boolean => prefix !== "" && name.startsWith(`--${prefix}-`) && name.length > prefix.length + 3;

interface Candidate {
  name: string;
  segs: string[];
  joined: string;
  private: boolean;
}
export interface Fix {
  fix: string;
  suggestions: string[];
  private?: true;
}
const MOST = 3;

/** The nearest function of a run: `fix(name)` answers from the readable names, once per name. */
export function makeNearest(prefix: string, printed: PrintedNames, runner: string): (name: string) => Fix {
  const candidates: Candidate[] = [];
  for (const [name, info] of printed.readable) {
    for (const key of new Set([name, info.kind === "token" ? (info.path ?? "") : ""])) {
      if (key === "") continue;
      const segs = segments(key, prefix);
      if (segs.length > 0) candidates.push({ name, segs, joined: segs.join(""), private: info.kind === "private" });
    }
  }
  const list = listCommand(runner);
  const cache = new Map<string, Fix>();
  /** The names tied for the lowest score; none when more than `MOST` tie. */
  const lowest = (scores: Map<string, number>): string[] => {
    const min = Math.min(...scores.values());
    const names = [...scores].filter(([, s]) => s === min).map(([n]) => n).sort();
    return names.length > MOST ? [] : names;
  };
  const pick = (name: string, pool: readonly Candidate[]): string[] => {
    const want = segments(name, prefix);
    const joined = want.join("");
    const bySeg = new Map<string, number>();
    for (const c of pool) {
      if (c.name === name) continue;
      const score = sameSet(want, c.segs) ? 0 : want.length < c.segs.length && inOrder(want, c.segs) ? c.segs.length - want.length : -1;
      if (score >= 0) bySeg.set(c.name, Math.min(bySeg.get(c.name) ?? Infinity, score));
    }
    if (bySeg.size > 0) return lowest(bySeg);
    const limit = Math.max(2, joined.length / 3);
    const byEdit = new Map<string, number>();
    for (const c of pool) {
      if (c.name === name || startsWith(want, c.segs)) continue;
      const d = edit(joined, c.joined);
      if (d <= limit) byEdit.set(c.name, Math.min(byEdit.get(c.name) ?? Infinity, d));
    }
    return byEdit.size > 0 ? lowest(byEdit) : [];
  };
  return (name) => {
    const hit = cache.get(name);
    if (hit !== undefined) return hit;
    let out: Fix | undefined;
    for (const isPrivate of [false, true]) {
      const found = pick(name, candidates.filter((c) => c.private === isPrivate));
      if (found.length === 0) continue;
      out = isPrivate
        ? { fix: `${found.join(" or ")} ${found.length > 1 ? "are the nearest, but they are" : "is the nearest, but it is"} private (padding for the modes, not for an app to read): list the names an app may read with ${list}`, suggestions: found, private: true }
        : { fix: `use ${found.join(" or ")} (all names: ${list})`, suggestions: found };
      break;
    }
    if (out === undefined) {
      const hint = segments(name, prefix)[0];
      out = { fix: `no printed variable is near it: list the names with ${list}${hint === undefined ? "" : ` ${hint}`}, or remove it`, suggestions: [] };
    }
    cache.set(name, out);
    return out;
  };
}
