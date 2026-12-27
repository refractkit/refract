// The canonical condition (ADR 0001 decision 2; ADR 0004 decision 6): `parseIf` turns the raw theme's `if` object into a
// model `Condition`, `canonicalize` puts any condition in its one form, `conditionKey` is the identity string. Pure functions
// over plain data, shared by token `when` entries and rule `when` entries.
import { formatMessage } from "../messages/index.js";
import type { Message } from "../messages/index.js";
import type { Condition as RawIf, TokenCondition as RawTokenIf } from "../types/raw-theme.generated.js";
import type { Condition, Env, Range, StateSet, Subject, Within, Mut } from "./types.js";
import { isObj } from "../is-obj.js";
import { canonBound } from "../grammar/width-key.js";

/** The key order of a canonical condition: the grammar's `if` keys (checked against `grammar/conditions.ts` by a test), then `pseudo`. */
export const MODEL_CONDITION_KEYS = ["state", "aria", "axis", "mode", "at", "container", "data", "env", "has", "within", "pseudo"] as const;
const SUBJECT_KEYS = ["part", "state", "aria", "axis"] as const;
const WITHIN_KEYS = [...SUBJECT_KEYS, "has", "depth", "disabled"] as const;
/** The grammar's closed `env` list (`ENV` in `grammar/conditions.ts`; a test holds the two equal). */
export const ENV_NAMES = ["reduced-motion", "motion-safe", "forced-colors", "more-contrast", "print"] as const;

/** What `parseIf` and `canonicalize` throw: a `Message` (error level, raw-theme-style path) that is also an `Error`. */
export class ConditionError extends Error {
  readonly info: Message;
  constructor(info: Message) {
    super(formatMessage(info));
    this.name = "ConditionError";
    this.info = info;
  }
}
const fail = (path: string, problem: string, fix: string, code = "shape.wrong-form"): never => {
  throw new ConditionError({ code, level: "error", path, problem, fix });
};

type Dict = Record<string, unknown>;
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const sortedUnique = (xs: readonly string[]): string[] => [...new Set(xs)].sort(cmp);
const entries = <V>(o: Readonly<Record<string, V | undefined>>): [string, V][] =>
  Object.entries(o).filter((e): e is [string, V] => e[1] !== undefined).sort(([a], [b]) => cmp(a, b));
const nonEmpty = (o: object): boolean => Object.keys(o).length > 0;
/** Canonical scalars are strings: `2` is `"2"`, `true` is `"true"`. */
const str = (x: unknown): string => String(x);

export interface CanonicalOptions {
  /** The component a condition is read in (`button`): an unqualified `within.part` or `has.part` (`"root"`) becomes `button.root`. */
  component?: string;
}
const qualify = (part: string, o: CanonicalOptions): string => (o.component !== undefined && !part.includes(".") ? `${o.component}.${part}` : part);

function checkKeys(path: string, v: object, allowed: readonly string[]): void {
  for (const k of Object.keys(v)) if ((v as Dict)[k] !== undefined && !allowed.includes(k)) fail(`${path}.${k}`, `${k} is not a condition key here`, `use one of: ${allowed.join(", ")}`, "shape.unknown-key");
}

function canonRange(path: string, r: Range): Range {
  checkKeys(path, r, ["only", "min", "max"]);
  const out: Mut<Range> = {};
  if (r.only !== undefined) out.only = r.only;
  // a literal width is written as px, whatever it was written as (Q1029): one condition for one width
  const bound = (b: string): string => (path === "if.at" ? canonBound(b) : b);
  if (r.min !== undefined) out.min = bound(r.min);
  if (r.max !== undefined) out.max = bound(r.max);
  return out;
}
const envKey = (e: Env): string => (typeof e === "string" ? e : `dir:${e.dir}`);
const canonEnv = (xs: readonly Env[]): Env[] => {
  const by = new Map(xs.map((e) => [envKey(e), typeof e === "string" ? e : { dir: e.dir }] as const));
  return [...by.keys()].sort(cmp).map((k) => by.get(k)!);
};
/** String maps (aria, axis, data): undefined members dropped, values strings, keys sorted. */
const canonStrings = (o: Readonly<Record<string, unknown>>): Record<string, string> => Object.fromEntries(entries(o).map(([k, v]) => [k, str(v)]));

