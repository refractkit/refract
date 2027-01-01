// Core calls the hooks (ADR 0008 decision 4), in one order, and never names a domain: the subsystem list is data given to `createBuild`.
//   step 4  `tokens` of each subsystem (registry order), then `generators`        — `runTokens`
//   step 5  `structures` of each subsystem, into the rules                          — `runStructures`
//   step 7  the build-report `checks`, on the finished model                         — `runChecks`
// (`schema` and `kinds` are data, read when the grammar is composed; `functions` apply when the values resolve, M1.T3.S8; `catalogue` is data the utilities read.)
// Each hook gets its own slice and a frozen copy of the context (plain data is copied and frozen; the two functions on the context are not): a hook that writes to either
// throws. A hook that throws is a broken subsystem: it becomes the error message `build.hook-failed` naming `<key>.<hook>` and the cause, never a rejected `build()`.
import { liveEnds } from "../generators/fluid.js";
import { message } from "../messages/make.js";
import type { Message } from "../messages/index.js";
import { buildTokens } from "../model/tokens.js";
import type { Context, Rule, ThemeModel, Token } from "../model/types.js";
import { isPlain } from "../schema/builder.js";
import type { AnyNode } from "../schema/index.js";
import type { RawThemeInput } from "../types/index.js";
import { CORE_SUBSYSTEM } from "../registry.js";
import { componentVarName, kebab, mixinVarName, toggleName, variableName } from "../names/index.js";
import { padName } from "../names/pad.js";
import type { CheckQuery, GeneratorSeed, HookContext, Slice, Subsystem, ValuesQuery } from "../subsystem.js";
import { checkSettings, slotData } from "../subsystem.js";
import { evaluateExpr } from "../functions/expression.js";
import { tablesOf } from "../functions/tables.js";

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
  /** The paths a later layer of the theme wrote that the layer under it lacked (a child's or a brand's `colors.brand-complement`): over a token a generator makes at that path, the written one wins and takes the generated one's generators it does not write. */
  fresh?: ReadonlySet<string>;
}

const inDomain = (key: string, path: string): boolean => path === key || path.startsWith(`${key}.`);
const domainOf = (path: string): string => path.split(".")[0]!;

/** The kinds of value a `tokens` hook or a generator may make: literals, references, `var()` and external values (the default walk makes them), derivations and structured values. */
const VALUE_KINDS: ReadonlySet<string> = new Set(["literal", "ref", "var", "external", "derive", "fluid", "struct"]);

/** The context a hook gets. `walk` and `report` are the only functions on it. */
function contextOf(sub: Subsystem, slice: Slice, env: HookEnv, out: Message[]): HookContext {
  const settings = Object.fromEntries(Object.entries(sub.schema).filter(([k, sp]) => sp.tag === "setting" && slice[k] !== undefined).map(([k]) => [k, slice[k]]));
  const data = frozenCopy({ key: sub.key, settings, breakpoints: env.context.breakpoints, containers: env.context.containers, modes: env.context.modes, fontFaces: env.context.fontFaces, rootSize: env.context.rootSize });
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
    if (!t.value || !VALUE_KINDS.has(t.value.kind)) throw new HookFailure(sub.key, hook, new Error(`the token "${t.path}" holds a "${t.value?.kind}" value; a token holds a literal, a reference, a var() or external value, a derivation or a structured value`));
    taken.add(t.path);
  }
}

export interface Ran<T> {
  value: T;
  messages: Message[];
}
/** Where a generated token came from: the seed, the generator key and the generator's words for a clash. */
export interface Origin {
  readonly seed: string;
  readonly key: string;
  readonly data: unknown;
  readonly clash?: NonNullable<Subsystem["generators"]>[string]["clash"];
}

