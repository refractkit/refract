// The reference pass (ADR 0001 decision 8, ADR 0011 decision 10; plan M1.T2.S5): once the registry (step 90) and the tokens (step 89) are
// built, every name the theme reads resolves, every token value has its slot's kind, and every component-local read is set in its
// component. All faults come together, each once, at the place it is written, in the document order of the raw theme.
//
// Already checked by `buildRegistry`, so not repeated: breakpoints, containers, modes and their values (`build.breakpoint-unknown`,
// `build.container-unknown`, `build.mode-unknown`, `build.mode-value-unknown`), and the state keys that declare an alias (`states`, a preset's `states`).
// Added here: token paths (also a palette's step, a struct field's reference, a brand's write), mixin paths, state names in conditions, component
// variables, kinds.
//
// Added with the catalogue (M1.T3.S9, `options.catalogue`): a token read in a `css` declaration has the kind of the property (`color: ref("layout.spacing.lg")` is an
// error), and a token whose kind says its property cannot print it (`KindSpec.readBy`; the shadow's layers under `textShadow` and `filter`, P18, Q559) is an error, by value and per mode.
//
// Not here, with the step that owns it:
//   - reference cycles (`colors.a` reads `colors.b` reads `colors.a`): M1.T4.S3 (the mode graph, "union graph ... with the cycle error");
//   - the kind of a literal (a string in a length slot) and of a struct field: M1.T3.S2 (kind conversion).
//
// Generated names (`colors.accent.500`) come from the grammar (`generated.ts`). A step resolves only if the BASE generator makes it: a step only a
// mode entry's or a brand's generator makes is an error that names that mode or brand and what the base makes (Q597). The one case the data does not
// say, a `linear` ladder with no `labels`, makes the names under that token "may exist" (`open`), for that token only.
//
// Did-you-mean (ADR 0011 decision 10), in this order, the first that has candidates, every candidate listed, never applied:
//   1. complete a prefix (`colors.neutral.90` -> `.900`);  2. correct a subsystem name (`color.` -> `colors.`, every domain within the bound);
//   3. the parent's children ending in the same last two characters;  4. a step of a token with no generator: name the key to add. The ADR gives
//   no condition for 4; here it applies when the token has no children or the step is a number (`500`), so a typo under a token that has children
//   is not told to add a generator;  5. (added, Q598) per segment, from the deepest existing ancestor, every name within the bound of
//   TypeScript's spelling suggestions (case-insensitive edit distance <= floor(0.4 * length), length difference <= max(2, floor(0.34 * length)),
//   a name under 3 characters only by case), all listed;  then the parent when it is a token, or "<group> holds a, b, c" when it is a group.
import { modePairOf, modePairText, modeSetsOf } from "./mode-pair.js";
import { kindAccepts } from "../catalogue.js";
import type { Catalogue } from "../catalogue.js";
import { slotOfToken } from "../grammar/token.js";
import type { Slot } from "../grammar/token.js";
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { editDistance, formatPath, isPlain } from "../schema/index.js";
import type { AnyNode, ObjNode } from "../schema/index.js";
import type { RawThemeInput } from "../types/index.js";
import { mixinPaths } from "./components.js";
import { generatedNames, generatorNode, stepHint } from "./generated.js";
import { cssOf, cssReads, factsOf, hasPath, referencesOf } from "./refs.js";
import type { Reference } from "./refs.js";
import { tokenSlotsOf } from "./tokens.js";
import type { Context, Expr, Token } from "./types.js";

type Dict = Record<string, unknown>;
type Seg = string | number;

export interface ValidateRefsOptions {
  /** The full raw-theme grammar the references are found in (`RawTheme` or `RawThemeJson`). */
  grammar: AnyNode;
  /** The published catalogue (`catalogueOf`): when given, a `css` value is read against its property's kind. */
  catalogue?: Catalogue;
  /** The kinds that are numbers (`number` and its sub-kinds: opacity, line height …): a derivation's amount may read any of them. `number` alone when absent. */
  numberKinds?: ReadonlySet<string>;
}
/** What the earlier passes built: `buildRegistry`'s context and `buildTokens`' tokens. */
export interface RefsBuilt {
  context: Context;
  tokens: readonly Token[];
}

