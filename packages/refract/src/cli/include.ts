// `include` on the Node side (ADR 0006 decision 2): each entry is a path or a glob, relative to the config's folder. A glob expands with Node's `globSync` like `content` does (and its `!` entries leave files out the
// same way), never reading `node_modules`, `.git`, a build folder (`dist`, `build`, `.next`, `out`) or an output folder of the config. The files of one entry are sorted by path, the entries keep the order written,
// and a file listed twice (by its real path) is taken once; `leave` are files (relative to the folder) never taken: the theme's own file is not its own partial (a default `src/**/*.theme.ts` can match it). `quiet` is the default
// include (Q1082): a glob that matches nothing says nothing; a written one is a note. The default never reaches `node_modules`, `.git`, a build folder or an output folder, as no glob does. An entry that is a file is a path, even with glob characters in its name (`app/[slug]/Page.theme.ts`); a path may leave the folder (`../shared/Card.theme.ts`).
import { existsSync, globSync, realpathSync, statSync } from "node:fs";
import { matchesGlob, resolve } from "node:path";
import type { Message } from "../build.js";
import { BUILD_FOLDERS, skipped } from "./scan.js";

const GLOB = /[*?[\]{}()!]/;
/** A path an include glob never searches: under `node_modules` or `.git`, or in a build folder. */
export const hiddenPath = (p: string): boolean => skipped(p) || p.split(/[\\/]/).some((s) => BUILD_FOLDERS.includes(s));
const clean = (p: string): string => p.replace(/^\.\//, "").replace(/\\/g, "/");
const isFile = (p: string): boolean => {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
};

/** The include files of the theme entry at `index` of the config's `themes`, as paths relative to `dir` (`/` separators), in merge order; a missing path is an error and a glob with no match is a note. */
export function expandIncludes(dir: string, entries: readonly string[], skip: readonly string[] = [], index = 0, opts: { quiet?: boolean; leave?: readonly string[] } = {}): { files: string[]; messages: Message[] } {
  const files: string[] = [];
  const seen = new Set<string>();
  const messages: Message[] = [];
  const out = skip.map((f) => clean(f).replace(/\/+$/, "")).filter((f) => f !== "" && f !== ".");
  const left0 = new Set((opts.leave ?? []).map((f) => { const a = resolve(dir, f); return existsSync(a) ? realpathSync(a) : a; }));
  const negated = entries.filter((e) => e.startsWith("!")).map((e) => clean(e.slice(1)));
  entries.forEach((entry, j) => {
    if (entry.startsWith("!")) return;
    const at = `config.themes[${index}].include[${j}]`;
    let found: string[];
    if (isFile(resolve(dir, entry))) found = [clean(entry)];
    else if (GLOB.test(entry)) {
      found = globSync(clean(entry), { cwd: dir, exclude: (p: string) => hiddenPath(String(p)) })
        .map(clean)
        .filter((f) => !hiddenPath(f) && !out.some((o) => f === o || f.startsWith(`${o}/`)) && isFile(resolve(dir, f)))
        .sort();
      const left = found.filter((f) => !negated.some((x) => matchesGlob(f, x)));
      if (left.length === 0 && opts.quiet !== true) {
        const inModules = clean(entry).split("/").includes("node_modules");
        messages.push({ code: "config.include-no-match", level: "note", path: at, problem: `the include entry ${JSON.stringify(entry)} matches no file${found.length > 0 ? " (the ! entries leave out what it matches)" : inModules ? ": node_modules is never searched by a glob (a path into it works)" : ""}`, fix: "write the include files, or fix the glob (it is relative to the config folder)" });
      }
    } else {
      messages.push({ code: "config.load-failed", level: "error", path: at, problem: existsSync(resolve(dir, entry)) ? `the include file ${clean(entry)} is a folder, not a file` : `the include file ${clean(entry)} does not exist`, fix: "fix the path in include, or add the file", file: clean(entry) });
      return;
    }
    for (const f of found) {
      if (negated.some((x) => matchesGlob(f, x))) continue;
      const real = existsSync(resolve(dir, f)) ? realpathSync(resolve(dir, f)) : f;
      if (seen.has(real) || left0.has(real)) continue;
      seen.add(real);
      files.push(f);
    }
  });
  return { files, messages };
}
