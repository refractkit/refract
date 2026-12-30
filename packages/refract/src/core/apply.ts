// `apply` (ADR 0004 decision 2, ADR 0008 decision 5, ADR 0007 decision 4's value rules; Q1014, Q1016, Q1026; M1.T6.S27): a space-separated list of utility names,
// each read against the published catalogue into the declarations `css` would hold and the condition its prefixes name. Pure: the catalogue, the token paths, the
// context and the kinds' text readers are given, so core names no domain and no kind (goal 4). `expandApply` (model/apply-expand.ts) places the result.
import type { Catalogue, MergedShort } from "./catalogue.js";
import { kebab } from "./names/kebab.js";
import { nameRank } from "./names/since.js";
import { nearest } from "./schema/nearest.js";
import { isWidth } from "./grammar/width.js";
import { BASE_KINDS } from "./kinds.js";
import type { CatalogueEntry, KindSpec, Subsystem } from "./subsystem.js";
import type { CssJoin } from "./types/raw-theme.generated.js";
import { hasOwn } from "./is-obj.js";

/** What a prefix list asks for, in the raw `if` vocabulary. Prefixes stack in any order. */
export interface ApplyCondition {
  /** Core states and aliases, camelCase (`focus-visible:` is `focusVisible`). */
  readonly state?: readonly string[];
  /** A breakpoint by name: `md:` is `{ min: "md" }`, `max-md:` is `{ max: "md" }`. */
  readonly at?: { readonly min?: string; readonly max?: string };
  /** `@card/md:` → `{ card: "md" }`. */
  readonly container?: Readonly<Record<string, string>>;
  /** `dark:` or `theme=dark:` → `{ theme: "dark" }`; an on/off mode's `dense:` → `{ dense: true }`. */
  readonly mode?: Readonly<Record<string, string | number | boolean>>;
  /** `reduced-motion:`, `forced-colors:`, … (the condition grammar's environments). */
  readonly env?: readonly string[];
}
/** A token read (`{ ref }`, as `ref()` writes it), a variable read (`{ var }`: `[var(--x)]`), a negative's join (`calc(-1 * …)`) or a literal CSS value. */
export type ApplyValue = { readonly ref: string } | { readonly var: string } | { readonly join: readonly (string | CssJoin["join"][number])[] } | string;
export interface ApplyDeclaration {
  readonly property: string;
  readonly value: ApplyValue;
}
export interface ParsedUtility {
  /** The utility as written, prefixes included. */
  readonly text: string;
  readonly declarations: readonly ApplyDeclaration[];
  readonly condition: ApplyCondition;
  /** The name means another thing too: what it is read as, and a word for each. */
  readonly two?: { readonly problem: string; readonly fix: string };
}
export interface ApplyProblem {
  readonly text: string;
  readonly problem: string;
  readonly fix: string;
}
export interface ApplyEnv {
  readonly catalogue: Catalogue;
  /** Every token path of the theme (generated steps included). */
  readonly tokens: readonly string[];
  /** Token path → its literal value as CSS text (`9999px`), for the tokens that have one: a token named like a keyword of its short, with the keyword's value, reads as that one class. */
  readonly values?: ReadonlyMap<string, string>;
  readonly breakpoints: readonly string[];
  /** Breakpoint name → its width in px, for the message that names the width. */
  readonly breakpointPx?: Readonly<Record<string, number>>;
  /** Container name → its size names. */
  readonly containers: Readonly<Record<string, readonly string[]>>;
  /** Mode name → its values (an on/off mode: `[true, false]`). */
  readonly modes: Readonly<Record<string, readonly (string | number | boolean)[]>>;
  /** The on/off modes: `dense:` alone means on. */
  readonly onOff?: readonly string[];
  /** The state vocabulary (core states and declared aliases), camelCase. */
  readonly states: readonly string[];
  /** The environments a condition takes (the condition grammar's list). */
  readonly environments: readonly string[];
  /** The pseudo-elements a part may style (`before`, `placeholder`): named in the fix for `before:`. */
  readonly pseudoElements?: readonly string[];
  /** Whether a text is a value of a kind (the kind's own reader): `undefined` when the kind has no text reader. */
  readonly isKind?: (kind: string, text: string) => boolean | undefined;
}

