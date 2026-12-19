// M1.T4.S11 part 1, item 3 (ADR 0003 decision 1, open point 9; P1 step 11 fixture 6, step 14a): an on/off mode bound to `prefers-contrast: more` (Q858), `theme` light/dark/dim bound to `prefers-color-scheme` with a `scheme` map, an on/off mode with no
// binding, and `tone`, built by the library and read in three engines. Pages are the OS (colour scheme x contrast) x the attributes of the root; sections are on, off, on > off > on, nested orders, dim inside dark and the six orders of on, dim, danger.
// Every colour token of every section is read through `var()` in the engine and set against the model's value for the modes in force (`core.entryAt`), and the used `color-scheme` of every section is read from the `Canvas` system colour.
//
// Where the decided sheet differs from fixture 6: (1) an on/off mode is bound by `bind: { true: query }`, on while the query holds and no attribute is set (the same sheet as Phase 0); (2) the root prints one `color-scheme` (the default value's
// scheme) and each bound block its own value's, the one print of Phase 0's two that the record kept; (3) tokens are resolved colours, not relative colours; (4) a two-source mix is a `join` of `color-mix()` the model holds no value for, so the mix is
// not read here (the model is the oracle); a derivation over a moded alias folds instead.
import { describe, expect, it } from "vitest";
import { attempt, built } from "../src/fixture.ts";
import type { Sheet } from "../src/fixture.ts";
import { ENGINES, withPage } from "../src/index.ts";
import { colourProbes, markup, mismatches, setRoot } from "../src/sections.ts";
import type { Attrs, Os, Section } from "../src/sections.ts";
import { pageOf } from "../src/worked.ts";

