// The catalogue as published data (ADR 0007 decision 4: "the catalogue is data … published with the utilities docs; with it and the theme, any implementation derives the same names";
// ADR 0008 decision 3; M2.5.T1.S1). The built-in rows are published as `schema/catalogue.v1.json` (`@refractkit/core/catalogue.json`, typed by `CatalogueData` of `./query`), written by
// `UPDATE_CATALOGUE=1 pnpm --filter @refractkit/core test catalogue-data` (never in CI) and held by a drift test. Read by no runtime entry: plain JSON, no functions, stable key order.
import { mergeCatalogue } from "./catalogue.js";
import { CORE_SUBSYSTEM } from "./registry.js";
import { FAMILIES, STARTER_FAMILIES } from "./grammar/utilities.js";
import type { Subsystem } from "./subsystem.js";

/** One short of a property: the name a utility starts with, the properties it sets, the domains it reads (ordered; the first is its one short domain), its family and keywords (`{}` when none), and the CSS function written around a token's value. */
export interface CatalogueDataShort {
  readonly short: string;
  readonly properties: readonly string[];
  readonly domains: readonly string[];
  readonly family: string | null;
  /** `string | undefined`: a JSON import types an array of objects with different keys that way. */
  readonly keywords: Readonly<Record<string, string | undefined>>;
  readonly wrap?: string;
  /** The property owns the bare short of a short several properties share: its root token prints the short, the others' their CSS name. Absent: not the owner. */
  readonly root?: boolean;
  /** The release this short came with, where it is not the property's. */
  readonly since?: string;
}

/**
 * One CSS property (keyed by its camelCase name): its shorts (`[]`: a keyword is a whole class name, and a token's utility uses the CSS name), keywords (class name, or the word after a
 * short, → CSS value), ordered default domains, utility family and kind (the model's token kind a `css` value of it reads, `color` not `colour`; `null`: keywords only). The flags change
 * names or values: `negative` (a short takes `-`), `bare` (what a bare number means: `px`, `percent` or `number`; a bare `0` is read on every `length` entry without it) with its `bareRange`, `list` (it takes a list), `implies` (declarations a utility of it adds when none of
 * those properties is set). The classes of the family `spacing` always name a step: its domain's own token has none (no bare `p` or `gap`). The types are wide (`number`, `boolean`, `string`) so that the JSON, imported as it is, is assignable to them without a cast.
 */
export interface CatalogueDataEntry {
  readonly shorts: readonly CatalogueDataShort[];
  readonly keywords: Readonly<Record<string, string>>;
  readonly domains: readonly string[];
  readonly family: string | null;
  readonly kind: string | null;
  readonly negative?: boolean;
  readonly bare?: string;
  /** The numbers `bare` accepts (`min`, `max`, `int`); absent: any (`percent`: 0 to 100). */
  readonly bareRange?: { readonly min?: number; readonly max?: number; readonly int?: boolean };
  readonly list?: boolean;
  readonly implies?: Readonly<Record<string, string>>;
  /** The release the property's names came with (`0.2.3`); absent: 0.2.0. Of two things with one name the one of the earlier release has it; of two of one later release the short's owner (`root`), then a keyword before a token. Two of 0.2.0 are an error. */
  readonly since?: string;
}

/** The published catalogue: its version, the utility families in the grammar's order, and one entry per property, sorted by name. */
export interface CatalogueData {
  readonly version: number;
  readonly families: readonly string[];
  /** The families `utilities: true` prints (the starter set). */
  readonly starter: readonly string[];
  readonly properties: Readonly<Record<string, CatalogueDataEntry>>;
}

const sorted = (o: Readonly<Record<string, string>> | undefined): Record<string, string> => Object.fromEntries(Object.entries(o ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

const made = new WeakMap<readonly Subsystem[], CatalogueData>();
/** The catalogue of core and these subsystems as plain data, made once per list (core's base rows first, as the build merges them). */
export function catalogueData(subsystems: readonly Subsystem[]): CatalogueData {
  const known = made.get(subsystems);
  if (known !== undefined) return known;
  const { entries } = mergeCatalogue([CORE_SUBSYSTEM, ...subsystems]);
  const properties: Record<string, CatalogueDataEntry> = {};
  for (const name of Object.keys(entries).sort()) {
    const e = entries[name]!;
    properties[name] = {
      shorts: e.shorts.map((s) => ({ short: s.short, properties: [...s.properties], domains: [...s.domains], family: s.family ?? null, keywords: sorted(s.keywords), ...(s.root && { root: true }), ...(s.wrap !== undefined && { wrap: s.wrap }), ...(s.since && { since: s.since }) })),
      keywords: sorted(e.keywords),
      domains: [...(e.domains ?? [])],
      family: e.family ?? null,
      kind: e.kind === undefined ? null : (e.tokenKind ?? e.kind),
      ...(e.negative && { negative: true as const }),
      ...(e.bare !== undefined && { bare: e.bare }),
      ...(e.bareRange !== undefined && { bareRange: { ...e.bareRange } }),
      ...(e.list && { list: true as const }),
      ...(e.implies !== undefined && { implies: sorted(e.implies) }),
      ...(e.since && { since: e.since }),
    };
  }
  const data: CatalogueData = { version: 1, families: [...FAMILIES], starter: [...STARTER_FAMILIES], properties };
  made.set(subsystems, data);
  return data;
}
