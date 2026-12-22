// M1.T7.S5 (step 211a): the edit tolerance of step 203 §2, one test per row of its table.
import { describe, expect, it } from "vitest";
import { edited } from "../src/tolerance.ts";

const h2 = (c: number): string => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, "0");
/** An sRGB colour as the export writes it: the components and the hex they make. */
const srgb = (r: number, g: number, b: number, alpha = 1): unknown => ({ colorSpace: "srgb", components: [r, g, b], alpha, hex: `#${h2(r)}${h2(g)}${h2(b)}` });
const px = (value: number, unit = "px"): unknown => ({ value, unit });

describe("the tolerance table (step 203 §2)", () => {
  it("color: more than one 8-bit channel step is an edit; rounding, hex case and a missing `hex` are not", () => {
    const w = srgb(0.4, 0.3961, 0.4196);
    expect(edited("color", w, srgb(0.4, 0.3961, 0.4196))).toBe(false);
    expect(edited("color", w, { ...(w as object), hex: "#66656B" })).toBe(false); // hex case
    const { hex: _hex, ...noHex } = w as Record<string, unknown>;
    expect(edited("color", w, noHex)).toBe(false); // no hex: the components
    expect(edited("color", w, { ...noHex, components: [0.4, 0.4, 0.42] })).toBe(false); // rounded to 2 places: within one 8-bit step
    expect(edited("color", w, srgb(0.4 + 1 / 255, 0.3961, 0.4196))).toBe(false); // one step
    expect(edited("color", w, srgb(0.4 + 2.2 / 255, 0.3961, 0.4196))).toBe(true); // two steps
    expect(edited("color", w, srgb(0.4, 0.3961, 0.4196, 0.9))).toBe(true); // alpha
  });
  it("color: another form of the same colour is not an edit (hex string, another space), a hex that disagrees with the components is read as the main import reads it", () => {
    const w = srgb(0.4, 0.3961, 0.4196); // #66656b
    expect(edited("color", w, "#66656b")).toBe(false);
    expect(edited("color", w, "#66656B")).toBe(false);
    expect(edited("color", w, "#99656b")).toBe(true);
    expect(edited("color", srgb(1, 0, 0), { colorSpace: "display-p3", components: [0.9175, 0.2003, 0.1386], alpha: 1 })).toBe(false); // sRGB red in P3
    expect(edited("color", srgb(1, 0, 0), { colorSpace: "oklch", components: [0.628, 0.2577, 29.23], alpha: 1 })).toBe(false);
    expect(edited("color", srgb(1, 0, 0), { colorSpace: "hsl", components: [0, 100, 50], alpha: 1 })).toBe(false);
    expect(edited("color", srgb(1, 0, 0), { colorSpace: "oklch", components: [0.5, 0.2, 29], alpha: 1 })).toBe(true);
    // hex and components disagree: the hex wins (a hex-only edit is an edit, as on a plain token)
    expect(edited("color", w, { ...(w as object), hex: "#ff0000" })).toBe(true);
    expect(edited("color", w, { ...(w as object), components: [1, 0, 0] })).toBe(false);
    // a space this module does not convert: the same space only, a hue wraps
    const lch = (h: number): unknown => ({ colorSpace: "lch", components: [50, 40, h], alpha: 1 });
    expect(edited("color", lch(359.9), lch(0.1))).toBe(false);
    expect(edited("color", lch(10), lch(90))).toBe(true);
    expect(edited("color", lch(10), { colorSpace: "lab", components: [50, 40, 10], alpha: 1 })).toBe(true);
  });
  it("an alias is compared as text after trimming and dropping `.$root`", () => {
    expect(edited("color", "{colors.a}", "{ colors.a }")).toBe(false);
    expect(edited("color", "{colors.a.$root}", "{colors.a}")).toBe(false);
    expect(edited("color", "{colors.a}", "{colors.b}")).toBe(true);
  });
  it("dimension: another unit, or |Δ| > 0.001 in the same unit; px and rem are never converted", () => {
    expect(edited("dimension", px(16), px(16.0005))).toBe(false);
    expect(edited("dimension", px(16), px(16.002))).toBe(true);
    expect(edited("dimension", px(16), px(1, "rem"))).toBe(false); // equal at 16 px per rem
    const flags = { unit: false };
    expect(edited("dimension", px(16), px(1, "rem"), flags)).toBe(false);
    expect(flags.unit).toBe(true);
    expect(edited("dimension", px(16), px(1.5, "rem"))).toBe(true);
    expect(edited("dimension", px(12), "12px")).toBe(false); // a string
    expect(edited("dimension", px(12), "14px")).toBe(true);
  });
  it("number and fontWeight: |Δ| > 1e-6 × max(1, |written|); a named weight against a number is an edit", () => {
    expect(edited("number", 0.3, 0.1 + 0.2)).toBe(false);
    expect(edited("number", 16, 16.0)).toBe(false);
    expect(edited("number", 1e6, 1e6 + 0.5)).toBe(false); // relative to the size
    expect(edited("number", 1e6, 1e6 + 2)).toBe(true);
    expect(edited("number", 1, 1.00001)).toBe(true);
    expect(edited("fontWeight", 400, 400.0000001)).toBe(false);
    expect(edited("fontWeight", 400, 500)).toBe(true);
    expect(edited("fontWeight", 700, "bold")).toBe(true);
    expect(edited("fontWeight", "bold", "bold")).toBe(false);
  });
  it("duration: another unit, or |Δ| > 0.5 ms (0.0005 s)", () => {
    expect(edited("duration", px(100, "ms"), px(100.2, "ms"))).toBe(false);
    expect(edited("duration", px(100, "ms"), px(101, "ms"))).toBe(true);
    expect(edited("duration", px(0.1, "s"), px(0.10004, "s"))).toBe(false);
    expect(edited("duration", px(0.1, "s"), px(0.1006, "s"))).toBe(true);
    expect(edited("duration", px(100, "ms"), px(0.1, "s"))).toBe(true);
  });
  it("cubicBezier: any of the four |Δ| > 0.001", () => {
    expect(edited("cubicBezier", [0.2, 0, 0, 1], [0.2005, 0, 0, 1])).toBe(false);
    expect(edited("cubicBezier", [0.2, 0, 0, 1], [0.2, 0, 0, 1.002])).toBe(true);
    expect(edited("cubicBezier", [0.2, 0, 0, 1], [0.2, 0, 0])).toBe(true);
  });
  it("fontFamily, strokeStyle keywords and strings: trimmed, a family list item by item", () => {
    expect(edited("fontFamily", ["Inter", "sans-serif"], [" Inter", "sans-serif "])).toBe(false);
    expect(edited("fontFamily", ["Inter", "sans-serif"], ["Inter", "serif"])).toBe(true);
    expect(edited("fontFamily", ["Inter", "sans-serif"], ["Inter"])).toBe(true);
    expect(edited("fontFamily", "Inter", ["Inter"])).toBe(false);
    expect(edited("strokeStyle", "solid", " solid ")).toBe(false);
    expect(edited("strokeStyle", "solid", "dashed")).toBe(true);
    expect(edited("string", "a", "a ")).toBe(false);
    expect(edited("string", "a", "b")).toBe(true);
    expect(edited("color", "{colors.a}", "{colors.a}")).toBe(false); // an alias is text
    expect(edited("color", "{colors.a}", "{colors.b}")).toBe(true);
    expect(edited("color", "{colors.a}", srgb(0, 0, 0))).toBe(true);
  });
  it("composites: any member by its own kind; arrays by position, a length change is an edit", () => {
    const typo = { fontFamily: ["Inter"], fontSize: px(16), fontWeight: 400, letterSpacing: px(0), lineHeight: 1.5 };
    expect(edited("typography", typo, { ...typo, fontSize: px(16.0004), lineHeight: 1.5000001 })).toBe(false);
    expect(edited("typography", typo, { ...typo, fontSize: px(18) })).toBe(true);
    expect(edited("typography", typo, { ...typo, fontFamily: ["Inter", "serif"] })).toBe(true);
    const bd = { color: srgb(0, 0, 0), width: px(1), style: "solid" };
    expect(edited("border", bd, { ...bd, color: srgb(1 / 255, 0, 0) })).toBe(false);
    expect(edited("border", bd, { ...bd, style: "dashed" })).toBe(true);
    expect(edited("border", bd, { ...bd, width: px(2) })).toBe(true);
    const layer = { color: srgb(0, 0, 0, 0.2), offsetX: px(0), offsetY: px(4), blur: px(8), spread: px(0), inset: false };
    expect(edited("shadow", [layer], [{ ...layer }])).toBe(false);
    expect(edited("shadow", [layer], [{ ...layer, blur: px(9) }])).toBe(true);
    expect(edited("shadow", [layer], [layer, layer])).toBe(true);
    expect(edited("shadow", [layer], [{ ...layer, inset: true }])).toBe(true);
    const tr = { duration: px(150, "ms"), delay: px(0, "ms"), timingFunction: [0.2, 0, 0, 1] };
    expect(edited("transition", tr, { ...tr, duration: px(150.3, "ms") })).toBe(false);
    expect(edited("transition", tr, { ...tr, timingFunction: [0.3, 0, 0, 1] })).toBe(true);
    const grad = [{ color: srgb(0, 0, 0), position: 0 }, { color: srgb(1, 1, 1), position: 1 }];
    expect(edited("gradient", grad, grad.map((s) => ({ ...s })))).toBe(false);
    expect(edited("gradient", grad, [{ ...grad[0]!, position: 0.2 }, grad[1]!])).toBe(true);
    expect(edited("gradient", grad, [grad[0]!])).toBe(true);
  });
});
