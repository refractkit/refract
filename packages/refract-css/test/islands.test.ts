// Step 128b (M1.T4.S8 part 2): the island file `scopes/<name>.css` against the golden's `scopes/blue.css`, the layer statement in every file, nesting and the routes. Written against the built package exports.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { canonCss, golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { loadModule } from "./load-module.js";
import { layerStatement } from "@refractkit/css-print";
import { specificityOf } from "@refractkit/css-print";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const worked = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
const blue = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "brand-blue.ts")).href)).default as R;
const goldenIsland = readFileSync(golden("expected", "css-only", "scopes", "blue.css"), "utf8");
const errors = (r: { messages: { level: string; code: string; path: string }[] }) => r.messages.filter((m) => m.level === "error");

const buildWith = async (theme: R, themes: R[], config: R = {}) =>
  build(theme as never, { prefix: "df", themes, adapters: ["css"], ...config } as never, { adapters: { css }, theme: String(themes[0]!["name"]) } as never);
const files = (r: Awaited<ReturnType<typeof buildWith>>): Record<string, string> => (r.outputs["css"] ?? {}) as Record<string, string>;

/** What only M1.T5 prints, named: `globals.themeSurface` on the island's scope element (the globals step), and nothing else of the golden's file (no `sets` copies, no band scope layers in this theme). */
const M1_T5 = (l: string): boolean => /\| \[data-df-brand=blue\] \| (color|background-color): /.test(l);

