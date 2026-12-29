// Utility and atom names, the value part (ADR 0007 decision 4; Q420, Q421; M2.5.T1.S2). A name is `<property>-<value>` read off the published catalogue (`CatalogueData`,
// `schema/catalogue.v1.json`) and the theme's token paths, so any implementation derives the same names from the same two. Conditions (`md:`, `hover:`) are M2.5.T1.S6's, bare
// numbers (`outline-2`) M2.5.T1.S5's. Pure and core-internal: the build entry's clash check reads it; no runtime entry imports it.
import type { CatalogueData, CatalogueDataEntry, CatalogueDataShort } from "../catalogue-data.js";
import { STARTER_FAMILIES } from "../grammar/utilities.js";
import { kebab } from "./kebab.js";
import { conditionPrefix, cssEscape } from "./prefixes.js";
import type { PrefixNamespace, UtilityConditions } from "./prefixes.js";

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
  readonly kind: "unknown-property" | "unknown-short" | "no-short" | "no-value" | "unknown-token" | "unknown-keyword" | "no-negative" | "unknown-condition";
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
const classPath = (path: string): string => path.split(".").map(kebab).join("-");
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
  /** Every keyword word of the short, across the properties it serves (`text`: `current`, `inherit`, `transparent`). */
  readonly words?: ReadonlySet<string>;
}
const shortCache = new WeakMap<CatalogueData, ReadonlyMap<string, { count: number; words: Set<string> }>>();
/** Per short: how many properties list it, and its keyword words. */
const shortsOf = (catalogue: CatalogueData): ReadonlyMap<string, { count: number; words: Set<string> }> => {
  let m = shortCache.get(catalogue);
  if (m === undefined) {
    const made = new Map<string, { count: number; words: Set<string> }>();
    for (const e of Object.values(catalogue.properties))
      for (const x of e.shorts) {
        const one = made.get(x.short) ?? { count: 0, words: new Set<string>() };
        one.count++;
        for (const w of Object.keys(x.keywords)) one.words.add(w);
        made.set(x.short, one);
      }
    shortCache.set(catalogue, (m = made));
  }
  return m;
};
/** The rows of one entry: one per short, or the entry alone when it has no short. */
const entryRows = (catalogue: CatalogueData, property: string, entry: CatalogueDataEntry): Row[] =>
  entry.shorts.length === 0
    ? [{ property, entry }]
    : entry.shorts.map((short) => {
        const info = shortsOf(catalogue).get(short.short)!;
        return { property, entry, short, words: info.words, ...(info.count > 1 && { shared: true as const }) };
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

/** The value part of one row and value; `tokens` only answers whether a token exists. */
function nameRow(r: Row, v: UtilityValue, has: (path: string) => boolean, o: UtilityNameOptions): UtilityNameResult {
  const head = headOf(r);
  const sign = (value: string): string => (v.negative ? `-${value}` : value);
  const done = (value: string, form: 1 | 2 | 3): UtilityName => ({ name: printed(sign(value), o), value: sign(value), form, property: r.property, ...(r.short !== undefined && { short: r.short.short }) });
  const keywords = keywordsOf(r);
  if (v.keyword !== undefined) {
    const css = keywords[v.keyword];
    if (css === undefined) {
      const known = Object.keys(keywords);
      return { error: { kind: "unknown-keyword", problem: `${q(v.keyword)} is not a keyword of ${head}`, fix: known.length > 0 ? `${head} takes ${known.join(", ")}` : `${head} takes no keyword: name a token` } };
    }
    if (v.negative) return { error: { kind: "no-negative", problem: `the keyword ${q(v.keyword)} has no negative`, fix: `write ${r.short === undefined ? v.keyword : `${head}-${v.keyword}`}` } };
    // value form 1: the catalogue gives the whole name
    return done(r.short === undefined ? v.keyword : `${head}-${v.keyword}`, 1);
  }
  const path = v.token!;
  if (!has(path)) return { error: { kind: "unknown-token", problem: `${path} is not a token of this theme`, fix: "name an existing token by its full path" } };
  if (v.negative && r.entry.negative !== true) return { error: { kind: "no-negative", problem: `${r.property} takes no negative`, fix: `write ${head} without the leading -` } };
  const first = domainsOf(r)[0];
  if (first !== undefined && inDomain(path, first)) {
    // value form 2: the path inside the short domain. The domain's root has no value part: the short, or, for a short several properties share, the property's CSS name, since
    // no value picks the property (`font-family`, ADR 0007 decision 4; a bare `font` would be the family's and the weight's root alike)
    if (path === first) return done(r.shared ? kebab(r.property) : head, 2);
    const rest = classPath(path.slice(first.length + 1));
    // a keyword names the class first (form 1 before form 2): a token of a keyword's name (any keyword of the short, whichever property it serves) takes its full path, so the
    // keyword's class never changes (`rounded-full` stays the keyword, the token `borders.radius.full` is `rounded-borders-radius-full`); its negative follows it
    if (r.words?.has(rest)) return done(`${head}-${classPath(path)}`, 3);
    return done(`${head}-${rest}`, 2);
  }
  // value form 3: any other token, a later default domain's included, by its full path
  return done(`${head}-${classPath(path)}`, 3);
}

/**
 * The name of one utility (or, with `atom`, its atom): ADR 0007 decision 4's value forms, first that applies. 1. a keyword: the catalogue's whole name (`flex`, `w-full`); 2. a token of the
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
  const value = pre === "" ? r.value : `${pre}:${r.value}`;
  const name = printed(value, o);
  return { ...r, name, value, selector: `.${cssEscape(name)}`, ...(pre !== "" && { conditions: pre }) };
}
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
    return nameRow(rows[0]!, v, (p) => set.has(p), o);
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
          kind: "unknown-short",
          problem: v.keyword !== undefined ? `${q(v.keyword)} is a keyword of no property of ${v.short}` : `${v.token} is in no domain of ${v.short} (${rows.map((r) => `${r.property}: ${domainsOf(r).join(", ")}`).join("; ")})`,
          fix: "name the property, so its full path form applies",
        },
      };
    rows = [pick];
  }
  return nameRow(rows[0]!, v, (p) => set.has(p), o);
}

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
/** Two (property, value) pairs that print one name (Q420): nothing is renamed. */
export interface UtilityClash {
  /** The classes the two values share, as printed (several when a token pair meets under more than one short). */
  readonly names: readonly string[];
  readonly first: UtilityNameEntry;
  readonly second: UtilityNameEntry;
  readonly problem: string;
  readonly fix: string;
}


/** Whether a token list entry (`ink`, a group `brand`, a full path) covers `path`: relative to one of the domains, or as a full path. A group covers its children. */
const covers = (entry: string, path: string, domains: readonly string[]): boolean => inDomain(path, entry) || domains.some((d) => inDomain(path, `${d}.${entry}`));
/** The list a token map keys by a domain or a slot name (`fontSize` for `typography.fontSize`), for this row's domains; `undefined` when the map names none of them. */
const keyedFor = (map: Readonly<Record<string, readonly string[]>>, domains: readonly string[]): readonly string[] | undefined => {
  const keys = Object.keys(map).filter((k) => domains.some((d) => d === k || d.endsWith(`.${k}`)));
  return keys.length === 0 ? undefined : keys.flatMap((k) => map[k]!);
};

/**
 * Every utility name the theme's families print (no conditions), and every pair of them with one name (Q420: an error naming both, nothing renamed). `utilities` is the theme's
 * `utilities` value (`true`, or family → `true` | `null` | settings); a family prints each property of its family (`include.properties`: by short or CSS name) × its keywords and the tokens of its
 * default domains (`include.tokens` / `exclude` narrow them), and the negative of each token where the entry takes one. `tokens` is every token path of the theme.
 */
export function utilityNames(utilities: unknown, catalogue: CatalogueData, tokens: readonly string[], o: UtilityNameOptions = {}): { names: UtilityNameEntry[]; clashes: UtilityClash[] } {
  const families: [string, UtilityFamilyNames][] =
    utilities === true
      ? STARTER_FAMILIES.map((f) => [f, {}])
      : typeof utilities === "object" && utilities !== null
        ? Object.entries(utilities as Record<string, unknown>).filter(([f, v]) => catalogue.families.includes(f) && (v === true || (typeof v === "object" && v !== null))).map(([f, v]) => [f, v === true ? {} : (v as UtilityFamilyNames)])
        : [];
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
        const listed = inc.tokens === undefined ? undefined : Array.isArray(inc.tokens) ? (inc.tokens as readonly string[]) : keyedFor(inc.tokens as Readonly<Record<string, readonly string[]>>, domains);
        // a keyed token map that names none of this row's domains leaves the row's tokens out, and its keywords stay
        const keyedOut = inc.tokens !== undefined && !Array.isArray(inc.tokens) && listed === undefined;
        for (const [keyword, css] of Object.entries(keywordsOf(r))) {
          const n = nameRow(r, { keyword }, () => false, o) as UtilityName;
          names.push({ ...n, family, keyword });
          keywordCss.set(n.value, css ?? "");
        }
        if (domains.length === 0 || keyedOut) continue;
        for (const path of tokens) {
          if (!domains.some((d) => inDomain(path, d))) continue;
          if (listed !== undefined && !listed.some((e) => covers(e, path, domains))) continue;
          if (cfg.exclude?.some((e) => covers(e, path, domains))) continue;
          for (const negative of r.entry.negative === true ? [false, true] : [false]) {
            const n = nameRow(r, { token: path, negative }, (p) => set.has(p), o) as UtilityName;
            names.push({ ...n, family, token: path, ...(negative && { negative: true as const }) });
          }
        }
      }
    }
  }
  // every pair with one name, then one clash per pair of values (`colors.sm` and `borders.width.sm` meet as `border-sm` and `outline-sm`: one message)
  const seen = new Map<string, UtilityNameEntry>();
  const groups = new Map<string, { first: UtilityNameEntry; second: UtilityNameEntry; names: string[] }>();
  const side = (e: UtilityNameEntry): string => e.token ?? `keyword ${e.keyword}`;
  for (const e of names) {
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
  const listed = (ns: readonly string[]): string => (ns.length === 1 ? `the utility class ${q(ns[0]!)}` : `the utility classes ${ns.slice(0, 3).map(q).join(", ")}${ns.length > 3 ? ` and ${ns.length - 3} more` : ""}`);
  const clashes: UtilityClash[] = [...groups.values()].map(({ first, second, names: ns }) => {
    const prop = ns.length === 1 ? (e: UtilityNameEntry): string => ` (${kebab(e.property)})` : (): string => "";
    if (first.token !== undefined && second.token !== undefined)
      return {
        names: ns,
        first,
        second,
        problem: `${listed(ns)} would be printed for two tokens, ${first.token}${prop(first)} and ${second.token}${prop(second)}`,
        fix: "rename one of the two tokens (nothing is renamed for you, so adding a token never changes a class), or leave one out of its family with exclude",
      };
    const [kw, tok] = first.keyword !== undefined ? [first, second] : [second, first];
    return {
      names: ns,
      first,
      second,
      // a keyword of another property (`text-left` is text-align's): within one short the keyword keeps its name and the token takes its full path, across properties it is a clash
      problem: `${listed(ns)} ${ns.length === 1 ? "is" : "are"} the keyword ${kw.keyword} (${kebab(kw.property)}: ${keywordCss.get(kw.value) ?? ""}) and ${tok.token !== undefined ? `the token ${tok.token} (${kebab(tok.property)})` : `the keyword ${tok.keyword}`}`,
      fix: tok.token !== undefined ? "rename the token, or leave it out of its family with exclude" : "a catalogue error: report it",
    };
  });
  return { names, clashes };
}
