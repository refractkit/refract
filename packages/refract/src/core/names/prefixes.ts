// Utility names, the condition prefixes (ADR 0007 decision 4's Conditions table, ADR 0012 decision 2; M2.5.T1.S6). `conditionPrefix` orders and spells a condition set canonically
// (one set, in any input order, gives one string), `cssEscape` is `CSS.escape` without a DOM (selectors escape the class, the manifest keeps it plain), and `checkUtilityPrefixes`
// is the shared-namespace check every build with utilities runs. Pure and core-internal.
import { CORE_STATES, PREFIX_WORD, STATE_ARIA } from "../grammar/conditions.js";
import type { Context, StateMember } from "../model/types.js";
import { BANDS } from "../model/types.js";
import { STANDARD_BREAKPOINTS } from "../model/context.js";
import { kebab } from "./kebab.js";

/** A width or container range: `md`, `max-md`, `only-md`, `md-to-lg` (`min` + `max`). */
export interface PrefixRange {
  readonly min?: string;
  readonly max?: string;
  readonly only?: string;
}
/** Attributes by name: `true` (or `""` for `data`, `"true"` for `aria`) is the bare form (`data-open`, `aria-busy`), a value `name=value` (`data-state=open`). */
export type PrefixAttributes = Readonly<Record<string, string | true>>;
/** What a utility's prefixes ask for. States are raw-theme names (camelCase; the kebab form is read too). */
export interface UtilityConditions {
  readonly at?: PrefixRange;
  /** Container name → range: `@card/md`. */
  readonly container?: Readonly<Record<string, PrefixRange>>;
  readonly data?: PrefixAttributes;
  readonly aria?: PrefixAttributes;
  /** Mode name → value (`theme: "dark"` prints `dark`); an on/off mode's `true` prints its name. */
  readonly mode?: Readonly<Record<string, string | true>>;
  /** An ancestor marked `data-<prefix>-group`: `group-hover`, `group-data-state=open`. Never env or print. */
  readonly group?: { readonly state?: readonly string[]; readonly data?: PrefixAttributes; readonly aria?: PrefixAttributes };
  readonly state?: readonly string[];
  readonly print?: true;
  readonly dir?: "rtl" | "ltr";
  readonly env?: readonly string[];
}
/** What the prefixes are read against: the theme's names. `prefixNamespace(context)` builds it from the model's context. */
export interface PrefixNamespace {
  readonly breakpoints: readonly string[];
  /** Container name → its size names. */
  readonly containers?: Readonly<Record<string, readonly string[]>>;
  /** Mode name → its values (an on/off mode: none). */
  readonly modes?: Readonly<Record<string, readonly string[]>>;
  /** Every state, core and alias, in state order (band, then position). */
  readonly states?: readonly string[];
  /** A `data-…`/`aria-…` prefix → the state that holds it as an unguarded member (`aria-pressed` → `pressed`): it is written by the state's name. */
  readonly members?: Readonly<Record<string, string>>;
}
export interface PrefixError {
  readonly problem: string;
  readonly fix: string;
}

/** The utility env values (ADR 0004's `env`), sorted alphabetically when several apply. */
export const PREFIX_ENV = ["forced-colors", "more-contrast", "reduced-motion"] as const;
const q = (s: string): string => JSON.stringify(s);
const attr = (kind: "data" | "aria", k: string, v: string | true): string => (v === true || v === "" || (kind === "aria" && v === "true") ? `${kind}-${kebab(k)}` : `${kind}-${kebab(k)}=${v}`);

/** Each unguarded `data`/`aria` member of one attribute as its prefix form → the state (`{ data: { state: "open" } }` in `open` → `data-state=open`), plus the core states' aria forms. */
export function stateMembers(states: Context["vocabulary"]["states"]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, s] of Object.entries(STATE_ARIA)) {
    const [a, v] = k.split("=") as [string, string];
    out[attr("aria", a, v)] = s;
  }
  for (const s of states)
    if (s.guard === undefined)
      for (const m of s.members ?? [])
        for (const kind of ["data", "aria"] as const) {
          const x = (m as StateMember)[kind];
          // a record of several attributes is one member that holds all of them: no single prefix equals it
          if (x !== undefined)
            for (const [a, v] of typeof x === "string" ? [[x]] : Array.isArray(x) ? x.map((a) => [a]) : Object.keys(x).length < 2 ? Object.entries(x) : [])
              out[attr(kind, a!, v ?? true)] ??= s.name;
        }
  return out;
}

