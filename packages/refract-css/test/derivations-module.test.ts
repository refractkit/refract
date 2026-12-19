// Step 129b (M1.T4.S9 part 2): `derivations.js`, the module: imports nothing, runs in Node, its functions reproduce the build's resolved colours (0.05 dE, hex +-1), prints only the functions the data uses, its data is 129a's,
// `retheme` is a stub that throws `not yet` (M1.T4.S10 writes it), the types beside it.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import type { Core, ThemeModel } from "@theme-registry/refract/adapter";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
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
    expect(js).not.toMatch(/^\s*export\s+.*\bfrom\b/m);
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
    const data = m["data"] as R;
    const checked: Record<string, number> = {};
    for (const [path, r] of Object.entries(data["resolved"]) as [string, R][]) {
      const want = colourOf(model, path);
      const source = colourOf(model, r["source"]);
      let got: Colour;
      // the functions work on colours as they come; the caller maps once, at the end of the chain (`normalize`)
      if (r["fn"] === "ladder") got = r["anchor"] === true ? m["normalize"](source, true) : m["normalize"](m["ladder"](source, r["l"], r["c"], r["h"]));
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
  it("retheme and retheme.apply are stubs that throw `not yet`", async () => {
    const m = await loadModule((await example()).files);
    expect(() => m["retheme"]({})).toThrow(/^not yet: /);
    expect(() => m["retheme"].apply({}, {})).toThrow(/^not yet: /);
  });
  it("prints only the functions the data uses: no ladder, no ladder function; no colour, no colour maths; no scale, no scale function", async () => {
    const names = async (theme: R): Promise<string[]> => Object.keys(await loadModule((await run(theme, { themes: [{ name: "diffract", theme }] })).files)).filter((k) => k !== "data" && k !== "retheme").sort();
    const printed = async (theme: R): Promise<boolean> => (await run(theme, { themes: [{ name: "diffract", theme }] })).files["derivations.js"] !== undefined;
    expect(await names({ format: 2, colors: { ink: "#111111", soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } } })).toEqual(["alpha", "normalize"]);
    expect(await names({ format: 2, colors: { ink: "#111111" }, layout: { spacing: { base: 4, scale: { md: 4 } } } })).toEqual(["multiples"]);
    expect(await names({ format: 2, colors: { ink: { base: "#112233", ladder: true } } })).toEqual(["ladder", "normalize"]);
    // a theme whose seeds have no dependent prints no module (Q820)
    expect(await printed({ format: 2, colors: { ink: "#111111" } })).toBe(false);
  });
  it("a ladder step the printed function computes equals the one the build computes, for a seed outside sRGB too (the map is the build's)", async () => {
    const theme = { format: 2, colors: { vivid: { base: "oklch(70% 0.35 140)", ladder: true } } };
    const { files, model } = await run(theme, { themes: [{ name: "diffract", theme }] });
    const m = await loadModule(files);
    for (const [path, r] of Object.entries((m["data"] as R)["resolved"]) as [string, R][]) {
      const got = r["anchor"] === true ? m["normalize"](colourOf(model, r["source"]), true) : m["normalize"](m["ladder"](colourOf(model, r["source"]), r["l"], r["c"], r["h"]));
      expect(dE(got, colourOf(model, path)), path).toBeLessThan(0.05);
    }
  });
  it("types: every name the module exports is declared in derivations.d.ts", async () => {
    const { files } = await example();
    const dts = files["derivations.d.ts"]!;
    for (const n of ["data", "normalize", "ladder", "alpha", "contrast", "modular", "multiples", "retheme"]) expect(dts, n).toMatch(new RegExp(`export declare (const|function) ${n}\\b`));
    expect(dts).toContain("namespace retheme");
  });
  it("bytes: raw and gzip of the module, of its data and of its code (reported)", async () => {
    const js = (await example()).files["derivations.js"]!;
    const code = js.slice(js.indexOf("function clamp"));
    const raw = Buffer.byteLength(js);
    const gz = gzipSync(js, { level: 9 }).length;
    expect(gz).toBeLessThan(raw / 5);
    expect(Buffer.byteLength(code)).toBeLessThan(9_000);
  });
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
    for (const bad of [() => { throw new Error("no zlib"); }, () => "12"]) {
      const r = await withSize(bad);
      expect(r.model).toBeDefined();
      expect(r.summary!.derivations).toEqual({ file: "css/derivations.js", raw: expect.any(Number) });
      const m = r.messages.filter((x) => x.path === "options.gzipSize");
      expect(m.map((x) => [x.code, x.level])).toEqual([["build.hook-failed", "warning"]]);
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
    expect(Object.keys(off.outputs["css"] as object)).toEqual(["theme.css"]);
    const two = await build(t as never, { prefix: "df", adapters: [{ use: "css" }, { use: "css", name: "second", out: "b" }] } as never, { adapters: { css } } as never);
    expect(Object.keys(two.outputs["css"] as object)).toContain("derivations.js");
    expect(Object.keys(two.outputs["second"] as object)).toEqual(["theme.css"]);
  });
  it("the data is minified, the .d.ts types it, and a theme with no derivation prints none", async () => {
    const r = await build(t as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
    const files = r.outputs["css"] as Record<string, string>;
    expect(files["derivations.js"]).not.toContain('\n  "');
    expect(files["derivations.d.ts"]).toContain("export declare const data: Data;");
    const plain = await build({ format: 2, colors: { ink: "#336699" } } as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
    expect(Object.keys(plain.outputs["css"] as object)).toEqual(["theme.css"]);
  });
});

