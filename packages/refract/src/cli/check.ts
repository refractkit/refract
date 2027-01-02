// check: what `refract build --check` compares and says (ADR 0006 "Freshness", "A missing or hidden folder is named"; ADR 0005 decision 5: `--check` is the freshness test, there is no build id).
//
// Rules decided here (step 193a's `refract check` is described at the end of this comment):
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
//
// `refract check` (step 193a, ADR 0011 decision 10 "Project findings"): the findings of the app around the theme, which `build()` never runs: `checkProject`, `peerCopies`, `scssUnlayered`.
// Decided here (the user's answers Q1076 and Q1077):
//  - `check` compares nothing with the disk (that is `build --check`, for teams that commit the output). A missing folder is `project.folder-missing` at warning level (the build makes it; the fix
//    names `refract build`). A `.dockerignore` that hides the folder or its files is `project.dockerignore`: an error, with the `!` line, only when git tracks the folder (`git ls-files -- <out>`
//    is not empty: the team commits the output); when the folder is not committed it is a note saying the image must run `refract build` (no `!` line). `build --check` keeps its warning.
//  - `project.peer-copies` (warning) reads ONLY the manifest the build would write (its `peers`; never the one on disk). Each peer is looked up by walking up `node_modules/<peer>` from the output
//    folder and from every workspace package that depends on the theme package (the workspace root's `pnpm-workspace.yaml` or `package.json` `workspaces`; the theme's `package`, `alias` and the
//    project's own package name are the names looked for); a single app, or a workspace with no such package, is the project folder. Real paths are compared (a pnpm store's symlinks to one folder
//    are one copy). Two or more real paths: one message naming every copy with its version; a start that finds none: "<peer> is not reachable from <folder>".
//  - `project.scss-unlayered` (warning): every `.scss` and `.sass` file under the project (never `node_modules`, a hidden folder or an output folder; independent of `content`) is read with comments and
//    strings blanked in one pass (`url(http://…)`, `content: "@include …"`); an `@include <mixin>(… $unlayered: true …)` whose name is a part's mixin of a built manifest (the anchor without the prefix) (a namespace `ns.` is
//    dropped) names the part and the state, disabled and env rules it now beats, from the manifest's `styles`; an unknown mixin gives no finding. The scan count is `result.scanned` and a text line.
//  - `check.unknown-variable` (step 201, ADR 0011 decision 10 "App CSS names"; a warning, an error under `--strict`): the files the build's content scan reads (the `content` globs added to the project's files; no scan with
//    `content: []`) that are CSS (`.css .scss .sass .less .pcss .postcss .styl`, and the style blocks of `.vue .svelte .astro .html`) are read for `var(--<prefix>-…)` with comments blanked. A name no build printed (any theme,
//    any instance, plus the manifest's `variables`) is a warning at its file and line, one per use, with the nearest printed name as the fix (`nearest.ts`). A name the app declares itself (`--app-local: 1px`, `@property
//    --app-local`) in any scanned file is the app's own and is not judged; names without the prefix are never judged. JS and TS files are not read (out of scope).
//  - a theme whose build stopped still gets the findings that need only paths (the folder, the `.dockerignore`); the peer and SCSS findings need its manifest, so they skip it.
import { spawnSync } from "node:child_process";
import { existsSync, globSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, matchesGlob, posix, relative, resolve, sep } from "node:path";
import type { Message } from "../config.js";
import { className } from "../adapter.js";
import { judged } from "./nearest.js";
import type { Fix, PrintedNames } from "./nearest.js";
import { isPnpmWorkspace } from "./commands.js";
import { skipped } from "./scan.js";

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
  /** The files `export` would remove. */
  gone?: ReadonlySet<string>;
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
export function gitIgnored(cwd: string, paths: readonly string[]): string[] | undefined {
  const r = spawnSync("git", ["check-ignore", "--stdin", "-z"], { cwd, input: `${paths.join("\0")}\0`, encoding: "utf8" });
  if (r.error !== undefined || (r.status !== 0 && r.status !== 1)) return undefined;
  return r.stdout.split("\0").filter((p) => p !== "");
}

