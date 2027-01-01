// `fluid` is a scale's setting and a name a theme may use: an axis or a mode value called `fluid` (or `modes`) merges as any other name does (M2.6.T1, outside test of 3709e902).
import { describe, expect, it } from "vitest";
import { build } from "../src/build";

type R = Record<string, unknown>;
const run = async (theme: R) => {
  const r = await build(theme as never, { adapters: [] } as never);
  if (!r.model) throw new Error(r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}: ${m.problem}; ${m.fix}`).join("\n"));
  const tokens: Record<string, R> = Object.fromEntries(r.model.tokens.filter((t) => t.path.startsWith("layout.") || t.path.startsWith("colors.")).map((t) => [t.path, { value: t.value, overrides: t.overrides }]));
  return { messages: r.messages.filter((m) => m.level !== "note").map((m) => `${m.level} ${m.code} ${m.path}`), tokens };
};
const said = async (theme: R): Promise<string[]> => (await build(theme as never, { adapters: [] } as never)).messages.filter((m) => m.level !== "note").map((m) => `${m.level} ${m.code} ${m.path}`);
/** The same theme with other names: what it must merge to, the names put back. */
const renamed = async (make: (axis: string, value: string, token: string) => R, names: [string, string, string]) => {
  const plain = ["qaxis", "qvalue", "qtoken"] as const;
  const got = await run(make(...names));
  const want = JSON.parse(plain.reduce((s, p, i) => s.split(p).join(names[i]!), JSON.stringify(await run(make(...plain))))) as typeof got;
  return { got: JSON.parse(JSON.stringify(got)) as typeof got, want };
};
const NAMES: [string, string, string][] = [["width", "fluid", "gap"], ["modes", "fluid", "gap"], ["fluid", "full", "gap"], ["fluid", "fluid", "gap"], ["modes", "modes", "gap"], ["width", "modes", "gap"]];

const parent = (a: string, v: string, t: string): R => ({
  format: 2,
  modes: { [a]: ["fixed", v, "wide"], density: ["cozy", "compact"] },
  layout: { spacing: { [t]: { base: 8, modes: { [a]: { [v]: { base: 16 }, wide: { base: 20 } }, density: { compact: { base: 6, modes: { [a]: { [v]: { base: 5 }, wide: 7 } } } } } } } },
});
const child = (spacing: R) => (a: string, v: string, t: string): R => JSON.parse(JSON.stringify({ extends: parent(a, v, t), layout: { spacing } }).split("qaxis").join(a).split("qvalue").join(v).split("qtoken").join(t)) as R;

describe("a name `fluid` or `modes` merges as any other", () => {
  const cases: [string, (a: string, v: string, t: string) => R][] = [
    ["a child removes the value's entry", child({ qtoken: { modes: { qaxis: { qvalue: null } } } })],
    ["a child removes it inside another mode's entry", child({ qtoken: { modes: { qaxis: { qvalue: null }, density: { compact: { modes: { qaxis: { qvalue: null } } } } } } })],
    ["a child removes the axis", child({ qtoken: { modes: { qaxis: null } } })],
    ["a child changes the entry", child({ qtoken: { modes: { qaxis: { qvalue: { base: 18 } } } } })],
    ["a child removes what is not there", child({ qtoken: { modes: { density: { cozy: null } } } })],
    ["a child replaces the token", child({ qtoken: { $replace: true, base: 9, modes: { qaxis: { qvalue: 3 } } } })],
  ];
  for (const [what, make] of cases) for (const names of NAMES) it(`${what}: ${names.join(", ")}`, async () => {
    const { got, want } = await renamed(make, names);
    expect(got).toEqual(want);
  });
  it("the entry is gone, and nothing is said", async () => {
    const r = await run({ extends: { format: 2, modes: { width: ["fixed", "fluid", "wide"] }, layout: { spacing: { gap: { base: 8, modes: { width: { fluid: { base: 16 }, wide: { base: 20 } } } } } } }, layout: { spacing: { gap: { modes: { width: { fluid: null } } } } } });
    expect(r.messages).toEqual([]);
    expect((r.tokens["layout.spacing.gap"]!.overrides as { condition: { mode: R } }[]).map((o) => o.condition.mode)).toEqual([{ width: "wide" }]);
  });
  it("a scale's own null still stops the growth, in an entry and in a nested one, whatever the axis is called", async () => {
    const scale = (modes: R, extend = true): R => {
      const base = { format: 2, modes: { modes: ["fixed", "fluid"], density: ["cozy", "compact"] }, layout: { spacing: { base: 4, scale: { md: 4 }, fluid: { from: 400, to: 800, base: 5 } } } };
      return extend ? { extends: base, layout: { spacing: { modes } } } : { ...base, layout: { spacing: { ...base.layout.spacing, modes } } };
    };
    for (const modes of [{ modes: { fluid: { fluid: null } } }, { density: { compact: { fluid: null } } }, { density: { compact: { modes: { modes: { fluid: { fluid: null } } } } } }]) {
      const a = await run(scale(modes)), b = await run(scale(modes, false));
      expect(a.messages).toEqual([]);
      expect(a).toEqual(b);
      expect(JSON.stringify(a.tokens)).not.toBe(JSON.stringify((await run(scale({ density: { compact: { base: 4 } } }))).tokens));
      expect((a.tokens["layout.spacing.md"]!.overrides as unknown[]).length).toBeGreaterThan(0);
    }
  });
  it("a colour's child token called fluid is removed in a mode entry as any other, and a fluid it only shares the name with is not stripped", async () => {
    const theme = (c: string, own: R, entry: unknown = { base: "#444444" }): R => ({
      extends: { format: 2, modes: { width: ["fixed", "wide"] }, colors: { grp: { base: "#111111", [c]: "#222222", modes: { width: { wide: { base: "#333333", ...(entry !== undefined && { [c]: entry }) } } } } } },
      colors: { grp: own },
    });
    const both = async (own: (c: string) => R, entry?: unknown): Promise<string[]> => {
      const [a, b] = [await said(theme("fluid", own("fluid"), entry)), await said(theme("hover", own("hover"), entry))];
      expect(a).toEqual(JSON.parse(JSON.stringify(b).split("hover").join("fluid")));
      return a;
    };
    expect(await both((c) => ({ modes: { width: { wide: { [c]: null } } } }))).toEqual([]);
    expect(await both((c) => ({ modes: { width: { wide: { [c]: null } } } }), "#555555")).toEqual([]);
    expect(await both((c) => ({ [c]: null }))).toEqual([expect.stringContaining("build.token-mode-adds")]);
    expect(await both((c) => ({ $replace: true, base: "#666666", [c]: { base: "#777777" }, modes: { width: { wide: { base: "#888888", [c]: null } } } }))).toEqual([]);
  });
  it("an axis value called fluid is removed from a component called modes", async () => {
    const theme = (name: string): R => ({ extends: { format: 2, components: { [name]: { css: { color: "red" }, axes: { size: { fluid: { css: { color: "blue" } }, lg: { css: { color: "green" } } } } } } }, components: { [name]: { axes: { size: { fluid: null } } } } });
    for (const name of ["card", "modes", "fluid"]) expect(await said(theme(name)), name).toEqual([]);
  });
  it("a brand written in a child theme stops the growth as one written in the theme does", async () => {
    const base = { format: 2, modes: { density: ["cozy", "compact"] }, layout: { spacing: { base: 4, scale: { md: 4 }, fluid: { from: 400, to: 800, base: 5 } } } };
    for (const spacing of [{ base: 5, fluid: null }, { fluid: null }, { modes: { density: { compact: { fluid: null } } } }]) for (const had of [undefined, { layout: { spacing: { base: 6 } } }]) {
      const inChild = { extends: { ...base, ...(had && { brands: { modes: had } }) }, brands: { modes: { layout: { spacing } } } };
      const inOne = { ...base, brands: { modes: { layout: { spacing: { ...had?.layout.spacing, ...spacing } } } } };
      const [a, b] = [await build(inChild as never, { adapters: [] } as never), await build(inOne as never, { adapters: [] } as never)];
      expect(a.messages.filter((m) => m.level !== "note")).toEqual([]);
      const cells = (r: typeof a): unknown => r.model!.tokens.map((t) => [t.path, t.value, t.overrides.map((o) => [o.condition, o.value])]);
      expect(cells(a)).toEqual(cells(b));
      const grows = await build({ ...base, brands: { modes: { layout: { spacing: { ...had?.layout.spacing, ...spacing, fluid: { from: 400, to: 800, base: 9 }, modes: undefined } } } } } as never, { adapters: [] } as never);
      expect(cells(grows)).not.toEqual(cells(a));
    }
  });
});

describe("a child theme that stops a scale's growth, and its parent's brands", () => {
  const full = { from: 400, to: 800, base: 8 };
  const parent = (brand: R, slot: R = { fluid: { from: 400, to: 800, base: 6 } }, top: R = {}): R => ({ format: 2, modes: { density: ["cozy", "compact"] }, ...top, layout: { spacing: { base: 4, scale: { md: 4 }, ...slot } }, brands: { b: { layout: { spacing: brand } } } });
  const off = { layout: { spacing: { fluid: null } } };
  const inBrand = (spacing: unknown): R => ({ brands: { b: { layout: { spacing } } } });
  const grown = async (theme: R) => {
    const r = await build(theme as never, { adapters: [] } as never);
    const t = r.model?.tokens.find((x) => x.path === "layout.spacing.md");
    return { messages: r.messages.filter((m) => m.level !== "note").map((m) => `${m.level} ${m.code} ${m.path}`), theme: t?.value.kind === "fluid", brand: (t?.overrides ?? []).some((o) => o.value.kind === "fluid") };
  };
  const plain = { messages: [], theme: false, brand: false };

  it("stops it in the brand too, its range its own or the theme's, with breakpoints or none, and in the brand's mode entry", async () => {
    for (const top of [{}, { breakpoints: { sm: 400, xl: 1200 } }])
      for (const brand of [{ fluid: full }, { fluid: { base: 8 } }, { base: 5, fluid: full }, { fluid: full, modes: { density: { compact: { fluid: { base: 9 } } } } }, { modes: { density: { compact: { fluid: { base: 9 } } } } }])
        expect(await grown({ extends: parent(brand, undefined, top), ...off }), JSON.stringify([top, brand])).toEqual(plain);
  });
  it("keeps the growth the child writes in the brand, and a brand that keeps its base keeps it", async () => {
    expect(await grown({ extends: parent({ fluid: full }), ...off, ...inBrand({ fluid: { base: 9 } }) })).toEqual({ messages: [], theme: false, brand: true });
    expect(await grown({ extends: parent({ fluid: full }), ...inBrand({ base: 5 }) })).toEqual({ messages: [], theme: true, brand: true });
  });
  it("a null in the child's brand is quiet where the parent's brand grew, and still warns where nothing did", async () => {
    expect(await grown({ extends: parent({ fluid: full }), ...off, ...inBrand({ fluid: null }) })).toEqual(plain);
    expect(await grown({ extends: parent({ fluid: full }, {}), ...inBrand({ fluid: null }) })).toEqual(plain);
    expect((await grown({ extends: parent({ base: 5 }, {}), ...inBrand({ fluid: null }) })).messages).toEqual(["warning merge.null-missing brands.b.layout.spacing.fluid"]);
    const r = await grown({ extends: parent({ fluid: full }), ...inBrand({ fluid: null }) });
    expect(r).toEqual({ messages: [], theme: true, brand: false });
  });
  it("leaves a brand's growth where the parent's scale itself does not grow: the null has nothing to stop, and says so", async () => {
    expect(await grown({ extends: parent({ fluid: full }, {}), ...off })).toEqual({ messages: ["warning merge.null-missing layout.spacing.fluid"], theme: false, brand: true });
  });
  it("goes by the brand and the scale: every brand stops, another scale goes on, and a brand may be called fluid", async () => {
    const size = { sizes: { base: 4, scale: { md: 4 }, fluid: full } };
    const two: R = { ...parent({ fluid: full }), brands: { b: { layout: { spacing: { fluid: full }, ...size } }, fluid: { layout: { spacing: { fluid: { base: 9 } } } } } };
    (two["layout"] as R)["sizes"] = size.sizes;
    const r = await build({ extends: two, ...off } as never, { adapters: [] } as never);
    expect(r.messages.filter((m) => m.level !== "note")).toEqual([]);
    const fluidIn = (path: string) => { const t = r.model!.tokens.find((x) => x.path === path)!; return [t.value.kind === "fluid", (t.overrides ?? []).filter((o) => o.value.kind === "fluid").length]; };
    expect(fluidIn("layout.spacing.md")).toEqual([false, 0]);
    expect(fluidIn("layout.sizes.md")[0]).toBe(true);
  });
  it("through three levels: a grandchild stops it, and after a child stopped it a grandchild's brand names its own range", async () => {
    expect(await grown({ extends: { extends: parent({ fluid: full }) }, ...off })).toEqual(plain);
    const mid = { extends: parent({ fluid: full }), ...off };
    expect(await grown({ extends: mid, ...inBrand({ fluid: full }) })).toEqual({ messages: [], theme: false, brand: true });
    expect((await grown({ extends: mid, ...inBrand({ fluid: { base: 9 } }) })).messages).toEqual(["error build.generator-invalid brands.b.layout.spacing.fluid"]);
  });
  it("leaves a colour token called fluid in a brand alone: its error stays", async () => {
    const r = await build({ extends: { format: 2, colors: { grp: { base: "#111111", fluid: { base: "#222222", soft: "#333333" } } }, brands: { b: { colors: { grp: { fluid: { base: "#444444" } } } } } }, colors: { grp: { fluid: null } } } as never, { adapters: [] } as never);
    expect(r.messages.filter((m) => m.level !== "note").map((m) => `${m.level} ${m.code} ${m.path}`)).toEqual(["error merge.scoped-structure brands.b.colors.grp.fluid"]);
  });
});
