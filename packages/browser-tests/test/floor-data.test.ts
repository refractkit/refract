// M1.T8.S16 (step 200, Q1010, Q1105): the floor table's numbers and the PREFIXED list against data, not memory. No browser and no network.
//  1. Every feature with a `caniuse` id in refract-css's table must equal what caniuse-lite says: per browser, the first version marked fully supported without a prefix.
//  2. PREFIXED must hold every property Lightning CSS 1.32 prefixes at the printed base floor and at each feature's line (the base lifted to that feature), with the right vendor; a same-name twin it adds that PREFIXED lacks fails.
// caniuse-lite is not a direct dependency of any package (it comes with cssnano's browserslist), so it is resolved through that chain; a package that lists it directly is the next lockfile change.
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { FLOOR_BASE, FLOOR_FEATURES } from "@theme-registry/refract-css";
import { PREFIXED } from "../../refract-css/src/parts.ts";

const req = createRequire(import.meta.url);
const viaBrowserslist = createRequire(createRequire(req.resolve("cssnano")).resolve("browserslist"));
const { feature, features } = viaBrowserslist("caniuse-lite") as { feature: (f: unknown) => { stats: Record<string, Record<string, string>> }; features: Record<string, unknown> };
const BROWSERS = ["chrome", "safari", "firefox"] as const;

/** The first version of `browser` caniuse marks `y` (full support) and not `x` (prefixed); `TP` and other non-numeric keys are skipped. */
const firstFull = (id: string, browser: (typeof BROWSERS)[number]): number => {
  const stats = feature(features[id]).stats[browser]!;
  const versions = Object.entries(stats).filter(([k, s]) => /^y(\s|$)/.test(s) && !/\sx(\s|$)/.test(s) && Number.isFinite(parseFloat(k))).map(([k]) => parseFloat(k));
  return Math.min(...versions);
};

describe("the table against caniuse-lite", () => {
  it("every feature with a caniuse id equals caniuse-lite, per browser", () => {
    const withId = FLOOR_FEATURES.filter((f) => f.caniuse !== undefined);
    expect(withId.map((f) => f.name)).toEqual(["range media", ":has()", "containers", ":dir()", "relative colour"]);
    for (const f of withId) {
      expect(features[f.caniuse!], `${f.name}: ${f.caniuse} is a caniuse-lite feature`).toBeDefined();
      expect(Object.fromEntries(BROWSERS.map((b) => [b, firstFull(f.caniuse!, b)])), f.name).toEqual({ chrome: f.needs.chrome, safari: f.needs.safari, firefox: f.needs.firefox });
    }
  });
  it("a feature with no id says so by having none: forced-colors, :user-invalid, :popover-open, round(), pow()", () => {
    expect(FLOOR_FEATURES.filter((f) => f.caniuse === undefined).map((f) => f.name)).toEqual(["forced-colors", ":user-invalid", ":popover-open", "round()", "pow()"]);
    // none of caniuse-lite's feature ids is one of these (so the claim "caniuse has no id" is checked, not assumed)
    const ids = Object.keys(features).filter((k) => /forced-colors|user-invalid|popover|css-round|css-pow|math-round/.test(k));
    expect(ids).toEqual([]);
  });
});

// ---- Lightning CSS

const { transform } = createRequire(import.meta.url)("lightningcss") as { transform(o: { filename: string; code: Buffer; targets: Record<string, number> }): { code: Buffer } };
const version = (v: number): number => {
  const major = Math.floor(v);
  return (major << 16) | (Math.round((v - major) * 10) << 8);
};
/** The base floor lifted to one feature's lines (the maximum per browser), as Lightning CSS targets. */
const target = (needs?: { chrome: number; safari: number; firefox: number }): Record<string, number> => ({
  chrome: version(Math.max(FLOOR_BASE.chrome, needs?.chrome ?? 0)),
  safari: version(Math.max(FLOOR_BASE.safari, needs?.safari ?? 0)),
  firefox: version(Math.max(FLOOR_BASE.firefox, needs?.firefox ?? 0)),
});
/** Properties a theme can set that any browser has ever prefixed, and common ones that are not (a control). */
const PROPERTIES =
  "align-content align-items align-self animation appearance aspect-ratio backdrop-filter background-clip box-decoration-break box-shadow break-after clip-path column-count column-gap columns color-adjust filter flex font-feature-settings font-kerning hyphens hyphenate-character image-rendering initial-letter isolation line-break mask mask-border mask-border-mode mask-border-outset mask-border-repeat mask-border-slice mask-border-source mask-border-width mask-clip mask-composite mask-image mask-mode mask-origin mask-position mask-repeat mask-size mask-type object-fit overflow-anchor overscroll-behavior position print-color-adjust ruby-position scroll-snap-type scrollbar-width tab-size text-align-last text-combine-upright text-decoration text-decoration-skip text-decoration-skip-ink text-emphasis text-emphasis-color text-emphasis-position text-emphasis-style text-orientation text-overflow text-size-adjust text-spacing-trim text-underline-position text-wrap touch-action transform transform-style transition user-select width writing-mode".split(" ");
