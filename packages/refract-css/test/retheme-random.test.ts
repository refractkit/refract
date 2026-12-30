// `retheme` against the build of the child theme it stands for: the forms where it once gave another value, each on a theme of its own, and random themes (retheme-random.ts).
import { describe, expect, it } from "vitest";
import { combos, trees, written } from "./brand-oracle.ts";
import type { R } from "./brand-oracle.ts";
import { parseSheets, resolve } from "./cascade.ts";
import type { El } from "./cascade.ts";
import { loadModule } from "./load-module.ts";
import { alike, compareRandom, Refused, tokensOf, tryBuild } from "./retheme-random.ts";

const ref = (path: string, ...modifiers: R[]): R => ({ ref: path, ...(modifiers.length > 0 && { modifiers }) });
const modes = { theme: ["light", "dark"], density: ["roomy", "compact"] };
const dark = (value: unknown): R => ({ theme: { dark: value } });
const paper = { paper: "#ffffff", night: "#111111" };
const [A, B, GREY] = ["oklch(52% 0.1 330)", "oklch(78% 0.1 60)", "oklch(60% 0.02 200)"];
const breakpoints = { md: 768, lg: 1024 };
/** `child`: what the child theme writes when it is not `seeds`; `brand`: the call is for a brand, and the seeds are written in it. */
interface Form { theme: R; seeds: R; child?: R; brand?: string; classes?: string[] }
const FORMS: Record<string, Form> = {
  "a brand's colour in a colour made from it in one mode, with a value for a width there": { theme: { breakpoints, modes: { tone: ["calm", "quiet"] }, colors: { c0: { base: "oklch(70% 0.12 250)" }, c1: { base: ref("colors.c0"), modes: { theme: { dark: { modes: { tone: { quiet: { at: { lg: ref("colors.c0") } } } } } } } }, c2: { base: "oklch(70% 0.12 140)", modes: { tone: { calm: { base: ref("colors.c0", { alpha: 0.5 }), at: { md: ref("colors.c1", { alpha: 0.5 }) } } } } } }, brands: { acme: { colors: { c0: { base: "oklch(42% 0.02 300)" } } } } }, seeds: { colors: { c2: "oklch(52% 0.03 330)" } }, child: { colors: { c2: { base: "oklch(52% 0.03 330)", modes: { tone: { calm: { base: "oklch(52% 0.03 330)" } } } } } } },
  "a brand's own value in a mode where the theme has one for a width, and a reference elsewhere": { theme: { breakpoints, modes: { density: ["roomy", "compact"] }, layout: { sizes: { box: 8, x: { base: 8, when: [{ if: { at: { max: "lg" } }, value: ref("layout.sizes.box") }], modes: { density: { roomy: { base: ref("layout.sizes.box") } } } } } }, brands: { acme: { layout: { sizes: { x: { modes: { density: { compact: 31 } } } } } } } }, seeds: { layout: { sizes: { x: 27 } } }, child: { layout: { sizes: { x: { base: 27, modes: { density: { roomy: 27, compact: 27 } } } } } }, brand: "acme" },
  "a brand points a colour with a dark value at another colour": {
    theme: { modes, colors: { ...paper, ink: { base: "oklch(48% 0.12 20)", modes: dark("oklch(84% 0.08 20)") } }, brands: { acme: { colors: { ink: ref("colors.night") } } } },
    seeds: { colors: { ink: [A, B] } },
    child: { colors: { ink: { base: A, modes: dark(B) } } },
  },
  "a ladder with an anchor of its own moves to a grey": {
    theme: { modes, colors: { ...paper, l: { base: "oklch(56% 0.12 20)", ladder: { anchor: 500 } } } },
    seeds: { colors: { l: GREY } },
  },
  "a mode entry with its own ladder settings, over a colour that varies by another mode": {
    theme: { modes, colors: { ...paper, c: { base: "oklch(70% 0.12 140)", modes: { density: { compact: "oklch(48% 0.12 250)" } } }, l: { base: "oklch(56% 0.12 20)", ladder: true, modes: dark({ base: ref("colors.c"), ladder: { anchor: 300 } }) } } },
    seeds: { colors: { c: [A, B] } },
    child: { colors: { c: { base: A, modes: { density: { compact: B } } } } },
  },
  "a ladder whose colour is a grey for a mode's default": {
    theme: { modes, colors: { ...paper, l: { base: "oklch(56% 0.12 20)", ladder: true, modes: { theme: { light: "oklch(48% 0.01 20)" } } } } },
    seeds: { colors: { l: A } },
    child: { colors: { l: { base: A, modes: { theme: { light: A } } } } },
  },
  "a ladder over a colour that has a value for a mode's default": {
    theme: { modes, colors: { ...paper, c: { base: "oklch(84% 0.12 20)", modes: { theme: { light: ref("colors.ink") } } }, ink: "oklch(32% 0.12 20)", l: { base: ref("colors.c"), ladder: true } } },
    seeds: { colors: { ink: "oklch(20% 0.1 330)" } },
  },
  "a brand's ladder has a colour where the theme's has a reference": {
    theme: { modes, colors: { ...paper, c: "oklch(56% 0.02 20)", l: { base: ref("colors.c"), ladder: true } }, brands: { acme: { colors: { l: "oklch(41% 0.11 300)" } } } },
    seeds: { colors: { l: "oklch(90% 0.1 60)" } },
    brand: "acme",
  },
  "a brand's ladder has a reference where the theme's has a colour": {
    theme: { modes, colors: { ...paper, l: { base: "oklch(48% 0.12 250)", ladder: true } }, brands: { acme: { colors: { l: ref("colors.night") } } } },
    seeds: { colors: { l: "oklch(80% 0.1 200)" } },
    brand: "acme",
  },
  "a brand points a scale at a token that varies by a mode": {
    theme: { modes, layout: { sizes: { s: { base: 10, modes: { density: { compact: 22 } } } }, spacing: { base: 16, scale: { ratio: 1.25 } } }, brands: { acme: { layout: { spacing: ref("layout.sizes.s") } } } },
    seeds: { layout: { spacing: { base: 7 } } },
  },
  "a scale whose value at a width is a mode's value": {
    theme: { modes, breakpoints, layout: { spacing: { base: 4, scale: { ratio: 1.4 }, at: { md: 10 }, modes: { density: { roomy: 12, compact: 10 } } } } },
    seeds: { layout: { spacing: { scale: { ratio: 1.3 } } } },
  },
  "a shadow of a colour that varies by a mode only through the one it refers to": {
    theme: {
      modes,
      breakpoints,
      colors: { ...paper, ink: "oklch(70% 0.08 250)", c1: { base: "oklch(32% 0.02 140)", modes: { density: { compact: "oklch(56% 0.12 20)" } } }, c2: { base: "oklch(48% 0.08 20)", modes: { theme: { light: ref("colors.c1"), dark: ref("colors.night", { alpha: 0.5 }) } } } },
      effects: { shadow: { one: { base: { offsetX: 0, offsetY: 1, blur: 2, color: ref("colors.c2", { alpha: 0.5 }) }, at: { md: { offsetX: 0, offsetY: 1, blur: 2, color: ref("colors.ink", { alpha: 0.2 }) } } } } },
    },
    seeds: { colors: { ink: A } },
  },
  "a part that fixes a mode": {
    theme: { modes, colors: { ...paper, ink: { base: "oklch(48% 0.12 20)", modes: dark("oklch(84% 0.08 20)") }, soft: ref("colors.ink", { alpha: 0.5 }) }, components: { night: { sets: { theme: "dark" } } } },
    seeds: { colors: { ink: [A, B] } },
    child: { colors: { ink: { base: A, modes: dark(B) } } },
    classes: ["df-night"],
  },
  "a scale over a product in one mode": {
    theme: { modes, layout: { sizes: { s: 8 }, spacing: { base: 4, scale: { lg: 2 }, modes: { density: { compact: ref("layout.sizes.s", { multiply: 2 }) } } } } },
    seeds: { layout: { sizes: { s: 13 } } },
  },
  "a colour made from another at a width only": {
    theme: { modes, breakpoints, colors: { ...paper, ink: "oklch(48% 0.12 20)", soft: ref("colors.ink", { alpha: 0.5 }), c: { base: "oklch(70% 0.12 140)", at: { md: ref("colors.ink", { shift: 10 }) } } } },
    seeds: { colors: { ink: A } },
  },
  "a mode value that is a value at a width only": {
    theme: { modes, breakpoints, colors: { ...paper, ink: "oklch(48% 0.12 20)", c: { base: "oklch(70% 0.12 140)", at: { md: ref("colors.ink") }, modes: dark("oklch(84% 0.08 20)") } } },
    seeds: { colors: { c: [A, B] } },
    child: { colors: { c: { base: A, modes: dark(B) } } },
  },
  "an attribute on a part that fixes the mode, inside a brand": {
    theme: { modes, colors: { ...paper, ink: { base: "oklch(48% 0.12 20)", modes: dark("oklch(84% 0.08 20)") } }, components: { night: { sets: { theme: "dark" } } }, brands: { acme: { colors: { ink: { modes: dark("oklch(90% 0.02 300)") } } } } },
    seeds: { colors: { ink: A } },
    child: { colors: { ink: { base: A, modes: dark(A) } } },
    classes: ["df-night"],
  },
  "an attribute on a part that fixes the default mode value, inside a brand": {
    theme: { modes, breakpoints, colors: { ...paper, ink: { base: "oklch(48% 0.12 20)", at: { md: "oklch(40% 0.12 20)" }, modes: dark("oklch(84% 0.08 20)") } }, components: { day: { sets: { theme: "light" } } }, brands: { acme: { colors: { ink: "oklch(41% 0.11 300)" } } } },
    seeds: { colors: { ink: A } },
    child: { colors: { ink: { base: A, modes: dark(A) } } },
    classes: ["df-day"],
  },
  ...Object.fromEntries(
    [undefined, "acme"].flatMap((brand): [string, Form][] => [
      [`a brand's value at a width for a length that is a reference, ${brand ?? "the page"}`, { theme: { breakpoints, layout: { sizes: { box: 12, x: { base: ref("layout.sizes.box"), at: { md: 10 } }, y: ref("layout.sizes.x", { multiply: 2 }) } }, brands: { acme: { layout: { sizes: { x: { at: { md: 16 } } } } } } }, seeds: { layout: { sizes: { box: 13 } } }, ...(brand !== undefined && { brand }) }],
      [`a brand's base and value at a width for a scale over a reference, ${brand ?? "the page"}`, { theme: { breakpoints, layout: { sizes: { box: 12 }, spacing: { base: ref("layout.sizes.box"), scale: { ratio: 1.25 }, at: { md: 10 } } }, brands: { acme: { layout: { spacing: { base: 14, at: { md: "1rem" } } } } } }, seeds: { layout: brand === undefined ? { sizes: { box: 13 } } : { spacing: { base: 9 } } }, ...(brand !== undefined && { brand }) }],
    ]),
  ),
};

