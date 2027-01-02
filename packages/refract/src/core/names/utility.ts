// Utility and atom names, the value part (ADR 0007 decision 4; Q420, Q421; M2.5.T1.S2). A name is `<property>-<value>` read off the published catalogue (`CatalogueData`,
// `schema/catalogue.v1.json`) and the theme's token paths, so any implementation derives the same names from the same two. Conditions (`md:`, `hover:`) are M2.5.T1.S6's, bare
// numbers (`outline-2`) M2.5.T1.S5's. Pure and core-internal: the build entry's clash check reads it; no runtime entry imports it.
import type { CatalogueData, CatalogueDataEntry, CatalogueDataShort } from "../catalogue-data.js";
import { kebab } from "./kebab.js";
import { nearest } from "../schema/nearest.js";
import { nameRank } from "./since.js";
import { conditionPrefix, cssEscape } from "./prefixes.js";
import type { PrefixIssue, PrefixNamespace, UtilityConditions } from "./prefixes.js";

/** What a utility sets: a CSS property (camelCase, as the catalogue keys it) or a short (`text`), and a token's full path or a catalogue keyword (the word: `full`, `flex`). */
export interface UtilityValue {
  /** The CSS property in camelCase (`paddingInline`). With a short alone, the token's domain picks the property among the short's (`text`: `color` or `fontSize`). */
  readonly property?: string;
  /** One of the property's shorts (`size` for `width`); absent, the property's first. */
  readonly short?: string;
  /** A token's full path (`layout.spacing.md`). */
  readonly token?: string;
  /** A keyword as the catalogue writes it: the word after the short (`full` of `w`), or the whole class of a property with no short (`flex`, `items-center`). */
  readonly keyword?: string;
  /** The negative form (`-m-md`), for an entry the catalogue marks `negative`. */
  readonly negative?: boolean;
}
export interface UtilityNameOptions {
  /** The theme prefix, first in the class (`df-p-md`); empty or absent, none. */
  readonly prefix?: string;
  /** The atom form: `_` + the name (`_p-md`, `df_p-md`). */
  readonly atom?: boolean;
}
/** `utilityName`'s options: the conditions its prefixes name (`md:`, `hover:`), read against the theme's names (`prefixNamespace(context)`; absent, the standard breakpoints and core states). */
export interface UtilityNameConditionOptions extends UtilityNameOptions {
  readonly conditions?: UtilityConditions;
  readonly namespace?: PrefixNamespace;
}
/** Why a value has no name. */
export interface UtilityNameError {
  readonly kind: "unknown-property" | "unknown-short" | "no-domain" | "no-short" | "no-value" | "unknown-token" | "unknown-keyword" | "no-negative" | "unknown-condition";
  readonly problem: string;
  readonly fix: string;
}
/**
 * A name: `value` is the class without prefix or `_` (`p-md`, `md:p-md`), `name` as printed (`df-p-md`, `df-md:p-md`; the manifest's plain form); `form` is the value form (1 keyword, 2 a token
 * of the short domain, 3 a full path). `utilityName` adds `selector`, the class as a selector, `CSS.escape`d (`.df-md\:p-md`), and `conditions`, the prefix string (`md:hover`).
 */
export interface UtilityName {
  readonly name: string;
  readonly selector?: string;
  readonly conditions?: string;
  readonly value: string;
  readonly form: 1 | 2 | 3;
  readonly property: string;
  readonly short?: string;
}
export type UtilityNameResult = UtilityName | { readonly error: UtilityNameError };

const q = (s: string): string => JSON.stringify(s);
/** A path as a class writes it: kebab segments joined by `-` (`brand.600` → `brand-600`, `fontSize.sm` → `font-size-sm`). */
export const classPath = (path: string): string => path.split(".").map(kebab).join("-");
const inDomain = (path: string, domain: string): boolean => path === domain || path.startsWith(`${domain}.`);
/** The class as printed: the prefix first, then `-` (a utility) or `_` (an atom), then the name. */
const printed = (value: string, o: UtilityNameOptions): string => `${o.prefix ?? ""}${o.atom ? "_" : o.prefix ? "-" : ""}${value}`;