const modeLabel = (c: Record<string, unknown> | undefined): string => (c ? `mode ${Object.entries(c).map(([k, v]) => `${k}=${String(v)}`).join(", ")}` : "a mode entry");
const msg = (code: Code, path: string, problem: string, fix: string): Message => ({ code, level: CODES[code].level, path, problem, fix });
const q = (s: string): string => JSON.stringify(s);
const list = (xs: readonly string[]): string => xs.map(q).join(", ");
const parentOf = (p: string): string => p.slice(0, Math.max(p.lastIndexOf("."), 0));
const lastOf = (p: string): string => p.slice(p.lastIndexOf(".") + 1);
const head = (p: string): string => p.split(".")[0]!;
const didYouMean = (xs: readonly string[]): string => (xs.length === 1 ? `did you mean ${q(xs[0]!)}?` : `did you mean one of ${list(xs)}?`);
const unique = <T>(xs: readonly T[]): T[] => [...new Set(xs)];
const unwrap = (n: AnyNode): AnyNode => {
  let x = n;
  while (x.tag === "def") x = x.get();
  return x;
};

/**
 * What the kind says of a token read by a `css` property (`KindSpec.readBy`), for the token's value and each mode's: the problems, each with the mode it is under. A reference value is followed to its token, its
 * own mode cells too (the labels join); a chain of more than 8 hops is told, not cut silently, unless `follow` asks to read on (a utility class: a long chain is no reason to leave one out).
 */
export function readProblems(t: Token, property: string, byPath: ReadonlyMap<string, Token>, readBy: (value: unknown, property: string) => readonly { problem: string; fix: string }[], follow?: boolean): { problem: string; fix: string }[] {
  const out: { problem: string; fix: string }[] = [];
  // `follow` reads each token once: references that go round, or meet again under each mode, end
  const seen = new Set<string>();
  const visit = (tok: Token, label: string, depth: number): void => {
    if (follow && seen.size === seen.add(tok.path).size) return;
    const cells: [Expr, string][] = [[tok.value, label], ...tok.overrides.map((o): [Expr, string] => [o.value, `${label} under ${modeLabel(o.condition.mode as Record<string, unknown> | undefined)}`])];
    for (const [cell, at] of cells) {
      if (cell.kind !== "ref") out.push(...readBy(cell, property).map((p) => ({ problem: `${p.problem}${at}`, fix: p.fix })));
      else if (!follow && depth >= 8) out.push({ problem: `it reads through more than 8 references${at}, so its layers are not read`, fix: "shorten the chain of references" });
      else if (byPath.has(cell.path)) visit(byPath.get(cell.path)!, at, depth + 1);
    }
  };
  visit(t, "", 0);
  return out;
}

