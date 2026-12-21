// M1.T8.S16: the CSS adapter's browser floor (ADR 0010 decision 1, Q997, Q1010, Q1105): one table of what each feature needs, and the detection of each from the CSS the instance printed. SCSS and styled-components print the same
// CSS and would read the same table. The floor covers Refract's own constructs (what the printer writes for tokens, rules and the reset); the text of a user's `css` fields is not scanned for features. The base is what every sheet uses
// (custom properties, `@layer`, `:where()`, `oklch()`); a feature raises a browser's line only above the base. Edge follows Chrome. Three desktop engines for now; mobile engines are a later addition.
//
// Where the numbers come from: a feature with a `caniuse` id has its numbers read from caniuse-lite's data (the first version marked fully supported, without a prefix): `packages/browser-tests/test/floor-data.test.ts` fails
// when the table and caniuse-lite disagree, so the numbers cannot drift. A feature with no caniuse id (caniuse-lite 1.0.30001835 has none for `forced-colors`, `:user-invalid`, `:popover-open`, `round()` and `pow()`) keeps the
// number written here, from the browsers' release notes and MDN's compat tables, with that said beside it. `pnpm browser:check` runs each feature's CSS in the current engines (that it applies, not what the minimum is).
import type { AdapterFloor } from "@theme-registry/refract/adapter";

/** One browser line per engine: the first version that reads the feature. */
export interface Needs {
  chrome: number;
  safari: number;
  firefox: number;
}
/** A feature of the table: its name (the build summary's `by` and `features`), its caniuse id when it has one, what it needs, and how it is found in a printed sheet. */
export interface Feature {
  name: string;
  /** The caniuse-lite feature id the numbers come from; absent when caniuse has none (the numbers are then written here, see the header). */
  caniuse?: string;
  needs: Needs;
  /** Found in a `.css` file's text with comments, strings and `url()` removed. */
  test: RegExp;
}

/** The base floor (ADR 0010 decision 1): Chrome and Edge 111, Safari 15.4, Firefox 113. */
export const BASE: Needs = { chrome: 111, safari: 15.4, firefox: 113 };

/**
 * The features beyond the base, in the order a tie is settled by (the first to reach a line keeps it). A feature whose lines are all at or below the base is still listed when the printer can emit it, so the table is the
 * whole list of what the printer writes beyond custom properties, `@layer`, `:where()` and `oklch()`: the container queries, for one, set only Safari's line.
 */
export const FEATURES: readonly Feature[] = [
  // a media prelude with a comparison inside a feature that has no colon: `(width >= 768px)`, `(400px <= width <= 700px)`
  { name: "range media", caniuse: "css-media-range-syntax", needs: { chrome: 104, safari: 16.4, firefox: 63 }, test: /@media\s[^{]*\([^():]*[<>][^():]*\)/ },
  // no caniuse id: Chrome 89, Safari 16.4, Firefox 89 (MDN)
  { name: "forced-colors", needs: { chrome: 89, safari: 16.4, firefox: 89 }, test: /@media\s[^{]*forced-colors/ },
  { name: ":has()", caniuse: "css-has", needs: { chrome: 105, safari: 15.4, firefox: 121 }, test: /:has\(/ },
  // `@container`, and the `container` shorthand and longhands that establish one
  { name: "containers", caniuse: "css-container-queries", needs: { chrome: 106, safari: 16, firefox: 110 }, test: /@container\b|(?<![\w-])container(?:-type|-name)?\s*:/ },
  // `env: [{ dir: "rtl" }]` prints `:where(:dir(rtl))`; `:where()` forgives an unknown selector, so below the line the rule never matches
  { name: ":dir()", caniuse: "css-dir-pseudo", needs: { chrome: 120, safari: 16.4, firefox: 49 }, test: /:dir\(/ },
  // no caniuse id: Chrome 119, Safari 16.5, Firefox 88 (MDN); the `userInvalid` state
  { name: ":user-invalid", needs: { chrome: 119, safari: 16.5, firefox: 88 }, test: /:user-invalid/ },
  // no caniuse id: Chrome 114, Safari 17, Firefox 125 (MDN); the `open` state
  { name: ":popover-open", needs: { chrome: 114, safari: 17, firefox: 125 }, test: /:popover-open/ },
  // no caniuse id for `round()` (caniuse's `css-math-functions` is min(), max() and clamp()): Chrome 125, Safari 15.4, Firefox 118 (MDN); a `live` scale with a precision prints it
  { name: "round()", needs: { chrome: 125, safari: 15.4, firefox: 118 }, test: /(?<![\w-])round\(/ },
  // no caniuse id for `pow()`: Chrome 120, Safari 15.4, Firefox 118 (MDN); a live modular scale prints it
  { name: "pow()", needs: { chrome: 120, safari: 15.4, firefox: 118 }, test: /(?<![\w-])pow\(/ },
  // `oklch(from var(--seed) l c h)`: a live seed's shades
  { name: "relative colour", caniuse: "css-relative-colors", needs: { chrome: 131, safari: 18, firefox: 133 }, test: /(?<![\w-])(?:oklch|oklab|lch|lab|hsl|hwb|rgb|color)\(\s*from\s/ },
];

/** The sheet's text without its comments, strings and `url()` (a `readable` print writes values in comments, a `content` string may hold anything). */
const bare = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""').replace(/url\([^)]*\)/gi, "url()");

/**
 * The floor of a set of printed files: the `.css` files read for each feature, the maximum per browser over the base and the features found, the first feature to reach a line named in `by`, and every feature found in
 * `features` (so a tie is visible). `undefined` when there is no `.css` file to read.
 */
export function floorOf(files: Readonly<Record<string, string | Uint8Array>>): AdapterFloor | undefined {
  const sheets = Object.entries(files).filter(([path, contents]) => path.endsWith(".css") && typeof contents === "string");
  if (sheets.length === 0) return undefined;
  const text = sheets.map(([, contents]) => bare(contents as string)).join("\n");
  const out: AdapterFloor = { chrome: BASE.chrome, safari: BASE.safari, firefox: BASE.firefox, by: { chrome: "base", safari: "base", firefox: "base" }, features: [] };
  for (const f of FEATURES) {
    if (!f.test.test(text)) continue;
    out.features.push({ name: f.name, chrome: f.needs.chrome, safari: f.needs.safari, firefox: f.needs.firefox });
    for (const b of ["chrome", "safari", "firefox"] as const)
      if (f.needs[b] > out[b]) {
        out[b] = f.needs[b];
        out.by[b] = f.name;
      }
  }
  return out;
}