/** The rows a value may be named by: one per short (with the entry it sits under), or the entry alone when it has no short. */
interface Row {
  readonly property: string;
  readonly entry: CatalogueDataEntry;
  readonly short?: CatalogueDataShort;
  /** The short serves more than one property (`text`, `font`, `border`, `outline`): only a token's domain picks the property. */
  readonly shared?: true;
}
const shortCache = new WeakMap<CatalogueData, ReadonlyMap<string, number>>();
/** Per short: how many properties list it. */
const shortsOf = (catalogue: CatalogueData): ReadonlyMap<string, number> => {
  let m = shortCache.get(catalogue);
  if (m === undefined) {
    const made = new Map<string, number>();
    for (const e of Object.values(catalogue.properties)) for (const x of e.shorts) made.set(x.short, (made.get(x.short) ?? 0) + 1);
    shortCache.set(catalogue, (m = made));
  }
  return m;
};
/** The rows of one entry: one per short, or the entry alone when it has no short. */
const entryRows = (catalogue: CatalogueData, property: string, entry: CatalogueDataEntry): Row[] =>
  entry.shorts.length === 0
    ? [{ property, entry }]
    : entry.shorts.map((short) => {
        return { property, entry, short, ...(shortsOf(catalogue).get(short.short)! > 1 && { shared: true as const }) };
      });
const rowsOf = (catalogue: CatalogueData, property: string): Row[] => {
  const entry = catalogue.properties[property];
  return entry === undefined ? [] : entryRows(catalogue, property, entry);
};
/** Every row of a short, across the entries (`text` sits under `color` and `fontSize`). */
const rowsOfShort = (catalogue: CatalogueData, short: string): Row[] =>
  Object.entries(catalogue.properties).flatMap(([property, entry]) => entryRows(catalogue, property, entry).filter((r) => r.short?.short === short));
const domainsOf = (r: Row): readonly string[] => r.short?.domains ?? r.entry.domains;
const keywordsOf = (r: Row): Readonly<Record<string, string | undefined>> => r.short?.keywords ?? r.entry.keywords;
/** What a name starts with: the short, or the CSS name (kebab) of a property with no short. */
const headOf = (r: Row): string => r.short?.short ?? kebab(r.property);

/** Why `nameRow` has no name; `explain` words it, so the build entry (which only names values that exist) carries no message text. */
type Bad = "unknown-keyword" | "no-negative-keyword" | "unknown-token" | "no-negative";
const explain = (bad: Bad, r: Row, v: UtilityValue): UtilityNameResult => {
  const head = headOf(r);
  const error = (kind: UtilityNameError["kind"], problem: string, fix: string): UtilityNameResult => ({ error: { kind, problem, fix } });
  if (bad === "unknown-token") return error(bad, `${v.token} is not a token of this theme`, "name an existing token by its full path");
  if (bad === "no-negative") return error(bad, `${r.property} takes no negative`, `write ${head} without the leading -`);
  if (bad === "no-negative-keyword") return error("no-negative", `the keyword ${q(v.keyword!)} has no negative`, `write ${r.short === undefined ? v.keyword! : `${head}-${v.keyword}`}`);
  const known = Object.keys(keywordsOf(r));
  return error(bad, `${q(v.keyword!)} is not a keyword of ${head}`, known.length > 0 ? `${head} takes ${known.join(", ")}` : `${head} takes no keyword: name a token`);
};
/** The value part of one row and value; `tokens` only answers whether a token exists. */
function nameRow(r: Row, v: UtilityValue, has: (path: string) => boolean, o: UtilityNameOptions): UtilityName | { readonly bad: Bad } {
  const head = headOf(r);
  const sign = (value: string): string => (v.negative ? `-${value}` : value);
  const done = (value: string, form: 1 | 2 | 3): UtilityName => ({ name: printed(sign(value), o), value: sign(value), form, property: r.property, ...(r.short !== undefined && { short: r.short.short }) });
  if (v.keyword !== undefined) {
    const css = keywordsOf(r)[v.keyword];
    if (css === undefined) return { bad: "unknown-keyword" };
    if (v.negative) return { bad: "no-negative-keyword" };
    // value form 1: the catalogue gives the whole name
    return done(r.short === undefined ? v.keyword : `${head}-${v.keyword}`, 1);
  }
  const path = v.token!;
  if (!has(path)) return { bad: "unknown-token" };
  if (v.negative && r.entry.negative !== true) return { bad: "no-negative" };
  const first = domainsOf(r)[0];
  if (first !== undefined && inDomain(path, first)) {
    // value form 2: the path inside the short domain. The domain's root has no value part: the short, or, for a short several properties share, the bare short only for the property the
    // catalogue marks `root`, the others' CSS name (`font-family`, ADR 0007 decision 4). A token named like a keyword of the short prints the keyword's class: `utilityNames` reports the clash
    if (path === first) return done(r.shared && r.short?.root !== true ? kebab(r.property) : head, 2);
    return done(`${head}-${classPath(path.slice(first.length + 1))}`, 2);
  }
  // value form 3: any other token, a later default domain's included, by its full path
  return done(`${head}-${classPath(path)}`, 3);
}