/** One form of a state set: sorted unique lists; one-of-one folds into `all`; an `any` that an `all` member already satisfies is dropped. */
function canonState(path: string, s: StateSet): StateSet | undefined {
  checkKeys(path, s, ["all", "any", "not"]);
  let all = sortedUnique(s.all ?? []);
  let any = sortedUnique(s.any ?? []);
  const not = sortedUnique(s.not ?? []);
  if (any.length === 1) {
    all = sortedUnique([...all, ...any]);
    any = [];
  }
  if (any.some((x) => all.includes(x))) any = [];
  const both = all.find((x) => not.includes(x));
  if (both !== undefined) fail(path, `state ${both} is both required and negated, so the condition can never hold`, `drop ${both} from all or from not`);
  const out: Mut<StateSet> = {};
  if (all.length) out.all = all;
  if (any.length) out.any = any;
  if (not.length) out.not = not;
  return nonEmpty(out) ? out : undefined;
}

/** The one subject form for `has`, `within` and `within.has`. */
function canonSubject(path: string, s: Subject, o: CanonicalOptions, extra: readonly string[] = []): Subject {
  checkKeys(path, s, [...SUBJECT_KEYS, ...extra]);
  const out: Mut<Subject> = {};
  if (s.part !== undefined) out.part = qualify(s.part, o);
  const state = s.state && canonState(`${path}.state`, s.state);
  if (state) out.state = state;
  if (s.aria) {
    const a = canonStrings(s.aria);
    if (nonEmpty(a)) out.aria = a;
  }
  if (s.axis) {
    const a = canonStrings(s.axis);
    if (nonEmpty(a)) out.axis = a;
  }
  return out;
}
function canonWithin(path: string, w: Within, o: CanonicalOptions): Within {
  const base = canonSubject(path, { ...w, part: w.part }, o, ["has", "depth", "disabled"]);
  const out: Mut<Within> = { ...base, part: base.part ?? qualify(w.part, o) };
  if (w.has) {
    const h = canonSubject(`${path}.has`, w.has, o);
    if (nonEmpty(h)) out.has = h;
  }
  if (w.depth !== undefined) out.depth = w.depth;
  if (w.disabled) out.disabled = true;
  return out;
}

/**
 * The one form of a condition: keys in `MODEL_CONDITION_KEYS` order; state lists, env and every name list sorted and unique; record
 * keys sorted; scalars as strings; `undefined` members and empty parts dropped; the same subject form at the top, in `has`, in
 * `within` and in `within.has`; `component` qualifies a part name. Throws a `ConditionError` on an unknown key or a state that is
 * both required and negated. Idempotent. A `within`'s `depth` stays (a print setting of the read); `conditionKey` leaves it out.
 */
export function canonicalize(c: Condition, options: CanonicalOptions = {}): Condition {
  checkKeys("if", c, MODEL_CONDITION_KEYS);
  const out: Dict = {};
  const state = c.state && canonState("if.state", c.state);
  if (state) out.state = state;
  if (c.aria) {
    const a = canonStrings(c.aria);
    if (nonEmpty(a)) out.aria = a;
  }
  if (c.axis) {
    const a = canonStrings(c.axis);
    if (nonEmpty(a)) out.axis = a;
  }
  if (c.mode) {
    const m = Object.fromEntries(entries(c.mode));
    if (nonEmpty(m)) out.mode = m;
  }
  if (c.at) {
    const at = canonRange("if.at", c.at);
    if (nonEmpty(at)) out.at = at;
  }
  if (c.container) {
    const cs = Object.fromEntries(entries(c.container).map(([k, r]) => [k, canonRange(`if.container.${k}`, r)]));
    if (nonEmpty(cs)) out.container = cs;
  }
  if (c.data) {
    const d = canonStrings(c.data);
    if (nonEmpty(d)) out.data = d;
  }
  if (c.env?.length) out.env = canonEnv(c.env);
  if (c.has) {
    const h = canonSubject("if.has", c.has, options);
    if (nonEmpty(h)) out.has = h;
  }
  if (c.within) out.within = canonWithin("if.within", c.within, options);
  if (c.pseudo !== undefined) out.pseudo = c.pseudo;
  return out as Condition;
}

const withoutDepth = (c: Condition): Condition => {
  if (!c.within || c.within.depth === undefined) return c;
  const { depth: _depth, ...rest } = c.within;
  return { ...c, within: rest };
};

