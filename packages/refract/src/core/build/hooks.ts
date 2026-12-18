// Core calls the hooks (ADR 0008 decision 4), in one order, and never names a domain: the subsystem list is data given to `createBuild`.
//   step 4  `tokens` of each subsystem (registry order), then `generators`        — `runTokens`
//   step 5  `structures` of each subsystem, into the rules                          — `runStructures`
//   step 7  the build-report `checks`, on the finished model                         — `runChecks`
// (`schema` and `kinds` are data, read when the grammar is composed; `functions` apply when the values resolve, M1.T3.S8; `catalogue` is data the utilities read.)
// Each hook gets its own slice and a frozen copy of the context (plain data is copied and frozen; the two functions on the context are not): a hook that writes to either
// throws. A hook that throws is a broken subsystem: it becomes the error message `build.hook-failed` naming `<key>.<hook>` and the cause, never a rejected `build()`.
import { message } from "../messages/make.js";
import type { Message } from "../messages/index.js";
import { buildTokens } from "../model/tokens.js";
import type { Context, Rule, ThemeModel, Token } from "../model/types.js";
import { isPlain } from "../schema/builder.js";
import type { AnyNode } from "../schema/index.js";
import type { RawThemeInput } from "../types/index.js";
import { CORE_SUBSYSTEM } from "../registry.js";
import type { GeneratorSeed, HookContext, Slice, Subsystem } from "../subsystem.js";
import { slotData } from "../subsystem.js";
import { evaluateExpr } from "../functions/expression.js";
import type { FunctionTable, KindTable } from "../functions/evaluate.js";

/** A deep, frozen copy of plain data (objects, arrays, primitives): what a hook is given. Anything else is returned as it is. */
export function frozenCopy<T>(v: T): T {
  if (Array.isArray(v)) return Object.freeze(v.map((x) => frozenCopy(x))) as unknown as T;
  if (isPlain(v)) return Object.freeze(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, frozenCopy(x)]))) as T;
  return v;
}

const msg = message;

/** A hook that threw: carries which one. */
class HookFailure extends Error {
  constructor(readonly sub: string, readonly hook: string, cause: unknown) {
    super(`${sub}.${hook}: ${cause instanceof Error ? cause.message : String(cause)}`);
  }
}
const failed = (e: unknown): Message => {
  if (!(e instanceof HookFailure)) throw e;
  return msg("build.hook-failed", e.sub, `${e.message}`, `${e.sub} is a broken subsystem (a hook of it threw); this is not a fault in the theme: report it to the subsystem's author`);
};
/** Calls a hook; a throw is wrapped with the subsystem and the hook (`failed` turns it into the message). */
function call<T>(sub: Subsystem, hook: string, fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    throw new HookFailure(sub.key, hook, e);
  }
}

/** The slice of a subsystem in a merged theme, as a hook sees it. */
export const sliceOf = (merged: Readonly<Record<string, unknown>>, sub: Subsystem): Slice => frozenCopy((isPlain(merged[sub.key]) ? merged[sub.key] : {}) as Slice);

/** What a run of hooks needs beside the subsystems: the grammar the default walk reads. */
export interface HookEnv {
  grammar: AnyNode;
  context: Context;
  /** The default unit of the length slots (`unitDefaults`), for the walk a hook asks for. */
  units: Readonly<Record<string, string>>;
}

const inDomain = (key: string, path: string): boolean => path === key || path.startsWith(`${key}.`);
const domainOf = (path: string): string => path.split(".")[0]!;

/** The kinds of value a `tokens` hook or a generator may make: literals, references, derivations and structured values (ADR 0008 decision 3). */
const VALUE_KINDS: ReadonlySet<string> = new Set(["literal", "ref", "derive", "struct"]);

/** The context a hook gets. `walk` and `report` are the only functions on it. */
function contextOf(sub: Subsystem, slice: Slice, env: HookEnv, out: Message[]): HookContext {
  const settings = Object.fromEntries(Object.entries(sub.schema).filter(([k, sp]) => sp.tag === "setting" && slice[k] !== undefined).map(([k]) => [k, slice[k]]));
  const data = frozenCopy({ key: sub.key, settings, breakpoints: env.context.breakpoints, containers: env.context.containers, modes: env.context.modes, rootSize: env.context.rootSize });
  return Object.freeze({
    ...data,
    walk: (s: Slice): readonly Token[] => {
      const r = buildTokens({ [sub.key]: s } as unknown as RawThemeInput, env.context, { grammar: env.grammar, units: env.units });
      out.push(...r.messages);
      return r.tokens;
    },
    report: (m: Message): void => {
      out.push(m);
    },
  });
}

