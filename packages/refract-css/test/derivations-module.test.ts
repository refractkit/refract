// Step 129b (M1.T4.S9 part 2): `derivations.js`, the module: imports nothing, runs in Node, its functions reproduce the build's resolved colours (0.05 dE, hex +-1), prints only the functions the data uses, its data is 129a's,
// `retheme` is a stub that throws `not yet` (M1.T4.S10 writes it), the types beside it.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { gzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import type { Core, ThemeModel } from "@refractkit/core/adapter";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { hashOf } from "../src/printed-hash.ts";
import { PRINTED_MIN } from "../src/printed-min.ts";
import { RETHEME_APPLY_BRANDS_SOURCE, RETHEME_APPLY_SOURCE } from "../src/retheme-apply-source.ts";
import { RETHEME_BRANDS_SOURCE, RETHEME_BRANDS_WIDTHS_SOURCE, RETHEME_SOURCE, RETHEME_WIDTHS_SOURCE } from "../src/retheme-source.ts";
import { loadModule } from "./load-module.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Colour = { l: number; c: number; h: number; alpha: number };
const worked = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
const blue = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "brand-blue.ts")).href)).default as R;

/** The css adapter, keeping the `core` it is called with (to spell hex the way the build does). */
let core!: Core;
const spy = { ...css, print: (model: ThemeModel, c: Core, ctx: never) => ((core = c), css.print(model, c, ctx)) };
const run = async (theme: R, config: R = {}) => {
  const r = await build(theme as never, { prefix: "df", adapters: ["css"], ...config } as never, { adapters: { css: spy }, theme: "diffract" } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return { files: r.outputs["css"] as Record<string, string>, model: r.model! };
};
const example = async () => run(await worked(), { themes: [{ name: "diffract", theme: await worked() }, { name: "blue", theme: await blue(), route: "island" }] });

/** The ladder curve's lightness, taken from the printed module (it keeps the function inside, not exported): the module's text without its exports, asked for the function in its own table. */
const ladderLightnessOf = (js: string): ((label: number, anchor: number, lightness: number, neutral: boolean) => number) =>
  new Function(`${js.replace(/^export \{[^}]*\};$/m, "").replace(/^export /gm, "")}\nreturn functions.ladderLightness;`)() as never;

const colourOf = (model: ThemeModel, path: string): Colour => (model.tokens.find((t) => t.path === path)!.computed as unknown as { value: Colour }).value;
/** The distance of two colours in OKLab, lightness 0-100 (alpha is not part of it). */
const dE = (a: Colour, b: Colour): number => {
  const ab = (c: Colour): [number, number] => [c.c * Math.cos((c.h * Math.PI) / 180), c.c * Math.sin((c.h * Math.PI) / 180)];
  const [a1, b1] = ab(a);
  const [a2, b2] = ab(b);
  return 100 * Math.sqrt((a.l - b.l) ** 2 + (a1 - a2) ** 2 + (b1 - b2) ** 2);
};
const hexOf = (c: Colour): number[] => {
  const h = core.spell(c, "hex");
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
};

describe("derivations.js", () => {
  it("imports nothing: no import statement, no dynamic import, no require", async () => {
    const { files } = await example();
    const js = files["derivations.js"]!;
    expect(js).not.toMatch(/^\s*import\s/m);
    expect(js).not.toMatch(/\bimport\s*\(/);
    expect(js).not.toMatch(/\brequire\s*\(/);
    expect(js).not.toMatch(/^\s*export\s+(?:\*|\{[^}]*\})\s*from\b/m);
  });
  it("runs in Node: it imports from a temp folder and exports data, the functions the data uses and retheme", async () => {
    const m = await loadModule((await example()).files);
    expect(Object.keys(m).sort()).toEqual(["alpha", "contrast", "data", "ladder", "modular", "multiples", "normalize", "retheme"]);
    expect(typeof m["retheme"].apply).toBe("function");
  });
  it("its data is the golden's data, the data of 129a", async () => {
    const m = await loadModule((await example()).files);
    const want = JSON.parse(readFileSync(golden("expected", "css-only", "derivations.json"), "utf8")) as { data: R };
    expect(m["data"]).toEqual(want.data);
  });
  it("its functions reproduce the build's resolved colours for every resolved entry of the worked example (0.05 dE, hex +-1)", async () => {
    const { files, model } = await example();
    const m = await loadModule(files);
    const ladderLightness = ladderLightnessOf(files["derivations.js"]!);
    const data = m["data"] as R;
    const checked: Record<string, number> = {};
    for (const [path, r] of Object.entries(data["resolved"]) as [string, R][]) {
      const want = colourOf(model, path);
      const source = colourOf(model, r["source"]);
      let got: Colour;
      // the functions work on colours as they come; the caller maps once, at the end of the chain (`normalize`)
      if (r["fn"] === "ladder") got = r["anchor"] === true ? m["normalize"](source, true) : m["normalize"](m["ladder"](source, r["l"] ?? ladderLightness(r["label"], data["ladders"][r["source"]].anchor, source.l * 100, data["ladders"][r["source"]].row === "neutral"), r["c"], r["h"]));
      else if (r["fn"] === "alpha") got = m["normalize"](m["alpha"](source, r["args"][0]));
      else if (r["fn"] === "contrast") {
        const candidates = (r["args"][0] as string[]).map((p) => colourOf(model, p));
        got = candidates[m["contrast"](source, candidates, r["args"][1]).index]!;
      }
      else throw new Error(`the worked example has no ${r["fn"]} entry: add its check`);
      expect(dE(got, want), path).toBeLessThan(0.05);
      expect(Math.abs(got.alpha - want.alpha), path).toBeLessThan(1e-9);
      const [a, b] = [hexOf(got), hexOf(want)];
      expect(Math.max(...a.map((x, i) => Math.abs(x - b[i]!))), path).toBeLessThanOrEqual(1);
      checked[r["fn"]] = (checked[r["fn"]] ?? 0) + 1;
    }
    expect(Object.keys(checked).sort()).toEqual(["alpha", "contrast", "ladder"]);
    expect(Object.values(checked).reduce((a, b) => a + b, 0)).toBe(Object.keys(data["resolved"]).length);
  });
  it("its scale functions reproduce every scale step's value in px (exactly)", async () => {
    const { files, model } = await example();
    const m = await loadModule(files);
    const data = m["data"] as R;
    let n = 0;
    for (const [seed, s] of Object.entries(data["scales"]) as [string, R][]) {
      const base = (data["seeds"][s["base"]] as R)["px"] as number;
      for (const [step, k] of Object.entries(s["steps"]) as [string, number][]) {
        const got = s["curve"] === "modular" ? m["modular"](base, (data["seeds"][s["ratio"]] as R)["value"], k, s["precision"]) : m["multiples"](base, k, s["precision"]);
        expect((model.tokens.find((t) => t.path === `${seed}.${step}`)!.computed as unknown as { value: number }).value, `${seed}.${step}`).toBe(got);
        n++;
      }
    }
    expect(n).toBe(13);
  });
  it("retheme with no seeds has nothing to write; in Node (no document) retheme.apply throws a clear error and retheme still runs", async () => {
    const m = await loadModule((await example()).files);
    expect(m["retheme"]({})).toEqual({ css: "", vars: {} });
    expect(() => m["retheme"].apply({}, {})).toThrow(/^retheme\.apply needs a document; on a server, write retheme\(seeds\)\.css/);
    expect(m["retheme"]({ colors: { violet: { base: "oklch(56% 0.16 200)" } } }).css).toMatch(/^@layer refract\.scopes\.runtime \{\n {2}:root \{/);
  });
  it("prints only the functions the data uses: no ladder, no ladder function; no derived colour, only the parser and the map a colour seed needs; no scale, no scale function", async () => {
    const names = async (theme: R): Promise<string[]> => Object.keys(await loadModule((await run(theme, { themes: [{ name: "diffract", theme }] })).files)).filter((k) => k !== "data" && k !== "retheme").sort();
    const printed = async (theme: R): Promise<boolean> => (await run(theme, { themes: [{ name: "diffract", theme }] })).files["derivations.js"] !== undefined;
    expect(await names({ format: 2, colors: { ink: "#111111", soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } } })).toEqual(["alpha", "normalize"]);
    expect(await names({ format: 2, colors: { ink: "#111111" }, layout: { spacing: { base: 4, scale: { md: 4 } } } })).toEqual(["multiples", "normalize"]);
    expect(await names({ format: 2, layout: { spacing: { base: 4, scale: { md: 4 } } } })).toEqual(["multiples"]);
    expect(await names({ format: 2, colors: { ink: { base: "#112233", ladder: true } } })).toEqual(["ladder", "normalize"]);
    // a theme whose seeds have no dependent prints no module (Q820)
    expect(await printed({ format: 2, colors: { ink: "#111111" } })).toBe(false);
  });
  it("a ladder step the printed function computes equals the one the build computes, for a seed outside sRGB too (the map is the build's)", async () => {
    const theme = { format: 2, colors: { vivid: { base: "oklch(70% 0.35 140)", ladder: true } } };
    const { files, model } = await run(theme, { themes: [{ name: "diffract", theme }] });
    const m = await loadModule(files);
    const ladderLightness = ladderLightnessOf(files["derivations.js"]!);
    for (const [path, r] of Object.entries((m["data"] as R)["resolved"]) as [string, R][]) {
      const src = colourOf(model, r["source"]);
      const lad = (m["data"] as R)["ladders"][r["source"]];
      const got = r["anchor"] === true ? m["normalize"](src, true) : m["normalize"](m["ladder"](src, r["l"] ?? ladderLightness(r["label"], lad.anchor, src.l * 100, lad.row === "neutral"), r["c"], r["h"]));
      expect(dE(got, colourOf(model, path)), path).toBeLessThan(0.05);
    }
  });
  it("Q853: Seeds is the nested partial raw theme: the oracle's seeds compile against it, a dotted key and a wrong value type do not", async () => {
    const { dts } = { dts: (await example()).files["derivations.d.ts"]! };
    const dir = mkdtempSync(join(tmpdir(), "refract-seeds-"));
    writeFileSync(join(dir, "derivations.d.ts"), dts);
    const check = (body: string): string => {
      writeFileSync(join(dir, "check.ts"), `import { retheme } from "./derivations.js";\n${body}\n`);
      writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, noEmit: true, module: "esnext", moduleResolution: "bundler", skipLibCheck: false, types: [] }, files: ["check.ts"] }));
      try {
        execFileSync(join(__dirname, "../../../node_modules/.bin/tsc"), ["-p", join(dir, "tsconfig.json")], { stdio: "pipe" });
        return "";
      } catch (e) {
        return String((e as { stdout: Buffer }).stdout);
      }
    };
    writeFileSync(join(dir, "derivations.js"), "export const retheme = () => 0;\n");
    expect(check('retheme({ colors: { violet: { base: "oklch(56% 0.16 200)" } }, typography: { fontSize: { base: 18, scale: { ratio: 1.333 } } }, layout: { spacing: { base: 5 } } });')).toBe("");
    expect(check('retheme({ colors: { violet: "#336699" } });')).toBe("");
    expect(check('retheme({ "colors.violet.base": "#336699" });')).toContain("error TS");
    expect(check("retheme({ layout: { spacing: { base: true } } });")).toContain("error TS");
  }, 60_000);
  it("types: every name the module exports is declared in derivations.d.ts", async () => {
    const { files } = await example();
    const dts = files["derivations.d.ts"]!;
    for (const n of ["data", "normalize", "ladder", "alpha", "contrast", "modular", "multiples", "retheme"]) expect(dts, n).toMatch(new RegExp(`export declare (const|function) ${n}\\b`));
    expect(dts).toContain("namespace retheme");
  });
  it("Q846, Q848, Q849: the printed code (retheme and retheme.apply, not the data) is at most 7,248 B gzip (7 KB + 80 B: the user 2026-12-21 for Q1056, raised 2026-12-22 for scale.at per-cell pins, Q1190), on the worked example and on a small ladder theme", async () => {
    const codeOf = (js: string): string => js.slice(js.indexOf("\n", js.indexOf("export const data")));
    const js = (await example()).files["derivations.js"]!;
    const ladder = { format: 2, colors: { ink: { base: "#112233", ladder: true }, soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } } };
    const small = (await run(ladder, { themes: [{ name: "diffract", theme: ladder }] })).files["derivations.js"]!;
    expect(gzipSync(js, { level: 9 }).length).toBeLessThan(Buffer.byteLength(js) / 5);
    for (const [what, text] of [["worked example", js], ["small ladder theme", small]] as const) expect(gzipSync(codeOf(text), { level: 9 }).length, what).toBeLessThanOrEqual(7248);
    // a theme with brands in its sheet also carries the code for them, under a line of its own
    const theme = (await worked()) as R;
    const branded = { ...theme, brands: { acme: { colors: { violet: { base: "oklch(58% 0.19 150)" } } }, zed: { colors: { red: { base: "oklch(55% 0.2 340)" } } } } };
    const withBrands = (await run(branded, { themes: [{ name: "diffract", theme: branded }] })).files["derivations.js"]!;
    expect(gzipSync(codeOf(withBrands), { level: 9 }).length, "a theme with brands").toBeLessThanOrEqual(8064);
    // and so does one with a value per breakpoint
    const wide = (t: R): R => ({ ...t, breakpoints: { md: 768 }, layout: { ...t["layout"], sizes: { ...t["layout"]?.["sizes"], box: { base: 10, at: { md: 20 } } } } });
    for (const [what, t, max] of [["a theme with widths", theme, 7680], ["a theme with widths and brands", branded, 8640]] as const) {
      const text = (await run(wide(t), { themes: [{ name: "diffract", theme: wide(t) }] })).files["derivations.js"]!;
      expect(text, what).toContain("@media");
      expect(gzipSync(codeOf(text), { level: 9 }).length, what).toBeLessThanOrEqual(max);
    }
  });
  it("Q846: the printed code is the minified source: retheme and every function print as the table says, with the error messages kept", async () => {
    const js = (await example()).files["derivations.js"]!;
    expect(PRINTED_MIN[hashOf(RETHEME_SOURCE)]).toBeDefined();
    expect(js).toContain(PRINTED_MIN[hashOf(RETHEME_SOURCE)]!.replace(/^function retheme/, "export function retheme"));
    const model = (await example()).model;
    for (const f of model.derivations!.functions) expect(js, f.name).toContain(PRINTED_MIN[hashOf(f.source)] ?? "no minified text for " + f.name);
    expect(js).toContain("is not a seed of this theme");
    // both forms of retheme and retheme.apply are in the table: a hash that misses would print the long text
    const theme = (await worked()) as R;
    const branded = { ...theme, brands: { acme: { colors: { violet: { base: "oklch(58% 0.19 150)" } } } } };
    const withBrands = (await run(branded, { themes: [{ name: "diffract", theme: branded }] })).files["derivations.js"]!;
    // a theme with a value per breakpoint prints a form of its own, a theme without one no byte of it
    const wide = (t: R): R => ({ ...t, breakpoints: { md: 768 }, layout: { ...t["layout"], sizes: { ...t["layout"]?.["sizes"], box: { base: 10, at: { md: 20 } } } } });
    const widths = (await run(wide(theme), { themes: [{ name: "diffract", theme: wide(theme) }] })).files["derivations.js"]!;
    const both = (await run(wide(branded), { themes: [{ name: "diffract", theme: wide(branded) }] })).files["derivations.js"]!;
    for (const text of [js, withBrands]) expect(/data\.widths|@media|rethemeAt/.test(text)).toBe(false);
    for (const [what, printed, sources] of [["with widths", widths, [RETHEME_WIDTHS_SOURCE, RETHEME_APPLY_SOURCE]], ["with both", both, [RETHEME_BRANDS_WIDTHS_SOURCE, RETHEME_APPLY_BRANDS_SOURCE]], ["without brands", js, [RETHEME_SOURCE, RETHEME_APPLY_SOURCE]], ["with brands", withBrands, [RETHEME_BRANDS_SOURCE, RETHEME_APPLY_BRANDS_SOURCE]]] as const)
      for (const source of sources) {
        const min = PRINTED_MIN[hashOf(source)];
        expect(min, what).toBeDefined();
        expect(printed, what).toContain(min!.replace(/^function retheme/, "export function retheme"));
        expect(printed, what).not.toContain("//#");
      }
    expect(js).not.toContain("/**"); // the functions' and retheme's doc comments are gone
  });
  it("Q846: the minified table is current: the generator, run with --check, finds nothing to write (run `node scripts/gen-printed-min.mjs` to write it)", () => {
    // it builds probe themes with core's built output, so it needs core's `dist` (the root `pnpm build` makes it)
    expect(() => execFileSync(process.execPath, ["scripts/gen-printed-min.mjs", "--check"], { cwd: join(__dirname, ".."), stdio: "pipe" })).not.toThrow();
  }, 60_000);
});