/** `data-state=open` or `group-aria-busy` written where a state holds that attribute: the state's name (`open`, `group-busy`) is the one spelling. */
const memberIssue = (v: string, members: Readonly<Record<string, string>> | undefined): PrefixError | undefined => {
  const m = /^(group-)?(data|aria)-([^=]+)=?(.*)$/.exec(v);
  const s = m && members?.[attr(m[2] as "data", m[3]!, m[4] || true)];
  return s ? { problem: `${q(v)} is a member of the state ${s}`, fix: `write ${q((m![1] ?? "") + kebab(s))}` } : undefined;
};
/** The states in state order (band, then position): what both callers read members and ranks against. */
const ordered = (c: Pick<Context, "vocabulary">): Context["vocabulary"]["states"] => [...c.vocabulary.states].sort((a, b) => BANDS.indexOf(a.band) - BANDS.indexOf(b.band) || a.position - b.position);
/** Names the utility prefixes spell differently from CSS: the Tailwind spellings a newcomer guesses. */
const ENV_HINT: Record<string, string> = { "motion-reduce": "reduced-motion", "contrast-more": "more-contrast" };
/** The theme's breakpoint names: declared, or the implied standard set when none is declared (Q1385). */
const breakpointsOf = (c: Pick<Context, "breakpoints">): string[] => (c.breakpoints.length > 0 ? c.breakpoints.map((b) => b.name) : Object.keys(STANDARD_BREAKPOINTS));
/** The namespace of a model's context: breakpoints, containers with their sizes, modes with their values, states in state order and their members. */
export function prefixNamespace(c: Pick<Context, "breakpoints" | "containers" | "modes" | "vocabulary">): PrefixNamespace {
  const states = ordered(c);
  return {
    breakpoints: breakpointsOf(c),
    containers: Object.fromEntries(c.containers.map((x) => [x.name, Object.keys(x.sizes)])),
    modes: Object.fromEntries(Object.entries(c.modes).map(([m, i]) => [m, i.kind === "values" ? i.values : []])),
    states: states.map((s) => s.name),
    members: stateMembers(states),
  };
}

/**
 * The canonical prefix string of a condition set (ADR 0007 decision 4): `at`, container, `data`, `aria`, mode, group, state, `print`/`dir`, env, joined by `:`, several keys of one kind
 * alphabetical and states in state order. A `data-…`/`aria-…` form a state holds is written by the state's name (`aria-pressed` → `pressed`); a mode value is bare unless it is also a
 * breakpoint, a container size, a state, an env value or another mode's value, then `name=value` (`size=sm`). `""` for no condition. Without a namespace: the standard breakpoints and the core states.
 */
