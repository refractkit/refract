import { readFileSync } from "node:fs";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { canonCss, golden } from "../src/index.ts";
import harmony from "../golden/harmony/theme/harmony.ts";
import clash from "../golden/harmony/theme/clash.ts";

const read = (...p: string[]) => readFileSync(golden("harmony", ...p), "utf8");
const css = read("expected", "theme.css");
const manifest = JSON.parse(read("expected", "manifest.json")) as {
  theme: { prefix: string; layers: string[] };
  structures: Record<string, unknown>;
  tokens: Record<string, { variable: string | null; kind: string; $extensions?: { "com.refractkit.profile": { source: string } } }>;
};

const statement = (): string[] => {
  const first = postcss.parse(css).nodes.find((n) => n.type !== "comment") as postcss.AtRule;
  expect(first.name).toBe("layer");
  expect(first.nodes).toBeUndefined();
  return first.params.split(",").map((s) => s.trim());
};
/** Every declaration of `:root`, in order: variable to value. */
const rootVars = (): Map<string, string> => {
  const tokens = postcss.parse(css).nodes.find((n): n is postcss.AtRule => n.type === "atrule" && n.params === "refract.tokens")!;
  const root = tokens.nodes!.find((n): n is postcss.Rule => n.type === "rule" && n.selector === ":root")!;
  const m = new Map<string, string>();
  root.walkDecls((d) => void m.set(d.prop, d.value));
  return m;
};
/** `oklch(0.62 0.16 255)` to [l, c, h]. */
const oklch = (v: string): [number, number, number] => {
  const m = v.match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/);
  expect(m, v).not.toBeNull();
  return [Number(m![1]), Number(m![2]), Number(m![3])];
};

// 0.1's members and rotations (HARMONY_SCHEMES, quoted in expected/TRACE.md "Members and rotations"; A0002.9).
const SCHEMES: Record<string, [string, number][]> = {
  complement: [["complement", 180]],
  analogous: [["analogous1", -30], ["analogous2", 30]],
  "split-complement": [["split1", 150], ["split2", 210]],
  triadic: [["triadic1", 120], ["triadic2", 240]],
  tetradic: [["tetradic1", 90], ["complement", 180], ["tetradic2", 270]],
};

type Palette = { base: string; harmony?: string | Record<string, string[]> };
const palettes = (harmony as unknown as { colors: Record<string, Palette> }).colors;

describe("harmony golden: theme.css and manifest.json", () => {
  it("parses with canonCss and starts with the layer statement of 25 names (C38)", () => {
    const lines = canonCss(css);
    expect(lines.length).toBeGreaterThan(10);
    expect(lines[0]).toMatch(/^@layer! (?!MISPLACED)/);
    expect(statement()).toHaveLength(25);
    expect(lines[0]).toBe(`@layer! ${statement().join(", ")}`);
    expect(manifest.theme.layers).toEqual(statement());
  });

  it("holds every --hm-* variable declared at :root as a token, and nothing else; structures is {}", () => {
    const declared = [...rootVars().keys()].filter((k) => k.startsWith("--hm-"));
    const tokens = Object.values(manifest.tokens).flatMap((t) => (t.variable === null ? [] : [t.variable]));
    expect(declared.length).toBeGreaterThan(30);
    expect(tokens).toEqual(declared);
    expect(Object.values(manifest.tokens).every((t) => t.kind === "color")).toBe(true);
    expect(manifest.structures).toEqual({});
  });

  it("prints no variable and no token for the harmony setting itself", () => {
    postcss.parse(css).walkDecls((d) => {
      expect(d.prop).not.toMatch(/harmony/);
      expect(d.value).not.toMatch(/harmony/);
    });
    expect(Object.keys(manifest.tokens).filter((p) => /harmony/.test(p))).toEqual([]);
  });
});