/** The values a page shows after the call that are not the child theme's, in every combination of the modes, below and at each width, with the modes on the root and below it. */
async function wrongOf({ theme, seeds, child = seeds, brand, classes }: Form): Promise<string[]> {
  const files = await tryBuild({ format: 2, ...theme });
  const mod = await loadModule(files);
  const data = mod["data"] as R;
  const [after, want] = [parseSheets(tokensOf(files), mod["retheme"](seeds, brand === undefined ? undefined : { brand }).css as string), parseSheets(tokensOf(await tryBuild(brand === undefined ? { format: 2, extends: { format: 2, ...theme }, ...child } : { format: 2, ...theme, brands: { ...theme["brands"], [brand]: written(theme["brands"][brand], child) } })))];
  const out: string[] = [];
  for (const c of [{ name: "no attribute", attrs: {}, media: [] }, ...combos(data["modes"])]) {
    const e = Object.entries(c.attrs).map(([k, v]): El => ({ attrs: { [k]: v } }));
    const chains: El[][] = [[{ attrs: c.attrs }], [{ attrs: {} }, ...e], [{ attrs: {} }, ...e.reverse()]];
    if (theme["brands"] !== undefined) chains.push(...trees("acme", [], c.attrs).map((t) => t.chain));
    if (classes !== undefined) for (const root of [{}, ...(theme["brands"] === undefined ? [] : [{ "data-df-brand": "acme" }])] as Record<string, string>[]) chains.push([{ attrs: { ...root, ...c.attrs } }, { attrs: {}, classes }], [{ attrs: root }, { attrs: c.attrs, classes }]);
    for (const width of theme["breakpoints"] === undefined ? [0] : [0, 768, 1024])
      for (const chain of chains) {
        const [g, w] = [after, want].map((sheet) => resolve(sheet, chain, { media: c.media, width }));
        for (const [p, t] of Object.entries(data["tokens"] as R)) if (!alike(g!.get(t.variable), w!.get(t.variable))) out.push(`${p} (${c.name}, ${width}px, ${JSON.stringify(chain)}): ${g!.get(t.variable)}, a child theme has ${w!.get(t.variable)}`);
      }
  }
  return out;
}