/** What the model defines that prints a name: the spelling, the authored path it comes from and its kind. */
export interface PrintedName {
  /** The printed spelling, prefix included (`--df-color-brand`). */
  name: string;
  /** The authored dotted path (or `mode.value`, `component.var`, ...): each segment is compared in its kebab form. */
  source: string;
  kind: "token" | "toggle" | "component-var" | "mixin-var" | "sequence-name" | "class";
  /** The token, when `kind` is `token` (a generator's clash words read it). */
  token?: Token;
  /** The slot a token's namespace came from (`typography.fontFamily` prints under `font`), when its name has one. */
  slot?: { key: string; namespace: string };
}
/** The tokens as printed names. `named` says a kind prints no variable (a keyframes token is an `@keyframes` block): such a token has no name here, so `animation.keyframes.spin` and `animation.animations.spin` (both `--df-animate-spin` by namespace) are no clash. */
export const tokenNames = (tokens: readonly Token[], prefix = "", namespaces: Readonly<Record<string, string>> = {}, named: (kind: string) => boolean = () => false): PrintedName[] => tokens.filter((token) => !named(token.kind)).map((token) => {
    const key = Object.keys(namespaces).filter((k) => token.path === k || token.path.startsWith(`${k}.`)).sort((a, b) => b.length - a.length)[0];
    return { name: variableName(token.path, { prefix, namespaces }), source: token.path, kind: "token" as const, token, ...(key !== undefined && { slot: { key, namespace: namespaces[key]! } }) };
  });
/** The toggles of the mode registry as printed names (an on/off mode's `on` and `off`; a values mode's every value). */
export const toggleNames = (modes: Context["modes"], prefix = ""): PrintedName[] =>
  Object.entries(modes).flatMap(([mode, info]) => (info.kind === "onOff" ? ["on", "off"] : info.values).map((v) => ({ name: toggleName(mode, v, { prefix }), source: `${mode}.${v}`, kind: "toggle" as const })));
/** The padding properties a mode may print (`--<prefix>-_pad-<mode>-<k>`, k up to the last index), for every mode that is not `pad: false`: whether a mode is padded is decided later, so the check reserves the names it could take. */
export const padNames = (modes: Context["modes"], prefix = ""): PrintedName[] =>
  Object.entries(modes)
    .filter(([, info]) => info.pad !== false)
    .flatMap(([mode, info]) => Array.from({ length: info.kind === "onOff" ? 1 : info.values.length - 1 }, (_, i) => ({ name: padName(mode, i + 1, { prefix }), source: `_pad.${mode}.${i + 1}`, kind: "toggle" as const })));

/** The component-local and mixin variables the model's rules declare, as printed names (`--components.text.sm` is `--df-text-sm`; a mixin's `--components.mixins.ring.w` is `--df-components-mixins-ring-w`). */
export const localVarNames = (model: ThemeModel, prefix = ""): PrintedName[] => {
  const seen = new Set<string>();
  const out: PrintedName[] = [];
  for (const r of model.rules)
    for (const d of r.declarations) {
      if (!d.property.startsWith("--components.") || seen.has(d.property)) continue;
      seen.add(d.property);
      const path = d.property.slice(2);
      const p = path.split(".");
      out.push(p[1] === "mixins" ? { name: mixinVarName(p[2]!, p.slice(3).join("."), { prefix }), source: path, kind: "mixin-var" } : { name: componentVarName(p[1]!, p.slice(2).join("."), { prefix }), source: path, kind: "component-var" });
    }
  return out;
};
/** The clashes a component-local or mixin variable adds to the tokens' (two names that print the same are a build error, in every kind of name): the token-only groups are reported at the tokens stage already. */
export function checkLocalVarNames(model: ThemeModel, prefix: string, namespaces: Readonly<Record<string, string>>, named: (kind: string) => boolean): Message[] {
  const tokens = tokenNames(model.tokens, prefix, namespaces, named);
  const vars = localVarNames(model, prefix);
  if (vars.length === 0) return [];
  const key = (m: Message): string => `${m.path}|${m.problem}`;
  const before = new Set(checkPrintedNames(tokens, new Map()).map(key));
  return checkPrintedNames([...tokens, ...vars], new Map()).filter((m) => !before.has(key(m)));
}

/**
 * One uniqueness pass over every printed name the model defines: a group is two or more names that print one spelling (compared case-folded, `_` read as `-`, as Sass does) or share a
 * per-segment kebab form of the authored path (`a.iconButton` and `a.icon-button`; dot-joined, so a path of two segments never meets one segment). One `name.clash` per group, naming every member in
 * its own spelling. The token a generator that has `clash` words made speaks for a token-only clash (its words). Per-output clashes of an adapter's own spelling (camel identifiers) are that
 * adapter's, through `ctx.report`. Class collisions across components, component and mixin variables and keyframes arrive here when the model holds them (the rules and component stages; this stage
 * has the tokens and the modes).
 */
