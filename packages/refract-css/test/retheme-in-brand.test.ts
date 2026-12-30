// `retheme(seeds, { brand })`: inside the brand every token reads what a fresh build gives when the same seeds are written in that brand; the other brands and the page outside it keep their values. The oracle is that fresh build (brand-oracle.ts).
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { compare, filesOf } from "./brand-oracle.ts";
import type { R } from "./brand-oracle.ts";
import { parseSheets, resolve } from "./cascade.ts";
import { loadModule } from "./load-module.ts";

type Retheme = (seeds: R, options?: R) => { css: string; vars: Record<string, string> };
const load = async (...path: string[]): Promise<R> => (await import(pathToFileURL(golden(...path)).href)) as R;
const worked = async (): Promise<R> => (await load("theme", "theme.ts"))["default"] as R;
const rethemeOf = async (theme: R, config?: R): Promise<Retheme> => (await loadModule(await filesOf(theme, config)))["retheme"] as Retheme;

/** The worked example with a light/dark pair, and three brands: one that re-seeds and re-points a colour, one with a scale and a pair of its own, and the golden brand (`accent` on another palette). */
async function branded(): Promise<R> {
  const base = await worked();
  const { alpha, contrast, ref } = (await load("types", "builders.ts")) as R;
  return {
    ...base,
    colors: { ...base["colors"], edge: { base: ["#336699", "#99ccff"], soft: alpha("colors.edge", 0.5), on: contrast("colors.edge", [ref("colors.white"), ref("colors.neutral.900")]), line: ref("colors.edge.soft") } },
    brands: {
      acme: { colors: { violet: { base: "oklch(58% 0.19 150)" }, focus: { base: ref("colors.blue.400"), modes: { theme: { dark: ref("colors.blue.300") } } } } },
      ocean: { colors: { red: { base: "oklch(55% 0.2 340)" }, edge: ["#aa3300", "#ffbb99"] }, layout: { spacing: { base: 5 } }, typography: { fontSize: { scale: { ratio: 1.2 } } } },
      blue: { colors: { accent: { palette: "blue" } } },
    },
  };
}

const SEEDS: Record<string, { seeds: R; moves: string }> = {
  "a colour seed (acme sets it itself)": { seeds: { colors: { violet: { base: "oklch(56% 0.16 200)" } } }, moves: "--df-color-violet-600" },
  "a colour seed no brand sets": { seeds: { colors: { neutral: { base: "oklch(48% 0.03 80)" } } }, moves: "--df-color-neutral-600" },
  "a colour seed ocean sets itself": { seeds: { colors: { red: { base: "oklch(50% 0.2 10)" } } }, moves: "--df-color-red-600" },
  "a scale base (ocean sets it itself)": { seeds: { layout: { spacing: { base: 6 } } }, moves: "--df-spacing-md" },
  "a scale's base, its ratio the brand's": { seeds: { typography: { fontSize: { base: 18 } } }, moves: "--df-text-lg" },
  "a light/dark pair (ocean sets it itself)": { seeds: { colors: { edge: { base: ["#cc3366", "#ffaacc"] } } }, moves: "--df-color-edge-soft" },
  "one value over a pair": { seeds: { colors: { edge: "#cc3366" } }, moves: "--df-color-edge-soft" },
  "several seeds together": { seeds: { colors: { blue: { base: "oklch(60% 0.12 190)" }, violet: { base: "oklch(50% 0.1 30)" } }, borders: { radius: { md: 10 } } }, moves: "--df-radius-md" },
};