describe("retheme gives what a child theme gives", () => {
  it.each(Object.keys(FORMS))("%s", async (name) => {
    const wrong = await wrongOf(FORMS[name]!);
    if (process.env["COUNT"] !== undefined) process.stderr.write(`COUNT ${wrong.length} ${name}\n`);
    expect([wrong.length, ...wrong.slice(0, 3)]).toEqual([0]);
  });
});

// RANDOM_THEMES and RANDOM_SEED run more of them, or one again: RANDOM_THEMES=1 RANDOM_SEED=<the seed a failure names>
describe("random themes, moved by random seeds, have the values of the child theme", () => {
  const count = Number(process.env["RANDOM_THEMES"] ?? 20), first = Number(process.env["RANDOM_SEED"] ?? 1);
  // without a number of themes also those that found a fault the first ones do not have
  const seeds = [...Array.from({ length: count }, (_, i) => first + i), ...(process.env["RANDOM_THEMES"] === undefined ? [53, 88, 106, 111, 122, 162, 520276, 810078, 810372, 810646, 811701] : [])];
  it(`${count} themes from seed ${first}`, { timeout: 600_000 }, async () => {
    let seen = 0, wrong = 0, refused = 0;
    const failed: string[] = [];
    for (const seed of seeds) {
      const r = await compareRandom(seed).catch((err: unknown) => {
        if (err instanceof Refused) return undefined;
        throw new Error(`seed ${seed}: ${String(err)}`);
      });
      if (r === undefined) { refused++; continue; }
      seen += r.seen;
      wrong += r.wrong.length;
      if (r.wrong.length > 0 && failed.length < 3) failed.push(`seed ${seed}: ${r.wrong.length} wrong, first ${r.wrong[0]}\n${JSON.stringify(r.theme)}`);
    }
    if (process.env["RANDOM_THEMES"] !== undefined) process.stderr.write(`${count} themes from seed ${first}: ${seen} values, ${wrong} wrong, ${refused} themes refused\n`);
    expect(seen).toBeGreaterThan(count * 1000);
    expect(refused).toBeLessThanOrEqual(Math.ceil(seeds.length / 25));
    expect([wrong, ...failed]).toEqual([0]);
  });
});