export function checkPrintedNames(items: readonly PrintedName[], origins: ReadonlyMap<Token, Origin>): Message[] {
  const kebabPath = (p: string): string => p.split(".").map(kebab).join(".");
  // the first key reads `_` as `-` in the printed name (a Sass identifier reads both alike; Q754, Q763), so adding a first-party adapter cannot turn a built theme into a clash
  // union-find over the two keys: a name joins every name sharing either
  const parent = new Map<PrintedName, PrintedName>(items.map((i) => [i, i]));
  const find = (i: PrintedName): PrintedName => (parent.get(i) === i ? i : find(parent.get(i)!));
  for (const keyOf of [(i: PrintedName) => i.name.toLowerCase().replace(/_/g, "-"), (i: PrintedName) => kebabPath(i.source)]) {
    const seen = new Map<string, PrintedName>();
    for (const i of items) {
      const first = seen.get(keyOf(i));
      if (!first) seen.set(keyOf(i), i);
      else parent.set(find(i), find(first));
    }
  }
  const byRoot = new Map<PrintedName, PrintedName[]>();
  for (const i of items) byRoot.set(find(i), [...(byRoot.get(find(i)) ?? []), i]);
  const groups = [...byRoot.values()].filter((g) => g.length > 1);
  const out: Message[] = [];
  for (const group of groups) {
    const members = group;
    const speaker = members.length === 2 && members.every((m) => m.token) ? [...members].reverse().find((m) => origins.get(m.token!)?.clash) : undefined;
    if (speaker) {
      const o = origins.get(speaker.token!)!;
      const other = members.find((m) => m !== speaker)!;
      const words = o.clash!({ path: speaker.source, seed: o.seed, data: o.data }, { path: other.source, ...(origins.get(other.token!) && { generatedBy: origins.get(other.token!)!.seed }) }, members[0]!.name);
      out.push({ ...msg("name.clash", other.source, words.problem, words.fix), sources: [{ path: `${o.seed}.${o.key}` }] });
    } else {
      const spelled = members.map((m) => `${m.source} (${m.name})`);
      const list = spelled.length === 2 ? spelled.join(" and ") : `${spelled.slice(0, -1).join(", ")} and ${spelled[spelled.length - 1]}`;
      const last = members[members.length - 1]!;
      const slots = members.filter((m) => m.slot !== undefined);
      const aToken = members.find((m) => m.kind === "token");
      const aToggle = members.find((m) => m.kind === "toggle");
      // the names differ only in `_` against `-`: CSS keeps them apart, a Sass identifier does not
      const sassOnly = new Set(members.map((m) => m.name.toLowerCase())).size > 1 && new Set(members.map((m) => m.name.toLowerCase().replace(/_/g, "-"))).size === 1;
      const fix =
        slots.length >= 2 && new Set(slots.map((m) => m.slot!.key)).size > 1
          ? `the slots' namespaces share a prefix: ${[...new Map(slots.map((m) => [m.slot!.key, m.slot!] as const)).values()].map((x) => `\`${x.key}\` prints under \`${x.namespace}\``).join(" and ")}, so ${members.map((m) => `\`${m.source}\``).join(" and ")} print \`${members[0]!.name}\`: rename one`
          : aToken !== undefined && aToggle !== undefined
            ? `the mode's toggle spells the token's name (\`${aToggle.source}\` and \`${aToken.source}\` both print \`${aToken.name}\`): rename the mode value or the token`
            : sassOnly
              ? `Sass treats \`-\` and \`_\` in a name as the same, so ${members.map((m) => `\`${m.name}\``).join(" and ")} are one variable in the SCSS output: rename one of them`
              : "rename one of them: CSS names are kebab-case, so `brandDark` prints as `brand-dark`";
      out.push({ ...msg("name.clash", last.source, `${list} print the same name`, fix), sources: members.slice(0, -1).map((m) => ({ path: m.source })) });
    }
  }
  return out;
}

/**
 * Step 4. The default walk made `walked`; a subsystem with a `tokens` hook replaces its own domain's tokens with the hook's, in place (registry order is kept), and the
 * messages of the replaced walk are dropped. Then each token's generators are expanded by the generator its data selects (`curveOf`); the made tokens sit right after their
 * seed, under the seed's domain. A used generator key or curve with no generator is an error message.
 */
export function runTokens(subsystems: readonly Subsystem[], merged: Readonly<Record<string, unknown>>, env: HookEnv, walked: readonly Token[], walkMessages: readonly Message[]): Ran<Token[]> & { origins: Map<Token, Origin> } {
  const origins = new Map<Token, Origin>();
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
    tokens = expandGenerators(subsystems, merged, env, tokens, messages, origins);
    const grown = liveEnds(tokens, (path, problem, fix) => messages.push(msg("build.generator-invalid", path, problem, fix)));
    grown.forEach((t, i) => origins.has(tokens[i]!) && origins.set(t, origins.get(tokens[i]!)!));
    tokens = grown;
  } catch (e) {
    messages.push(failed(e));
  }
  return { value: tokens, messages: [...kept, ...messages], origins };
}

function expandGenerators(subsystems: readonly Subsystem[], merged: Readonly<Record<string, unknown>>, env: HookEnv, walked: Token[], messages: Message[], origins: Map<Token, Origin>): Token[] {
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
  const { functions, kinds: kindTable, kindOf } = tablesOf(all);
  const data = slotData(subsystems);
  const written = new Map(walked.map((t) => [t.path, t] as const));
  const seedOf = (t: Token): GeneratorSeed => {
    const k = kindOf(t.kind);
    const slot = data[t.path.split(".").slice(0, 2).join(".")];
    return {
      token: frozenCopy(t),
      lookup: (p) => {
        const found = written.get(p);
        return found && frozenCopy(found);
      },
      ...(k?.rounding && { roundTo: k.rounding.step }),
      ...(k?.check && { check: (v: unknown) => k.check!(v, checkSettings(slot)) }),
      evaluate: (expr, values) => evaluateExpr(expr, { path: t.path, functions, kinds: kindTable, rootSize: env.context.rootSize, resolve: (p) => values[p] }),
    };
  };
  const generated = new Map<string, string>();
  /** A seed and what its generators make, right after it; a made token that writes generators is a seed in turn (a harmony's palette and its ladder). */
  const skip = new Set<Token>();
  const visit = (t: Token, chain: readonly string[]): void => {
    out.push(t);
    // a seed's generator runs once per key: the token's own data, with the data its mode entries write (`overrides[i].generators`) read by a generator that says it does (`modes`)
    const inModes = t.overrides.flatMap((o) => o.generators ?? []);
    const keys = [...new Set([...(t.generators ?? []), ...inModes].map((u) => u.key))];
    const late = (k: string): boolean => (byKey.get(k) ?? []).some((c) => c.spec.after);
    for (const key of [...keys.filter((k) => !late(k)), ...keys.filter(late)]) {
      // a generator that makes a token writing its own key would never end (a made token carries the data of the key that made it)
      if (chain.includes(key)) {
        messages.push(msg("build.generator-invalid", t.path, `${t.path} was made by the ${key} generator and writes ${key} itself`, `a generator may not make a token that writes its own key: remove ${key} from what it makes`));
        continue;
      }
      const use = (t.generators ?? []).find((g) => g.key === key);
      const other = byKey.get(key)?.[0]?.spec.with;
      if (!use && other !== undefined && t.generators?.some((g) => g.key === other)) continue;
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
      const made = call(g.sub, `generators.${g.name}`, () => g.spec.expand(frozenCopy(use.data), t.path, ctx ?? (Object.freeze({ key: seedDomain, settings: {}, breakpoints: env.context.breakpoints, containers: env.context.containers, modes: env.context.modes, fontFaces: env.context.fontFaces, rootSize: env.context.rootSize, walk: () => [], report: (m: Message) => void messages.push(m) }) as HookContext), seedOf(t)));
      // a token a later layer wrote over one made here wins and keeps the made one's generators it does not write (Q669); the rest of the names are checked below
      const claimed: Token[] = [];
      const kept: Token[] = [];
      for (const m of made) {
        const mine = env.fresh?.has(m.path) && !generated.has(m.path) ? written.get(m.path) : undefined;
        if (!mine) {
          kept.push(m);
          continue;
        }
        const own = mine.generators ?? [];
        const over: Token = { ...mine, generators: [...own, ...(m.generators ?? []).filter((x) => !own.some((y) => y.key === x.key))] };
        if (over.generators!.length === 0) delete (over as { generators?: unknown }).generators;
        const at = out.indexOf(mine);
        if (at >= 0) out.splice(at, 1);
        skip.add(mine);
        written.set(m.path, over);
        claimed.push(over);
      }
      // a step named like a token the theme writes, or like another generated one, is the theme's fault (a name made twice), not a broken generator; a generator that has words for a
      // printed-name clash leaves it to the uniqueness pass, which reports it with them
      const speaks = g.spec.clash !== undefined;
      if (!speaks)
        for (const m of kept.filter((x) => taken.has(x.path))) {
          const other = generated.get(m.path);
          messages.push(msg("name.clash", use.source, `${JSON.stringify(m.path)} is made twice: by the ${use.key} of ${t.path}, and ${other === undefined ? "written by hand" : `by the generator of ${other}`}`, other === undefined ? `rename the token you wrote, or leave the name out of the ${use.key}'s steps` : `rename a step of one of the two`));
        }
      const fresh = speaks ? kept : kept.filter((m) => !taken.has(m.path));
      const seen = new Set<string>();
      checkMade(g.sub, `generators.${g.name}`, seedDomain, fresh, speaks ? seen : taken);
      for (const m of fresh) {
        taken.add(m.path);
        if (!generated.has(m.path)) generated.set(m.path, t.path);
        written.set(m.path, m);
        origins.set(m, { seed: t.path, key: use.key, data: use.data, ...(g.spec.clash && { clash: g.spec.clash }) });
      }
      for (const m of [...fresh, ...claimed]) visit(m, [...chain, key]);
    }
  };
  for (const t of tokens) if (!skip.has(t)) visit(t, []);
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

