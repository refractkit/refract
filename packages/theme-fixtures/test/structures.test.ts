import { readFileSync } from "node:fs";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { canonCss, golden } from "../src/index.ts";
import structures from "../golden/structures/theme/structures.ts";

const read = (...p: string[]) => readFileSync(golden("structures", ...p), "utf8");
const css = read("expected", "theme.css");
interface Owner {
  anchor: string;
  className: string;
  attributes: string[];
  axes: Record<string, { attribute: string; values: string[]; default: string | null; responsive?: Record<string, string> }>;
  styles: { properties: Record<string, { conditions: string[]; axes: string[]; reads: string[] }> };
  $extensions: { "com.refractkit.profile": { source: string } };
}
interface Manifest {
  theme: { prefix: string; layers: string[] };
  structures: { layout: { columns: Record<string, Owner>; grids: Record<string, Owner>; stacks: Record<string, Owner>; container: Owner } };
  tokens: Record<string, { variable: string | null; kind: string }>;
}
const manifest = JSON.parse(read("expected", "manifest.json")) as Manifest;
const theme = structures as unknown as {
  breakpoints: Record<string, number>;
  layout: { columns: { size: number } };
};
const owners = (): Owner[] => {
  const l = manifest.structures.layout;
  return [...Object.values(l.columns), ...Object.values(l.grids), ...Object.values(l.stacks), l.container];
};

const statement = (): string[] => {
  const first = postcss.parse(css).nodes.find((n) => n.type !== "comment") as postcss.AtRule;
  expect(first.name).toBe("layer");
  expect(first.nodes).toBeUndefined();
  return first.params.split(",").map((s) => s.trim());
};
const layer = (name: string): postcss.AtRule =>
  postcss.parse(css).nodes.find((n): n is postcss.AtRule => n.type === "atrule" && n.name === "layer" && n.params === name)!;

describe("structures golden: theme.css", () => {
  it("parses with canonCss and starts with the layer statement of 34 names (C38)", () => {
    const lines = canonCss(css);
    expect(lines.length).toBeGreaterThan(10);
    expect(lines[0]).toMatch(/^@layer! (?!MISPLACED)/);
    expect(statement()).toHaveLength(34);
    expect(lines[0]).toBe(`@layer! ${statement().join(", ")}`);
  });
});

describe("structures golden: manifest.json", () => {
  it("lists in theme.layers the names of the statement, in order", () => {
    expect(manifest.theme.layers).toEqual(statement());
  });

  it("holds every --st-* variable declared at :root as a token, and nothing else", () => {
    const root = layer("refract.tokens").nodes!.find((n): n is postcss.Rule => n.type === "rule" && n.selector === ":root")!;
    const declared: string[] = [];
    root.walkDecls(/^--st-/, (d) => void declared.push(d.prop));
    const tokens = Object.values(manifest.tokens).flatMap((t) => (t.variable === null ? [] : [t.variable]));
    expect(declared.length).toBeGreaterThan(5);
    expect(tokens).toEqual(declared); // same set and same order
  });

  it("names every class selector of theme.css as an owner's anchor or className, and every owner is used", () => {
    const known = new Set<string>();
    for (const o of owners()) {
      known.add(o.anchor);
      for (const c of o.className.split(" ")) known.add(c);
    }
    const used = new Set<string>();
    postcss.parse(css).walkRules((r) => {
      for (const m of r.selector.replace(/\[[^\]]*\]/g, "").matchAll(/\.(st-[\w-]+)/g)) used.add(m[1]);
    });
    expect([...used].filter((c) => !known.has(c))).toEqual([]);
    expect([...known].filter((c) => !used.has(c))).toEqual([]);
  });

  it("lists every data-st-* attribute of a selector in that owner's attributes, and nothing unused", () => {
    const seen = new Map<string, Set<string>>();
    postcss.parse(css).walkRules((r) => {
      const cls = r.selector.match(/^\.(st-[\w-]+)/)?.[1];
      if (!cls) return;
      const set = seen.get(cls) ?? new Set<string>();
      for (const m of r.selector.matchAll(/\[(data-st-[\w-]+)/g)) set.add(m[1]);
      seen.set(cls, set);
    });
    for (const o of owners()) {
      const used = seen.get(o.anchor) ?? new Set<string>();
      expect([...used].sort(), o.anchor).toEqual([...o.attributes].sort());
      for (const a of Object.values(o.axes)) {
        expect(o.attributes).toContain(a.attribute);
        for (const b of Object.values(a.responsive ?? {})) expect(o.attributes).toContain(b);
      }
    }
  });

  it("sources each owner by the setting that made it, and keeps columns' axes as the record says", () => {
    const l = manifest.structures.layout;
    expect(l.columns.row.$extensions["com.refractkit.profile"].source).toBe("layout.columns");
    expect(l.columns.col.$extensions["com.refractkit.profile"].source).toBe("layout.columns");
    expect(l.grids.cards.$extensions["com.refractkit.profile"].source).toBe("layout.grids.cards");
    for (const n of Object.keys(l.stacks)) expect(l.stacks[n].$extensions["com.refractkit.profile"].source).toBe(`layout.stacks.${n}`);
    expect(l.container.$extensions["com.refractkit.profile"].source).toBe("layout.container");
    expect(Object.keys(l.columns.col.axes)).toEqual(["span", "offset"]);
    expect(Object.keys(l.container.axes)).toEqual(["variant"]);
  });
});

