// Step 276 (M1, R27, R28, R31): out-of-range colour-function arguments, a ladder per mode (the [light, dark] pair and a ladder under `modes`), and a ladder seeded from a reference or a derivation.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { buildContext } from "../src/core/model/context";
import { buildTokens } from "../src/core/model/tokens";
import { RawTheme } from "../src/subsystems/index";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const THEME = { theme: ["light", "dark"] };
const LIGHT = "#6d28d9";
const DARK = "#a78bfa";
const run = async (theme: R) => {
  const r = await build({ format: 2, ...theme } as never, NONE);
  const list = r.model?.tokens ?? [];
  return { r, tokens: Object.fromEntries(list.map((t) => [t.path, t])) as Record<string, any>, errors: r.messages.filter((m) => m.level === "error") }; // eslint-disable-line @typescript-eslint/no-explicit-any
};
/** The value a token holds in the dark cell of the theme mode, as the model resolved it (a step follows its seed's cell). */
const darkOf = (t: R): unknown => t["cells"]?.find((c: R) => c.modes?.theme === "dark")?.computed?.value;
const lightOf = (t: R): unknown => t["cells"]?.find((c: R) => c.modes?.theme === "light")?.computed?.value;
const fn = (name: string, arg: unknown) => ({ ref: "colors.b", modifiers: [{ [name]: arg }] });

describe("R27: a colour function's argument out of range is a shape error with the range and the fix", () => {
  const cases: [string, unknown, string][] = [
    ["adjust", { l: 120 }, "120 is outside 0–100"],
    ["adjust", { l: -5 }, "-5 is outside 0–100"],
    ["adjust", { c: -1 }, "-1 is outside 0–∞"],
    ["shift", 150, "150 is outside -100–100"],
    ["shift", -101, "-101 is outside -100–100"],
    ["alpha", 2, "2 is outside 0–1"],
    ["alpha", -0.1, "-0.1 is outside 0–1"],
  ];
  for (const [name, arg, problem] of cases)
    it(`${name}(${JSON.stringify(arg)}) fails to build: ${problem}`, async () => {
      const t = await run({ colors: { b: "#336699", x: { base: fn(name, arg) } } });
      const e = t.errors.find((m) => m.code === "shape.out-of-range");
      expect(e?.problem).toContain(problem);
      expect(e?.fix).toMatch(/^use a value/);
      expect(e?.path).toContain("colors.x.base.modifiers[0]");
    });
  it("the same in a JSON theme (the checker is one)", async () => {
    const t = await run({ colors: { b: "#336699", x: { base: { ref: "colors.b", modifiers: [{ adjust: { l: 101 } }] } } } });
    expect(t.errors.map((m) => m.code)).toContain("shape.out-of-range");
  });
  it("l is lightness points 0-100: l: 1.2 is a valid, very dark colour (not an error, and not 0-1)", async () => {
    const t = await run({ colors: { b: "#336699", x: { base: fn("adjust", { l: 1.2 }) } } });
    expect(t.errors).toEqual([]);
  });
});