describe("scopes/blue.css against the golden's (the worked example's island)", () => {
  const built = async () => {
    const theme = await worked();
    return buildWith(theme, [{ name: "diffract", theme }, { name: "blue", theme: await blue(), route: "island" }]);
  };
  it("builds with no error and prints theme.css and scopes/blue.css", async () => {
    const r = await built();
    expect(errors(r)).toEqual([]);
    expect(Object.keys(files(r))).toEqual(["scopes/blue.css", "theme.css", "css-data.json", "derivations.js", "derivations.d.ts", "_runtime.js", "_runtime.d.ts", "index.js", "index.d.ts", "components/button.js", "components/button.d.ts"]);
  });
  it("is equal to the golden per parsed rule (selector, declarations in order), the themeSurface rule on the scope element included (step 165)", async () => {
    const got = canonCss(files(await built())["scopes/blue.css"]!);
    const want = canonCss(goldenIsland);
    expect(want.filter(M1_T5)).toHaveLength(2); // `color` and `background-color` of the themeSurface rule: printed since step 165
    expect(got).toEqual(want);
    expect(got.length).toBeGreaterThan(20);
  });
  it("a name with capitals is one value everywhere: the selector, the manifest and the derivations module", async () => {
    const theme = await worked();
    const r = await buildWith(theme, [{ name: "diffract", theme }, { name: "promoBanner", theme: await blue(), route: "island" }]);
    const f = files(r);
    expect(f["scopes/promo-banner.css"]).toContain('[data-df-brand="promo-banner"] {');
    expect(Object.values(f).join("\n")).not.toContain('brand="promoBanner"');
    expect(JSON.parse(r.files["manifest.json"] as string).scopes.promoBanner.attributes).toEqual({ "data-df-brand": "promo-banner" });
    const scopes = ((await loadModule(f)) as R)["data"].scopes;
    expect(scopes.promoBanner.value).toBe("promo-banner");
  });
  it("the layer statement is the golden's, in the island file and in theme.css alike", async () => {
    const f = files(await built());
    const first = goldenIsland.slice(0, goldenIsland.indexOf(";") + 1).replace(/\s+/g, " ");
    for (const name of ["scopes/blue.css", "theme.css"]) expect(f[name]!.slice(0, f[name]!.indexOf(";") + 1).replace(/\s+/g, " "), name).toBe(first);
  });
  it("every rule is (0,1,0), the root block's selector is the brand attribute, the copies are under :where, and there are no brand toggles", async () => {
    const text = files(await built())["scopes/blue.css"]!;
    const selectors = [...text.matchAll(/^ {2}([^\n{]+) \{$/gm)].map((m) => m[1]!);
    // the root block, its copies, then the themeSurface rule on the same element, in the globals' layer
    expect(selectors).toEqual(['[data-df-brand="blue"]', '[data-df-brand="blue"] :where([data-df-theme="light"])', '[data-df-brand="blue"] :where([data-df-theme="dark"])', '[data-df-brand="blue"]']);
    for (const s of selectors) expect(specificityOf(s), s).toEqual([0, 1, 0]);
    expect(text).not.toMatch(/--df-brand-/);
    expect(text).toContain("@layer refract.scopes.d1 {");
  });
  it("the adapter reports nothing about the island's component rules (the core says it once, as build.not-yet, when the island changes one); the page colour of its scope element is printed", async () => {
    const r = await built();
    expect(r.messages.filter((m) => m.code === "css.not-yet" && m.path === "brands.blue")).toEqual([]);
    expect(files(r)["scopes/blue.css"]).toContain("--df-color-surface");
  });
  it("bytes of the island file: raw and gzip (reported)", async () => {
    const text = files(await built())["scopes/blue.css"]!;
    const raw = Buffer.byteLength(text);
    const gz = gzipSync(text, { level: 9 }).length;
    expect(raw).toBeGreaterThan(2_000);
    expect(raw).toBeLessThan(6_000);
    expect(gz).toBeLessThan(raw / 2);
  });
});

describe("adding an island never changes theme.css (Q825, goal 6)", () => {
  it("theme.css is byte-equal with and without an island, whether the island reads a mode or not; the island's file reads the toggles theme.css prints", async () => {
    const t = { format: 2, modes: { theme: ["light", "dark"], tone: ["calm", "loud"] }, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, plain: "#336699", alias: { ref: "colors.plain" } } };
    const alone = files(await buildWith(t, [{ name: "main", theme: t }]))["theme.css"]!;
    const withIsland = async (change: R) => buildWith(t, [{ name: "main", theme: t }, { name: "isle", theme: { format: 2, extends: t, ...change }, route: "island" }]);
    const reads = await withIsland({ colors: { ink: { base: "#222222", modes: { theme: { dark: "#dddddd" } } } } });
    expect(errors(reads)).toEqual([]);
    expect(files(reads)["theme.css"]).toBe(alone);
    expect(alone).toMatch(/--df-theme-light:/);
    expect(files(reads)["scopes/isle.css"]).toMatch(/var\(--df-theme-light, /);
    const plain = await withIsland({ colors: { plain: "#445566" } });
    expect(files(plain)["theme.css"]).toBe(alone);
    expect(files(plain)["scopes/isle.css"]).not.toContain("--df-theme-");
  });
  it("Q1383: theme.css is byte-equal with and without an island that changes a token the theme's blocks leave out; the island's file says it in every block of the mode", async () => {
    // `tied` has one value under theme and `tiedAlias` reads it: the theme's theme blocks leave both out (Q1376); the island moves `tied` under dark only
    const t = { format: 2, modes: { theme: ["light", "dark"] }, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, tied: { base: "#445566", modes: { theme: { dark: "#445566" } } }, tiedAlias: { ref: "colors.tied" } } };
    const alone = files(await buildWith(t, [{ name: "main", theme: t }]))["theme.css"]!;
    expect(alone).not.toMatch(/\[data-df-theme="dark"\] \{[^}]*--df-color-tied/);
    const r = await buildWith(t, [{ name: "main", theme: t }, { name: "isle", theme: { format: 2, extends: t, colors: { tied: { base: "#445566", modes: { theme: { dark: "#aa5500" } } } } }, route: "island" }]);
    expect(errors(r)).toEqual([]);
    expect(files(r)["theme.css"]).toBe(alone);
    const isle = files(r)["scopes/isle.css"]!;
    for (const v of ["light", "dark"]) expect(isle, v).toMatch(new RegExp(`:where\\(\\[data-df-theme="${v}"\\]\\) \\{[^}]*--df-color-tied-alias: var\\(--df-color-tied\\);`));
  });
  it("Q825: an island adding a table on a mode no main token varies by leaves theme.css byte-equal; the mode's toggle lines print in it all the same", async () => {
    const t = { format: 2, modes: { theme: ["light", "dark"], tone: ["calm", "loud"] }, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, plain: "#336699" } };
    const alone = files(await buildWith(t, [{ name: "main", theme: t }]))["theme.css"]!;
    expect(alone).toMatch(/--df-tone-calm: initial/);
    expect(alone).toMatch(/--df-tone-loud: var\(--_,\)/);
    const r = await buildWith(t, [{ name: "main", theme: t }, { name: "isle", theme: { format: 2, extends: t, colors: { plain: { base: "#445566", modes: { tone: { loud: "#aa5500" } } } } }, route: "island" }]);
    expect(errors(r)).toEqual([]);
    expect(files(r)["theme.css"]).toBe(alone);
    expect(files(r)["scopes/isle.css"]).toMatch(/var\(--df-tone-loud, /);
  });
  it("Q825: a one-value mode, a flip: false mode and an on/off mode print their toggle lines, so an island's table on them leaves theme.css byte-equal", async () => {
    const t = { format: 2, modes: { theme: ["light", "dark"], solo: ["only"], still: { values: ["a", "b"], flip: false }, dense: [true] }, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, plain: "#336699" } };
    const alone = files(await buildWith(t, [{ name: "main", theme: t }]))["theme.css"]!;
    expect(alone).toMatch(/--df-solo-only: initial/);
    expect(alone).toMatch(/--df-still-a: initial/);
    expect(alone).toMatch(/--df-dense-on: /);
    for (const mode of ["solo", "still", "dense"]) {
      const table = mode === "solo" ? { only: "#aa5500" } : mode === "still" ? { b: "#aa5500" } : { true: "#aa5500" };
      const r = await buildWith(t, [{ name: "main", theme: t }, { name: "isle", theme: { format: 2, extends: t, colors: { plain: { base: "#445566", modes: { [mode]: table } } } }, route: "island" }]);
      expect(errors(r), mode).toEqual([]);
      expect(files(r)["theme.css"], mode).toBe(alone);
    }
  });
  it("Q825: the generated brand mode prints its toggle lines only where a declaration reads them", async () => {
    const t = { format: 2, modes: { theme: ["light", "dark"] }, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } } } };
    const unread = files(await buildWith(t, [{ name: "main", theme: t }, { name: "acme", theme: { format: 2, extends: t, colors: { ink: { base: "#222222", modes: { theme: { dark: "#dddddd" } } } } }, route: "island" }]))["theme.css"]!;
    expect(unread).not.toContain("--df-brand-");
    const read = files(await buildWith(t, [{ name: "main", theme: t }, { name: "acme", theme: { format: 2, extends: t, colors: { ink: { base: "#222222", modes: { theme: { dark: "#dddddd" } } } } }, route: "mode" }]))["theme.css"]!;
    expect(read).toMatch(/--df-brand-\w+: /);
  });
  it("Q826: an island that declares a mode its parent lacks is an error at the mode, so is one that implies it", async () => {
    const t = { format: 2, modes: { theme: ["light", "dark"] }, colors: { ink: "#111111" } };
    const declared = await buildWith(t, [{ name: "main", theme: t }, { name: "isle", theme: { format: 2, extends: t, modes: { tone: ["calm", "loud"] }, colors: { ink: { base: "#222222", modes: { tone: { loud: "#333333" } } } } }, route: "island" }]);
    expect(errors(declared).map((m) => `${m.code} ${m.path}`)).toContain("merge.scoped-structure brands.isle.modes.tone");
    const implied = await buildWith(t, [{ name: "main", theme: t }, { name: "isle", theme: { format: 2, extends: t, colors: { ink: { base: "#222222", modes: { tone: { loud: "#333333" } } } } }, route: "island" }]);
    expect(errors(implied).map((m) => `${m.code} ${m.path}`)).toContain("merge.scoped-structure brands.isle.modes.tone");
  });
  it("Q814: an island that changes nothing prints no file", async () => {
    const t = { format: 2, colors: { ink: "#111111" } };
    const r = await buildWith(t, [{ name: "main", theme: t }, { name: "none", theme: { format: 2, extends: t }, route: "island" }]);
    expect(Object.keys(files(r))).toEqual(["theme.css", "css-data.json", "_runtime.js", "_runtime.d.ts", "index.js", "index.d.ts"]);
    expect(r.messages.filter((m) => m.code === "build.scope-empty").map((m) => m.level)).toEqual(["warning"]);
  });
});