describe("the build summary names the module (Q823)", () => {
  const theme = { format: 2, colors: { ink: "#336699", soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } } };
  const withSize = (gzipSize?: unknown, extra: R = {}) => build(theme as never, { prefix: "df", adapters: [{ use: "css", ...extra }] } as never, { adapters: { css }, ...(gzipSize !== undefined && { gzipSize }) } as never);
  it("build() fills summary.derivations from the file the adapter marked: instance/path, raw bytes, and the gzip the caller's gzipSize gives; none with derivations: false", async () => {
    const r = await withSize((bytes: Uint8Array) => bytes.length - 7);
    const js = (r.outputs["css"] as Record<string, string>)["derivations.js"]!;
    expect(r.summary!.derivations).toEqual({ file: "css/derivations.js", raw: Buffer.byteLength(js), gzip: Buffer.byteLength(js) - 7 });
    expect((await withSize(() => 1, { derivations: false })).summary!.derivations).toBeUndefined();
  });
  it("Q827: without gzipSize there is no gzip, never a second number; a gzipSize that throws or returns no number is a warning and the build goes on without gzip", async () => {
    const none = await withSize();
    expect(none.summary!.derivations).toEqual({ file: "css/derivations.js", raw: expect.any(Number) });
    for (const bad of [() => { throw new Error("no zlib"); }, () => "12", () => Number.NaN]) {
      const r = await withSize(bad);
      expect(r.model).toBeDefined();
      expect(r.summary!.derivations).toEqual({ file: "css/derivations.js", raw: expect.any(Number) });
      const m = r.messages.filter((x) => x.path === "options.gzipSize");
      expect(m.map((x) => [x.code, x.level])).toEqual([["build.gzip-size-failed", "warning"]]);
      expect(m[0]!.problem).toMatch(/threw: no zlib|returned "12"|returned NaN/); // Q860: the value as returned, NaN not printed as null
    }
  });
});