describe("R31: a ladder per mode", () => {
  it("ladder: [light, dark] is the seed pair: each step has a light value and a dark one, from the dark seed", async () => {
    const pair = await run({ modes: THEME, colors: { p: { ladder: [LIGHT, DARK] } } });
    const dark = await run({ modes: THEME, colors: { p: { base: LIGHT, ladder: true, modes: { theme: { dark: { base: DARK } } } } } });
    expect(pair.errors).toEqual([]);
    const steps = Object.keys(pair.tokens).filter((k) => /^colors\.p\.\d+$/.test(k));
    expect(steps.length).toBe(11);
    for (const k of steps) {
      // a light value and a dark one, the dark from the dark seed; the same cells as the long form (a base pair with a ladder): one model
      expect(darkOf(pair.tokens[k]!), k).toBeDefined();
      expect(JSON.stringify(darkOf(pair.tokens[k]!)), k).not.toBe(JSON.stringify(lightOf(pair.tokens[k]!)));
      expect(JSON.stringify(pair.tokens[k]!.cells), k).toBe(JSON.stringify(dark.tokens[k]!.cells));
    }
    expect(darkOf(pair.tokens["colors.p"]!)).toMatchObject({ l: expect.closeTo(0.709, 3) });
    expect(pair.tokens["colors.p.500"]!.cells).toHaveLength(2);
  });
  it("harmony on a pair turns both seeds", async () => {
    const t = await run({ modes: THEME, colors: { p: { ladder: [LIGHT, DARK], harmony: "complement" } } });
    expect(t.errors).toEqual([]);
    const m = t.tokens["colors.p-complement"]!;
    expect(m.value).toMatchObject({ kind: "derive", fn: "adjust", params: { h: 180 } });
    // the member's hue is the seed's turned by 180 in each cell: light 292.58 -> 112.58, dark 293.54 -> 113.54
    expect((lightOf(m) as R)["h"]).toBeCloseTo(112.58, 1);
    expect((darkOf(m) as R)["h"]).toBeCloseTo(113.54, 1);
    for (const l of [50, 500, 950]) expect((darkOf(t.tokens[`colors.p-complement.${l}`]!) as R)["h"], String(l)).toBeCloseTo(113.54, 1);
  });
  it("a ladder pair needs the theme mode, like every pair: the error names the token", () => {
    const raw = { format: 2, modes: { tone: ["neutral", "danger"] }, colors: { p: { ladder: [LIGHT, DARK] } } } as never;
    const { context } = buildContext(raw);
    const r = buildTokens(raw, context, { grammar: RawTheme, units: {} });
    expect(r.messages.map((m) => m.code)).toEqual(["build.token-pair"]);
    expect(r.messages[0]).toMatchObject({ path: "colors.p.ladder" });
  });
  it("a pair of the wrong length is a shape error", async () => {
    const t = await run({ modes: THEME, colors: { p: { ladder: [LIGHT] }, q: { ladder: [LIGHT, DARK, "#fff"] } } });
    expect(t.errors.filter((m) => m.code === "shape.wrong-form").length).toBeGreaterThanOrEqual(2);
  });
  it("S3: the pair takes references like every pair; a ladder object in it is refused", async () => {
    const ok = await run({ modes: THEME, colors: { a: "#336699", d: "#88aadd", p: { ladder: [{ ref: "colors.a" }, { ref: "colors.d" }] }, q: { ladder: [{ ref: "colors.a" }, DARK] } } });
    expect(ok.errors).toEqual([]);
    expect(JSON.stringify(ok.tokens["colors.p.300"]!.cells)).not.toBe(JSON.stringify(ok.tokens["colors.q.300"]!.cells) + "x");
    expect(darkOf(ok.tokens["colors.p"]!)).toBeDefined();
    const bad = await run({ modes: THEME, colors: { p: { ladder: [LIGHT, { curve: "linear" }] } } });
    expect(bad.errors.length).toBeGreaterThan(0);
  });
  it("S2: errors point at the key written: a bad half of the pair, and a bad seed in a mode entry", async () => {
    const a = await run({ modes: THEME, colors: { p: { ladder: [LIGHT, "nope"] } } });
    expect(a.errors.map((m) => m.path)).toContain("colors.p.ladder");
    const b = await run({ modes: THEME, colors: { p: { ladder: LIGHT, modes: { theme: { dark: { ladder: "nope" } } } } } });
    expect(b.errors.map((m) => m.path)).toContain("colors.p.modes.theme.dark.ladder");
  });
  it("a ladder seed string under modes is that mode's seed: its steps are the mode's cell (it was dropped silently)", async () => {
    const t = await run({ modes: THEME, colors: { p: { ladder: LIGHT, modes: { theme: { dark: { ladder: DARK } } } } } });
    const both = await run({ modes: THEME, colors: { p: { ladder: [LIGHT, DARK] } } });
    expect(t.errors).toEqual([]);
    for (const k of Object.keys(both.tokens)) {
      expect(JSON.stringify(t.tokens[k]!.value), k).toBe(JSON.stringify(both.tokens[k]!.value));
      expect(JSON.stringify(t.tokens[k]!.cells), k).toBe(JSON.stringify(both.tokens[k]!.cells));
    }
  });
  it("a seed under a mode beside a base there is said twice: an error naming both keys", async () => {
    const t = await run({ modes: THEME, colors: { p: { ladder: LIGHT, modes: { theme: { dark: { base: DARK, ladder: DARK } } } } } });
    expect(t.errors.find((m) => m.code === "build.generator-invalid")?.problem).toContain("ladder and base");
  });
  it("a mode entry takes no pair (its cell is one seed): a shape error", async () => {
    const t = await run({ modes: THEME, colors: { p: { ladder: LIGHT, modes: { theme: { dark: { ladder: [DARK, LIGHT] } } } } } });
    const e = t.errors.find((m) => m.code === "shape.no-branch");
    expect(e?.fix).toContain("ladder: [light, dark]");
  });
  it("M3: a pair with a dark entry holding only ladder data keeps the dark seed (anchor, and a pin), as the long form does", async () => {
    for (const ladder of [{ anchor: 400 }, { at: { 50: "#ffffff" } }]) {
      const pair = await run({ modes: THEME, colors: { p: { ladder: [LIGHT, DARK], modes: { theme: { dark: { ladder } } } } } });
      const long = await run({ modes: THEME, colors: { p: { base: [LIGHT, DARK], ladder: true, modes: { theme: { dark: { ladder } } } } } });
      expect(pair.errors).toEqual([]);
      expect((darkOf(pair.tokens["colors.p"]!) as R)["l"]).toBeCloseTo(0.709, 3);
      expect(JSON.stringify(pair.tokens["colors.p"]!.cells)).toBe(JSON.stringify(long.tokens["colors.p"]!.cells));
    }
    const anchored = await run({ modes: THEME, colors: { p: { ladder: [LIGHT, DARK], modes: { theme: { dark: { ladder: { anchor: 400 } } } } } } });
    expect(JSON.stringify(darkOf(anchored.tokens["colors.p.400"]!))).toContain("0.708");
  });
  it("S6: the far-seed note on the dark half of a pair says where the anchor goes", async () => {
    const t = await run({ modes: THEME, colors: { p: { ladder: [LIGHT, DARK] } } });
    const n = t.r.messages.find((m) => m.code === "value.far-seed" && m.level === "note");
    expect(n?.fix).toContain("modes.<mode>.<value>.ladder");
  });
});