/** The messages in the document order of the raw theme; a message at a path the theme lacks sorts by its nearest parent. Shared by the passes that report from the raw theme. */
export function inDocumentOrder<M extends { path: string }>(theme: unknown, messages: readonly M[]): M[] {
  const rank = new Map<string, number>();
  const visit = (v: unknown, path: Seg[]): void => {
    rank.set(formatPath(path), rank.size);
    if (Array.isArray(v)) v.forEach((x, i) => visit(x, [...path, i]));
    else if (isPlain(v)) for (const [k, x] of Object.entries(v)) visit(x, [...path, k]);
  };
  visit(theme, []);
  const rankOf = (p: string): number => {
    for (let s = p; ; ) {
      const r = rank.get(s);
      if (r !== undefined) return r;
      const cut = Math.max(s.lastIndexOf("."), s.lastIndexOf("["));
      if (cut <= 0) return Number.MAX_SAFE_INTEGER;
      s = s.slice(0, cut);
    }
  };
  return messages.map((m, i) => ({ m, i, r: rankOf(m.path) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.m);
}

/** Names near `name`, all of them: TypeScript's bound (see the header), case-insensitive. An exact match is not near (it exists). */
export function near(name: string, candidates: readonly string[]): string[] {
  const n = name.toLowerCase();
  const bound = Math.floor(n.length * 0.4);
  const maxDiff = Math.max(2, Math.floor(n.length * 0.34));
  return candidates.filter((c) => {
    if (c === name) return false;
    const l = c.toLowerCase();
    if (l === n) return true;
    return n.length >= 3 && Math.abs(l.length - n.length) <= maxDiff && editDistance(n, l) <= bound;
  });
}

/** The kinds a token's value may read: its own, or (inside a derivation) a number, which is a factor, a step or an offset. */
const compatible = (slot: string, target: string, derived: boolean, numbers: ReadonlySet<string> = NUMBER): boolean => slot === target || (derived && numbers.has(target));
const NUMBER: ReadonlySet<string> = new Set(["number"]);

/** Top-level keys of the grammar that are token domains: an object whose values are token slots. */
function domainsOf(grammar: AnyNode): string[] {
  const top = unwrap(grammar);
  if (top.tag !== "obj") return [];
  return Object.entries((top as ObjNode).props)
    .filter(([, p]) => {
      const n = unwrap(p.node);
      if (n.tag !== "obj") return false;
      const o = n as ObjNode;
      return Object.values(o.props).some((x) => slotOfToken(x.node) !== undefined) || (o.opts.rest !== undefined && slotOfToken(o.opts.rest.value) !== undefined);
    })
    .map(([k]) => k);
}

const MIXIN_SCOPE = /^components\.mixins\./; // the grammar's own pattern for a variable of a used mixin (`varKey`)

/**
 * Checks the references of a built theme. `raw` is the merged, shape-checked raw theme; `built` is `buildRegistry`'s context and
 * `buildTokens`' tokens. Returns every message, in the document order of the raw theme.
 */
export function validateReferences(raw: RawThemeInput, built: RefsBuilt, options: ValidateRefsOptions): Message[] {
  const theme = raw as unknown as Dict;
  const out: Message[] = [];
  const slots = new Map(tokenSlotsOf(raw, options.grammar).map((f) => [`${f.domain}.${f.key}`, f.slot]));
  const slotOf = (path: string): Slot | undefined => slots.get(path.split(".").slice(0, 2).join("."));

  // ---- what exists: tokens, and the names the base generators make
  const kindOf = new Map<string, string>();
  const generating = new Set<string>();
  const open = new Set<string>();
  const addNames = (t: Pick<Token, "path" | "kind" | "generators">, uses: readonly { key: string; data: unknown }[], into: Map<string, string>, withOpen: boolean): void => {
    for (const use of uses) {
      const r = generatedNames(t, { ...use, source: t.path }, slotOf(t.path));
      for (const p of r.paths) if (!into.has(p)) into.set(p, t.kind);
      if (withOpen) for (const o of r.open ?? []) open.add(o);
    }
  };
  for (const t of built.tokens) kindOf.set(t.path, t.kind);
  for (const t of built.tokens) {
    if ((t.generators ?? []).length > 0) generating.add(t.path);
    addNames(t, t.generators ?? [], kindOf, true);
  }
  // steps only a mode entry's or a brand's generator makes: not resolvable (Q597), named in the message
  const only = new Map<string, string>();
  for (const t of built.tokens)
    for (const o of t.overrides) {
      const c = o.condition.mode;
      const label = modeLabel(c);
      const extra = new Map<string, string>();
      addNames(t, o.generators ?? [], extra, false);
      for (const p of extra.keys()) if (!kindOf.has(p) && !only.has(p)) only.set(p, label);
    }
  if (isPlain(theme["brands"]))
    for (const [brand, b] of Object.entries(theme["brands"]))
      if (isPlain(b))
        for (const [domain, dv] of Object.entries(b))
          if (isPlain(dv))
            for (const [key, v] of Object.entries(dv)) {
              const path = `${domain}.${key}`;
              if (!isPlain(v) || !slots.has(path)) continue;
              const uses = Object.entries(v).filter(([k, d]) => isPlain(d) && generatorNode(slots.get(path), k)?.generates).map(([k, d]) => ({ key: k, data: d }));
              const extra = new Map<string, string>();
              addNames({ path, kind: kindOf.get(path) ?? "", generators: uses.map((u) => ({ ...u, source: path })) }, uses, extra, false);
              for (const p of extra.keys()) if (!kindOf.has(p) && !only.has(p)) only.set(p, `brand ${brand}`);
            }
  const paths = [...kindOf.keys()];
  const domains = unique([...domainsOf(options.grammar), ...paths.map(head)]);
  const isOpen = (p: string): boolean => [...open].some((o) => p.startsWith(`${o}.`));
  const exists = (p: string): boolean => kindOf.has(p) || isOpen(p);
  const childrenOf = (p: string): string[] => unique(paths.filter((x) => x.startsWith(`${p}.`)).map((x) => x.slice(p.length + 1).split(".")[0]!));
  const modeSets = modeSetsOf(built.context.modes);
  const isGroup = (p: string): boolean => !kindOf.has(p) && childrenOf(p).length > 0;
  const holds = (g: string): string => `${g} holds ${list(childrenOf(g))}`;

  /** The raw value written for a token path, as text for an example: `"#111111"`, `4`, or `…`. */
  const writtenValue = (p: string): string => {
    let v: unknown = theme;
    for (const s of p.split(".")) v = isPlain(v) ? v[s] : undefined;
    if (isPlain(v) && "base" in v) v = v["base"];
    return typeof v === "string" || typeof v === "number" ? JSON.stringify(v) : "…";
  };

  // ---- did-you-mean for a token path
  interface Suggestion {
    cands: string[];
    hint?: string;
  }
  const fuzzy = (rest: readonly string[], prefix: string): string[] => {
    if (rest.length === 0) return [prefix];
    const [seg, ...tail] = rest as [string, ...string[]];
    const kids = prefix === "" ? domains : childrenOf(prefix);
    const pool = kids.includes(seg) ? [seg] : near(seg, kids);
    return pool.flatMap((k) => fuzzy(tail, prefix === "" ? k : `${prefix}.${k}`));
  };
  const suggest = (target: string, top: boolean): Suggestion => {
    const parent = parentOf(target);
    const last = lastOf(target);
    // 1. complete a prefix
    const completed = paths.filter((p) => parentOf(p) === parent && p !== target && lastOf(p).startsWith(last));
    if (completed.length > 0) return { cands: completed };
    // 2. correct a subsystem name
    const first = head(target);
    if (top && !domains.includes(first)) {
      const cands = unique(
        near(first, domains).flatMap((d) => {
          const fixed = `${d}${target.slice(first.length)}`;
          return kindOf.has(fixed) || isGroup(fixed) ? [fixed] : suggest(fixed, false).cands;
        }),
      );
      if (cands.length > 0) return { cands };
    }
    // 3. the parent's children ending in the same last two characters
    if (parent !== "") {
      const alike = paths.filter((p) => parentOf(p) === parent && lastOf(p).endsWith(last.slice(-2)));
      if (alike.length > 0) return { cands: alike };
    }
    // 4. a step of a token with no generator
    if (top && kindOf.has(parent) && !generating.has(parent) && (childrenOf(parent).length === 0 || /^\d+$/.test(last))) {
      const hint = stepHint(slotOf(parent));
      if (hint) return { cands: [], hint: `${q(parent)} has no generator, so it makes no step ${q(last)}: write it as ${lastOf(parent)}: { base: ${writtenValue(parent)}, ${hint} }` };
    }
    // 5. per segment, every near name
    const cands = fuzzy(target.split("."), "").filter((c) => c !== target);
    return { cands: unique(cands) };
  };
  const fixOf = (target: string): string => {
    const s = suggest(target, true);
    if (s.hint) return s.hint;
    const tokens = s.cands.filter((c) => kindOf.has(c));
    const groups = s.cands.filter((c) => !kindOf.has(c));
    const parts = [...(tokens.length > 0 ? [didYouMean(tokens)] : []), ...groups.map(holds)];
    if (parts.length > 0) return parts.join("; ");
    const parent = parentOf(target);
    if (kindOf.has(parent)) return didYouMean([parent]);
    if (parent !== "" && isGroup(parent)) return holds(parent);
    return `write the path of a token this theme has${paths[0] ? ` (${paths[0]})` : ""}`;
  };

  // the palettes a role names that nothing makes: told once at the role's `palette` key; the steps that read it are not told again
  const missingPalettes = new Set<string>();
  const missingFor: { path: string; key: string; name: string; palette: string; domain: string }[] = [];
  for (const [path, slot] of slots) {
    const key = slot.steps?.needs;
    const [domain, name] = path.split(".") as [string, string];
    const role = isPlain(theme[domain]) ? (theme[domain] as Dict)[name] : undefined;
    const palette = key !== undefined && isPlain(role) ? role[key] : undefined;
    if (typeof palette !== "string" || palette.includes(".")) continue;
    const target = `${domain}.${palette}`;
    if (exists(target) || childrenOf(target).length > 0) continue;
    missingPalettes.add(target);
    missingFor.push({ path, key: key!, name, palette, domain });
  }

  const unknownToken = (target: string, at: string): void => {
    if (missingPalettes.has(parentOf(target))) return; // told once, at the role's `palette`
    const owner = only.get(target);
    if (owner !== undefined)
      out.push(msg("ref.unknown-token", at, `${q(target)} is made only by the generator of ${owner}, not by the base`, `the base makes ${list(childrenOf(parentOf(target)))}; read one of those, or write ${q(lastOf(target))} in the base's generator`));
    else out.push(msg("ref.unknown-token", at, `unknown token ${q(target)}`, fixOf(target)));
  };

  // ---- references: tokens, mixins, states
  const refs = referencesOf(theme, options.grammar, { variables: true });
  const facts = factsOf(theme, options.grammar);
  const vocab = built.context.vocabulary.states;
  const coreStates = vocab.filter((s) => s.core).map((s) => s.name);
  const aliases = unique([...vocab.filter((s) => !s.core).map((s) => s.name), ...facts.states].filter((s) => !coreStates.includes(s)));
  const states = new Set([...coreStates, ...aliases]);
  const where = (r: Reference): string => formatPath(r.path);
  /** The raw reference places by the token that holds them, so a model-level finding is told at the place written. */
  const sources = new Set(built.tokens.map((t) => t.source ?? t.path));
  const ownerOfRef = (r: Reference): string | undefined => {
    for (let k = r.path.length; k >= 1; k--) {
      const s = formatPath(r.path.slice(0, k));
      if (sources.has(s)) return s;
    }
    return undefined;
  };
  const written = new Map<string, string>();
  for (const r of refs) {
    if (r.kind === "token") {
      const owner = ownerOfRef(r);
      if (owner !== undefined && !written.has(`${owner}|${r.target}`)) written.set(`${owner}|${r.target}`, where(r));
    }
    if (r.kind === "token" && r.scoped && !r.target.includes(".")) continue; // TODO(M1.T3): a family's own names, resolved by the family's domain
    if (r.kind === "token" && !exists(r.target)) {
      const at = where(r);
      if (!r.target.includes(".")) {
        const full = paths.filter((p) => lastOf(p) === r.target);
        out.push(msg("ref.relative", at, `${q(r.target)} is a relative path`, `write the full path${full.length > 0 ? ` (${list(full)})` : " (colors.neutral.900)"}; converting a 0.1 theme: \`refract migrate\` rewrites its relative references`));
      } else if (childrenOf(r.target).length > 0 && !kindOf.has(r.target) && !only.has(r.target)) {
        const pair = modePairOf(childrenOf(r.target), modeSets);
        const t = pair && modePairText(r.target, pair);
        out.push(t ? msg("ref.group", at, `${q(r.target)} has no value of its own: its children ${t.children}`, `${t.fix}, or read one of them (${r.target}.${pair!.v[0]!})`) : msg("ref.group", at, `${q(r.target)} has no value of its own, only ${childrenOf(r.target).length === 1 ? "the child" : "children"} ${list(childrenOf(r.target))}`, `read one of them (${r.target}.${childrenOf(r.target)[0]!}), or give ${r.target} a base`));
      }
      else unknownToken(r.target, at);
    } else if (r.kind === "mixin" && !hasPath(facts, r.target, false)) {
      const segs = r.target.split(".");
      let node: unknown = theme;
      let i = 0;
      while (i < segs.length && isPlain(node) && segs[i]! in node) node = node[segs[i++]!];
      const keys = isPlain(node) && i < segs.length ? Object.keys(node) : [];
      // before `<domain>.mixins` the keys are no mixins: the nearest of the theme's
      const all = i < 2 ? mixinPaths(theme) : [];
      const close = i < 2 ? near(r.target, all) : i < segs.length ? near(segs[i]!, keys).map((k) => [...segs.slice(0, i), k].join(".")) : [];
      out.push(
        msg("ref.unknown-mixin", where(r), `unknown mixin ${q(r.target)}`, close.length > 0 ? didYouMean(close) : all.length > 0 ? `write one of the theme's mixins: ${list(all)}` : i > 1 && keys.length > 0 ? `${segs.slice(0, i).join(".")} holds ${list(keys)}` : "write the path of a mixin of this theme (colors.mixins.solid)"),
      );
    } else if (r.kind === "state" && !states.has(r.target)) {
      // a key under `states` (or a preset's) declares an alias: `buildContext` reports a bad one
      if (r.path[0] === "states" || (r.path[0] === "presets" && r.path.includes("states"))) continue;
      const close = near(r.target, [...aliases, ...coreStates]);
      out.push(msg("ref.unknown-state", where(r), `unknown state ${q(r.target)}`, `${close.length > 0 ? `${didYouMean(close)} ` : ""}this theme's aliases: ${aliases.length > 0 ? list(aliases) : "none"}; core states: ${list(coreStates)}`));
    }
  }

  // ---- component variables: a read needs a set in its component; a mixin's read is checked in each component that uses it
  const scopes = refs.filter((r) => r.kind === "scope");
  const scopeNames = new Set(scopes.map((s) => s.target));
  const mixinScopes = [...scopeNames].filter((s) => MIXIN_SCOPE.test(s));
  const ownerOf = (r: Reference): string | undefined =>
    scopes
      .filter((s) => s.path.length < r.path.length && s.path.every((seg, i) => seg === r.path[i]))
      .sort((a, b) => b.path.length - a.path.length)[0]?.target;
  const own = new Map<string, Set<string>>(); // scope -> variables its own vars set
  const full = new Map<string, Set<string>>(); // scope -> `mixin.variable` its vars set by full path
  const readBy = new Map<string, Set<string>>(); // mixin -> variables it reads
  const add = (m: Map<string, Set<string>>, k: string, v: string): void => void m.set(k, (m.get(k) ?? new Set()).add(v));
  const fullKeys: { r: Reference; mixin: string; name: string }[] = [];
  for (const r of refs) {
    if (r.kind === "var") {
      const owner = ownerOf(r);
      const dot = r.target.lastIndexOf(".");
      if (dot > 0) {
        if (owner !== undefined) add(full, owner, r.target);
        fullKeys.push({ r, mixin: r.target.slice(0, dot), name: r.target.slice(dot + 1) });
      } else if (owner !== undefined) add(own, owner, r.target);
    } else if (r.kind === "local") {
      const owner = ownerOf(r);
      if (owner !== undefined && MIXIN_SCOPE.test(owner)) add(readBy, owner, r.target);
    }
  }
  // the mixins each scope uses, through the mixins they use
  const usesOf = new Map<string, Set<string>>();
  for (const r of refs) if (r.kind === "mixin" && scopeNames.has(r.target)) {
    const owner = ownerOf(r);
    if (owner !== undefined) add(usesOf, owner, r.target);
  }
  const closure = (s: string, seen = new Set<string>()): Set<string> => {
    for (const m of usesOf.get(s) ?? []) if (!seen.has(m)) closure(m, seen.add(m));
    return seen;
  };
  for (const { r, mixin, name } of fullKeys) {
    if (!scopeNames.has(mixin) || !MIXIN_SCOPE.test(mixin)) {
      const close = near(mixin, mixinScopes);
      out.push(msg("ref.unknown-mixin", where(r), `a variable is set by full path, and ${q(mixin)} is not a mixin of this theme`, close.length > 0 ? didYouMean(close.map((m) => `${m}.${name}`)) : `write the full path of a component mixin's variable (components.mixins.control-box.line)`));
      continue;
    }
    const vars = unique([...(readBy.get(mixin) ?? []), ...(own.get(mixin) ?? [])]);
    if (!vars.includes(name)) {
      const close = near(name, vars);
      out.push(msg("ref.unknown-variable", where(r), `${mixin} has no variable ${q(name)}`, close.length > 0 ? didYouMean(close.map((v) => `${mixin}.${v}`)) : vars.length > 0 ? `${mixin} reads ${list(vars)}` : `${mixin} reads no variables: remove this, or read it with { local: ${q(name)} } in the mixin`));
    }
  }
  const componentsUsing = (mixin: string): string[] => [...scopeNames].filter((s) => !MIXIN_SCOPE.test(s) && closure(s).has(mixin));
  for (const r of refs) {
    if (r.kind !== "local") continue;
    const owner = ownerOf(r);
    if (owner === undefined) {
      out.push(msg("ref.local-unset", where(r), `${q(r.target)} is read with local() outside a component`, "local() reads a component's variable: write the value here, or ref() a token"));
    } else if (MIXIN_SCOPE.test(owner)) {
      if (own.get(owner)?.has(r.target)) continue;
      const missing = componentsUsing(owner).filter((c) => !full.get(c)?.has(`${owner}.${r.target}`));
      if (missing.length > 0)
        out.push(msg("ref.local-unset", where(r), `${owner} reads the variable ${q(r.target)}, which ${list(missing)} ${missing.length === 1 ? "does" : "do"} not set`, `set ${q(`${owner}.${r.target}`)} in a part's vars of ${missing.join(", ")}, or give the mixin its own vars: { ${r.target}: … }`));
    } else if (!own.get(owner)?.has(r.target)) {
      const names = [...(own.get(owner) ?? [])];
      const close = near(r.target, names);
      out.push(
        msg(
          "ref.local-unset",
          where(r),
          `${owner} reads the variable ${q(r.target)}, which none of its parts set`,
          names.length === 0 ? `set it in a part's vars (vars: { ${r.target}: … }); ${owner} sets no variables` : `${close.length > 0 ? `${didYouMean(close)} ` : ""}${owner} sets ${list(names)}; set ${q(r.target)} in a part's vars, or read one of those`,
        ),
      );
    }
  }

  // ---- kinds, and the references only the model has (a palette's step): a token's value against its slot's kind. A wrong token is told once, at its own source.
  const seen = new Set<string>();
  const mismatch = (source: string, slot: string, target: string, targetKind: string, at: string): void => {
    const key = `${at}|${target}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(msg("value.kind-mismatch", at, `${source} is a ${slot} token and reads ${target}, a ${targetKind} token`, `read a ${slot} token here, or move this value to a ${targetKind} slot`));
  };
  // an operand of a function (its amount) is judged by the function (`value.function-kind`, with its own fix), so a wrong kind is not told twice
  const walk = (e: Expr, t: Token, source: string, derived: boolean, fields: boolean, operand = false): void => {
    if (e.kind === "ref") {
      const at = written.get(`${t.source ?? t.path}|${e.path}`);
      const target = kindOf.get(e.path);
      if (target === undefined) {
        // a reference nothing wrote (a palette's step): the token's own place
        if (at === undefined && !exists(e.path) && !seen.has(`unknown|${source}|${e.path}`)) {
          seen.add(`unknown|${source}|${e.path}`);
          unknownToken(e.path, source);
        }
      } else if (!fields && !operand && !compatible(t.kind, target, derived, options.numberKinds)) mismatch(t.source ?? t.path, t.kind, e.path, target, at ?? source);
    } else if (e.kind === "derive") e.args.forEach((a, i) => walk(a, t, source, true, fields, i > 0));
    else if (e.kind === "fluid") for (const x of [e.small, e.large]) walk(x, t, source, derived, fields);
    else if (e.kind === "var" && e.fallback) walk(e.fallback, t, source, derived, fields);
    else if (e.kind === "struct") for (const layer of e.layers) for (const f of Object.values(layer)) walk(f, t, source, false, true);
  };
  for (const t of built.tokens) {
    walk(t.value, t, t.source ?? t.path, false, false);
    for (const o of t.overrides) walk(o.value, t, o.source, false, false);
  }
  for (const { path, key, name, palette, domain } of missingFor) {
    const palettes = childrenOf(domain).filter((c) => c !== name && (generating.has(`${domain}.${c}`) || childrenOf(`${domain}.${c}`).length > 0));
    const close = near(palette, palettes);
    out.push(
      msg(
        "ref.unknown-token",
        `${path}.${key}`,
        `${q(path)} names the palette ${q(palette)}, and ${domain} has no palette of that name`,
        `${close.length > 0 ? `${didYouMean(close)} ` : ""}the palettes there are: ${palettes.length > 0 ? list(palettes) : "none (write one, as brand: { ladder: \"#2563eb\" })"}`,
      ),
    );
  }

  // ---- a token read in `css`: its kind against the property's, and the layers of a shadow a property cannot print
  if (options.catalogue) {
    const byPath = new Map(built.tokens.map((t) => [t.path, t]));
    for (const c of cssReads(refs, cssOf(theme, options.grammar))) {
      const e = options.catalogue.entries[c.property];
      const target = kindOf.get(c.target);
      if (e === undefined || target === undefined) continue;
      const at = formatPath(c.path);
      const shown = (k: string): string => (k === "color" ? "colour" : k);
      if (c.direct && e.tokenKind !== undefined && !kindAccepts(e.tokenKind, target))
        out.push(msg("value.kind-mismatch", at, `${c.property} takes a ${shown(e.kind!)} value and reads ${c.target}, a ${shown(target)} token`, `read a ${shown(e.kind!)} token here${e.domains?.[0] ? ` (${e.domains[0]}.…)` : ""}, or write the value`));
      const token = byPath.get(c.target);
      const readBy = options.catalogue.readBy[target];
      if (token !== undefined && readBy !== undefined) for (const p of readProblems(token, c.property, byPath, readBy)) out.push(msg("value.unprintable", at, `${c.property} reads ${c.target}, and ${p.problem}`, p.fix));
    }
  }

  // ---- a brand's write of a token: its references against the theme's token kinds
  if (isPlain(theme["brands"])) {
    const byPath = new Map(built.tokens.map((t) => [t.path, t]));
    const scan = (v: unknown, path: Seg[], rel: string[], derived: boolean, brand: string): void => {
      if (Array.isArray(v)) return v.forEach((x, i) => scan(x, [...path, i], rel, derived, brand));
      if (!isPlain(v)) return;
      if (typeof v["ref"] === "string") {
        let owner = "";
        for (let k = rel.length; k >= 1; k--) if (kindOf.has(rel.slice(0, k).join("."))) { owner = rel.slice(0, k).join("."); break; }
        const target = kindOf.get(v["ref"]);
        // a structured token's fields are not kind-checked (M1.T3.S2)
        const slot = owner && byPath.get(owner)?.value.kind !== "struct" ? kindOf.get(owner) : undefined;
        if (slot !== undefined && target !== undefined && !compatible(slot, target, derived, options.numberKinds)) mismatch(`${formatPath(path.slice(0, 3))}`, slot, v["ref"], target, formatPath([...path, "ref"]));
      }
      for (const [k, x] of Object.entries(v)) scan(x, [...path, k], path.length < 2 || k === "ref" ? rel : [...rel, k], derived || typeof v["ref"] === "string", brand);
    };
    for (const [brand, b] of Object.entries(theme["brands"])) if (isPlain(b)) for (const [domain, dv] of Object.entries(b)) if (isPlain(dv)) for (const [key, x] of Object.entries(dv)) scan(x, ["brands", brand, domain, key], [domain, key], false, brand);
  }

  return inDocumentOrder(theme, out);
}
