// Step 126 (M1.T4.S6): live seeds, the core's part (ADR 0003 decision 4, ADR 0002 decision 5): `contrast` over a live tree, a live seed's table on a user-flipped mode, a brand setting a live seed, and the live trees in the build summary.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { BuildResult } from "../src/build";
import type { RefractConfig } from "../src/config";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const run = (theme: R): Promise<BuildResult> => build({ format: 2, ...theme } as never, NONE);
const errors = (r: BuildResult) => r.messages.filter((m) => m.level === "error");
const soft = (from: string) => ({ ref: from, modifiers: [{ alpha: 0.5 }] });

describe("a live tree has no contrast pick (ADR 0008)", () => {
  it("contrast over a live seed's alias is value.function-live, naming both ways out", async () => {
    const r = await run({ colors: { brand: { base: "#336699", live: true }, alias: { ref: "colors.brand" }, on: { ref: "colors.alias", modifiers: [{ contrast: ["#ffffff", "#000000"] }] } } });
    const e = errors(r);
    expect(e.map((m) => [m.code, m.path])).toEqual([["value.function-live", "colors.on.modifiers[0].contrast"]]);
    expect(e[0]!.fix).toBe("drop `live` from the seed, or write the pick as a literal or a ref() to a fixed colour");
  });
});

describe("a live seed may not have a table on a user-flipped mode (ADR 0003 decision 4)", () => {
  const modes = { theme: ["light", "dark"], size: ["sm", "lg"], tone: { values: ["warm", "cool"], flip: false } };
  const code = (r: BuildResult) => errors(r).map((m) => [m.code, m.path]);
  it("a colour seed with a table on the theme mode, or on any other user-flipped mode: one error naming the mode and the way out", async () => {
    const r = await run({ modes, colors: { brand: { base: "#0a5", live: true, modes: { theme: { dark: "#05a" } } }, accent: { base: "#0a5", live: true, modes: { size: { lg: "#fa0" } } } } });
    expect(code(r)).toEqual([["value.live-table", "colors.brand.modes.theme"], ["value.live-table", "colors.accent.modes.size"]]);
    const m = errors(r)[0]!;
    expect(m.problem).toContain('the mode "theme"');
    expect(m.problem).toContain("re-declared in every block of that mode");
    expect(m.problem).toContain("isn't covered by the flip-time bar");
    expect(m.fix).toContain("set the seed per brand instead");
    expect(r.model).toBeUndefined();
  });
  it("a live scale (Q360) the same", async () => {
    const r = await run({ modes, layout: { spacing: { base: 4, live: true, scale: { sm: 2 }, modes: { size: { lg: 8 } } } } });
    expect(code(r)).toEqual([["value.live-table", "layout.spacing.modes.size"]]);
    expect(errors(r)[0]!.problem).toContain('the mode "size"');
  });
  it("a table on two user-flipped modes: one error at the first, the plural text naming both", async () => {
    const r = await run({ modes, colors: { brand: { base: "#0a5", live: true, modes: { theme: { dark: { base: "#05a", modes: { size: { lg: "#fa0" } } } } } } } });
    expect(code(r)).toEqual([["value.live-table", "colors.brand.modes.theme"]]);
    const m = errors(r)[0]!;
    expect(m.problem).toContain('on the modes "theme", "size"');
    expect(m.fix).toContain("drop its table on those modes");
  });
  it("a { var } or { external } source with a table on a user-flipped mode builds (core owns no seed there)", async () => {
    const r = await run({ external: { prefix: "host" }, modes, colors: { ink: { base: { var: "--host-ink" }, modes: { theme: { dark: "#ffffff" } } }, page: { base: { external: "colors.surface" }, modes: { size: { lg: "#eeeeee" } } } } });
    expect(errors(r)).toEqual([]);
  });
  it("a mode marked flip: false is allowed, and so is a live seed with no table", async () => {
    const r = await run({ modes, colors: { brand: { base: "#0a5", live: true, modes: { tone: { cool: "#05a" } } }, plain: { base: "#111111", live: true } } });
    expect(errors(r)).toEqual([]);
  });
  it("a table on a seed that is not live is untouched", async () => {
    expect(errors(await run({ modes, colors: { brand: { base: "#0a5", modes: { theme: { dark: "#05a" } } } } }))).toEqual([]);
  });
  // the brand block printing the seed's variable (so the tree stays live under the brand) is open for step 127; this test asserts the theme's model only
  it("a brand may set a live seed: no error, and the seed is live in the theme's model", async () => {
    const r = await run({ colors: { brand: { base: "#0a5", live: true }, soft: soft("colors.brand") }, brands: { sun: { colors: { brand: "#fa0" } } } });
    expect(errors(r)).toEqual([]);
    expect(r.model!.tokens.find((t) => t.path === "colors.brand")!.live).toBe(true);
  });
  it("a brand with a table on a user-flipped mode for a live seed is the same error, under the brand", async () => {
    const r = await run({ modes, colors: { brand: { base: "#0a5", live: true } }, brands: { sun: { colors: { brand: { base: "#fa0", modes: { size: { lg: "#f00" } } } } } } });
    expect(code(r)).toEqual([["value.live-table", "brands.sun.colors.brand.modes.size"]]);
  });
});

