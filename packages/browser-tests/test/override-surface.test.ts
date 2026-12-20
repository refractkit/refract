// M1.T6.S16 run 2 (ADR 0010 decision 1, R-OUT-4, "the override surface"): a source variable set by hand moves what reads it live and nothing else. Set inline on the root, `--df-colors-brand` moves its alias and the live derived colour over it
// (relative colour); `--df-layout-spacing` moves the steps of a `live` scale and an alias of one of them; a plain scale's steps (resolved) and a colour resolved from a seed (a ladder step) stay. In three engines; the oracle is the model's value
// (for the scale: the step's factor on the new seed) or the engine's own reading of the literal the variable now holds.
import { describe, expect, it } from "vitest";
import { built } from "../src/fixture.ts";
import { ENGINES, withPage } from "../src/index.ts";
import { pageOf } from "../src/worked.ts";

const theme = {
  format: 2,
  colors: {
    brand: { base: "oklch(56% 0.2 295)", live: true },
    link: { ref: "colors.brand" },
    brandSoft: { ref: "colors.brand", modifiers: [{ alpha: 0.5 }] },
    fixed: { base: "oklch(56% 0.2 160)", ladder: true },
  },
  layout: {
    spacing: { base: 6, live: true, scale: { sm: 2, md: 4 } },
    gutters: { base: 6, scale: { sm: 2, md: 4 } },
    sizes: { base: 1, pad: { ref: "layout.spacing.md" }, gap: { ref: "layout.gutters.md" } },
  },
};
const NEW_BRAND = "oklch(70% 0.1 200)";
const NEW_FIXED = "oklch(40% 0.1 20)";

describe("the override surface: a changed variable moves what reads it live", () => {
  it("prints the forms the check means to test", async () => {
    const sheet = await built(theme, "df");
    expect(sheet.css).toMatch(/--df-colors-brand-soft: oklch\(from var\(--df-colors-brand\) l c h \/ 0\.5\)/); // a live derived colour
    expect(sheet.css).toMatch(/--df-layout-spacing-md: calc\(/); // a live step
    expect(sheet.css).toMatch(/--df-layout-gutters-md: 24px/); // a plain step, resolved (6 x 4)
    expect(sheet.css).toMatch(/--df-colors-link: var\(--df-colors-brand\)/); // an alias
  });
  describe.each(ENGINES)("%s", (engine) => {
    it("the alias, the live derived colour and the live scale steps move; the plain steps and the resolved ladder step stay", async () => {
      const sheet = await built(theme, "df");
      const v = (p: string): string => sheet.core.variableName(p, { prefix: "df" });
      const px = (p: string): number => (sheet.core.entryAt(sheet.model, p, {})!.value as { value: number }).value;
      const colours = ["colors.brand", "colors.link", "colors.brandSoft", "colors.fixed", "colors.fixed.500"];
      const lengths = ["layout.spacing.sm", "layout.spacing.md", "layout.sizes.pad", "layout.gutters.sm", "layout.gutters.md", "layout.sizes.gap"];
      const read = (page: Parameters<Parameters<typeof withPage>[2]>[0], set: Record<string, string>) =>
        page.evaluate(([vars, cols, lens, sets]) => {
          const root = document.documentElement;
          for (const [k, x] of Object.entries(sets as Record<string, string>)) root.style.setProperty(k, x);
          const el = document.createElement("div");
          document.body.appendChild(el);
          const c: Record<string, string> = {}, l: Record<string, string> = {};
          for (const [p, name] of Object.entries(vars as Record<string, string>)) {
            el.style.cssText = "";
            if ((cols as string[]).includes(p)) { el.style.backgroundColor = `var(${name})`; c[p] = getComputedStyle(el).backgroundColor; }
            if ((lens as string[]).includes(p)) { el.style.width = `var(${name})`; l[p] = getComputedStyle(el).width; }
          }
          const lit = (text: string): string => { const r = document.createElement("div"); document.body.appendChild(r); r.style.backgroundColor = text; const o = getComputedStyle(r).backgroundColor; r.remove(); return o; };
          return { c, l, lit: { brand: lit((sets as Record<string, string>)["brand"] ?? ""), soft: lit(`oklch(from ${(sets as Record<string, string>)["brand"] ?? "red"} l c h / 0.5)`) } };
        }, [Object.fromEntries([...colours, ...lengths].map((p) => [p, v(p)])), colours, lengths, set] as const);
      const out = await withPage(engine, pageOf(sheet.css, ""), async (page) => {
        const before = await read(page, {});
        const after = await read(page, { [v("colors.brand")]: NEW_BRAND, [v("layout.spacing")]: "12px", [v("colors.fixed")]: NEW_FIXED, brand: NEW_BRAND });
        return { before, after };
      });
      const { before, after } = out;
      // colours: the alias and the live derived colour read the new seed; the seed itself reads it; the ladder step of `fixed` is resolved and stays
      expect(after.c["colors.brand"]).toBe(after.lit.brand);
      expect(after.c["colors.link"]).toBe(after.lit.brand);
      expect(after.c["colors.brandSoft"]).toBe(after.lit.soft);
      expect(after.c["colors.brand"]).not.toBe(before.c["colors.brand"]);
      expect(after.c["colors.fixed.500"]).toBe(before.c["colors.fixed.500"]);
      expect(after.c["colors.fixed"]).not.toBe(before.c["colors.fixed"]); // the seed variable itself reads what was set
      // lengths: a live step is the seed times its factor (the model's: step / seed), its alias follows; a plain step and its alias stay
      const f = (step: string): number => px(step) / px("layout.spacing");
      const want = (n: number): string => `${Math.round(n * 1e3) / 1e3}px`;
      const num = (s: string): string => want(parseFloat(s));
      expect(num(before.l["layout.spacing.md"]!)).toBe(want(px("layout.spacing.md")));
      expect(num(after.l["layout.spacing.sm"]!)).toBe(want(f("layout.spacing.sm") * 12));
      expect(num(after.l["layout.spacing.md"]!)).toBe(want(f("layout.spacing.md") * 12));
      expect(after.l["layout.sizes.pad"]).toBe(after.l["layout.spacing.md"]);
      expect(after.l["layout.spacing.md"]).not.toBe(before.l["layout.spacing.md"]);
      for (const p of ["layout.gutters.sm", "layout.gutters.md", "layout.sizes.gap"]) expect(after.l[p], p).toBe(before.l[p]);
    });
  });
});
