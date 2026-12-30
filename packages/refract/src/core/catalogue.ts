// The catalogue (ADR 0008 decision 3; spec 72 section 5, M1.T3.S9): each subsystem lists the CSS properties it owns, core adds its base rows, and `mergeCatalogue` makes the one published
// catalogue that types a `css` value, names atoms and utilities, and resolves an override string. Data and pure functions only (a leaf: it imports types).
import type { CatalogueEntry, CatalogueShort, KindProblem, Subsystem } from "./subsystem.js";

/** `"a b=c d=e_f"` → keyword (or class name) → CSS value: a word alone is its own value, `_` is a space (`flex-1=1_1_0%`). */
export const kw = (spec: string): Record<string, string> =>
  Object.fromEntries(spec.split(" ").map((w) => (w.includes("=") ? [w.slice(0, w.indexOf("=")), w.slice(w.indexOf("=") + 1).replace(/_/g, " ")] : [w, w])));

/** The rows whose names came with 0.2.3. */
export const V023 = { since: "0.2.3" } as const;

/** `"padding:p margin:m,mx top"` → one entry per property, each `base` plus the shorts written after its colon (comma-separated). */
export const rows = (spec: string, base: CatalogueEntry = {}): Record<string, CatalogueEntry> =>
  Object.fromEntries(spec.split(" ").map((w) => (w.includes(":") ? [w.slice(0, w.indexOf(":")), { ...base, shorts: w.slice(w.indexOf(":") + 1).split(",") }] : [w, base])));

/** A colour property's row: read from the given domains, with the colour keywords (`text-current`). */
export const colourRow = (domains: readonly string[], family = "colors"): CatalogueEntry => ({ kind: "colour", domains, family, keywords: kw("current=currentColor transparent inherit") });

/** A short, whole: its own properties, wrap, domains and family, or the entry's. */
export interface MergedShort {
  readonly short: string;
  readonly properties: readonly string[];
  readonly wrap?: string;
  readonly domains: readonly string[];
  readonly family?: string;
  /** The keywords this short takes: its own, else the entry's. */
  readonly keywords?: Readonly<Record<string, string>>;
  /** This property owns the bare short of a short several properties share. */
  readonly root?: true;
  readonly since?: string;
}
/** An entry with its property and owner, its shorts whole. */
export interface MergedEntry extends Omit<CatalogueEntry, "shorts"> {
  readonly property: string;
  readonly owner: string;
  /** What a token of the entry's kind is called in the model (`colour` tokens are `color`); the kind itself when it says nothing else. */
  readonly tokenKind?: string;
  readonly shorts: readonly MergedShort[];
}
/** The published catalogue: one entry per property. */
export interface Catalogue {
  readonly entries: Readonly<Record<string, MergedEntry>>;
  /** The kinds that check how a `css` property reads their tokens (`KindSpec.readBy`), by the model's name for the kind. */
  readonly readBy: Readonly<Record<string, (value: unknown, property: string) => readonly KindProblem[]>>;
}

const q = (s: string): string => JSON.stringify(s);

/** Merges the catalogues of core and the subsystems (`all`: core first): one entry per property (the first wins), its shorts whole. Pure and unchecked: the checks (unique shorts, classes, domains) are the conformance suite's. */
export function mergeCatalogue(all: readonly Subsystem[]): Catalogue {
  const kinds = new Map(all.flatMap((s) => Object.entries(s.kinds ?? {})));
  const entries: Record<string, MergedEntry> = {};
  for (const sub of all)
    for (const [property, e] of Object.entries(sub.catalogue ?? {})) {
      if (entries[property] !== undefined) continue;
      const shorts = (e.shorts ?? []).map((x): MergedShort => {
        const s: CatalogueShort = typeof x === "string" ? { short: x } : x;
        const family = s.family ?? e.family;
        const keywords = s.keywords ?? e.keywords;
        return { short: s.short, properties: s.properties ?? [property], ...(s.wrap !== undefined && { wrap: s.wrap }), domains: s.domains ?? e.domains ?? [], ...(family !== undefined && { family }), ...(keywords && { keywords }), ...(s.root && { root: true as const }), ...(s.since && { since: s.since }) };
      });
      entries[property] = { ...e, property, owner: sub.key, shorts, ...(e.kind !== undefined && { tokenKind: kinds.get(e.kind)?.model ?? e.kind }) };
    }
  return { entries, readBy: Object.fromEntries([...kinds].filter(([, k]) => k.readBy).map(([n, k]) => [k.model ?? n, k.readBy!])) };
}

/**
 * What an override string names (`has` says whether a token path exists). A bare name is a token of the property's first default domain, else a keyword of the property
 * (`margin: "auto"`). A dotted name is tried relative to that domain, then as a full path; both existing is an error. A property whose shorts read different domains (`filter`) takes full paths only.
 */
export function resolveOverride(catalogue: Catalogue, property: string, text: string, has: (path: string) => boolean): { path: string } | { keyword: string } | { error: string } {
  const e = catalogue.entries[property];
  if (e === undefined) return { error: `${q(property)} is not a CSS property the catalogue lists` };
  const ds = [...new Set(e.shorts.flatMap((s) => s.domains))];
  const domain = e.domains?.[0] ?? ds[0];
  const full = text.includes(".");
  if (e.domains === undefined && ds.length > 1) return full && has(text) ? { path: text } : { error: `${property} reads ${ds.join(" and ")}: write the full path of an existing token${full ? ` (${q(text)} is not one)` : ""}` };
  const own = domain === undefined ? undefined : `${domain}.${text}`;
  const rel = own !== undefined && has(own);
  if (full) {
    if (rel && has(text)) return { error: `${q(text)} is both ${own} and the full path ${text}: write ${own} in full` };
    if (rel) return { path: own! };
    return has(text) ? { path: text } : { error: `${q(text)} is no token${domain === undefined ? "" : ` of ${domain}`} and no full path of one` };
  }
  if (rel) return { path: own! };
  const word = e.keywords?.[text] ?? e.shorts.find((s) => s.keywords?.[text] !== undefined)?.keywords?.[text];
  if (word !== undefined) return { keyword: word };
  if (domain === undefined) return { error: `${property} has no default domain: write the token's full path` };
  return { error: `${q(text)} is not a token of ${domain}, the default domain of ${property}, nor one of its keywords: write another name, or the full path of a token elsewhere` };
}

/** The number-like kinds. */
const NUMERIC = ["number", "integer", "opacity", "fontWeight", "lineHeight"];
/** Whether a `css` property of kind `property` reads a token of kind `token`: the same kind; any `string` token (free CSS text); a `number` property any number-like (not a ratio); a plain number for an opacity, weight, line height or ratio; a length for a line height. An integer property reads only integers, and a ratio only a ratio property. */
export const kindAccepts = (property: string, token: string): boolean =>
  property === token || token === "string" || (property === "number" && NUMERIC.includes(token)) || (token === "number" && ["opacity", "fontWeight", "lineHeight", "ratio"].includes(property)) || (property === "lineHeight" && token === "length");
/** The kinds whose property takes a bare number in `css`. */
export const NUMBER_KINDS: readonly string[] = ["length", "time", "ratio", ...NUMERIC];
