// The tokens-only import (ADR 0009 decision 3, M1.T7.S4 part b): a DTCG 2025.10 file without Refract's profile (any producer, a Figma export)
// becomes a raw theme. The resolver is read as 2025.10 reads it (resolver.ts): each selection of contexts is resolved in order, later sources over earlier;
// the base is the default selection, and a modifier's other contexts are the tokens' `modes` cells where they resolve differently. A token is placed in a
// slot by its `$type` and the slots' path hints (place.ts); composites become foundation mixins; a token no slot takes is kept, with its mode cells and a
// warning, under the profile's `unplaced`. Values are literals: no generator or derivation is guessed. Nothing is dropped without a message; messages of
// one kind are grouped.
import type { Message } from "@refractkit/core/adapter";
import { fromDTCGValue } from "@refractkit/dtcg";
import { legacyPaths, lenient, TOKENS_STUDIO_TYPES } from "./lenient.js";
import { grouper, hintForm, kebab, printedKey, safe } from "./names.js";
import { COMPOSITE_KIND, COMPOSITE_WORDS, ROWS, type Row, domainOf, fits, has, mapped, place, readAs, rowOf, slotPrefix, typesOf } from "./place.js";
import { hasReferences, own as setOwn, references } from "./refs.js";
import { type Step, readResolver } from "./resolver.js";
import { type Json, isObj } from "./util.js";
import { families, literalVar, modeObject, notJson, shortNumbers, unknownFields } from "./values.js";
import { why } from "./why.js";

const PROFILE = "com.refractkit.profile";
/** The DTCG types whose value holds a font family among its members. */
const HOLDS_FAMILY: Readonly<Record<string, true>> = { typography: true };
/** What a mode and a mode's value may not be named (core's registry reserves them). */
const RESERVED_MODE_NAMES = ["brand", "group", "nesting"];
const RESERVED_MODE_VALUES = ["default", "bind", "scheme"];
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/** `groupMapping`: a DTCG path prefix (one or more whole segments) to the slot path every token under it goes to. */
export type GroupMapping = Readonly<Record<string, string>>;

