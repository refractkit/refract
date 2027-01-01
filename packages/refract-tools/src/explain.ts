// `refract explain` (step 196, M1.T8.S7; ADR 0011 decision 9 "Every printed value can be explained back to its source", decision 8's `./node` paragraph, Q1090, Q1094-Q1096). It takes a printed name (a CSS variable, a class, or a selector), finds
// the model entries it came from and answers from the model through the part queries (`./query`: `entries`, `resolve`, `tokenCells`, `valueAt`, `dependents`), never from printed output. The project is loaded through core's `./node`
// (`loadProject({ manifest: true }): the loader and in-memory build `refract check` runs, nothing written, no adapter loaded).
//
// Decided here (step 196 and its review):
//  - Names -> model. The printed names come from the manifest the build makes in memory: variable per token (`tokens.<path>.variable`), class per part (`components.<c>.parts.<p>.className` and `anchor`, split on spaces so an atom class under
//    `atomic` maps to every part that uses it), attribute per axis and per mode, and every non-token variable (`variables`: generated `--_...`, component-local, private `--df-_pad-size-1`; Q1096), each with its owner. No naming is copied from
//    an adapter. Only the mode toggles `--<prefix>-<mode>-<value>` are spelled here, by core's `toggleName` on `./adapter`.
//  - Inputs. `--variable <name>` (with or without `--`, with or without the prefix), `--class <name>` or a class list (`--class "df-button df-card"`: each class answers), or one selector as the argument (a bare name such as `df-button` is a class
//    list; a selector list splits on top-level commas, one answer each). A selector is parsed into the part (the class of its last compound), the axes and the modes (the attributes the manifest names), the states (the state vocabulary's own
//    printed forms: `:hover`, `[aria-pressed="true"]`, a `:where()` or `:is()` list of a state's forms, `:not(...)` of the disabled forms, which the printer adds to hover and active), aria attributes, and the parts before it
//    (ancestors, with their states; `+` and `~` are siblings, not ancestry, and listed as ignored). An island's attribute (`[data-df-brand="blue"]`) answers from the island's model (Q1094). Everything else is listed as "ignored: ...",
//    never guessed. `--mode theme=dark` (repeatable), `--state hover` (repeatable) add to the context; one the theme does not have is listed as ignored. A name that matches nothing: exit 2 with the nearest names (edit distance) and the theme.
//  - Answers. A variable: its value at the defaults, one line per mode cell where it differs (`[theme=dark]  #16181d  from colors.surface.modes.theme.dark`, `via` the aliases followed to the entry that holds the value), the islands that override
//    it (`[island blue]  ...`), then "read by": the parts whose entries read it, aliases followed to the end (`via` the chain), and the tokens that read it; "nothing" when none does. With `--mode`, the one cell where the given modes hold and every other
//    mode the token varies by is at its default, said in the line (`in theme=dark, others at defaults`). A generated, component-local or private variable names its owner and mode table; a mode toggle its mode and the tokens that vary by it.
//    A class or selector: the part, the context (ancestors with their states: `in button.root[hover]`) and each winning declaration (`resolve`, its token from `resolve` Q1095) grouped by band, the non-base bands first, as
//    `property  value  from <source>`; properties print as CSS names (`background-color`; `property` and `css` in JSON); `--property <name>` filters.
//  - `--json` is the one envelope (`./envelope.ts`, core's shape: `{ refract, command: "explain", ok, counts, messages, findings, result }`); `result` is `{ themes: [{ theme, built, island? }], answers: [...], nearest? }`; `messages` is every message the project load gave (Q1396-Q1397). Exit 0 when something is answered, also a class list with names that match nothing
//    (a `warning` each, `fix` naming the nearest, `result.nearest` the list); 1 when any theme or the project has an error (`result` kept), so `ok: true` never sits beside an error; a name that matches nothing at all is a usage error (exit 2, no `result`, nearest in the `fix`). An answer: `{ theme, island?, target: { kind, text,
//    matched: [{ kind: "token"|"part"|"mode"|"component"|"private", ... }] }, context, value?, from?, cells?, islands?, readers?, part?, declarations?, generated?, tokens?, ignored? }`; every `when` is an object.
//  - Exit 0 when something is answered (a class list that names some classes the theme does not have answers the rest); 2 for a usage error, a name that matches nothing at all, or a project that cannot start; 1 when a theme or the project has an error, or no selected theme built.
import { loadProject } from "@refractkit/core/node";
import { colourHex, dependents, entries, parts as partsOf, resolve, tokenCells, valueAt } from "@refractkit/core/query";
import type { Condition, Expr, PartContext, PartEntry, ThemeModel } from "@refractkit/core/query";
import { CORE_STATE_MEMBERS, kebab, toggleName } from "@refractkit/core/adapter";
import type { Rule, StateMember } from "@refractkit/core/adapter";
import { problemLine } from "./audit.js";
import type { Message } from "./audit.js";
import { envelope } from "./envelope.js";

type Mode = string | boolean;
type Dict = Record<string, unknown>;
type Modes = Record<string, Mode>;
export interface ExplainOptions {
  cwd: string;
  stdout: { write(text: string): unknown };
  stderr: { write(text: string): unknown };
}
export interface Context {
  axes: Record<string, string>;
  states: string[];
  aria: Record<string, string>;
  modes: Modes;
  ancestors: { part: string; axes?: Record<string, string>; states?: string[]; aria?: Record<string, string> }[];
}
export interface Cellular {
  when: Modes;
  value: string;
  source: string;
  /** The tokens followed from the explained one to the entry that holds the value (aliases). */
  via?: string[];
}
/** What a condition holds on, as an object: `{ states: ["hover"], axes: { kind: "soft" } }`. Empty for the base. */
export interface When {
  states?: string[];
  anyOf?: string[];
  not?: string[];
  axes?: Record<string, string>;
  aria?: Record<string, string>;
  data?: Record<string, string>;
  modes?: Modes;
  at?: string;
  container?: Record<string, string>;
  env?: string[];
  has?: string;
  within?: string;
  pseudo?: string;
}
export type Reader =
  | { kind: "part"; name: string; property: string; css: string; band: string; when: When; source: string; via?: string[] }
  | { kind: "token"; name: string };
export interface Declaration {
  /** The model's property (`backgroundColor`). */
  property: string;
  /** The CSS name (`background-color`). */
  css: string;
  value: string;
  source: string;
  band?: string;
  inherited?: true;
  token?: { path: string; when: Modes };
}
export type Matched = { kind: "token"; path: string } | { kind: "part"; part: string } | { kind: "mode"; mode: string } | { kind: "component"; path: string } | { kind: "private"; mode: string };
export type Generated =
  | { kind: "part-variable"; part: string; property: string; css: string; condition?: string; modes: string[]; base?: string; unlisted?: true }
  | { kind: "toggle"; mode: string; value: Mode; attribute?: string; default?: Mode; values?: Mode[] }
  | { kind: "component-variable"; property: string; token?: string }
  | { kind: "private"; mode: string; index?: number };
export interface IslandNote {
  island: string;
  attribute: string;
  cells: Cellular[];
}
export interface Answer {
  theme: string;
  island?: { parent: string; attribute: string };
  target: { kind: "variable" | "class" | "selector"; text: string; matched: Matched[] };
  context: Context;
  value?: string;
  /** Where the value at the defaults is written (a variable): the raw-theme path, and the tokens followed to it. */
  from?: { source: string; via?: string[] };
  cells?: Cellular[];
  islands?: IslandNote[];
  readers?: Reader[];
  part?: string;
  declarations?: Declaration[];
  generated?: Generated;
  tokens?: string[];
  ignored?: string[];
  /** The `--mode` a variable's cell was narrowed by, and the modes the token varies by that were left at their defaults. */
  narrowed?: { modes: Modes; defaults: string[] };
}

