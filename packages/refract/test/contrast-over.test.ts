// Step 191 (Q1056): `contrast` over several backgrounds. `over` lists more backgrounds the pick is judged on; the candidate whose worst score is best wins. The TS builder takes a list of
// sources (the first is the source, the rest are written as `over`); the model keeps the backgrounds after the candidates (`params.over` their count), so the reads graph orders them.
import { describe, expect, it } from "vitest";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter";
import type { ThemeModel } from "../src/adapter";
import { build } from "../src/build";
import { contrast, ref } from "../src/index";
import { rgbOf, wcagRatio } from "../src/core/colour/contrast";
import type { ColourValue } from "../src/core/colour/convert";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (theme: R) => {
  const models: ThemeModel[] = [];
  const adapter = defineAdapter({ name: "probe", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" }, print: (m) => (models.push(m), []) });
  const r = await build({ format: 2, ...theme } as never, { prefix: "df", adapters: [{ use: adapter }] } as never);
  const model = models[0];
  const tok = (p: string) => model?.tokens.find((t) => t.path === p) as R | undefined;
  /** The computed colour of a token at the defaults. */
  const colour = (p: string): ColourValue => tok(p)!["computed"].value as ColourValue;
  return { r, tok, colour, errors: r.messages.filter((m) => m.level === "error") };
};
const ratio = (a: ColourValue, b: ColourValue) => wcagRatio(rgbOf(a), rgbOf(b));
const INKS = [ref("colors.white"), ref("colors.ink")];
// an orange brand: on its 500 step black reads better, but hover (700) and pressed (800) are darker, where white does
const ORANGE = { white: "#ffffff", ink: "#111111", brand: { ladder: "#e8590c" } };
const roles = (on: unknown) => ({ colors: { ...ORANGE, accent: { palette: "brand", base: 500, hover: 700, pressed: 800, on } } });

describe("contrast over several backgrounds (Q1056)", () => {
  /** The rule by hand (Q1062): a candidate that reaches 4.5:1 on the source first, then the best worst ratio, then the first. */
  const byHand = (cands: ColourValue[], bgs: ColourValue[]): number => {
    const s = cands.map((c, i) => ({ i, ok: ratio(c, bgs[0]!) >= 4.5, w: Math.min(...bgs.map((b) => ratio(c, b))) }));
    s.sort((x, y) => Number(y.ok) - Number(x.ok) || y.w - x.w || x.i - y.i);
    return s[0]!.i;
  };
  const STATES = ["colors.accent", "colors.accent.hover", "colors.accent.pressed"] as const;

  it("source first: a candidate that reads on the source wins, and the note names the background it fails on", async () => {
    const all = await run(roles(contrast(STATES, INKS)));
    expect(all.errors).toEqual([]);
    const bgs = STATES.map((p) => all.colour(p));
    const cands = [all.colour("colors.white"), all.colour("colors.ink")];
    // orange 500: the ink reads on the source (white does not), and stays picked although pressed (800) is too dark for it
    expect(ratio(cands[1]!, bgs[0]!)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(cands[0]!, bgs[0]!)).toBeLessThan(4.5);
    expect(byHand(cands, bgs)).toBe(1);
    expect(rgbOf(all.colour("colors.accent.on"))).toEqual(rgbOf(cands[1]!));
    const low = all.r.messages.filter((m) => m.code === "value.contrast-low");
    expect(low).toHaveLength(1);
    expect(low[0]).toMatchObject({ path: "colors.accent.on", level: "note" });
    const worst = Math.min(...bgs.map((b) => ratio(cands[1]!, b)));
    expect(low[0]!.problem).toBe(`the picked candidate reads ${worst.toFixed(2)}:1 on over[1], under 4.5:1 (WCAG AA for body text)`);
  });

  it("when no candidate reads on the source, the best worst ratio decides, where a base-only pick differs", async () => {
    const theme = (on: unknown) => ({ colors: { ...ORANGE, brand: { ladder: "#ca8a04" }, accent: { palette: "brand", base: 600, hover: 700, pressed: 800, on } } });
    const one = await run(theme(contrast("colors.accent", INKS)));
    const all = await run(theme(contrast(STATES, INKS)));
    const bgs = STATES.map((p) => all.colour(p));
    const cands = [all.colour("colors.white"), all.colour("colors.ink")];
    expect(cands.every((c) => ratio(c, bgs[0]!) < 4.5)).toBe(true);
    expect(byHand(cands, bgs)).toBe(0);
    expect(rgbOf(all.colour("colors.accent.on"))).toEqual(rgbOf(cands[0]!));
    expect(rgbOf(one.colour("colors.accent.on"))).toEqual(rgbOf(cands[1]!));
    expect(all.r.messages.filter((m) => m.code === "value.contrast-low")[0]!.problem).toContain("on its source");
  });

  it("the builder writes `over`, and the object form is the same token", async () => {
    expect(contrast(["colors.accent", "colors.accent.hover"], INKS)).toEqual({ ref: "colors.accent", modifiers: [{ contrast: { candidates: INKS, over: [{ ref: "colors.accent.hover" }] } }] });
    expect(contrast(["colors.accent", "colors.accent.hover"], { candidates: INKS, over: [{ ref: "colors.accent.pressed" }] })).toEqual({
      ref: "colors.accent",
      modifiers: [{ contrast: { candidates: INKS, over: [{ ref: "colors.accent.hover" }, { ref: "colors.accent.pressed" }] } }],
    });
    expect(contrast(["colors.accent"], { candidates: INKS, method: "apca" })).toEqual({ ref: "colors.accent", modifiers: [{ contrast: { candidates: INKS, method: "apca" } }] });
    const obj = await run(roles({ ref: "colors.accent", modifiers: [{ contrast: { candidates: INKS, over: [{ ref: "colors.accent.hover" }, { ref: "colors.accent.pressed" }] } }] }));
    expect(obj.errors).toEqual([]);
    const t = obj.tok("colors.accent.on")!;
    expect(t["value"].params).toEqual({ over: 2 });
    expect((t["reads"] as R[]).map((x) => x["path"])).toEqual(expect.arrayContaining(["colors.accent.hover", "colors.accent.pressed"]));
  });

  it("a background that is a literal, a derivation, an unknown path or not a colour is an error with a fix", async () => {
    const at = (over: unknown[]) => run({ colors: { ...ORANGE, accent: { palette: "brand", base: 500, hover: 700, on: { ref: "colors.accent", modifiers: [{ contrast: { candidates: INKS, over } }] } } }, layout: { spacing: { base: 4 } } });
    const CASES: [unknown[], string][] = [
      [["#000000"], "shape.wrong-form"],
      [[{ ref: "colors.accent.hover", modifiers: [{ alpha: 0.5 }] }], "value.derivation-place"],
      [[{ ref: "colors.nope" }], "ref.unknown-token"],
      [[{ ref: "layout.spacing" }], "value.function-kind"],
      [[], "shape.empty"],
    ];
    for (const [over, code] of CASES) {
      const { errors } = await at(over);
      const hit = errors.find((e) => e.code === code);
      expect(hit, `${JSON.stringify(over)}: ${JSON.stringify(errors.map((e) => e.code))}`).toBeDefined();
      expect(hit!.path).toContain("colors.accent.on");
      expect(hit!.fix).toBeTruthy();
    }
  });

  it("per mode, each background is read in that mode", async () => {
    const theme = {
      colors: {
        ...ORANGE,
        accent: { palette: "brand", base: [500, 300], hover: [700, 200], pressed: [800, 100], on: contrast(["colors.accent", "colors.accent.hover", "colors.accent.pressed"], INKS) },
      },
    };
    const models: ThemeModel[] = [];
    const adapter = defineAdapter({ name: "probe", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" }, print: (m) => (models.push(m), []) });
    const r = await build({ format: 2, ...theme } as never, { prefix: "df", adapters: [{ use: adapter }] } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const model = models[0]!;
    const value = (p: string) => (model.tokens.find((t) => t.path === p) as R)["computed"].value as ColourValue;
    const resolved = model.derivations!.resolved["colors.accent.on"] as R;
    expect(resolved["args"]).toEqual([["colors.white", "colors.ink"], "wcag2", ["colors.accent.hover", "colors.accent.pressed"]]);
    const cell = (mode: string) => (resolved["cells"] as R[]).find((c) => c["modes"]?.theme === mode)!["colour"] as ColourValue;
    const pick = (steps: number[]) => {
      const cands = [value("colors.white"), value("colors.ink")];
      return cands[byHand(cands, steps.map((s) => value(`colors.brand.${s}`)))]!;
    };
    expect(rgbOf(cell("light"))).toEqual(rgbOf(pick([500, 700, 800])));
    expect(rgbOf(cell("dark"))).toEqual(rgbOf(pick([300, 200, 100])));
    // the dark backgrounds are light steps: the ink wins there
    expect(rgbOf(cell("dark"))).toEqual(rgbOf(value("colors.ink")));
    // the note names the mode it fails in
    const low = r.messages.filter((m) => m.code === "value.contrast-low");
    expect(low).toHaveLength(1);
    expect(low[0]!.problem).toMatch(/on over\[1\] \(theme: light\), under 4\.5:1/);
  });

});