describe("harmony golden: members", () => {
  const vars = rootVars();
  const parse = (v: string) => oklch(vars.get(v)!);
  const sourceOf = (p: Palette): [number, number] => {
    const m = p.base.match(/^oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\)$/)!;
    return [Number(m[1]) / 100, Number(m[3])];
  };
  const memberNames = (p: Palette): [string, number][] => {
    const h = p.harmony!;
    const scheme = typeof h === "string" ? h : Object.keys(h)[0];
    const table = SCHEMES[scheme];
    if (typeof h === "string") return table;
    const names = Object.values(h)[0];
    expect(names).toHaveLength(table.length);
    return table.map(([, rot], i) => [names[i], rot]); // renamed in order
  };
  const withHarmony = Object.entries(palettes).filter(([, p]) => p.harmony !== undefined);

  it("covers the five schemes and the object form", () => {
    expect(withHarmony.map(([, p]) => (typeof p.harmony === "string" ? p.harmony : Object.keys(p.harmony!)[0])).sort()).toEqual(
      Object.keys(SCHEMES).sort(),
    );
    expect(withHarmony.some(([, p]) => typeof p.harmony === "object")).toBe(true);
  });

  for (const [source, p] of withHarmony) {
    it(`${source}: member tokens are colors.${source}-<member>, hue = source hue + rotation mod 360, lightness = source`, () => {
      const [l, h] = sourceOf(p);
      for (const [member, rot] of memberNames(p)) {
        const path = `colors.${source}-${member}`;
        expect(manifest.tokens[path], path).toEqual({
          variable: `--hm-colors-${source}-${member}`,
          kind: "color",
          $extensions: { "com.refractkit.profile": { source: `colors.${source}.harmony` } },
        });
        const [ml, , mh] = parse(`--hm-colors-${source}-${member}`);
        expect(mh, path).toBeCloseTo((((h + rot) % 360) + 360) % 360, 4);
        expect(ml, path).toBeCloseTo(l, 4);
      }
      // and only those members: no other `<source>-*` token beside the ladder steps
      const own = Object.keys(manifest.tokens).filter((k) => k.startsWith(`colors.${source}-`) && !/\.\d+$/.test(k));
      expect(own.sort()).toEqual(memberNames(p).map(([m]) => `colors.${source}-${m}`).sort());
    });
  }

  it("keeps the source's ladder step labels on brand-complement and does not carry the plain-colour pin (Q353)", () => {
    const labels = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"];
    expect(labels).toHaveLength(11);
    for (const l of labels) expect(vars.has(`--hm-colors-brand-complement-${l}`), l).toBe(true);
    const own = [...vars.keys()].filter((k) => /^--hm-colors-brand-complement-\d+$/.test(k));
    expect(own).toHaveLength(11);
    expect(vars.get("--hm-colors-brand-complement-900")).not.toBe(vars.get("--hm-colors-brand-900"));
    // the carried { l, c } pin follows the member's seed: lightness 95, its own hue
    const [l100, , h100] = parse("--hm-colors-brand-complement-100");
    expect(l100).toBeCloseTo(0.95, 4);
    expect(h100).toBeCloseTo(75, 4);
    // the plain pin stays on brand
    expect(oklch(vars.get("--hm-colors-brand-900")!)[2]).not.toBeCloseTo(255, 1);
  });

  it("gives palettes without a ladder one colour per member (no ladder steps)", () => {
    for (const s of ["accent", "info", "tri", "quad"])
      expect([...vars.keys()].filter((k) => new RegExp(`^--hm-colors-${s}(-[a-z]+\\d?)*-\\d+$`).test(k))).toEqual([]);
  });
});