export function conditionPrefix(c: UtilityConditions, ns: PrefixNamespace = { breakpoints: Object.keys(STANDARD_BREAKPOINTS), members: stateMembers([]) }): string | { readonly error: PrefixError } {
  const states = ns.states ?? CORE_STATES;
  let error: PrefixError | undefined;
  const fail = (problem: string, fix: string): string => ((error ??= { problem, fix }), "");
  const range = (r: PrefixRange, sizes: readonly string[], what: string): string => {
    for (const n of [r.min, r.max, r.only]) if (n !== undefined && !sizes.includes(n)) return fail(`${q(n)} is not ${what}`, `name one of ${sizes.join(", ") || "none declared"}`);
    if (r.only !== undefined) return r.min === undefined && r.max === undefined ? `only-${r.only}` : fail("only with min or max", "write only alone, or min and max");
    return r.min !== undefined && r.max !== undefined ? `${r.min}-to-${r.max}` : r.max !== undefined ? `max-${r.max}` : r.min !== undefined ? r.min : fail("an empty range", "write min, max or only");
  };
  const rank = (s: string, pre: string): number => {
    const i = states.findIndex((x) => kebab(x) === kebab(s));
    if (i < 0) {
      const env = PREFIX_ENV.includes(s as never);
      if (!env && !["print", "rtl", "ltr"].includes(s)) fail(`${q(s)} is not a state of this theme`, `name a core state or an alias declared in states`);
      else if (pre) fail(`group- never reads env or print (${s})`, "write the condition without group-");
      else if (env) fail(`${q(s)} is an env value, not a state`, "write it under env");
      else fail(`${q(s)} is not a state`, s === "print" ? "set print: true" : `set dir: ${q(s)}`);
    }
    return i;
  };
  // the attribute forms (a state's member is the state's name: an error), then the states in state order
  const read = (g: { state?: readonly string[]; data?: PrefixAttributes; aria?: PrefixAttributes }, pre = ""): string[] => {
    const terms: string[] = [];
    for (const kind of ["data", "aria"] as const)
      for (const k of Object.keys(g[kind] ?? {}).sort()) {
        const t = attr(kind, k, g[kind]![k]!);
        const e = memberIssue(pre + t, ns.members) ?? (t.includes(":") ? { problem: `${q(pre + t)} holds ":", which reads as two conditions`, fix: "write the value without a colon" } : undefined);
        if (e) fail(e.problem, e.fix);
        terms.push(t);
      }
    const sorted = [...new Set((g.state ?? []).map((s) => kebab(s)))].map((s) => [rank(s, pre), s] as const).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));
    return [...terms, ...sorted.map((x) => x[1])];
  };
  const modes = ns.modes ?? {};
  const taken = (v: string, own: string): boolean =>
    ns.breakpoints.includes(v) ||
    Object.values(ns.containers ?? {}).some((xs) => xs.includes(v)) ||
    states.some((s) => kebab(s) === v) ||
    (PREFIX_ENV as readonly string[]).concat("print", "rtl", "ltr").includes(v) ||
    Object.entries(modes).some(([m, vs]) => m !== own && (vs.some((x) => kebab(x) === v) || (vs.length === 0 && kebab(m) === v)));
  const own = read({ state: c.state, data: c.data, aria: c.aria });
  const isAttr = (t: string): boolean => /^(?:data|aria)-/.test(t);
  const terms = [
    ...(c.at ? [range(c.at, ns.breakpoints, "a breakpoint")] : []),
    ...Object.keys(c.container ?? {}).sort().map((n) => (ns.containers?.[n] === undefined ? fail(`${q(n)} is not a container`, `name one of ${Object.keys(ns.containers ?? {}).join(", ") || "none declared"}`) : `@${n}/${range(c.container![n]!, ns.containers[n]!, `a size of ${n}`)}`)),
    ...own.filter(isAttr),
    ...Object.keys(c.mode ?? {}).sort().map((m) => {
      const v = c.mode![m]!;
      const vs = modes[m];
      if (vs === undefined || (v === true ? vs.length > 0 : !vs.includes(v))) return fail(`${q(v === true ? m : `${m}=${v}`)} is not a mode value of this theme`, "name a mode and one of its values");
      const bare = v === true ? kebab(m) : kebab(v);
      return taken(bare, m) ? `${kebab(m)}=${v === true ? "on" : kebab(v)}` : bare;
    }),
    ...(c.group ? read(c.group, "group-").map((t) => `group-${t}`) : []),
    ...own.filter((t) => !isAttr(t)),
    ...(c.print ? ["print"] : []),
    ...(c.dir ? [c.dir] : []),
    ...[...new Set(c.env ?? [])].sort().map((e) => (PREFIX_ENV.includes(e as never) ? e : fail(`${q(e)} is not an env value`, ENV_HINT[e] ? `write ${q(ENV_HINT[e]!)}` : `write one of ${PREFIX_ENV.join(", ")}`))),
  ];
  return error !== undefined ? { error } : terms.join(":");
}

/** `CSS.escape` without a DOM (CSSOM's serialize-an-identifier): the class in a selector (`md\:p-md`); the manifest's class strings keep the plain name. */
export function cssEscape(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    const c = ch.charCodeAt(0);
    if (c === 0) out += "�";
    else if (c < 32 || c === 127 || (/\d/.test(ch) && (i === 0 || (i === 1 && s[0] === "-")))) out += `\\${c.toString(16)} `;
    else if (c >= 128 || /[\w-]/.test(ch)) out += i === 0 && ch === "-" && s.length === 1 ? "\\-" : ch;
    else out += `\\${ch}`;
  }
  return out;
}