function checkMade(sub: Subsystem, hook: string, key: string, made: readonly Token[], taken: Set<string>): void {
  for (const t of made) {
    if (!inDomain(key, t.path)) throw new HookFailure(sub.key, hook, new Error(`the token "${t.path}" is not under ${key}; it may make tokens of that domain only`));
    if (taken.has(t.path)) throw new HookFailure(sub.key, hook, new Error(`the token "${t.path}" already exists`));
    if (!t.value || !VALUE_KINDS.has(t.value.kind)) throw new HookFailure(sub.key, hook, new Error(`the token "${t.path}" holds a "${t.value?.kind}" value; a token holds a literal, a reference, a derivation or a structured value`));
    taken.add(t.path);
  }
}

export interface Ran<T> {
  value: T;
  messages: Message[];
}

/**
 * Step 4. The default walk made `walked`; a subsystem with a `tokens` hook replaces its own domain's tokens with the hook's, in place (registry order is kept), and the
 * messages of the replaced walk are dropped. Then each token's generators are expanded by the generator its data selects (`curveOf`); the made tokens sit right after their
 * seed, under the seed's domain. A used generator key or curve with no generator is an error message.
 */
export function runTokens(subsystems: readonly Subsystem[], merged: Readonly<Record<string, unknown>>, env: HookEnv, walked: readonly Token[], walkMessages: readonly Message[]): Ran<Token[]> {
  const messages: Message[] = [];
  let tokens = [...walked];
  let kept = [...walkMessages];
  try {
    const hooked = subsystems.filter((s) => s.tokens);
    for (const sub of hooked) kept = kept.filter((m) => !inDomain(sub.key, m.path));
    for (const sub of hooked) {
      const slice = sliceOf(merged, sub);
      const made = call(sub, "tokens", () => sub.tokens!(slice, contextOf(sub, slice, env, messages)));
      checkMade(sub, "tokens", sub.key, made, new Set(tokens.filter((t) => !inDomain(sub.key, t.path)).map((t) => t.path)));
      const first = tokens.findIndex((t) => inDomain(sub.key, t.path));
      const rank = subsystems.findIndex((s) => s.key === sub.key);
      const later = (path: string): boolean => subsystems.findIndex((s) => inDomain(s.key, path)) > rank;
      const rest = tokens.filter((t) => !inDomain(sub.key, t.path));
      // in place: where its first walked token was, else before the first token of a later subsystem, else at the end
      const at = first >= 0 ? first : rest.findIndex((t) => later(t.path));
      const insert = at < 0 ? rest.length : at;
      tokens = [...rest.slice(0, insert), ...made, ...rest.slice(insert)];
    }
    tokens = expandGenerators(subsystems, merged, env, tokens, messages);
  } catch (e) {
    messages.push(failed(e));
  }
  return { value: tokens, messages: [...kept, ...messages] };
}

