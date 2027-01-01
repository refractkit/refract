// The layer names (ADR 0004 decision 7, ADR 0007 decision 6, conventions C38): every name in every build, in ADR 0004's order; only the `dN` children vary, up to the deepest scope depth (1 when the theme has
// none). Format-neutral data: the manifest's `theme.layers` and the CSS adapter's layer statement read the one list. The four bands and the skeleton below are C38 written out.
const BANDS = ["base", "interactive", "selected", "invalid-disabled"] as const;
const scopes = (name: string, depth: number): string[] => [name, ...Array.from({ length: depth }, (_, i) => `${name}.d${i + 1}`)];

/** The names, in cascade order: `refract.tokens`, `refract.reset`, the globals, the four bands (parts, instances, scopes, utilities; the layout structures in a sub-layer of the base parts), the bare scopes, then the environment layers. */
export function layerNames(depth = 1): string[] {
  const d = Math.max(1, depth);
  return [
    "refract.tokens",
    "refract.reset",
    "refract.globals.rules",
    ...scopes("refract.globals.scopes", d),
    // a sub-layer, not a layer before the parts: a layer's own rules beat its sub-layers, so a part beats a structure even on a page whose first sheet has an older statement
    "refract.base.parts.structures",
    ...BANDS.flatMap((b) => [`refract.${b}.parts`, `refract.${b}.instances`, ...scopes(`refract.${b}.scopes`, d), `refract.${b}.utilities`]),
    // `retheme`'s own scopes come before the islands' (`d1`...): an island keeps what it re-declares (ADR 0003 decision 9)
    "refract.scopes",
    "refract.scopes.runtime",
    ...Array.from({ length: d }, (_, i) => `refract.scopes.d${i + 1}`),
    "refract.env.floor",
    "refract.env.globals",
    "refract.env.parts",
    "refract.env.instances",
    "refract.env.utilities",
  ];
}
