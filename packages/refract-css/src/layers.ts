// The layer statement (ADR 0007 decision 6, conventions C38): every name in every build, in ADR 0004's order; only the `dN` children vary, up to the deepest scope depth (1 when the theme has none).
// The four bands and the skeleton below are C38 written out, so a missing or reordered name is a test failure, not a drift.
const BANDS = ["base", "interactive", "selected", "invalid-disabled"] as const;

/** The layers below a band: parts, instances, scopes (with its depth children), utilities. */
const BAND_LAYERS = (band: string, depth: number): string[] => [`${band}.parts`, `${band}.instances`, ...scopes(`${band}.scopes`, depth), `${band}.utilities`];
const scopes = (name: string, depth: number): string[] => [name, ...Array.from({ length: depth }, (_, i) => `${name}.d${i + 1}`)];

/** The names, in cascade order: `refract.tokens`, `refract.reset`, the globals, the four bands, the bare scopes, then the environment layers. */
export function layerNames(depth = 1): string[] {
  const d = Math.max(1, depth);
  return [
    "refract.tokens",
    "refract.reset",
    "refract.globals.rules",
    ...scopes("refract.globals.scopes", d),
    ...BANDS.flatMap((b) => BAND_LAYERS(`refract.${b}`, d)),
    // `retheme`'s own scopes come before the islands' (`d1`...): an island keeps what it re-declares (ADR 0003 decision 9)
    "refract.scopes",
    "refract.scopes.runtime",
    ...Array.from({ length: d }, (_, i) => `refract.scopes.d${i + 1}`),
    "refract.env.floor",
    "refract.env.globals",
    "refract.env.parts",
    "refract.env.utilities",
  ];
}

/** `@layer a, b, c;` wrapped at 120 columns with the continuation indented under the first name, as the golden is written. */
export function layerStatement(depth = 1, min = false): string {
  if (min) return `@layer ${layerNames(depth).join(",")};`;
  const lines: string[] = [];
  let line = "@layer";
  for (const [i, n] of layerNames(depth).entries()) {
    const word = ` ${n}${i === layerNames(depth).length - 1 ? ";" : ","}`;
    if (line.length + word.length > 120) {
      lines.push(line);
      line = "      ";
    }
    line += word;
  }
  lines.push(line);
  return lines.join("\n");
}
