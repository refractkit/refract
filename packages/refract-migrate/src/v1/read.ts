// Reads a 0.1 profile (version 1) DTCG file from disk and says what is in it (step 224, Q1238). `probeV1` decides what a `.json` (or `.tokens`) input is: a v1 profile file (one token file, or a resolver and the token
// files it merges, read as 0.1 read them: `profile.ts` and `resolver.ts`), a DTCG file that is not (the importer's), or neither (a 0.1 raw theme, read by `load.ts`). A v1 file is a 0.1 raw theme in DTCG form, so the
// reader's result is that raw theme, and one partial theme for each non-default context of a modifier marked `as: "themes"`; migrate then runs as it does on a 0.1 theme. What 0.1's reader did not read
// (descriptions, names, deprecations, other tools' extensions, sets and modifiers the order does not use, what a context says beyond its token values) is found here too, for the report to list.
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { V1Error } from "./error.js";
import { PROFILE_EXTENSION } from "./profile.js";
import type { ProfileReport, RawTheme } from "./profile.js";
import { readDTCGProfile } from "./profile.js";
import { readDTCGProfileSet } from "./resolver.js";
import type { ContextLost, DTCGResolverDocument } from "./resolver.js";
import type { DTCGDocument } from "./types.js";

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
/** Whether `key` is a key anywhere in `v` (the importer's test for a v1 file: 0.1 wrote its extension on the document, on a group or on a token). */
const hasKey = (v: unknown, key: string): boolean => (Array.isArray(v) ? v.some((x) => hasKey(x, key)) : isObj(v) && (key in v || Object.values(v).some((x) => hasKey(x, key))));
/** A key no read writes: it would reach an object's prototype or its constructor. */
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const badKey = (v: unknown, at = ""): string | undefined => {
  if (Array.isArray(v)) return v.map((x, i) => badKey(x, `${at}[${i}]`)).find((x) => x !== undefined);
  if (!isObj(v)) return undefined;
  for (const k of Object.keys(v)) {
    const here = at === "" ? k : `${at}.${k}`;
    if (BAD_KEYS.has(k)) return here;
    const b = badKey(v[k], here);
    if (b !== undefined) return b;
  }
  return undefined;
};

/** What 0.1's reader did not carry into the raw theme, from the files read: a kind of DTCG metadata and where it was. */
export interface V1Lost {
  what: "$description" | "$deprecated" | "$extensions" | "name";
  /** The tools' extension keys, for `$extensions`. */
  keys?: string[];
  /** File name and DTCG path (`base.tokens.json: colors.brand.$root`), in file order. */
  at: string[];
}

/** A set or modifier of the resolver that `resolutionOrder` does not name: 0.1 read it as nothing. */
export interface V1Unused {
  kind: "sets" | "modifiers";
  name: string;
  /** The files it names (not read). */
  files: string[];
}

export interface V1Read {
  /** The 0.1 raw theme: every `as: "modes"` modifier folded in as `modes`. */
  raw: RawTheme;
  /** One entry per non-default context of an `as: "themes"` modifier: its partial 0.1 theme. */
  contexts: { modifier: string; context: string; partial: Json }[];
  report: ProfileReport & { modes: readonly string[] };
  /** The token files the order merges, as shown from the project folder (empty for one token file). */
  files: string[];
  /** The ones of them outside the resolver's folder (read because they are inside the project). */
  outside: string[];
  lost: V1Lost[];
  unused: V1Unused[];
  /** What a context says beyond its tokens' values that no mode or child holds. */
  contextLost: readonly ContextLost[];
  /** A resolver beside a token file run alone. */
  hint?: string;
}

export type V1Probe = { kind: "other" } | { kind: "dtcg"; hint?: string } | { kind: "v1"; read: V1Read } | { kind: "error"; problem: string; fix: string };

