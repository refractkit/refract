// check: what `refract build --check` compares and says (ADR 0006 "Freshness", "A missing or hidden folder is named"; ADR 0005 decision 5: `--check` is the freshness test, there is no build id).
//
// Rules decided here:
//  - `--check` runs the same build as `refract build` (same config, `--only` honoured) and compares, per output folder, the bytes the build would write with the bytes on disk. The ledger
//    (`.refract-files`) is part of the committed output (Q1074): outside `--only` it is compared with the ledger the build would write; the files the on-disk ledger lists that this build would
//    no longer write are extra. Nothing is written, not even the ledger.
//  - messages (area `project`, ADR 0011 "Project findings"): `project.stale` (error, one per folder: the files that differ, are missing or are extra, up to 10 then "and N more"; not for a theme
//    whose build has errors), `project.line-endings` (error, Q1073: files that differ from the build only by CRLF against LF are said apart, never as stale; the fix is a `.gitattributes` line),
//    `project.folder-missing` (error), `project.folder-ignored` (error: `git check-ignore --stdin` over the folder and every file the build would write), `project.dockerignore` (a warning, an
//    error under `--strict`: a pattern in a `.dockerignore` that hides the folder or a file of it). Every one sets `file` (the folder, or the .dockerignore) and a `path` (the config key `out`,
//    or the pattern), so the text form never reads "(root)".
//  - a folder that is missing gets no `project.stale` (every file would be listed); `--json`'s `stale` still names it, with every file under `missing`. A missing folder git ignores is one message,
//    `project.folder-ignored`. Outside a git work tree a missing folder is one message naming both causes (never committed, or hidden by a .dockerignore) and the file and `!` line when one hides it (Q1075).
//  - `.dockerignore`: read at the project root, the workspace root and the git top-level (once each). The matcher follows Docker's (Go's `filepath.Match` with `**`; no braces, no extglobs: they
//    are literal): a path is hidden when the last pattern that matches it, or one of its parent folders, is not a `!` line. The folder and each file the build would write are tried.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, posix, relative, resolve, sep } from "node:path";
import type { Message } from "../config.js";

/** One output folder that differs from what a build would write; the paths are relative to the folder. */
export interface Stale {
  folder: string;
  changed: string[];
  missing: string[];
  extra: string[];
}

export interface CheckFolderInput {
  /** The project folder. */
  cwd: string;
  /** The output folder, absolute. */
  dir: string;
  /** The files a build would write there, by path under the folder (not the ledger). */
  files: Readonly<Record<string, string | Uint8Array>>;
  /** What the ledger on disk lists (the files an earlier build wrote). */
  ledger: ReadonlySet<string>;
  /** `--only` named instances: a partial build owns nothing it does not write, so no file is extra and the ledger is not compared. */
  partial: boolean;
  strict: boolean;
  /** The theme's build has errors: its errors are enough, so the comparison is skipped. */
  hasErrors: boolean;
}

export interface CheckFolderResult {
  messages: Message[];
  stale?: Stale;
  /** The files that differ from the build only by CRLF against LF. */
  lineEndings?: { folder: string; files: string[] };
  /** The files compared when the folder is fresh. */
  fresh?: number;
}

