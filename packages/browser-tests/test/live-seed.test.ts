// M1.T4.S11 part 1, item 2 (ADR 0001 goal 2, ADR 0003 decisions 4 and 9; P1 step 11 fixture 10): a live seed set by hand moves what reads it live, and none of its resolved colours; it is followed on the root and on a brand element only.
// Theme `lv`: a live seed `brand` (with a ladder), its alias `accent`, `adjust` (a shift) and `alpha` over the alias, a `color-mix()` join of the alias and a theme-moded surface (`wash`), a tone table of aliases (`fill`), and the same shapes over a
// resolved seed (`fixed`, `second`, `secondHover`), a brand `y` that sets the live seed. The seed's variable is set by hand (inline, an unlayered :root rule) on the root, a plain wrapper, a theme element, a tone element, a brand element and a wrapper in a brand.
// The oracle is the model: each token is read in the engine and set against the value of the model built with the old seed and the model built with the new one (the engine's own parse of both texts, ΔE OK x 100): it follows when it is nearer the new, stays when it is nearer the old.
import { describe, expect, it } from "vitest";
import { attempt, built } from "../src/fixture.ts";
import type { Sheet } from "../src/fixture.ts";
import { deltaE, parseComputed } from "../src/colour.ts";
import { ENGINES, withPage } from "../src/index.ts";
import { inForce, markup } from "../src/sections.ts";
import type { Attrs, Section } from "../src/sections.ts";
import { pageOf } from "../src/worked.ts";

/** A live colour is the browser's: relative colour keeps the seed's chroma where the build's resolved value lowers it to fit sRGB (the build's `value.live-drift` warning, 2.7 to 3.3 on the derived tokens read here), so the nearer expectation is held to 5, not to the 0.05 of resolved colours (ADR 0001 section 3: reported, not tested). */
const LIVE_DRIFT = 5;
const NEW = "oklch(0.6461 0.1714 330)"; // by hand: the same lightness and chroma, another hue, so ladder steps of the new seed equal the old ladder's lightness steps
const NEW_Y = "oklch(0.4582 0.1533 20)"; // by hand on a brand element: brand y's own lightness and chroma, another hue
const FIXED_NEW = "oklch(0.5432 0.1359 250)";

interface Seeds {
  brand?: string;
  y?: string;
  fixed?: string;
  live?: boolean;
}
const themeOf = ({ brand = "#00aa55", y = "#0055aa", fixed = "#aa5500", live = true }: Seeds = {}): Record<string, unknown> => ({
  format: 2,
  modes: { theme: ["light", "dark"], tone: ["accent", "danger"] },
  colors: {
    brand: { base: brand, ...(live && { live: true, ladder: true }) },
    accent: { ref: "colors.brand" }, // an alias
    accentHover: { ref: "colors.accent", modifiers: [{ shift: -10 }] }, // adjust
    accentSoft: { ref: "colors.accent", modifiers: [{ alpha: 0.5 }] }, // alpha
    surface: { base: "#ffffff", modes: { theme: { dark: "#111111" } } },
    wash: { join: ["color-mix(in oklch, ", { ref: "colors.accent" }, " 50%, ", { ref: "colors.surface" }, ")"] }, // live mixed with a moded resolved colour
    fixed,
    second: { ref: "colors.fixed" }, // the same shapes over a resolved seed
    secondHover: { ref: "colors.second", modifiers: [{ shift: -10 }] },
    fill: { base: { ref: "colors.accent" }, modes: { tone: { danger: { ref: "colors.fixed" } } } }, // a tone table of aliases
  },
  brands: { y: { colors: { brand: y } } },
});

/** The CSS text of a token's value for the modes in force: the model's, and for the `color-mix()` join (which the model holds no value for) the mix written over the model's alias and surface. */
function textOf(sheet: Sheet, path: string, combo: Record<string, string | boolean>): string {
  const spell = (p: string): string => sheet.core.spell(sheet.core.entryAt(sheet.model, p, combo)!.value!, "oklch");
  return path === "colors.wash" ? `color-mix(in oklch, ${spell("colors.accent")} 50%, ${spell("colors.surface")})` : spell(path);
}