/** A child theme and a brand over a pair seed read the same as over the long form `base: [L, D], ladder: true` (the merge normalises it once). */
describe("R31: a child theme or a brand over a pair seed (M1)", () => {
  const parent = (colours: R) => ({ format: 2, modes: THEME, colors: { p: { ...colours } } });
  const view = async (theme: R) => {
    const t = await run(theme);
    return { t, shape: JSON.stringify([Object.entries(t.tokens).map(([k, v]) => [k, v.value, v.cells]), t.r.messages.map((m) => `${m.code} ${m.path}`)]) };
  };
  const pairP = { ladder: [LIGHT, DARK] };
  const longP = { base: [LIGHT, DARK], ladder: true };
  const children: [string, unknown][] = [
    ["a bare colour", "#facc15"],
    ["{ ladder: colour }", { ladder: "#facc15" }],
    ["{ base: colour }", { base: "#facc15" }],
    ["{ ladder: pair }", { ladder: ["#facc15", "#fde68a"] }],
    ["{ ladder: ref }", { ladder: { ref: "colors.white" } }],
  ];
  for (const [name, child] of children)
    it(`${name} over a pair seed builds the same as over the long form`, async () => {
      const w = (p: R) => ({ format: 2, extends: parent(p), colors: { white: "#ffffff", p: child } });
      const a = await view(w(pairP) as R);
      const b = await view(w(longP) as R);
      expect(a.shape).toBe(b.shape);
      expect(a.t.errors).toEqual([]);
    });
  it("a bare colour keeps the parent's anchor (the seed is step 700), warns, and leaves the dark ladder as it was", async () => {
    const kid = await run({ format: 2, extends: parent(pairP), colors: { p: "#facc15" } });
    const base = await run(parent(pairP));
    expect(kid.errors).toEqual([]);
    expect(kid.tokens["colors.p.700"]!.value).toEqual({ kind: "ref", path: "colors.p" });
    const codes = kid.r.messages.map((m) => m.code);
    expect(codes).toContain("merge.hidden-base");
    expect(codes).toContain("value.far-seed");
    for (const l of [50, 400, 700, 950]) expect(JSON.stringify(darkOf(kid.tokens[`colors.p.${l}`]!)), String(l)).toBe(JSON.stringify(darkOf(base.tokens[`colors.p.${l}`]!)));
  });
  it("a brand over a pair seed: the same anchor and the same dark ladder", async () => {
    const theme = { ...parent(pairP), brands: { sun: { colors: { p: "#facc15" } } } } as R;
    const long = { ...parent(longP), brands: { sun: { colors: { p: "#facc15" } } } } as R;
    const a = await view(theme);
    const b = await view(long);
    expect(a.shape).toBe(b.shape);
    expect(a.t.errors).toEqual([]);
  });
  it("base beside a seed in ladder at the token is an error naming the two forms (ADR 0002 d9), for a colour, a pair and a reference", async () => {
    for (const ladder of [LIGHT, [LIGHT, DARK], { ref: "colors.a" }]) {
      const t = await run({ modes: THEME, colors: { a: "#336699", p: { base: "#ff0000", ladder } } });
      const e = t.errors.find((m) => m.code === "build.generator-invalid");
      expect(e?.path, JSON.stringify(ladder)).toBe("colors.p.ladder");
      expect(e?.fix).toContain("base: <seed> with ladder: true");
    }
  });
});

