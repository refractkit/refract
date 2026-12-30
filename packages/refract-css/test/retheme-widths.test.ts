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
  it("a scale over a text at a breakpoint: rem is worked out, a unit the browser works out stays the build's expression with the new ratio", async () => {
    const at = async (md: unknown): Promise<string> => (await loadModule(await filesOf({ format: 2, breakpoints: { md: 768 }, typography: { fontSize: { base: 16, at: { md }, scale: { ratio: 1.25 } } } }))).retheme({ typography: { fontSize: { scale: { ratio: 1.3 } } } }).css.split("@media")[1] as string;
    expect(await at("1.25rem")).toContain("--df-text-lg: 1.625rem;");
    expect(await at("20px")).toContain("--df-text-lg: 1.625rem;");
    expect(await at("1.25em")).toContain("--df-text-lg: round(calc(var(--df-text) * pow(1.3, 1)), 0.0625rem);");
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

// Every form a value at a breakpoint takes, beside each form of the token it is on: a call returns CSS for each seed (the first two rows of the scales threw once). That the values are right is retheme-child.test.ts.
describe("no form of a value per breakpoint stops a call", () => {
  const ref = (path: string, ...modifiers: R[]): R => ({ ref: path, ...(modifiers.length > 0 && { modifiers }) });
  const box = "layout.sizes.box";
  const LENGTHS = [10, "1.25rem", "20px", "1.5em", "50%", "2vw", "clamp(1rem, 2vw, 2rem)", "calc(1rem + 2px)", ref(box), ref(box, { multiply: 2 }), ref(box, { add: "3px" }), ref("layout.sizes.share")];
  const COLOURS = ["#993366", "oklch(60% 0.1 20)", "transparent", ref("colors.ink"), ref("colors.ink", { alpha: 0.3 })];
  const base: R = { format: 2, colors: { ink: { ladder: "#1a1a2e" } }, breakpoints: { md: 768 }, modes: { density: ["roomy", "compact"] } };
  /** Where the value stands: at a breakpoint, up to one, at one inside a mode, at one beside a mode. */
  const PLACES: Record<string, (from: unknown, x: unknown) => R> = {
    "at md": (from, x) => ({ base: from, at: { md: x } }),
    "up to md": (from, x) => ({ base: from, when: [{ if: { at: { max: "md" } }, value: x }] }),
    "at md in compact": (from, x) => ({ base: from, modes: { density: { compact: { base: 8, at: { md: x } } } } }),
    "at md beside compact": (from, x) => ({ base: from, at: { md: 12 }, modes: { density: { compact: x } } }),
  };
  const slots = (token: R): R[] => [{ typography: { fontSize: token } }, { layout: { spacing: token } }];
  const lengths = (place: string): R[] =>
    [ref(box), ref(box, { multiply: 2 }), 16].flatMap((from) => [{ ratio: 1.5 }, { sm: 0.5, lg: 2 }, undefined].flatMap((scale) => LENGTHS.filter((x) => !(scale && place === "at md beside compact" && /\(/.test(String(x)))).flatMap((x) => slots({ ...PLACES[place]!(from, x), ...(scale && { scale }) }).map((t) => ({ ...base, ...t, layout: { ...t["layout"], sizes: { box: 100, share: "50%" } } })))));
  const FORMS: Record<string, R[]> = {
    ...Object.fromEntries(Object.keys(PLACES).map((place) => [`a length and a scale, ${place}`, lengths(place)])),
    "a live length and scale": LENGTHS.slice(0, 3).flatMap((x) => slots({ base: 16, live: true, scale: { ratio: 1.5 }, at: { md: x } }).map((t) => ({ ...base, ...t }))),
    "a text at the base, a number at the breakpoint": ["50%", "1.5rem", "2em"].map((from) => ({ ...base, layout: { sizes: { part: { base: from, at: { md: 200 } } } } })),
    "a colour and a ladder": ["#336699", ref("colors.ink")].flatMap((from) => [undefined, true].flatMap((ladder) => COLOURS.map((x) => ({ ...base, colors: { ink: "#1a1a2e", c: { base: from, at: { md: x }, ...(ladder && !(typeof x === "object" && "modifiers" in x) && { ladder }) }, soft: ref("colors.c", { alpha: 0.4 }) } })))),
    "a number, a time and a family": [{ ...base, effects: { opacity: { base: 0.8, scale: { half: 0.5 }, at: { md: 0.5 } } }, animation: { duration: { base: 100, scale: { fast: 0.5 }, at: { md: 300 } } }, typography: { fontFamily: { a: { base: "Georgia", at: { md: "Arial" } } } } }],
  };
  const newFor = (path: string, s: R): unknown[] => {
    const n = s["px"] ?? s["value"];
    if (path.endsWith(".ratio")) return [1.7];
    if (typeof n === "number") return n <= 1 ? [0.6] : s["px"] === undefined ? [n + 3] : [n + 3, "2rem"];
    return s["unit"] === undefined ? ["#cc3366"] : ["33%"];
  };
  it.each(Object.keys(FORMS))("%s", { timeout: 60_000 }, async (name) => {
    for (const theme of FORMS[name]!) {
      const { data, retheme } = await loadModule(await filesOf(theme));
      for (const [path, s] of Object.entries(data["seeds"] as R))
        for (const v of newFor(path, s as R)) {
          const seeds = path.split(".").reduceRight<unknown>((o, k) => ({ [k]: o }), v);
          const what = `${JSON.stringify({ ...theme, format: undefined, breakpoints: undefined, modes: undefined })}: ${path} = ${JSON.stringify(v)}`;
          let css = "";
          expect(() => (css = retheme(seeds).css as string), what).not.toThrow();
          expect(css, what).not.toMatch(/NaN|undefined|null/);
        }
    }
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