type Verdict = "follows" | "stays";
interface Case {
  name: string;
  chain: Attrs[];
  /** Where the variable is set: the root, or an element of the chain. */
  at: "html" | number;
  /** `inline` (a style attribute) or an unlayered `:root` rule. */
  how?: "inline" | "rule";
  seed: "brand" | "fixed" | "y";
  /** The tokens read, with what each does (the records: ADR 0003 decision 9 and goal 2). */
  expect: Record<string, Verdict>;
}
const TREE: Record<string, Verdict> = { "colors.brand": "follows", "colors.brand.300": "follows", "colors.brand.400": "follows", "colors.accent": "follows", "colors.accentHover": "follows", "colors.accentSoft": "follows", "colors.wash": "follows", "colors.fill": "follows" };
const ONLY_SEED = (tokens: Record<string, Verdict>): Record<string, Verdict> => Object.fromEntries(Object.entries(tokens).map(([k]) => [k, k === "colors.brand" ? "follows" : "stays"]));
const NO_LADDER = (tokens: Record<string, Verdict>): Record<string, Verdict> => Object.fromEntries(Object.entries(tokens).filter(([k]) => !k.startsWith("colors.brand.")));
const STAYS = (tokens: Record<string, Verdict>): Record<string, Verdict> => Object.fromEntries(Object.entries(tokens).map(([k]) => [k, "stays" as const]));
const RESOLVED: Record<string, Verdict> = { "colors.fixed": "follows", "colors.second": "follows", "colors.secondHover": "stays" };

const CASES: Case[] = [
  // the root: the live tree follows, inline or by an unlayered rule, also read inside a theme element and a tone element
  { name: "root, inline", chain: [], at: "html", seed: "brand", expect: TREE },
  { name: "root, unlayered :root rule", chain: [], at: "html", how: "rule", seed: "brand", expect: TREE },
  { name: "root, read inside a dark element", chain: [{ theme: "dark" }], at: "html", seed: "brand", expect: TREE },
  { name: "root, read inside a tone element", chain: [{ tone: "accent" }], at: "html", seed: "brand", expect: TREE },
  // not the root: the seed follows, what reads it stays (the dependents were computed on an ancestor)
  { name: "a plain wrapper", chain: [{}], at: 0, seed: "brand", expect: ONLY_SEED(TREE) },
  { name: "a theme element (its block re-declares the surface and the mix)", chain: [{ theme: "dark" }], at: 0, seed: "brand", expect: ONLY_SEED(TREE) },
  { name: "a tone element (its block re-declares the fill)", chain: [{ tone: "accent" }], at: 0, seed: "brand", expect: ONLY_SEED(TREE) },
  { name: "the default brand's element, by hand (its block re-declares the tree)", chain: [{ brand: "default" }], at: 0, seed: "brand", expect: TREE },
  // brand y: its block sets the seed and re-declares the live tree on its element
  { name: "brand y, nothing by hand: its own values", chain: [{ brand: "y" }], at: "html", seed: "y", expect: STAYS(NO_LADDER(TREE)) },
  { name: "brand y, by hand on the brand element", chain: [{ brand: "y" }], at: 0, seed: "y", expect: NO_LADDER(TREE) },
  { name: "a wrapper inside brand y", chain: [{ brand: "y" }, {}], at: 1, seed: "y", expect: ONLY_SEED(NO_LADDER(TREE)) },
  // a resolved seed: the root moves its alias and nothing derived
  { name: "a resolved seed, root", chain: [], at: "html", seed: "fixed", expect: RESOLVED },
  { name: "a resolved seed, wrapper", chain: [{}], at: 0, seed: "fixed", expect: { "colors.fixed": "follows", "colors.second": "stays", "colors.secondHover": "stays" } },
];
/** The control: the same theme with the seed not live (and no ladder): at the root the aliases follow and the derived tokens stay. */
const CONTROL: Case[] = [{ name: "not live, root", chain: [], at: "html", seed: "brand", expect: { "colors.brand": "follows", "colors.accent": "follows", "colors.accentHover": "stays", "colors.accentSoft": "stays", "colors.fill": "follows" } }];

const VARIABLE = (sheet: Sheet, seed: Case["seed"]): string => sheet.core.variableName(seed === "fixed" ? "colors.fixed" : "colors.brand", { prefix: "lv" });
const SEED_VALUE = { brand: NEW, y: NEW_Y, fixed: FIXED_NEW } as const;

