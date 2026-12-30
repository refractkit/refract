// M1.T3.S4 part 1: the colour conversions against colorjs.io (the oracle, ADR 0008 decision 3) and 0.1's gamut map exactly. The 0.1 values are a fixture
// (test/fixtures/colour-0.1.json, made by importing 0.1's `utils.ts` and running `oklchToRgb` / `rgbToOklch` on the same inputs), so the test needs no path outside the repo.
import { readFileSync } from "node:fs";
import Color from "colorjs.io";
import { describe, expect, it } from "vitest";
import { inGamut, linearToOklab, linearToSrgb, mappedChroma, mapToSrgb, oklchToLinear, oklchToSrgb, srgbToLinear, srgbToOklch, toRgb255 } from "../src/core/colour/index";

interface Fixture {
  map: { L: number; C: number; h: number; rgb: [number, number, number] }[];
  toOklch: { rgb: [number, number, number]; lch: { L: number; C: number; h: number } }[];
}
const fx = JSON.parse(readFileSync(new URL("./fixtures/colour-0.1.json", import.meta.url), "utf8")) as Fixture;

/** A 6×6×6 grid of sRGB channels (0–1) with greys, black, white and the primaries: 216 colours. */
const grid: [number, number, number][] = [];
for (const r of [0, 0.1, 0.35, 0.6, 0.85, 1]) for (const g of [0, 0.1, 0.35, 0.6, 0.85, 1]) for (const b of [0, 0.1, 0.35, 0.6, 0.85, 1]) grid.push([r, g, b]);

describe("1. conversions against colorjs.io", () => {
  it("the grid has at least 200 colours, greys, black, white and primaries", () => {
    expect(grid.length).toBeGreaterThanOrEqual(200);
    expect(grid).toContainEqual([0, 0, 0]);
    expect(grid).toContainEqual([1, 1, 1]);
    expect(grid).toContainEqual([0.35, 0.35, 0.35]);
    expect(grid).toContainEqual([1, 0, 0]);
  });
  it("sRGB → linear → OKLab → OKLCH within 1e-6 of colorjs.io", () => {
    for (const [r, g, b] of grid) {
      const c = new Color("srgb", [r, g, b]);
      const want = c.to("srgb-linear").coords;
      expect(Math.abs(srgbToLinear(r) - want[0]!), `linear r of ${r},${g},${b}`).toBeLessThan(1e-6);
      const lab = linearToOklab(srgbToLinear(r), srgbToLinear(g), srgbToLinear(b));
      const o = c.to("oklab").coords;
      expect(Math.abs(lab.l - o[0]!), `L of ${r},${g},${b}`).toBeLessThan(1e-6);
      expect(Math.abs(lab.a - o[1]!), `a of ${r},${g},${b}`).toBeLessThan(1e-6);
      expect(Math.abs(lab.b - o[2]!), `b of ${r},${g},${b}`).toBeLessThan(1e-6);
      const lch = srgbToOklch(r, g, b);
      const k = c.to("oklch").coords;
      expect(Math.abs(lch.l - k[0]!)).toBeLessThan(1e-6);
      expect(Math.abs(lch.c - k[1]!)).toBeLessThan(1e-6);
      if (k[1]! > 1e-4) expect(Math.abs((((lch.h - k[2]!) % 360) + 540) % 360 - 180)).toBeLessThan(1e-3); // a grey's hue is undefined
    }
  });
  it("linear light → sRGB and OKLCH → sRGB within 1e-6 of colorjs.io, inside the gamut", () => {
    for (const [r, g, b] of grid) {
      const c = new Color("srgb", [r, g, b]);
      const [l, ch, h] = c.to("oklch").coords as [number, number, number];
      const back = oklchToSrgb(l, ch || 0, Number.isNaN(h) ? 0 : h);
      expect(Math.abs(back[0] - r)).toBeLessThan(1e-6);
      expect(Math.abs(back[1] - g)).toBeLessThan(1e-6);
      expect(Math.abs(back[2] - b)).toBeLessThan(1e-6);
      expect(Math.abs(linearToSrgb(srgbToLinear(r)) - r)).toBeLessThan(1e-12);
    }
  });
  it("out-of-gamut P3 primaries convert to the same unclamped linear sRGB as colorjs.io", () => {
    for (const p3 of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [0, 1, 1], [1, 0, 1], [0.5, 0.9, 0.2]] as const) {
      const c = new Color("p3", [...p3]);
      const [l, ch, h] = c.to("oklch").coords as [number, number, number];
      const want = c.to("srgb-linear").coords;
      const got = oklchToLinear(l, ch, h);
      for (let i = 0; i < 3; i++) expect(Math.abs(got[i]! - want[i]!), `${p3} channel ${i}`).toBeLessThan(1e-6);
      expect(inGamut(got)).toBe(false);
    }
  });
});

describe("2. the gamut map equals 0.1's", () => {
  it("the fixture is large and holds out-of-gamut colours", () => {
    expect(fx.map.length).toBeGreaterThanOrEqual(200);
    expect(fx.map.filter((m) => mappedChroma(m.L / 100, m.C, m.h) !== m.C).length).toBeGreaterThan(100);
  });
  it("every mapped colour's sRGB channels (0–255, unrounded) are 0.1's", () => {
    for (const m of fx.map) {
      const got = toRgb255({ l: m.L / 100, c: m.C, h: m.h, alpha: 1 });
      // the last digit of cos, sin and cbrt differs between systems (Linux, macOS)
      expect(got.length).toBe(m.rgb.length);
      got.forEach((v, i) => expect(v, `L${m.L} C${m.C} h${m.h} channel ${i}`).toBeCloseTo(m.rgb[i]!, 9));
    }
  });
  it("sRGB → OKLCH is 0.1's (lightness 0–1 here, 0–100 there)", () => {
    for (const t of fx.toOklch) {
      const lch = srgbToOklch(t.rgb[0] / 255, t.rgb[1] / 255, t.rgb[2] / 255);
      expect(lch.l * 100).toBeCloseTo(t.lch.L, 9);
      expect(lch.c).toBeCloseTo(t.lch.C, 9);
      expect(lch.h).toBeCloseTo(t.lch.h, 6);
    }
  });
  it("the map keeps lightness, hue and alpha, lowers chroma only, and lands inside sRGB", () => {
    for (const m of fx.map) {
      const out = mapToSrgb({ l: m.L / 100, c: m.C, h: m.h, alpha: 0.5 });
      expect(out.l).toBe(m.L / 100);
      expect(out.h).toBe(m.h);
      expect(out.alpha).toBe(0.5);
      expect(out.c).toBeLessThanOrEqual(m.C);
      expect(inGamut(oklchToLinear(out.l, out.c, out.h))).toBe(true);
    }
  });
  it("a colour inside sRGB is returned unchanged, and the map is idempotent", () => {
    const inside = { l: 0.5, c: 0.05, h: 200, alpha: 1 };
    expect(mapToSrgb(inside)).toEqual(inside);
    const once = mapToSrgb({ l: 0.62, c: 0.37, h: 145, alpha: 1 });
    expect(mapToSrgb(once)).toEqual(once);
  });
});
