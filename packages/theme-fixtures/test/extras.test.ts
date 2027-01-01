import { readFileSync } from "node:fs";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { canonCss, golden } from "../src/index.ts";
import extras from "../golden/extras/theme/extras.ts";

const read = (...p: string[]) => readFileSync(golden("extras", ...p), "utf8");
const css = read("expected", "theme.css");
interface Manifest {
  theme: { prefix: string; layers: string[] };
  fonts: { href: string; type: string; family: string; crossorigin: string }[];
  modes: Record<string, { values: string[] }>;
  components: Record<
    string,
    { parts: Record<string, { anchor: string; className: string }>; containers: Record<string, string[]> }
  >;
  tokens: Record<string, { variable: string | null }>;
}
const manifest = JSON.parse(read("expected", "manifest.json")) as Manifest;

/** The names in `theme.css`'s first `@layer` statement. */
const statement = (): string[] => {
  const first = postcss.parse(css).nodes.find((n) => n.type !== "comment") as postcss.AtRule;
  expect(first.name).toBe("layer");
  expect(first.nodes).toBeUndefined();
  return first.params.split(",").map((s) => s.trim());
};

describe("extras golden: theme.css", () => {
  it("parses with canonCss and starts with the layer statement of 34 names (C38, with the d1 children, Q864)", () => {
    const lines = canonCss(css);
    expect(lines.length).toBeGreaterThan(10);
    expect(lines[0]).toMatch(/^@layer! (?!MISPLACED)/);
    expect(statement()).toHaveLength(34);
    expect(lines[0]).toBe(`@layer! ${statement().join(", ")}`);
  });
});

describe("extras golden: manifest.json", () => {
  it("lists in theme.layers the names of the statement, in order", () => {
    expect(manifest.theme.layers).toEqual(statement());
  });

  it("holds every --ex-* variable declared at :root as a token, and nothing else", () => {
    const root = postcss.parse(css).nodes
      .flatMap((n) => (n.type === "atrule" && n.name === "layer" && n.nodes ? n.nodes : []))
      .find((n): n is postcss.Rule => n.type === "rule" && n.selector === ":root")!;
    const declared = new Set<string>();
    root.walkDecls(/^--ex-/, (d) => void declared.add(d.prop));
    // the mode toggle lines (`--ex-<mode>-<value>`, ADR 0003 decision 4) are not tokens
    for (const [mode, m] of Object.entries(manifest.modes))
      for (const v of m.values) declared.delete(`--${manifest.theme.prefix}-${mode}-${v}`);
    // a token with no variable (a keyframes token) prints no declaration
    const tokens = new Set<string>(
      Object.values(manifest.tokens).flatMap((t) => (t.variable === null ? [] : [t.variable])),
    );
    expect([...declared].sort()).toEqual([...tokens].sort());
  });

  it("names every class selector of theme.css as an anchor, a className or the container anchor", () => {
    // the container anchors: `<prefix>-cq-<name>` for every container a part establishes
    const known = new Set<string>();
    for (const c of Object.values(manifest.components))
      for (const names of Object.values(c.containers))
        for (const n of names) known.add(`${manifest.theme.prefix}-cq-${n}`);
    expect(known).toContain("ex-cq-sheet");
    for (const c of Object.values(manifest.components))
      for (const p of Object.values(c.parts)) {
        known.add(p.anchor);
        for (const cls of p.className.split(" ")) known.add(cls);
      }
    const used = new Set<string>();
    postcss.parse(css).walkRules((r) => {
      // drop attribute selectors and their quoted values, then read the classes
      for (const m of r.selector.replace(/\[[^\]]*\]/g, "").matchAll(/\.(ex-[\w-]+)/g)) used.add(m[1]);
    });
    expect(used.size).toBeGreaterThan(5);
    expect([...used].filter((c) => !known.has(c))).toEqual([]);
    // and every anchor is used: no listed part without a rule
    expect([...known].filter((c) => !used.has(c))).toEqual([]);
  });
});

describe("extras golden: fonts.css", () => {
  const fonts = read("expected", "fonts.css");
  const faces = (): postcss.AtRule[] => {
    const out: postcss.AtRule[] = [];
    postcss.parse(fonts).walkAtRules("font-face", (r) => void out.push(r));
    return out;
  };
  const decl = (r: postcss.AtRule, prop: string) => {
    let v: string | undefined;
    r.walkDecls(prop, (d) => void (v = d.value));
    return v;
  };
  const declared = (extras as { typography: { fontFaces: Record<string, unknown> } }).typography.fontFaces;

  it("parses with canonCss and holds only @font-face rules (no layer statement: P19 amended, Q1138)", () => {
    expect(canonCss(fonts).length).toBeGreaterThan(0);
    expect(fonts).not.toContain("@layer");
  });

  it("has one @font-face per face of extras.ts, each family a key of fontFaces", () => {
    const rules = faces();
    expect(rules).toHaveLength(Object.keys(declared).length);
    expect(Object.keys(declared)).toHaveLength(2);
    for (const r of rules) expect(Object.keys(declared)).toContain(decl(r, "font-family")!.replace(/^"|"$/g, ""));
  });

  it("holds every manifest fonts href as a src URL", () => {
    const srcs = faces().map((r) => decl(r, "src")!);
    expect(manifest.fonts.length).toBeGreaterThan(0);
    for (const f of manifest.fonts) expect(srcs.some((s) => s.includes(`url("${f.href}")`))).toBe(true);
  });
});