describe("`live` marks a seed with a literal value (Q798)", () => {
  it("live on a token that reads another is value.live-not-literal at the token, with the way out", async () => {
    const r = await run({ colors: { brand: "#0a5", alias: { base: { ref: "colors.brand" }, live: true } } });
    expect(errors(r).map((m) => [m.code, m.path])).toEqual([["value.live-not-literal", "colors.alias"]]);
    expect(errors(r)[0]!.fix).toBe("put live on the seed it reads");
  });
  it("live on a base that is a literal stays fine", async () => {
    expect(errors(await run({ colors: { brand: { base: "#0a5", live: true } } }))).toEqual([]);
  });
});

describe("an { external } path needs the parent's prefix (Q796)", () => {
  const found = (r: BuildResult) => errors(r).map((m) => [m.code, m.path]);
  it("a path-form external with no external.prefix is value.external-no-prefix at the token, also inside a join", async () => {
    const r = await run({ colors: { page: { external: "colors.surface" }, mixed: { join: ["color-mix(in oklch, ", { external: "colors.surface" }, " 50%, #fff)"] } } });
    expect(found(r)).toEqual([["value.external-no-prefix", "colors.page"], ["value.external-no-prefix", "colors.mixed"]]);
    expect(errors(r)[0]!.fix).toBe('set `external: { prefix }`, or write the variable as `{ var: "--…" }`');
  });
  it("a prefix in the theme builds; the prefix is in the model's context", async () => {
    const r = await run({ external: { prefix: "host" }, colors: { page: { external: "colors.surface" } } });
    expect(errors(r)).toEqual([]);
    expect(r.model!.context.external).toEqual({ prefix: "host" });
  });
});

describe("the build summary lists the live trees (Q529 style)", () => {
  it("one entry per live seed: its path and the size of its closure over aliases and derivations", async () => {
    const r = await run({
      colors: { brand: { base: "#336699", live: true, ladder: true }, alias: { ref: "colors.brand" }, veil: soft("colors.alias"), veiler: soft("colors.veil"), other: soft("colors.plain"), plain: "#111111" },
      layout: { spacing: { base: 4, live: true, scale: { sm: 2, md: 4 } }, sizes: { gap: { ref: "layout.spacing", modifiers: [{ multiply: 2 }] } } },
    });
    expect(errors(r)).toEqual([]);
    // brand: itself + 11 ladder steps + alias + veil + veiler = 15; spacing: itself + sm + md + gap = 4
    expect(r.summary!.live).toEqual([{ seed: "colors.brand", tokens: 15 }, { seed: "layout.spacing", tokens: 4 }]);
  });
  it("an { external } and a { var } source are trees too; a build with none has an empty list", async () => {
    const r = await run({ external: { prefix: "host" }, colors: { page: { external: "colors.surface" }, veil: soft("colors.page"), flat: { var: "--host-ink", fallback: "#111111" }, tinted: soft("colors.flat") } });
    expect(r.summary!.live).toEqual([{ seed: "colors.page", tokens: 2 }, { seed: "colors.flat", tokens: 2 }]);
    expect((await run({ colors: { ink: "#111111", soft: soft("colors.ink") } })).summary!.live).toEqual([]);
  });
  it("sources are found at any depth: a { var } in a join part and in a mode override, and a colour join of color-mix() text", async () => {
    const r = await run({
      modes: { tone: { values: ["warm", "cool"], flip: false } },
      colors: {
        part: { join: ["color-mix(in oklch, ", { var: "--host-ink" }, " 50%, #fff)"] },
        over: { base: "#111111", modes: { tone: { cool: { var: "--host-cool" } } } },
        veil: soft("colors.over"),
        mixed: { join: ["color-mix(in oklch, #fff 50%, #000)"] },
        tint: soft("colors.mixed"),
      },
    });
    expect(errors(r)).toEqual([]);
    expect(r.summary!.live).toEqual([{ seed: "colors.part", tokens: 1 }, { seed: "colors.over", tokens: 2 }, { seed: "colors.mixed", tokens: 2 }]);
  });
  it("a token reading members of two trees is counted in both", async () => {
    const r = await run({ colors: { a: { base: "#0a5", live: true }, b: { base: "#a50", live: true }, both: { join: ["color-mix(in oklch, ", { ref: "colors.a" }, " 50%, ", { ref: "colors.b" }, ")"] } } });
    expect(r.summary!.live).toEqual([{ seed: "colors.a", tokens: 2 }, { seed: "colors.b", tokens: 2 }, { seed: "colors.both", tokens: 1 }]);
  });
  it("a live seed inside a color-mix() join puts the join in the seed's tree", async () => {
    const r = await run({ colors: { fill: "#111111", brand: { base: "#0a5", live: true }, mixed: { join: ["color-mix(in oklch, ", { ref: "colors.brand" }, " 50%, ", { ref: "colors.fill" }, ")"] } } });
    expect(r.summary!.live.find((t) => t.seed === "colors.brand")).toEqual({ seed: "colors.brand", tokens: 2 });
  });
});