/** One shared-namespace problem of a family's prefix list. */
export interface PrefixIssue extends PrefixError {
  readonly code: "name.clash" | "condition.one-spelling" | "name.reserved" | "name.invalid";
  readonly path: string;
}
/**
 * The shared-namespace errors of a theme's `utilities` (ADR 0007 decision 4, ADR 0012 decision 2): a family's bare mode value that is also a breakpoint, a container size, a core state, an env
 * value or another mode's value takes `name=value` (an alias against a mode value is the context's own error, Q417), and a `data-…`/`aria-…` state prefix equal to a state's member is
 * written by the state's name. Each names both and the fix.
 */
export function checkUtilityPrefixes(utilities: unknown, context: Context): PrefixIssue[] {
  const out: PrefixIssue[] = [];
  const members = stateMembers(ordered(context));
  // a name that prints like a condition prefix is two conditions with one name (`max-md` the breakpoint, `max-md` the range)
  const WHAT: Record<string, string> = { max: "max-<breakpoint>", only: "only-<breakpoint>", group: "group-<state>", data: "data-<attribute>", aria: "aria-<attribute>" };
  const word = (what: string, name: string, path: string): void => {
    const m = PREFIX_WORD.exec(kebab(name));
    if (m) out.push({ code: "name.reserved", path, problem: `${what} ${q(name)} prints as ${q(kebab(name))}, which is also the condition ${WHAT[m[1]!] ?? "<breakpoint>-to-<breakpoint>"}`, fix: "rename it" });
  };
  for (const b of breakpointsOf(context)) word("the breakpoint", b, `breakpoints.${b}`);
  for (const c of context.containers) for (const z of Object.keys(c.sizes)) word("the container size", z, `containers.${c.name}.sizes.${z}`);
  for (const [m, i] of Object.entries(context.modes)) {
    word("the mode", m, `modes.${m}`);
    if (i.kind === "values") i.values.forEach((v, j) => word("the mode value", v, `modes.${m}.values[${j}]`));
  }
  // every name a bare mode value may not be, with what it is
  const names: [string, string][] = [
    ...breakpointsOf(context).map((b): [string, string] => [b, "the breakpoint"]),
    ...context.containers.flatMap((c) => Object.keys(c.sizes).map((z): [string, string] => [z, `a size of the container ${c.name}`])),
    ...CORE_STATES.map((s): [string, string] => [kebab(s), "the core state"]),
    ...[...PREFIX_ENV, "print", "rtl", "ltr"].map((e): [string, string] => [e, "the env value"]),
    ...Object.entries(context.modes).flatMap(([m, i]) => (i.kind === "values" ? i.values.map((v): [string, string] => [kebab(v), `a value of the mode ${m}`]) : [])),
  ];
  for (const [family, f] of Object.entries(typeof utilities === "object" && utilities !== null ? (utilities as Record<string, { modes?: string[]; states?: string[] } | null>) : {})) {
    f?.modes?.forEach((v, i) => {
      const hit = names.filter(([n]) => n === kebab(v));
      const modes = hit.filter(([, w]) => w.startsWith("a value")).map(([, w]) => w.slice(20));
      if (!v.includes("=") && modes.length > 0 && hit.length > 1)
        out.push({ code: "name.clash", path: `utilities.${family}.modes[${i}]`, problem: `the mode value ${q(v)} of ${modes[0]} is also ${hit.find(([, w]) => w !== `a value of the mode ${modes[0]}`)![1]} ${q(v)}, and they share one namespace`, fix: `write ${modes.map((m) => q(`${m}=${v}`)).join(" or ")}` });
    });
    f?.states?.forEach((v, i) => {
      const path = `utilities.${family}.states[${i}]`;
      const e = memberIssue(v, members);
      if (e) out.push({ code: "condition.one-spelling", path, ...e });
      else if (/^(?:group-)?aria-[^=]+=true$/.test(v) && f.states!.includes(v.slice(0, -5))) out.push({ code: "condition.one-spelling", path, problem: `${q(v)} and ${q(v.slice(0, -5))} are one condition`, fix: `write ${q(v.slice(0, -5))}` });
      if (/=.*:/.test(v)) out.push({ code: "name.invalid", path, problem: `${q(v)} holds ":" in its value, which reads as two conditions`, fix: "write the value without a colon" });
    });
  }
  return out;
}