describe("structures golden: column rules derive from the theme", () => {
  const size = theme.layout.columns.size;
  const bps = Object.entries(theme.breakpoints);
  const base = layer("refract.base.parts.structures");
  /** `.st-col:where([<attr>="<n>"])` rules under one at-rule (or none): attr value to declaration value. */
  const colRules = (parent: postcss.Container, attr: string, prop: string): [string, string][] => {
    const out: [string, string][] = [];
    for (const r of parent.nodes ?? []) {
      if (r.type !== "rule") continue;
      const m = r.selector.match(new RegExp(`^\\.st-col:where\\(\\[${attr}="(\\d+)"\\]\\)$`));
      if (!m) continue;
      let v = "";
      r.walkDecls(prop, (d) => void (v = d.value));
      out.push([m[1], v]);
    }
    return out;
  };
  const spanOf = (n: number) => `span ${n}`;
  const startOf = (n: number) => (n === 0 ? "auto" : String(n + 1));
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

  it("has spans 1…size and offsets 0…size − 1 at every width", () => {
    expect(colRules(base, "data-st-col-span", "grid-column-end")).toEqual(range(1, size).map((n) => [String(n), spanOf(n)]));
    expect(colRules(base, "data-st-col-offset", "grid-column-start")).toEqual(range(0, size - 1).map((n) => [String(n), startOf(n)]));
  });

  it("has the same ranges per breakpoint, each inside @media (width >= <px>px) with the theme's px", () => {
    const medias = base.nodes!.filter((n): n is postcss.AtRule => n.type === "atrule" && n.name === "media");
    for (const [bp, px] of bps) {
      const m = medias.filter((a) => a.params === `(width >= ${px}px)` && colRules(a, `data-st-col-span-${bp}`, "grid-column-end").length > 0);
      expect(m, bp).toHaveLength(1);
      expect(colRules(m[0], `data-st-col-span-${bp}`, "grid-column-end")).toEqual(range(1, size).map((n) => [String(n), spanOf(n)]));
      expect(colRules(m[0], `data-st-col-offset-${bp}`, "grid-column-start")).toEqual(range(0, size - 1).map((n) => [String(n), startOf(n)]));
    }
  });

  it("prints a rule with a -<bp> attribute only inside that breakpoint's @media, at any depth", () => {
    base.walkRules((r) => {
      for (const [bp, px] of bps.map(([b, w]) => [b, w] as const)) {
        if (!r.selector.includes(`-${bp}"`)) continue;
        const parent = r.parent as postcss.AtRule;
        expect(parent.type, r.selector).toBe("atrule");
        expect(parent.params, r.selector).toBe(`(width >= ${px}px)`);
      }
    });
  });

  it("prints the row's repeat() from size and the column's full-row span", () => {
    const row = base.nodes!.find((n): n is postcss.Rule => n.type === "rule" && n.selector === ".st-row")!;
    let tpl = "";
    row.walkDecls("grid-template-columns", (d) => void (tpl = d.value));
    expect(tpl).toBe(`repeat(${size}, minmax(0, 1fr))`);
    const col = base.nodes!.find((n): n is postcss.Rule => n.type === "rule" && n.selector === ".st-col")!;
    let end = "";
    col.walkDecls("grid-column-end", (d) => void (end = d.value));
    expect(end).toBe(spanOf(size));
  });

  it("lists in the manifest the axis values and breakpoint attributes of the same ranges", () => {
    const { span, offset } = manifest.structures.layout.columns.col.axes;
    expect(span.values).toEqual(range(1, size).map(String));
    expect(offset.values).toEqual(range(0, size - 1).map(String));
    expect(Object.keys(span.responsive!)).toEqual(bps.map(([b]) => b));
    expect(Object.keys(offset.responsive!)).toEqual(bps.map(([b]) => b));
  });
});