interface Row {
  path: string;
  old: string;
  fresh: string;
  verdict: Verdict;
  variable: string;
}
/** What the case's page shows, per engine: for each token the engine's computed colour of `var(--token)` and the computed colours of the old and the new expectation. */
async function read(engine: (typeof ENGINES)[number], sheet: Sheet, c: Case, rows: Row[], value: string): Promise<{ engine: string; old: string; fresh: string }[]> {
  const section: Section = { name: "s", chain: c.chain };
  const variable = VARIABLE(sheet, c.seed);
  return withPage(engine, pageOf(sheet.css, markup(sheet, [section]), "<style>*{transition:none!important}</style>"), (page) =>
    page.evaluate(([cs, varName, value, texts]) => {
      const at = (cs as { at: "html" | number }).at;
      const target = at === "html" ? document.documentElement : (document.querySelector(`[data-lvl="s:${at}"]`) as HTMLElement);
      let sheetEl: HTMLStyleElement | undefined;
      if ((cs as { how?: string }).how === "rule") {
        sheetEl = document.createElement("style");
        sheetEl.textContent = `:root { ${varName as string}: ${value as string}; }`;
        document.head.appendChild(sheetEl);
      } else target.style.setProperty(varName as string, value as string);
      const el = document.querySelector('[data-sec="s"]') as HTMLElement;
      const ref = document.createElement("div");
      document.body.appendChild(ref);
      const bg = (e: HTMLElement, v: string): string => {
        e.style.setProperty("background-color", v);
        // a literal the engine drops would read as transparent on both sides: refused loudly (parseComputed throws on this text)
        const r = e.style.getPropertyValue("background-color") === "" ? "REFUSED " + v : getComputedStyle(e).getPropertyValue("background-color");
        e.style.removeProperty("background-color");
        return r;
      };
      const out = (texts as { variable: string; old: string; fresh: string }[]).map((t) => ({ engine: bg(el, `var(${t.variable})`), old: bg(ref, t.old), fresh: bg(ref, t.fresh) }));
      ref.remove();
      sheetEl?.remove();
      return out;
    }, [{ at: c.at, how: c.how }, variable, value, rows.map((r) => ({ variable: r.variable, old: r.old, fresh: r.fresh }))] as const),
  );
}

/** The rows of a case: the model's expectation under the old seed and under the new one, for the modes in force on the probe. */
function rowsOf(old: Sheet, fresh: Sheet, c: Case): Row[] {
  const combo = inForce(old, { scheme: "light", contrast: "no-preference" }, {}, c.chain);
  return Object.entries(c.expect).map(([path, verdict]) => ({ path, verdict, variable: old.core.variableName(path, { prefix: "lv" }), old: textOf(old, path, combo), fresh: textOf(fresh, path, combo) }));
}

/** Seeds of the model that stands for "the seed set by hand". */
const freshSeeds = (seed: Case["seed"]): Seeds => (seed === "brand" ? { brand: NEW } : seed === "y" ? { y: NEW_Y } : { fixed: FIXED_NEW });

