// @refractkit/dtcg-import: the DTCG importer (ADR 0009 decision 3). `fromDTCG(input)` turns a DTCG 2025.10
// resolver document and its token files into `{ raw, messages }`: a raw theme core checks like a hand-written one.
// A file carrying Refract's profile (`com.refractkit.profile`, version 2, written by `@refractkit/dtcg`) imports to the
// raw theme it was exported from: every entry is read back from the one place the writer put it (the README's
// "where a fact lives"). A file without the profile is the tokens-only import (M1.T7.S4); an edited cell is reported
// (M1.T7.S5 part a, `edits.ts`; pinning it is part b).
import type { Message } from "@refractkit/core/adapter";
import { fromDTCGValue } from "@refractkit/dtcg";
import { type Json, filesOf, isObj, PROFILE, profileOf, rootProfileOf, sourceOf, walk } from "./util.js";
import { type Edit, type Gone, editText, editsOf, goneMessage } from "./edits.js";
import { type Pin, plainCheck, pinEdits } from "./pin.js";
import { type Imported, lostToParent } from "./imported-parent.js";
import { type GroupMapping, importTokens } from "./tokens.js";


/** The importer's input: the resolver document and the token files it names, by the name its `$ref`s use; a value may be the JSON text. */
export interface DTCGInput {
  /** The resolver document; when absent, `files["theme.resolver.json"]`, or `files["resolver.json"]` (the name up to 0.2.9). */
  resolver?: unknown;
  /** Each token file by name (`"base.tokens.json"`, `"theme.dark.tokens.json"`), parsed or as text. */
  files: Readonly<Record<string, unknown>>;
}

/** The importer's options. */
export interface ImportOptions {
  /** A DTCG path prefix (one or more whole segments) to the slot path every token under it goes to (`{ "misc": "layout.sizes" }`); the longest prefix wins, over the path hints. Used by the tokens-only import. */
  groupMapping?: GroupMapping;
  /** Reads a child theme's `extends` parent, as core's `load` build option does (`{ name }` of the target, the parent's raw theme or a promise of it). A pin in a child theme is checked by building it, so without this a child's edit is not pinned. */
  load?: (target: { name: string }) => unknown;
  /** The file the raw theme will be written to: a child theme's relative `extends` is read from its folder, and the pin check builds with it as the theme's file. */
  file?: string;
  /** Where a relative `extends` of the export leads from the imported files: the one the written theme takes (`child` is the `themes` entry's name, absent for the theme itself). Without it `extends` is written as the export had it. */
  extendsFrom?: (spec: string, child?: string) => string;
  /**
   * The `extends` that leads to a file this import writes: the theme's own, or, with `parent`, that child's. A child theme or island that extended an imported object
   * (`extends: theme`) gets it; without this option it has no `extends`, and a warning says so.
   */
  written?: (parent?: string) => string;
}
export type { GroupMapping, Edit, Pin };

/** What every importer returns: the raw theme and messages in the conventions' shape. */
export interface ImportResult {
  raw: Json;
  messages: Message[];
  /**
   * The scoped `themes` children the export carried, each as its config entry's parts: its route, its selector and its theme (its `extends` and own
   * layer). They are config, not raw theme, so they are returned beside it for `refract import` to write as `themes` entries. Absent when there are none.
   */
  themes?: Record<string, { route: string; selector?: string; theme: Json }>;
  /**
   * The cells another tool changed: a `$value` that differs from the profile's `written` for it beyond the kind's tolerance (or a cell a file added), each as an `Edit`
   * (the token's path, the raw path to change, the cell key as in `written`, the DTCG `$value`s as in the files, whether the import applied it, whether it could read it). A plain token's edit is applied and listed; any other is not applied.
   * Each is also a message: `import.edited` when it was applied, `import.edit-unapplied` when not. Absent when there are none.
   */
  edits?: Edit[];
  /**
   * The edits the import kept in the raw theme (part b): each readable edit it did not apply is pinned, a ladder step by `ladder.at`, any other cell as a literal in its place in the `modes` table or the `base`
   * (a child theme's into its `own`). One line each: the token's path, the cell, the old and the new value as a person reads them, and `unpin`, the sentence that undoes it. Each is an `import.pinned` note, or an `import.pin-replaced` warning when it replaced what the raw theme had, in place of that cell's edit message.
   * Absent when there are none.
   */
  pins?: Pin[];
}