/** The folder the project's workspace starts at: the nearest parent (or the project) with a `pnpm-workspace.yaml` that lists `packages`, or a `package.json` with `workspaces`; else the project folder. */
export function workspaceRoot(cwd: string): string {
  for (let d = cwd; ; d = dirname(d)) {
    if (isPnpmWorkspace(d)) return d;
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

export interface Hidden {
  /** The .dockerignore, relative to the project. */
  file: string;
  pattern: string;
  /** The folder as that file sees it: the `!` line is `!<rel>/`. */
  rel: string;
  /** How many files of the folder the pattern hides, when it does not hide the folder itself. */
  files?: number;
}
/** The .dockerignore files that hide the folder or some of its files. */
export function dockerHidden(cwd: string, dir: string, paths: readonly string[]): Hidden[] {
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

const dockerMessage = (h: Hidden, shown: string, level: Message["level"]): Message => ({
  code: "project.dockerignore",
  level,
  path: h.pattern,
  problem: h.files === undefined ? `the pattern ${JSON.stringify(h.pattern)} hides ${shown} from an image` : `the pattern ${JSON.stringify(h.pattern)} hides ${plural(h.files, "file")} of ${shown} from an image`,
  fix: `add the line !${h.rel}/ after it, or build the output inside the image`,
  file: h.file,
});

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
    for (const h of hidden) messages.push(dockerMessage(h, shown, i.strict ? "error" : "warning"));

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
  for (const path of i.gone ?? []) if (isFile(resolve(i.dir, path))) stale.extra.push(path);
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

export interface ProjectFolderInput {
  cwd: string;
  /** The output folder, absolute. */
  dir: string;
  /** The files a build would write there, by path under the folder (empty when the build stopped). */
  files: Readonly<Record<string, string | Uint8Array>>;
}

/** Whether git tracks something under the folder (the team commits the output). False outside a work tree or without git. */
function tracked(cwd: string, dir: string): boolean {
  const r = spawnSync("git", ["ls-files", "--", dir], { cwd, encoding: "utf8" });
  return r.error === undefined && r.status === 0 && r.stdout.trim() !== "";
}

/** The folder findings of `refract check`: a missing folder (warning) and a `.dockerignore` that hides the folder or its files (error when git tracks the folder, else a note). Reads the disk; writes nothing. */
export function checkProject(i: ProjectFolderInput): Message[] {
  const shown = show(i.cwd, i.dir);
  const folder = shown.slice(0, -1);
  const out: Message[] = [];
  if (!existsSync(i.dir)) out.push({ code: "project.folder-missing", level: "warning", path: "out", problem: `${shown} does not exist`, fix: `run refract build`, file: folder });
  const hidden = dockerHidden(i.cwd, i.dir, Object.keys(i.files).sort());
  if (hidden.length === 0) return out;
  const commits = tracked(i.cwd, i.dir);
  for (const h of hidden) {
    if (commits) out.push(dockerMessage(h, shown, "error"));
    else out.push({ ...dockerMessage(h, shown, "note"), fix: `the image must run refract build (or build the output inside the image): ${shown} is not committed` });
  }
  return out;
}

const versionOf = (folder: string): string => {
  try {
    const v = (JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as { version?: unknown }).version;
    return typeof v === "string" ? v : "unknown version";
  } catch {
    return "unknown version";
  }
};
/** The nearest `node_modules/<peer>` folder walking up from `from`, by real path. */
function nearest(from: string, peer: string): string | undefined {
  for (let d = resolve(from); ; d = dirname(d)) {
    const p = join(d, "node_modules", ...peer.split("/"));
    if (isFile(join(p, "package.json"))) return real(p);
    if (dirname(d) === d) return undefined;
  }
}

/** The peers a manifest lists (its `peers` keys). */
export function manifestPeers(text: string | Uint8Array | undefined): string[] {
  if (text === undefined) return [];
  try {
    const v = JSON.parse(typeof text === "string" ? text : Buffer.from(text).toString("utf8")) as { peers?: unknown };
    return typeof v.peers === "object" && v.peers !== null && !Array.isArray(v.peers) ? Object.keys(v.peers) : [];
  } catch {
    return [];
  }
}

/** The workspace's package folders (absolute): the patterns of `pnpm-workspace.yaml`, else of `package.json` `workspaces`, under the workspace root. Empty outside a workspace. */
function workspacePackages(root: string): string[] {
  const patterns: string[] = [];
  try {
    const yaml = readFileSync(join(root, "pnpm-workspace.yaml"), "utf8").split(/\r?\n/);
    let inList = false;
    for (const line of yaml) {
      if (/^packages\s*:/.test(line)) inList = true;
      else if (/^\S/.test(line)) inList = false;
      else if (inList) {
        const m = /^\s*-\s*['"]?([^'"#\s]+)['"]?/.exec(line);
        if (m !== null) patterns.push(m[1]!);
      }
    }
  } catch {
    try {
      const w = (JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { workspaces?: unknown }).workspaces;
      const list = Array.isArray(w) ? w : typeof w === "object" && w !== null ? (w as { packages?: unknown }).packages : undefined;
      if (Array.isArray(list)) for (const x of list) if (typeof x === "string") patterns.push(x);
    } catch {
      // no workspace
    }
  }
  const negated = patterns.filter((x) => x.startsWith("!")).map((x) => x.slice(1).replace(/^\.\//, ""));
  const found = new Set<string>();
  for (const pat of patterns.filter((x) => !x.startsWith("!")))
    for (const f of globSync(`${pat.replace(/^\.\//, "").replace(/\/+$/, "")}/package.json`, { cwd: root, exclude: (p: string) => skipped(String(p)) })) {
      const folder = slash(dirname(f));
      if (!skipped(folder) && !negated.some((x) => matchesGlob(folder, x))) found.add(resolve(root, folder));
    }
  return [...found].sort();
}

/** Where a peer is looked up from: every workspace package that depends on the theme package (by any of `names`), else the project folder. */
export function peerStarts(cwd: string, names: readonly string[]): string[] {
  const out = new Set<string>();
  const wanted = names.filter((n) => n !== "");
  for (const folder of workspacePackages(workspaceRoot(cwd))) {
    let deps: Record<string, unknown> = {};
    try {
      const j = JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as Record<string, unknown>;
      for (const k of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) if (typeof j[k] === "object" && j[k] !== null) deps = { ...deps, ...(j[k] as Record<string, unknown>) };
    } catch {
      continue;
    }
    if (real(folder) !== real(cwd) && wanted.some((n) => n in deps)) out.add(folder);
  }
  return out.size > 0 ? [...out].sort() : [cwd];
}

/** `project.peer-copies`: a peer the built manifest declares that resolves to more than one real folder from the output folder and from the packages that use the theme, or from one of them not at all. */
export function peerCopies(cwd: string, dir: string, peers: readonly string[], starts: readonly string[] = [cwd]): Message[] {
  const out: Message[] = [];
  const shown = show(cwd, dir);
  const at = (f: string): string => {
    if (resolve(f) === resolve(cwd)) return "the app";
    const own = slash(relative(cwd, f));
    return own.startsWith("..") ? slash(relative(workspaceRoot(cwd), f)) : own || ".";
  };
  const places: [string, string][] = [[shown, dir], ...starts.map((f): [string, string] => [at(f), f])];
  for (const peer of [...new Set(peers)].sort()) {
    const copies = new Map<string, string[]>();
    const missing: string[] = [];
    for (const [label, from] of places) {
      const f = nearest(from, peer);
      if (f === undefined) missing.push(label);
      else copies.set(f, [...(copies.get(f) ?? []), label]);
    }
    const base = { code: "project.peer-copies" as const, level: "warning" as const, path: `peers.${peer}`, file: `${shown}manifest.json` };
    if (copies.size > 1)
      out.push({ ...base, problem: `${peer} resolves to ${copies.size} copies: ${[...copies].map(([f, from]) => `${f} (${versionOf(f)}) from ${from.join(" and ")}`).join("; ")}`, fix: `dedupe ${peer} (one copy in the tree)` });
    if (missing.length > 0) out.push({ ...base, problem: `${peer} is not reachable from ${missing.join(" or ")}`, fix: `install ${peer} where the theme is used (npm install ${peer})` });
  }
  return out;
}

/** What `scssUnlayered` knows of a part: the rules it has besides its base, from the manifest's `styles`. */
export interface PartInfo {
  part: string;
  state: string[];
  disabled: string[];
  env: string[];
}
/** The parts of a manifest by the name of their mixin in the SCSS output (the anchor without the prefix), with the state, disabled and env rules each has. */
export function partsOf(text: string | Uint8Array | undefined): Map<string, PartInfo> {
  const out = new Map<string, PartInfo>();
  if (text === undefined) return out;
  try {
    const m = JSON.parse(typeof text === "string" ? text : Buffer.from(text).toString("utf8")) as { components?: Record<string, { axes?: Record<string, unknown>; parts?: Record<string, { styles?: { states?: string[]; aria?: string[]; data?: string[]; properties?: Record<string, { conditions?: string[] }> } }> }> };
    for (const [cname, c] of Object.entries(m.components ?? {}))
      for (const [pname, p] of Object.entries(c.parts ?? {})) {
        const named = new Set([...(p.styles?.states ?? []), ...(p.styles?.aria ?? []), ...(p.styles?.data ?? [])]);
        const conditions = new Set<string>();
        for (const prop of Object.values(p.styles?.properties ?? {})) for (const k of prop.conditions ?? []) if (k !== "base") conditions.add(k);
        // an axis value (`kind=soft`) is printed by the include itself: nothing it beats
        const all = [...conditions].filter((k) => !Object.keys(c.axes ?? {}).some((a) => k.startsWith(`${a}=`))).sort();
        const disabled = all.filter((k) => /(^|[^a-z])disabled/i.test(k));
        out.set(className(cname, { prefix: "", part: pname }).replace(/_/g, "-"), { part: `${cname}.${pname}`, disabled, state: all.filter((k) => !disabled.includes(k) && named.has(k)), env: all.filter((k) => !disabled.includes(k) && !named.has(k)) });
      }
  } catch {
    // not a manifest
  }
  return out;
}

/** The text with comments and strings blanked (same length, newlines kept), in one pass: `//` and block comments, `'…'` and `"…"` strings, and an unquoted `url(…)` (`url(http://x)` holds `//`). */
export function blankSass(text: string, lineComments = true): string {
  let out = "";
  const blank = (s: string): string => s.replace(/[^\n]/g, " ");
  for (let i = 0; i < text.length; ) {
    const c = text[i]!;
    if (lineComments && c === "/" && text[i + 1] === "/") {
      const e = text.indexOf("\n", i);
      const end = e < 0 ? text.length : e;
      out += blank(text.slice(i, end));
      i = end;
    } else if (c === "/" && text[i + 1] === "*") {
      const e = text.indexOf("*/", i + 2);
      const end = e < 0 ? text.length : e + 2;
      out += blank(text.slice(i, end));
      i = end;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== c && text[j] !== "\n") j += text[j] === "\\" ? 2 : 1;
      const end = Math.min(j + 1, text.length);
      out += c + blank(text.slice(i + 1, end - 1)) + (text[j] === c ? c : "");
      i = end;
    } else if ((c === "u" || c === "U") && /^url\(\s*[^\s"')]/i.test(text.slice(i, i + 24)) && !/[\w-]/.test(text[i - 1] ?? " ")) {
      const e = text.indexOf(")", i);
      const end = e < 0 ? text.length : e + 1;
      out += "url(" + blank(text.slice(i + 4, end - 1)) + ")";
      i = end;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

/** The index of the `)` that closes the `(` at `open`, or -1 (strings are blanked already). */
function closing(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) return i;
  }
  return -1;
}

const list = (items: readonly string[]): string => items.join(", ");
const MIXIN = String.raw`((?:[\w-]+\.)?(?:\\3\d )?[\w-]+)\s*\(`;
const INCLUDE = new RegExp(String.raw`@include\s+${MIXIN}`, "g");
/** The indented syntax also writes an include as `+name(…)`, at the start of a line. */
const INDENTED = new RegExp(String.raw`(?:@include\s+|(?<=^[ \t]*)\+)${MIXIN}`, "gm");
/** `project.scss-unlayered`: one warning per `@include <part mixin>(… $unlayered: true …)` in the app's `.scss` and `.sass` files. `skip` are output folders, relative to `cwd`; `parts` are the manifests' parts by mixin name. */
export function scssUnlayered(cwd: string, skip: readonly string[], parts: ReadonlyMap<string, PartInfo>): { messages: Message[]; scanned: number } {
  const outs = skip.map((f) => f.replace(/^\.\//, "").replace(/\/+$/, "")).filter((f) => f !== "" && f !== ".");
  const hidden = (p: string): boolean => p.split(/[\\/]/).some((x) => x === "node_modules" || (x.startsWith(".") && x !== "." && x !== ".."));
  const files = new Set<string>();
  for (const g of ["**/*.scss", "**/*.sass"])
    for (const f of globSync(g, { cwd, exclude: (p: string) => hidden(String(p)) })) {
      const rel = slash(f);
      if (!hidden(rel) && !outs.some((o) => rel === o || rel.startsWith(`${o}/`)) && isFile(resolve(cwd, rel))) files.add(rel);
    }
  const messages: Message[] = [];
  let scanned = 0;
  for (const file of [...files].sort()) {
    let text: string;
    try {
      text = blankSass(readFileSync(resolve(cwd, file), "utf8"));
    } catch {
      continue;
    }
    scanned++;
    for (const m of text.matchAll(file.endsWith(".sass") ? INDENTED : INCLUDE)) {
      const open = m.index + m[0].length - 1;
      const end = closing(text, open);
      if (end < 0 || !/\$unlayered\s*:\s*true\b/.test(text.slice(open, end))) continue;
      const info = parts.get(m[1]!.replace(/^.*\./, "").replace(/^\\3(\d) /, "$1").replace(/_/g, "-"));
      if (info === undefined) continue;
      const beats = [...(info.state.length > 0 ? [`state rules (${list(info.state)})`] : []), ...(info.disabled.length > 0 ? [`disabled rules (${list(info.disabled)})`] : []), ...(info.env.length > 0 ? [`env rules (${list(info.env)})`] : [])];
      const line = text.slice(0, m.index).split("\n").length;
      const col = m.index - (text.lastIndexOf("\n", m.index - 1) + 1) + 1;
      messages.push({
        code: "project.scss-unlayered",
        level: "warning",
        path: info.part,
        problem: `@include ${m[1]}($unlayered: true) prints the part ${info.part} outside the layers, so it now beats the part's ${beats.length > 0 ? list(beats) : "state, disabled and env rules (it has none yet)"}`,
        fix: `drop $unlayered: true to keep ${info.part} in its layers, or keep it and check those states by hand`,
        file,
        line,
        col,
      });
    }
  }
  return { messages, scanned };
}

/** The files `check.unknown-variable` reads: stylesheets, and the markup files that hold `<style>` blocks. */
export const STYLE_FILE = /\.(?:css|scss|sass|less|pcss|postcss|styl|vue|svelte|astro|html?)$/i;
const MARKUP = /\.(?:vue|svelte|astro|html?)$/i;
const LINE_COMMENTS = /\.(?:scss|sass|less|styl)$/i;
/** The text of a style file with comments and strings blanked; for a markup file only the `<style>` blocks (`use`) and the `style="…"` attributes too (`declared`), the rest blank. Same length, newlines kept. */
function styleTexts(file: string, source: string): { use: string; declared: string } {
  if (!MARKUP.test(file)) {
    const t = blankSass(source, LINE_COMMENTS.test(file));
    return { use: t, declared: t };
  }
  const blank = (t: string): string => t.replace(/[^\n]/g, " ");
  let use = blank(source);
  const put = (text: string, at: number, add: string): string => text.slice(0, at) + add + text.slice(at + add.length);
  let declared = use;
  for (const m of source.matchAll(/<style\b([^>]*)>([\s\S]*?)<\/style\s*>/gi)) {
    const at = m.index + m[0].indexOf(">") + 1;
    const blanked = blankSass(m[2]!, /\blang\s*=\s*["']?(?:scss|sass|less|stylus)/i.test(m[1]!));
    use = put(use, at, blanked);
    declared = put(declared, at, blanked);
  }
  for (const m of source.matchAll(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const body = m[1] ?? m[2]!;
    declared = put(declared, m.index + m[0].indexOf(body, m[0].indexOf("=")), blankSass(body, false));
  }
  return { use, declared };
}

/** What a `var()` in a media query is told: a media query cannot read a variable. The breakpoint is named, with the theme's own width, only when the variable's name ends in one of the theme's breakpoints. */
export function mediaFix(name: string, breakpoints: Readonly<Record<string, number>>): string {
  const bp = Object.keys(breakpoints).find((b) => name.endsWith(`-${b}`));
  return `a media query cannot read a variable; write the width${bp === undefined ? "" : ` (\`${bp}\` is ${breakpoints[bp]}px)`}, or use \`at\` / the \`${bp ?? ("md" in breakpoints || !Object.keys(breakpoints).length ? "md" : Object.keys(breakpoints)[0])}:\` prefix in the theme`;
}
/** Whether a style file reads `name` inside an `@media` prelude (comments and strings blanked, as the check reads it). */
export function readsInMediaQuery(cwd: string, file: string, name: string): boolean {
  if (!STYLE_FILE.test(file)) return false;
  let source: string;
  try {
    source = readFileSync(resolve(cwd, file), "utf8");
  } catch {
    return false;
  }
  return [...styleTexts(file, source).use.matchAll(/@media\b[^{;]*/g)].some((p) => new RegExp(`var\\(\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}_-])`, "u").test(p[0]));
}

/** `check.unknown-variable`: the `var(--<prefix>-…)` uses in `files` (relative to `cwd`) that no build prints. `printed` is every theme's names merged; `fixOf` is `makeNearest`'s answer. */
export function unknownVariables(cwd: string, files: readonly string[], prefix: string, printed: PrintedNames, fixOf: (name: string) => Fix, strict: boolean, breakpoints: Readonly<Record<string, number>> = {}): { messages: Message[]; scanned: number } {
  const messages: Message[] = [];
  if (prefix === "") return { messages, scanned: 0 };
  const texts: { file: string; use: string }[] = [];
  const own = new Set<string>();
  for (const file of files) {
    if (!STYLE_FILE.test(file)) continue;
    let source: string;
    try {
      source = readFileSync(resolve(cwd, file), "utf8");
    } catch {
      continue; // a file that went away
    }
    const { use, declared } = styleTexts(file, source);
    texts.push({ file, use });
    // a name the app declares itself (`--x: 1px`, `@property --x`) is its own, wherever the app declares it
    for (const m of declared.matchAll(/(?<![\p{L}\p{N}_-])(--[\p{L}\p{N}_-]+)\s*:/gu)) own.add(m[1]!);
    for (const m of declared.matchAll(/@property\s+(--[\p{L}\p{N}_-]+)/gu)) own.add(m[1]!);
  }
  for (const { file, use } of texts.sort((a, b) => (a.file < b.file ? -1 : 1))) {
    // the prelude of each `@media` rule (up to its `{`): a variable there cannot be read by a media query (Q1381, 8)
    const preludes = [...use.matchAll(/@media\b[^{;]*/g)].map((p) => [p.index, p.index + p[0].length] as const);
    for (const m of use.matchAll(/var\(\s*(--[\p{L}\p{N}_-]+)/gu)) {
      const name = m[1]!;
      const end = m.index + m[0].length;
      // a name built at run time or by a preprocessor (`--app-color-#{$n}`, `--app-size-`) is not a whole name
      if (name.endsWith("-") || /^[#$@{]/.test(use.slice(end, end + 1)) || !judged(name, prefix) || printed.names.has(name) || own.has(name)) continue;
      const at = end - name.length;
      const line = use.slice(0, at).split("\n").length;
      const col = at - (use.lastIndexOf("\n", at - 1) + 1) + 1;
      const near = fixOf(name);
      const inMedia = preludes.some(([from, to]) => m.index >= from && m.index < to);
      messages.push({
        code: "check.unknown-variable",
        level: strict ? "error" : "warning",
        path: name,
        problem: inMedia ? `${file} reads ${name} in a media query` : `${file} reads ${name}, which no build prints${near.private === true ? " (the nearest printed name is private)" : ""}`,
        fix: inMedia ? mediaFix(name, breakpoints) : near.fix,
        file,
        line,
        col,
      });
    }
  }
  return { messages, scanned: texts.length };
}