const isResolver = (d: Json): boolean => ["sets", "modifiers", "resolutionOrder"].some((k) => k in d);
/** The `$ref`s of a value that name a file (not the `#/...` pointers into the resolver itself). */
function fileRefs(v: unknown, out: string[] = []): string[] {
  if (Array.isArray(v)) v.forEach((x) => fileRefs(x, out));
  else if (isObj(v)) {
    if (typeof v["$ref"] === "string" && Object.keys(v).length === 1) {
      if (!v["$ref"].startsWith("#") && !out.includes(v["$ref"])) out.push(v["$ref"]);
    } else Object.values(v).forEach((x) => fileRefs(x, out));
  }
  return out;
}
/** What `resolutionOrder` merges: the files of the sets and modifiers it names (and of its inline ones), and the sets and modifiers it never names. */
function usedOf(resolver: Json): { refs: string[]; unused: V1Unused[] } {
  const sets = isObj(resolver["sets"]) ? resolver["sets"] : {};
  const mods = isObj(resolver["modifiers"]) ? resolver["modifiers"] : {};
  const used = new Set<string>();
  const refs: string[] = [];
  for (const entry of Array.isArray(resolver["resolutionOrder"]) ? resolver["resolutionOrder"] : []) {
    const m = isObj(entry) && typeof entry["$ref"] === "string" ? /^#\/(sets|modifiers)\/([^/]+)$/.exec(entry["$ref"]) : null;
    if (m === null) fileRefs(entry, refs);
    else {
      used.add(`${m[1]}/${m[2]}`);
      fileRefs((m[1] === "sets" ? sets : mods)[m[2]!], refs);
    }
  }
  const unused: V1Unused[] = [];
  for (const [kind, all] of [["sets", sets], ["modifiers", mods]] as const)
    for (const [name, v] of Object.entries(all)) if (!used.has(`${kind}/${name}`)) unused.push({ kind, name, files: fileRefs(v) });
  return { refs: [...new Set(refs)], unused };
}

/** The metadata of the documents that the raw theme does not hold. `input` names the main file. */
function lostIn(docs: readonly { name: string; doc: Json }[]): V1Lost[] {
  const found = new Map<string, V1Lost>();
  const add = (what: V1Lost["what"], at: string, key?: string): void => {
    const e = found.get(what) ?? { what, at: [] as string[], ...(what === "$extensions" && { keys: [] as string[] }) };
    e.at.push(at);
    if (key !== undefined && e.keys !== undefined && !e.keys.includes(key)) e.keys.push(key);
    found.set(what, e);
  };
  for (const { name, doc } of docs) {
    const walk = (v: unknown, path: string[]): void => {
      if (Array.isArray(v)) return v.forEach((x, i) => walk(x, [...path.slice(0, -1), `${path[path.length - 1] ?? ""}[${i}]`]));
      if (!isObj(v)) return;
      const where = `${name}: ${path.length === 0 ? "(document)" : path.join(".")}`;
      for (const [k, x] of Object.entries(v)) {
        if (k === "$description" && typeof x === "string") add("$description", where);
        else if (k === "$deprecated" && x !== false) add("$deprecated", where);
        else if (k === "$extensions" && isObj(x)) for (const ext of Object.keys(x)) if (ext !== PROFILE_EXTENSION) add("$extensions", `${where} (${ext})`, ext);
        if ((isObj(x) || Array.isArray(x)) && (!k.startsWith("$") || k === "$root")) walk(x, [...path, k]);
      }
    };
    walk(doc, []);
    // a resolver's own `name` and `description`, and those of each set, modifier and inline item
    if (isResolver(doc)) {
      const own = (o: unknown, at: string): void => {
        if (!isObj(o)) return;
        if (typeof o["name"] === "string") add("name", `${name}: ${at}`);
        if (typeof o["description"] === "string") add("$description", `${name}: ${at}`);
      };
      own(doc, "(resolver)");
      for (const k of ["sets", "modifiers"]) if (isObj(doc[k])) for (const [n, v] of Object.entries(doc[k] as Json)) if (isObj(v) && typeof v["description"] === "string") add("$description", `${name}: ${k}.${n}`);
      if (Array.isArray(doc["resolutionOrder"])) doc["resolutionOrder"].forEach((e, i) => isObj(e) && typeof e["$ref"] !== "string" && own(e, `resolutionOrder[${i}]`));
    }
  }
  return [...found.values()];
}

/** The resolver beside a token file that names it (a hint for a file run alone). */
function resolverBeside(path: string): string | undefined {
  try {
    for (const f of readdirSync(dirname(path)).sort()) {
      if (f !== "resolver.json" && !f.endsWith(".resolver.json")) continue;
      const doc: unknown = JSON.parse(readFileSync(resolve(dirname(path), f), "utf8"));
      if (isObj(doc) && isResolver(doc) && fileRefs(doc).some((r) => resolve(dirname(path), r) === path)) return f;
    }
  } catch {
    // no hint
  }
  return undefined;
}

export interface ProbeOptions {
  /** The project folder: a token file a resolver names is read only from inside it. */
  project: string;
}