/** The key of 0.1's profile: a file that has it and not the 0.2 key is a version 1 file. */
const V1_PROFILE = "com.theme-registry.refract.profile";
/** Whether `key` is a key anywhere in `v`. */
const hasKey = (v: unknown, key: string): boolean => (Array.isArray(v) ? v.some((x) => hasKey(x, key)) : isObj(v) && (key in v || Object.values(v).some((x) => hasKey(x, key))));
/** A key no import writes: it would reach an object's prototype (`__proto__`) or its constructor. */
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);
/**
 * The first key anywhere in `v` that is one of `BAD_KEYS`, with its path. With `names`, a token's or a group's name may be one (the tokens-only import
 * writes it with a trailing `_`); inside a `$` property it may not.
 */
const badKey = (v: unknown, at = "", names = false): string | undefined => {
  if (Array.isArray(v)) {
    for (const [i, x] of v.entries()) {
      const b = badKey(x, `${at}[${i}]`, names);
      if (b !== undefined) return b;
    }
    return undefined;
  }
  if (!isObj(v)) return undefined;
  for (const k of Object.keys(v)) {
    const here = at === "" ? k : `${at}.${k}`;
    const inTree = names && !k.startsWith("$");
    if (BAD_KEYS.has(k) && !(inTree && isObj(v[k]))) return here;
    const b = badKey(v[k], here, inTree || (names && k === "$root"));
    if (b !== undefined) return b;
  }
  return undefined;
};
/** Removes `keys` from `entry`, its entry at the path or a cell of a group's `modes` table above it, with the objects that empties; whether it removed anything. */
const drop = (entry: unknown, keys: readonly string[]): boolean => {
  if (!isObj(entry)) return false;
  const [head, ...rest] = keys as [string, ...string[]];
  let done = false;
  const prune = (o: Json, k: string, rest: readonly string[]): void => {
    if (!Object.prototype.hasOwnProperty.call(o, k)) return;
    if (rest.length === 0) {
      delete o[k];
      done = true;
    } else if (drop(o[k], rest)) {
      done = true;
      if (Object.keys(o[k] as Json).length === 0) delete o[k];
    }
  };
  prune(entry, head, rest);
  const modes = entry["modes"];
  if (isObj(modes)) {
    for (const table of Object.values(modes)) if (isObj(table)) for (const cell of Object.values(table)) if (isObj(cell)) prune(cell, head, rest);
    for (const [m, table] of Object.entries(modes)) {
      if (!isObj(table)) continue;
      for (const [c, cell] of Object.entries(table)) if (isObj(cell) && Object.keys(cell).length === 0) delete table[c];
      if (Object.keys(table).length === 0) delete modes[m];
    }
    if (Object.keys(modes).length === 0) delete entry["modes"];
  }
  return done;
};

/** A brand or an island cannot set a token the theme no longer has: its values for a removed one are taken out of the raw theme and the `themes` children, and listed. */
const dropOverrides = (raw: Json, themes: ImportResult["themes"] & object, gone: readonly Gone[]): string[] => {
  const at = (path: string): unknown => segments(path).reduce<unknown>((o, k) => (isObj(o) ? o[k] : undefined), raw);
  const removed = [...new Set(gone.filter((g) => g.whole && !g.rebuilt).map((g) => g.path))].filter((p) => at(p) === undefined);
  const out: string[] = [];
  for (const path of removed) {
    const brands = isObj(raw["brands"]) ? (raw["brands"] as Json) : {};
    for (const [name, entry] of Object.entries(brands)) {
      if (!drop(entry, segments(path))) continue;
      out.push(`${path} of the brand ${name}`);
      if (isObj(entry) && Object.keys(entry).length === 0) delete brands[name];
    }
    for (const [name, c] of Object.entries(themes)) if (drop(c.theme, segments(path))) out.push(`${path} of ${name}`);
  }
  // the last brand value takes the `brands` key with it: core refuses an empty map
  if (out.length > 0 && isObj(raw["brands"]) && Object.keys(raw["brands"]).length === 0) delete raw["brands"];
  return out;
};