/** Whether a written text is a value of a kind, by the kind's own check (a numeric text read as its number); `undefined` when the kind has no check (core names no kind). */
export function kindReads(subs: readonly Subsystem[], kind: string, text: string): boolean | undefined {
  const own = subs.map((x) => x.kinds?.[kind]).find((k) => k !== undefined);
  const spec: KindSpec | undefined = own ?? (hasOwn(BASE_KINDS, kind) ? BASE_KINDS[kind as keyof typeof BASE_KINDS] : undefined);
  if (spec?.check === undefined) return undefined;
  const v = /^-?(?:\d+|\d*\.\d+)$/.test(text) ? Number(text) : text;
  return spec.check(v) === undefined;
}

const q = (s: string): string => JSON.stringify(s);
/** The hint words an arbitrary value may carry (`text-[color:red]`, `text-[length:14px]`), as Tailwind: the word names a kind, `color` for `colour`. */
const HINT_ALIASES: Readonly<Record<string, string>> = { color: "colour" };

/** Splits on `:` outside brackets (`md:p-[calc(1px_+_2px)]`, `text-[color:red]`). */
export function splitPrefixes(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of text) {
    if (ch === "[") depth++;
    if (ch === "]") depth--;
    if (ch === ":" && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}
/** The top-level words of a value: spaces inside parentheses stay (`calc(1rem + 2px) 4px` is two words). */
const words = (v: string): string[] => {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of v) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === " " && depth === 0) {
      if (cur !== "") out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur !== "") out.push(cur);
  return out;
};
/** `[a_b]` → `a b` (an escaped `\_` stays `_`), with its hint when it opens with `<word>:` (`[color:red]`). */
const arbitrary = (s: string): { value: string; hint?: string } | undefined => {
  if (!/^\[.+\]$/.test(s)) return undefined;
  const inner = s.slice(1, -1).split("\\_").map((x) => x.replace(/_/g, " ")).join("_");
  const h = /^([a-z][a-z-]*):(.+)$/.exec(inner);
  return h && !/^(?:https?|data)$/.test(h[1]!) ? { value: h[2]!, hint: HINT_ALIASES[h[1]!] ?? h[1]! } : { value: inner };
};

interface ShortRow {
  readonly short: MergedShort;
  readonly property: string;
  readonly kind: string | undefined;
  /** The entry's `bare` flag: what a bare number after the short means. */
  readonly bare: CatalogueEntry["bare"];
  readonly bareRange: CatalogueEntry["bareRange"];
  readonly hint: string | undefined;
  readonly since: string | undefined;
}
/** The index the parser reads, built once per theme. */
export interface ApplyIndex {
  readonly shorts: readonly ShortRow[];
  /** A bare class (`flex`, `hidden`) → the declarations it sets, one per property that lists it. */
  readonly bare: ReadonlyMap<string, readonly ApplyDeclaration[]>;
  /** Domain → (the name a class writes for a token under it, the token path): the second value rule of the utilities. */
  readonly names: ReadonlyMap<string, ReadonlyMap<string, string>>;
  /** A token's full path as a class writes it (`layout-spacing-md`) → the path: value rule 3. */
  readonly full: ReadonlyMap<string, string>;
  /** Every class name the index can read, for the nearest-name fix. */
  readonly known: readonly string[];
  /** The properties whose entry takes a negative (`negative: true` in the catalogue). */
  readonly negative: ReadonlySet<string>;
  readonly env: ApplyEnv;
}

/** The class name of a token path below a prefix: kebab segments joined by `-` (`brand.600` → `brand-600`). */
const classPath = (path: string): string => path.split(".").map(kebab).join("-");