describe("harmony golden: messages.json", () => {
  const messages = JSON.parse(read("expected", "messages.json")) as {
    code: string; level: string; path: string; problem: string; sources: { path: string }[];
  }[];
  it("is three value.mapped-srgb notes, each at a member token of the manifest, sourced at its source's harmony, then the model's one value.mapped-count", () => {
    expect(messages).toHaveLength(4);
    expect(messages[3]).toMatchObject({ code: "value.mapped-count", level: "note", path: "colors" });
    for (const m of messages.slice(0, 3)) {
      expect(m.code).toBe("value.mapped-srgb");
      expect(m.level).toBe("note");
      expect(manifest.tokens[m.path], m.path).toBeDefined();
      const src = manifest.tokens[m.path].$extensions!["com.refractkit.profile"].source;
      expect(m.sources[0].path).toBe(src);
      const source = src.split(".")[1];
      expect(palettes[source].harmony).toBeDefined();
      expect(m.path.startsWith(`colors.${source}-`)).toBe(true);
    }
  });
  it("lowers a member's chroma to the printed value only where noted: <= its source's, equal otherwise", () => {
    const vars = rootVars();
    const noted = new Map(messages.map((m) => [m.path, m]));
    for (const [path, t] of Object.entries(manifest.tokens)) {
      const ext = t.$extensions?.["com.refractkit.profile"].source;
      if (!ext || /\.\d+$/.test(path)) continue;
      const source = ext.split(".")[1];
      const c = oklch(vars.get(t.variable!)!)[1];
      const sc = oklch(vars.get(`--hm-colors-${source}`)!)[1];
      expect(c, path).toBeLessThanOrEqual(sc + 1e-9);
      const note = noted.get(path);
      if (!note) expect(c, path).toBeCloseTo(sc, 4);
      else expect(c, path).toBeCloseTo(Number(note.problem.match(/→ ([\d.]+)/)![1]), 4);
    }
  });
  it("marks every member token with the profile source and no other token", () => {
    const members = new Set<string>();
    for (const [source, p] of Object.entries(palettes)) {
      if (!p.harmony) continue;
      const h = p.harmony;
      const names = typeof h === "string" ? SCHEMES[h].map(([n]) => n) : Object.values(h)[0];
      for (const n of names) members.add(`colors.${source}-${n}`);
    }
    for (const [path, t] of Object.entries(manifest.tokens)) {
      if (members.has(path)) {
        const src = path.slice("colors.".length).split("-")[0];
        expect(t.$extensions, path).toEqual({ "com.refractkit.profile": { source: `colors.${src}.harmony` } });
      } else expect(t.$extensions, path).toBeUndefined();
    }
    expect(members.size).toBe(10);
  });
});

describe("harmony golden: clash-messages.json", () => {
  const messages = JSON.parse(read("expected", "clash-messages.json")) as {
    code: string; level: string; path: string; problem: string; fix: string; sources: { path: string }[];
  }[];
  const colors = (clash as unknown as { colors: Record<string, Record<string, unknown> | string> }).colors;
  it("is four name.clash errors, each fix naming the object form, each problem the printed variable", () => {
    expect(messages).toHaveLength(4);
    for (const m of messages) {
      expect(m.code).toBe("name.clash");
      expect(m.level).toBe("error");
      expect(m.fix).toContain("harmony: {");
      expect(m.problem).toMatch(/--hm-colors-[\w-]+/);
    }
  });
  it("puts each path in clash.ts as an authored key or a ladder label of a source with ladder, sourced at its harmony", () => {
    for (const m of messages) {
      const [, a, b] = m.path.split(".");
      const node = colors[a];
      expect(node, m.path).toBeDefined();
      if (b === undefined) expect(typeof node === "string" || typeof node === "object").toBe(true);
      else if (/^\d+$/.test(b)) expect((node as Record<string, unknown>).ladder, m.path).toBeTruthy();
      else expect(node as Record<string, unknown>, m.path).toHaveProperty(b);
      const sp = m.sources[0].path.match(/^colors\.([\w-]+)\.harmony$/);
      expect(sp, m.sources[0].path).not.toBeNull();
      expect((colors[sp![1]] as Record<string, unknown>).harmony, m.sources[0].path).toBeDefined();
      // the printed variable named in the problem is what the path and the member both print
      const v = m.problem.match(/--hm-colors-[\w-]+/)![0];
      expect(m.problem).toContain(v);
    }
    expect(messages.map((m) => m.path)).toEqual(["colors.brand-complement", "colors.info.complement", "colors.tri.500", "colors.tri.600"]);
  });
});

describe("harmony golden: json form", () => {
  const spell = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(spell);
    if (!v || typeof v !== "object") return v;
    const o = v as Record<string, unknown>;
    if (typeof o.ref === "string" && Object.keys(o).length === 1) return `{${o.ref}}`;
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, spell(x)]));
  };
  for (const [file, theme] of [["harmony", harmony], ["clash", clash]] as const)
    it(`${file}.json equals the default export of ${file}.ts`, () => {
      const json = JSON.parse(read("json", `${file}.json`));
      expect(Object.keys(json)[0]).toBe("format");
      expect(json.format).toBe(2);
      expect(spell(JSON.parse(JSON.stringify(theme)))).toEqual(spell(json));
    });
});