const VALUE: Record<string, string> = {
  "text-size-adjust": "none", "user-select": "none", "print-color-adjust": "exact", "box-decoration-break": "clone", hyphens: "auto", "backdrop-filter": "blur(4px)", "background-clip": "text", "mask-image": "url(a.png)", mask: "url(a.png)",
  "mask-size": "cover", "mask-position": "0 0", "mask-repeat": "no-repeat", "mask-origin": "border-box", "mask-clip": "border-box", "mask-composite": "add", "mask-type": "alpha", "mask-mode": "alpha", "mask-border": "url(a.png)",
  "mask-border-source": "url(a.png)", "mask-border-mode": "alpha", "mask-border-slice": "1", "mask-border-width": "1px", "mask-border-outset": "1px", "mask-border-repeat": "stretch", "text-emphasis": "filled", "text-emphasis-style": "filled",
  "text-emphasis-color": "red", "text-emphasis-position": "over", position: "sticky", "text-decoration-skip-ink": "auto", "text-orientation": "mixed", "initial-letter": "2", "hyphenate-character": "'-'", "overflow-anchor": "none",
  "color-adjust": "exact", "image-rendering": "pixelated", appearance: "none", "text-wrap": "balance", "text-spacing-trim": "normal", "ruby-position": "over", "scrollbar-width": "none", "scroll-snap-type": "x mandatory", transform: "none",
  filter: "blur(2px)", "clip-path": "circle(50%)",
};
/** Lightning rewrites these (a renamed property or translated values), so a bare twin would be wrong; the printer does not twin them. Each is still asserted to be one Lightning prefixes, so the list cannot go stale. */
const NOT_TWINNED = ["mask-composite", "mask-mode", "mask-border", "mask-border-outset", "mask-border-repeat", "mask-border-slice", "mask-border-source", "mask-border-width"];

/** Every vendor-prefixed property name Lightning writes for `property` at `targets`. */
const added = (property: string, targets: Record<string, number>): string[] => {
  const out = transform({ filename: "a.css", code: Buffer.from(`.a{${property}:${VALUE[property] ?? "1"}}`), targets }).code.toString();
  return [...new Set([...out.matchAll(/(-webkit-|-moz-|-ms-)([a-z-]+)\s*:/g)].map((m) => m[1]! + m[2]!))];
};
const LINES = [{ name: "base", targets: target() }, ...FLOOR_FEATURES.map((f) => ({ name: f.name, targets: target(f.needs) }))];

describe("PREFIXED against Lightning CSS 1.32 at the printed lines", () => {
  const seen = new Map<string, Set<string>>(); // property -> twins Lightning adds at some line
  for (const line of LINES) for (const p of PROPERTIES) for (const twin of added(p, line.targets)) (seen.get(p) ?? seen.set(p, new Set()).get(p)!).add(twin);

  it("every same-name twin Lightning adds is in PREFIXED, with the same vendor, except the listed rewrites", () => {
    const missing: string[] = [];
    for (const [property, twins] of seen)
      for (const twin of twins) {
        if (NOT_TWINNED.includes(property)) continue;
        const prefix = PREFIXED[property];
        if (prefix === undefined || twin !== `${prefix}${property}`) missing.push(`${property} -> ${twin} (PREFIXED has ${prefix ?? "nothing"})`);
      }
    expect(missing).toEqual([]);
  });
  it("PREFIXED has no entry Lightning never prefixes at any line, and the rewrites list is all still prefixed", () => {
    expect(Object.keys(PREFIXED).filter((p) => !seen.has(p))).toEqual([]);
    expect(NOT_TWINNED.filter((p) => !seen.has(p))).toEqual([]);
  });
  it("the lines tested are the base and one per feature", () => {
    expect(LINES.length).toBe(FLOOR_FEATURES.length + 1);
  });
});