/**
 * The name of one utility (or, with `atom`, its atom): the naming grammar's value forms, first that applies. 1. a keyword: the catalogue's whole name (`flex`, `w-full`); 2. a token of the
 * short's one short domain (its first): the path inside it, `-` joined (`p-md`, `bg-brand-600`), the domain's root alone (`p`); 3. any other token: its full path (`w-layout-spacing-md`).
 * A short serving properties of different domains is picked by the token's domain (`text` + `colors.ink` is `color`). A property with no short uses its CSS name. `tokens` is every token path.
 * `conditions` prefixes the canonical condition string (`conditionPrefix`: `md:hover:p-md`), whatever order the set was written in.
 */
export function utilityName(v: UtilityValue, catalogue: CatalogueData, tokens: Iterable<string>, o: UtilityNameConditionOptions = {}): UtilityNameResult {
  const r = valueName(v, catalogue, tokens, o);
  if ("error" in r) return r;
  // the conditions come first, joined by `:` (ADR 0007 decision 4): `md:hover:p-md`, after the theme prefix (`df-md:p-md`)
  const pre = o.conditions === undefined ? "" : conditionPrefix(o.conditions, o.namespace);
  if (typeof pre !== "string") return { error: { kind: "unknown-condition", ...pre.error } };
  return { ...r, ...utilityClass(r.value, pre, o) };
}
/** A value name (`p-md`) under a canonical prefix string (`md:hover`, `""` for none): the class value, as printed (theme prefix first) and as a selector (`CSS.escape`d). */
export function utilityClass(value: string, pre: string, o: UtilityNameOptions = {}): Pick<UtilityName, "name" | "value" | "selector" | "conditions"> {
  const v = pre === "" ? value : `${pre}:${value}`;
  const name = printed(v, o);
  return { name, value: v, selector: `.${cssEscape(name)}`, ...(pre !== "" && { conditions: pre }) };
}
/** What a catalogue's rows call themselves: per head (`p`, `bg`, `background`) the properties that start a token's name with it, and per keyword name how many properties have it. */
interface Heads { readonly heads: ReadonlyMap<string, readonly { readonly property: string; readonly row: Row }[]>; readonly roots: ReadonlyMap<string, readonly { readonly property: string; readonly row: Row }[]>; readonly words: ReadonlyMap<string, number> }
const headCache = new WeakMap<CatalogueData, Heads>();
const pathCache = new WeakMap<ReadonlySet<string>, ReadonlyMap<string, readonly string[]>>();
const into = <T>(m: Map<string, T[]>, k: string, v: T): void => void (m.get(k)?.push(v) ?? m.set(k, [v]));
function headsOf(catalogue: CatalogueData): Heads {
  let h = headCache.get(catalogue);
  if (h === undefined) {
    const heads = new Map<string, { property: string; row: Row }[]>(), roots = new Map<string, { property: string; row: Row }[]>(), words = new Map<string, number>();
    for (const [property, entry] of Object.entries(catalogue.properties)) {
      const row = entryRows(catalogue, property, entry)[0]!;
      // the `background` shorthand is read by the colour's row, under its own name
      for (const [name, head] of [[property, headOf(row)], ...(property === "backgroundColor" ? [["background", "background"]] : [])] as [string, string][]) {
        into(heads, head, { property: name, row });
        into(roots, row.shared && row.short?.root !== true ? kebab(name) : head, { property: name, row });
        for (const k of Object.keys(keywordsOf(row))) {
          const word = row.short === undefined ? k : `${head}-${k}`;
          words.set(word, (words.get(word) ?? 0) + 1);
        }
      }
    }
    headCache.set(catalogue, (h = { heads, roots, words }));
  }
  return h;
}
/**
 * Whether an atom may take the name of this value (the name without its condition): only when the theme's tokens and the catalogue give that name no other meaning, whatever the components use, so a part's
 * class string never depends on another part. A token goes before a keyword; two tokens with one name (`colors.sm` and `typography.fontSize.sm` are both `text-sm`) share none.
 */
