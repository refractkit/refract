// The content scan (ADR 0007 decision 8, Q1008, Q1032): the files the config's `content` globs list, read for the custom properties they name. It is the Node side's job: core's `build` runs in a
// browser and never reads a disk, so the CLI hands it `BuildOptions.scan`. A name is found wherever it is written (`var(--x-a)`, `getPropertyValue("--x-a")`, `bg-(--x-a)`), not only inside `var(`.
// M2.5: a utility class found in these files joins the scan here.
import { globSync, readFileSync, statSync } from "node:fs";
import { matchesGlob, resolve } from "node:path";

export interface Scan {
  /** How many files were read. */
  files: number;
  /** The custom-property names found that start with `--<prefix>-` (`--x-space-md`), sorted, each once. */
  vars: string[];
  /** The first file each name was found in, by name. */
  where: Record<string, string>;
  /** A name that ends in `-` (`--x-size-` of a template literal): dropped, once per file and text. */
  partial: { file: string; text: string }[];
  /** The globs that matched no file, as written. */
  unmatched: string[];
}

const NAME = "[\\p{L}\\p{N}_-]";
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const GLOB = /[*?[\]{}()!]/;

/** `content` as globs: an entry that is a folder is the folder's files (`src` is `src/**\/*`). */
export function contentGlobs(dir: string, content: readonly string[]): string[] {
  return content.map((g) => {
    if (g.startsWith("!") || GLOB.test(g)) return g;
    try {
      if (statSync(resolve(dir, g)).isDirectory()) return `${g.replace(/\/+$/, "")}/**/*`;
    } catch {
      // not there: the glob reports it
    }
    return g;
  });
}

export const skipped = (p: string): boolean => p.split(/[\\/]/).some((s) => s === "node_modules" || s === ".git");

/**
 * Expands `content` (relative to `dir`; a glob starting with `!` leaves files out; `skip` are folders, relative to `dir`, that are never read: the build's own output), reads each text file once and collects the
 * `--<prefix>-…` names in it. `node_modules` and files with a NUL byte in their first 8 KB are skipped.
 */
export function scanContent(dir: string, content: readonly string[], prefix: string, skip: readonly string[] = []): Scan {
  const lead = prefix === "" ? "--" : `--${prefix}-`;
  const re = new RegExp(`(?<!${NAME})${escape(lead)}${NAME}*`, "gu");
  const globs = contentGlobs(dir, content);
  const negated = globs.filter((g) => g.startsWith("!")).map((g) => g.slice(1).replace(/^\.\//, ""));
  const out = skip.map((f) => f.replace(/^\.\//, "").replace(/\/+$/, "")).filter((f) => f !== "" && f !== ".");
  const files = new Set<string>();
  const unmatched: string[] = [];
  for (const glob of globs.filter((g) => !g.startsWith("!"))) {
    const found = globSync(glob.replace(/^\.\//, ""), { cwd: dir, exclude: (p: string) => skipped(String(p)) }).filter((f) => !skipped(f) && !out.some((o) => f === o || f.startsWith(`${o}/`)) && !negated.some((x) => matchesGlob(f, x)));
    if (found.length === 0) unmatched.push(glob);
    for (const f of found) files.add(f);
  }
  const vars = new Set<string>();
  const where: Record<string, string> = {};
  const partial: Scan["partial"] = [];
  let read = 0;
  for (const f of [...files].sort()) {
    let bytes: Buffer;
    try {
      if (!statSync(resolve(dir, f)).isFile()) continue;
      bytes = readFileSync(resolve(dir, f));
    } catch {
      continue; // a folder the glob matched, or a file that went away
    }
    if (bytes.subarray(0, 8192).includes(0)) continue; // not text
    read++;
    const said = new Set<string>();
    for (const m of bytes.toString("utf8").matchAll(re)) {
      const name = m[0];
      if (name.endsWith("-")) {
        if (!said.has(name)) partial.push({ file: f, text: name });
        said.add(name);
        continue;
      }
      vars.add(name);
      where[name] ??= f;
    }
  }
  return { files: read, vars: [...vars].sort(), where, partial, unmatched };
}
