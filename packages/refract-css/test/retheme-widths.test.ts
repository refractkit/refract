// `retheme` in a theme whose tokens have a value per breakpoint (`at`): what it prints, for the page, for a selector, for a brand and through `apply`. That every token has a child theme's value at every width is retheme-child.test.ts, over the `widths` themes of retheme-fixtures.ts.
import { afterEach, describe, expect, it } from "vitest";
import { agree, combos, filesOf, written } from "./brand-oracle.ts";
import type { R } from "./brand-oracle.ts";
import { parseSheets, resolve, widthsOf } from "./cascade.ts";
import type { El } from "./cascade.ts";
import { loadModule } from "./load-module.ts";
import { BRANDS, FIXTURES } from "./retheme-fixtures.ts";

const T: R = { format: 2, breakpoints: { md: 768 }, typography: { fontSize: { base: 16, at: { md: 18 }, scale: { ratio: 1.25 } } }, layout: { sizes: { box: { base: 100, at: { md: 200 } }, half: { ref: "layout.sizes.box" } }, spacing: { base: 10, live: true, at: { md: 12 } }, gutters: { base: 5, live: true } } };
const BESIDE = "widths: beside a mode and inside one";
const SEEDS = { layout: { spacing: { base: [13, 9] }, gutters: { base: [17, 12] }, sizes: { inner: [88, 77] } } };
const tokensOf = (files: Record<string, string>): string => files["theme.css"]!.slice(0, files["theme.css"]!.indexOf("\n}\n", files["theme.css"]!.indexOf("@layer refract.tokens {")) + 3);
/** The tokens that differ from the wanted sheet on the last element of each chain, at every width, with every mode written as an attribute. */
function wrong(data: R, got: string[], want: string, chains: (attrs: Record<string, string>) => El[][]): string[] {
  const [g, w] = [parseSheets(...got), parseSheets(want)];
  const out: string[] = [];
  for (const width of widthsOf(g, w))
    for (const c of combos(data["modes"]).filter((x) => !x.name.includes("system")))
      for (const chain of chains(c.attrs)) {
        const [a, b] = [resolve(g, chain, { media: [], width }), resolve(w, chain, { media: [], width })];
        for (const [p, t] of Object.entries(data["tokens"] as R)) if (!agree(a.get(t.variable), b.get(t.variable))) out.push(`${p} (${c.name}, ${width}px): ${a.get(t.variable)}, wanted ${b.get(t.variable)}`);
      }
  return out;
}
const card = (attrs: Record<string, string> = {}): El => ({ classes: ["card"], attrs });