export function atomIsSole(name: string, mine: { readonly property: string; readonly token?: string }, catalogue: CatalogueData, tokens: ReadonlySet<string>): boolean {
  const { heads, roots, words } = headsOf(catalogue);
  let paths = pathCache.get(tokens);
  if (paths === undefined) {
    const made = new Map<string, string[]>();
    for (const t of tokens) into(made, classPath(t), t);
    pathCache.set(tokens, (paths = made));
  }
  const other = (property: string, token: string): boolean => property !== mine.property || token !== mine.token;
  // the name of a domain's own token
  for (const { property, row } of roots.get(name) ?? []) {
    const first = domainsOf(row)[0];
    if (first !== undefined && tokens.has(first) && other(property, first)) return false;
  }
  for (let i = name.indexOf("-"); i > 0; i = name.indexOf("-", i + 1)) {
    const rest = name.slice(i + 1);
    for (const { property, row } of heads.get(name.slice(0, i)) ?? []) {
      const first = domainsOf(row)[0];
      // a token inside the short's domain is named by the path in it, any other by its full path
      const within = first === undefined ? [] : (paths.get(`${classPath(first)}-${rest}`) ?? []).filter((t) => inDomain(t, first));
      const full = (paths.get(rest) ?? []).filter((t) => first === undefined || !inDomain(t, first));
      if ([...within, ...full].some((t) => other(property, t))) return false;
    }
  }
  return mine.token !== undefined || (words.get(name) ?? 0) <= 1;
}
const named = (r: Row, v: UtilityValue, set: ReadonlySet<string>, o: UtilityNameOptions): UtilityNameResult => {
  const n = nameRow(r, v, (p) => set.has(p), o);
  return "bad" in n ? explain(n.bad, r, v) : n;
};
function valueName(v: UtilityValue, catalogue: CatalogueData, tokens: Iterable<string>, o: UtilityNameOptions): UtilityNameResult {
  const set = tokens instanceof Set ? (tokens as ReadonlySet<string>) : new Set(tokens);
  if ((v.token === undefined) === (v.keyword === undefined)) return { error: { kind: "no-value", problem: v.token === undefined ? "neither a token nor a keyword" : "both a token and a keyword", fix: "name one token (token) or one keyword (keyword)" } };
  let rows: Row[];
  if (v.property !== undefined) {
    rows = rowsOf(catalogue, v.property);
    if (rows.length === 0) return { error: { kind: "unknown-property", problem: `${q(v.property)} is not a CSS property the catalogue lists`, fix: "write the property in camelCase as the catalogue keys it (paddingInline)" } };
    if (v.short !== undefined) {
      const own = rows.filter((r) => r.short?.short === v.short);
      if (own.length === 0) return { error: { kind: "unknown-short", problem: `${q(v.short)} is not a short of ${v.property}`, fix: rows[0]!.short === undefined ? `${v.property} has no short: leave short out` : `${v.property}'s shorts: ${rows.map((r) => r.short!.short).join(", ")}` } };
      rows = own;
    }
    return named(rows[0]!, v, set, o);
  }
  if (v.short === undefined) return { error: { kind: "no-short", problem: "neither a property nor a short", fix: "name the CSS property, or a short" } };
  rows = rowsOfShort(catalogue, v.short);
  if (rows.length === 0) return { error: { kind: "unknown-short", problem: `${q(v.short)} is no short of the catalogue`, fix: "name a short the catalogue lists, or the CSS property" } };
  if (rows.length > 1) {
    // the token's domain picks the property (first domains first, then later ones); a keyword, the row that has it
    const pick =
      v.keyword !== undefined
        ? rows.find((r) => keywordsOf(r)[v.keyword!] !== undefined)
        : (rows.find((r) => domainsOf(r)[0] !== undefined && inDomain(v.token!, domainsOf(r)[0]!)) ?? rows.find((r) => domainsOf(r).some((d) => inDomain(v.token!, d))));
    if (pick === undefined)
      return {
        error: {
          kind: v.keyword !== undefined ? "unknown-short" : "no-domain",
          problem: v.keyword !== undefined ? `${q(v.keyword)} is a keyword of no property of ${v.short}` : `${v.token} is in no domain of ${v.short} (${rows.map((r) => `${r.property}: ${domainsOf(r).join(", ")}`).join("; ")})`,
          fix: "name the property, so its full path form applies",
        },
      };
    rows = [pick];
  }
  return named(rows[0]!, v, set, o);
}