// ---------------------------------------------------------------------------------------------------- the index of printed names
type VarEntry = { kind: "token"; path: string } | { kind: "generated"; owner: Dict } | { kind: "component"; owner: Dict } | { kind: "private"; owner: Dict } | { kind: "toggle"; mode: string; value: Mode };
interface Index {
  theme: string;
  island?: { parent: string; attribute: string };
  model: ThemeModel;
  prefix: string;
  manifest: Dict;
  variables: Map<string, VarEntry[]>;
  classes: Map<string, string[]>;
  modeAttributes: Map<string, string>;
  axisAttributes: Map<string, { component: string; axis: string }[]>;
  states: Set<string>;
  /** A state's printed forms, normalised: `[aria-pressed="true"]` -> the states it means. */
  stateForms: Map<string, string[]>;
  readers?: Map<string, Reader[]>;
}
const dict = (v: unknown): Dict => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Dict) : {});
const push = <K, V>(m: Map<K, V[]>, k: K, v: V): void => {
  const list = m.get(k);
  if (list === undefined) m.set(k, [v]);
  else list.push(v);
};
const cssName = (p: string): string => (p.startsWith("--") ? p : p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/^(?:webkit|moz|ms)-/, "-$&"));
/** A selector piece with its whitespace gone and its quotes made double, to compare printed forms. */
const norm = (s: string): string => s.replace(/\s+/g, "").replace(/'/g, '"');

/** The printed forms of a state member written in a theme (`{ aria: "busy" }` is `[aria-busy="true"]`). */
function memberForms(m: StateMember): string[] {
  const out: string[] = [];
  const names = (v: unknown): [string, string | undefined][] => (typeof v === "string" ? [[v, undefined]] : Array.isArray(v) ? (v as string[]).map((x) => [x, undefined] as [string, string | undefined]) : Object.entries(dict(v)).map(([k, x]) => [k, x as string | undefined] as [string, string | undefined]));
  for (const [n, v] of names(m.aria)) out.push(`[aria-${n}="${v ?? "true"}"]`);
  for (const [n, v] of names(m.data)) out.push(v === undefined ? `[data-${n}]` : `[data-${n}="${v}"]`);
  return out;
}

function indexOf(theme: string, model: ThemeModel, manifest: Dict, prefix: string, island?: { parent: string; attribute: string }): Index {
  const idx: Index = { theme, ...(island !== undefined && { island }), model, prefix, manifest, variables: new Map(), classes: new Map(), modeAttributes: new Map(), axisAttributes: new Map(), states: new Set(), stateForms: new Map() };
  for (const [path, t] of Object.entries(dict(manifest["tokens"]))) {
    const variable = dict(t)["variable"];
    if (typeof variable === "string") push(idx.variables, variable, { kind: "token", path });
  }
  for (const v of Array.isArray(manifest["variables"]) ? (manifest["variables"] as Dict[]) : []) {
    const kind = v["kind"];
    if (typeof v["name"] === "string" && (kind === "generated" || kind === "component" || kind === "private")) push(idx.variables, v["name"], { kind, owner: dict(v["owner"]) } as VarEntry);
  }
  const known = new Set(partsOf(model));
  for (const [component, c] of Object.entries(dict(manifest["components"]))) {
    for (const [part, p] of Object.entries(dict(dict(c)["parts"]))) {
      const q = `${component}.${part}`;
      if (!known.has(q)) continue;
      for (const key of ["className", "anchor"]) {
        const v = dict(p)[key];
        if (typeof v === "string") for (const name of v.split(/\s+/).filter((x) => x !== "")) if (!(idx.classes.get(name) ?? []).includes(q)) push(idx.classes, name, q);
      }
    }
    for (const [axis, a] of Object.entries(dict(dict(c)["axes"]))) {
      const attribute = dict(a)["attribute"];
      if (typeof attribute === "string") push(idx.axisAttributes, attribute, { component, axis });
    }
  }
  for (const [mode, m] of Object.entries(dict(manifest["modes"]))) {
    const attribute = dict(m)["attribute"];
    if (typeof attribute === "string") idx.modeAttributes.set(attribute, mode);
  }
  for (const [mode, info] of Object.entries(model.context.modes)) {
    const values: Mode[] = info.kind === "onOff" ? [true, false] : [...info.values];
    for (const value of values) push(idx.variables, toggleName(mode, value === true ? "on" : value === false ? "off" : value, { prefix }), { kind: "toggle", mode, value });
  }
  for (const s of model.context.vocabulary.states) {
    idx.states.add(s.name);
    const forms = [...(s.core ? (CORE_STATE_MEMBERS[s.name] ?? []) : []), ...(s.members ?? []).flatMap(memberForms)];
    for (const f of forms) if (!(idx.stateForms.get(norm(f)) ?? []).includes(s.name)) push(idx.stateForms, norm(f), s.name);
  }
  return idx;
}

// ---------------------------------------------------------------------------------------------------- names, distances
const strip = (s: string): string => s.replace(/^-+/, "");
/** The variable names a user's text may mean: as written, with the prefix, a generated one with its `--_`. */
function variableCandidates(text: string, prefix: string): string[] {
  const name = strip(text);
  const out = [`--${name}`];
  if (prefix !== "") out.push(`--${prefix}-${name}`);
  if (text.startsWith("--_") || text.startsWith("_")) {
    const g = strip(text).replace(/^_/, "");
    out.push(`--_${g}`);
    if (prefix !== "") out.push(`--_${prefix}-${g}`);
  }
  return [...new Set(out)];
}
const edit = (a: string, b: string): number => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length]![b.length]!;
};
/** The names nearest to `text` (at most three, within a third of its length, at least two edits), nearest first. */
export function nearest(text: string, names: Iterable<string>, bare = (s: string): string => s): string[] {
  const want = bare(text).toLowerCase();
  const limit = Math.max(2, Math.floor(want.length / 3));
  return [...new Set(names)]
    .map((n) => ({ n, d: Math.min(edit(want, bare(n).toLowerCase()), bare(n).toLowerCase().includes(want) || want.includes(bare(n).toLowerCase()) ? limit : Infinity) }))
    .filter((x) => x.d <= limit)
    .sort((a, b) => a.d - b.d || (a.n < b.n ? -1 : 1))
    .slice(0, 3)
    .map((x) => x.n);
}
/** At most `n` names, then an ellipsis. */
const some = (names: Iterable<string>, n: number): string => {
  const all = [...names];
  return `${all.slice(0, n).join(", ")}${all.length > n ? ", …" : ""}`;
};

