// M1.T3.S7 (104c): the ladder registry of the colours. A `ladder` selects a curve generator by `curveOf`; the labels (written, or the default eleven, and every `at` label), the pins
// (a colour, or `{ l, c?, h? }`) and an explicit anchor are honoured; generated colours pass `seed: false` to the colour kind's normalize. The curves' own maths (`table`, `linear`) is
// M1.T3.S14's: here each unpinned step is the stub derivation `shift: 0` of the seed, marked PROVISIONAL in `ladder.ts`, and the tests say so.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { BuildResult } from "../src/build";
import type { RefractConfig } from "../src/config";
import { parseColour } from "../src/core/colour/parse";
import { runTokens } from "../src/core/build/hooks";
import { buildContext } from "../src/core/model/context";
import { buildTokens } from "../src/core/model/tokens";
import type { Expr, Token } from "../src/core/model/types";
import { unitDefaults } from "../src/core/subsystem";
import { colors } from "../src/subsystems/colors/index";
import { LADDER_CURVES, ladderCurve } from "../src/subsystems/colors/ladder";
import { RawTheme, SUBSYSTEMS } from "../src/subsystems/index";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const SEED = "#336699";
const make = async (theme: R): Promise<{ r: BuildResult; tokens: Record<string, Token>; order: string[] }> => {
  const r = await build({ format: 2, ...theme } as never, NONE);
  const list = r.model?.tokens ?? [];
  return { r, tokens: Object.fromEntries(list.map((t) => [t.path, t])), order: list.map((t) => t.path) };
};
/** The token stage alone (`build` drops the model when a message is an error). */
function stage(theme: R) {
  const raw = { format: 2, ...theme } as never;
  const { context } = buildContext(raw);
  const units = unitDefaults(SUBSYSTEMS);
  const walked = buildTokens(raw, context, { grammar: RawTheme, units });
  const ran = runTokens(SUBSYSTEMS, raw as Record<string, unknown>, { grammar: RawTheme, context, units }, walked.tokens, walked.messages);
  return { tokens: Object.fromEntries(ran.value.map((t) => [t.path, t])) as Record<string, Token>, order: ran.value.map((t) => t.path), messages: ran.messages };
}
const labelsOf = (order: string[], seed: string): string[] => order.filter((p) => p.startsWith(`${seed}.`)).map((p) => p.slice(seed.length + 1));
const text = (t: Token): string => (t.value.kind === "literal" ? String((t.value.value as { value: unknown }).value) : "");
const ELEVEN = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"];

describe("104c. the ladder registry: ladder selects a curve generator by curveOf", () => {
  it("the colours register one generator per curve name, under the key ladder; the harmony stays S13's", () => {
    expect(Object.keys(colors.generators!).sort()).toEqual(["harmony", "linear", "table"]);
    expect(colors.generators!["table"]).toMatchObject({ for: "ladder" });
    expect(colors.generators!["linear"]).toMatchObject({ for: "ladder" });
    expect(Object.keys(LADDER_CURVES).sort()).toEqual(["linear", "table"]);
  });
  it("every authored form selects a curve: true, a seed colour and an object use table; curve names its own", () => {
    for (const d of [true, "#336699", {}, { labels: [100] }, { curve: "table" }]) expect(ladderCurve(d), JSON.stringify(d)).toBe("table");
    expect(ladderCurve({ curve: "linear" })).toBe("linear");
    expect(colors.generators!["table"]!.curveOf(true)).toBe("table");
  });
  it("ladder: true grows the default eleven labels right after the seed; ladder: '<colour>' and { curve: 'linear' } do too", async () => {
    for (const ladder of [true, { curve: "linear" }, { curve: "table" }]) {
      const t = await make({ colors: { brand: { base: SEED, ladder }, ink: "#111111" } });
      expect(t.r.messages.filter((m) => m.level !== "note" && m.code !== "build.not-yet")).toEqual([]);
      expect(t.order).toEqual(["colors.brand", ...ELEVEN.map((l) => `colors.brand.${l}`), "colors.ink"]);
    }
    const bare = await make({ colors: { brand: { ladder: SEED } } });
    expect(bare.order).toEqual(["colors.brand", ...ELEVEN.map((l) => `colors.brand.${l}`)]);
    expect(text(bare.tokens["colors.brand"]!)).toBe(SEED);
  });
  it("each unpinned step is a derivation of the seed (the stub: shift 0, S14 fills the curve), never a value", async () => {
    const t = await make({ colors: { brand: { base: SEED, ladder: true } } });
    for (const l of ELEVEN) {
      const v = t.tokens[`colors.brand.${l}`]!.value;
      expect(v, l).toMatchObject({ kind: "derive", fn: "shift" });
      expect((v as Extract<Expr, { kind: "derive" }>).args[0]).toEqual({ kind: "ref", path: "colors.brand" });
      expect(t.tokens[`colors.brand.${l}`]!.kind).toBe("color");
    }
  });
});