// ADR 0002 decision 13, ADR 0006 decision 4, Q419
/** The starter set, what `utilities: true` stands for, written out (a child theme's object merges over it): spacing, and of the colours the `bg-`, `text-` and `border-` shorts, with `hover` and `focusVisible`; the other colour shorts come by listing `colors`. */
export const STARTER_SET: Readonly<Record<string, true | (UtilityFamilyNames & { readonly states?: readonly string[] })>> = { spacing: true, colors: { include: { properties: ["bg", "text", "border"] }, states: ["hover", "focusVisible"] } };
/** A family as `utilities` writes it, the parts that choose names: `include` (a token list, or `{ properties, tokens }`) and `exclude`. */
export interface UtilityFamilyNames {
  readonly include?: readonly string[] | { readonly properties?: readonly string[]; readonly tokens?: readonly string[] | Readonly<Record<string, readonly string[]>> };
  readonly exclude?: readonly string[];
}
/** One class a family prints: its name and what it sets. */
export interface UtilityNameEntry extends UtilityName {
  readonly family: string;
  readonly token?: string;
  readonly keyword?: string;
  readonly negative?: true;
}
/** Two (property, value) pairs that print one name: nothing is renamed. */
export interface UtilityClash {
  /** The classes the two values share, as printed (several when a token pair meets under more than one short). */
  readonly names: readonly string[];
  readonly first: UtilityNameEntry;
  readonly second: UtilityNameEntry;
  readonly problem: string;
  readonly fix: string;
}


/** A class that isn't made: the name was there before. */
export interface UtilityNotMade {
  readonly family: string;
  readonly problem: string;
  readonly fix: string;
}

/** The first three, and how many more. */
const some = (xs: readonly string[]): string => `${xs.slice(0, 3).join(", ")}${xs.length > 3 ? ` and ${xs.length - 3} more` : ""}`;

/** Whether a token list entry (`ink`, a group `brand`, a full path) covers `path`: relative to one of the domains, or as a full path. A group covers its children. */
const covers = (entry: string, path: string, domains: readonly string[]): boolean => inDomain(path, entry) || domains.some((d) => inDomain(path, `${d}.${entry}`));
/** Whether a token map, keyed by a domain or a slot name (`fontSize` for `typography.fontSize`), lists `path`: each key's list is read against its own domain only (`sizes: ["md"]` never covers `layout.spacing.md`). */
const keyedCovers = (map: Readonly<Record<string, readonly string[]>>, path: string, domains: readonly string[]): boolean => {
  const d = domains.find((x) => inDomain(path, x));
  return d !== undefined && Object.keys(map).some((k) => (d === k || d.endsWith(`.${k}`)) && map[k]!.some((e) => covers(e, path, [d])));
};

/**
 * Every utility name the theme's families print (no conditions), and every pair of them with one name (an error naming both, nothing renamed). `utilities` is the theme's
 * `utilities` value (`true`, or family → `true` | `null` | settings); a family prints each property of its family (`include.properties`: by short or CSS name) × its keywords and the tokens of its
 * default domains (`include.tokens` / `exclude` narrow them; the family `spacing` leaves out the domain's own token, so there is no bare `p` or `gap`), and the negative of each token where the entry takes one. `tokens` is every token path of the theme. `keep` says which token classes are made: a name it refuses never exists, so it clashes with nothing.
 * `taken` is the class of each component and part (without the prefix) and its path. A name of a later release (`since`, `nameRank`) that meets an older one, or a `taken` one, is not made (`notMade` says which).
 */
