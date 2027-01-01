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