describe("retheme(seeds, { brand }) is a fresh build with the seeds in the brand, token by token", () => {
  describe.each(["acme", "ocean", "blue"])("the worked example, brand %s", (brand) => {
    it.each(Object.keys(SEEDS))("%s", { timeout: 60_000 }, async (name) => {
      const { seeds, moves } = SEEDS[name]!;
      const r = await compare(await branded(), brand, seeds);
      expect(r.wrong.slice(0, 5)).toEqual([]);
      expect(r.seen).toBeGreaterThan(50_000);
      expect([...r.differs]).toContain(moves);
    });
  });

  const small = (colors: R, brands: R, extra: R = {}): R => ({ format: 2, colors: { ink: "#111111", ...colors }, ...extra, brands });
  const live = { typography: { fontSize: { base: 16, live: true, scale: { ratio: 1.25 } } } };
  const toned = { modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } }, tone: ["calm", "alarm"] } };
  const two = { two: { base: "#101010", modes: { theme: { dark: { base: "#e0e0e0", modes: { tone: { alarm: "#ff9999" } } } }, tone: { alarm: "#aa0000" } } }, wash: { ref: "colors.two", modifiers: [{ alpha: 0.2 }] } };
  const CASES: { name: string; theme: R; seeds: R }[] = [
    { name: "a ladder the brand anchors elsewhere", theme: small({ brand: { ladder: "#6d28d9" } }, { acme: { colors: { brand: { base: "#facc15", ladder: { anchor: 200 } } } } }), seeds: { colors: { brand: { base: "#e8d060" } } } },
    { name: "a live ladder", theme: small({ brand: { base: "oklch(50% 0.15 250)", live: true, ladder: true } }, { acme: { colors: { ink: "#222222" } } }), seeds: { colors: { brand: { base: "oklch(80% 0.1 100)" } } } },
    { name: "a live scale", theme: small({}, { acme: { typography: { fontSize: { base: 18 } } } }, live), seeds: { typography: { fontSize: { base: 20 } } } },
    { name: "a seed the brand points at another token", theme: small({ brand: { ladder: "#0369a1" }, lit: "#abcdef", soft: { ref: "colors.lit", modifiers: [{ alpha: 0.3 }] } }, { acme: { colors: { lit: { ref: "colors.brand.300" } } } }), seeds: { colors: { lit: "#cc3366" } } },
    { name: "a seed read through that pointer", theme: small({ brand: { ladder: "#0369a1" }, lit: "#abcdef", soft: { ref: "colors.lit", modifiers: [{ alpha: 0.3 }] } }, { acme: { colors: { lit: { ref: "colors.brand.300" } } } }), seeds: { colors: { brand: "#cc3366" } } },
    { name: "one value over a table that varies by two modes", theme: small(two, { acme: { colors: { ink: "#222222" } } }, toned), seeds: { colors: { two: { base: "#cc3366" } } } },
    { name: "a pair over a table that varies by two modes", theme: small(two, { acme: { colors: { ink: "#222222" } } }, toned), seeds: { colors: { two: { base: ["#cc3366", "#ffaacc"] } } } },
  ];
  it.each(CASES)("$name", async ({ theme, seeds }) => {
    const r = await compare(theme, "acme", seeds);
    expect(r.wrong.slice(0, 5)).toEqual([]);
    expect(r.differs.size).toBeGreaterThan(0);
  });

  it("{ base } and the bare colour are the build's two answers over a pair: { base } writes both modes, the bare colour keeps the dark value", async () => {
    const theme = small({ edge: { base: ["#336699", "#99ccff"] } }, { acme: { colors: { ink: "#222222" } } });
    for (const seeds of [{ colors: { edge: { base: "#cc3366" } } }, { colors: { edge: "#cc3366" } }]) expect((await compare(theme, "acme", seeds)).wrong.slice(0, 5)).toEqual([]);
    const retheme = await rethemeOf(theme);
    expect(retheme({ colors: { edge: { base: "#cc3366" } } }, { brand: "acme" }).css).toContain('[data-df-brand="acme"] {\n    --df-color-edge: oklch(0.5695 0.191 5.9428);\n');
    expect(retheme({ colors: { edge: "#cc3366" } }, { brand: "acme" }).css).toContain('[data-df-brand="acme"] {\n    --df-color-edge: var(--df-theme-light, oklch(0.5695 0.191 5.9428)) var(--df-theme-dark, oklch(0.828 0.0898 248.9586));\n');
  });
});

it("a seed that is a pair, over the theme's table, and the reverse", async () => {
  const theme: R = { format: 2, modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } }, tone: ["calm", "alarm"] }, colors: { a: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, b: ["#111111", "#eeeeee"], c: "#111111" }, brands: { acme: { colors: { a: ["#222222", "#dddddd"], c: ["#222222", "#dddddd"] } } } };
  // `{ base }` is a seed's spelling where the theme writes a base (a)
  const CALLS: [string, unknown][] = [["a", { base: "#cc3366" }], ...["a", "b", "c"].flatMap((n): [string, unknown][] => [[n, "#cc3366"], [n, ["#cc3366", "#ffaacc"]]])];
  for (const [name, v] of CALLS) expect((await compare(theme, "acme", { colors: { [name]: v } })).wrong.slice(0, 5), `${name} ${JSON.stringify(v)}`).toEqual([]);
});