describe("one source of the colour functions (Q817): the build and the printed module agree", () => {
  const theme = (colors: R): R => ({ format: 2, colors });
  /** The build's colour of `path` against the module's: the functions applied from the source, mapped once at the end. */
  const parity = async (colors: R, path: string, steps: ((m: R, c: Colour) => Colour)[]): Promise<number> => {
    const t = theme(colors);
    const { files, model } = await run(t, { themes: [{ name: "diffract", theme: t }] });
    const m = await loadModule(files);
    const got = m["normalize"](steps.reduce((c, f) => f(m, c), colourOf(model, "colors.ink")));
    return dE(got, colourOf(model, path));
  };
  it("a one-step chain of each function: alpha, adjust, shift", async () => {
    expect(await parity({ ink: "#336699", x: { ref: "colors.ink", modifiers: [{ alpha: 0.4 }] } }, "colors.x", [(m, c) => m["alpha"](c, 0.4)])).toBeLessThan(0.05);
    expect(await parity({ ink: "#336699", x: { ref: "colors.ink", modifiers: [{ adjust: { l: 40, c: 0.5, h: 30 } }] } }, "colors.x", [(m, c) => m["adjust"](c, { l: 40, c: 0.5, h: 30 })])).toBeLessThan(0.05);
    expect(await parity({ ink: "#336699", x: { ref: "colors.ink", modifiers: [{ shift: 20 }] } }, "colors.x", [(m, c) => m["shift"](c, 20)])).toBeLessThan(0.05);
  });
  it("a two-step chain with an out-of-gamut middle step maps once at the end, as the build does (adjust c:3 then c:0.4: 10 dE when each step mapped)", async () => {
    const colors = { ink: "oklch(70% 0.15 140)", x: { ref: "colors.ink", modifiers: [{ adjust: { c: 3 } }, { adjust: { c: 0.4 } }] } };
    expect(await parity(colors, "colors.x", [(m, c) => m["adjust"](c, { c: 3 }), (m, c) => m["adjust"](c, { c: 0.4 })])).toBeLessThan(0.05);
  });
  it("hue wrap and alpha through a chain", async () => {
    const colors = { ink: "oklch(60% 0.12 350)", x: { ref: "colors.ink", modifiers: [{ adjust: { h: 40 } }, { alpha: 0.3 }] } };
    expect(await parity(colors, "colors.x", [(m, c) => m["adjust"](c, { h: 40 }), (m, c) => m["alpha"](c, 0.3)])).toBeLessThan(0.05);
  });
  it("every function the module prints loads and runs (adjust, shift too)", async () => {
    const t = theme({ ink: "#336699", a: { ref: "colors.ink", modifiers: [{ adjust: { l: 50 } }] }, b: { ref: "colors.ink", modifiers: [{ shift: 10 }] } });
    const m = await loadModule((await run(t, { themes: [{ name: "diffract", theme: t }] })).files);
    for (const n of ["adjust", "shift"]) expect(typeof m[n], n).toBe("function");
    expect(m["shift"]({ l: 0.5, c: 0.1, h: 20, alpha: 1 }, 10).l).toBeCloseTo(0.6, 9);
    expect(m["adjust"]({ l: 0.5, c: 0.1, h: 20, alpha: 1 }, { l: 80 }).l).toBeCloseTo(0.8, 9);
  });
});