// ---------------------------------------------------------------------------------------------------- values as text
const round = (n: number): number => Math.round(n * 10000) / 10000;
/** A computed value as text: a colour as hex, a length with its unit, a time in ms (the printer's rule), css and strings as written. `kind` is the token's kind when it is known. */
export function computedText(c: unknown, kind?: string, property?: string): string {
  const v = dict(c);
  if (v["kind"] === "color") return typeof v["value"] === "string" ? v["value"] : colourHex(v["value"] as Parameters<typeof colourHex>[0]);
  if (v["kind"] === "length" && typeof v["value"] === "number") {
    const of = (n: number): string => `${round(n)}${String(v["unit"] ?? "px")}`;
    const f = v["fluid"] as { max: number; from: number; to: number; follow?: string } | undefined;
    return f === undefined ? of(v["value"]) : `${of(v["value"])} to ${of(f.max)} (${f.follow ?? "viewport"} ${round(f.from)}px to ${round(f.to)}px)`;
  }
  if (v["kind"] === "css" && typeof v["text"] === "string") return v["text"];
  if (v["kind"] === "number" && typeof v["value"] === "number" && (kind === "time" || /(?:Duration|Delay)$/.test(property ?? ""))) return `${round(v["value"])}ms`;
  if (typeof v["value"] === "string" || typeof v["value"] === "number" || typeof v["value"] === "boolean") return String(v["value"]);
  return c === undefined ? "(unknown)" : JSON.stringify(v["value"] ?? c);
}
/** An expression as written: `{colors.ink}`, a literal as its value, a derivation as a call. */
export function exprText(e: Expr | undefined): string {
  if (e === undefined) return "(unknown)";
  switch (e.kind) {
    case "literal":
      return computedText(e.value);
    case "ref":
    case "local":
      return `{${e.path}}`;
    case "external":
      return `external ${e.name}`;
    case "var":
      return `var(${e.name.startsWith("--") ? e.name : `--${e.name}`}${e.fallback === undefined ? "" : `, ${exprText(e.fallback)}`})`;
    case "derive":
      return `${e.fn}(${[...e.args.map(exprText), ...(e.params === undefined ? [] : [JSON.stringify(e.params)])].join(", ")})`;
    case "fluid":
      return `${exprText(e.small)} to ${exprText(e.large)} (${e.follow ?? "viewport"} ${round(e.from)}px to ${round(e.to)}px)`;
    default:
      return "(structured value)";
  }
}
const modesText = (modes: Readonly<Record<string, Mode | true>>): string => Object.entries(modes).map(([k, v]) => `${k}=${String(v)}`).join(",");
const bracket = (parts: string[]): string => (parts.length > 0 ? `[${parts.join(",")}]` : "");
const rangeText = (r: { min?: string; max?: string; only?: string }): string => [r.only !== undefined ? `only ${r.only}` : "", r.min !== undefined ? `min ${r.min}` : "", r.max !== undefined ? `max ${r.max}` : ""].filter((x) => x !== "").join(" ");
/** A condition as an object (`when`): the states, axes, aria, modes and the rest it holds on; `{}` for the base. */
export function whenOf(c: Condition): When {
  const w: When = {};
  const s = c.state;
  if (s?.all !== undefined && s.all.length > 0) w.states = [...s.all];
  if (s?.any !== undefined && s.any.length > 0) w.anyOf = [...s.any];
  if (s?.not !== undefined && s.not.length > 0) w.not = [...s.not];
  if (c.axis !== undefined && Object.keys(c.axis).length > 0) w.axes = { ...c.axis };
  if (c.aria !== undefined && Object.keys(c.aria).length > 0) w.aria = { ...c.aria };
  if (c.data !== undefined && Object.keys(c.data).length > 0) w.data = { ...c.data };
  if (c.mode !== undefined && Object.keys(c.mode).length > 0) w.modes = { ...c.mode } as Modes;
  if (c.at !== undefined) w.at = rangeText(c.at);
  if (c.container !== undefined && Object.keys(c.container).length > 0) w.container = Object.fromEntries(Object.entries(c.container).map(([k, r]) => [k, rangeText(r)]));
  if (c.env !== undefined && c.env.length > 0) w.env = c.env.map((e) => (typeof e === "string" ? e : `dir=${e.dir}`));
  if (c.has !== undefined) w.has = c.has.part ?? "root";
  if (c.within !== undefined) w.within = c.within.part;
  if (c.pseudo !== undefined) w.pseudo = c.pseudo;
  return w;
}
/** A `when` as the bracket text: `[hover,kind=soft]`; empty for the base. */
export function whenText(w: When): string {
  const parts: string[] = [...(w.states ?? []), ...((w.anyOf ?? []).length > 0 ? [`any(${w.anyOf!.join("|")})`] : []), ...(w.not ?? []).map((x) => `not ${x}`)];
  parts.push(...Object.entries(w.axes ?? {}).map(([k, v]) => `${k}=${v}`), ...Object.entries(w.aria ?? {}).map(([k, v]) => `aria-${k}=${v}`), ...Object.entries(w.data ?? {}).map(([k, v]) => `data-${k}=${v}`), ...Object.entries(w.modes ?? {}).map(([k, v]) => `${k}=${String(v)}`));
  if (w.at !== undefined) parts.push(`at ${w.at}`);
  for (const [k, r] of Object.entries(w.container ?? {})) parts.push(`container ${k} ${r}`);
  parts.push(...(w.env ?? []));
  if (w.has !== undefined) parts.push(`has ${w.has}`);
  if (w.within !== undefined) parts.push(`within ${w.within}`);
  if (w.pseudo !== undefined) parts.push(`::${w.pseudo}`);
  return bracket(parts);
}
/** A condition as the bracket text. */
export const conditionText = (c: Condition): string => whenText(whenOf(c));

// ---------------------------------------------------------------------------------------------------- the model side
/** Every token path an expression reads. */
function refsOf(e: Expr | undefined, out: string[] = []): string[] {
  if (e === undefined) return out;
  if (e.kind === "ref") out.push(e.path);
  else if (e.kind === "var") refsOf(e.fallback, out);
  else if (e.kind === "derive") for (const a of e.args) refsOf(a, out);
  else if (e.kind === "fluid") for (const a of [e.small, e.large]) refsOf(a, out);
  else if (e.kind === "struct") for (const l of e.layers) for (const x of Object.values(l)) refsOf(x, out);
  return out;
}
const matches = (given: Readonly<Record<string, Mode | true>>, cell: Readonly<Record<string, Mode>>): boolean => Object.entries(given).every(([k, v]) => String(cell[k]) === String(v));
const defaultOf = (model: ThemeModel, m: string): Mode => {
  const info = model.context.modes[m];
  return info === undefined || info.kind === "onOff" ? false : info.default;
};

/**
 * Where a token's value in a mode cell is written: the most specific override whose mode keys hold (else the token's own entry); when that entry is a reference to another token the chain is followed to the entry that holds the value, and the
 * tokens followed are `via`.
 */
function holder(model: ThemeModel, path: string, modes: Readonly<Record<string, Mode>>, via: string[] = []): { source: string; via: string[] } {
  const t = model.tokens.find((x) => x.path === path);
  if (t === undefined) return { source: path, via };
  let best: { n: number; source: string; value: Expr } | undefined;
  for (const o of t.overrides) {
    if (o.condition.at !== undefined || o.condition.container !== undefined) continue;
    const given = o.condition.mode ?? {};
    if (Object.keys(given).length === 0 || !matches(given, modes)) continue;
    const n = Object.keys(given).length;
    if (best === undefined || n > best.n) best = { n, source: o.source, value: o.value };
  }
  const value = best?.value ?? t.value;
  if (value.kind === "ref" && via.length < 8 && !via.includes(value.path) && value.path !== path) return holder(model, value.path, modes, [...via, value.path]);
  return { source: best?.source ?? t.rawPath ?? t.source ?? path, via };
}
const kindOf = (model: ThemeModel, path: string): string | undefined => model.tokens.find((x) => x.path === path)?.kind;
const defaultsOf = (model: ThemeModel, vary: readonly string[]): Modes => Object.fromEntries(vary.map((m) => [m, defaultOf(model, m)]));

/** The parts that read each token, by token path: built once per theme. */
function partReaders(idx: Index): Map<string, Reader[]> {
  if (idx.readers !== undefined) return idx.readers;
  const out = new Map<string, Reader[]>();
  for (const part of partsOf(idx.model)) {
    let list: PartEntry[];
    try {
      list = entries(idx.model, part);
    } catch {
      continue;
    }
    for (const e of list)
      for (const d of e.declarations) {
        const reads = "varying" in d ? d.varying.cells.flatMap((c) => refsOf(c.value)).concat(refsOf(d.varying.base)) : refsOf(d.value);
        for (const path of new Set(reads)) {
          const r: Reader = { kind: "part", name: part, property: d.property, css: cssName(d.property), band: e.band, when: whenOf(e.when), source: e.source };
          if (!(out.get(path) ?? []).some((x) => x.kind === "part" && x.name === r.name && x.property === r.property && x.band === r.band && JSON.stringify(x.when) === JSON.stringify(r.when))) push(out, path, r);
        }
      }
  }
  idx.readers = out;
  return out;
}
/** What reads a token: the parts that read it, through the aliases that read it the parts at the end of the chain (`via`), and the tokens that read it directly. */
function readersOfToken(idx: Index, path: string): Reader[] {
  const out: Reader[] = [];
  const seen = new Set<string>([path]);
  const visit = (p: string, via: string[]): void => {
    for (const r of partReaders(idx).get(p) ?? []) if (r.kind === "part") out.push(via.length > 0 ? { ...r, via } : r);
    for (const q of dependents(idx.model, p)) {
      if (seen.has(q) || via.length >= 6) continue;
      seen.add(q);
      if (via.length === 0) out.push({ kind: "token", name: q });
      visit(q, [...via, q]);
    }
  };
  visit(path, []);
  return out;
}

