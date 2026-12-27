// A number in a rule's `css` takes the unit its property's kind says (ADR 0002 decision 13, Q560, Q629, Q630), once here, so every printer sees the same text. A build step, not the lowering's:
// the query bundle shares the lowering and is budgeted. React's rule is `printCssNumber`'s: px by default, bare when the property is unitless (`UNITLESS`). The unit comes from the catalogue, not
// from names: a property of kind `time` is ms, a `length` takes its slot's unit (the catalogue entry's first domain: the token's written `unit`, else the slot's default, which is how `fontSize` is rem
// and `letterSpacing` em), anything else px. A zero length stays the bare number (`margin: 0`, React's rule, the goldens'); a zero time is `0ms`. A property that takes no number (an angle, a
// function) keeps its number: the validator reports it. A number inside a `join` takes the declaration's property rule, and a number in `vars` stays bare (its readers decide: `value.unitless-var`).
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { cssNumberProblem, printCssNumber, UNITLESS } from "../kinds.js";
import type { Catalogue } from "../catalogue.js";
import type { Entry } from "../model/components.js";
import type { Declaration, Expr, LengthUnit } from "../model/types.js";
import { isPlain } from "../schema/index.js";

type Dict = Record<string, unknown>;

/** What turns a number into text: the theme's `rootSize`, the catalogue, the slot units (a written `unit` beats the slot's default) and the raw theme the written ones are read from. */
export interface NumberEnv {
  readonly rootSize: number;
  readonly catalogue: Catalogue;
  readonly defaults: Readonly<Record<string, string>>;
  readonly raw: Dict;
  /** The unit each kind with written units holds its numbers in (a kind's `units.base`): a number on a property of such a kind prints in it. */
  readonly unitOf?: Readonly<Record<string, string>>;
}

const msg = (code: Code, path: string, problem: string, fix: string): Message => ({ code, level: CODES[code].level, path, problem, fix });

/** The unit a number prints in for `property`: ms for a time, a length's slot unit, else px. */
function unitFor(property: string, env: NumberEnv): string {
  const entry = env.catalogue.entries[property];
  const held = entry?.kind === undefined ? undefined : env.unitOf?.[entry.kind];
  if (held !== undefined) return held;
  const domain = entry?.kind === "length" ? entry.domains?.[0] : undefined;
  if (domain === undefined) return "px";
  let at: unknown = env.raw;
  for (const k of domain.split(".")) at = isPlain(at) ? (at as Dict)[k] : undefined;
  const written = isPlain(at) ? (at as Dict)["unit"] : undefined;
  return typeof written === "string" ? written : (env.defaults[domain] ?? "px");
}

/** A number as the literal it prints as: a typed length, or the time's text; a zero length and a unitless property keep the number. */
function unitLiteral(property: string, n: number, env: NumberEnv, found: Message[], path: string): Expr {
  const bare: Expr = { kind: "literal", value: { kind: "number", value: n } };
  if (property.startsWith("--") || UNITLESS.has(property) || cssNumberProblem(property) !== undefined) return bare;
  const unit = unitFor(property, env);
  const text = printCssNumber(property, n, { rootSize: env.rootSize, propertyUnits: { [property]: unit } });
  const m = /^(-?[0-9.]+)(px|rem|em)$/.exec(text);
  if (n === 0 && m) return bare;
  if (unit === "ms" && n > 0 && n < 1) found.push(msg("value.time-small", path, `${n} is ${n}ms`, `write "${n}s" for seconds, or ${Math.round(n * 1e7) / 1e4}`));
  return { kind: "literal", value: m ? { kind: "length", value: Number(m[1]), unit: m[2] as LengthUnit } : { kind: "string", value: text } };
}

/** An expression with each bare number in it (a `join` argument, at any depth) turned into the text it prints as. */
function inExpr(property: string, e: Expr, env: NumberEnv, found: Message[], path: string): Expr {
  if (e.kind === "literal") return e.value.kind === "number" && typeof e.value.value === "number" ? unitLiteral(property, e.value.value, env, found, path) : e;
  if (e.kind === "derive" && e.fn === "join") {
    const args = e.args.map((a) => inExpr(property, a, env, found, path));
    return args.some((a, i) => a !== e.args[i]) ? { ...e, args } : e;
  }
  return e;
}

/** The entries with each number in a declaration printed with its unit, and what that found (a small time). */
export function withUnits(entries: readonly Entry[], env: NumberEnv): { entries: Entry[]; messages: Message[] } {
  const messages: Message[] = [];
  const out = entries.map((e) => {
    const declarations = e.declarations.map((d): Declaration => {
      const value = inExpr(d.property, d.value, env, messages, d.source);
      return value === d.value ? d : { ...d, value };
    });
    return declarations.some((d, i) => d !== e.declarations[i]) ? { ...e, declarations } : e;
  });
  return { entries: out, messages };
}

/** The `local` reads in an expression: each variable path with the property that reads it. */
function reads(e: Expr, property: string, into: Map<string, Set<string>>): void {
  if (e.kind === "local") into.set(e.path, (into.get(e.path) ?? new Set<string>()).add(property));
  else if (e.kind === "derive") for (const a of e.args) reads(a, property, into);
}

/** A number in a `vars` entry that a property needing a unit reads: the variable would print bare, which CSS drops. A variable read only by unitless properties stays bare. */
export function unitlessVars(entries: readonly Entry[]): Message[] {
  const readers = new Map<string, Set<string>>();
  for (const e of entries) for (const d of e.declarations) if (!d.property.startsWith("--")) reads(d.value, d.property, readers);
  const out: Message[] = [];
  for (const e of entries)
    for (const d of e.declarations) {
      if (!d.property.startsWith("--") || d.value.kind !== "literal" || d.value.value.kind !== "number") continue;
      const by = [...(readers.get(d.property.slice(2)) ?? [])].filter((p) => !UNITLESS.has(p));
      if (by.length === 0) continue;
      const name = d.source.split(".").pop()!;
      out.push(msg("value.unitless-var", d.source, `the variable ${name} is the number ${String(d.value.value.value)}, read by ${by.join(", ")}, which needs a unit`, `write ${name}: ${JSON.stringify(`${String(d.value.value.value)}px`)}`));
    }
  return out;
}