/**
 * A stable string for a condition: equal conditions give equal keys, whatever the order they were written in and whether a
 * shorthand or its expansion was used. `within.depth` is not part of it. `mode` and `axis` are separate keys in the string, so
 * `mode: { size }` and `axis: { size }` differ. The merge key everywhere (ADR 0001 decision 2); never decides a winner.
 */
export const conditionKey = (c: Condition, options: CanonicalOptions = {}): string => JSON.stringify(withoutDepth(canonicalize(c, options)));

// ---- parseIf: the raw `if` object -> a Condition

const list = (path: string, v: unknown, what: string): string[] => {
  if (!Array.isArray(v) || v.length === 0) return fail(path, `is an empty or non-list value; it needs at least one ${what}`, `write ${what} or a list of them`, "shape.empty");
  return v.map((x, i) => (typeof x === "string" && x !== "" ? x : fail(`${path}[${i}]`, `is not a ${what}`, `write a ${what} as a string`)));
};
const name = (path: string, v: unknown, what: string): string => (typeof v === "string" && v !== "" ? v : fail(path, `is not a ${what}`, `write a ${what} as a string`));

function parseRange(path: string, v: unknown, what: string): Range {
  if (typeof v === "string" && v !== "") return { min: v };
  if (!isObj(v)) return fail(path, `is not a ${what} range`, `write a ${what} name, { max }, { only } or { min, max }`);
  checkKeys(path, v, ["only", "min", "max"]);
  const has = (k: string): boolean => v[k] !== undefined;
  const ok = (has("only") && !has("min") && !has("max")) || (has("min") && has("max") && !has("only")) || (has("max") && !has("min") && !has("only"));
  if (!ok) return fail(path, "is not one of the range forms", `write { max }, { only } or { min, max }; a lone min is written as the name itself`, has("only") || has("min") || has("max") ? "shape.wrong-form" : "shape.empty");
  const out: Mut<Range> = {};
  for (const k of ["only", "min", "max"] as const) if (has(k)) out[k] = name(`${path}.${k}`, v[k], what);
  return out;
}
/** `aria` / `data`: a name (a list of names), or name to value. A bare aria name is `"true"`; a bare data name is `""` (present). */
function parseAttrs(path: string, v: unknown, bare: string): Record<string, string> {
  if (typeof v === "string" || Array.isArray(v)) return Object.fromEntries((typeof v === "string" ? [name(path, v, "attribute name")] : list(path, v, "attribute name")).map((n) => [n, bare]));
  if (!isObj(v) || !nonEmpty(v)) return fail(path, "is not an attribute name, a list of names or name to value", "write a name, a list or { name: value }", "shape.empty");
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, name(`${path}.${k}`, x, "value")]));
}
function parseAxis(path: string, v: unknown): Record<string, string> {
  if (!isObj(v) || !nonEmpty(v)) return fail(path, "is not axis to value", "write { axis: value }", "shape.empty");
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === "string" || typeof x === "number" || x === true ? str(x) : fail(`${path}.${k}`, "is not a string, a number or true", "write the axis value")]));
}
/** `state`: a name, a list (all of them) or `{ any: [...] }` (one of them). */
function parseState(path: string, v: unknown): StateSet {
  if (typeof v === "string") return { all: [name(path, v, "state name")] };
  if (Array.isArray(v)) return { all: list(path, v, "state name") };
  if (isObj(v)) {
    checkKeys(path, v, ["any"]);
    return { any: list(`${path}.any`, v.any, "state name") };
  }
  return fail(path, "is not a state name, a list or { any: [...] }", "write a name, a list of names or { any: [...] }");
}
function parseSubject(path: string, v: unknown, allowed: readonly string[]): Subject & Dict {
  if (!isObj(v)) return fail(path, "is not an object", "write { part?, state?, aria?, axis? }");
  if (!nonEmpty(v)) return fail(path, "is empty", "name what it reads", "shape.empty");
  checkKeys(path, v, allowed);
  const out: Dict = {};
  if (v.part !== undefined) out.part = name(`${path}.part`, v.part, "part name");
  if (v.state !== undefined) out.state = parseState(`${path}.state`, v.state);
  if (v.aria !== undefined) out.aria = parseAttrs(`${path}.aria`, v.aria, "true");
  if (v.axis !== undefined) out.axis = parseAxis(`${path}.axis`, v.axis);
  return out;
}
function parseEnv(path: string, v: unknown): Env[] {
  const one = (e: unknown, p: string): Env => {
    if (typeof e === "string" && (ENV_NAMES as readonly string[]).includes(e)) return e;
    if (isObj(e) && Object.keys(e).length === 1 && (e.dir === "rtl" || e.dir === "ltr")) return { dir: e.dir };
    return fail(p, "is not an environment condition", `write one of ${ENV_NAMES.join(", ")} or { dir: "rtl" | "ltr" }`);
  };
  if (Array.isArray(v)) {
    if (!v.length) return fail(path, "is an empty list", "write an environment condition", "shape.empty");
    return v.map((e, i) => one(e, `${path}[${i}]`));
  }
  return [one(v, path)];
}