type CheckExtra = { theme?: Readonly<Record<string, unknown>>; brand?: string; brands?: readonly { name: string; tokens: readonly Token[] }[] };

/** The one query every check of one run is given: the model frozen once, shared. */
const queryOf = (model: ThemeModel, values: ValuesQuery | undefined, extra: CheckExtra): CheckQuery => ({ model: frozenCopy(model), theme: frozenCopy(extra.theme ?? {}), ...(extra.brand !== undefined && { brand: extra.brand }), ...(extra.brands && { brands: frozenCopy(extra.brands) }), ...(values && { values }) });

function runSort(sort: "build" | "audit", subsystems: readonly Subsystem[], model: ThemeModel, values: ValuesQuery | undefined, extra: CheckExtra): Message[] {
  const out: Message[] = [];
  const query = queryOf(model, values, extra);
  try {
    for (const sub of subsystems)
      for (const [name, check] of Object.entries(sub.checks ?? {})) {
        if (check.sort !== sort) continue;
        out.push(...call(sub, `checks.${name}`, () => check.run(query)));
      }
  } catch (e) {
    out.push(failed(e));
  }
  return out;
}

/** Step 7: the build-report `checks` (audits run on demand, never here), each on the one frozen model of the theme or of a brand. */
export const runChecks = (subsystems: readonly Subsystem[], model: ThemeModel, values: ValuesQuery | undefined, extra: CheckExtra = {}): Message[] => runSort("build", subsystems, model, values, extra);

/** The audits: the same query as `runChecks`, the checks of sort `"audit"`. Never called by `build()`; `refract audit`, `audit(theme)` and the MCP `checks` tool call it, with the `ValuesQuery` of the finished model (`valuesOf(result.model)`). */
export const runAudits = (subsystems: readonly Subsystem[], model: ThemeModel, values: ValuesQuery | undefined, extra: CheckExtra = {}): Message[] => runSort("audit", subsystems, model, values, extra);