// ---------------------------------------------------------------------------------------------------- selectors
type Atom = { type: "attr"; text: string; name: string; op?: string; value?: string } | { type: "pseudo"; text: string; name: string; arg?: string };
interface Compound {
  classes: string[];
  atoms: Atom[];
  other: string[];
}
interface Piece {
  text: string;
  /** The combinator after it: a space, `>`, `+` or `~`; empty for the last. */
  next: string;
}
/** Splits text at a separator outside brackets, parentheses and quotes. */
function splitTop(text: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let depth = 0;
  let quote = "";
  for (const ch of text) {
    if (quote !== "") {
      cur += ch;
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    if (ch === "[" || ch === "(") depth++;
    if (ch === "]" || ch === ")") depth--;
    if (depth === 0 && ch === sep) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter((x) => x !== "");
}
/** The compounds of one selector with the combinator after each: whitespace and `>`, `+`, `~` outside brackets, parentheses and quotes. */
function compoundsOf(text: string): Piece[] {
  const out: Piece[] = [];
  let cur = "";
  let depth = 0;
  let quote = "";
  const kind = (s: string): string => (s.includes("+") ? "+" : s.includes("~") ? "~" : s.includes(">") ? ">" : " ");
  let comb = "";
  for (const ch of text.trim()) {
    if (quote !== "") {
      cur += ch;
      if (ch === quote) quote = "";
      continue;
    }
    if (depth === 0 && (/\s/.test(ch) || ch === ">" || ch === "+" || ch === "~")) {
      if (cur !== "") {
        out.push({ text: cur, next: " " });
        cur = "";
        comb = "";
      }
      comb += ch;
      const last = out[out.length - 1];
      if (last !== undefined) last.next = kind(comb);
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    if (ch === "[" || ch === "(") depth++;
    if (ch === "]" || ch === ")") depth--;
    cur += ch;
  }
  if (cur !== "") out.push({ text: cur, next: "" });
  const last = out[out.length - 1];
  if (last !== undefined) last.next = "";
  return out;
}
const IDENT = /^[A-Za-z0-9_\-¡-￿]+/;
const closing = (text: string, from: number, open: string, close: string): number => {
  let depth = 0;
  let quote = "";
  for (let i = from; i < text.length; i++) {
    const ch = text[i]!;
    if (quote !== "") {
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === open) depth++;
    else if (ch === close && --depth === 0) return i;
  }
  return -1;
};
const attrText = (a: { name: string; op?: string; value?: string }): string => (a.op === undefined ? `[${a.name}]` : `[${a.name}${a.op}"${a.value ?? ""}"]`);
const atomText = (a: Atom): string => (a.type === "attr" ? attrText(a) : `:${a.name}${a.arg !== undefined ? `(${a.arg})` : ""}`);
function parseCompound(text: string, into: Compound = { classes: [], atoms: [], other: [] }): Compound {
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    if (ch === ".") {
      const m = IDENT.exec(text.slice(i + 1));
      if (m === null) into.other.push(".");
      else into.classes.push(m[0]);
      i += 1 + (m?.[0].length ?? 0);
    } else if (ch === "[") {
      const end = closing(text, i, "[", "]");
      if (end < 0) {
        into.other.push(text.slice(i));
        break;
      }
      const raw = text.slice(i, end + 1);
      const m = /^\[\s*([^\s~|^$*=\]]+)\s*(?:([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+)))?\s*(?:[is])?\s*\]$/.exec(raw);
      if (m === null) into.other.push(raw);
      else into.atoms.push({ type: "attr", text: raw, name: m[1]!, ...(m[2] !== undefined && { op: m[2], value: m[3] ?? m[4] ?? m[5] ?? "" }) });
      i = end + 1;
    } else if (ch === ":") {
      const colons = text[i + 1] === ":" ? 2 : 1;
      const m = IDENT.exec(text.slice(i + colons));
      if (m === null) {
        into.other.push(":");
        i += colons;
        continue;
      }
      let j = i + colons + m[0].length;
      let arg: string | undefined;
      if (text[j] === "(") {
        const end = closing(text, j, "(", ")");
        arg = end < 0 ? text.slice(j + 1) : text.slice(j + 1, end);
        j = end < 0 ? text.length : end + 1;
      }
      const raw = text.slice(i, j);
      if (colons === 2) into.other.push(raw);
      // a `:where()` or `:is()` of one compound is looked into; of a list it is a state's list of forms, read where the states are
      else if ((m[0] === "where" || m[0] === "is") && arg !== undefined && splitTop(arg, ",").length === 1 && compoundsOf(arg).length === 1) parseCompound(arg, into);
      else into.atoms.push({ type: "pseudo", text: raw, name: m[0], ...(arg !== undefined && { arg }) });
      i = j;
    } else {
      const m = IDENT.exec(text.slice(i));
      const raw = ch === "*" ? "*" : ch === "#" ? `#${IDENT.exec(text.slice(i + 1))?.[0] ?? ""}` : (m?.[0] ?? ch);
      into.other.push(raw);
      i += raw.length;
    }
  }
  return into;
}

/** A mode's raw value from the text an attribute prints (kebab-cased); undefined when the mode has no such value. */
function modeValue(model: ThemeModel, mode: string, text: string): Mode | undefined {
  const info = model.context.modes[mode];
  if (info === undefined) return undefined;
  if (info.kind === "onOff") return text === "" || text === "true" || text === "on" ? true : text === "false" || text === "off" ? false : undefined;
  return info.values.find((v) => v === text || kebab(v) === text);
}

const emptyContext = (): Context => ({ axes: {}, states: [], aria: {}, modes: {}, ancestors: [] });
interface Facts {
  axes: Record<string, string>;
  states: string[];
  aria: Record<string, string>;
}

/** The states a list of alternatives prints, when every alternative is a printed form of the same state(s): `:where(:disabled, [disabled], [aria-disabled="true"])`. */
function listStates(idx: Index, arg: string): string[] | undefined {
  let common: string[] | undefined;
  for (const alt of splitTop(arg, ",")) {
    const names = idx.stateForms.get(norm(alt));
    if (names === undefined) return undefined;
    common = common === undefined ? names : common.filter((n) => names.includes(n));
    if (common.length === 0) return undefined;
  }
  return common;
}

/** The facts one compound holds (`component`: the part's component; undefined for a compound that is no part): modes from any compound; axes, states and aria only where there is a part. */
function applyCompound(idx: Index, c: Compound, component: string | undefined, into: Facts, modes: Modes, ignored: string[]): void {
  const rest: Atom[] = [];
  for (const a of c.atoms) {
    if (a.type === "attr") {
      const mode = idx.modeAttributes.get(a.name);
      if (mode !== undefined) {
        const v = a.op === undefined ? (idx.model.context.modes[mode]?.kind === "onOff" ? "true" : undefined) : a.op === "=" ? a.value : undefined;
        const raw = v === undefined ? undefined : modeValue(idx.model, mode, v);
        if (raw === undefined) ignored.push(`${a.text} (not a value of the mode ${mode})`);
        else modes[mode] = raw;
        continue;
      }
      const axis = (idx.axisAttributes.get(a.name) ?? []).find((x) => x.component === component);
      if (axis !== undefined) {
        const values = (dict(dict(dict(idx.manifest["components"])[axis.component])["axes"])[axis.axis] as { values?: unknown } | undefined)?.values;
        if (a.op !== "=" || a.value === undefined) ignored.push(a.text);
        else if (Array.isArray(values) && !values.map(String).includes(a.value)) ignored.push(`${a.text} (not a value of ${axis.axis})`);
        else into.axes[axis.axis] = a.value;
        continue;
      }
    }
    rest.push(a);
  }
  if (component === undefined) {
    for (const a of rest) ignored.push(a.text);
  } else {
    const addState = (name: string): void => {
      if (!into.states.includes(name)) into.states.push(name);
    };
    for (let i = 0; i < rest.length; i++) {
      const a = rest[i]!;
      if (a.type === "pseudo" && (a.name === "where" || a.name === "is") && a.arg !== undefined) {
        const states = listStates(idx, a.arg);
        if (states === undefined) ignored.push(a.text);
        else states.forEach(addState);
        continue;
      }
      if (a.type === "pseudo" && a.name === "not" && a.arg !== undefined) {
        // the printer adds `:not(<disabled's forms>)` to a hover or active rule: the state is absent, which is the default
        const states = listStates(idx, a.arg);
        if (states === undefined || !states.includes("disabled")) ignored.push(a.text);
        continue;
      }
      // a state's form of several pieces (`[aria-current]:not([aria-current="false"])`): the longest run first
      let hit = false;
      for (let j = rest.length; j > i; j--) {
        const names = idx.stateForms.get(norm(rest.slice(i, j).map(atomText).join("")));
        if (names !== undefined) {
          names.forEach(addState);
          i = j - 1;
          hit = true;
          break;
        }
      }
      if (hit) continue;
      if (a.type === "attr" && a.name.startsWith("aria-") && (a.op === undefined || a.op === "=")) into.aria[a.name.slice("aria-".length)] = a.value ?? "true";
      else ignored.push(a.text);
    }
  }
  for (const o of c.other) ignored.push(o);
}

const ISLAND_ATTR = /^\[?([\w-]+)="?([^"\]]*)"?\]?$/;
/** Whether a compound carries an island's attribute (`data-df-brand="blue"`) or class. */
function carries(island: { attribute: string }, c: Compound): boolean {
  if (island.attribute.startsWith(".")) return c.classes.includes(island.attribute.slice(1));
  const m = ISLAND_ATTR.exec(island.attribute);
  return m !== null && c.atoms.some((a) => a.type === "attr" && a.name === m[1] && a.op === "=" && a.value === m[2]);
}
const dropIsland = (island: { attribute: string }, c: Compound): Compound => {
  if (island.attribute.startsWith(".")) return { ...c, classes: c.classes.filter((x) => x !== island.attribute.slice(1)) };
  const m = ISLAND_ATTR.exec(island.attribute);
  return m === null ? c : { ...c, atoms: c.atoms.filter((a) => !(a.type === "attr" && a.name === m[1] && a.op === "=" && a.value === m[2])) };
};