/**
 * The raw theme's `if` object (what `and(...)` and the builders return is the same data) as a canonical `Condition`. Shared by a
 * token's `when` entries (`at` only) and a rule's. Names (states, aliases, modes, axes, breakpoints) are kept as written: that they
 * exist is the validator's. It does **not** assume validated input: it throws a `ConditionError` (a `Message` with the path under `if`)
 * for a key, range form, empty list or object, non-string name, `depth` that is not an integer >= 1, `disabled` that is not boolean,
 * `env` outside the closed list, `has` inside `has`, or a non-object. `component` qualifies `within.part` and `has.part`.
 */
export function parseIf(raw: RawIf | RawTokenIf, options: CanonicalOptions = {}): Condition {
  if (!isObj(raw)) return fail("if", "is not a condition object", "write an object such as { state: \"hover\" }");
  const out: Dict = {};
  checkKeys("if", raw, MODEL_CONDITION_KEYS.filter((k) => k !== "pseudo"));
  for (const [key, x] of Object.entries(raw)) {
    const path = `if.${key}`;
    if (x === undefined) continue;
    switch (key) {
      case "state": out.state = parseState(path, x); break;
      case "aria": out.aria = parseAttrs(path, x, "true"); break;
      case "data": out.data = parseAttrs(path, x, ""); break;
      case "axis": out.axis = parseAxis(path, x); break;
      case "mode":
        if (!isObj(x) || !nonEmpty(x)) fail(path, "is not mode to value", "write { mode: value }", "shape.empty");
        out.mode = Object.fromEntries(Object.entries(x as Dict).map(([k, m]) => [k, m === true ? true : name(`${path}.${k}`, m, "mode value")]));
        break;
      case "at": out.at = parseRange(path, x, "breakpoint"); break;
      case "container":
        if (!isObj(x) || !nonEmpty(x)) fail(path, "is not container name to size", "write { card: \"md\" }", "shape.empty");
        out.container = Object.fromEntries(Object.entries(x as Dict).map(([k, r]) => [k, parseRange(`${path}.${k}`, r, "container size")]));
        break;
      case "env": out.env = parseEnv(path, x); break;
      case "has": out.has = parseSubject(path, x, SUBJECT_KEYS); break;
      case "within": {
        const w = parseSubject(path, x, WITHIN_KEYS);
        const r = x as Dict;
        if (typeof w.part !== "string") fail(path, "does not name a part", "write within: { part: \"root\", ... }", "shape.missing-key");
        if (r.has !== undefined) w.has = parseSubject(`${path}.has`, r.has, SUBJECT_KEYS);
        if (r.depth !== undefined) {
          if (typeof r.depth !== "number" || !Number.isInteger(r.depth) || r.depth < 1) fail(`${path}.depth`, "is not an integer of 1 or more", "write depth: 2", "shape.out-of-range");
          w.depth = r.depth as number;
        }
        if (r.disabled !== undefined) {
          if (typeof r.disabled !== "boolean") fail(`${path}.disabled`, "is not true or false", "write disabled: true");
          if (r.disabled) w.disabled = true;
        }
        out.within = w;
        break;
      }
    }
  }
  return canonicalize(out as Condition, options);
}

// ---- the short condition string (conventions C13, Q232; step 141)

const kebabState = (s: string): string => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const rangeText = (r: Range): string =>
  r.only !== undefined ? `only-${r.only}` : r.min !== undefined && r.max !== undefined ? `${r.min}-to-${r.max}` : r.max !== undefined ? `max-${r.max}` : String(r.min);
const pairs = (m: Readonly<Record<string, string | true>> | undefined, f: (k: string, v: string | true) => string): string[] =>
  Object.keys(m ?? {}).sort().map((k) => f(k, m![k]!));