describe("extras golden: messages.json", () => {
  const messages = JSON.parse(read("expected", "messages.json")) as Record<string, unknown>[];
  it("is a list of entries with code, level, path, problem and fix", () => {
    expect(Array.isArray(messages)).toBe(true);
    for (const m of messages) for (const k of ["code", "level", "path", "problem", "fix"]) expect(m).toHaveProperty(k);
  });
  it("is one note on the fluid range, at a path that exists in extras.ts", () => {
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ code: "value.fluid-range", level: "note", path: "layout.spacing.fluid" });
    let node: unknown = extras;
    for (const k of (messages[0].path as string).split(".")) {
      expect(node).toHaveProperty(k);
      node = (node as Record<string, unknown>)[k];
    }
  });
});

describe("extras golden: json form", () => {
  // No test compares theme.ts with theme.json; both sides are brought to the JSON spelling here: a `{ ref }` with no
  // modifiers is the string "{path}" (as theme.json writes it); `{ ref, modifiers }`, `{ local }` and `{ external }`
  // stay objects.
  const spell = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(spell);
    if (!v || typeof v !== "object") return v;
    const o = v as Record<string, unknown>;
    if (typeof o.ref === "string" && Object.keys(o).length === 1) return `{${o.ref}}`;
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, spell(x)]));
  };
  it("extras.json equals the default export of extras.ts", () => {
    const json = JSON.parse(read("json", "extras.json"));
    expect(Object.keys(json)[0]).toBe("format");
    expect(json.format).toBe(2);
    expect(spell(JSON.parse(JSON.stringify(extras)))).toEqual(spell(json));
  });
});

// Review fixes (docs/reviews/2026-12-16-m1-t0-s8-extras-golden.md, M2, M4, m2): checks that derive the expectation
// from the records or from extras.ts, so a wrong file fails, not only a malformed one.
describe("extras golden: derived checks", () => {
  it("prints C38's layer list: every name, in ADR 0004 decision 7's order, with the `.d1` children (ADR 0007 d6, Q864)", () => {
    const bands = ["base", "interactive", "selected", "invalid-disabled"];
    const c38 = [
      "refract.tokens", "refract.reset", "refract.globals.rules", "refract.globals.scopes", "refract.globals.scopes.d1", "refract.base.parts.structures",
      ...bands.flatMap((b) => ["parts", "instances", "scopes", "scopes.d1", "utilities"].map((k) => `refract.${b}.${k}`)),
      "refract.scopes", "refract.scopes.runtime", "refract.scopes.d1", "refract.env.floor", "refract.env.globals", "refract.env.parts", "refract.env.instances", "refract.env.utilities",
    ];
    expect(statement()).toEqual(c38);
  });

  it("prints each font face's descriptors from extras.ts (A0002.9; pick P20's order; weight defaults to 400, display to swap)", () => {
    type Face = { src: string; weight?: string | number; style?: string; display?: string };
    const declared = (extras as { typography: { fontFaces: Record<string, string | Face> } }).typography.fontFaces;
    const expected = Object.entries(declared).map(([family, f]) => {
      const face: Face = typeof f === "string" ? { src: f } : f;
      const ext = face.src.split(".").pop()!;
      return [
        `font-family: "${family}"`,
        `src: url("${face.src}") format("${ext}")`,
        `font-weight: ${face.weight ?? 400}`, // step 207: a face with no weight prints the default, 400
        ...(face.style !== undefined ? [`font-style: ${face.style}`] : []),
        `font-display: ${face.display ?? "swap"}`,
      ];
    });
    const printed: string[][] = [];
    postcss.parse(read("expected", "fonts.css")).walkAtRules("font-face", (r) => {
      const ds: string[] = [];
      r.walkDecls((d) => void ds.push(`${d.prop}: ${d.value}`));
      printed.push(ds);
    });
    expect(printed).toEqual(expected);
  });

  it("prints each spacing step as the line between its two ends", () => {
    for (const [name, factor] of Object.entries({ xs: 1, sm: 2, md: 4, lg: 6 })) {
      const [small, large] = [4 * factor, 5 * factor];
      const m = new RegExp(`--ex-spacing-${name}: clamp\\((\\d+)px, ([\\d.]+)px \\+ ([\\d.]+)vw, (\\d+)px\\)`).exec(css);
      expect(m, name).not.toBeNull();
      expect([Number(m![1]), Number(m![4])]).toEqual([small, large]);
      for (const [width, size] of [[640, small], [1024, large]] as const) expect(Number(m![2]) + (Number(m![3]) * width) / 100).toBeCloseTo(size, 2);
    }
  });

  it("lists on each part the axes it carries, then the modes its component reacts to (run 2's attributes row)", () => {
    type C = {
      axes: Record<string, { attribute: string; parts: string[]; responsive?: Record<string, string> }>;
      modes: Record<string, unknown>;
      parts: Record<string, { attributes: string[]; instance?: string }>;
    };
    const raw = JSON.parse(read("expected", "manifest.json")) as {
      modes: Record<string, { attribute: string }>;
      components: Record<string, C>;
    };
    for (const c of Object.values(raw.components))
      for (const [name, p] of Object.entries(c.parts)) {
        const want = p.instance
          ? []
          : [
              ...Object.values(c.axes)
                .filter((a) => a.parts.includes(name))
                .flatMap((a) => [a.attribute, ...Object.values(a.responsive ?? {})]),
              ...Object.keys(c.modes).map((m) => raw.modes[m].attribute),
            ];
        expect(p.attributes, name).toEqual(want);
      }
  });
});