const theme = {
  format: 2,
  modes: {
    theme: { values: ["light", "dark", "dim"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark", dim: "dark" } },
    "more-contrast": { values: [true], bind: { true: "(prefers-contrast: more)" } }, // an on/off mode bound to the OS (Q858)
    dense: [true],
    tone: ["accent", "danger"],
  },
  colors: {
    accent: { base: "oklch(0.6 0.2 250)", modes: { theme: { dark: "oklch(0.7 0.18 250)", dim: "oklch(0.66 0.14 250)" } } },
    danger: { base: "oklch(0.6 0.22 25)", modes: { theme: { dark: "oklch(0.7 0.2 25)" } } }, // dim is unlisted: the base
    surface: { base: "#ffffff", modes: { theme: { dark: "#111111", dim: "#2a2a33" } } },
    border: { base: "#c8c8c8", modes: { "more-contrast": { true: "#000000" } } }, // a table on the bound on/off mode
    ink: { ref: "colors.surface", modifiers: [{ contrast: ["#ffffff", "#000000"] }] },
    line: { base: { ref: "colors.border" }, modes: { dense: { true: { ref: "colors.ink" } } } }, // an on/off table of aliases
    fill: { base: { ref: "colors.accent" }, modes: { tone: { danger: { ref: "colors.danger" } } } }, // a tone table of aliases
    fillStrong: { base: { ref: "colors.fill", modifiers: [{ shift: -5 }] }, modes: { dense: { true: { ref: "colors.fill", modifiers: [{ shift: -20 }] } } } }, // derivations in an on/off table, over a tone table
    edge: { ref: "colors.line", modifiers: [{ alpha: 0.5 }] }, // a derivation over an alias moded on dense, contrast and theme: folded per combination
    solid: { base: "#336699", modes: { dense: { true: "#993366" } } }, // an on/off table of literals
  },
};

const S = (name: string, ...chain: Attrs[]): Section => ({ name, chain });
const orders = (items: Attrs[]): Attrs[][] => (items.length <= 1 ? [items] : items.flatMap((x, i) => orders([...items.slice(0, i), ...items.slice(i + 1)]).map((r) => [x, ...r])));
const ON = { dense: "" }, OFF = { dense: "false" }, DIM = { theme: "dim" }, DANGER = { tone: "danger" };
const SECTIONS: Section[] = [
  S("plain"),
  S("on", ON), S("off", OFF), S("on-off-on", ON, OFF, ON), S("off-on", OFF, ON), S("on-on", ON, ON), S("on-off", ON, OFF),
  S("dim", DIM), S("dark-dim", { theme: "dark" }, DIM), S("dim-light", DIM, { theme: "light" }), S("dark-light-dark", { theme: "dark" }, { theme: "light" }, { theme: "dark" }),
  S("more", { "more-contrast": "" }), S("normal", { "more-contrast": "false" }), S("more-normal", { "more-contrast": "" }, { "more-contrast": "false" }), S("normal-more", { "more-contrast": "false" }, { "more-contrast": "" }), S("more-off-more", { "more-contrast": "" }, { "more-contrast": "false" }, { "more-contrast": "" }),
  S("on+more", { dense: "", "more-contrast": "" }, { theme: "dark" }), S("dark-in-on-in-more", { "more-contrast": "" }, ON, { theme: "dark" }),
  S("dim-in-danger-in-dark", { theme: "dark" }, DANGER, DIM),
  ...orders([ON, DIM, DANGER]).map((o, i) => S(`order${i}`, ...o)),
  S("one-element", { dense: "", theme: "dim", tone: "danger" }),
];
const NO_MOTION = "<style>*{transition:none!important}</style>";
const OSES: Os[] = (["light", "dark"] as const).flatMap((scheme) => (["no-preference", "more"] as const).map((contrast) => ({ scheme, contrast })));
const ROOTS: Attrs[] = [{}, { theme: "dark" }, { theme: "light" }, { "more-contrast": "false" }, { "more-contrast": "" }, { dense: "" }, { dense: "false" }, { theme: "dim", dense: "", tone: "danger" }];

describe("what the build decides for this theme", () => {
  it("an on/off mode is bound by bind: { true: query }; any other key is an error naming the one value", async () => {
    const a = await attempt({ format: 2, modes: { dense: { values: [true], bind: { on: "(prefers-contrast: more)" } } }, colors: { ink: "#111111" } }, "sm");
    expect(a.errors.map((m) => [m.code, m.path])).toEqual([["build.mode-value-unknown", "modes.dense.bind.on"]]);
  });
  it("two modes that both declare scheme are an error (build.mode-scheme-twice)", async () => {
    const a = await attempt({ ...theme, modes: { ...theme.modes, appearance: { values: ["day", "night"], scheme: { day: "light", night: "dark" } } } }, "sm");
    expect(a.errors.map((m) => m.code)).toEqual(["build.mode-scheme-twice"]);
  });
  it("the sheet builds, binds more-contrast and theme, and prints one root scheme (the default's) and the bound value's in each bound block", async () => {
    const s = await built(theme, "sm");
    expect(s.css).toContain("@media (prefers-contrast: more) {\n    :root:not(:where([data-sm-more-contrast])) {");
    expect(s.css).toContain("@media (prefers-color-scheme: dark) {\n    :root:not(:where([data-sm-theme])) {");
    expect(s.css.match(/^ {6}color-scheme: dark;$/gm)).toHaveLength(1); // the bound block's, at its own depth
    expect(s.css.match(/^ {4}color-scheme: light;$/gm)).toHaveLength(2); // the root (the default value's scheme) and the light block; the contrast binding sets none
    expect(s.css.slice(s.css.indexOf("@media (prefers-contrast: more)"), s.css.indexOf("[data-sm-theme=\"light\"]"))).not.toContain("color-scheme");
    expect(SECTIONS.length).toBeGreaterThanOrEqual(25);
  });
});

/** The sheet of the theme with the `prefers-contrast: more` block removed: the oracle must see the difference. */
const withoutContrastBinding = (s: Sheet): Sheet => ({ ...s, css: s.css.replace(/ {2}@media \(prefers-contrast: more\) \{[\s\S]*?\n {2}\}\n\n/, "") });

async function run(engine: (typeof ENGINES)[number], sheet: Sheet, roots: Attrs[] = ROOTS, oses: Os[] = OSES): Promise<{ bad: string[]; checks: number; pages: number }> {
  const probes = colourProbes(sheet);
  const bad: string[] = [];
  let checks = 0, pages = 0;
  await withPage(engine, pageOf(sheet.css, markup(sheet, SECTIONS), NO_MOTION), async (page) => {
    for (const os of oses) {
      await page.emulateMedia({ colorScheme: os.scheme, contrast: os.contrast });
      // Firefox 148 restyles a loaded document for a changed prefers-contrast only on the next load (see the canary below); the other engines restyle at once, so only Firefox loads the page again
      if (engine === "firefox") await page.reload();
      // the engine takes the emulation: a binding test that ran against the wrong OS would be vacuous
      expect(await page.evaluate(() => [matchMedia("(prefers-color-scheme: dark)").matches, matchMedia("(prefers-contrast: more)").matches])).toEqual([os.scheme === "dark", os.contrast === "more"]);
      for (const html of roots) {
        await setRoot(page, sheet, html);
        const r = await mismatches(page, sheet, SECTIONS, probes, os, html, `OS ${os.scheme}/${os.contrast}, root ${JSON.stringify(html)}`);
        bad.push(...r.bad);
        checks += r.checks;
        pages++;
      }
    }
  });
  return { bad, checks, pages };
}

describe.each(ENGINES)("fixture 6 on the decided sheet, %s", (engine) => {
  it("every colour token and the used color-scheme of every section equals the model's value for the modes in force, on every page", async () => {
    const sheet = await built(theme, "sm");
    const r = await run(engine, sheet);
    expect(r.pages).toBe(OSES.length * ROOTS.length);
    expect(r.checks).toBe(SECTIONS.length * r.pages * (colourProbes(sheet).length + 1)); // every colour token and the scheme, on every section of every page
    expect(colourProbes(sheet).length).toBeGreaterThanOrEqual(10);
    expect(r.bad.slice(0, 20)).toEqual([]);
  });
  it("the check is not vacuous: without the prefers-contrast block the same pages differ", async () => {
    const sheet = await built(theme, "sm");
    const cut = withoutContrastBinding(sheet);
    expect(cut.css).not.toBe(sheet.css);
    const r = await run(engine, cut, [{}], [{ scheme: "light", contrast: "more" }]);
    expect(r.bad.length).toBeGreaterThan(0);
  });
  it("nor is the scheme read: with dim mapped to light in the sheet, the dim sections read the wrong canvas", async () => {
    const sheet = await built(theme, "sm");
    const wrong = { ...sheet, css: sheet.css.replace(/(\[data-sm-theme="dim"\] \{[^}]*color-scheme: )dark;/, "$1light;") };
    expect(wrong.css).not.toBe(sheet.css);
    const r = await run(engine, wrong, [{}], [{ scheme: "light", contrast: "no-preference" }]);
    expect(r.bad.filter((b) => b.includes("color-scheme")).length).toBeGreaterThan(0);
  });
});

describe("the Firefox reload is still needed (a canary)", () => {
  const bare = `<!doctype html><style>#a{color:rgb(9,9,9)} @media (prefers-contrast: more){ #a{color:rgb(1,2,3)} }</style><i id="a"></i>`;
  const colour = (page: import("playwright-core").Page): Promise<string> => page.evaluate(() => getComputedStyle(document.getElementById("a")!).color);
  it.each(ENGINES)("a bare page with one @media (prefers-contrast: more) rule, emulated after load: %s", async (engine) => {
    await withPage(engine, bare, async (page) => {
      await page.emulateMedia({ contrast: "more" });
      expect(await page.evaluate(() => matchMedia("(prefers-contrast: more)").matches)).toBe(true);
      // Firefox keeps the old style until the next load; when it restyles at once this fails and the reload above goes
      expect(await colour(page), engine).toBe(engine === "firefox" ? "rgb(9, 9, 9)" : "rgb(1, 2, 3)");
      await page.reload();
      expect(await colour(page)).toBe("rgb(1, 2, 3)");
    });
  });
});