export interface TextOptions {
  /** The component the condition is read in: its own parts print unqualified (`within(root/hover)`). */
  readonly component?: string;
  /** A state's rank for "states in state order" (band, then position); code point when absent. */
  readonly rank?: (state: string) => number;
  /** The axes registry: an on/off axis (`values: [true]`) prints its name alone (`elevated`); without it every axis prints `name=value`. */
  readonly axes?: Readonly<Record<string, Readonly<Record<string, { readonly values: readonly unknown[] }>>>>;
}
/** The form to write for a condition made of states alone (`state: ["first", "odd"]`, states in state order); the short string for any other. */
export function conditionWriteForm(c: Condition, o: TextOptions = {}): string {
  const st = c.state;
  const stateOnly = st?.all !== undefined && st.all.length > 1 && !st.any && !st.not?.length && c.pseudo === undefined && conditionText(c) === conditionText({ state: st } as Condition);
  if (!stateOnly) return conditionText(c, o);
  const names = [...st.all!].sort((a, b) => (o.rank ? o.rank(a) - o.rank(b) : 0) || (a < b ? -1 : a > b ? 1 : 0));
  return `state: [${names.map((n) => JSON.stringify(n)).join(", ")}]`;
}
/**
 * A condition as its C13 short string, keys in C10 order joined by `:` (`kind=soft:hover`, `within(root/hover)`, `md-to-lg`,
 * `any(hover,focus-within)`, `hover::before`); `base` for no condition. For messages and the manifest, never an identity (C12).
 */
export function conditionText(c: Condition, o: TextOptions = {}): string {
  const part = (p: string): string => (o.component !== undefined && p.startsWith(`${o.component}.`) ? p.slice(o.component.length + 1) : p);
  const byRank = (xs: readonly string[]): string[] => [...xs].sort((a, b) => (o.rank ? o.rank(a) - o.rank(b) : 0) || (a < b ? -1 : a > b ? 1 : 0));
  const states = (s: StateSet | undefined): string[] => [
    ...byRank(s?.all ?? []).map(kebabState),
    ...(s?.any ? [`any(${byRank(s.any).map(kebabState).join(",")})`] : []),
    ...(s?.not?.length ? [`not(${byRank(s.not).map(kebabState).join(",")})`] : []),
  ];
  const onOff = (comp: string | undefined, a: string): boolean => {
    const v = comp !== undefined ? o.axes?.[`components.${comp}`]?.[a]?.values : undefined;
    return v !== undefined && v.length === 1 && v[0] === true;
  };
  const axisTerms = (m: Subject["axis"], comp: string | undefined) => pairs(m, (k, v) => (onOff(comp, k) && String(v) === "true" ? k : `${k}=${v}`));
  const subject = (s: Subject): string[] => [
    ...pairs(s.aria, (k, v) => (v === "true" ? `aria-${k}` : `aria-${k}=${v}`)),
    ...axisTerms(s.axis, s.part?.includes(".") ? s.part.split(".")[0] : o.component),
    ...states(s.state),
    ...((s as Within).has ? [`has(${inner((s as Within).has!)})`] : []),
    // a read that keeps a disabled subject (A0004.4) is another identity: its string says so (Q877)
    ...((s as Within).disabled ? ["with-disabled"] : []),
  ];
  const inner = (s: Subject): string => {
    const t = subject(s).join(":");
    return s.part !== undefined ? (t ? `${part(s.part)}/${t}` : part(s.part)) : t;
  };
  const terms: string[] = [
    ...(c.at ? [rangeText(c.at)] : []),
    ...Object.keys(c.container ?? {}).sort().map((n) => `@${n}/${rangeText(c.container![n]!)}`),
    ...pairs(c.data as Readonly<Record<string, string | true>> | undefined, (k, v) => (v === "" || v === true ? `data-${k}` : `data-${k}=${v}`)),
    ...pairs(c.aria, (k, v) => (v === "true" ? `aria-${k}` : `aria-${k}=${v}`)),
    ...axisTerms(c.axis, o.component),
    ...pairs(c.mode as Readonly<Record<string, string | true>> | undefined, (k, v) => (v === true ? `mode.${k}` : `mode.${k}=${v}`)),
    ...states(c.state),
    ...(c.env ?? []).map((e) => (typeof e === "string" ? e : e.dir)),
    ...(c.has ? [`has(${inner(c.has)})`] : []),
    ...(c.within ? [`within(${inner(c.within)})`] : []),
  ];
  const text = terms.join(":");
  return c.pseudo !== undefined ? `${text}::${c.pseudo}` : text || "base";
}
