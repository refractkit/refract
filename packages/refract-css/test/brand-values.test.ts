// Values a build once printed wrong: a brand's over a token with modes and widths, a live scale at a width that has the base's value, a ladder's settings in a mode entry, a colour made at a width only. Each has its first example here; random themes hold the rest (brand-random.test.ts).
import { describe, expect, it } from "vitest";
import { made } from "./brand-random.ts";
import type { R } from "./brand-oracle.ts";
import { resolve } from "./cascade.ts";

const ref = (path: string, ...modifiers: R[]): R => ({ ref: path, ...(modifiers.length > 0 && { modifiers }) });
const breakpoints = { md: 768, lg: 1024 };
const density = { density: ["roomy", "compact"] };
const theme = { theme: ["light", "dark"] };

/** What the page shows of a token, on an element with the attributes inside the brand (`route`: how the brand is printed), and what the child theme shows. */
async function shown(raw: R, token: string, at: { brand?: string; attrs?: Record<string, string>; width?: number; route?: "mode" | "island" }): Promise<string | undefined> {
  const page = await made(raw, at.route === "island" ? { brands: "island" } : {});
  const chain = [{ attrs: at.brand === undefined ? {} : { "data-df-brand": at.brand } }, { attrs: at.attrs ?? {} }];
  return resolve(page.sheet, chain, { media: [], width: at.width ?? 0 }).get(token);
}
const compact = { "data-df-density": "compact" }, roomy = { "data-df-density": "roomy" }, dark = { "data-df-theme": "dark" };

describe("a brand shows what the child theme shows", () => {
  const routes = ["mode", "island"] as const;
  it.each(routes)("a value for a width over a token with a mode is one value (%s)", async (route) => {
    const raw = { modes: density, breakpoints, layout: { sizes: { s: { base: 10, modes: { density: { compact: 8 } } } } }, brands: { acme: { layout: { sizes: { s: { at: { md: 31 } } } } } } };
    const at = (brand: string | undefined, attrs: Record<string, string>, width: number) => shown(raw, "--df-sizes-s", { ...(brand && { brand }), attrs, width, route });
    expect([await at("acme", {}, 768), await at("acme", compact, 768), await at("acme", roomy, 0), await at("acme", roomy, 768), await at(undefined, roomy, 768), await at(undefined, compact, 768)]).toEqual(["31px", "8px", "10px", "31px", "10px", "8px"]);
  });
  it.each(routes)("ladder steps win over the theme's for a width or for more modes (%s)", async (route) => {
    const raw = { modes: theme, breakpoints, colors: { grade: { base: "oklch(64% 0.1 250)", at: { md: "oklch(80% 0.12 20)" } }, l: { base: "oklch(64% 0.1 250)", ladder: true, modes: { theme: { dark: ref("colors.grade") } } } }, brands: { acme: { colors: { l: { base: "oklch(41% 0.1 300)", modes: { theme: { dark: "oklch(41% 0.1 300)" } } } } } } };
    const step = (width: number) => shown(raw, "--df-color-l-100", { brand: "acme", attrs: dark, width, route });
    const child = await made({ extends: { format: 2, ...raw, brands: undefined }, ...raw.brands.acme });
    const want = resolve(child.sheet, [{ attrs: dark }], { media: [], width: 768 }).get("--df-color-l-100");
    expect(want).toMatch(/ 300\)$/);
    expect([await step(0), await step(768)]).toEqual([want, want]);
  });
  it.each(routes)("a ladder a brand gives a reference keeps the palette's anchor, before and after the theme's ladder has a new seed (%s)", async (route) => {
    const brands = { acme: { colors: { l: ref("colors.x") } } };
    const raw = (seed: string) => ({ colors: { x: "oklch(80% 0.1 20)", l: { base: seed, ladder: true } }, brands });
    const first = raw("oklch(55% 0.15 250)");
    const next = { extends: { format: 2, ...first }, colors: { l: "oklch(25% 0.1 140)" } };
    const at = (t: R) => shown(t, "--df-color-l-600", { brand: "acme", route });
    expect(await at(next)).toBe(await at(first));
  });
  it("an island gives a token values in a mode the theme's token has none in", async () => {
    const raw = { modes: density, layout: { sizes: { s: 10 } }, brands: { acme: { layout: { sizes: { s: { modes: { density: { compact: 38 } } } } } } } };
    const at = (attrs: Record<string, string>) => shown(raw, "--df-sizes-s", { brand: "acme", attrs, route: "island" });
    expect([await at({}), await at(compact)]).toEqual(["10px", "38px"]);
  });
  it("an island says a token made from a changed one where the theme's has another value at a width, though their values without a width are the same", async () => {
    const colors = { paper: "#ffffff", night: "#111111", sea: { base: "#e0e0e0", at: { md: "#333333" }, modes: { theme: { dark: "#dddddd" } } }, fill: ref("colors.sea"), on: ref("colors.fill", { contrast: [ref("colors.paper"), ref("colors.night")] }) };
    const raw = { modes: theme, breakpoints, colors, brands: { acme: { colors: { fill: "#eeeeee" } } } };
    const on = async (brand: string | undefined, width: number) => shown(raw, "--df-color-on", { ...(brand && { brand }), attrs: { "data-df-theme": "light" }, width, route: "island" });
    const [night, paper] = [await on(undefined, 0), await on(undefined, 768)];
    expect(night).not.toBe(paper);
    expect([await on("acme", 0), await on("acme", 768)]).toEqual([night, night]);
  });
});

describe("a theme alone", () => {
  it("a live scale's px at a width that returns to the base", async () => {
    const raw = { modes: density, breakpoints, layout: { spacing: { base: 10, live: true, scale: { ratio: 1.25 }, at: { md: 12, lg: 10 } } } };
    const at = (token: string, width: number) => shown(raw, token, { width });
    expect([await at("--df-spacing-px", 768), await at("--df-spacing-px", 1024), await at("--df-spacing", 1024)]).toEqual(["12", "10", "10px"]);
  });
  it("a scale in two modes that returns to the base's ratio", async () => {
    const raw = { modes: { ...density, ...theme }, layout: { spacing: { base: 10, scale: { ratio: 1.25 }, modes: { theme: { dark: { base: 10, scale: { ratio: 2 }, modes: { density: { compact: { base: 20, scale: { ratio: 1.25 } } } } } } } } } };
    expect([await shown(raw, "--df-spacing-lg", { attrs: dark }), await shown(raw, "--df-spacing-lg", { attrs: { ...dark, ...compact } })]).toEqual(["20px", "25px"]);
  });
  it("a width in a mode entry takes the entry's ladder settings", async () => {
    const seed = "oklch(41% 0.1 300)";
    const raw = { modes: theme, breakpoints, colors: { l: { base: "oklch(64% 0.1 250)", ladder: true, modes: { theme: { dark: { base: "oklch(80% 0.1 20)", ladder: { anchor: 300 }, at: { md: seed } } } } } } };
    expect(await shown(raw, "--df-color-l-300", { attrs: dark, width: 768 })).toBe("oklch(0.41 0.1 300)");
  });
  it("a colour made from another at a width only has a derivations module", async () => {
    const { files } = await made({ breakpoints, colors: { ink: "#224466", c: { base: "#663300", at: { md: ref("colors.ink", { shift: 10 }) } } } });
    expect(files["derivations.js"]).toContain("colors.c");
  });
});