describe("nesting: depth decides (ADR 0004 decision 7)", () => {
  const parent = { format: 2, modes: { theme: ["light", "dark"] }, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, other: "#223344", alias: { ref: "colors.ink" } } };
  const B = { format: 2, extends: parent, colors: { ink: { base: "#aa0000", modes: { theme: { dark: "#ff9999" } } } } };
  const C = { format: 2, extends: B, colors: { other: "#334455" } };
  const run = () => buildWith(parent, [{ name: "main", theme: parent }, { name: "b", theme: B, route: "island" }, { name: "c", theme: C, route: "island" }]);

  it("a depth-2 island prints in refract.scopes.d2 with its full difference from the root; every file's statement lists d1 and d2", async () => {
    const r = await run();
    expect(errors(r)).toEqual([]);
    const f = files(r);
    expect(f["scopes/b.css"]).toContain("@layer refract.scopes.d1 {");
    expect(f["scopes/c.css"]).toContain("@layer refract.scopes.d2 {");
    expect(f["scopes/c.css"]).not.toContain("@layer refract.scopes.d1 {");
    // C holds B's ink and its own other: right alone and nested
    expect(f["scopes/c.css"]).toMatch(/--df-color-ink: var\(--df-theme-light, oklch\(/);
    expect(f["scopes/c.css"]).toContain("--df-color-other: oklch(");
    expect(f["scopes/b.css"]).not.toContain("--df-color-other");
    const statement = (t: string): string => t.slice(0, t.indexOf(";") + 1);
    for (const name of ["theme.css", "scopes/b.css", "scopes/c.css"]) expect(statement(f[name]!), name).toBe(statement(layerStatement(2)));
    expect(statement(layerStatement(2))).toContain("refract.scopes.d2");
    expect(statement(f["theme.css"]!)).not.toBe(statement(layerStatement(1)));
  });
  it("the layer statement lists refract.scopes.d2 after d1 and both after the base layers (the values themselves are read through nested scopes in the conformance suite)", async () => {
    const f = files(await run());
    const names = f["theme.css"]!.slice(0, f["theme.css"]!.indexOf(";")).split(/[\s,@]+/).filter((x) => x.startsWith("refract."));
    expect(names.indexOf("refract.scopes.d2")).toBeGreaterThan(names.indexOf("refract.scopes.d1"));
    expect(names.indexOf("refract.scopes.d1")).toBeGreaterThan(names.indexOf("refract.base.utilities"));
  });
  it("without a depth-2 island every file's statement stops at d1", async () => {
    const r = await buildWith(parent, [{ name: "main", theme: parent }, { name: "b", theme: B, route: "island" }]);
    for (const text of Object.values(files(r))) expect(text.slice(0, text.indexOf(";"))).not.toContain("scopes.d2");
  });
});

describe("the routes: brands: island, a brands entry's route, inherited brands per child (Q277, Q458, Q469)", () => {
  const brands = { ocean: { colors: { other: "#0369a1" } }, dusk: { colors: { other: "#553377" } } };
  const base = { format: 2, colors: { other: "#223344", alias: { ref: "colors.other" } }, brands };
  it('brands: "island" at the top prints every brand as an island; the default prints none (brand mode, inside theme.css)', async () => {
    const island = await buildWith(base, [{ name: "main", theme: base }], { brands: "island" });
    expect(errors(island)).toEqual([]);
    expect(Object.keys(files(island)).sort()).toEqual(["_runtime.d.ts", "_runtime.js", "css-data.json", "index.d.ts", "index.js", "scopes/dusk.css", "scopes/ocean.css", "theme.css"]);
    expect(files(island)["scopes/ocean.css"]).toContain("--df-color-other: oklch(");
    expect(files(island)["theme.css"]).not.toContain("data-df-brand");
    const mode = await buildWith(base, [{ name: "main", theme: base }]);
    expect(Object.keys(files(mode))).toEqual(["theme.css", "css-data.json", "derivations.js", "derivations.d.ts", "_runtime.js", "_runtime.d.ts", "index.js", "index.d.ts"]);
    expect(files(mode)["theme.css"]).toContain('[data-df-brand="ocean"]');
  });
  it("brands: island on a themes entry wins over the top level; a brand's own route wins over both", async () => {
    const entry = await buildWith(base, [{ name: "main", theme: base, brands: "island" }]);
    expect(Object.keys(files(entry)).sort()).toEqual(["_runtime.d.ts", "_runtime.js", "css-data.json", "index.d.ts", "index.js", "scopes/dusk.css", "scopes/ocean.css", "theme.css"]);
    const mixed = { ...base, brands: { ...brands, dusk: { route: "island", colors: { other: "#553377" } } } };
    const one = await buildWith(mixed, [{ name: "main", theme: mixed }]);
    expect(Object.keys(files(one)).sort()).toEqual(["_runtime.d.ts", "_runtime.js", "css-data.json", "derivations.d.ts", "derivations.js", "index.d.ts", "index.js", "scopes/dusk.css", "theme.css"]);
    expect(files(one)["theme.css"]).toContain('[data-df-brand="ocean"]');
    const all = await buildWith(mixed, [{ name: "main", theme: mixed, brands: "island" }]);
    expect(Object.keys(files(all)).sort()).toEqual(["_runtime.d.ts", "_runtime.js", "css-data.json", "index.d.ts", "index.js", "scopes/dusk.css", "scopes/ocean.css", "theme.css"]);
    const back = await buildWith(mixed, [{ name: "main", theme: mixed, brands: "mode" }], { brands: "island" });
    expect(Object.keys(files(back)).sort()).toEqual(["_runtime.d.ts", "_runtime.js", "css-data.json", "derivations.d.ts", "derivations.js", "index.d.ts", "index.js", "scopes/dusk.css", "theme.css"]);
  });
  it("an unscoped child inherits the brands and prints each as an island in its own build, re-derived from the child's seeds", async () => {
    const child = { format: 2, extends: base, colors: { other: "#112200", tint: { ref: "colors.other", modifiers: [{ alpha: 0.5 }] } } };
    const config = { brands: "island", themes: [{ name: "main", theme: base }, { name: "admin", theme: child }] };
    const own = async (name: string) => build((name === "main" ? base : child) as never, { prefix: "df", adapters: ["css"], ...config } as never, { adapters: { css }, theme: name } as never);
    const main = files(await own("main"));
    const admin = files(await own("admin"));
    expect(Object.keys(main).sort()).toEqual(["_runtime.d.ts", "_runtime.js", "css-data.json", "index.d.ts", "index.js", "scopes/dusk.css", "scopes/ocean.css", "theme.css"]);
    expect(Object.keys(admin).sort()).toEqual(["_runtime.d.ts", "_runtime.js", "css-data.json", "derivations.d.ts", "derivations.js", "index.d.ts", "index.js", "scopes/dusk.css", "scopes/ocean.css", "theme.css"]);
    expect(admin["scopes/ocean.css"]).toContain("--df-color-other: oklch(");
    // the child has a token the parent lacks: it is in the child's theme.css, and not in an island that does not change it
    expect(admin["theme.css"]).toContain("--df-color-tint:");
    expect(main["theme.css"]).not.toContain("--df-color-tint:");
  });
});