/** A value that could be read. */
type Read = Extract<ReturnType<typeof fromDTCGValue>, { converted?: string[] }>;
/** The value the profile recorded for a cell of a token (`written`), read as a token's value; undefined when it recorded none. */
const recordedValue = (token: Json | undefined, cell: string): Read | undefined => {
  const written = token === undefined ? undefined : profileOf(token)?.["written"];
  const was = isObj(written) ? written[cell] : undefined;
  if (token === undefined || was === undefined) return undefined;
  const v = fromDTCGValue({ $type: token["$type"], $value: was } as never);
  return v.value === undefined ? undefined : (v as Read);
};
/** The warning for a `$value` that cannot be read: what the file holds, and what the raw theme gets instead. */
const unread = (source: string, t: Json, where: string, v: object, kept: Read | undefined): Message => ({
  code: "import.value-unread",
  level: "warning",
  path: source,
  problem: `the \`${String(t["$type"])}\` value of \`${source}\`${where} could not be read (the file has ${JSON.stringify(t["$value"])}): ${"reason" in v ? String(v.reason) : "no value"}; ${kept === undefined ? "the profile records no value for a token written as a literal, so the raw theme has none" : "the value the profile recorded is kept"}`,
  fix: kept === undefined ? `write a value in the token file and import again, or write \`${source}\`${where} in the raw theme by hand` : "write a value in the token file if it should change",
});

/** A copy of `node`'s `$extensions` without the profile; undefined when nothing else is there. */
const otherExtensions = (node: Json): Json | undefined => {
  const ext = node["$extensions"];
  if (!isObj(ext)) return undefined;
  const rest = Object.fromEntries(Object.entries(ext).filter(([k]) => k !== PROFILE));
  return Object.keys(rest).length > 0 ? rest : undefined;
};
const segments = (path: string): string[] => (path === "" ? [] : path.split("."));
/** Puts `value` at `path`, creating the objects on the way; an existing object at the place takes `value`'s keys over its own when both are objects. */
const put = (raw: Json, path: string, value: unknown): void => {
  const keys = segments(path);
  if (keys.some((k) => BAD_KEYS.has(k))) throw new BadPath(path);
  let o: Json = raw;
  for (const k of keys.slice(0, -1)) {
    if (!isObj(o[k])) o[k] = {};
    o = o[k] as Json;
  }
  const last = keys[keys.length - 1]!;
  o[last] = isObj(o[last]) && isObj(value) ? { ...(o[last] as Json), ...value } : value;
};
class BadPath extends Error {
  constructor(readonly at: string) {
    super(at);
  }
}
const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

/**
 * Turns a DTCG resolver document and its token files into a raw theme. With the profile the raw theme is the
 * one the file was exported from; a child theme comes back as the child (`extends` and its own
 * layer). Never throws on a well-formed document: what it cannot read is a message.
 */
export async function fromDTCG(input: DTCGInput, options: ImportOptions = {}): Promise<ImportResult> {
  const messages: Message[] = [];
  try {
    return await read(input, messages, options);
  } catch (e) {
    if (!(e instanceof BadPath)) throw e;
    messages.push({ code: "import.bad-path", level: "error", path: e.at, problem: "the profile names a path through `__proto__`, `constructor` or `prototype`, which no raw theme has", fix: "the file was not written by Refract's exporter, or was edited: fix the path" });
    return { raw: {}, messages };
  }
}