/** What the tokens-only import reads: a resolver document (with the token files it names), or one token document. */
export interface TokenSource {
  resolver?: Json;
  single?: Json;
  /** A token file by the name a `$ref` uses; undefined when the input has none (the caller reports it). */
  file: (name: string) => Json | undefined;
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** What a message about unplaced tokens adds: where every one of them is, with its reason. */
const WHERE = `every one of them, with its reason (\`why\`), is in the raw theme under \`$extensions["${PROFILE}"].unplaced\``;
const RENAMED = "names were written as the grammar's name rule needs them (letters, digits, `-`, `_`; a name the grammar reserves, or one that would print as another's, gets a trailing `_`)";
/** Where a `groupMapping` entry goes: an option of the importer, which the command has no flag for. */
const MAPPING = "the importer's option `groupMapping`, not a flag of `refract import`: docs/adapters/dtcg/import.md#place-a-group-by-hand";
/** Whether a document carries anything of Refract's (`com.refractkit.…` under `$extensions`). */
const fromRefract = (v: unknown): boolean => v !== null && typeof v === "object" && Object.entries(v).some(([k, x]) => k.startsWith("com.refractkit.") || fromRefract(x));
/** A key of a block by path: a path that is a prototype's key gets a trailing `_`. */
const blockKey = (path: string): string => (BAD_KEYS.has(path) ? `${path}_` : path);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

interface Tok {
  path: string;
  type?: string;
  token: Json;
  root: boolean;
  /** Set on a token with tokens under it (older files have them): it is read as its group's `$root`. */
  parent?: true;
}
/**
 * Every token of a document with its DTCG path and its `$type` (its own, else its group's, else its parent's); a `$root` token sits at its group's path.
 * Tokens under a token are read too, beside it: it is then its group's `$root` (`inToken`: a `$root` written under a token keeps its name).
 */
function collect(doc: Json, out: Tok[] = [], prefix = "", inherited?: string, inToken = false): Tok[] {
  const own = typeof doc["$type"] === "string" ? doc["$type"] : inherited;
  for (const [k, v] of Object.entries(doc)) {
    if (!isObj(v) || (k.startsWith("$") && k !== "$root")) continue;
    const path = k === "$root" && !inToken ? prefix.replace(/\.$/, "") || "$root" : `${prefix}${k}`; // a root `$root` keeps its name
    if ("$value" in v) {
      const under = collect(v, [], `${path}.`, own, true);
      out.push({ path, type: typeof v["$type"] === "string" ? v["$type"] : own, token: v, root: k === "$root" || under.length > 0, ...(under.length > 0 && { parent: true as const }) });
      for (const t of under) out.push(t);
    } else collect(v, out, `${path}.`, own, inToken);
  }
  return out;
}
/** A token without the tokens under it: what `unplaced` keeps of it (they are placed, or kept, on their own). */
const alone = (token: Json): Json => Object.fromEntries(Object.entries(token).filter(([k, v]) => (k.startsWith("$") && k !== "$root") || !isObj(v) || (!("$value" in v) && collect(v).length === 0)));

/** The group properties a plain file can hold: what a group says about itself and the tokens under it. */
const GROUP_KEYS = ["$description", "$deprecated", "$extensions", "$extends", "$ref"] as const;
/** Every group of a document with its DTCG path (the document itself at `""`) and those properties; a later document's override an earlier's. */
function collectGroups(doc: Json, out: Map<string, Json>, path = ""): Map<string, Json> {
  for (const k of "$value" in doc ? [] : GROUP_KEYS) { // (a token with tokens under it says nothing as a group)
    let v = doc[k];
    // Refract's own profile (a file of its export imported alone) is no property of another tool's
    if (k === "$extensions" && isObj(v) && PROFILE in v) {
      const { [PROFILE]: _, ...rest } = v;
      v = Object.keys(rest).length > 0 ? rest : undefined;
    }
    if (v !== undefined) (out.get(path) ?? out.set(path, {}).get(path)!)[k] = v;
  }
  for (const [k, v] of Object.entries(doc)) if (isObj(v) && !k.startsWith("$")) collectGroups(v, out, path === "" ? k : `${path}.${k}`);
  return out;
}

/** A path written to a raw theme, creating the objects on the way. */
const put = (raw: Json, path: string, value: unknown): void => {
  const keys = path.split(".");
  let o: Json = raw;
  for (const k of keys.slice(0, -1)) {
    if (!isObj(o[k])) o[k] = {};
    o = o[k] as Json;
  }
  const last = keys[keys.length - 1]!;
  o[last] = isObj(o[last]) && isObj(value) ? { ...(o[last] as Json), ...value } : value;
};

/** The token an alias reads: `{a.b}` or `{ $ref: "#/a/b" }` (a `.$value` or `.$root` read is the token itself); undefined when the value is no alias. */
const aliasOf = (v: unknown): string | undefined => {
  const clean = (p: string): string => p.replace(/\.\$(value|root)$/, "");
  if (typeof v === "string") return /^\{.+\}$/.test(v) ? clean(v.slice(1, -1)) : undefined;
  if (isObj(v) && typeof v["$ref"] === "string" && Object.keys(v).length === 1) return clean(v["$ref"].replace(/^#\/?/, "").split("/").map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~")).join("."));
  return undefined;
};
/** Every alias anywhere in a value. */
const aliasesIn = (v: unknown, out: string[] = []): string[] => {
  const a = aliasOf(v);
  if (a !== undefined) out.push(a);
  else if (Array.isArray(v)) for (const x of v) aliasesIn(x, out);
  else if (isObj(v)) for (const x of Object.values(v)) aliasesIn(x, out);
  return out;
};
/** The places in a value that hold a literal colour (`color: "#000000"` inside a shadow layer or a gradient stop). */
const colourFields = (v: unknown, at: (string | number)[] = [], out: (string | number)[][] = []): (string | number)[][] => {
  if (Array.isArray(v)) v.forEach((x, i) => colourFields(x, [...at, i], out));
  else if (isObj(v)) for (const [k, y] of Object.entries(v)) {
    if (k === "color" && typeof y === "string") out.push([...at, k]);
    else colourFields(y, [...at, k], out);
  }
  return out;
};
const getAt = (v: unknown, at: (string | number)[]): unknown => at.reduce<unknown>((o, k) => (o as Record<string | number, unknown> | undefined)?.[k], v);
const setAt = (v: unknown, at: (string | number)[], x: unknown): void => {
  const parent = getAt(v, at.slice(0, -1)) as Record<string | number, unknown>;
  parent[at[at.length - 1]!] = x;
};

interface Placed {
  tok: Tok;
  address: string;
  row?: Row;
  composite?: string;
  own?: boolean;
  /** Set when the written name differs from the producer's (normalised, or a reserved name made safe). */
  name?: string;
}
interface Mod {
  mode: string;
  contexts: { name: string; key: string; docs: Json[] }[];
  def: string;
  /** The brand set of a plain export (the modifier `brand`, its `default` context the base values): its other contexts are brands, not a mode. */
  brands?: true;
}
type Plan = { kind: "set"; docs: Json[] } | { kind: "mod"; mod: Mod };

/**
 * Imports the tokens of `src` as a raw theme (see the file's head). Messages (all grouped, the paths listed): `import.unplaced`, `import.alias-unplaced`,
 * `import.alias-cycle`, `import.type-conflict`, `import.value-unread`, `import.group-mapping`, `import.tokens-studio`, `import.tokens-studio-sets`, `import.legacy-format`,
 * `import.composite-modes`, `import.resolver-skipped`, `import.font-var`, `import.field-unknown`, `import.group-unplaced` (warnings); `import.renamed`, `import.token-children`, `import.prefix-dropped`, `import.prefix-kept`, `import.legacy-values`,
 * `import.opacity-percent`, `import.line-height-px`, `import.colour-lifted`, `import.context-only`, `import.summary` (notes); `import.no-tokens` (error: nothing is written,
 * when nothing was read).
 */
export function importTokens(src: TokenSource, groupMapping: GroupMapping | undefined, messages: Message[]): Json {
  const g = grouper(messages as never);
  const warn = (code: string, subject: string, fix: string, item: string): void => g.add(code, "warning", subject, fix, item);
  const note = (code: string, subject: string, fix: string, item: string): void => g.add(code, "note", subject, fix, item);

  // ---- the resolver: a plan of sets and modifiers, in order
  const steps: Step[] = src.single !== undefined ? [{ kind: "set", name: "tokens", docs: [src.single] }] : readResolver(src.resolver ?? {}, { file: src.file, skipped: (subject, item, fix) => warn("import.resolver-skipped", subject, fix, item) });
  const modes: Json = {};
  const modeNames: Json = {}; // written mode name (and values) to the producer's, where they differ
  const plan: Plan[] = [];
  const mods: Mod[] = [];
  const docs: Json[] = [];
  for (const s of steps) {
    docs.push(...(s.kind === "set" ? s.docs : s.contexts.flatMap((c) => c.docs)));
    if (s.kind === "set") {
      plan.push({ kind: "set", docs: s.docs });
      continue;
    }
    const names = s.contexts.map((c) => c.name);
    if (names.length === 0) continue;
    const onOff = names.every((n) => n === "true" || n === "false");
    const def = s.default ?? (onOff && names.includes("false") ? "false" : names[0]!);
    const flipped = onOff && def === "true" && names.includes("false"); // an on/off mode that is on by default: values on, off
    // a name the grammar reserves gets a trailing `_`, and so does the later of two names that end up alike, as a token's does
    const free = (x: string, taken: (y: string) => boolean): string => (taken(x) ? free(`${x}_`, taken) : x);
    const keys = new Map<string, string>();
    for (const n of names) {
      const used = new Set(keys.values());
      keys.set(n, flipped ? (n === "true" ? "on" : "off") : free(kebab(n), (y) => used.has(y) || (!onOff && RESERVED_MODE_VALUES.includes(y))));
    }
    const ctxKey = (n: string): string => keys.get(n)!;
    // `brand` is the generated brand mode's name, `group` the mark of a group, `nesting` a retired key; `theme` is light and dark, never on/off
    const mode = free(kebab(s.name), (y) => mods.some((m) => m.mode === y) || RESERVED_MODE_NAMES.includes(y) || (y === "theme" && onOff));
    // a plain export of a theme with brands writes them as the modifier `brand`, its `default` context holding no values: the base is the default, each other context a brand
    const brands = s.name === "brand" && names.includes("default") && def === "default";
    const mod: Mod = { mode, contexts: s.contexts.map((c) => ({ name: c.name, key: ctxKey(c.name), docs: c.docs })), def, ...(brands && { brands: true as const }) };
    plan.push({ kind: "mod", mod });
    if (names.length < 2) continue; // one context is no mode: it folds into the base
    mods.push(mod);
    const renamedItem = (item: string): void => note("import.renamed", RENAMED, "rename the modifier or the context in the source to choose its name", item);
    if (brands) {
      // no mode: the brands are written under `brands`
      for (const n of names) if (n !== def && ctxKey(n) !== n) renamedItem(`brand ${n} → ${ctxKey(n)}`);
      continue;
    }
    modes[mode] = onOff && !flipped ? { values: [true] } : { values: flipped ? ["on", "off"] : names.map(ctxKey), ...(s.default !== undefined && { default: ctxKey(s.default) }) };
    // the theme mode needs a colour scheme for every value that is not `light` or `dark` by name: guessed from the name, and said
    const unknownScheme = mode === "theme" && !onOff ? names.map(ctxKey).filter((v) => v !== "light" && v !== "dark") : [];
    if (unknownScheme.length > 0) {
      (modes[mode] as Json)["scheme"] = Object.fromEntries(unknownScheme.map((v) => [v, /dark|night/i.test(v) ? "dark" : "light"]));
      for (const v of unknownScheme) note("import.scheme-guessed", "the theme mode needs a colour scheme (`light` or `dark`) for each value, and the importer guessed it from the name", `write modes.theme.scheme.${v} in the raw theme to choose it`, `${v} → ${(modes[mode] as Json)["scheme"] ? ((modes[mode] as Json)["scheme"] as Json)[v] : ""}`);
    }
    const renamedValues = names.filter((n) => ctxKey(n) !== n && !onOff);
    if (mode !== s.name || renamedValues.length > 0) {
      modeNames[mode] = { name: s.name, ...(renamedValues.length > 0 && { values: Object.fromEntries(renamedValues.map((n) => [ctxKey(n), n])) }) };
      if (mode !== s.name) renamedItem(`mode ${s.name} → ${mode}`);
      for (const n of renamedValues) renamedItem(`mode ${mode} value ${n} → ${ctxKey(n)}`);
    }
  }
  const cache = new Map<Json, Tok[]>();
  const tokensOf = (d: Json): Tok[] => cache.get(d) ?? (cache.set(d, collect(d)), cache.get(d)!);
  // `$extends` and `$ref` are followed on a selection's documents as one tree (refs.ts); a file with neither is read as it is
  const refs = docs.some(hasReferences) ? references((item) => warn("import.group-unplaced", "a group takes its tokens from another group that cannot be followed: the tokens it would inherit are missing from the raw theme", "name a group that is there, with `$extends: \"{a.group}\"`, and break a circle; then import again", item)) : undefined;
  const docsIn = (sel: Map<Mod, string>): Json[] => plan.flatMap((p) => (p.kind === "set" ? p.docs : (p.mod.contexts.find((c) => c.name === (sel.get(p.mod) ?? p.mod.def))?.docs ?? [])));
  // a token that is the same object at the same path is the same token, whichever selection it is read in
  const known = new Map<Json, Map<string, Tok>>();
  const same1 = (t: Tok): Tok => {
    const at = known.get(t.token) ?? known.set(t.token, new Map()).get(t.token)!;
    const key = `${t.path}\u0000${t.type ?? ""}`;
    return at.get(key) ?? (at.set(key, t), t);
  };
  /** Every token, as the selection of contexts `sel` resolves it (the default for a modifier it does not name). */
  const resolve = (sel: Map<Mod, string>): Map<string, Tok> => {
    const out = new Map<string, Tok>();
    if (refs !== undefined) for (const t of collect(refs.expand(docsIn(sel)))) out.set(t.path, same1(t));
    else for (const d of docsIn(sel)) for (const t of tokensOf(d)) out.set(t.path, t);
    return out;
  };
  const base = resolve(new Map());
  const pending: { mode: string; ctx: string; tok: Tok }[] = [];
  // the groups' own properties, as the default selection resolves the documents
  const groups = new Map<string, Json>();
  for (const d of refs === undefined ? docsIn(new Map()) : [refs.expand(docsIn(new Map()))]) collectGroups(d, groups);
  for (const mod of mods)
    for (const c of mod.contexts) {
      if (c.name === mod.def) continue;
      for (const [path, tok] of resolve(new Map([[mod, c.name]]))) {
        const b = base.get(path);
        if (b === undefined) {
          base.set(path, tok); // a token only a non-default context has: it is the base, and the default has none
          note("import.context-only", "a token exists only in a mode that is not the default, so it is the base (the default context has none)", "add it to the default context or a set to say what the default is", `${path} (${mod.mode}=${c.key})`);
        } else if (b !== tok) pending.push({ mode: mod.mode, ctx: c.key, tok });
      }
    }
  // two modes that both have a cell for a token need the combination written (the model errors on `theme=dark + brand=b` otherwise): resolved with both selected
  const combos: { a: string; actx: string; b: string; bctx: string; tok: Tok }[] = [];
  {
    const has2 = new Set(pending.map((c) => `${c.tok.path}|${c.mode}|${c.ctx}`));
    const cellAt = (path: string, mode: string, ctx: string): boolean => has2.has(`${path}|${mode}|${ctx}`);
    const modal = mods.filter((m) => m.brands === undefined); // a brand holds values only: no combination with a mode
    for (let i = 0; i < modal.length; i++)
      for (let j = i + 1; j < modal.length; j++)
        for (const ca of modal[i]!.contexts.filter((c) => c.name !== modal[i]!.def))
          for (const cb of modal[j]!.contexts.filter((c) => c.name !== modal[j]!.def))
            for (const [path, tok] of resolve(new Map([[modal[i]!, ca.name], [modal[j]!, cb.name]])))
              if (cellAt(path, modal[i]!.mode, ca.key) && cellAt(path, modal[j]!.mode, cb.key)) combos.push({ a: modal[i]!.mode, actx: ca.key, b: modal[j]!.mode, bctx: cb.key, tok });
  }
  const legacy = docs.flatMap((d) => legacyPaths(d));
  for (const p of legacy) warn("import.legacy-format", "tokens written `{ value, type }` (Style Dictionary's own format, an older DTCG draft, Tokens Studio's) are not read", "write `$value` and `$type` (Tokens Studio: preprocess with @tokens-studio/sd-transforms; Style Dictionary 4 reads both), then import again", p);
  if (base.size === 0) {
    g.flush();
    messages.push({ code: "import.no-tokens", level: "error", path: "", problem: `no token with a \`$value\` was found in ${docs.length} file${docs.length === 1 ? "" : "s"}${legacy.length > 0 ? " (see import.legacy-format)" : ""}`, fix: "pass the DTCG token files (and the resolver that names them): a token is an object with `$value` and `$type`" });
    return {};
  }
  for (const t of base.values()) if (t.parent) note("import.token-children", "a token has tokens under it, which DTCG 2025.10 does not allow: they are read beside it, and it is its group's own value (`$root`)", "nothing to do; for other tools to read them, write the parent's value as a `$root` token of a group", t.path);
  // a Tokens Studio single-file export: its sets are top-level keys, so the aliases (which name no set) cannot resolve
  const studioSets = src.single !== undefined && ("$themes" in src.single || "$metadata" in src.single);
  if (studioSets) warn("import.tokens-studio-sets", "this is a Tokens Studio single-file export: its sets (`global`, `light`…) are top-level keys, not token groups, so aliases that name no set cannot resolve", "export one file per set and name them in a resolver, or preprocess with @tokens-studio/sd-transforms", "tokens.json");
  // the `$type`s the files give each path: two that no one slot takes are two tokens under one name
  const typesAt = new Map<string, Set<string>>();
  for (const d of docs) for (const t of tokensOf(d)) if (t.type !== undefined) (typesAt.get(t.path) ?? typesAt.set(t.path, new Set()).get(t.path)!).add(t.type);
  const twoTypes = (types: readonly string[]): string => `it is ${types.map((x) => `\`${x}\``).join(" in one file and ")} in another`;
  const conflict = (path: string, types: readonly string[]): void => warn("import.type-conflict", "a token has one `$type` in one file and another in another: the later one counts, and a mode's value of the other type is left out", "give the token one `$type` in every file, or give the two names of their own", `${path} (${types.join(", ")})`);
  // a token with no `$type` takes its alias target's, through the chain
  for (const t of base.values()) {
    for (let at: Tok | undefined = t, hops = 0; t.type === undefined && at !== undefined && hops < 50; hops++) {
      const a = aliasOf(at.token["$value"]);
      at = a === undefined ? undefined : base.get(a);
      if (at !== undefined && at.type !== undefined) t.type = at.type;
    }
  }

  // a group's `$deprecated` holds for every token under it that says nothing itself (DTCG 2025.10, format, groups: "This extends to all child tokens within
  // the group unless explicitly overridden"); the nearest group that says something wins
  for (const t of base.values()) {
    if (t.token["$deprecated"] !== undefined) continue;
    const segs = t.path.split(".");
    for (let i = segs.length - (t.root ? 0 : 1); i >= 0; i--) {
      const d = groups.get(segs.slice(0, i).join("."))?.["$deprecated"];
      if (d === undefined) continue;
      if (d !== false) t.token = { ...t.token, $deprecated: d };
      break;
    }
  }

  // ---- groupMapping
  const mapping: [string[], string][] = [];
  for (const [prefix, slot] of Object.entries(groupMapping ?? {})) {
    if (rowOf(slot) === undefined && !(slot.endsWith(".mixins") && ROWS.some((r) => domainOf(r.path) === domainOf(slot)))) {
      warn("import.group-mapping", "`groupMapping` names a slot the slots table does not have (it places a path prefix in a slot; the entry is ignored)", `use one of ${ROWS.map((r) => r.path).join(", ")}, or <domain>.mixins for a composite`, `${prefix} → ${slot}`);
      continue;
    }
    mapping.push([prefix.split(".").map(hintForm), slot]);
  }

  // ---- alias cycles
  const cyclic = new Set<string>();
  {
    const state = new Map<string, 1 | 2>();
    const stack: string[] = [];
    const visit = (p: string): void => {
      state.set(p, 1);
      stack.push(p);
      for (const a of aliasesIn(base.get(p)!.token["$value"])) {
        if (!base.has(a)) continue;
        if (state.get(a) === 1) for (const x of stack.slice(stack.indexOf(a))) cyclic.add(x);
        else if (state.get(a) === undefined) visit(a);
      }
      stack.pop();
      state.set(p, 2);
    };
    for (const p of base.keys()) if (state.get(p) === undefined) visit(p);
  }

  // ---- placement: each token an address in the raw theme, or unplaced
  const placed = new Map<string, Placed>();
  const unplaced = new Map<string, { why: string; code?: string }>();
  const claimed = new Map<string, { root: boolean; path: string }>();
  const clashOf = (address: string, root: boolean): string | undefined => {
    for (const [a, c] of claimed) if (a === address || (address.startsWith(`${a}.`) && !c.root) || (a.startsWith(`${address}.`) && !root)) return c.path;
    return undefined;
  };
  // the names already printed: the modes' toggles, then each token's and mixin's; a second one of a name gets a trailing `_` (core's `name.clash`)
  const printed = new Map<string, string>();
  for (const m of mods) if (m.brands === undefined) for (const v of (modes[m.mode] as { values: unknown[] }).values) for (const value of v === true ? ["on", "off"] : [v]) printed.set(`${m.mode}-${value}`.replace(/_/g, "-"), "");
  const written1 = (path: string): string => path.split(".").map(kebab).join(".");
  /** Takes `address`, or `address_` when it prints as another name does; with `last`, also when another token holds it (nothing else is left to try). */
  const claim = (address: string, root: boolean, path: string, composite = false, last = false): { clash: string } | { at: string } => {
    const clash = clashOf(address, root);
    // two names the name rule writes alike (`Text Color`, `textColor`) are two tokens: the later one takes a `_`
    const taken = claimed.get(address);
    if (clash !== undefined && !(taken !== undefined && taken.path !== path && (last || written1(taken.path) === written1(path)))) return { clash };
    let at = address;
    while (printed.has(printedKey(at, composite)) || clashOf(at, root) !== undefined) at = `${at}_`;
    claimed.set(at, { root, path });
    printed.set(printedKey(at, composite), at);
    return { at };
  };
  const release = (address: string, composite = false): void => {
    claimed.delete(address);
    if (printed.get(printedKey(address, composite)) === address) printed.delete(printedKey(address, composite));
  };
  /** A colour token renamed by the rule above takes its group's other members with it: the old address to the new one and the DTCG group. */
  const stems = new Map<string, { to: string; group: string }[]>();
  const moved = (address: string, path: string): string => {
    const at = address.lastIndexOf(".");
    const stem = stems.get(address.slice(0, at))?.find((x) => path.startsWith(`${x.group}.`));
    return stem === undefined ? address : `${stem.to}${address.slice(at)}`;
  };
  /** The names a member path is written as under a slot: a slot holds tokens one level deep (a colour: a token and its children); `.base` and `$root` are a colour's own value. */
  const namesOf = (slot: Row, member: string[], root: boolean): { named: string[]; own: boolean } => {
    if (slot.kind !== "colour") return { named: [safe(member.map(kebab).join("-"))], own: false };
    let kept = member.map(kebab);
    let own = false;
    if (root || (kept.length > 1 && kept[kept.length - 1] === "base")) {
      own = true; // `color.brand.primary.base`, and a `$root`, are the colour's own value
      if (!root) kept = kept.slice(0, -1);
    }
    const named = own || kept.length === 1 ? [safe(kept.join("-"))] : [safe(kept.slice(0, -1).join("-")), safe(kept[kept.length - 1]!, true)];
    return { named, own };
  };
  for (const t of base.values()) {
    const segs = t.path.split(".");
    const types = [...(typesAt.get(t.path) ?? [])];
    const no = (why: string, code?: string): void => {
      if (types.length > 1) conflict(t.path, types);
      unplaced.set(t.path, { why: types.length > 1 ? `${why}; ${twoTypes(types)}` : why, ...(code !== undefined && { code }) });
    };
    const leadsNowhere = refs?.broken.get(t.token);
    if (leadsNowhere !== undefined) {
      no(leadsNowhere);
      continue;
    }
    if (cyclic.has(t.path)) {
      no("it is part of an alias cycle", "import.alias-cycle");
      continue;
    }
    if (t.type === undefined) {
      no("it has no $type, and no alias gives one");
      continue;
    }
    if (TOKENS_STUDIO_TYPES.has(t.type)) {
      no(`its $type \`${t.type}\` is a Tokens Studio type`, "import.tokens-studio");
      continue;
    }
    const m = mapped(segs, mapping);
    if (has(COMPOSITE_KIND, t.type)) {
      const domain = domainOf(ROWS.find((r) => r.kind === COMPOSITE_KIND[t.type!])!.path);
      let rest: string[];
      if (m !== undefined) {
        if (domainOf(m.slot) !== domain) {
          no(`\`groupMapping\` sends it to \`${m.slot}\`, a slot of another domain than the ${t.type}'s (\`${domain}\`)`);
          continue;
        }
        rest = m.at < segs.length ? segs.slice(m.at) : segs.slice(-1);
      } else {
        const lead = new Set([t.type, `${t.type}s`, domain, ...COMPOSITE_WORDS]);
        rest = segs.length > 1 && lead.has(hintForm(segs[0]!)) ? segs.slice(1) : segs;
      }
      const names = rest.map(kebab);
      const address = `${domain}.mixins.${names.join(".")}`;
      const r = claim(address, false, t.path, true, true);
      if ("clash" in r) no(`it would share \`${address}\` with \`${r.clash}\``);
      else placed.set(t.path, { tok: t, address: r.at, composite: t.type, ...((names.join(".") !== rest.join(".") || r.at !== address) && { name: rest.join(".") }) });
      continue;
    }
    let slot: Row;
    let prefix: string[] = [];
    let member: string[];
    let seed = false; // an unmapped `$root` whose group is the slot itself (`layout.spacing`): the slot's own token, its `base`, with the steps beside it (R-25); a mapped group is named as in 0.2.1
    let old: { member: string[]; prefix: string[] } | undefined; // the name the group had without the seed rule, when the seed's address is already taken
    let fallback = false; // the slot's own value was taken, so the token is named instead, and that is said
    const exact = m === undefined ? slotPrefix(t.type, segs) : undefined;
    if (exact !== undefined) {
      // the path starts with the slot's own (`layout.gutters`): that slot, whatever other hints say, and the path itself is the slot's own token
      slot = exact.slot;
      member = segs.slice(exact.length);
      seed = member.length === 0;
    } else if (m !== undefined) {
      const row = rowOf(m.slot);
      if (row === undefined) {
        no(`\`groupMapping\` sends it to \`${m.slot}\`, which holds composites only`);
        continue;
      }
      if (!fits(row, t.type)) {
        no(`\`groupMapping\` sends it to \`${m.slot}\`, which takes ${typesOf(row.kind).join(" or ") || row.kind} tokens, not $type ${t.type}`);
        continue;
      }
      slot = row;
      member = m.at < segs.length ? segs.slice(m.at) : segs.slice(-1);
    } else {
      const p = place(t.type, segs);
      if ("why" in p) {
        no(p.why);
        continue;
      }
      slot = p.slot;
      prefix = segs.slice(0, p.start);
      member = segs.slice(p.end);
      if (member.length === 0 && t.root && slot.kind !== "colour" && hintForm(segs[segs.length - 1]!) === hintForm(slot.path.split(".").pop()!)) {
        seed = true;
        if (p.start > 0) old = { member: [segs[p.start - 1]!, ...segs.slice(p.start, p.end)], prefix: segs.slice(0, p.start - 1) };
      } // the group is named as the slot is (`layout.spacing`), not a word the slot also answers to (`borders.width` in `layout.sizes`)
      else if (member.length === 0) {
        // the hint is the path's last segment (`control.padding`): the token is named by the segment before it and the hint word (`control-padding`)
        if (p.start === 0) {
          no("its whole path is the hint, so nothing names it");
          continue;
        }
        member = [segs[p.start - 1]!, ...segs.slice(p.start, p.end)];
        prefix = segs.slice(0, p.start - 1);
      }
    }
    // the first address drops the prefix before the hint; when that clashes, the prefix stays in the name
    let { named, own } = seed ? { named: [] as string[], own: true } : namesOf(slot, member, t.root);
    let kept = member;
    let address = moved([slot.path, ...named].join("."), t.path);
    /** Claims `a`; `written` is the address taken, which has a trailing `_` when `a` prints as another name does. */
    let written = address;
    const take = (a: string, isOwn: boolean, last = false): string | undefined => {
      const r = claim(a, isOwn, t.path, false, last);
      if ("clash" in r) return r.clash;
      written = r.at;
      return undefined;
    };
    let clash = take(address, own);
    let keptPrefix = false;
    if (clash !== undefined && seed) {
      // another group named like the slot already holds its own value: this one keeps the name it had before the seed rule (`beta-spacing`), and says so
      seed = false;
      fallback = true;
      ({ member, prefix } = old ?? { member: segs.slice(-2), prefix: segs.slice(0, -2) });
      ({ named, own } = namesOf(slot, member, t.root));
      kept = member;
      address = [slot.path, ...named].join(".");
      clash = take(address, own);
      if (clash === undefined) {
        keptPrefix = true;
        if (segs.length > 1) note("import.prefix-kept", `the prefix \`${segs.slice(0, -1).join(".")}\` stays in the name, because the slot's own value is already taken by another group`, `add a \`groupMapping\` entry for the group to choose its names (${MAPPING})`, `${t.path} → ${address}`);
      }
    }
    if (clash !== undefined && prefix.length > 0 && !seed) {
      const again = namesOf(slot, [...prefix, ...member], t.root);
      const second = [slot.path, ...again.named].join(".");
      if (take(second, again.own) === undefined) {
        ({ named, own } = again);
        kept = [...prefix, ...member];
        address = second;
        clash = undefined;
        keptPrefix = true;
        note("import.prefix-kept", `the prefix \`${prefix.join(".")}\` stays in the name, because dropping it would clash with another token`, `add a \`groupMapping\` entry for the group to choose its names (${MAPPING})`, `${t.path} → ${address}`);
      }
    }
    // two groups that come to one name (`color.blue.50` and `blue.50`, the prefix dropped): the later token takes a `_`
    if (clash !== undefined) clash = take(address, own, true);
    if (clash !== undefined) {
      no(`it would share \`${address}\` with \`${clash}\``);
      continue;
    }
    const renamedByPrint = written !== address;
    if (renamedByPrint && own && slot.kind === "colour") {
      const group = t.root ? t.path : t.path.slice(0, t.path.lastIndexOf("."));
      (stems.get(address) ?? stems.set(address, []).get(address)!).push({ to: written, group });
      for (const c of placed.values()) {
        if (c.composite !== undefined || !c.tok.path.startsWith(`${group}.`) || !c.address.startsWith(`${address}.`)) continue;
        const to = `${written}${c.address.slice(address.length)}`;
        release(c.address);
        claim(to, false, c.tok.path);
        c.address = to;
        c.name ??= c.tok.path;
      }
    }
    address = written;
    if (prefix.length > 0 && m === undefined && !keptPrefix) note("import.prefix-dropped", `the prefix \`${prefix.join(".")}\` before the path hint is dropped`, `add a \`groupMapping\` entry to place the group under another name (${MAPPING})`, t.path);
    const changed = fallback || (!seed && kept.some((s) => kebab(s) !== s)) || named.some((n) => n.endsWith("_") && !kept.some((s) => kebab(s) === n));
    placed.set(t.path, { tok: t, address, row: slot, own, ...((changed || renamedByPrint) && { name: kept.join(".") }) });
  }
  // a `$root` with tokens of its own type beside it is a seed and its steps (a live scale's `ratio` and `px` helpers are numbers, not steps); a plain file does not say whether a scale or ladder made them, so the steps are literals (R-25)
  for (const p of placed.values()) {
    if (!p.tok.root || !p.own) continue;
    const steps = [...placed.values()].filter((c) => c !== p && !c.tok.root && c.tok.type === p.tok.type && c.tok.path.startsWith(`${p.tok.path}.`));
    if (steps.length > 0) note("import.root-steps", "if a scale or ladder made these steps, a plain file does not carry it, so the seed is the group's own value and each step a literal", "with a Refract export, export with `profile: true` to restore the ladder or scale; otherwise write it in the raw theme by hand", `${p.address} (the seed, and ${steps.length} step${steps.length === 1 ? "" : "s"})`);
  }
  const renamed = [...placed.values()].filter((p) => p.name !== undefined).map((p) => `${p.tok.path} → ${p.address}`);
  for (const r of renamed) note("import.renamed", RENAMED, `add a \`groupMapping\` entry for a group to choose where it goes (${MAPPING})`, r);

  // ---- number heuristics, per group: an opacity group written 0 to 100 (its largest is above 1)
  const maxOf = new Map<string, number>();
  const groupKey = (row: Row, path: string): string => `${row.path}|${path.split(".").slice(0, -1).join(".")}`;
  for (const p of placed.values()) {
    const v = p.tok.token["$value"];
    if (p.row?.kind === "opacity" && p.tok.type === "number" && typeof v === "number") maxOf.set(groupKey(p.row, p.tok.path), Math.max(maxOf.get(groupKey(p.row, p.tok.path)) ?? 0, v));
  }

  // ---- values, with aliases pointing at the placed address: a token that cannot be read, or aliases one that cannot, is unplaced
  /** Why a token's value could not be read, by its path: the unplaced block's `why`. */
  const unread = new Map<string, string>();
  const valueOf = (t: Tok, type: string | undefined, where = ""): { value: unknown; extensions?: Record<string, unknown> } | undefined => {
    if (type === undefined) return undefined;
    const written = t.token["$value"];
    const pair = modeObject(written);
    const leadsNowhere = refs?.broken.get(t.token);
    const fail = (reason: string): undefined => {
      unread.set(t.path, `${where}${type}: ${reason}`);
      warn("import.value-unread", where === "" ? "a value could not be read (the token is kept under `unplaced`)" : "a mode's value could not be read (the cell is kept under `unplaced`)", `write the value as a DTCG 2025.10 value, or place the rest by hand; ${WHERE}`, `${t.path} (${where}${type}: ${reason})`);
      return undefined;
    };
    if (leadsNowhere !== undefined) return fail(leadsNowhere);
    if (notJson(written)) return fail("its value holds a number that is no JSON number (`1e400` is read as Infinity)");
    if (pair !== undefined) return fail(`its value is an object of modes (${pair.join(", ")}), which DTCG does not have; write one file per mode and a resolver`);
    const ch = { value: false };
    let val = lenient(type, shortNumbers(written), ch);
    if (ch.value) note("import.legacy-values", "values written as older DTCG drafts do (hex strings, `\"16px\"`, `\"200ms\"`) were read as 2025.10 values", "write colours and dimensions as 2025.10 objects when you can", t.path);
    const inType = has(HOLDS_FAMILY, type) && isObj(val);
    if (type === "fontFamily" || (inType && (val as Json)["fontFamily"] !== undefined)) {
      const f = families(inType ? (val as Json)["fontFamily"] : val);
      for (const v of f.vars) warn("import.font-var", "a font list holds `var()`, which a literal cannot: the entry is read as its fallback, or left out", "name the family itself in the token file", `${t.path} (${v})`);
      if (f.value === undefined) {
        unread.set(t.path, `${where}${type}: its font list has no family beside \`var()\``);
        return undefined;
      }
      val = inType ? { ...(val as Json), fontFamily: f.value } : f.value;
    }
    const v = fromDTCGValue({ $type: type, $value: val, ...(isObj(t.token["$extensions"]) && { $extensions: t.token["$extensions"] as Record<string, unknown> }) });
    if (v.value === undefined) return fail("reason" in v ? why(type, val, v.reason) : "no value");
    const held = literalVar(v.value);
    if (held !== undefined) return fail(`\`${held}\` holds \`var(\`, and a literal prints as written`);
    for (const space of v.converted ?? []) note("import.colour-converted", "colours of a space the raw theme has no syntax for are converted to `oklch()`, without clipping", "nothing to do: a colour outside sRGB is mapped when the theme is built, as any colour is", `${t.path} (${space})`);
    for (const n of v.notes ?? []) note("import.value-adjusted", "a value was changed to one the raw theme takes", "check the value, or write the one you want in the token file or the raw theme", `${t.path} (${n})`);
    const kept = v.extensions?.[PROFILE] as Json | undefined;
    if (kept?.["borderStyle"] !== undefined || kept?.["strokeStyle"] !== undefined) note("import.stroke-dashed", "a stroke style written as an object (`dashArray`, `lineCap`) is `dashed` in the raw theme, which has no form for it; the object is kept with the token", "write the pattern as CSS where it is used, if `dashed` is not close enough", t.path);
    return { value: v.value, ...(v.extensions !== undefined && { extensions: v.extensions }) };
  };
  /** A value with each alias `{ ref: <dtcg path> }` rewritten to the placed address; an alias to an unplaced token or a composite becomes that token's literal. `ok` turns false when one cannot be. */
  const fix = (v: unknown, from: string, trail: string[], ok: { value: boolean }): unknown => {
    if (Array.isArray(v)) return v.map((x) => fix(x, from, trail, ok));
    if (!isObj(v)) return v;
    if (Object.keys(v).length === 1 && typeof v["ref"] === "string") {
      const target = v["ref"].replace(/\.\$(value|root)$/, "");
      const p = placed.get(target);
      if (p !== undefined && p.composite === undefined) return { ref: p.address };
      const tok = base.get(target);
      const report = (why: string, fixText: string): void => {
        if (!studioSets || tok !== undefined) warn("import.alias-unplaced", `a token aliases a token that ${why}`, fixText, `${from} → ${target}`);
      };
      if (tok === undefined || tok.type === undefined || trail.includes(target)) {
        report(tok === undefined ? "is not in the files (the aliasing token or cell is kept under `unplaced`)" : "has no readable value (the aliasing token or cell is kept under `unplaced`)", "add the missing token, or write the value by hand");
        ok.value = false;
        return v;
      }
      const lit = valueOf(tok, readAs(placed.get(target)?.row, tok.type));
      if (lit === undefined) {
        ok.value = false;
        return v;
      }
      report(p !== undefined ? `is placed as the mixin \`${p.address}\`, which a reference cannot name (the token holds its value as a literal)` : "is unplaced (the token holds its value as a literal)", `place the target with a \`groupMapping\` entry so the alias stays a reference (${MAPPING})`);
      return fix(lit.value, from, [...trail, target], ok);
    }
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x, from, trail, ok)]));
  };
  /** A px length a slot reads in another unit (`rem`, `em`) or in none (a line height) keeps its meaning as the text `"16px"`; an opacity group written 0 to 100 is percentages. */
  const unit = (v: unknown, type: string, row: Row | undefined, path: string): unknown => {
    if (typeof v !== "number" || row === undefined) return v;
    if (row.kind === "opacity") {
      if ((maxOf.get(groupKey(row, path)) ?? 0) <= 1) return v;
      note("import.opacity-percent", "the opacities of a group with a value above 1 are read as percentages (Figma writes 0 to 100)", "write opacities as 0 to 1", path);
      return v / 100;
    }
    if (row.kind === "lineHeight" && type === "number" && v > 4) {
      note("import.line-height-px", "a line height above 4 is read as px (Figma writes pixels as numbers)", "write the length as a dimension, or a ratio below 4", path);
      return `${v}px`;
    }
    return v !== 0 && (type === "dimension" || type === "number") && ((row.unit !== undefined && row.unit !== "px") || (row.kind === "lineHeight" && type !== "number")) ? `${v}px` : v;
  };
  /** A composite's members go through the unit rule of the slot of the same name in its domain (`letterSpacing: 2` is `"2px"` where the slot is em). */
  const unitMembers = (value: unknown, composite: string, path: string): unknown => {
    if (!isObj(value) || !isObj(value["css"])) return value;
    const domain = domainOf(ROWS.find((r) => r.kind === COMPOSITE_KIND[composite])!.path);
    const css = Object.fromEntries(Object.entries(value["css"]).map(([k, v]) => [k, typeof v === "number" ? unit(v, k === "lineHeight" ? "number" : "dimension", rowOf(`${domain}.${k}`), `${path}.${k}`) : v]));
    return { ...value, css };
  };

  const entries = new Map<string, { address: string; value: unknown }>();
  const dropped = new Map<string, Json>(); // path -> mode -> context -> the value as written, for cells that cannot be kept
  const cellsOf = new Map<string, { mode: string; ctx: string; tok: Tok }[]>();
  for (const c of pending) (cellsOf.get(c.tok.path) ?? cellsOf.set(c.tok.path, []).get(c.tok.path)!).push(c);
  const combosOf = new Map<string, typeof combos>();
  for (const c of combos) (combosOf.get(c.tok.path) ?? combosOf.set(c.tok.path, []).get(c.tok.path)!).push(c);
  const droppedWhy = new Map<string, string>(); // path -> why its first such cell cannot be kept
  const drop = (path: string, mode: string, ctx: string, tok: Tok, why: string): void => {
    (((dropped.get(path) ?? dropped.set(path, {}).get(path)!)[mode] ??= {}) as Json)[ctx] = tok.token["$value"];
    if (!droppedWhy.has(path)) droppedWhy.set(path, why);
  };
  const extra: [string, unknown][] = [];
  const brandCells: { ctx: string; address: string; value: unknown; path?: string }[] = []; // a brand's value for a token (a brand set of a plain export)

  /** A literal colour inside a shadow or a gradient is a colour token in Refract (a structured field holds a reference): one token per field, with the cells' colours as its modes. */
  const lift = (p: Placed, value: unknown, cells: { mode: string; ctx: string; value: unknown }[]): unknown => {
    if (p.row === undefined || (p.row.kind !== "shadow" && p.row.kind !== "gradient")) return value;
    const seen = new Set<string>();
    const fields = [value, ...cells.map((c) => c.value)].flatMap((v) => colourFields(v)).filter((f) => !seen.has(JSON.stringify(f)) && seen.add(JSON.stringify(f)));
    if (fields.length === 0) return value;
    const colourSlot = ROWS.find((r) => r.kind === "colour")!.path;
    const out = clone(value);
    fields.forEach((f, i) => {
      const stem = kebab(`${p.address.split(".").slice(-2).join("-")}${fields.length > 1 ? `-${i + 1}` : ""}-color`);
      let r = claim(`${colourSlot}.${stem}`, false, p.tok.path);
      for (let n = 2; "clash" in r; n++) r = claim(`${colourSlot}.${stem}-${n}`, false, p.tok.path);
      const address = r.at;
      // the colour token's base is the base value's literal, else the first cell's; its modes are the cells whose literal differs from that
      const own = getAt(value, f);
      const literals = [typeof own === "string" ? own : undefined, ...cells.map((c) => (typeof getAt(c.value, f) === "string" ? (getAt(c.value, f) as string) : undefined))];
      const literal = literals.find((x) => x !== undefined)!;
      const tables: Json = {};
      for (const c of cells) {
        const cv = getAt(c.value, f);
        if (typeof cv === "string") {
          if (cv !== literal) ((tables[c.mode] ??= {}) as Json)[c.ctx] = cv;
          setAt(c.value, f, { ref: address });
        }
      }
      if (typeof own === "string") setAt(out, f, { ref: address });
      extra.push([address, { base: literal, ...(Object.keys(tables).length > 0 && { modes: tables }), $extensions: { [PROFILE]: { source: address, name: p.tok.path } } }]);
      note("import.colour-lifted", "a colour written inside a shadow or a gradient is a colour token in Refract, and is written as one", "name the colour as its own token in the source file to choose where it goes", `${p.tok.path} → ${address}`);
    });
    return out;
  };

  for (let again = true; again; ) {
    again = false;
    entries.clear();
    dropped.clear();
    brandCells.length = 0;
    droppedWhy.clear();
    for (const [a] of extra) release(a);
    extra.length = 0;
    for (const [path, p] of placed) {
      const t = p.tok;
      const ok = { value: true };
      const type = readAs(p.row, t.type!);
      const baseValue = valueOf(t, type);
      if (baseValue === undefined) {
        unplaced.set(path, { why: unread.get(path) ?? "its value could not be read", code: "import.value-unread-kept" });
        placed.delete(path);
        again = true;
        continue;
      }
      const finish = (v: unknown, ty: string): unknown => (p.composite !== undefined ? unitMembers(v, p.composite, path) : unit(v, ty, p.row, path));
      let value = finish(fix(baseValue.value, path, [path], ok), t.type!);
      const cells: { mode: string; ctx: string; value: unknown }[] = [];
      const takes = (type: string): boolean => (p.composite !== undefined ? type === p.composite : fits(p.row!, type));
      const types = [...(typesAt.get(path) ?? [])];
      if (!types.every(takes)) conflict(path, types);
      for (const c of cellsOf.get(path) ?? []) {
        if (c.tok.type !== undefined && !takes(c.tok.type)) {
          drop(path, c.mode, c.ctx, c.tok, twoTypes([t.type!, c.tok.type]));
          continue;
        }
        if (p.composite !== undefined) {
          if (!same(c.tok.token["$value"], t.token["$value"])) {
            drop(path, c.mode, c.ctx, c.tok, "a mixin takes no mode cells");
            warn("import.composite-modes", "a composite has a different value in a mode, and a mixin takes no mode cells (the cell is kept under `unplaced`)", "write the mixin's fields as tokens that have modes, and read them from the mixin", `${path} (${c.mode}=${c.ctx})`);
          }
          continue;
        }
        const cellOk = { value: true };
        const cellType = c.tok.type ?? t.type!;
        const cv0 = valueOf(c.tok, readAs(p.row, cellType), `${c.mode}=${c.ctx}: `);
        const cv = cv0 === undefined ? undefined : unit(fix(cv0.value, path, [path], cellOk), cellType, p.row, path);
        if (cv === undefined || !cellOk.value) {
          drop(path, c.mode, c.ctx, c.tok, cellOk.value ? (unread.get(path) ?? "its value could not be read") : "it aliases a token with no readable value");
          continue;
        }
        cells.push({ mode: c.mode, ctx: c.ctx, value: cv });
      }
      // the cells are compared before a colour is lifted, and a lifted colour takes the cells' colours as its own modes
      const brandMode = new Set(mods.filter((m) => m.brands !== undefined).map((m) => m.mode));
      const differing = cells.filter((c) => !same(c.value, value));
      value = lift(p, value, differing);
      const tables: Json = {};
      for (const c of differing) {
        if (same(c.value, value)) continue;
        if (brandMode.has(c.mode)) brandCells.push({ ctx: c.ctx, address: p.address, value: c.value, path });
        else ((tables[c.mode] ??= {}) as Json)[c.ctx] = c.value;
      }
      for (const c of combosOf.get(path) ?? []) {
        const cellOk = { value: true };
        const cellType = c.tok.type ?? t.type!;
        const cv0 = valueOf(c.tok, readAs(p.row, cellType), `${c.a}=${c.actx}+${c.b}=${c.bctx}: `);
        const cv = cv0 === undefined ? undefined : unit(fix(cv0.value, path, [path], cellOk), cellType, p.row, path);
        const first = (tables[c.a] as Json | undefined)?.[c.actx];
        if (cv === undefined || !cellOk.value || first === undefined || p.composite !== undefined) continue;
        const nested: Json = isObj(first) && "base" in first ? { ...first } : { base: first };
        const inner = (isObj(nested["modes"]) ? nested["modes"] : {}) as Json;
        nested["modes"] = { ...inner, [c.b]: { ...((inner[c.b] as Json | undefined) ?? {}), [c.bctx]: cv } };
        (tables[c.a] as Json)[c.actx] = nested;
      }
      if (!ok.value) {
        unplaced.set(path, { why: "it aliases a token with no readable value" });
        placed.delete(path);
        again = true;
        continue;
      }
      // the entry: `{ base, modes, $description, $extensions }`; its profile is ADR 0002's `{ source: <raw path>, name?: <the producer's path>, ids? }`
      let ext: Json = isObj(t.token["$extensions"]) ? { ...(t.token["$extensions"] as Json) } : {};
      const inProfile = (): Json => (isObj(ext[PROFILE]) ? { ...(ext[PROFILE] as Json) } : {});
      const profile: Json = { source: p.address, ...(t.path !== p.address && { name: t.path }), ...(baseValue.extensions?.[PROFILE] as Json | undefined) };
      const figma = isObj(ext["com.figma"]) ? (ext["com.figma"] as Json)["variableId"] : undefined;
      // what DTCG does not have in a composite is kept with the token, and said
      const fields = [["", t.token] as const, ...(cellsOf.get(path) ?? []).map((c) => [`${c.mode}=${c.ctx}:`, c.tok.token] as const)].flatMap(([cell, token]) => unknownFields(t.type!, token["$value"]).map(([k, x]): [string, unknown] => [`${cell}${k}`, x]));
      if (fields.length > 0) {
        profile["fields"] = Object.fromEntries(fields);
        for (const [k] of fields) warn("import.field-unknown", "a composite has a field DTCG 2025.10 does not give its type: it is not read, and is kept with the token under `$extensions` (`fields`)", "write the field as a token of its own, or add it to the raw theme by hand", `${path} (${t.type}: ${k})`);
      }
      if (typeof figma === "string") profile["ids"] = { ...(isObj(inProfile()["ids"]) ? (inProfile()["ids"] as Json) : {}), figma };
      if (t.token["$deprecated"] !== undefined) profile["deprecated"] = t.token["$deprecated"];
      ext = { ...ext, [PROFILE]: { ...inProfile(), ...profile } };
      const description = typeof t.token["$description"] === "string" ? t.token["$description"] : undefined;
      entries.set(path, {
        address: p.address,
        value: p.composite !== undefined
          ? { ...(value as Json), ...(description !== undefined && { $description: description }), $extensions: ext }
          : { base: value, ...(Object.keys(tables).length > 0 && { modes: tables }), ...(description !== undefined && { $description: description }), $extensions: ext },
      });
    }
  }

  // ---- write: the modes, the placed tokens in the files' order, then the unplaced block (each as written, with its mode cells)
  const raw: Json = {};
  if (Object.keys(modes).length > 0) raw["modes"] = modes;
  for (const path of base.keys()) {
    const e = entries.get(path);
    if (e === undefined || e.address.split(".").some((k) => BAD_KEYS.has(k))) continue;
    put(raw, e.address, e.value);
  }
  for (const [address, value] of extra) put(raw, address, value);
  // the brand set of a plain export: every non-default context is a brand, in the resolver's order (empty when it changes nothing the export carries); a colour lifted out of a shadow takes its brand values the same way
  const brandMods = mods.filter((m) => m.brands !== undefined);
  if (brandMods.length > 0) {
    const modeOf = new Set(brandMods.map((m) => m.mode));
    for (const [address, value] of extra) {
      const table = isObj(value) && isObj(value["modes"]) ? (value["modes"] as Json) : undefined;
      if (table === undefined) continue;
      for (const m of modeOf) for (const [ctx, v] of Object.entries((table[m] ?? {}) as Json)) brandCells.push({ ctx, address, value: v });
      for (const m of modeOf) delete table[m];
      if (Object.keys(table).length === 0) delete (value as Json)["modes"];
    }
    const brands: Json = {};
    const all: string[] = [];
    for (const m of brandMods) for (const c of m.contexts) if (c.name !== m.def) { brands[c.key] = {}; all.push(c.key); }
    for (const c of brandCells) put((brands[c.ctx] ??= {}) as Json, c.address, c.value);
    const empty = all.filter((k) => Object.keys(brands[k] as Json).length === 0);
    for (const k of empty) delete brands[k]; // the model refuses an empty brand
    if (Object.keys(brands).length > 0) raw["brands"] = brands;
    note("import.brands", "the modifier `brand` of a plain export is the brand set: its `default` context is the base values and each other context is a brand, written under `brands` with the values it changes", empty.length > 0 ? `${empty.join(", ")} change${empty.length === 1 ? "s" : ""} no value the export carries (a brand's dark value of a pair is not in the files), so ${empty.length === 1 ? "it is" : "they are"} not written: add the brand's values in the raw theme` : "nothing to do", `brands read: ${Object.keys(brands).join(", ") || "none"}${empty.length > 0 ? `; left out, no values: ${empty.join(", ")}` : ""}`);
    const modal = new Set<string>();
    for (const c of brandCells) if (c.path !== undefined && (cellsOf.get(c.path) ?? []).some((x) => !modeOf.has(x.mode))) modal.add(`${c.path} (brand ${c.ctx})`);
    for (const item of modal) note("import.brand-modes", "a brand sets a token that also has a value in a mode, and a plain export has no brand value for that mode (the brand's own dark value of a pair is not in the files)", "write the brand's value for the mode in the raw theme", item);
  }
  // a group's `$description` is the raw theme's group's where the group's tokens are alone under one name of their own; anything else is kept and said
  const groupsKept: Json = {};
  for (const [path, props] of groups) {
    const description = typeof props["$description"] === "string" ? props["$description"] : undefined;
    let at: string | undefined;
    if (description !== undefined) {
      const under = (q: string): boolean => path === "" || q === path || q.startsWith(`${path}.`);
      const mine = [...entries].filter(([q]) => under(q));
      if (path === "") at = "";
      else if (mine.length > 0) {
        const parts = mine.map(([q, e]) => (q === path ? e.address.split(".") : e.address.split(".").slice(0, -1)));
        let n = 0;
        while (n < parts[0]!.length && parts.every((p) => p[n] === parts[0]![n])) n++;
        const name = path.split(".").pop()!;
        // from the deepest common group up, the first that is named as the DTCG group is and holds nothing else
        for (; n > 0 && at === undefined; n--) {
          const r = parts[0]!.slice(0, n).join(".");
          const named = parts[0]![n - 1] === kebab(name) || rowOf(r)?.hints.includes(hintForm(name)) === true;
          if (named && !parts[0]!.slice(0, n).includes("mixins") && [...entries].every(([q, e]) => under(q) || !(e.address === r || e.address.startsWith(`${r}.`)))) at = r;
        }
        // a `$root`'s own entry keeps its own description
        if (at !== undefined && mine.some(([, e]) => e.address === at && (e.value as Json)["$description"] !== undefined)) at = undefined;
      }
      if (at !== undefined) put(raw, at === "" ? "$description" : `${at}.$description`, description);
    }
    const rest = Object.fromEntries(Object.entries(props).filter(([k]) => k !== "$deprecated" && !(k === "$description" && at !== undefined)));
    if (Object.keys(rest).length === 0) continue;
    // an `$extends` that could not be followed is kept here, and was said above. So is the `$extensions` of a whole file, which is the tool's own note (Figma: the mode's name), not the theme's
    setOwn(groupsKept, blockKey(path), rest);
    for (const k of Object.keys(rest).filter((x) => x !== "$extends" && x !== "$ref" && !(x === "$extensions" && path === ""))) warn("import.group-unplaced", "a group has a property the raw theme has no place for (it is kept under `$extensions`, `groups`)", "write it on the raw theme's group or token by hand", `${path || "(root)"} (${k})`);
  }
  const kept: Json = {};
  for (const [path, u] of unplaced) {
    const t = base.get(path)!;
    const cells: Json = {};
    for (const c of cellsOf.get(path) ?? []) ((cells[c.mode] ??= {}) as Json)[c.ctx] = c.tok.token["$value"];
    const file = refs?.written.get(t.token) ?? t.token;
    const written = t.parent ? alone(file) : file;
    setOwn(kept, blockKey(path), { why: u.why, token: { ...written, ...(t.type !== undefined && file["$type"] === undefined && { $type: t.type }) }, ...(Object.keys(cells).length > 0 && { modes: cells }) });
    if (u.code === "import.tokens-studio") warn("import.tokens-studio", "tokens use Tokens Studio's own `$type`s, which are not DTCG types, and are kept under `unplaced`", `convert the file with @tokens-studio/sd-transforms, or write DTCG types (\`dimension\`, \`color\`, \`shadow\`, \`number\`…), then import again; ${WHERE}`, path);
    else if (u.code === "import.alias-cycle") warn("import.alias-cycle", "tokens alias each other in a cycle, and are kept under `unplaced`", `break the cycle: one of them takes a value of its own; ${WHERE}`, path);
    else if (u.code === "import.value-unread-kept") continue; // already reported by `import.value-unread`
    else {
      const prefix = path.split(".").slice(0, -1).join(".") || path;
      warn("import.unplaced", "tokens are not placed in a slot, and are kept under `unplaced` (with the reason)", `add \`groupMapping: { "${prefix}": "<slot path>" }\` (${MAPPING}), which places every token under that prefix in the slot (a slot of the slots table, for example \`layout.sizes\`); ${WHERE}`, `${path} (${u.why})`);
    }
  }
  // a placed token's cells that cannot be kept: `unplaced[path] = { modes }`, the one shape (`token` is there only when the token itself is unplaced)
  for (const [path, cells] of dropped) {
    const own = (Object.prototype.hasOwnProperty.call(kept, blockKey(path)) ? kept[blockKey(path)] : {}) as Json;
    setOwn(kept, blockKey(path), { why: droppedWhy.get(path), ...own, modes: { ...((own["modes"] as Json | undefined) ?? {}), ...cells } });
  }
  const profileRoot: Json = {};
  if (Object.keys(kept).length > 0) profileRoot["unplaced"] = kept;
  if (Object.keys(groupsKept).length > 0) profileRoot["groups"] = groupsKept;
  if (Object.keys(modeNames).length > 0) profileRoot["modeNames"] = modeNames;
  if (Object.keys(profileRoot).length > 0) raw["$extensions"] = { [PROFILE]: profileRoot };
  // a raw theme is JSON data: what a file wrote as `1e400` is kept as text, under `unplaced` or in an `$extensions`
  const asText: string[] = [];
  const finite = (v: unknown, at: string): void => {
    if (v === null || typeof v !== "object") return;
    for (const [k, x] of Object.entries(v)) {
      const here = at === "" ? k : `${at}.${k}`;
      if (typeof x === "number" && !Number.isFinite(x)) {
        (v as Json)[k] = String(x);
        asText.push(here);
      } else finite(x, here);
    }
  };
  finite(raw, "");
  for (const p of asText.filter((x) => !x.startsWith(`$extensions.${PROFILE}.`))) note("import.value-adjusted", "a value was changed to one the raw theme takes", "check the value, or write the one you want in the token file or the raw theme", `${p} (no JSON number, kept as text)`);
  g.flush();
  const ours = fromRefract(src.resolver) || docs.some(fromRefract);
  messages.push({ code: "import.summary", level: "note", path: "", problem: `placed ${entries.size}, unplaced ${unplaced.size}, renamed ${renamed.length} of ${base.size} tokens`, fix: `nothing to do unless a count is not what you expected${ours ? "; this file was written by Refract's dtcg adapter: it imports back to the same raw theme only through its resolver, when the instance set `profile: true`" : ""}` });
  return raw;
}