export function applyIndex(env: ApplyEnv): ApplyIndex {
  const shorts: ShortRow[] = [];
  const bare = new Map<string, ApplyDeclaration[]>();
  const domains = new Set<string>();
  for (const e of Object.values(env.catalogue.entries)) {
    for (const s of e.shorts) {
      shorts.push({ short: s, property: e.property, kind: e.kind, bare: e.bare, bareRange: e.bareRange, hint: e.wordsHint, since: s.since ?? e.since });
      if (s.domains[0] !== undefined) domains.add(s.domains[0]);
    }
    if (e.shorts.length === 0 && e.keywords !== undefined)
      for (const [cls, value] of Object.entries(e.keywords)) bare.set(cls, [...(bare.get(cls) ?? []), { property: e.property, value }]);
  }
  // longest short first, so `gap-x-md` is read as `gap-x` before `gap`
  shorts.sort((a, b) => b.short.short.length - a.short.short.length);
  const names = new Map<string, Map<string, string>>();
  for (const d of domains) {
    const m = new Map<string, string>();
    for (const p of env.tokens) if (p.startsWith(`${d}.`)) m.set(classPath(p.slice(d.length + 1)), p);
    names.set(d, m);
  }
  const full = new Map(env.tokens.map((p) => [classPath(p), p] as const));
  const known = new Set<string>(bare.keys());
  for (const { short } of shorts) {
    for (const k of Object.keys(short.keywords ?? {})) known.add(`${short.short}-${k}`);
    const d = short.domains[0];
    if (d === undefined) continue;
    if (env.tokens.includes(d)) known.add(short.short);
    for (const n of names.get(d)?.keys() ?? []) known.add(`${short.short}-${n}`);
  }
  const negative = new Set(Object.values(env.catalogue.entries).filter((e) => e.negative === true).map((e) => e.property));
  return { shorts, bare, names, full, known: [...known].sort(), negative, env };
}

/** A value inside a function: text wraps as text, a token or a variable as a `join` of the opening, the value and the closing. */
const around = (open: string, v: ApplyValue): ApplyValue => (typeof v === "string" ? `${open}${v})` : { join: [open, ..."join" in v ? v.join : [v as CssJoin["join"][number]], ")"] });

type Read = readonly ApplyDeclaration[] | { problem: string; fix: string };
const isProblem = (r: Read): r is { problem: string; fix: string } => !Array.isArray(r);

/** Whether `v` is a value of `kind`, word by word for a shorthand (`1rem 2px`): `undefined` when the kind has no reader. */
function fits(ix: ApplyIndex, kind: string | undefined, v: string): boolean | undefined {
  if (kind === undefined || ix.env.isKind === undefined) return undefined;
  const whole = ix.env.isKind(kind, v);
  if (whole !== false) return whole;
  const ws = words(v);
  return ws.length > 1 && ws.every((w) => ix.env.isKind!(kind, w) === true);
}