describe("104c. labels, pins and the anchor", () => {
  it("labels replaces the default; an at label adds one; the order is ascending", async () => {
    const t = await make({ colors: { brand: { base: SEED, ladder: { labels: [900, 100, 500], at: { 750: "#ff8800", 50: "#fafafa" } } } } });
    expect(t.r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(labelsOf(t.order, "colors.brand")).toEqual(["50", "100", "500", "750", "900"]);
    const only = await make({ colors: { brand: { base: SEED, ladder: { at: { 750: "#ff8800" } } } } });
    expect(labelsOf(only.order, "colors.brand")).toEqual(["50", "100", "200", "300", "400", "500", "600", "700", "750", "800", "900", "950"]);
  });
  it("a pin that is a colour is the colour as written; it replaces the curve's step (not a derivation)", async () => {
    const t = await make({ colors: { brand: { base: SEED, ladder: { at: { 500: "#ff8800", 750: "rgb(10 20 30)" } } } } });
    expect(t.tokens["colors.brand.500"]!.value).toEqual({ kind: "literal", value: { kind: "color", value: "#ff8800" } });
    expect(text(t.tokens["colors.brand.750"]!)).toBe("rgb(10 20 30)");
    expect(t.tokens["colors.brand.400"]!.value.kind).toBe("derive");
  });
  it("an object pin is adjust of the seed: l absolute, c multiplies the seed's chroma, h adds degrees (ADR 0002; colors/06, /11), and it follows the seed", async () => {
    const t = await make({ colors: { brand: { base: SEED, ladder: { at: { 300: { l: 80 }, 700: { l: 30, c: 0.5, h: 20 } } } } } });
    expect(t.tokens["colors.brand.300"]!.value).toEqual({ kind: "derive", fn: "adjust", args: [{ kind: "ref", path: "colors.brand" }], params: { l: 80 } });
    expect(t.tokens["colors.brand.700"]!.value).toEqual({ kind: "derive", fn: "adjust", args: [{ kind: "ref", path: "colors.brand" }], params: { l: 30, c: 0.5, h: 20 } });
    // the evaluator's reading: the seed's lightness replaced, its chroma halved, its hue moved by 20
    const seed = (parseColour(SEED) as { colour: { l: number; c: number; h: number; alpha: number } }).colour;
    const adjust = (colors.functions as any).adjust.js as (v: unknown, d: unknown) => { l: number; c: number; h: number }; // eslint-disable-line @typescript-eslint/no-explicit-any
    const r = adjust(seed, { l: 30, c: 0.5, h: 20 });
    expect(r.l).toBeCloseTo(0.3, 6);
    expect(r.c).toBeCloseTo(seed.c * 0.5, 6);
    expect(r.h).toBeCloseTo((seed.h + 20) % 360, 6);
    // the same node over a seed that is a reference
    const viaRef = stage({ colors: { fill: "#336699", brand: { base: { ref: "colors.fill" }, ladder: { at: { 300: { l: 80, c: 0.1 } } } } } });
    expect(viaRef.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(viaRef.tokens["colors.brand.300"]!.value).toMatchObject({ kind: "derive", fn: "adjust", params: { l: 80, c: 0.1 } });
  });
  it("a pinned label is never the anchor (spec 72): an anchor that is also pinned is an error", () => {
    const t = stage({ colors: { brand: { base: SEED, ladder: { anchor: 500, at: { 500: "#ff8800" } } } } });
    expect(t.messages.find((m) => m.code === "build.generator-invalid")).toMatchObject({ level: "error", path: "colors.brand.ladder.anchor" });
  });
  it("a ladder in a mode entry is read: its pins merge over the token's and give that label a value for the mode only", () => {
    const t = stage({ modes: { theme: ["light", "dark"] }, colors: { brand: { base: SEED, ladder: { at: { 500: "#ff8800" } }, modes: { theme: { dark: { ladder: { at: { 500: "#cc6600", 100: { l: 20 } } } } } } } } });
    expect(t.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(t.tokens["colors.brand.500"]!.overrides).toMatchObject([{ condition: { mode: { theme: "dark" } }, value: { kind: "literal", value: { kind: "color", value: "#cc6600" } } }]);
    expect(t.tokens["colors.brand.100"]!.overrides).toMatchObject([{ condition: { mode: { theme: "dark" } }, value: { kind: "derive", fn: "adjust", params: { l: 20 } } }]);
    expect(t.tokens["colors.brand.400"]!.overrides).toEqual([]);
  });
  it("a label only a mode entry writes is build.token-mode-adds; a ladder only in a mode entry is too, and makes no step", () => {
    const adds = stage({ modes: { theme: ["light", "dark"] }, colors: { brand: { base: SEED, ladder: true, modes: { theme: { dark: { ladder: { at: { 750: "#ff8800" } } } } } } } });
    expect(adds.messages.find((m) => m.code === "build.token-mode-adds")).toMatchObject({ level: "error" });
    const only = stage({ modes: { theme: ["light", "dark"] }, colors: { brand: { base: SEED, modes: { theme: { dark: { ladder: true } } } } } });
    expect(only.messages.find((m) => m.code === "build.token-mode-adds")).toMatchObject({ level: "error" });
    expect(only.tokens["colors.brand.500"]).toBeUndefined();
  });
  it("GUARD (M1.T3.S14 deletes this test with the stub): every ladder warns build.not-yet at <seed>.ladder, once per ladder", () => {
    const t = stage({ colors: { brand: { base: SEED, ladder: true }, accent: { base: "#aa3366", ladder: { curve: "linear" } } } });
    const w = t.messages.filter((m) => m.code === "build.not-yet");
    expect(w.map((m) => m.path).sort()).toEqual(["colors.accent.ladder", "colors.brand.ladder"]);
    expect(w[0]!.problem).toContain("M1.T3.S14");
    expect(w.every((m) => m.level === "warning")).toBe(true);
  });
  it("an explicit anchor (table) is the seed itself; the linear curve has no anchor", async () => {
    const t = await make({ colors: { brand: { base: SEED, ladder: { anchor: 400 } } } });
    expect(t.tokens["colors.brand.400"]!.value).toEqual({ kind: "ref", path: "colors.brand" });
    expect(t.tokens["colors.brand.500"]!.value.kind).toBe("derive");
    const lin = await make({ colors: { brand: { base: SEED, ladder: { curve: "linear" } } } });
    for (const l of ELEVEN) expect(lin.tokens[`colors.brand.${l}`]!.value.kind).toBe("derive");
  });
});

describe("104c. generated colours pass seed: false to the colour kind's normalize", () => {
  const OUT = "oklch(0.7 0.4 150)"; // far outside sRGB
  it("a pin colour outside sRGB is mapped silently (no value.colour-mapped), where the same colour as a seed warns", async () => {
    const t = await make({ colors: { brand: { base: SEED, ladder: { at: { 500: OUT } } } } });
    expect(t.r.messages.filter((m) => m.code === "value.colour-mapped")).toEqual([]);
    const m = text(t.tokens["colors.brand.500"]!).match(/oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)/)!;
    expect(+m[2]!, "chroma lowered into sRGB").toBeLessThan(0.4);
    expect(+m[1]!, "lightness kept").toBe(0.7);
    const seedOut = await make({ colors: { brand: { base: OUT, ladder: true } } });
    expect(seedOut.r.messages.filter((m) => m.code === "value.colour-mapped")).toHaveLength(1);
  });
  it("a pin that is no colour is an error at the pin, and the rest of the ladder is made", () => {
    const t = stage({ colors: { brand: { base: SEED, ladder: { at: { 500: "not-a-colour" } } } } });
    expect(t.messages.find((m) => m.code === "build.generator-invalid")).toMatchObject({ level: "error", path: "colors.brand.ladder.at.500" });
    expect(t.tokens["colors.brand.500"]).toBeUndefined();
    expect(t.tokens["colors.brand.400"]).toBeDefined();
  });
});

describe("104c. no generator keys, nothing generated (R-CORE-2, R-CORE-3)", () => {
  it("a values-only theme in every domain makes no token beyond the ones it writes", async () => {
    const theme = {
      colors: { ink: "#111111", brand: "#336699", surface: { base: "#ffffff", modes: { theme: { dark: "#101010" } } } },
      typography: { fontSize: { base: 16, sm: 14, lg: 20 }, fontFamily: { body: "Inter, sans-serif" } },
      layout: { spacing: { base: 4, wide: 24 } },
      borders: { width: { base: 1, thick: 3 }, radius: { base: 4 } },
      effects: { opacity: { base: 0.8, faint: 0.2 } },
      animation: { duration: { base: 200, slow: 400 } },
    };
    const t = await make(theme);
    expect(t.r.messages.filter((m) => m.level === "error")).toEqual([]);
    const written = ["colors.ink", "colors.brand", "colors.surface", "typography.fontSize", "typography.fontSize.sm", "typography.fontSize.lg", "typography.fontFamily.body", "layout.spacing", "layout.spacing.wide", "borders.width", "borders.width.thick", "borders.radius", "effects.opacity", "effects.opacity.faint", "animation.duration", "animation.duration.slow"];
    expect(t.order.sort()).toEqual(written.sort());
    for (const tok of Object.values(t.tokens)) expect(tok.value.kind).not.toBe("derive");
  });
});
