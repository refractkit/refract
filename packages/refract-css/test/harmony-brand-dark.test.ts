// Step 303: a harmony member follows its source per mode, so a brand's dark seed moves the member's dark value (it used to keep the theme's);
// a member keeps its source's width entries; a ladder places its steps in a mode cell from the colour its seed holds there, as the evaluator picks it (also through a reference).
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const sheet = async (theme: R): Promise<string> => {
  const r = await build({ format: 2, ...theme } as never, { prefix: "hd", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return ((r.outputs["css"] ?? {}) as Record<string, string>)["theme.css"] ?? "";
};
const hue = (s: string): number => Number(/oklch\([\d.]+ [\d.]+ ([\d.]+)\)/.exec(s)?.[1]);
/** Every declaration of the token, in sheet order. */
const decls = (text: string, name: string): string[] => [...text.matchAll(new RegExp(`--hd-color-${name}: ([^;]+);`, "g"))].map((m) => m[1]!);
/** The values a declaration gives the ocean brand (`var(--hd-brand-ocean, X)`, or a mode pair inside the brand's own block), in sheet order. */
const oceanValues = (text: string, name: string): string[] => {
  const brandBlock = text.slice(text.indexOf("[data-brand=\"ocean\"]") >= 0 ? text.indexOf("[data-brand=\"ocean\"]") : text.length);
  const inline = decls(text, name).flatMap((d) => [...d.matchAll(/--hd-brand-ocean, (oklch\([^)]+\))/g)].map((m) => m[1]!));
  const own = decls(brandBlock, name).flatMap((d) => [...d.matchAll(/oklch\([^)]+\)/g)].map((m) => m[0]));
  return [...inline, ...own];
};
const near = (a: number, b: number, tol = 0.05) => Math.abs(((a - b + 540) % 360) - 180) < tol;

describe("a harmony member under a brand", () => {
  const theme = { colors: { brand: { ladder: ["#0d9488", "#5eead4"], harmony: "complement" } }, brands: { ocean: { colors: { brand: ["#0369a1", "#7dd3fc"] } } } };
  it("takes the brand's light and dark seeds, the member and its steps (the dark used to stay the theme's)", async () => {
    const text = await sheet(theme);
    const src = oceanValues(text, "brand").map(hue);
    const mem = oceanValues(text, "brand-complement").map(hue);
    const step = oceanValues(text, "brand-complement-600").map(hue);
    expect(src.length).toBeGreaterThanOrEqual(2); // light and dark
    expect(mem.length).toBe(src.length);
    mem.forEach((h, i) => expect(near(h, src[i]! + 180), `ocean value ${i}`).toBe(true));
    expect(mem.some((h) => near(h, 1.07, 1))).toBe(false); // the theme's own dark complement
    expect(step.length).toBe(src.length);
    step.forEach((h, i) => expect(near(h, mem[i]!, 0.5)).toBe(true));
  });
  it("a brand with one colour: the member's dark value turns the brand's colour", async () => {
    const text = await sheet({ ...theme, brands: { ocean: { colors: { brand: "#0369a1" } } } });
    const mem = decls(text, "brand-complement").join(" ");
    expect(mem).toContain("ocean");
  });
});

describe("a harmony member of a source with a width entry", () => {
  it("holds the turned width value there (a reference never reads a width entry)", async () => {
    const text = await sheet({ colors: { brand: { base: "#0d9488", ladder: true, at: { md: "#7c3aed" }, harmony: "complement" } } });
    const src = decls(text, "brand");
    const mem = decls(text, "brand-complement");
    expect(src.length).toBe(2);
    expect(mem.length).toBe(2);
    expect(near(hue(mem[1]!), hue(src[1]!) + 180)).toBe(true);
  });
});

describe("a ladder's steps in a mode cell are placed from the colour its seed holds there", () => {
  const steps = (text: string) => [...text.matchAll(/--hd-color-brand-\d+: [^;]+;/g)].map((m) => m[0]);
  it("a dark value that refers to a token with its own dark value places the steps as the colour written in place", async () => {
    const byRef = await sheet({ modes: { theme: ["light", "dark"] }, colors: { alt: { base: "#b45309", modes: { theme: { dark: "#fef3c7" } } }, brand: { base: "#0d9488", ladder: true, modes: { theme: { dark: { ref: "colors.alt" } } } } } });
    const inPlace = await sheet({ modes: { theme: ["light", "dark"] }, colors: { alt: { base: "#b45309", modes: { theme: { dark: "#fef3c7" } } }, brand: { base: "#0d9488", ladder: true, modes: { theme: { dark: "#fef3c7" } } } } });
    expect(steps(byRef)).toEqual(steps(inPlace));
  });
  it("a combined cell reads the referred token's widest mode entry that holds (its dark value, which has no danger entry)", async () => {
    const modes = { theme: ["light", "dark"], tone: ["plain", "danger"] };
    const alt = { base: "#b45309", modes: { theme: { dark: "#fde68a" } } };
    const byRef = await sheet({ modes, colors: { alt, brand: { base: "#0d9488", ladder: true, modes: { theme: { dark: { modes: { tone: { danger: { ref: "colors.alt" } } } } } } } } });
    const inPlace = await sheet({ modes, colors: { alt, brand: { base: "#0d9488", ladder: true, modes: { theme: { dark: { modes: { tone: { danger: "#fde68a" } } } } } } } });
    expect(steps(byRef)).toEqual(steps(inPlace));
  });
});