function expandGenerators(subsystems: readonly Subsystem[], merged: Readonly<Record<string, unknown>>, env: HookEnv, walked: Token[], messages: Message[]): Token[] {
  const all = [CORE_SUBSYSTEM, ...subsystems];
  const byKey = new Map<string, { sub: Subsystem; name: string; spec: NonNullable<Subsystem["generators"]>[string] }[]>();
  for (const sub of all) for (const [name, spec] of Object.entries(sub.generators ?? {})) byKey.set(spec.for, [...(byKey.get(spec.for) ?? []), { sub, name, spec }]);
  const tokens = [...walked];
  const taken = new Set(tokens.map((t) => t.path));
  const out: Token[] = [];
  const contexts = new Map<string, HookContext>();
  const ctxOf = (key: string): HookContext | undefined => {
    const sub = subsystems.find((s) => s.key === key);
    if (!sub) return undefined;
    let c = contexts.get(key);
    if (!c) contexts.set(key, (c = contextOf(sub, sliceOf(merged, sub), env, messages)));
    return c;
  };
  const kinds = new Map<string, NonNullable<Subsystem["kinds"]>[string]>();
  for (const sub of all) for (const [k, spec] of Object.entries(sub.kinds ?? {})) kinds.set(spec.model ?? k, spec).set(k, spec);
  const functions = Object.assign({}, ...all.map((s) => s.functions ?? {})) as FunctionTable;
  const kindTable = Object.assign({}, ...all.map((s) => s.kinds ?? {})) as KindTable;
  const data = slotData(subsystems);
  const written = new Map(walked.map((t) => [t.path, t] as const));
  const seedOf = (t: Token): GeneratorSeed => {
    const k = kinds.get(t.kind);
    const slot = data[t.path.split(".").slice(0, 2).join(".")];
    return {
      token: frozenCopy(t),
      lookup: (p) => {
        const found = written.get(p);
        return found && frozenCopy(found);
      },
      ...(k?.rounding && { roundTo: k.rounding.step }),
      ...(k?.check && { check: (v: unknown) => k.check!(v, { ...(slot?.min !== undefined && { min: slot.min }) }) }),
      evaluate: (expr, values) => evaluateExpr(expr, { path: t.path, functions, kinds: kindTable, rootSize: env.context.rootSize, resolve: (p) => values[p] }),
    };
  };
  const generated = new Map<string, string>();
  for (const t of tokens) {
    out.push(t);
    // a seed's generator runs once per key: the token's own data, with the data its mode entries write (`overrides[i].generators`) read by a generator that says it does (`modes`)
    const inModes = t.overrides.flatMap((o) => o.generators ?? []);
    for (const key of new Set([...(t.generators ?? []), ...inModes].map((u) => u.key))) {
      const use = (t.generators ?? []).find((g) => g.key === key);
      if (!use) {
        const m = inModes.find((u) => u.key === key)!;
        messages.push(msg("build.token-mode-adds", m.source, `${key} is written under a mode, and ${t.path} has no ${key} beside its base: a mode never adds a token`, `write ${key} on ${t.path} first, then its data for this mode`));
        continue;
      }
      const candidates = byKey.get(use.key);
      if (!candidates) {
        messages.push(msg("build.no-generator", t.path, `${t.path} writes ${use.key}, and no subsystem registers a generator for it`, `remove ${use.key}, or add the subsystem that owns it`));
        continue;
      }
      const curve = candidates[0]!.spec.curveOf(use.data);
      const g = candidates.find((c) => c.name === curve);
      if (!g) {
        messages.push(msg("build.no-generator", use.source, `${use.key} names the curve ${JSON.stringify(curve)}, and no generator is registered for it`, `use one of: ${candidates.map((c) => c.name).join(", ")}`));
        continue;
      }
      if (!g.spec.modes) for (const m of inModes.filter((u) => u.key === key)) messages.push(msg("build.generator-invalid", m.source, `${key} is written in a mode entry, and the ${g.name} generator reads the ${key} of the token only`, `write ${key} on ${t.path}, or remove it from the entry`));
      const seedDomain = domainOf(t.path);
      const ctx = ctxOf(seedDomain);
      // the seed's domain is a subsystem's, or core's own (no hook context: the generator gets the seed's domain key only)
      const made = call(g.sub, `generators.${g.name}`, () => g.spec.expand(frozenCopy(use.data), t.path, ctx ?? (Object.freeze({ key: seedDomain, settings: {}, breakpoints: env.context.breakpoints, containers: env.context.containers, modes: env.context.modes, rootSize: env.context.rootSize, walk: () => [], report: (m: Message) => void messages.push(m) }) as HookContext), seedOf(t)));
      // a step named like a token the theme writes, or like another generated one, is the theme's fault (a name made twice), not a broken generator
      for (const m of made.filter((x) => taken.has(x.path))) {
        const other = generated.get(m.path);
        messages.push(msg("name.clash", use.source, `${JSON.stringify(m.path)} is made twice: by the ${use.key} of ${t.path}, and ${other === undefined ? "written by hand" : `by the generator of ${other}`}`, other === undefined ? `rename the token you wrote, or leave the name out of the ${use.key}'s steps` : `rename a step of one of the two`));
      }
      const fresh = made.filter((m) => !taken.has(m.path));
      checkMade(g.sub, `generators.${g.name}`, seedDomain, fresh, taken);
      for (const m of fresh) {
        generated.set(m.path, t.path);
        written.set(m.path, m);
      }
      out.push(...fresh);
    }
  }
  return out;
}

/** Step 5: the owner data of each subsystem's `structures`, in registry order. Only the theme's own run: a brand has none. */
export function runStructures(subsystems: readonly Subsystem[], merged: Readonly<Record<string, unknown>>, env: HookEnv): Ran<Rule[]> {
  const rules: Rule[] = [];
  const messages: Message[] = [];
  try {
    for (const sub of subsystems) {
      if (!sub.structures) continue;
      const slice = sliceOf(merged, sub);
      rules.push(...call(sub, "structures", () => sub.structures!(slice, contextOf(sub, slice, env, messages))));
    }
  } catch (e) {
    messages.push(failed(e));
  }
  return { value: rules, messages };
}

/** Step 7: the build-report `checks` (audits run on demand, never here), each on the one frozen model of the theme or of a brand. */
export function runChecks(subsystems: readonly Subsystem[], model: ThemeModel): Message[] {
  const out: Message[] = [];
  const query = { model: frozenCopy(model) }; // frozen once, shared by every check
  try {
    for (const sub of subsystems)
      for (const [name, check] of Object.entries(sub.checks ?? {})) {
        if (check.sort !== "build") continue;
        out.push(...call(sub, `checks.${name}`, () => check.run(query)));
      }
  } catch (e) {
    out.push(failed(e));
  }
  return out;
}