export function utilityNames(utilities: unknown, catalogue: CatalogueData, tokens: readonly string[], o: UtilityNameOptions & { readonly values?: ReadonlyMap<string, string>; readonly keep?: (name: string, property: string, token: string, family: string) => boolean; readonly taken?: ReadonlyMap<string, string> } = {}): { names: UtilityNameEntry[]; clashes: UtilityClash[]; notMade: UtilityNotMade[] } {
  const families = Object.entries(((utilities === true ? STARTER_SET : utilities) ?? {}) as Record<string, unknown>)
    .filter(([f, v]) => catalogue.families.includes(f) && (v === true || (typeof v === "object" && v !== null)))
    .map(([f, v]): [string, UtilityFamilyNames] => [f, v === true ? {} : (v as UtilityFamilyNames)]);
  const set = new Set(tokens);
  const names: UtilityNameEntry[] = [];
  /** A keyword class → its CSS value, for the message. */
  const keywordCss = new Map<string, string>();
  for (const [family, cfg] of families) {
    const inc = Array.isArray(cfg.include) ? { tokens: cfg.include as readonly string[] } : ((cfg.include ?? {}) as Exclude<UtilityFamilyNames["include"], readonly string[] | undefined>);
    for (const [property, entry] of Object.entries(catalogue.properties)) {
      const rows = entryRows(catalogue, property, entry).filter((r) => (r.short === undefined ? entry.family : r.short.family) === family);
      for (const r of rows) {
        if (inc.properties !== undefined && !inc.properties.some((p) => p === r.short?.short || p === property || p === kebab(property))) continue;
        const domains = domainsOf(r);
        const list = inc.tokens;
        // `include.tokens` narrows tokens, never keywords: a keyed map that names none of this row's domains leaves its tokens out, and the keywords stay
        const listsIt = (path: string): boolean =>
          list === undefined || (Array.isArray(list) ? (list as readonly string[]).some((e) => covers(e, path, domains)) : keyedCovers(list as Readonly<Record<string, readonly string[]>>, path, domains));
        for (const [keyword, css] of Object.entries(keywordsOf(r))) {
          const n = nameRow(r, { keyword }, () => false, o) as UtilityName;
          names.push({ ...n, family, keyword });
          keywordCss.set(`${property}|${n.value}`, css ?? "");
        }
        if (domains.length === 0) continue;
        for (const path of tokens) {
          // a spacing class names its step: a bare `p` or `gap` would be found in any text
          if (!domains.some((d) => inDomain(path, d)) || (family === "spacing" && domains.includes(path))) continue;
          if (!listsIt(path)) continue;
          if (cfg.exclude?.some((e) => covers(e, path, domains))) continue;
          for (const negative of r.entry.negative === true ? [false, true] : [false]) {
            const n = nameRow(r, { token: path, negative }, (p) => set.has(p), o) as UtilityName;
            if (o.keep?.(n.name, n.property, path, family) !== false) names.push({ ...n, family, token: path, ...(negative && { negative: true as const }) });
          }
        }
      }
    }
  }
  // a token named like a keyword of the same property, with the keyword's value, is one class reading the token: the keyword's entry goes (a different value, or another property, is a clash)
  const words = names.filter((e) => e.keyword !== undefined);
  const gone = new Set(
    names.flatMap((e) => {
      const k = e.token === undefined || e.negative ? undefined : words.find((x) => x.property === e.property && x.value === e.value);
      return k !== undefined && o.values?.get(e.token!) === keywordCss.get(`${k.property}|${k.value}`) ? [k] : [];
    }),
  );
  if (gone.size > 0) names.splice(0, names.length, ...names.filter((e) => !gone.has(e)));
  // one name, one class: the entry of the lower rank has it, and a component's class before any later name (its negative too). Each class left out is said once per pair of values
  const rowOf = (e: UtilityNameEntry): CatalogueDataShort | undefined => catalogue.properties[e.property]!.shorts.find((s) => s.short === e.short);
  const rankOf = (e: UtilityNameEntry): number => nameRank(rowOf(e)?.since ?? catalogue.properties[e.property]!.since, rowOf(e)?.root, e.keyword !== undefined);
  const holds = new Map<string, UtilityNameEntry>();
  for (const e of names) {
    const held = holds.get(e.value);
    if (held === undefined || rankOf(e) < rankOf(held)) holds.set(e.value, e);
  }
  const left = new Map<string, { family: string; sets: string[]; of: string; fix: string }>();
  const made = names.filter((e) => {
    const held = holds.get(e.value)!;
    const taken = held === e ? o.taken?.get(e.value.replace(/^-/, "")) : held.token;
    if (rankOf(e) === 0 || (held === e && taken === undefined)) return true;
    const by = taken ?? `the keyword ${held.keyword}`;
    const of = `for ${e.token ?? `the keyword ${e.keyword}`}: ${by} has the name`;
    const g = left.get(of) ?? { family: e.family, sets: [], of, fix: `rename ${taken ?? e.token ?? "one"}, or set messages: { "name.class-not-made": "off" } in the config` };
    left.set(of, g);
    g.sets.push(`${q(e.name)} (${(rowOf(e)?.properties ?? [e.property]).map(kebab).join(" and ")})`);
    return false;
  });
  const notMade: UtilityNotMade[] = [...left.values()].map(({ family, sets, of, fix }) => ({ family, problem: `no class ${some(sets)} ${of}`, fix }));
  // every pair with one name, then one clash per pair of values (`colors.sm` and `borders.width.sm` meet as `border-sm` and `outline-sm`: one message)
  const seen = new Map<string, UtilityNameEntry>();
  const groups = new Map<string, { first: UtilityNameEntry; second: UtilityNameEntry; names: string[] }>();
  const side = (e: UtilityNameEntry): string => e.token ?? `keyword ${e.keyword}`;
  for (const e of made) {
    const was = seen.get(e.value);
    if (was === undefined) {
      seen.set(e.value, e);
      continue;
    }
    const key = `${side(was)}|${side(e)}`;
    const g = groups.get(key);
    if (g === undefined) groups.set(key, { first: was, second: e, names: [e.name] });
    else g.names.push(e.name);
  }
  const listed = (ns: readonly string[]): string => (ns.length === 1 ? `the utility class ${q(ns[0]!)}` : `the utility classes ${some(ns.map(q))}`);
  const clashes: UtilityClash[] = [...groups.values()].map(({ first, second, names: ns }) => {
    const prop = ns.length === 1 ? (e: UtilityNameEntry): string => ` (${kebab(e.property)})` : (): string => "";
    if (first.token !== undefined && second.token !== undefined)
      return {
        names: ns,
        first,
        second,
        problem: `${listed(ns)} would be printed for two tokens, ${first.token}${prop(first)} and ${second.token}${prop(second)}`,
        fix: "rename one of the two tokens, or leave one out of its family with exclude",
      };
    const [kw, tok] = first.keyword !== undefined ? [first, second] : [second, first];
    return {
      names: ns,
      first,
      second,
      problem: `${listed(ns)} ${ns.length === 1 ? "is" : "are"} the keyword ${kw.keyword} (${kebab(kw.property)}: ${keywordCss.get(`${kw.property}|${kw.value}`) ?? ""}) and ${tok.token !== undefined ? `the token ${tok.token} (${kebab(tok.property)})` : `the keyword ${tok.keyword}`}`,
      fix: tok.token !== undefined ? "rename the token, or leave it out of its family with exclude" : "a catalogue error: report it",
    };
  });
  return { names: made, clashes, notMade };
}