interface Flags {
  json: boolean;
  theme?: string;
  variable?: string;
  class?: string;
  selector?: string;
  property?: string;
  modes: [string, string][];
  states: string[];
}
function parse(args: readonly string[]): Flags | string {
  const f: Flags = { json: false, modes: [], states: [] };
  const value = (a: string, name: string, i: number): [string | undefined, number] => (a === name ? [args[i + 1], i + 1] : [a.slice(name.length + 1), i]);
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--json") f.json = true;
    else if (/^--(?:variable|class|theme|mode|state|property)(?:=|$)/.test(a)) {
      const name = a.replace(/=.*$/, "");
      const [v, next] = value(a, name, i);
      i = next;
      if (v === undefined || v === "") return `${name} needs ${name === "--theme" ? "the name of a theme or island" : name === "--mode" ? "a mode and its value (--mode theme=dark)" : name === "--state" ? "a state name" : name === "--class" ? "a class name" : name === "--property" ? "a property name" : "a variable name"}`;
      if (name === "--theme") f.theme = v;
      else if (name === "--property") f.property = v;
      else if (name === "--variable" || name === "--class") {
        if (f.variable !== undefined || f.class !== undefined || f.selector !== undefined) return "give one of a selector, --variable or --class";
        if (name === "--variable") f.variable = v;
        else f.class = v;
      } else if (name === "--state") f.states.push(v);
      else {
        const eq = v.indexOf("=");
        if (eq <= 0 || eq === v.length - 1) return `--mode takes a mode and its value: --mode theme=dark (got ${v})`;
        f.modes.push([v.slice(0, eq), v.slice(eq + 1)]);
      }
    } else if (a.startsWith("-")) return `unknown option ${a}`;
    else {
      if (f.variable !== undefined || f.class !== undefined || f.selector !== undefined) return `unexpected argument ${a}: give one of a selector, --variable or --class`;
      f.selector = a;
    }
  }
  if (f.variable === undefined && f.class === undefined && f.selector === undefined) return "name what to explain: a selector, --variable <name> or --class <name>";
  return f;
}

const USAGE = `usage: refract explain <selector> | --variable <name> | --class <name> [--mode theme=dark ...] [--state hover ...] [--property <name>] [--theme <name>] [--json]

Explains a printed name from the model, never from the printed files.
  --variable <name>   a CSS variable, with or without the leading -- and the prefix (a generated --_... variable, a component variable, a private one or a mode toggle too):
                      its value at the defaults and in every mode cell where it differs, the raw-theme path each comes from, the islands that override it, and what reads it
  --class <name>      a class (with or without the dot and the prefix; a list of classes answers each), or a selector as the argument (a selector list answers each selector):
                      the part, the context, and the declarations that win there, each with its raw-theme path, grouped by band
  --mode name=value   (repeatable) add a mode to the context; for a variable, the value in that cell (the token's other modes at their defaults)
  --state name        (repeatable) add a state to the context
  --property name     show only the declarations of that property (background-color, or background for the whole family)
  --theme <name>      limit the run to one theme or island; --json prints the same data as an object
What is not understood in a selector is listed as "ignored", never guessed. Exit 0 when answered (a class list answers the classes it can); 1 when a theme or the project has an error; 2 for a usage error or a name that matches nothing at all.
`;

// ---------------------------------------------------------------------------------------------------- answers
/** `--mode` pairs the theme has, as raw values; the rest are listed as ignored. */
function givenModes(idx: Index, flags: Flags, ignored: string[]): Modes {
  const out: Modes = {};
  for (const [m, v] of flags.modes) {
    const raw = modeValue(idx.model, m, v);
    if (raw === undefined) ignored.push(`--mode ${m}=${v} (${idx.model.context.modes[m] === undefined ? `no mode ${m}; the modes are ${some(Object.keys(idx.model.context.modes), 8) || "none"}` : `not a value of ${m}`})`);
    else out[m] = raw;
  }
  return out;
}
const stateNote = (idx: Index, s: string): string => `--state ${s} (the theme has no state ${s}; the states are ${some(idx.states, 8)})`;

/** A cell's expression as text: a reference with the value it has in the cell's modes. */
function cellText(idx: Index, e: Expr, modes: Modes): string {
  if (e.kind === "ref") return `${computedText(valueAt(idx.model, e.path, modes), kindOf(idx.model, e.path))} (${e.path})`;
  return exprText(e);
}
const cellOf = (model: ThemeModel, path: string, when: Modes, value: string): Cellular => {
  const h = holder(model, path, when);
  return { when, value, source: h.source, ...(h.via.length > 0 && { via: h.via }) };
};

/** The islands of a theme that give a token another value: one line per cell where the island's value differs from the theme's. */
function islandNotes(idx: Index, islands: readonly Index[], path: string): IslandNote[] {
  const out: IslandNote[] = [];
  for (const isl of islands) {
    if (isl.island?.parent !== idx.theme || !isl.model.tokens.some((t) => t.path === path)) continue;
    const cells: Cellular[] = [];
    for (const c of tokenCells(isl.model, path)) {
      const mine = computedText(c.computed, kindOf(isl.model, path));
      if (mine !== computedText(valueAt(idx.model, path, c.modes), kindOf(idx.model, path))) cells.push(cellOf(isl.model, path, { ...c.modes }, mine));
    }
    if (cells.length > 0) out.push({ island: isl.theme, attribute: isl.island.attribute, cells });
  }
  return out;
}