describe("the build's errors for a live tree", () => {
  it("a contrast pick in a live tree is value.function-live, a live seed with a table is value.live-table, each with its path", async () => {
    const base = themeOf() as { colors: Record<string, unknown> };
    const pick = await attempt({ ...base, colors: { ...base.colors, accentText: { ref: "colors.accent", modifiers: [{ contrast: ["#ffffff", "#000000"] }] } } }, "lv");
    expect(pick.errors.map((m) => [m.code, m.path])).toEqual([["value.function-live", "colors.accentText.modifiers[0].contrast"]]);
    expect(pick.errors[0]!.fix).toBe("drop `live` from the seed, or write the pick as a literal or a ref() to a fixed colour");
    const tabled = await attempt({ ...base, colors: { ...base.colors, brand: { base: "#00aa55", live: true, modes: { theme: { dark: "#55ffaa" } } } } }, "lv");
    expect(tabled.errors.map((m) => [m.code, m.path])).toEqual([["value.live-table", "colors.brand.modes.theme"]]);
  });
  it("the sheet prints the tree as relative colour over the seed's variable, and the build lists it", async () => {
    const a = await attempt(themeOf(), "lv");
    expect(a.errors).toEqual([]);
    expect(a.sheet!.css).toContain("--lv-colors-accent-hover: oklch(from var(--lv-colors-accent) calc(l + -0.1) c h);");
    expect(a.sheet!.css).toContain("--lv-colors-wash: color-mix(in oklch, var(--lv-colors-accent) 50%, var(--lv-colors-surface));");
    expect(a.sheet!.css).toContain("--lv-colors-second-hover: oklch(0.4432 0.1109 54.1467);"); // a resolved seed prints finished colours
    expect(a.sheet!.css).toMatch(/\[data-lv-brand="y"\] \{\n {4}--lv-colors-brand: oklch\(0\.4582 0\.1533 255\.4427\);/); // the brand block sets the seed's variable
  });
});

/** One way to run the cases: the seeds the page's theme starts with, the seed set by hand and the theme built with it (the model that stands for it), and the nearest-expectation bound per token. */
interface Variant {
  name: string;
  old: Seeds;
  fresh: (seed: Case["seed"]) => { seeds: Seeds; value: string };
  tolerance: (path: string) => number;
}
/** A resolved colour or an alias is exact (0.5); the live rows that move lightness through a relative colour or a ladder step differ from the resolved model by the sRGB mapping (the build's `value.live-drift`, 2.7 to 3.3 here). */
const DRIFTING = new Set(["colors.accentHover", "colors.brand.300", "colors.brand.400"]);
const GAMUT: Variant = {
  name: "the seeds of the worked fixture (out of sRGB once a lightness moves)",
  old: {},
  fresh: (seed) => ({ seeds: freshSeeds(seed), value: SEED_VALUE[seed] }),
  tolerance: (p) => (DRIFTING.has(p) ? LIVE_DRIFT : 0.5),
};
/** One in-gamut seed (low chroma, so a lightness step keeps it inside sRGB): no drift, every row held to 0.5. */
const IN_GAMUT: Variant = {
  name: "one in-gamut seed",
  old: { brand: "oklch(0.7 0.08 150)" },
  fresh: () => ({ seeds: { brand: "oklch(0.7 0.08 330)" }, value: "oklch(0.7 0.08 330)" }),
  tolerance: () => 0.5,
};

/** Reads each case and returns the problems: the verdict against the records, the nearer expectation within the variant's bound, and the alpha of the nearer expectation. */
async function verify(engine: (typeof ENGINES)[number], v: Variant, cases: Case[], live = true): Promise<{ bad: string[]; reads: number }> {
  const old = await built(themeOf({ ...v.old, live }), "lv");
  const bad: string[] = [];
  let reads = 0;
  for (const c of cases) {
    const f = v.fresh(c.seed);
    const rows = rowsOf(old, await built(themeOf({ ...f.seeds, live }), "lv"), c);
    const got = await read(engine, old, c, rows, f.value);
    rows.forEach((r, i) => {
      const g = got[i]!;
      const [e, o, n] = [parseComputed(g.engine), parseComputed(g.old), parseComputed(g.fresh)];
      const dOld = deltaE(e, o), dNew = deltaE(e, n), apart = deltaE(o, n);
      reads++;
      const where = `${v.name} / ${c.name}: ${r.path} (engine ${g.engine}, old ${g.old}, new ${g.fresh})`;
      // the two expectations must be far enough apart to tell, except where the token does not depend on the seed there (the fill of a danger tone is the resolved seed)
      if (apart < 5) return bad.push(`${where}: the old and the new expectation are ${apart.toFixed(1)} apart: the case cannot tell`);
      const verdict: Verdict = dNew < dOld ? "follows" : "stays";
      if (verdict !== r.verdict) bad.push(`${where}: ${verdict}, the records say ${r.verdict}`);
      const nearer = verdict === "follows" ? n : o;
      if (Math.min(dOld, dNew) > v.tolerance(r.path)) bad.push(`${where}: ${Math.min(dOld, dNew).toFixed(2)} from the nearer expectation, over ${v.tolerance(r.path)}`);
      if (Math.abs(e.alpha - nearer.alpha) > 0.01) bad.push(`${where}: alpha ${e.alpha} against ${nearer.alpha}`);
    });
  }
  return { bad, reads };
}

describe.each(ENGINES)("a seed set by hand, %s", (engine) => {
  it("per case, every token follows or stays as the records say; resolved colours and aliases are within 0.5 of the expectation, the live rows that move lightness within the reported drift", async () => {
    const r = await verify(engine, GAMUT, CASES);
    expect(r.reads).toBeGreaterThan(70);
    expect(r.bad).toEqual([]);
  });
  it("with one in-gamut seed the live rows have no drift: every row of the root cases within 0.5, alpha included", async () => {
    const r = await verify(engine, IN_GAMUT, CASES.filter((c) => c.seed === "brand" && c.at === "html"));
    expect(r.reads).toBeGreaterThan(20);
    expect(r.bad).toEqual([]);
  });
  it("the control (the seed not live): at the root the aliases follow and the derived tokens stay, every row within 0.5", async () => {
    const r = await verify(engine, { ...GAMUT, tolerance: () => 0.5 }, CONTROL, false);
    expect(r.reads).toBeGreaterThan(3);
    expect(r.bad).toEqual([]);
  });
});