/** Each name in a family's `include.properties` that is no property and no short of the catalogue, with the nearest of the family's: the property of a short written in camelCase (`borderB`), a typo, what starts with it, or all of them. */
export function unknownProperties(utilities: unknown, catalogue: CatalogueData): PrefixIssue[] {
  const all = Object.entries(catalogue.properties);
  return Object.entries(utilities as Record<string, { include?: { properties?: readonly string[] } } | null>).flatMap(([family, v]) =>
    (v?.include?.properties ?? []).flatMap((name, i) => {
      const is = (short: string) => ([p, e]: (typeof all)[number]): boolean => p === short || e.shorts.some((s) => s.short === short);
      if (all.some(is(name))) return [];
      const own = all.filter(([, e]) => (e.shorts[0] ?? e).family === family);
      const near = [is(kebab(name)), is(nearest(name, own.map(([p]) => p))!), ([p]: (typeof all)[number]) => p.startsWith(name), () => true].map((f) => own.filter(f)).find((x) => x[0])!;
      return { code: "value.utility-keep-unknown" as const, path: `utilities.${family}.include.properties[${i}]`, problem: `${q(name)} is no property a utility sets`, fix: `write ${near[1] ? "one of " : ""}${near.map(([p]) => q(p)).join(", ")}` };
    }),
  );
}