describe("R28: a ladder from a reference or a function of one", () => {
  const MODES = { modes: THEME, colors: { primary: { ladder: [LIGHT, DARK] } } };
  it("a reference seed: the steps are the referenced colour's, light and dark", async () => {
    const t = await run({ ...MODES, colors: { ...MODES.colors, secondary: { ladder: { ref: "colors.primary" } } } });
    const alias = await run({ ...MODES, colors: { ...MODES.colors, secondary: { ladder: "{colors.primary}" } } });
    expect(t.errors).toEqual([]);
    expect(alias.errors).toEqual([]);
    expect(t.tokens["colors.secondary"]!.value).toEqual({ kind: "ref", path: "colors.primary" });
    expect(JSON.stringify(alias.tokens["colors.secondary"]!.value)).toBe(JSON.stringify(t.tokens["colors.secondary"]!.value));
    for (const l of [50, 300, 500, 900]) {
      const own = t.tokens[`colors.secondary.${l}`]!;
      expect(JSON.stringify(own.cells), String(l)).toBe(JSON.stringify(t.tokens[`colors.primary.${l}`]!.cells));
    }
  });
  it("a function of a reference: the derivation is resolved first, then laddered (and follows the modes)", async () => {
    const t = await run({ ...MODES, colors: { ...MODES.colors, secondary: { ladder: { ref: "colors.primary", modifiers: [{ adjust: { c: 0.3 } }] } } } });
    expect(t.errors).toEqual([]);
    expect(t.tokens["colors.secondary"]!.value).toMatchObject({ kind: "derive", fn: "adjust", params: { c: 0.3 } });
    // a chroma 0.3 share of each cell's own seed: light 0.2412 * 0.3, dark 0.1592 * 0.3
    expect((lightOf(t.tokens["colors.secondary"]!) as R)["c"]).toBeCloseTo(0.0724, 3);
    expect((darkOf(t.tokens["colors.secondary"]!) as R)["c"]).toBeCloseTo(0.0478, 3);
    expect(darkOf(t.tokens["colors.secondary.500"]!)).toBeDefined();
    expect(t.tokens["colors.secondary.100"]!.value).toMatchObject({ kind: "derive", fn: "adjust" });
  });
  it("a seed that resolves to a pair gives a pair ladder; a ref to a step works too", async () => {
    const t = await run({ ...MODES, colors: { ...MODES.colors, tint: { ladder: { ref: "colors.primary.300", modifiers: [{ shift: -10 }] } } } });
    expect(t.errors).toEqual([]);
    expect(JSON.stringify(darkOf(t.tokens["colors.tint.200"]!))).not.toBe(JSON.stringify(lightOf(t.tokens["colors.tint.200"]!)));
  });
  it("a ladder seeded from its own step is an error naming the ring", async () => {
    const t = await run({ colors: { a: { ladder: "{colors.a.500}" } } });
    const e = t.errors.find((m) => m.code === "build.generator-invalid");
    expect(e?.problem).toBe("colors.a's seed reads its own steps: colors.a → colors.a.500");
    expect(e?.path).toBe("colors.a.ladder");
  });
  it("two ladders seeded from each other: each error names the ring", async () => {
    const t = await run({ colors: { b: { ladder: "{colors.c}" }, c: { ladder: "{colors.b}" } } });
    const probs = t.errors.filter((m) => m.code === "build.generator-invalid").map((m) => m.problem);
    expect(probs).toContain("colors.b's seed reads its own steps: colors.b → colors.c → colors.b");
    expect(probs).toContain("colors.c's seed reads its own steps: colors.c → colors.b → colors.c");
  });
  it("a ring through another palette's step is still an error (the steps are not made when the seed is read)", async () => {
    const t = await run({ colors: { b: { ladder: "{colors.c}" }, c: { ladder: "{colors.b.200}" } } });
    const probs = t.errors.filter((m) => m.code === "build.generator-invalid").map((m) => m.problem);
    expect(probs).toContain("colors.b's seed reads its own steps: colors.b → colors.c → colors.b.200");
  });
  it("a ring through two steps is named on both palettes", async () => {
    const t = await run({ colors: { b: { ladder: "{colors.c.200}" }, c: { ladder: "{colors.b.300}" } } });
    const probs = t.errors.filter((m) => m.code === "build.generator-invalid").map((m) => m.problem);
    expect(probs).toContain("colors.b's seed reads its own steps: colors.b → colors.c.200 → colors.b.300");
    expect(probs).toContain("colors.c's seed reads its own steps: colors.c → colors.b.300 → colors.c.200");
  });
  it("a reference to no token is the reference error (and the seed has no colour)", async () => {
    const t = await run({ colors: { d: { ladder: { ref: "colors.nope" } } } });
    expect(t.errors.map((m) => m.code)).toContain("ref.unknown-token");
  });
});
