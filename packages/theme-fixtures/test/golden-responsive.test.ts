import { readFileSync } from "node:fs";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { golden } from "../src/index.ts";
import extras from "../golden/extras/theme/extras.ts";
import structures from "../golden/structures/theme/structures.ts";

// Step 67d: breakpoints, containers and responsive axes of the extras and structures goldens (review F4).
interface Axis { attribute: string; values: string[]; responsive?: Record<string, string> }
interface Manifest {
  theme: { prefix: string };
  breakpoints: Record<string, { px: number; query: string }>;
  containers: Record<string, { anchor: string; sizes: Record<string, number> }>;
  components: Record<string, { axes: Record<string, Axis> }>;
  structures: { layout: { columns: { col: { axes: Record<string, Axis> } } } };
}
const load = (dir: string) => ({
  css: readFileSync(golden(dir, "expected", "theme.css"), "utf8"),
  manifest: JSON.parse(readFileSync(golden(dir, "expected", "manifest.json"), "utf8")) as Manifest,
});
const ex = load("extras");
const st = load("structures");

interface Flat { layer: string; media: string[]; selector: string; props: string[] }
/** Every rule with the enclosing layer, the `@media` conditions and the properties it declares. */
function flatten(css: string): Flat[] {
  const out: Flat[] = [];
  postcss.parse(css).walkRules((r) => {
    let layer = "";
    const media: string[] = [];
    for (let p = r.parent; p && p.type !== "root"; p = p.parent) {
      if (p.type !== "atrule") continue;
      const a = p as postcss.AtRule;
      if (a.name === "layer") layer = layer ? `${a.params}>${layer}` : a.params;
      if (a.name === "media") media.unshift(a.params);
    }
    const props: string[] = [];
    r.each((n) => void (n.type === "decl" && props.push(n.prop)));
    out.push({ layer, media, selector: r.selector, props });
  });
  return out;
}

// A declared shorthand covers its longhands: `padding` resets `padding-inline`, so a value that restates only
// `padding` declares the same set as one that adds `padding-inline` (Q540's restated base).
const LONGHANDS: Record<string, string[]> = { padding: ["padding-inline", "padding-block"], margin: ["margin-inline", "margin-block"] };
const covered = (props: string[]): string[] =>
  [...new Set([...props, ...props.flatMap((p) => LONGHANDS[p] ?? [])])].sort();

const bpSource = (t: unknown) => (t as { breakpoints: Record<string, number> }).breakpoints;
const axisSource = (c: string, a: string) =>
  (extras as unknown as { components: Record<string, { axes: Record<string, { $responsive?: true | string[] }> }> })
    .components[c].axes[a].$responsive;

describe("golden breakpoints and containers", () => {
  // ADR 0005 d2 `breakpoints` (Q424, Q531, Q536)
  for (const [name, g, theme] of [["extras", ex, extras], ["structures", st, structures]] as const) {
    it(`${name}: breakpoints keys and px equal the theme's, each query is an @media in theme.css (ADR 0005 d2, Q531)`, () => {
      const want = bpSource(theme);
      expect(Object.keys(g.manifest.breakpoints)).toEqual(Object.keys(want));
      const medias = new Set(flatten(g.css).flatMap((r) => r.media));
      for (const [bp, b] of Object.entries(g.manifest.breakpoints)) {
        expect(b.px, bp).toBe(want[bp]);
        expect(medias, `@media ${b.query}`).toContain(b.query);
      }
    });
  }

  // ADR 0005 d2 `containers` (Q429, Q531)
  it("extras: each container anchor is a class selector and its used sizes are @container conditions (ADR 0005 d2, Q429)", () => {
    const rules = flatten(ex.css);
    const containers = ex.manifest.containers;
    expect(Object.keys(containers)).toEqual(expect.arrayContaining(["panel", "sheet"]));
    for (const [name, c] of Object.entries(containers)) {
      expect(c.anchor).toBe(`${ex.manifest.theme.prefix}-cq-${name}`);
      expect(rules.some((r) => r.selector.split(/[\s,]+/).includes(`.${c.anchor}`)), `.${c.anchor}`).toBe(true);
    }
    const queries = new Set<string>();
    postcss.parse(ex.css).walkAtRules("container", (a) => void queries.add(a.params));
    for (const [name, size] of [["panel", "md"], ["sheet", "md"]] as const) {
      const px = containers[name].sizes[size];
      expect(px, `${name}.${size}`).toBeTypeOf("number");
      expect(queries, `${name}.${size}`).toContain(`ex-${name} (width >= ${px}px)`);
    }
  });
});

