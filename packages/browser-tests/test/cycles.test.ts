// M1.T4.S11 part 1, item 1 (ADR 0003 decision 5, "Cycles"; P1 step 11 fixture 9): a cycle only the union graph holds. The parent has `t -> u` (u a theme table of literals); the brand `x` has `u -> t` (t a theme table of literals).
// Each brand alone is acyclic; the union has `t -> u -> t`, which Firefox 148 and WebKit 26.4 make invalid on a printed sheet, silently and in part (Phase 0). So the build refuses it, with the code and the path; a theme with no back edge builds and is read in three engines.
import { describe, expect, it } from "vitest";
import { attempt, built } from "../src/fixture.ts";
import { ENGINES, withPage } from "../src/index.ts";
import { colourProbes, markup, mismatches, setRoot } from "../src/sections.ts";
import type { Attrs, Section } from "../src/sections.ts";
import { pageOf } from "../src/worked.ts";

const parent = {
  colors: {
    t: { ref: "colors.u" },
    u: { base: "#0000aa", modes: { theme: { dark: "#5555ff" } } },
    other: { base: "#00aa00", modes: { theme: { dark: "#55ff55" } } },
  },
};
const cycle = { format: 2, modes: { theme: ["light", "dark"] }, colors: parent.colors, brands: { x: { colors: { t: { base: "#aa0000", modes: { theme: { dark: "#ff5555" } } }, u: { ref: "colors.t" } } } } };
/** The control: the same theme with `u` a literal in `x` (no back edge). */
const control = { ...cycle, brands: { x: { colors: { t: { base: "#aa0000", modes: { theme: { dark: "#ff5555" } } }, u: { base: "#aa5500", modes: { theme: { dark: "#ffaa55" } } } } } } };

describe("the build refuses a union-graph cycle across a brand", () => {
  it("is the error ref.cycle, once, at the path the cycle closes on, naming the brand that writes the back edge", async () => {
    const a = await attempt(cycle, "cy");
    expect(a.sheet).toBeUndefined();
    expect(a.errors.map((m) => [m.code, m.path])).toEqual([["ref.cycle", "colors.t"]]);
    // the path of the cycle: each edge with the place that writes it (the theme's `t -> u`, the brand's `u -> t`), and the reason the union is the graph checked
    expect(a.errors[0]!.problem).toBe("colors.t reads colors.u in the theme; colors.u reads colors.t in brands.x: the theme and its brands together hold a cycle, though each alone may not");
  });
  it("each brand alone is acyclic: the parent builds, and the brand's own graph without the parent's edge builds", async () => {
    expect((await attempt({ format: 2, modes: { theme: ["light", "dark"] }, colors: parent.colors }, "cy")).errors).toEqual([]);
    expect((await attempt({ format: 2, modes: { theme: ["light", "dark"] }, colors: { ...parent.colors, t: "#aa0000" }, brands: { x: { colors: { u: { ref: "colors.t" } } } } }, "cy")).errors).toEqual([]);
  });
  it("the control (no back edge) builds, and the brand mode has both values", async () => {
    const s = await built(control, "cy");
    expect(s.model.context.modes["brand"]).toMatchObject({ values: ["default", "x"] });
  });
});

const S = (name: string, ...chain: Attrs[]): Section => ({ name, chain });
const X = { brand: "x" }, DEFAULT = { brand: "default" }, DARK = { theme: "dark" }, LIGHT = { theme: "light" };
const SECTIONS: Section[] = [
  S("plain"), S("x", X), S("dark", DARK), S("dark>x", DARK, X), S("x>dark", X, DARK), S("dark>default", DARK, DEFAULT), S("x>light", X, LIGHT), S("x>default", X, DEFAULT),
  S("light>dark>x", LIGHT, DARK, X), S("x>dark>default", X, DARK, DEFAULT), S("one-element", { brand: "x", theme: "dark" }),
];
const ROOTS: Attrs[] = [{}, X, DARK, { brand: "x", theme: "dark" }, { brand: "x", theme: "light" }];
const NO_MOTION = "<style>*{transition:none!important}</style>";

describe.each(ENGINES)("the control theme reads the model's values, %s", (engine) => {
  it("every colour token on every section (brand x theme, nested in every order) equals the model's value for the modes in force, 0 differences, OS light and dark", async () => {
    const sheet = await built(control, "cy");
    const probes = colourProbes(sheet);
    const bad: string[] = [];
    let checks = 0;
    for (const scheme of ["light", "dark"] as const)
      await withPage(engine, pageOf(sheet.css, markup(sheet, SECTIONS), NO_MOTION), async (page) => {
        for (const html of ROOTS) {
          await setRoot(page, sheet, html);
          const r = await mismatches(page, sheet, SECTIONS, probes, { scheme, contrast: "no-preference" }, html, `OS ${scheme}, root ${JSON.stringify(html)}`);
          bad.push(...r.bad);
          checks += r.checks;
        }
      }, { colorScheme: scheme });
    expect(probes.map((p) => p.path).sort()).toEqual(["colors.other", "colors.t", "colors.u"]);
    expect(checks).toBe(SECTIONS.length * ROOTS.length * 2 * (probes.length + 1)); // + the used color-scheme of each section (the theme mode maps light and dark)
    expect(bad).toEqual([]);
  });
});