type Body = Omit<Answer, "theme" | "context" | "island">;
function variableAnswers(idx: Index, islands: readonly Index[], text: string, found: VarEntry[], flags: Flags): Answer[] {
  const answers: Answer[] = [];
  for (const e of found) {
    const ignored: string[] = [];
    const modes = givenModes(idx, flags, ignored);
    for (const s of flags.states) ignored.push(`--state ${s} (a variable has no state)`);
    const done = (a: Body): void => {
      answers.push({ theme: idx.theme, ...(idx.island !== undefined && { island: idx.island }), context: { ...emptyContext(), modes }, ...a, ...(ignored.length > 0 && { ignored }) });
    };
    if (e.kind === "token") {
      const t = idx.model.tokens.find((x) => x.path === e.path)!;
      const vary = t.vary ?? [];
      const defaults = computedText(valueAt(idx.model, e.path, {}), t.kind);
      let value = defaults;
      let cells: Cellular[] = [];
      let narrowed: Answer["narrowed"];
      if (Object.keys(modes).length > 0) {
        // the one cell: the given modes, every other mode the token varies by at its default
        const full: Modes = { ...defaultsOf(idx.model, vary), ...Object.fromEntries(Object.entries(modes).filter(([m]) => vary.includes(m))) };
        value = computedText(valueAt(idx.model, e.path, full), t.kind);
        cells = [cellOf(idx.model, e.path, full, value)];
        narrowed = { modes: Object.fromEntries(Object.entries(modes).filter(([m]) => vary.includes(m))), defaults: vary.filter((m) => !(m in modes)) };
        for (const m of Object.keys(modes)) if (!vary.includes(m)) ignored.push(`--mode ${m}=${String(modes[m])} (${e.path} does not vary by ${m})`);
      } else {
        for (const c of tokenCells(idx.model, e.path)) {
          const v = computedText(c.computed, t.kind);
          if (v !== defaults) cells.push(cellOf(idx.model, e.path, { ...c.modes }, v));
        }
      }
      const notes = islandNotes(idx, islands, e.path);
      const own = holder(idx.model, e.path, defaultsOf(idx.model, vary));
      done({
        target: { kind: "variable", text, matched: [{ kind: "token", path: e.path }] },
        value,
        ...(narrowed === undefined && { from: { source: own.source, ...(own.via.length > 0 && { via: own.via }) } }),
        cells,
        ...(narrowed !== undefined && { narrowed }),
        ...(notes.length > 0 && { islands: notes }),
        readers: readersOfToken(idx, e.path),
      });
    } else if (e.kind === "generated") {
      const o = e.owner;
      const part = String(o["part"]);
      const property = String(o["property"]);
      const condition = typeof o["condition"] === "string" ? o["condition"] : undefined;
      const rule = idx.model.rules.find((r: Rule) => (r.varying ?? []).some((v) => v.property === property && v.suffix === (condition ?? "")) && (r.owner.kind === "global" ? `globals.${r.owner.path.replace(/^globals\.elements\./, "")}` === part : `${r.owner.path.replace(/^components\./, "")}.${r.part ?? "root"}` === part));
      const v = rule?.varying?.find((x) => x.property === property && x.suffix === (condition ?? ""));
      const cells: Cellular[] = (v?.cells ?? []).filter((c) => Object.keys(modes).length === 0 || matches(modes, c.mode as Modes)).map((c) => ({ when: { ...c.mode } as Modes, value: cellText(idx, c.value, c.mode as Modes), source: c.source }));
      done({
        target: { kind: "variable", text, matched: [{ kind: "part", part }] },
        part,
        cells,
        tokens: [...new Set([...(v?.cells ?? []).flatMap((c) => refsOf(c.value)), ...refsOf(v?.base)])],
        generated: { kind: "part-variable", part, property, css: cssName(property), ...(condition !== undefined && { condition }), modes: Array.isArray(o["modes"]) ? (o["modes"] as string[]) : [], ...(v?.base !== undefined && { base: cellText(idx, v.base, {}) }), ...(v?.unlisted === true && { unlisted: true as const }) },
        readers: rule === undefined ? [] : [{ kind: "part", name: part, property, css: cssName(property), band: "base", when: condition === undefined ? {} : { states: [condition] }, source: rule.source }],
      });
    } else if (e.kind === "component") {
      const property = String(e.owner["property"]);
      const token = typeof e.owner["token"] === "string" ? e.owner["token"] : undefined;
      const declared = idx.model.rules.flatMap((r) => r.declarations.filter((d) => d.property === `--${property}`).map((d) => ({ r, d })));
      done({
        target: { kind: "variable", text, matched: [{ kind: "component", path: property }] },
        cells: declared.map(({ r, d }) => ({ when: { ...(r.condition.mode ?? {}) } as Modes, value: cellText(idx, d.value, {}), source: r.source })),
        generated: { kind: "component-variable", property, ...(token !== undefined && { token }) },
        ...(token !== undefined && { tokens: [token] }),
      });
    } else if (e.kind === "private") {
      const mode = String(e.owner["mode"]);
      const m = /-(\d+)$/.exec(text);
      done({ target: { kind: "variable", text, matched: [{ kind: "private", mode }] }, generated: { kind: "private", mode, ...(m !== null && { index: Number(m[1]) }) } });
    } else {
      const info = idx.model.context.modes[e.mode];
      const attribute = dict(dict(idx.manifest["modes"])[e.mode])["attribute"];
      done({
        target: { kind: "variable", text, matched: [{ kind: "mode", mode: e.mode }] },
        tokens: idx.model.tokens.filter((t) => (t.vary ?? []).includes(e.mode)).map((t) => t.path),
        generated: { kind: "toggle", mode: e.mode, value: e.value, ...(typeof attribute === "string" && { attribute }), ...(info !== undefined && { default: info.kind === "onOff" ? false : info.default, values: info.kind === "onOff" ? [false, true] : [...info.values] }) },
      });
    }
  }
  return answers;
}

function bandOf(idx: Index, parts: readonly string[], source: string): string | undefined {
  for (const p of parts) {
    try {
      const hit = entries(idx.model, p).find((e) => e.source === source);
      if (hit !== undefined) return hit.band;
    } catch {
      // not a part of the model
    }
  }
  return undefined;
}

function partAnswer(idx: Index, kind: "class" | "selector", text: string, part: string, matched: string[], ctx: Context, ignored: string[], flags: Flags): Answer {
  // an island's own model carries its rules and tokens but not the axes registry of its components (found in core, not fixed here): its axes are answered at their defaults and said so
  const noAxes = idx.island !== undefined && Object.keys(ctx.axes).length > 0 && Object.keys(idx.model.context.axes).length === 0;
  if (noAxes) ignored.push(`${Object.entries(ctx.axes).map(([k, v]) => `${k}=${v}`).join(", ")} (the island's model has no axes registry; answered at the axis defaults)`);
  const pc: PartContext = {
    ...(Object.keys(ctx.axes).length > 0 && !noAxes && { axes: ctx.axes }),
    ...(ctx.states.length > 0 && { states: ctx.states }),
    ...(Object.keys(ctx.aria).length > 0 && { aria: ctx.aria }),
    ...(Object.keys(ctx.modes).length > 0 && { modes: ctx.modes }),
    ...(ctx.ancestors.length > 0 && { ancestors: ctx.ancestors }),
  };
  const search = [part, ...ctx.ancestors.map((a) => a.part), `${part.split(".")[0]}.root`];
  let declarations: Declaration[] = resolve(idx.model, part, pc).map((r) => {
    const band = bandOf(idx, search, r.source);
    const value = r.value.kind === "unresolved" ? exprText((r.value as { expr: Expr }).expr) : computedText(r.value, r.token === undefined ? undefined : kindOf(idx.model, r.token.path), r.property);
    return {
      property: r.property,
      css: cssName(r.property),
      value,
      source: r.source,
      ...(band !== undefined && { band }),
      ...(r.inherited === true && { inherited: true as const }),
      ...(r.token !== undefined && { token: { path: r.token.path, when: { ...r.token.when } as Modes } }),
    };
  });
  if (flags.property !== undefined) {
    const want = cssName(flags.property);
    declarations = declarations.filter((d) => d.css === want || d.css.startsWith(`${want}-`) || d.property === flags.property);
  }
  return {
    theme: idx.theme,
    ...(idx.island !== undefined && { island: idx.island }),
    target: { kind, text, matched: matched.map((p) => ({ kind: "part" as const, part: p })) },
    context: ctx,
    part,
    declarations,
    ...(ignored.length > 0 && { ignored }),
  };
}

function classAnswers(idx: Index, name: string, flags: Flags): Answer[] {
  const matched = idx.classes.get(name) ?? [];
  return matched.map((part) => {
    const ignored: string[] = [];
    const ctx = emptyContext();
    ctx.modes = givenModes(idx, flags, ignored);
    for (const s of flags.states) {
      if (idx.states.has(s)) ctx.states.push(s);
      else ignored.push(stateNote(idx, s));
    }
    return partAnswer(idx, "class", `.${name}`, part, matched, ctx, ignored, flags);
  });
}