describe("structures golden: manifest properties match the rules (review M1)", () => {
  const base = layer("refract.base.parts.structures");
  const l = manifest.structures.layout;
  /** The rules of an owner's anchor, in print order, with their at-rule params ("" when none). */
  const rulesOf = (anchor: string): { rule: postcss.Rule; media: string }[] => {
    const out: { rule: postcss.Rule; media: string }[] = [];
    const re = new RegExp(`^\\.${anchor}(:where\\(.*\\))?$`);
    base.walkRules((r) => {
      if (re.test(r.selector)) out.push({ rule: r, media: r.parent?.type === "atrule" ? (r.parent as postcss.AtRule).params : "" });
    });
    return out;
  };
  for (const o of owners()) {
    it(`${o.anchor}: properties, reads and condition counts equal what its rules declare`, () => {
      const rules = rulesOf(o.anchor);
      expect(rules.length).toBeGreaterThan(0);
      const decls = new Map<string, { count: number; reads: Set<string> }>();
      for (const { rule } of rules)
        rule.walkDecls((d) => {
          const e = decls.get(d.prop) ?? { count: 0, reads: new Set<string>() };
          e.count++;
          for (const m of d.value.matchAll(/var\((--st-[\w-]+)\)/g)) e.reads.add(m[1]);
          decls.set(d.prop, e);
        });
      expect(Object.keys(o.styles.properties).sort(), o.anchor).toEqual([...decls.keys()].sort());
      for (const [prop, spec] of Object.entries(o.styles.properties)) {
        const e = decls.get(prop)!;
        expect(spec.conditions.length, `${o.anchor} ${prop} conditions`).toBe(e.count);
        expect([...spec.reads].sort(), `${o.anchor} ${prop} reads`).toEqual([...e.reads].sort());
      }
    });
  }

  it("never prints the container's max-inline-size wider than the maxWidth breakpoint's px, and no rule at lg", () => {
    const t = structures as unknown as { breakpoints: Record<string, number>; layout: { container: { maxWidth: string } } };
    const cap = t.breakpoints[t.layout.container.maxWidth];
    const widths = rulesOf("st-container").flatMap(({ rule, media }) => {
      const out: { px: number | null; media: string }[] = [];
      rule.walkDecls("max-inline-size", (d) => void out.push({ px: /^\d+px$/.test(d.value) ? parseInt(d.value) : null, media }));
      return out;
    });
    expect(widths.length).toBeGreaterThan(1);
    for (const w of widths) if (w.px !== null) expect(w.px).toBeLessThanOrEqual(cap);
    const lg = t.breakpoints.lg;
    expect(widths.filter((w) => w.media === `(width >= ${lg}px)`)).toEqual([]);
  });

  it("prints the wide value's rule after every @media rule of .st-container (P10)", () => {
    const nodes = base.nodes!;
    const wideIdx = nodes.findIndex((n) => n.type === "rule" && n.selector === '.st-container:where([data-st-container-variant="wide"])');
    expect(wideIdx).toBeGreaterThan(0);
    const mediaIdx = nodes.flatMap((n, i) => {
      if (n.type !== "atrule" || n.name !== "media") return [];
      let has = false;
      n.walkRules((r) => void (has ||= r.selector.startsWith(".st-container")));
      return has ? [i] : [];
    });
    expect(mediaIdx.length).toBeGreaterThan(0);
    for (const i of mediaIdx) expect(i).toBeLessThan(wideIdx);
  });

  it("prints the bar's max-sm rule inside @media (width < <sm px>px)", () => {
    const sm = (structures as unknown as { breakpoints: { sm: number } }).breakpoints.sm;
    expect(l.stacks.bar.styles.properties["flex-direction"].conditions).toContain("max-sm");
    const hit = rulesOf("st-stack-bar").filter(({ media }) => media === `(width < ${sm}px)`);
    expect(hit).toHaveLength(1);
    const props: string[] = [];
    hit[0].rule.walkDecls((d) => void props.push(d.prop));
    expect(props).toEqual(["flex-direction", "align-items"]);
  });
});

describe("structures golden: json form", () => {
  const spell = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(spell);
    if (!v || typeof v !== "object") return v;
    const o = v as Record<string, unknown>;
    if (typeof o.ref === "string" && Object.keys(o).length === 1) return `{${o.ref}}`;
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, spell(x)]));
  };
  it("structures.json equals the default export of structures.ts", () => {
    const json = JSON.parse(read("json", "structures.json"));
    expect(Object.keys(json)[0]).toBe("format");
    expect(json.format).toBe(2);
    expect(spell(JSON.parse(JSON.stringify(structures)))).toEqual(spell(json));
  });
});