const LEDGER = ".refract-files";
const bytes = (c: string | Uint8Array): Buffer => (typeof c === "string" ? Buffer.from(c) : Buffer.from(c.buffer, c.byteOffset, c.byteLength));
const isFile = (p: string): boolean => {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
};
const slash = (p: string): string => p.split(sep).join("/");
const show = (cwd: string, dir: string): string => `${slash(relative(cwd, dir)) || "."}/`;
const listed = (items: readonly string[]): string => items.slice(0, 10).join(", ") + (items.length > 10 ? `, and ${items.length - 10} more` : "");
const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? "" : "s"}`;
const real = (p: string): string => {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
};

/** What git says of `paths` (relative to `cwd`): the ones it ignores, or `undefined` when there is no git or the folder is not in a work tree (or a path is outside it). */
function gitIgnored(cwd: string, paths: readonly string[]): string[] | undefined {
  const r = spawnSync("git", ["check-ignore", "--stdin", "-z"], { cwd, input: `${paths.join("\0")}\0`, encoding: "utf8" });
  if (r.error !== undefined || (r.status !== 0 && r.status !== 1)) return undefined;
  return r.stdout.split("\0").filter((p) => p !== "");
}

/** The folder the project's workspace starts at: the nearest parent (or the project) with a `pnpm-workspace.yaml`, or a `package.json` with `workspaces`; else the project folder. */
function workspaceRoot(cwd: string): string {
  for (let d = cwd; ; d = dirname(d)) {
    if (existsSync(join(d, "pnpm-workspace.yaml"))) return d;
    try {
      if ("workspaces" in (JSON.parse(readFileSync(join(d, "package.json"), "utf8")) as object)) return d;
    } catch {
      // no package.json here
    }
    if (dirname(d) === d) return cwd;
  }
}

/** The git top-level of the project, when it is in a work tree. */
function gitTop(cwd: string): string | undefined {
  const r = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8" });
  return r.error === undefined && r.status === 0 && r.stdout.trim() !== "" ? r.stdout.trim() : undefined;
}

interface DockerPattern {
  line: string;
  negated: boolean;
  re: RegExp;
}
const escape = (c: string): string => c.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
/** A `.dockerignore` line as Docker reads it (moby's patternmatcher): cleaned like a path, `*` and `?` stop at `/`, `**` crosses folders, `[...]` is a class, `\x` is a literal; nothing else is special. */
function dockerPattern(line: string): DockerPattern | undefined {
  const negated = line.startsWith("!");
  const p = posix.normalize((negated ? line.slice(1) : line).trim()).replace(/\/+$/, "").replace(/^\/+/, "");
  if (p === "" || p === ".") return undefined;
  let re = "^";
  for (let i = 0; i < p.length; i++) {
    const c = p[i]!;
    if (c === "*") {
      if (p[i + 1] === "*") {
        while (p[i + 1] === "*") i++;
        if (p[i + 1] === "/") {
          i++;
          re += "(?:.*/)?";
        } else re += ".*";
      } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else if (c === "[") {
      const j = p.indexOf("]", i + 2);
      if (j < 0) re += "\\[";
      else {
        const body = p.slice(i + 1, j);
        const neg = body.startsWith("^");
        re += `[${neg ? "^" : ""}${(neg ? body.slice(1) : body).replace(/[\\\]^]/g, "\\$&")}]`;
        i = j;
      }
    } else if (c === "\\" && i + 1 < p.length) re += escape(p[++i]!);
    else re += escape(c);
  }
  try {
    return { line: line.trim(), negated, re: new RegExp(`${re}$`) };
  } catch {
    return undefined;
  }
}
/** The patterns of the `.dockerignore` in a folder (BOM and CRLF stripped, comments and blanks left out); undefined when it has none. */
function readDockerignore(root: string): DockerPattern[] | undefined {
  let text: string;
  try {
    text = readFileSync(join(root, ".dockerignore"), "utf8");
  } catch {
    return undefined;
  }
  return text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== "" && !l.startsWith("#"))
    .flatMap((l) => dockerPattern(l) ?? []);
}
/** The pattern that hides a path (the last that matches it or one of its parents, when it is not a `!` line), or undefined. */
function hiddenByPattern(patterns: readonly DockerPattern[], path: string): string | undefined {
  const parts = path.split("/");
  const paths = parts.map((_, i) => parts.slice(0, i + 1).join("/"));
  let hit: string | undefined;
  for (const p of patterns) if (paths.some((x) => p.re.test(x))) hit = p.negated ? undefined : p.line;
  return hit;
}

interface Hidden {
  /** The .dockerignore, relative to the project. */
  file: string;
  pattern: string;
  /** The folder as that file sees it: the `!` line is `!<rel>/`. */
  rel: string;
  /** How many files of the folder the pattern hides, when it does not hide the folder itself. */
  files?: number;
}
/** The .dockerignore files that hide the folder or some of its files. */
function dockerHidden(cwd: string, dir: string, paths: readonly string[]): Hidden[] {
  const roots = new Map<string, string>();
  for (const r of [cwd, workspaceRoot(cwd), gitTop(cwd)]) if (r !== undefined) roots.set(real(r), r);
  const dirReal = join(real(cwd), relative(cwd, dir));
  const out: Hidden[] = [];
  for (const [root] of roots) {
    const patterns = readDockerignore(root);
    const rel = slash(relative(root, dirReal));
    if (patterns === undefined || rel === "" || rel.startsWith("..") || /^[a-zA-Z]:/.test(rel)) continue;
    const file = slash(relative(real(cwd), join(root, ".dockerignore")));
    const folder = hiddenByPattern(patterns, rel);
    if (folder !== undefined) {
      out.push({ file, pattern: folder, rel });
      continue;
    }
    const hits = paths.map((p) => hiddenByPattern(patterns, `${rel}/${p}`));
    const first = hits.find((h) => h !== undefined);
    if (first !== undefined) out.push({ file, pattern: first, rel, files: hits.filter((h) => h !== undefined).length });
  }
  return out;
}

/** Compares a file on disk with what a build would write: equal, differing only by CRLF against LF, or different. */
const compare = (disk: Buffer, want: Buffer): "same" | "crlf" | "differs" =>
  disk.equals(want) ? "same" : disk.toString("latin1").replace(/\r\n/g, "\n") === want.toString("latin1") ? "crlf" : "differs";

/** Compares one output folder with what a build would write there, and names a missing, ignored or hidden folder. Reads the disk and asks git; writes nothing. */
export function checkFolder(i: CheckFolderInput): CheckFolderResult {
  const shown = show(i.cwd, i.dir);
  const folder = shown.slice(0, -1);
  const messages: Message[] = [];
  const msg = (code: Message["code"], level: Message["level"], path: string, problem: string, fix: string, file = folder): Message => ({ code, level, path, problem, fix, file });
  const paths = Object.keys(i.files).sort();
  const exists = existsSync(i.dir);

  // git: the folder and every file the build would write
  const ignored = gitIgnored(i.cwd, [`${folder}/`, ...paths.map((p) => `${folder}/${p}`)]);
  const inTree = ignored !== undefined;
  const folderIgnored = ignored?.some((p) => p === `${folder}/` || p === folder) === true;
  const filesIgnored = (ignored ?? []).filter((p) => p.startsWith(`${folder}/`) && p !== `${folder}/`).map((p) => p.slice(folder.length + 1));
  if (folderIgnored || filesIgnored.length > 0)
    messages.push(
      msg(
        "project.folder-ignored",
        "error",
        "out",
        folderIgnored ? `${shown} is ignored by git, so a clone has no output to check` : `git ignores ${listed(filesIgnored)} in ${shown}, so a clone has no such output to check`,
        `commit ${shown}: remove the ignore line, or don't use --check`,
      ),
    );

  const hidden = dockerHidden(i.cwd, i.dir, paths);
  // a missing folder outside a git work tree gets one message naming both causes, which carries the .dockerignore finding
  const oneMessage = !exists && !inTree;
  if (!oneMessage)
    for (const h of hidden)
      messages.push(
        msg(
          "project.dockerignore",
          i.strict ? "error" : "warning",
          h.pattern,
          h.files === undefined ? `the pattern ${JSON.stringify(h.pattern)} hides ${shown} from an image` : `the pattern ${JSON.stringify(h.pattern)} hides ${plural(h.files, "file")} of ${shown} from an image`,
          `add the line !${h.rel}/ after it, or build the output inside the image`,
          h.file,
        ),
      );

  if (!exists) {
    const stale: Stale = { folder, changed: [], missing: paths, extra: [] };
    if (folderIgnored) return { messages, stale };
    if (oneMessage) {
      const h = hidden[0];
      messages.push(
        h === undefined
          ? msg("project.folder-missing", "error", "out", `${shown} does not exist: it was never committed, or a .dockerignore hides it`, `run refract build and commit ${shown}; keep it out of .dockerignore, or build the output inside the image`)
          : msg("project.folder-missing", "error", "out", `${shown} does not exist: it was never committed, or a .dockerignore hides it (the pattern ${JSON.stringify(h.pattern)} in ${h.file} does)`, `run refract build and commit ${shown}; add the line !${h.rel}/ to ${h.file}, or build the output inside the image`),
      );
    } else messages.push(msg("project.folder-missing", "error", "out", `${shown} does not exist`, `run refract build and commit ${shown}`));
    return { messages, stale };
  }
  if (i.hasErrors) return { messages };

  const stale: Stale = { folder, changed: [], missing: [], extra: [] };
  const crlf: string[] = [];
  const want: [string, Buffer][] = paths.map((p) => [p, bytes(i.files[p]!)]);
  // the ledger is part of the committed output (Q1074): the one this build would write, outside --only
  if (!i.partial && paths.length > 0) want.push([LEDGER, Buffer.from(`${paths.join("\n")}\n`)]);
  for (const [path, contents] of want) {
    const file = resolve(i.dir, path);
    if (!isFile(file)) stale.missing.push(path);
    else {
      const c = compare(readFileSync(file), contents);
      if (c === "crlf") crlf.push(path);
      else if (c === "differs") stale.changed.push(path);
    }
  }
  if (!i.partial) for (const path of i.ledger) if (!(path in i.files) && isFile(resolve(i.dir, path))) stale.extra.push(path);
  for (const k of ["changed", "missing", "extra"] as const) stale[k].sort();
  const n = stale.changed.length + stale.missing.length + stale.extra.length;
  let lineEndings: CheckFolderResult["lineEndings"];
  if (crlf.length > 0) {
    crlf.sort();
    lineEndings = { folder, files: crlf };
    // the line `init --commit` writes (ADR 0006): `eol=lf` checks the files out with LF on every platform, whatever core.autocrlf says, which is what the build writes
    messages.push(
      msg(
        "project.line-endings",
        "error",
        "out",
        crlf.length === want.length ? `every file in ${shown} has CRLF line endings where the build writes LF` : `${plural(crlf.length, "file")} in ${shown} ${crlf.length === 1 ? "has" : "have"} CRLF line endings where the build writes LF: ${listed(crlf)}`,
        `add ${shown}** linguist-generated eol=lf to .gitattributes (git then checks them out with LF on every platform, whatever core.autocrlf says), then check the files out again`,
      ),
    );
  }
  if (n === 0) return { messages, ...(lineEndings !== undefined && { lineEndings }), ...(crlf.length === 0 && { fresh: paths.length }) };
  const items = [...stale.changed.map((p) => `${p} differs`), ...stale.missing.map((p) => `${p} is missing`), ...stale.extra.map((p) => `${p} is extra`)];
  const all = stale.changed.length === want.length ? " (a different Refract version, or line endings?)" : "";
  messages.push(msg("project.stale", "error", "out", `${shown} is out of date: ${listed(items)}${all}`, `run refract build and commit ${shown}`));
  return { messages, stale, ...(lineEndings !== undefined && { lineEndings }) };
}