function selectorAnswers(idx: Index, islands: readonly Index[], text: string, flags: Flags): Answer[] {
  const out: Answer[] = [];
  for (const selector of splitTop(text, ",")) {
    const pieces = compoundsOf(selector);
    const compounds = pieces.map((p) => parseCompound(p.text));
    // an island's attribute in the selector answers from the island's model
    let use = idx;
    for (const isl of idx.island === undefined ? islands.filter((i) => i.island?.parent === idx.theme) : [idx]) if (compounds.some((c) => carries(isl.island!, c))) use = isl;
    const clean = use.island === undefined ? compounds : compounds.map((c) => dropIsland(use.island!, c));
    const subject = clean[clean.length - 1];
    if (subject === undefined) continue;
    const targets = [...new Set(subject.classes.flatMap((c) => use.classes.get(c) ?? []))];
    for (const part of targets) {
      const ignored: string[] = [];
      const ctx = emptyContext();
      const component = part.split(".")[0]!;
      for (const c of subject.classes) if (!(use.classes.get(c) ?? []).includes(part)) ignored.push(`.${c}${use.classes.get(c) === undefined ? "" : " (another part)"}`);
      applyCompound(use, { ...subject, classes: [] }, component, ctx, ctx.modes, ignored);
      clean.slice(0, -1).forEach((c, i) => {
        if (pieces[i]!.next === "+" || pieces[i]!.next === "~") {
          ignored.push(`${pieces[i]!.text} (a sibling combinator ${pieces[i]!.next} is not ancestry)`);
          return;
        }
        const above = [...new Set(c.classes.flatMap((x) => use.classes.get(x) ?? []))][0];
        for (const x of c.classes) if (use.classes.get(x) === undefined) ignored.push(`.${x}`);
        if (above === undefined) {
          applyCompound(use, { ...c, classes: [] }, undefined, { axes: {}, states: [], aria: {} }, ctx.modes, ignored);
          return;
        }
        const facts: Facts = { axes: {}, states: [], aria: {} };
        applyCompound(use, { ...c, classes: [] }, above.split(".")[0]!, facts, ctx.modes, ignored);
        ctx.ancestors.push({ part: above, ...(Object.keys(facts.axes).length > 0 && { axes: facts.axes }), ...(facts.states.length > 0 && { states: facts.states }), ...(Object.keys(facts.aria).length > 0 && { aria: facts.aria }) });
      });
      Object.assign(ctx.modes, givenModes(use, flags, ignored));
      for (const s of flags.states) {
        if (!use.states.has(s)) ignored.push(stateNote(use, s));
        else if (!ctx.states.includes(s)) ctx.states.push(s);
      }
      out.push(partAnswer(use, "selector", selector, part, targets, ctx, ignored, flags));
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------- text
const ORDER = ["invalid-disabled", "selected", "interactive", "base"];
const contextText = (c: Context): string => {
  const parts = [...Object.entries(c.modes).map(([k, v]) => `${k}=${String(v)}`), ...Object.entries(c.axes).map(([k, v]) => `${k}=${v}`), ...c.states, ...Object.entries(c.aria).map(([k, v]) => `aria-${k}=${v}`)];
  const above = c.ancestors.map((a) => `  in ${a.part}${bracket([...Object.entries(a.axes ?? {}).map(([k, v]) => `${k}=${v}`), ...(a.states ?? []), ...Object.entries(a.aria ?? {}).map(([k, v]) => `aria-${k}=${v}`)])}`).join("");
  return `${parts.length > 0 ? bracket(parts) : "(defaults)"}${above}`;
};
const cap = <T>(list: readonly T[], n: number, f: (x: T) => string): string => `${list.slice(0, n).map(f).join(", ")}${list.length > n ? ` and ${list.length - n} more` : ""}`;
const viaText = (via: readonly string[] | undefined): string => (via !== undefined && via.length > 0 ? `  via ${via.join(" > ")}` : "");
const cellLine = (c: Cellular, pre: string, head = ""): string => `${pre}${head}${bracket([modesText(c.when)])}  ${c.value}  from ${c.source}${viaText(c.via)}`;

export function answerText(a: Answer, label: boolean): string[] {
  const out: string[] = [];
  const pre = label ? "  " : "";
  if (label) out.push(`theme ${a.theme}${a.island !== undefined ? ` (island of ${a.island.parent}, ${a.island.attribute})` : ""}`);
  const g = a.generated;
  if (a.target.kind === "variable") {
    const name = a.target.text;
    const m = a.target.matched[0]!;
    if (m.kind === "token") {
      if (a.narrowed !== undefined) {
        const c = a.cells![0]!;
        const given = modesText(a.narrowed.modes);
        out.push(`${pre}${name} in ${given === "" ? "its defaults" : given}${a.narrowed.defaults.length > 0 ? `, others at defaults (${a.narrowed.defaults.join(", ")})` : ""} = ${a.value}  from ${c.source}${viaText(c.via)}`);
      } else {
        out.push(`${pre}${name} = ${a.value} (defaults)  from ${a.from?.source ?? m.path}${viaText(a.from?.via)}`);
        for (const c of a.cells!) out.push(cellLine(c, pre));
      }
      for (const n of a.islands ?? []) for (const c of n.cells) out.push(cellLine(c, pre, `[island ${n.island}]`));
    } else if (g?.kind === "part-variable") {
      out.push(`${pre}${name}  generated for ${g.part}, property ${g.css}${g.condition !== undefined ? `, condition ${g.condition}` : ""}; it switches by ${g.modes.join(", ")}`);
      for (const c of a.cells ?? []) out.push(cellLine(c, pre));
      if (g.base !== undefined) out.push(`${pre}where no cell holds  ${g.base}`);
      if ((a.tokens ?? []).length > 0) out.push(`${pre}tokens  ${(a.tokens ?? []).join(", ")}`);
    } else if (g?.kind === "component-variable") {
      out.push(`${pre}${name}  a component-local variable, ${g.property}${g.token !== undefined ? `, reading ${g.token}` : ""}`);
      for (const c of a.cells ?? []) out.push(cellLine(c, pre));
    } else if (g?.kind === "private") {
      out.push(`${pre}${name}  a private padding property of the mode ${g.mode}${g.index !== undefined ? `, step ${g.index}` : ""}: the build prints it for the mode's padded tokens`);
    } else if (g?.kind === "toggle") {
      out.push(`${pre}${name}  the toggle of the mode ${g.mode} = ${String(g.value)}${g.attribute !== undefined ? `, set by ${g.attribute}` : ""}; the mode's values are ${(g.values ?? []).map(String).join(", ")} (default ${String(g.default)})`);
      if ((a.tokens ?? []).length > 0) out.push(`${pre}tokens that vary by ${g.mode}  ${cap(a.tokens ?? [], 8, (x) => x)}`);
    }
    if (a.readers !== undefined) {
      if (a.readers.length === 0) out.push(`${pre}read by nothing: no part or token reads it`);
      else {
        out.push(`${pre}read by`);
        for (const r of a.readers) out.push(r.kind === "token" ? `${pre}  token ${r.name}` : `${pre}  ${r.name}  ${r.css}  band ${r.band}${whenText(r.when) !== "" ? `  ${whenText(r.when)}` : ""}${viaText(r.via)}`);
      }
    }
  } else {
    out.push(`${pre}${a.target.text}  ->  ${a.part}${a.target.matched.length > 1 ? `  (the name is shared by ${a.target.matched.map((x) => (x.kind === "part" ? x.part : "")).join(", ")})` : ""}`);
    out.push(`${pre}context  ${contextText(a.context)}`);
    const ds = a.declarations ?? [];
    for (const band of [...ORDER, ""]) {
      const rows = ds.filter((d) => (d.band ?? "") === band);
      if (rows.length === 0) continue;
      out.push(`${pre}band ${band === "" ? "unknown" : band}`);
      for (const d of rows) out.push(`${pre}  ${d.css}  ${d.value}  from ${d.source}${d.inherited === true ? "  inherited" : ""}${d.token !== undefined ? `  (reads ${d.token.path}${Object.keys(d.token.when).length > 0 ? bracket([modesText(d.token.when)]) : ""})` : ""}`);
    }
    if (ds.length === 0) out.push(`${pre}  no declaration holds in this context`);
  }
  if ((a.ignored ?? []).length > 0) out.push(`${pre}ignored: ${a.ignored!.join("; ")}`);
  return out;
}

/** `refract explain <selector> | --variable <name> | --class <name> [--mode theme=dark] [--state hover] [--property <name>] [--theme <name>] [--json]`: returns the exit code. */
export async function explain(args: readonly string[], o: ExplainOptions): Promise<number> {
  if (args.includes("--help") || args.includes("-h")) {
    o.stdout.write(USAGE);
    return 0;
  }
  const flags = parse(args);
  const json = typeof flags === "string" ? args.includes("--json") : flags.json;
  const fatal = (ms: readonly Message[]): Message[] => ms.filter((m) => m.level === "error");
  // the text form prints the errors; the envelope has every message of the model-only load (no adapter is loaded, so an adapter's messages and `check`'s project findings are not in it and `counts` can be lower than `check --json`'s)
  const ran: { model?: string } = {}; // the core version a built model carries: the one that ran
  const stop = (messages: Message[], code: number, result?: Dict): number => {
    if (json) o.stdout.write(`${JSON.stringify(envelope("explain", code, messages, result, { ...ran, cwd: o.cwd }))}\n`);
    else for (const m of fatal(messages)) o.stderr.write(`${problemLine(m)}\n`);
    return code;
  };
  const usage = (problem: string, fix = "run refract explain --help for the options"): Message => ({ code: "cli.usage", level: "error", path: "", problem, fix });
  if (typeof flags === "string") return stop([usage(flags)], 2);
  const project = await loadProject({ cwd: o.cwd, manifest: true, ...(flags.theme !== undefined && { theme: flags.theme }) });
  ran.model = project.themes.find((t) => t.model !== undefined)?.model?.version;
  const projectErrors = fatal(project.messages as Message[]);
  // every message of the load: the project's, then each theme's (they carry their `theme`)
  const loaded: Message[] = [...(project.messages as Message[]), ...project.themes.flatMap((t) => t.messages as Message[])];
  if (project.themes.length === 0) return stop(loaded, projectErrors.length > 0 && projectErrors.every((m) => m.code.startsWith("cli.") || m.code === "config.two-files") ? 2 : 1);
  const prefix = project.prefix ?? "";
  const indexes: Index[] = [];
  const themes: Dict[] = [];
  for (const t of project.themes) {
    const built = t.model !== undefined && t.manifest !== undefined;
    if (built) indexes.push(indexOf(t.name, t.model!, t.manifest!, prefix, t.island));
    themes.push({ theme: t.name, built, ...(t.island !== undefined && { island: t.island }) });
  }
  if (indexes.length === 0) return stop(loaded, 1, { themes, answers: [] });
  // the themes answer; an island answers on its own only when it is asked for by name, or its attribute is in the selector
  const islands = indexes.filter((i) => i.island !== undefined);
  const answering = flags.theme !== undefined && islands.some((i) => i.theme === flags.theme) ? islands.filter((i) => i.theme === flags.theme) : indexes.filter((i) => i.island === undefined);

  const answers: Answer[] = [];
  const pool: string[] = [];
  const bare = flags.selector !== undefined && /^[\w\-\s]+$/.test(flags.selector) ? flags.selector.split(/\s+/).filter((x) => x !== "") : [];
  const classes = flags.class !== undefined ? flags.class.split(/\s+/).filter((x) => x !== "") : bare;
  const isClassList = classes.length > 0;
  const missed: string[] = [];
  for (const idx of answering) {
    if (flags.variable !== undefined) {
      const hit = variableCandidates(flags.variable, prefix).find((n) => idx.variables.has(n));
      if (hit !== undefined) answers.push(...variableAnswers(idx, islands, hit, idx.variables.get(hit)!, flags));
      pool.push(...idx.variables.keys());
    } else if (isClassList) {
      for (const raw of classes) {
        const name = raw.replace(/^\./, "");
        const hit = [name, ...(prefix !== "" ? [`${prefix}-${name}`] : [])].find((n) => idx.classes.has(n));
        if (hit !== undefined) answers.push(...classAnswers(idx, hit, flags));
        else if (!missed.includes(name)) missed.push(name);
      }
      pool.push(...idx.classes.keys());
    } else {
      answers.push(...selectorAnswers(idx, islands, flags.selector!, flags));
      pool.push(...idx.classes.keys());
    }
  }
  const warnings: Message[] = [];
  let nearestAll: string[] = [];
  const unmatched = isClassList ? missed.filter((n) => !answers.some((a) => a.target.text === `.${n}` || a.target.text === `.${prefix}-${n}`)) : [];
  if (answers.length === 0 || unmatched.length > 0) {
    const names = flags.variable !== undefined ? [flags.variable] : isClassList ? unmatched : parseCompound(compoundsOf(splitTop(flags.selector!, ",")[0] ?? "").pop()?.text ?? "").classes;
    const nearOf = (ns: readonly string[]): string[] => [...new Set(ns.flatMap((n) => nearest(n, pool, (x) => strip(x).replace(/^_/, "").replace(/^\./, ""))))].slice(0, 3);
    const near = nearOf(names);
    const where = answering.length === 1 ? `the ${answering[0]!.island === undefined ? "theme" : "island"} ${answering[0]!.theme}` : `the themes ${some(answering.map((i) => i.theme), 6)}`;
    const hint = "the printed names are in manifest.json (refract build); refract check --list shows the tokens";
    if (answers.length === 0) {
      const elements = new Set(indexes.flatMap((i) => i.model.rules.filter((r) => r.owner.kind === "global").map((r) => r.owner.path.replace(/^globals\.elements\./, ""))));
      const element = names.find((n) => elements.has(n.replace(/^\./, ""))) ?? (flags.selector !== undefined && elements.has(flags.selector.trim()) ? flags.selector.trim() : undefined);
      const label = names.map((n) => (flags.variable === undefined && !isClassList ? `.${n}` : n)).join(", ") || (flags.selector ?? "");
      const problem =
        element !== undefined
          ? `${element} is a global element of the theme: global elements are not explainable yet (their rules print with the globals, not as a part)`
          : flags.variable !== undefined
            ? `no variable called ${flags.variable} in ${where}`
            : `${isClassList || names.length > 0 ? "no class" : "no class in the selector, so no part"} called ${label} in ${where}`;
      // nothing matched: a usage error (exit 2), no result; the nearest names are in the fix
      return stop([...loaded, usage(problem, near.length > 0 ? `nearest: ${near.join(", ")}` : hint)], 2);
    }
    // a class list answers the classes it can: a warning each for the rest, the nearest names in `result.nearest`, exit 0 (1 when a theme has an error)
    for (const n of unmatched) {
      const nn = nearOf([n]);
      warnings.push({ code: "cli.usage", level: "warning", path: "", problem: `no class called ${n} in ${where}`, fix: nn.length > 0 ? `nearest: ${nn.join(", ")}` : hint });
    }
    nearestAll = near;
  }
  const several = project.themes.filter((t) => t.island === undefined).length > 1 || answers.some((a) => a.island !== undefined);
  // exit 0 when something is answered; 1 when any loaded message is an error (so `ok: true` never sits beside an error, as in core), the answers of the themes that built kept
  const code = loaded.some((m) => m.level === "error") ? 1 : 0;
  if (json) {
    o.stdout.write(`${JSON.stringify(envelope("explain", code, [...loaded, ...warnings], { themes, answers, ...(nearestAll.length > 0 && { nearest: nearestAll }) }, { ...ran, cwd: o.cwd }))}\n`);
  } else {
    for (const a of answers) for (const l of answerText(a, several)) o.stdout.write(`${l}\n`);
    for (const t of themes) if (t["built"] === false) o.stderr.write(`theme ${String(t["theme"])}: did not build\n`);
    for (const m of [...fatal(loaded), ...warnings]) o.stderr.write(`${problemLine(m)}\n`);
  }
  return code;
}