/** The declarations of one utility name (no prefixes), or the reason it reads nothing. A word that means two things goes to `two`, with a word for each; `dash` is the minus the word had. */
function readUtility(name: string, ix: ApplyIndex, two: { problem: string; fix: string }[], dash = ""): Read {
  const shortOf = (n: string): ShortRow | undefined => ix.shorts.find((s) => n === s.short.short || n.startsWith(`${s.short.short}-`));
  if (name.startsWith("!")) return { problem: `${q(name)} is an important utility`, fix: "drop the !: an apply entry takes the part's layer and order like css" };
  // a negative (Q1028): the utility read, then each value negated. A token or a variable becomes the join the `tokens` helper writes by hand,
  // `calc(-1 * …)`; an arbitrary value flips each plain number's sign as text (`2px` → `-2px`, `0` stays `0`) and wraps each function word
  // (`calc(-1 * min(…))`); a keyword, bracketed or not, has no negative. Only entries the catalogue marks `negative` take one.
  if (/^-[a-z]/.test(name)) {
    const pos = readUtility(name.slice(1), ix, two, "-");
    if (isProblem(pos)) return { problem: pos.problem.split(q(name.slice(1))).join(q(name)), fix: pos.fix.replace(/did you mean "([^"]+)"\?/, (_m, n: string) => `did you mean "-${n}"?`).replace(/^write its full path: /, "write its full path: -") };
    const takes = [...new Set(ix.shorts.filter((r) => ix.negative.has(r.property)).map((r) => r.short.short))].sort();
    const out: ApplyDeclaration[] = [];
    for (const d of pos) {
      if (!ix.negative.has(d.property)) return { problem: `${q(name)}: ${d.property} takes no negative`, fix: `negatives are for ${takes.join(", ")}` };
      if (typeof d.value !== "string") {
        out.push({ property: d.property, value: around("calc(-1 * ", d.value) });
        continue;
      }
      const flipped: string[] = [];
      for (const w of words(d.value)) {
        const n = /^([+-]?)(\d*\.?\d+)([a-z%]*)$/i.exec(w);
        if (n) flipped.push(Number(n[2]) === 0 ? w.replace(/^[+-]/, "") : `${n[1] === "-" ? "" : "-"}${n[2]}${n[3]}`);
        else if (/^[a-z-]+\(.*\)$/i.test(w)) flipped.push(`calc(-1 * ${w})`);
        else return { problem: `${q(name)}: ${q(w)} is a keyword, which has no negative`, fix: `write ${name.slice(1)}` };
      }
      out.push({ property: d.property, value: flipped.join(" ") });
    }
    return out;
  }
  if (/\/\d+$/.test(name)) return { problem: `${q(name)} has an opacity modifier`, fix: "write a colour token with its alpha (a colour's alpha variant), or an arbitrary value (bg-[oklch(60%_0.1_250_/_50%)])" };
  interface Hit {
    decls: readonly ApplyDeclaration[];
    kind?: string | undefined;
    literal?: string;
    arbitrary?: true;
    far?: boolean;
    rank: number;
    /** The token, and its word by the full path. */
    token?: string;
    word?: string;
  }
  const hits = new Map<string, Hit>();
  let clash: string | undefined;
  const bares = new Map<string, Hit>();
  const bareHit = ix.bare.get(name);
  if (bareHit) hits.set(`bare:${name}`, { decls: bareHit, rank: nameRank(ix.env.catalogue.entries[bareHit[0]!.property]!.since, false, true) });
  let outOfRange: { problem: string; fix: string } | undefined;
  for (const { short, property, kind, bare, bareRange, since } of ix.shorts) {
    const props = short.properties.length > 0 ? short.properties : [property];
    const key = `${short.short}:${props.join(",")}`;
    const decls = (value: ApplyValue): ApplyDeclaration[] => props.map((p) => ({ property: p, value: short.wrap === undefined ? value : around(`${short.wrap}(`, value) }));
    const domain = short.domains[0];
    /** What a keyword, a number or a value in brackets shares. */
    const word = { rank: nameRank(since, short.root, true), kind };
    const read = (path: string) => ({ decls: decls({ ref: path }), token: path, rank: nameRank(since, short.root, false), word: `${short.short}-${classPath(path)}`, kind });
    if (name === short.short) {
      if (domain !== undefined && ix.env.tokens.includes(domain)) hits.set(key, read(domain));
      continue;
    }
    if (!name.startsWith(`${short.short}-`)) continue;
    const rest = name.slice(short.short.length + 1);
    const lit = arbitrary(rest);
    if (lit !== undefined) {
      if (lit.hint !== undefined && lit.hint !== kind) continue;
      // `[var(--x)]` is a variable read, any kind (the css form `{ var: "--x" }`)
      const v = /^var\((--[A-Za-z0-9_-]+)\)$/.exec(lit.value);
      if (v) hits.set(key, { decls: decls({ var: v[1]! }), ...word, arbitrary: true });
      else hits.set(key, { decls: decls(lit.value), ...word, literal: lit.value, arbitrary: true });
      continue;
    }
    // value rules (ADR 0007 decision 4): a keyword; a token in the short's one domain; any other token by its full path. A keyword and a short-domain token with one name is the error naming both, unless the token's value is the keyword's: then one class, reading the token (ADR 0007 decision 4, ADR 0008 decision 3)
    const keyword = short.keywords?.[rest];
    const own = domain === undefined ? undefined : ix.names.get(domain)?.get(rest);
    const both = keyword !== undefined && own !== undefined && ix.env.values?.get(own) !== keyword;
    if (both && word.rank === 0) {
      clash ??= `${q(name)} is both the keyword ${q(keyword)} and the token ${own}: write the token's full path (${short.short}-${classPath(own)}) or the keyword's value in css`;
      continue;
    }
    if (keyword !== undefined && (own === undefined || both)) hits.set(key, { decls: decls(keyword), ...word });
    if (own !== undefined) hits.set(`${key} `, read(own));
    else if (keyword !== undefined) continue;
    else if (ix.full.has(rest)) {
      const path = ix.full.get(rest)!;
      hits.set(key, { ...read(path), far: !short.domains.some((d) => path.startsWith(`${d}.`)) });
    } else if (/^-?\d*\.?\d+$/.test(rest)) {
      const n = Number(rest);
      const signed = rest.startsWith("-") && ix.negative.has(property);
      // a bare 0 is a zero length after any length short
      const unit = bare ?? (kind === "length" && n === 0 && (signed || !rest.startsWith("-")) ? "number" : undefined);
      if (unit === undefined) continue;
      // one spelling of a negative: the minus before the utility
      if (signed) {
        outOfRange ??= { problem: `${q(name)}: the minus goes before the utility`, fix: `write -${short.short}-${rest.slice(1)}` };
        continue;
      }
      const lo = bareRange?.min ?? (bare === "percent" ? 0 : undefined);
      // a number past the safe range would print as another number
      const hi = bareRange?.max ?? (bare === "percent" ? 100 : Math.abs(n) > Number.MAX_SAFE_INTEGER ? Number.MAX_SAFE_INTEGER : undefined);
      if ((lo !== undefined && n < lo) || (hi !== undefined && n > hi) || (bareRange?.int && !Number.isInteger(n))) {
        const range = `${bareRange?.int ? "a whole number" : "a number"}${lo === undefined ? (hi === undefined ? "" : `, at most ${hi}`) : hi === undefined ? `, ${lo} or more` : ` from ${lo} to ${hi}`}`;
        outOfRange ??= { problem: `${q(name)}: ${rest} is out of range, ${short.short} takes ${range}`, fix: `after ${short.short}- write ${range}; or a token of ${domain ?? "its domain"}, or an arbitrary value (${short.short}-[…])` };
        continue;
      }
      const value = unit === "px" ? `${n}px` : unit === "percent" ? String(+(n / 100).toFixed(6)) : String(n);
      bares.set(key, { decls: decls(value), ...word });
    }
  }
  // a full path on a short several properties share: the property that lists the token's domain
  if ([...hits.values()].some((h) => !h.far)) for (const [k, h] of hits) if (h.far) hits.delete(k);
  // arbitrary values on a short two properties share: the value's kind picks (Tailwind's rule); a hint (`text-[color:red]`) names it
  if (hits.size > 1 && [...hits.values()].every((h) => h.literal !== undefined)) {
    const unfit = [...hits].filter(([, h]) => fits(ix, h.kind, h.literal!) === false);
    if (unfit.length < hits.size) for (const [k] of unfit) hits.delete(k);
  }
  // of two meanings the one of the lower rank holds (`border-t-strong` is the width, `decoration-2` the colour 2)
  const found = [...hits.values(), ...bares.values()].sort((a, b) => a.rank - b.rank);
  const low = clash === undefined ? found[0]?.rank : 0;
  for (const m of [hits, bares]) for (const [k, h] of m) if (h.rank > low!) m.delete(k);
  const other = found.find((h) => h.rank > low! && h.token !== found[0]!.token);
  // a number one property reads and a token another reads is an error naming both (`colors: { 2 }` and `border-2`); a token of the number's own property was read above
  const num = [...bares.values()][0]?.decls[0];
  if (num !== undefined) {
    const t = [...hits.values()].map((h) => h.decls[0]!).find((d) => typeof d.value === "object" && "ref" in d.value);
    if (t !== undefined) {
      const path = (t.value as { ref: string }).ref;
      const head = name.slice(0, name.lastIndexOf("-") + 1);
      return { problem: `${q(name)} is both a number (${num.property}: ${num.value as string}) and the token ${path} (${t.property})`, fix: `for the number write ${head}[${num.value as string}], for the token ${head}${classPath(path)}` };
    }
  }
  if (hits.size === 0) for (const [k, h] of bares) hits.set(k, h);
  if (hits.size === 0 && outOfRange !== undefined) return outOfRange;
  if (clash !== undefined) return { problem: clash, fix: "a keyword and a token can't share a utility name" };
  if (hits.size === 1) {
    const h = [...hits.values()][0]!;
    if (h.literal !== undefined && fits(ix, h.kind, h.literal) === false) return { problem: `${q(h.literal)} is not a ${h.kind} value`, fix: `write a ${h.kind} (${name.slice(0, name.indexOf("-["))}-[…])` };
    // said, since a token added later may take a word over; what brackets hold no token changes
    if (other !== undefined && !h.arbitrary) {
      const [a, b] = [h, other].map(({ token, word, decls }) => [
        `${token ?? (decls[0]!.value as string)} (${decls.map((d) => kebab(d.property)).join(" and ")})`,
        word === undefined ? `css: { ${decls.map((d) => `${d.property}: ${q(d.value as string)}`).join(", ")} }` : q(dash + word),
      ]);
      two.push({ problem: `is ${a![0]}, not ${b![0]}`, fix: `write ${a![1]}, or ${b![1]}` });
    }
    return h.decls;
  }
  if (hits.size > 1) {
    const what = [...hits.values()].map((h) => h.decls.map((x) => x.property).join(" and ")).join(", ");
    const hs = [...hits.values()];
    const hint = (k: string | undefined): string => (k === "colour" ? "color" : (k ?? "length"));
    const at = name.indexOf("-[");
    return {
      problem: `${q(name)} reads more than one property: ${what}`,
      fix: hs.every((h) => h.arbitrary) && at > 0 ? `name the kind: ${[...new Set(hs.map((h) => hint(h.kind)))].map((k) => q(`${name.slice(0, at)}-[${k}:${name.slice(at + 2)}`)).join(" or ")}` : "write it in css, which names the property",
    };
  }
  const s = shortOf(name);
  // ADR 0007 decision 4 value rule 3: a token outside the short's one domain takes its full path, so adding a token never renames a utility
  if (s !== undefined && name.startsWith(`${s.short.short}-`)) {
    const rest = name.slice(s.short.short.length + 1);
    for (const d of s.short.domains.slice(1)) {
      const path = ix.env.tokens.find((p) => p.startsWith(`${d}.`) && classPath(p.slice(d.length + 1)) === rest);
      if (path !== undefined) return { problem: `${q(name)} names ${path}, outside ${s.short.short}'s domain ${s.short.domains[0]}`, fix: `write its full path: ${s.short.short}-${classPath(path)}` };
    }
  }
  // a number on a short none of whose rows takes one says so, with the tokens the short reads
  const noNumber = s !== undefined && /^-?\d*\.?\d+$/.test(name.slice(s.short.short.length + 1)) && !ix.shorts.some((r) => r.short.short === s.short.short && r.bare);
  const problem = `${q(name)} is not a utility of this theme${noNumber ? `: ${s.short.short} takes no bare number` : ""}`;
  // a class of the same short, or of none: `order-none` is not a typo of `border-none`
  const closest = noNumber ? undefined : nearest(name, ix.known);
  const near = s === undefined || closest?.startsWith(s.short.short) ? closest : undefined;
  if (near !== undefined) return { problem, fix: `did you mean ${q(near)}?` };
  const hint = ix.shorts.find((r) => r.hint && r.short.short === s?.short.short)?.hint;
  if (hint) return { problem, fix: hint };
  const d = s?.short.domains[0];
  if (s?.bare && d === undefined) return { problem, fix: `${s.short.short} takes ${Object.keys(s.short.keywords ?? {}).join(", ")} or a number` };
  if (s !== undefined && d !== undefined) {
    const list = [...(ix.names.get(d)?.keys() ?? [])];
    return { problem, fix: list.length > 0 ? `${s.short.short} reads ${d}: ${list.slice(0, 10).join(", ")}${list.length > 10 ? ", …" : ""}` : `${s.short.short} reads ${d}, which has no tokens: add one, or write an arbitrary value (${s.short.short}-[…])${s.bare ? `, or ${s.bare === "px" ? "a px number" : "a number"} (${s.short.short}-2)` : ""}` };
  }
  return { problem, fix: "write the declaration in css" };
}

interface Into {
  state: string[];
  at?: { min?: string; max?: string };
  container?: Record<string, string>;
  mode?: Record<string, string | number | boolean>;
  env: string[];
}
/** One prefix into the condition it adds, or the reason it is not one. */
function readPrefix(p: string, env: ApplyEnv, into: Into): { problem: string; fix: string } | undefined {
  const onOff = env.onOff ?? [];
  const literal = /^(min|max)-\[(.*)\]$/.exec(p);
  if (literal) {
    const [, side, width] = literal as unknown as [string, "min" | "max", string];
    if (!isWidth(width)) return { problem: `${q(p)} is not a width`, fix: `write ${side}-[700px]: a number and px, rem or em (a breakpoint is ${side === "min" ? "md:" : "max-md:"})` };
    if (into.at?.[side] !== undefined) return { problem: side === "min" ? `two breakpoints in one utility (${into.at.min} and ${width})` : `two max breakpoints in one utility`, fix: "keep one" };
    into.at = { ...into.at, [side]: width };
    return undefined;
  }
  const maxBp = /^max-([A-Za-z0-9_-]+)$/.exec(p);
  if (maxBp && env.breakpoints.includes(maxBp[1]!)) {
    if (into.at?.max !== undefined) return { problem: `two max breakpoints in one utility`, fix: "keep one" };
    into.at = { ...into.at, max: maxBp[1]! };
    return undefined;
  }
  const cont = /^@([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)$/.exec(p);
  if (cont) {
    const sizes = env.containers[cont[1]!];
    if (sizes === undefined) return { problem: `${q(cont[1]!)} is not a container`, fix: `containers: ${Object.keys(env.containers).join(", ") || "none declared"}` };
    if (!sizes.includes(cont[2]!)) return { problem: `${q(cont[2]!)} is not a size of the container ${cont[1]}`, fix: `sizes: ${sizes.join(", ")}` };
    into.container = { ...into.container, [cont[1]!]: cont[2]! };
    return undefined;
  }
  if (env.environments.includes(p)) {
    into.env.push(p);
    return undefined;
  }
  const eq = /^([A-Za-z0-9_-]+)=([A-Za-z0-9_-]+)$/.exec(p);
  if (eq) {
    const mode = Object.keys(env.modes).find((m) => kebab(m) === eq[1] || m === eq[1]);
    if (mode !== undefined && onOff.includes(mode)) {
      const v = ["on", "true"].includes(eq[2]!) ? true : ["off", "false"].includes(eq[2]!) ? false : undefined;
      if (v === undefined) return { problem: `${q(p)}: ${mode} is an on/off mode`, fix: `write ${kebab(mode)}: (on) or ${kebab(mode)}=off:` };
      into.mode = { ...into.mode, [mode]: v };
      return undefined;
    }
    const val = mode === undefined ? undefined : env.modes[mode]!.find((v) => kebab(String(v)) === eq[2] || String(v) === eq[2]);
    if (mode === undefined || val === undefined) return { problem: `${q(p)} is no mode value`, fix: `modes: ${Object.entries(env.modes).map(([m, v]) => `${m} (${v.join(", ")})`).join("; ") || "none"}` };
    into.mode = { ...into.mode, [mode]: val };
    return undefined;
  }
  const state = env.states.find((s) => kebab(s) === p);
  const bp = env.breakpoints.includes(p);
  const flag = Object.keys(env.modes).find((m) => onOff.includes(m) && kebab(m) === p);
  const modes = Object.entries(env.modes).filter(([m, vs]) => !onOff.includes(m) && vs.map((v) => kebab(String(v))).includes(p));
  const meanings = [state !== undefined && "a state", bp && "a breakpoint", flag !== undefined && `the on/off mode ${flag}`, ...modes.map(([m]) => `a value of the mode ${m}`)].filter((x): x is string => typeof x === "string");
  if (meanings.length > 1) return { problem: `${q(p)} is ${meanings.join(" and ")}`, fix: modes.length > 0 ? `${bp ? `for the width, write it in the \`at\` group or as \`min-[${env.breakpointPx?.[p] ?? "<width>"}px]:\`; ` : ""}for the mode, write ${modes.map(([m]) => q(`${kebab(m)}=${p}:`)).join(" or ")}` : "rename one" };
  if (state !== undefined) {
    into.state.push(state);
    return undefined;
  }
  if (bp) {
    if (into.at?.min !== undefined) return { problem: `two breakpoints in one utility (${into.at.min} and ${p})`, fix: "keep one; a range is md:max-lg:" };
    into.at = { ...into.at, min: p };
    return undefined;
  }
  if (flag !== undefined) {
    into.mode = { ...into.mode, [flag]: true };
    return undefined;
  }
  if (modes.length === 1) {
    const [m, vs] = modes[0]!;
    into.mode = { ...into.mode, [m]: vs.find((v) => kebab(String(v)) === p)! };
    return undefined;
  }
  if (p.startsWith("-")) return { problem: `${q(p)} is not a prefix`, fix: `a negative's dash goes on the utility, after the prefixes (${p.slice(1)}:-mx-md)` };
  if (/^[a-z]+[A-Z]/.test(p)) return { problem: `${q(p)} is camelCase`, fix: `prefixes are kebab-case: ${q(kebab(p))}:` };
  if (/^(?:group|peer)-/.test(p)) return { problem: `${q(p)} reads another element`, fix: "write a when entry with a within read (when: [{ if: { within: { part: …, state: … } }, apply: … }])" };
  if (/^(?:aria|data)-/.test(p)) return { problem: `${q(p)} is an attribute, not a state`, fix: "write the core state or a declared alias that holds it (busy:), or a when entry with aria / data" };
  if ((env.pseudoElements ?? []).includes(p) || ["before", "after"].includes(p)) return { problem: `${q(p)} is a pseudo-element`, fix: `write it in a pseudo block: pseudo: { ${p}: { apply: … } }` };
  const near = nearest(p, [...env.states.map(kebab), ...env.breakpoints, ...Object.values(env.modes).flat().map((v) => kebab(String(v))), ...env.environments]);
  return { problem: `${q(p)} is not a state, breakpoint, container, mode value or environment`, fix: near ? `did you mean ${q(near)}?` : "states (hover:, focus-visible:), breakpoints (md:, max-md:), containers (@card/md:), modes (dark:, density=compact:)" };
}

/** Reads an `apply` string: each utility's declarations and condition, and a problem per utility that reads nothing. */
export function parseApply(text: string, ix: ApplyIndex): { utilities: ParsedUtility[]; problems: ApplyProblem[] } {
  const utilities: ParsedUtility[] = [];
  const problems: ApplyProblem[] = [];
  const all = text.split(/\s+/).filter((x) => x !== "");
  /** The states of the `group-<state>:name` words of one utility `name`, camelCase (two of them: the fix writes the whole entry with `state: { any: [...] }`, 3). */
  const groups = (name: string): string[] => all.filter((u) => u.endsWith(`:${name}`) && u.startsWith("group-")).map((u) => ix.env.states.find((x) => `group-${kebab(x)}:${name}` === u)).filter((x): x is string => x !== undefined);
  for (const u of all) {
    const parts = splitPrefixes(u);
    const name = parts.pop()!;
    const into: Into = { state: [], env: [] };
    const bad = parts.map((p) => readPrefix(p, ix.env, into)).find((x) => x !== undefined);
    if (bad) {
      const both = parts.length === 1 && u.startsWith("group-") ? groups(name) : [];
      problems.push({ text: u, ...bad, ...(both.length > 1 && { fix: `write when: [{ if: { within: { part: "root", state: { any: ${JSON.stringify(both)} } } }, apply: ${q(name)} }]` }) });
      continue;
    }
    const two: { problem: string; fix: string }[] = [];
    const read = readUtility(name, ix, two);
    if (isProblem(read)) {
      problems.push({ text: u, ...read });
      continue;
    }
    const condition: ApplyCondition = {
      ...(into.state.length > 0 && { state: [...new Set(into.state)] }),
      ...(into.at !== undefined && { at: into.at }),
      ...(into.container !== undefined && { container: into.container }),
      ...(into.mode !== undefined && { mode: into.mode }),
      ...(into.env.length > 0 && { env: [...new Set(into.env)] }),
    };
    utilities.push({ text: u, declarations: read, condition, ...(two.length > 0 && { two: two[0]! }) });
  }
  return { utilities, problems };
}