/** What a `.json` input is. A file that cannot be parsed is `other`: the loader reports it. */
export function probeV1(path: string, options: ProbeOptions): V1Probe {
  let doc: unknown;
  try {
    doc = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return { kind: "other" };
  }
  if (!isObj(doc)) return { kind: "other" };
  const dir = dirname(path);
  const project = ((): string => {
    try {
      return realpathSync(options.project);
    } catch {
      return resolve(options.project);
    }
  })();
  const shown = (abs: string): string => relative(project, abs).split(sep).join("/");
  const files: Record<string, unknown> = {};
  const bad = (problem: string, fix: string): V1Probe => ({ kind: "error", problem, fix });
  const hit = badKey(doc);
  if (hit !== undefined) return bad(`the file has the key \`${hit}\`, which reaches an object's prototype`, "remove the key");
  const named: string[] = [];
  const outside: string[] = [];
  let unused: V1Unused[] = [];
  if (isResolver(doc)) {
    const used = usedOf(doc);
    unused = used.unused.map((u) => ({ ...u, files: u.files.map((f) => (isAbsolute(f) ? shown(f) : f)) }));
    for (const ref of used.refs) {
      // a pointer into part of a file is 0.1's own message (the resolver reader says it)
      if (ref.includes("#")) continue;
      const shownRef = isAbsolute(ref) ? "an absolute path" : `\`${ref}\``;
      if (/^[a-z][a-z0-9+.-]*:\/\//i.test(ref)) return bad(`the resolver names ${shownRef}, a URL: migrate reads files`, "download the token file next to the resolver and name it by its path");
      const file = isAbsolute(ref) ? ref : resolve(dir, ref);
      if (!existsSync(file) || !statSync(file).isFile()) return bad(`the resolver names ${shownRef}, which is not a file here`, "put the token file where the resolver names it");
      const real = realpathSync(file);
      if (real !== project && !real.startsWith(project + sep)) return bad(`the resolver names ${shownRef}, which is outside the project folder (${basename(project)}): it is not read`, "copy the token file into the project, or run migrate from a folder that holds it");
      let text: unknown;
      try {
        text = JSON.parse(readFileSync(real, "utf8"));
      } catch {
        // the target's text is never echoed: it may be anything
        return bad(`\`${shown(real)}\` is not valid JSON`, "fix the JSON syntax");
      }
      if (!isObj(text)) return bad(`\`${shown(real)}\` is not a JSON object`, "a DTCG document is an object of groups and tokens");
      const h = badKey(text);
      if (h !== undefined) return bad(`\`${shown(real)}\` has the key \`${h}\`, which reaches an object's prototype`, "remove the key");
      files[ref] = text;
      named.push(shown(real));
      if (!file.startsWith(`${dir}${sep}`)) outside.push(shown(real));
    }
  }
  const all = [doc, ...Object.values(files)];
  if (!all.some((d) => hasKey(d, PROFILE_EXTENSION))) {
    // a DTCG file from another tool (or a 0.2 profile file): `refract import` reads it; a 0.1 raw theme has no `$value`, `$type` or resolver keys
    const dtcg = isResolver(doc) || all.some((d) => hasKey(d, "$value") || hasKey(d, "$type"));
    if (!dtcg) return { kind: "other" };
    const beside = isResolver(doc) ? undefined : resolverBeside(path);
    return { kind: "dtcg", ...(beside !== undefined && { hint: `a resolver is beside it (${beside}): migrate the resolver for its modes and children` }) };
  }
  try {
    const set = isResolver(doc) ? readDTCGProfileSet({ resolver: doc as unknown as DTCGResolverDocument, files: files as Record<string, DTCGDocument> }) : undefined;
    const single = set === undefined ? readDTCGProfile(doc) : undefined;
    const raw = (set ?? single)!.raw;
    const report = (set ?? single)!.report;
    const modes = set?.report.modes ?? [];
    const beside = isResolver(doc) ? undefined : resolverBeside(path);
    return {
      kind: "v1",
      read: {
        raw,
        contexts: Object.entries(set?.themes ?? {}).flatMap(([modifier, byContext]) => Object.entries(byContext).map(([context, partial]) => ({ modifier, context, partial: partial as Json }))),
        report: { ...report, modes },
        files: named,
        outside,
        lost: lostIn([{ name: basename(path), doc }, ...Object.entries(files).map(([ref, d], i) => ({ name: named[i] ?? ref, doc: d as Json }))]),
        unused,
        contextLost: set?.lost ?? [],
        ...(beside !== undefined && { hint: `a resolver is beside it (${beside}): migrate the resolver for its modes and children` }),
      },
    };
  } catch (e) {
    if (e instanceof V1Error && !isResolver(doc)) {
      // a context's file alone has the extension on its tokens but is no profile file: a resolver beside it that names it is the way in
      const beside = resolverBeside(path);
      if (beside !== undefined) return { kind: "dtcg", hint: `a resolver is beside it (${beside}): migrate the resolver for its modes and children` };
    }
    if (e instanceof V1Error) return bad(e.details.length > 0 ? `${e.message.split("\n")[0]!} (${e.details.join("; ")})` : e.message, "fix the file: this is what 0.1's own reader refused too (or read it with 0.1 and migrate the theme file it wrote)");
    throw e;
  }
}