async function read(input: DTCGInput, messages: Message[], options: ImportOptions): Promise<ImportResult> {
  const bad = (code: string, path: string, problem: string, fix: string): ImportResult => {
    messages.push({ code, level: "error", path, problem, fix });
    return { raw: {}, messages };
  };
  /** A document, parsed: invalid JSON or a document that is not an object is a message, never a throw. */
  const doc = (name: string, v: unknown, names: boolean | ((d: Json) => boolean) = false): Json | undefined => {
    let d: unknown = v;
    if (typeof v === "string") {
      try {
        d = JSON.parse(v);
      } catch (e) {
        bad("import.bad-json", `files.${name}`, `\`${name}\` is not valid JSON: ${(e as Error).message}`, "pass the file's text as it was written, or the parsed object");
        return undefined;
      }
    }
    if (!isObj(d)) {
      bad("import.bad-file", `files.${name}`, `\`${name}\` is not a JSON object`, "a DTCG document is an object of groups and tokens");
      return undefined;
    }
    const k = badKey(d, "", typeof names === "function" ? names(d) : names);
    if (k !== undefined) {
      bad("import.bad-path", `files.${name}`, `\`${name}\` has the key \`${k}\`, which reaches an object's prototype`, "remove the key");
      return undefined;
    }
    // 0.1's profile (`com.theme-registry.refract.profile`, version 1) is read by the 0.1 → 0.2 transform, not here; 0.1 wrote it on the document's one file or on groups and tokens, so any depth of any file counts
    if (hasKey(d, V1_PROFILE)) {
      bad("import.profile-version", `files.${name}`, `\`${name}\` carries the 0.1 profile (\`${V1_PROFILE}\`, version 1), this importer reads version 2`, "run `refract migrate <file>`: it reads a version 1 file as the 0.1 theme it was written from and writes the 0.2 theme (a child theme for each context of an `as: \"themes\"` modifier)");
      return undefined;
    }
    return d;
  };
  // the resolver's name in messages; a file set of 0.2.9 and before says `resolver.json`
  const resolverName = input.files["theme.resolver.json"] === undefined && input.files["resolver.json"] !== undefined ? "resolver.json" : "theme.resolver.json";
  const resolverIn = input.resolver ?? input.files[resolverName];
  if (resolverIn === undefined) {
    // no resolver: one token file (`base.tokens.json`, `tokens.json`, or the only file) imports on its own, as tokens only
    const names = Object.keys(input.files);
    const only = ["base.tokens.json", "tokens.json"].find((n) => input.files[n] !== undefined) ?? (names.length === 1 ? names[0]! : undefined);
    if (only === undefined) return bad("import.no-resolver", "", "no resolver document", "pass the resolver document (`theme.resolver.json`) with its token files, or one token file alone");
    const d = doc(only, input.files[only], true);
    return d === undefined ? { raw: {}, messages } : { raw: importTokens({ single: d, file: () => undefined }, options.groupMapping, messages), messages };
  }
  // a document with no sets, modifiers or resolutionOrder is itself the one token file, whose names may be any
  const isResolver = (d: Json): boolean => ["sets", "modifiers", "resolutionOrder"].some((k) => k in d);
  const resolver = doc(resolverName, resolverIn, (d) => !isResolver(d));
  if (resolver === undefined) return { raw: {}, messages };
  // a file only a modifier's context names may be missing: that mode's values are not there, and the rest imports
  const inSets = new Set(Object.values(isObj(resolver["sets"]) ? (resolver["sets"] as Json) : {}).flatMap((x) => (isObj(x) ? filesOf(resolver, x["sources"]) : [])));
  const modeFiles = new Map<string, string[]>(); // name -> the `modifier=context` cells that read it
  for (const [m, mod] of Object.entries(isObj(resolver["modifiers"]) ? (resolver["modifiers"] as Json) : {})) {
    if (!isObj(mod) || !isObj(mod["contexts"])) continue;
    for (const [c, refs] of Object.entries(mod["contexts"] as Json)) for (const name of filesOf(resolver, refs)) if (!inSets.has(name)) modeFiles.set(name, [...(modeFiles.get(name) ?? []), `${m}=${c}`]);
  }
  for (const [name, cells] of modeFiles)
    if (input.files[name] === undefined) messages.push({ code: "import.resolver-skipped", level: "warning", path: `files.${name}`, problem: `\`${name}\` is missing, so the values it holds (${cells.join(", ")}) are not imported from the files`, fix: `pass \`${name}\` with the other files, or leave it if that mode has no value of its own` });
  const files = new Map<string, Json | undefined>();
  const file = (name: string): Json | undefined => {
    if (!files.has(name)) {
      const v = input.files[name];
      if (v === undefined) {
        if (!modeFiles.has(name)) bad("import.missing-file", `files.${name}`, `the resolver names \`${name}\` but the input has no such file`, `pass \`${name}\` in \`files\``);
        files.set(name, undefined);
      } else files.set(name, doc(name, v, rootProfileOf(resolver) === undefined));
    }
    return files.get(name);
  };
  const root = rootProfileOf(resolver);
  if (root === undefined) {
    // no profile: a DTCG file from another tool, imported as tokens only (a document with no sets, modifiers or resolutionOrder is itself the one token file)
    return { raw: importTokens(isResolver(resolver) ? { resolver, file } : { single: resolver, file }, options.groupMapping, messages), messages };
  }
  if (root["version"] !== 2)
    return bad("import.profile-version", "", `the profile is version ${String(root["version"])}, this importer reads version 2`, "run `refract migrate <file>` on a version 1 file: it writes the 0.2 theme; or use the importer that wrote the file");

  const imported: Imported[] = []; // the children whose parent is a file `written` names
  const themes = isObj(root["children"])
    ? Object.fromEntries(
        Object.entries(root["children"] as Json).flatMap(([name, c]) => {
          if (!isObj(c) || !isObj(c["own"])) return [];
          // a scoped child's parent is the theme itself, or the island it sits inside: both are files this import writes
          const around = Array.isArray(c["inside"]) ? (c["inside"] as string[]) : [];
          const outer = around[around.length - 1];
          const parent = c["extendsImported"] === true ? options.written?.(outer) : undefined;
          if (parent !== undefined) imported.push({ name, outer });
          if (c["extendsImported"] === true && parent === undefined) messages.push({ code: "import.extends-imported", level: "warning", path: `themes.${name}.extends`, problem: `the \`${name}\` theme extended an object, not a named theme or package, so the import has no \`extends\` to write`, fix: "add `extends` naming the parent theme's file or package" });
          const spec = typeof c["extends"] === "string" ? (options.extendsFrom?.(c["extends"], name) ?? c["extends"]) : parent;
          const theme = spec === undefined ? (clone(c["own"]) as Json) : { extends: spec, ...(clone(c["own"]) as Json) };
          return [[name, { route: String(c["route"]), ...(typeof c["selector"] === "string" && { selector: c["selector"] }), theme }]];
        }),
      )
    : {};
  // the edits another tool made (a child theme's too: its token files are not read for values, but they carry `written` the same way)
  const found = editsOf(resolver, input.files, isObj(root["own"]));
  messages.push(...found.messages);
  const lost = (overrides: readonly string[]): void => {
    const m = goneMessage(found.gone, overrides);
    if (m !== undefined) messages.push(m);
  };
  // what the values the profile import reads were changed to (a converted colour space, a clamped position), as the import without a profile says it
  const converted: string[] = [];
  const adjusted: string[] = [];
  const noted = (where: string, v: { converted?: string[]; notes?: string[] }): void => {
    for (const space of v.converted ?? []) converted.push(`${where} (${space})`);
    for (const n of v.notes ?? []) adjusted.push(`${where} (${n})`);
  };
  const saidReads = (): void => {
    if (converted.length > 0) messages.push({ code: "import.colour-converted", level: "note", path: "", problem: `colours of a space the raw theme has no syntax for are converted to \`oklch()\`, without clipping: ${[...new Set(converted)].join(", ")}`, fix: "nothing to do: a colour outside sRGB is mapped when the theme is built, as any colour is" });
    if (adjusted.length > 0) messages.push({ code: "import.value-adjusted", level: "note", path: "", problem: `a value was changed to one the raw theme takes: ${[...new Set(adjusted)].join(", ")}`, fix: "check the value, or write the one you want in the token file or the raw theme" });
  };
  const edits = found.edits;
  let pins: Pin[] = [];
  /** Keeps the edits the raw theme does not take: each readable one is written into the raw theme when the pin is verified (a build, compared cell by cell), and its message becomes an `import.pinned` or `import.pin-replaced`; the summary counts them. */
  const pin = async (raw: Json): Promise<Json> => {
    const via = options.load === undefined ? undefined : { load: options.load, ...(options.file !== undefined && { file: options.file }) };
    // a plain token has no `written` to undo an unbuildable value to: the theme is built once even with no edit, and each plain entry that fails is said (and left out of the copy the pins are verified against)
    const checked = isObj(root["own"]) ? undefined : await plainCheck(raw, plainSources, plainRoots, via);
    for (const d of checked?.dropped ?? [])
      messages.push({ code: "import.unbuildable", level: "warning", path: d.source, problem: `the value of \`${d.source}\` in the files does not build (${d.error}); the raw theme holds it as the file has it`, fix: `write a value the build takes in the token file and import again, or in the raw theme at \`${d.source}\`; a plain token's previous value is not recorded in the files` });
    if (edits.length === 0) return raw;
    const done = await pinEdits(raw, edits, resolver, input.files, via, isObj(root["own"]), checked?.probe);
    pins = done.pins;
    for (const r of done.read) noted(r.where, r);
    for (const e of done.reverted.keys()) e.applied = false;
    const key = (e: Edit): string => `${e.raw}\0${editText(e)}`;
    const gone = new Set(done.pinned.map(key));
    const fixes = new Map([...done.refused, ...done.reverted].map(([e, fix]) => [key(e), fix]));
    const undone = new Set([...done.reverted.keys()].map(key));
    let first = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i]!;
      if (m.code !== "import.edited" && m.code !== "import.edit-unapplied") continue;
      const k = `${m.path}\0${m.problem}`;
      if (gone.has(k)) {
        messages.splice(i, 1);
        first = i;
      } else if (fixes.has(k)) messages[i] = { ...m, ...(undone.has(k) && { code: "import.edit-unapplied", level: "warning" as const }), fix: fixes.get(k)! };
    }
    if (done.pinned.length > 0 || done.reverted.size > 0) {
      const sum = messages.findIndex((m) => m.code === "import.edits");
      const applied = edits.filter((e) => e.applied).length; // (an applied edit that was undone is not applied any more)
      if (sum >= 0)
        messages[sum] = { ...messages[sum]!, problem: `${edits.length} edit${edits.length === 1 ? "" : "s"} found: ${applied} applied, ${done.pinned.length} pinned, ${edits.length - applied - done.pinned.length} not kept`, fix: "an applied edit is in the raw theme and a pinned one is kept as its line says; for each other one, change the raw theme where its message says" };
      messages.splice(sum >= 0 ? sum + 1 : Math.max(first, 0), 0, ...done.messages);
    }
    return done.raw;
  };
  /** What a child's token file holds and its written parent does not give is said: the parent it extended may have been neither the theme nor an island. */
  const compared = async (raw: Json): Promise<void> => {
    if (imported.length === 0 || options.written === undefined) return;
    const via = { ...(options.load !== undefined && { load: options.load }), ...(options.file !== undefined && { file: options.file }) };
    messages.push(...(await lostToParent(imported, { resolver, files: input.files, raw, themes: themes as Record<string, { route: string; theme: Json }>, via, written: options.written }, messages)));
    // a dark value, a component's rule: what the child's token file does not hold cannot be compared, so the parent taken is always said
    const warned = new Set(messages.filter((m) => m.code === "import.extends-imported").map((m) => m.path));
    const taken = imported.filter((c) => !warned.has(`themes.${c.name}.extends`)).map((c) => `\`${c.name}\` (\`${options.written!(c.outer)}\`)`);
    if (taken.length > 0) messages.push({ code: "import.parent-taken", level: "note", path: "themes", problem: `the parent of ${taken.join(", ")} was an imported object, which the files do not hold: the theme, or the island around it, is taken as the parent`, fix: "nothing to do if it was; if it was another theme, add that theme's mode values and component rules to the child, or point its `extends` at that theme's file" });
  };
  const withThemes = (r: ImportResult): ImportResult => ({ ...r, ...(Object.keys(themes).length > 0 && { themes }), ...(edits.length > 0 && { edits }), ...(pins.length > 0 && { pins }) });

  // A child theme comes back as the child: its own layer verbatim and its `extends` (ADR 0009 decision 1, Q1131).
  if (isObj(root["own"])) {
    const own = clone(root["own"]) as Json;
    if (root["extendsImported"] === true)
      messages.push({ code: "import.extends-imported", level: "warning", path: "extends", problem: "the theme extended an object, not a named theme or package, so the import has no `extends` to write", fix: "add `extends` naming the parent theme's file or package" });
    const childRaw: Json = typeof root["extends"] === "string" ? { extends: options.extendsFrom?.(root["extends"]) ?? root["extends"], ...own } : own;
    lost([]);
    const pinned = await pin(childRaw);
    saidReads();
    await compared(pinned);
    return withThemes({ raw: pinned, messages });
  }

  const raw: Json = {};
  // the root's facts, each from its one home
  for (const key of ["settings", "registry"] as const) if (isObj(root[key])) for (const [k, v] of Object.entries(root[key] as Json)) raw[k] = clone(v);
  const deep = (into: Json, from: Json): void => {
    for (const [k, v] of Object.entries(from)) {
      if (isObj(v) && isObj(into[k])) deep(into[k] as Json, v);
      else into[k] = clone(v);
    }
  };
  if (isObj(root["owners"])) deep(raw, root["owners"] as Json);

  // the token files: the base set and each modifier's context files
  if (!isObj((resolver["sets"] as Json | undefined)?.["base"])) return bad("import.no-base", "sets.base", "the resolver has no `sets.base`, the set Refract's export writes every token to", "pass the resolver Refract's DTCG export wrote");
  const base = filesOf(resolver, [{ $ref: "#/sets/base" }]);
  const cells = new Map<string, Map<string, Map<string, unknown>>>(); // source path -> mode -> context -> raw value
  const carried = new Set<string>(); // raw paths whose entry a `raw` already holds (a token under them carries nothing of its own)
  const under = (path: string): boolean => [...carried].some((c) => path === c || path.startsWith(`${c}.`));
  const plainRoots = new Set<string>();
  const plainSources: string[] = []; // the raw paths placed from a plain token's `$value`
  const basePaths = new Set<string>(); // the DTCG paths of the base files' tokens
  const recordedBy = new Map<string, Json>(); // each base token by its DTCG path: a context file's token carries no profile of its own
  const plain: [string, Json, boolean][] = []; // source, token, whether it is its group's `$root` (its entry is the group object: `{ base, … }`)
  for (const name of base) {
    const doc = file(name);
    if (doc === undefined) continue;
    walk(doc, {
      group: (path, g) => {
        const p = profileOf(g);
        if (p?.["raw"] !== undefined) {
          const at = sourceOf(g, path);
          put(raw, at, clone(p["raw"]));
          carried.add(at);
        } else if (!under(path)) {
          // a group that is not a token keeps its `$description` and other extensions (step 206a), then its settings beside its tokens (`unit`), before its tokens
          if (typeof g["$description"] === "string") put(raw, `${path}.$description`, g["$description"]);
          const ext = otherExtensions(g);
          if (ext !== undefined) put(raw, `${path}.$extensions`, ext);
          if (isObj(p?.["settings"])) for (const [k, v] of Object.entries(p["settings"] as Json)) put(raw, `${path}.${k}`, clone(v));
        }
      },
      token: (path, t, isRoot) => {
        basePaths.add(path);
        recordedBy.set(path, t);
        const p = profileOf(t);
        // a token with no `source` is at its own path (the export leaves it out when it is the path)
        const source = sourceOf(t, path);
        if (p?.["raw"] !== undefined) {
          put(raw, source, clone(p["raw"]));
          carried.add(source);
        } else if (p?.["origin"] === undefined) {
          plain.push([source, t, isRoot]);
          // keep the token's place in the files' order: its key (a `$root`'s `base`) is reserved now and filled below
          if (!under(source)) put(raw, source, isRoot ? { base: undefined } : undefined);
        }
      },
    });
  }
  const modeReads: [string, string, { converted?: string[]; notes?: string[] }][] = [];
  // the single-mode cells of plain tokens, from each modifier's context files
  const modifiers = isObj(resolver["modifiers"]) ? (resolver["modifiers"] as Json) : {};
  for (const [m, mod] of Object.entries(modifiers)) {
    if (!isObj(mod) || !isObj(mod["contexts"])) continue;
    const mode = (profileOf(mod)?.["mode"] as string | undefined) ?? m;
    // the generated modifier (`brand`, of the brand-mode brands) is no authored mode: its values are in the root's `brands`, not a token's `modes`
    if (profileOf(mod)?.["generated"] === true) continue;
    const declared = profileOf(mod)?.["contexts"]; // the contexts the export wrote: a context a tool added or renamed is `import.context-unmatched` (edits.ts) and its files are not read
    for (const [ctx, refs] of Object.entries(mod["contexts"] as Json)) {
      if (Array.isArray(declared) && !declared.includes(ctx)) continue;
      for (const name of filesOf(resolver, refs)) {
        const doc = file(name);
        if (doc === undefined) continue;
        walk(doc, {
          group: () => {},
          token: (path, t) => {
            const source = sourceOf(t, path);
            if (!basePaths.has(path) && under(source)) {
              messages.push({ code: "import.no-source", level: "warning", path, problem: `the token \`${path}\` in ${name} has no base token and sits under a raw entry the profile carries, so this import doesn't place it`, fix: "the group is rebuilt from its raw entry: add the value to the raw theme by hand" });
              return;
            }
            let v = fromDTCGValue(t as never);
            if (v.value === undefined) {
              const kept = recordedValue(recordedBy.get(path), `${mode}=${ctx}`);
              messages.push(unread(source, t, ` for ${mode}=${ctx}`, v, kept));
              if (kept === undefined) return;
              v = kept;
            }
            modeReads.push([source, `${source} ${mode}=${ctx}`, v]);
            const byMode = cells.get(source) ?? new Map<string, Map<string, unknown>>();
            const byCtx = byMode.get(mode) ?? new Map<string, unknown>();
            byCtx.set(ctx, v.value);
            byMode.set(mode, byCtx);
            cells.set(source, byMode);
          },
        });
      }
    }
  }
  for (const [source, t, isRoot] of plain) {
    if (under(source)) {
      // every member of a carried group the export wrote has `written`: one without is a token another tool added, and the group is rebuilt from its raw entry
      if (!isObj(profileOf(t)?.["written"])) messages.push({ code: "import.no-source", level: "warning", path: source, problem: `the token \`${source}\` sits under a raw entry the profile carries (a generator's group), which is rebuilt from that entry, so this import doesn't place it`, fix: "add the value to the raw theme by hand, in the group's own entry (a ladder step: `ladder.at`)" });
      continue;
    }
    let v = fromDTCGValue(t as never);
    if (v.value === undefined) {
      const kept = recordedValue(t, "default");
      messages.push(unread(source, t, "", v, kept));
      if (kept === undefined) continue;
      v = kept;
    }
    noted(source, v);
    plainSources.push(source);
    if (isRoot) plainRoots.add(source);
    const byMode = cells.get(source);
    const description = typeof t["$description"] === "string" ? t["$description"] : undefined;
    const ext = otherExtensions(t);
    if (!isRoot && byMode === undefined && description === undefined && ext === undefined) {
      put(raw, source, v.value);
      continue;
    }
    const entry: Json = { base: v.value };
    if (isRoot) {
      // a group that is a token, as a group is written: its metadata and `base`, then its children, then its own `modes`
      const head: Json = { ...(description !== undefined && { $description: description }), ...(ext !== undefined && { $extensions: ext }), base: v.value };
      const keys = segments(source);
      const parent = keys.slice(0, -1).reduce<unknown>((o, k) => (isObj(o) ? o[k] : undefined), raw) as Json;
      const group = parent[keys[keys.length - 1]!];
      parent[keys[keys.length - 1]!] = {
        ...head,
        ...(isObj(group) ? Object.fromEntries(Object.entries(group).filter(([k]) => !(k in head) && k !== "modes")) : {}),
        ...(byMode !== undefined && { modes: Object.fromEntries([...byMode].map(([mode, byCtx]) => [mode, Object.fromEntries(byCtx)])) }),
      };
      continue;
    }
    if (byMode !== undefined) entry["modes"] = Object.fromEntries([...byMode].map(([mode, byCtx]) => [mode, Object.fromEntries(byCtx)]));
    if (description !== undefined) entry["$description"] = description;
    if (ext !== undefined) entry["$extensions"] = ext;
    put(raw, source, entry);
  }

  for (const [source, where, v] of modeReads) if (plainSources.includes(source)) noted(where, v);

  // the tokens left out of the files, after the ones in them (the order below puts each back in its place)
  if (isObj(root["leftOut"])) for (const [path, entry] of Object.entries(root["leftOut"] as Json)) if (entry !== null) put(raw, path, clone(entry));

  // the key order: the raw theme's top-level keys and each token domain's keys, as the profile records them; a key it doesn't name keeps its place after them
  // an array is the first version 2 shape (the top-level keys only); anything else is ignored with a note
  const orders: Json = Array.isArray(root["order"]) ? { "": root["order"] } : isObj(root["order"]) ? (root["order"] as Json) : {};
  if (root["order"] !== undefined && !Array.isArray(root["order"]) && !isObj(root["order"]))
    messages.push({ code: "import.order-ignored", level: "note", path: "order", problem: "the profile's `order` is neither a map nor a list, so keys keep the files' order", fix: "nothing to do unless the order matters to you" });
  const reorder = (o: Json, keys: unknown): Json => {
    if (!Array.isArray(keys)) return o;
    const out: Json = {};
    for (const k of keys) if (typeof k === "string" && k in o) out[k] = o[k];
    for (const [k, v] of Object.entries(o)) if (!(k in out)) out[k] = v;
    return out;
  };
  const ordered = reorder(JSON.parse(JSON.stringify(raw)) as Json, orders[""]); // a reserved key nothing filled (a value it could not read) drops out here
  // each recorded group, outermost first (a domain, then a group below it)
  for (const path of Object.keys(orders).filter((k) => k !== "").sort((a, b) => segments(a).length - segments(b).length)) {
    const keys = segments(path);
    const parent = keys.slice(0, -1).reduce<unknown>((o, k) => (isObj(o) ? o[k] : undefined), ordered);
    const last = keys[keys.length - 1]!;
    if (isObj(parent) && isObj(parent[last])) parent[last] = reorder(parent[last] as Json, orders[path]);
  }
  lost(dropOverrides(ordered, themes, found.gone));
  const pinned = await pin(ordered);
  saidReads();
  await compared(pinned);
  return withThemes({ raw: pinned, messages });
}

export default fromDTCG;