const THEME: R = { format: 2, colors: { brand: { ladder: "#6d28d9" }, surface: ["#ffffff", "#0e1117"] }, brands: { acme: { colors: { brand: "#0369a1" } }, zed: { colors: { brand: "#047857" } } } };
const ISLAND: R = { extends: THEME, colors: { brand: "#b91c1c" } };
const CONFIG: R = { themes: [{ name: "main", theme: THEME }, { name: "blue", theme: ISLAND, route: "island" }] };

it("without brand too, a colour that follows from a seed with values in two modes is worked out again in every combination", async () => {
  const theme: R = { format: 2, modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } }, tone: ["calm", "alarm"] }, colors: { two: { base: "#101010", modes: { theme: { dark: { base: "#e0e0e0", modes: { tone: { alarm: "#ff9999" } } } }, tone: { alarm: "#aa0000" } } }, wash: { ref: "colors.two", modifiers: [{ alpha: 0.2 }] } } };
  const { css } = (await rethemeOf(theme))({ colors: { two: { base: "#cc3366" } } });
  expect(new Set([...css.matchAll(/--df-color-wash: (.*);/g)].map((m) => m[1]))).toEqual(new Set(["oklch(0.5695 0.191 5.9428 / 0.2)"]));
});

describe("where the rule holds", () => {
  it("in the runtime layer, on the element with the attribute, one class strong; no other brand's name in it", async () => {
    const { css } = (await rethemeOf(THEME))({ colors: { brand: "#e8590c" } }, { brand: "acme" });
    expect(css).toMatch(/^@layer refract\.scopes\.runtime \{\n {2}\[data-df-brand="acme"\] \{\n {4}--df-color-brand: oklch\(0\.6442 0\.1916 41\.6866\);\n/);
    expect(css).not.toContain("zed");
  });

  it("with a selector: only on and below the elements it matches", async () => {
    const files = await filesOf(THEME);
    const { css } = ((await loadModule(files))["retheme"] as Retheme)({ colors: { brand: "#e8590c", surface: ["#fff7ed", "#1c1008"] } }, { brand: "acme", selector: ".tenant" });
    const sheets = parseSheets(files["theme.css"]!, css);
    const acme = { attrs: { "data-df-brand": "acme" } };
    const zed = { attrs: { "data-df-brand": "zed" } };
    const dark = { attrs: { "data-df-theme": "dark" } };
    const tenant = { attrs: {}, classes: ["tenant"] };
    const both = { attrs: { "data-df-brand": "acme" }, classes: ["tenant"] };
    const plain = { attrs: {} };
    const read = (chain: R[], name: string): string | undefined => resolve(sheets, chain as never, { media: [] }).get(name);
    const NEW = "oklch(0.6442 0.1916 41.6866)";
    for (const chain of [[both], [plain, tenant, acme], [plain, acme, tenant], [plain, tenant, zed, acme]]) expect(read(chain, "--df-color-brand"), JSON.stringify(chain)).toBe(NEW);
    for (const chain of [[acme], [plain, tenant], [plain, tenant, zed], [plain, both, zed], [plain, acme, plain]]) expect(read(chain, "--df-color-brand"), JSON.stringify(chain)).not.toBe(NEW);
    const night = read([plain, tenant, acme, dark], "--df-color-surface");
    expect(night).toMatch(/^oklch\(0\.1/);
    expect(read([plain, tenant, dark, acme], "--df-color-surface")).toBe(night);
    expect(read([plain, acme, dark], "--df-color-surface")).not.toBe(night);
  });

  it("a brand with a selector of its own is re-themed there too, and the attribute still wins", async () => {
    const child: R = { extends: THEME, colors: { brand: "#9f1239" } };
    const files = await filesOf(THEME, { themes: [{ name: "main", theme: THEME }, { name: "partner", theme: child, route: "mode", selector: ".partner" }] });
    const { css } = ((await loadModule(files))["retheme"] as Retheme)({ colors: { brand: "#e8590c" } }, { brand: "partner" });
    const sheets = parseSheets(files["theme.css"]!, css);
    const read = (...chain: R[]): string | undefined => resolve(sheets, chain as never, { media: [] }).get("--df-color-brand");
    const NEW = "oklch(0.6442 0.1916 41.6866)";
    expect(read({ attrs: {} }, { attrs: {}, classes: ["partner"] })).toBe(NEW);
    expect(read({ attrs: {} }, { attrs: { "data-df-brand": "partner" } })).toBe(NEW);
    expect(read({ attrs: {} }, { attrs: { "data-df-brand": "zed" }, classes: ["partner"] })).not.toBe(NEW);
    expect(read({ attrs: {} }, { attrs: {} })).not.toBe(NEW);
  });
});

describe("a brand retheme cannot reach", () => {
  const seeds = { colors: { brand: "#e8590c" } };
  it("a name the theme does not have: the error names the brands it has", async () => {
    const retheme = await rethemeOf(THEME);
    expect(() => retheme(seeds, { brand: "acmee" })).toThrow('retheme: "acmee" is not a brand of this theme, which has acme, zed');
    expect(() => retheme({}, { brand: "toString" })).toThrow('retheme: "toString" is not a brand of this theme, which has acme, zed');
  });
  it("a theme with no brands", async () => {
    const { brands: _, ...none } = THEME;
    const retheme = await rethemeOf(none);
    expect(() => retheme(seeds, { brand: "acme" })).toThrow('retheme: "acme" is not a brand of this theme, which has none');
  });
  it("an island: its own file comes after the rule, so the error says to build it or to use selector", async () => {
    const message = 'retheme: "blue" is an island: change it in the theme and build, or use selector';
    const retheme = await rethemeOf(THEME, CONFIG);
    expect(() => retheme(seeds, { brand: "blue" })).toThrow(message);
    expect(retheme(seeds, { brand: "acme" }).css).toContain('[data-df-brand="acme"]');
    const { brands: _, ...none } = THEME;
    const alone = await rethemeOf(none, { themes: [{ name: "main", theme: none }, { name: "blue", theme: { ...ISLAND, extends: none }, route: "island" }] });
    expect(() => alone(seeds, { brand: "blue" })).toThrow(message);
  });
});

describe("the data and the types", () => {
  it("a theme with no brands holds no brand data and no brand code", async () => {
    const { brands: _, ...none } = THEME;
    const files = await filesOf(none);
    expect((await loadModule(files))["data"]).not.toHaveProperty("brands");
    expect(files["derivations.js"]).not.toContain("data.brands");
    expect(files["derivations.d.ts"]).not.toContain("Brand");
  });
  it("a brand's data holds what the brand changes, not the values that follow from it", async () => {
    const data = (await loadModule(await filesOf(THEME)))["data"] as R;
    expect(Object.keys(data["brands"])).toEqual(["acme", "zed"]);
    expect(data["brands"]["acme"]).toEqual({ tokens: { "colors.brand": { form: "seed", seed: "colors.brand.base", decls: [{ value: "oklch(0.5 0.1193 242.749)" }] } } });
  });
  it("a call that names a brand of the theme type-checks, and a wrong name does not", async () => {
    const dir = mkdtempSync(join(tmpdir(), "refract-brand-types-"));
    writeFileSync(join(dir, "derivations.d.ts"), (await filesOf(THEME, CONFIG))["derivations.d.ts"]!);
    writeFileSync(join(dir, "derivations.js"), "export const retheme = () => 0;\n");
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, noEmit: true, lib: ["es2022", "dom"], module: "esnext", moduleResolution: "bundler", skipLibCheck: false, types: [] }, files: ["check.ts"] }));
    const lines = ['retheme({ colors: { brand: "#e8590c" } }, { brand: "acme", selector: ".x" });', 'retheme.apply(document, { colors: { brand: "#e8590c" } }, { brand: "zed" });', 'retheme({}, { brand: "blue" });', 'retheme.apply(document, {}, { brand: "nope" });'];
    writeFileSync(join(dir, "check.ts"), `import { retheme } from "./derivations.js";\n${lines.join("\n")}\n`);
    let out = "";
    try {
      execFileSync(join(__dirname, "../../../node_modules/.bin/tsc"), ["-p", join(dir, "tsconfig.json")], { stdio: "pipe" });
    } catch (e) {
      out = String((e as { stdout: Buffer }).stdout);
    }
    expect([...out.matchAll(/check\.ts\((\d+),/g)].map((m) => m[1])).toEqual(["4", "5"]);
  }, 60_000);
  it("derivations.d.ts names the brands, in both calls", async () => {
    const types = (await filesOf(THEME, CONFIG))["derivations.d.ts"]!;
    expect(types).toContain('export type Brand = "acme" | "zed";');
    expect(types.match(/brand\?: Brand/g)).toHaveLength(2);
  });
});