describe("golden responsive axes", () => {
  const cases = [
    { label: "extras badge.size", g: ex, axis: () => ex.manifest.components.badge.axes.size, source: () => axisSource("badge", "size"), group: true },
    { label: "extras tag.fit", g: ex, axis: () => ex.manifest.components.tag.axes.fit, source: () => axisSource("tag", "fit"), group: true },
    { label: "structures col.span", g: st, axis: () => st.manifest.structures.layout.columns.col.axes.span, source: () => true, group: false },
    { label: "structures col.offset", g: st, axis: () => st.manifest.structures.layout.columns.col.axes.offset, source: () => true, group: false },
  ];
  for (const c of cases) {
    const bps = () => Object.keys(c.g.manifest.breakpoints);

    // ADR 0005 d2 `axes.<axis>.responsive` (Q541), ADR 0004 d1 "Responsive axis" (Q530)
    it(`${c.label}: responsive keys equal the source's $responsive (or every breakpoint for true) (ADR 0005 d2, Q541)`, () => {
      const src = c.source();
      const want = src === true ? bps() : (src as string[]);
      const a = c.axis();
      expect(Object.keys(a.responsive ?? {})).toEqual(want);
      for (const [bp, attr] of Object.entries(a.responsive!)) expect(attr).toBe(`${a.attribute}-${bp}`);
    });

    // ADR 0004 d1 "Responsive axis": one rule per value per listed breakpoint, printed with the breakpoint attribute
    it(`${c.label}: every value has one rule per listed breakpoint, on the breakpoint attribute under its @media (ADR 0004 d1, Q530)`, () => {
      const a = c.axis();
      const rules = flatten(c.g.css);
      for (const [bp, attr] of Object.entries(a.responsive!)) {
        const query = c.g.manifest.breakpoints[bp].query;
        for (const v of a.values) {
          const hits = rules.filter(
            (r) => r.media.includes(query) && r.selector.includes(`[${attr}="${v}"`) && !r.selector.includes(":hover"),
          );
          expect(hits.length, `${attr}="${v}" under ${query}`).toBe(1);
        }
      }
      // the slip of step 67b: a breakpoint rule printed with the plain attribute
      const bpQueries = new Set(Object.values(c.g.manifest.breakpoints).map((b) => b.query));
      const plain = rules.filter(
        (r) => r.media.some((m) => bpQueries.has(m)) && r.selector.includes(`[${a.attribute}="`),
      );
      expect(plain.map((r) => r.selector), "plain attribute inside a breakpoint @media").toEqual([]);
    });

    // Q534: every value of a component axis declares each property any value sets, per breakpoint rule set.
    // Structures are skipped: their values all set the same single property already.
    if (c.group)
      it(`${c.label}: within one breakpoint and layer, every value's rule declares the same properties (Q534)`, () => {
        const a = c.axis();
        const groups = new Map<string, Map<string, string>>();
        for (const r of flatten(c.g.css)) {
          if (!r.media.length) continue;
          const m = new RegExp(`\\[${a.attribute}-(\\w+)="([^"]*)"`).exec(r.selector);
          if (!m) continue;
          // the same breakpoint rules differ only by the value in the selector
          const key = `${r.layer} | ${r.media.join(" ")} | ${r.selector.replace(/="[^"]*"/, '="*"')}`;
          const g = groups.get(key) ?? new Map<string, string>();
          g.set(m[2], covered(r.props).join(","));
          groups.set(key, g);
        }
        expect(groups.size).toBeGreaterThan(0);
        for (const [key, g] of groups) {
          expect(new Set(g.values()).size, `${key}: ${JSON.stringify([...g])}`).toBe(1);
        }
      });
  }
});