describe("what prints the module (Q820)", () => {
  const t = { format: 2, colors: { ink: "#336699", soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } } };
  it("the option derivations: false turns it off; a second css instance does not write it again", async () => {
    const off = await build(t as never, { prefix: "df", adapters: [{ use: "css", derivations: false }] } as never, { adapters: { css } } as never);
    expect(Object.keys(off.outputs["css"] as object)).toEqual(["theme.css", "css-data.json", "_runtime.js", "_runtime.d.ts", "index.js", "index.d.ts"]);
    const two = await build(t as never, { prefix: "df", adapters: [{ use: "css" }, { use: "css", name: "second", out: "b" }] } as never, { adapters: { css } } as never);
    expect(Object.keys(two.outputs["css"] as object)).toContain("derivations.js");
    expect(Object.keys(two.outputs["second"] as object)).toEqual(["theme.css", "css-data.json"]);
  });
  it("the data is minified, the .d.ts types it, and a theme with no derivation prints none", async () => {
    const r = await build(t as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
    const files = r.outputs["css"] as Record<string, string>;
    expect(files["derivations.js"]).not.toContain('\n  "');
    expect(files["derivations.d.ts"]).toContain("export declare const data: Data;");
    const plain = await build({ format: 2, colors: { ink: "#336699" } } as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
    expect(Object.keys(plain.outputs["css"] as object)).toEqual(["theme.css", "css-data.json", "_runtime.js", "_runtime.d.ts", "index.js", "index.d.ts"]);
  });
});