describe("retheme keeps the values a token has per width", () => {
  it("prints a width block with the values that are another there, in the sheet's form; what reads a token through var() is not said again", async () => {
    const { retheme } = await loadModule(await filesOf(T));
    expect(retheme({ layout: { sizes: { box: 120 } } }).css).toBe("@layer refract.scopes.runtime {\n  :root {\n    --df-sizes-box: 120px;\n    --df-sizes-half: var(--df-sizes-box);\n  }\n\n  @media (width >= 768px) {\n    :root {\n      --df-sizes-box: 200px;\n    }\n  }\n}\n");
    const text = retheme({ typography: { fontSize: { base: 20 } } }).css as string;
    expect(text.slice(0, text.indexOf("@media"))).toContain("--df-text: 1.25rem;");
    expect(text.slice(text.indexOf("@media"))).toContain("--df-text: 1.125rem;");
    expect(retheme({}).css).toBe("");
  });
  it("vars holds no seed with a value per width: an inline style would win over it", async () => {
    const { retheme } = await loadModule(await filesOf(T));
    expect(retheme({ layout: { spacing: 11, gutters: 6 } }).vars).toEqual({ "--df-gutter": "6px" });
  });
  it("a value for a width is refused, with what to do", async () => {
    const { retheme } = await loadModule(await filesOf(T));
    expect(() => retheme({ typography: { fontSize: { base: 20, at: { md: 22 } } } })).toThrow('retheme: "typography.fontSize.at.md" is a value for a width, which stays as built: use a child theme (extends)');
  });
  it("under a selector: a child theme's values on the element and below it, the theme's own outside", async () => {
    const theme: R = { format: 2, ...FIXTURES[BESIDE] };
    const files = await filesOf(theme);
    const { data, retheme } = await loadModule(files);
    const cells = { layout: { spacing: { base: 13, modes: { density: { compact: 9 } } }, gutters: { base: 17, modes: { density: { compact: 12 } } }, sizes: { inner: { base: 88, modes: { density: { compact: 77 } } } } } };
    const child = await filesOf({ format: 2, extends: theme, ...cells });
    const got = [tokensOf(files), retheme(SEEDS, { selector: ".card" }).css as string];
    expect(wrong(data, got, tokensOf(child), (attrs) => [[{ attrs: {} }, card(attrs)], [{ attrs }, card()], [{ attrs: {} }, card(), { attrs }]]).slice(0, 4)).toEqual([]);
    expect(wrong(data, got, tokensOf(files), (attrs) => [[{ attrs }], [{ attrs: {} }, { attrs }]]).slice(0, 4)).toEqual([]);
  });
  it("a brand's call, for the page and under a selector, and a page's call under a selector: each in its own sub-layer", async () => {
    const theme: R = { format: 2, ...FIXTURES["widths: scales and plain tokens"], brands: BRANDS["widths: scales"] };
    const files = await filesOf(theme);
    const { data, retheme } = await loadModule(files);
    const seeds = { layout: { sizes: { box: 111, same: 44 } } };
    const inBrand = tokensOf(await filesOf({ ...theme, brands: { ...theme["brands"], acme: written(theme["brands"].acme, seeds) } }));
    const acme = { "data-df-brand": "acme" };
    const page = retheme(seeds, { brand: "acme" }).css as string;
    expect(page).toMatch(/@layer refract\.scopes\.runtime\.brand \{[\s\S]*@media \(width >= 768px\)/);
    expect(wrong(data, [tokensOf(files), page], inBrand, (attrs) => [[{ attrs: { ...attrs, ...acme } }], [{ attrs: {} }, { attrs: acme }, { attrs }]]).slice(0, 4)).toEqual([]);
    const part = retheme(seeds, { brand: "acme", selector: ".card" }).css as string;
    expect(part).toMatch(/@layer refract\.scopes\.runtime\.part-brand \{[\s\S]*@media \(width >= 768px\)/);
    expect(wrong(data, [tokensOf(files), part], inBrand, (attrs) => [[{ attrs: acme }, card(), { attrs }], [{ attrs: {} }, card(acme), { attrs }]]).slice(0, 4)).toEqual([]);
    const inTheme = tokensOf(await filesOf({ format: 2, extends: theme, layout: { sizes: { box: 111 } } }));
    const all = retheme({ layout: { sizes: { box: 111 } } }, { selector: ".card" }).css as string;
    for (const layer of ["inner", "part"]) expect(all).toMatch(new RegExp(`@layer refract\\.scopes\\.runtime\\.${layer} \\{[\\s\\S]*@media \\(width >= 768px\\)`));
    expect(wrong(data, [tokensOf(files), all], inTheme, (attrs) => [[{ attrs: { "data-df-brand": "default" } }, card(), { attrs }], [{ attrs: {} }, card(), { attrs: { ...attrs, "data-df-brand": "zed" } }]]).slice(0, 4)).toEqual([]);
  });
});

describe("retheme.apply", () => {
  const g = globalThis as R;
  afterEach(() => {
    delete g["document"];
    delete g["CSSStyleSheet"];
  });
  it("writes the width blocks into the sheet the page adopts", async () => {
    const { retheme } = await loadModule(await filesOf(T));
    g["document"] = { adoptedStyleSheets: [] };
    g["CSSStyleSheet"] = class {
      text = "";
      replaceSync(text: string): void {
        this.text = text;
      }
    };
    const seeds = { typography: { fontSize: { base: 20 } } };
    const stop = retheme.apply(g["document"], seeds) as () => void;
    expect((g["document"].adoptedStyleSheets as R[]).map((s) => s["text"])).toEqual([retheme(seeds).css]);
    expect(retheme(seeds).css).toContain("@media (width >= 768px)");
    stop();
    expect(g["document"].adoptedStyleSheets).toEqual([]);
  });
});
