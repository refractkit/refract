// Step 216a (M1.T7.S8 part a): `refract migrate` rewrites the token values: tones and steps, colour functions, tuples, alpha, harmony, an `algorithm`, mode arrays, variants, `responsive`.
// What a rewrite reproduces is measured on the built theme (the CSS adapter's `:root` block) against 0.1's own formulas, in OKLab (ΔE ×100, 2 is the report's threshold).
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { css } from "@theme-registry/refract-css";
import { deltaE, fromOklch, parseColour, setLightnessHex, shiftHex, toHex, toOklch } from "../src/colour.ts";
import type { Rgb } from "../src/colour.ts";
import { migrate, renamesOf, runMigrate } from "../src/index.ts";
import type { ReportItem } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const HERE = `${__dirname}/`;
const fixture = (name: string): R => JSON.parse(readFileSync(`${HERE}fixtures/0.1/${name}.json`, "utf8")) as R;

/** The built theme: its messages, and the CSS adapter's file. */
async function built(raw: unknown): Promise<{ errors: string[]; css: string; messages: string[] }> {
  const r = await build(raw as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
  const messages = r.messages.map((m) => `${m.level} ${m.code} ${m.path ?? ""}: ${m.problem}`);
  return { errors: messages.filter((m) => m.startsWith("error")), css: String((r.outputs as R)["css"]?.["theme.css"] ?? ""), messages };
}
/** A variable's colour in the `:root` block, as sRGB, and its alpha. */
function colourOf(text: string, name: string): { rgb: Rgb; a: number } {
  const root = text.slice(text.indexOf(":root"), text.indexOf("}", text.indexOf(":root")));
  const m = new RegExp(`${name}: oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)(?: / ([\\d.]+))?\\);`).exec(root);
  if (m === null) throw new Error(`no ${name} in the :root block`);
  return { rgb: fromOklch({ L: Number(m[1]) * 100, C: Number(m[2]), h: Number(m[3]) }), a: m[4] === undefined ? 1 : Number(m[4]) };
}
const px = (text: string, name: string): number => {
  const m = new RegExp(`${name}: ([\\d.]+)(rem|px);`).exec(text);
  if (m === null) throw new Error(`no ${name}`);
  return m[2] === "rem" ? Number(m[1]) * 16 : Number(m[1]);
};
const rgbOf = (hex: string): Rgb => parseColour(hex)!.rgb;
const dE = (a: Rgb, hex: string): number => deltaE(a, rgbOf(hex));
const items = (r: ReturnType<typeof migrate>, kind: string): ReportItem[] => r.items.filter((i) => i.kind === kind);

describe("1. tones and ladders (Q1181)", () => {
  const r = migrate(fixture("values-colours"));
  const colors = r.raw["colors"] as R;

  it("a palette with steps gets ladder.labels on the curve that reproduces 0.1, the theme's range on each ladder, and the authored steps as pins", async () => {
    expect(colors.brand.ladder).toEqual({
      curve: "linear",
      labels: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950],
      lightness: [98, 12],
      at: { "50": { l: 95, c: 0.28 }, "900": "#1e1b4b" },
    });
    expect(colors.brand.harmony).toBe("complement");
    // colors.lightness is the ladders' own now: it is not a token of 0.2
    expect(colors).not.toHaveProperty("lightness");
    const b = await built(r.raw);
    expect(b.errors).toEqual([]);
    // the built steps are 0.1's: measured against 0.1's own variables in golden.test.ts (golden-a)
    // the harmony member is a palette of its own, with the source's ladder
    expect(b.css).toContain("--df-color-brand-complement-500:");
    expect(renamesOf(fixture("values-colours")).get("colors.brand.complement")).toBe("colors.brand-complement");
  });

  it("labels the line does not give (0.1 holds a lightness to 5-98) are pins of that lightness, and the built step is 0.1's", async () => {
    const out = migrate({ colors: { wide: { base: "#0d9488", steps: [10, 500, 990] } } });
    expect((out.raw["colors"] as R).wide.ladder).toEqual({ curve: "linear", labels: [10, 500, 990], at: { "10": { l: 98 }, "990": { l: 5 } } });
    const b = await built(out.raw);
    expect(b.errors).toEqual([]);
    // the built steps are 0.1's: golden.test.ts, golden-b (wide)
  });

  it("a referenced dark is a shift child, an unreferenced lighter is not written, and each is counted", async () => {
    expect(colors.sky).toEqual({ base: "#339af0", dark: { ref: "colors.sky", modifiers: [{ shift: -10 }] } });
    expect(colors.ink.light).toEqual({ ref: "colors.ink", modifiers: [{ shift: 10 }] });
    expect(colors.ink).not.toHaveProperty("lighter");
    expect(colors.ink).not.toHaveProperty("dark");
    const b = await built(r.raw);
    expect(dE(colourOf(b.css, "--df-color-sky-dark").rgb, shiftHex(rgbOf("#339af0"), -10))).toBeLessThanOrEqual(2);
    // the tones nothing reads are listed as dropped, with 0.1's variable, and are not rewrites (Q1206, Q1209)
    expect(r.dropped.find((d) => d.token === "colors.ink")?.names).toContain("lighter: --<prefix>-colors-ink-lighter");
    expect(r.rewrites).not.toHaveProperty("named-tone-dropped");
    expect(r.report).toContain("## Dropped");
    expect(r.report).toMatch(/\| ladder \| \d+ \|/);
  });

  it("lightenBy and darkenBy set the shift, and a tone compounds from the one before it", () => {
    const out = migrate({
      colors: {
        a: { base: "#e64980", lightenBy: 12, darkenBy: 15 },
        use: { base: "#000000", variants: { x: { ref: "colors.a.lighter" }, y: { ref: "colors.a.darker" }, z: { ref: "colors.a.dark" } } },
        b: { base: "#4c6ef5", variants: { dark: "#364fc7" } },
        useB: { ref: "colors.b.darker" },
      },
    });
    const c = out.raw["colors"] as R;
    expect(c.a.lighter).toEqual({ ref: "colors.a", modifiers: [{ shift: 24 }] });
    expect(c.a.darker).toEqual({ ref: "colors.a", modifiers: [{ shift: -30 }] });
    expect(c.a.dark).toEqual({ ref: "colors.a", modifiers: [{ shift: -15 }] });
    expect(c.a).not.toHaveProperty("light");
    // `darker` follows the authored `dark`, as 0.1 chains it
    expect(c.b.darker).toEqual({ ref: "colors.b.dark", modifiers: [{ shift: -10 }] });
  });

  it("a harmony alone (no steps) builds, each member a palette of its own", async () => {
    const out = migrate({ colors: { a: { base: "#0d9488", harmony: { triadic: ["mint", "coral"] } } } });
    expect((out.raw["colors"] as R).a).toEqual({ base: "#0d9488", harmony: { triadic: ["mint", "coral"] } });
    const b = await built(out.raw);
    expect(b.errors).toEqual([]);
    expect(b.css).toContain("--df-color-a-mint:");
    expect(b.css).toContain("--df-color-a-coral:");
    // 0.1's member is the source with its hue turned: the same lightness and chroma
    const o = toOklch(rgbOf("#0d9488"));
    expect(dE(colourOf(b.css, "--df-color-a-mint").rgb, toHex(fromOklch({ ...o, h: (o.h + 120) % 360 })))).toBeLessThanOrEqual(2);
    expect(renamesOf({ colors: { a: { base: "#0d9488", harmony: { triadic: ["mint", "coral"] } } } })).toEqual(new Map([["colors.a.mint", "colors.a-mint"], ["colors.a.coral", "colors.a-coral"]]));
  });

  it("a palette with steps and no named tones gets no named tone; tones: false drops its generated set", () => {
    const out = migrate({ colors: { a: { base: "#e64980", steps: [100, 500], lightenBy: 5 }, b: { base: "#4c6ef5", tones: false, variants: { hover: "#4263eb" } }, c: { ref: "colors.a.dark" } } });
    const c = out.raw["colors"] as R;
    expect(Object.keys(c.a)).toEqual(["base", "ladder"]);
    expect(c.b).toEqual({ base: "#4c6ef5", hover: "#4263eb" });
    expect(out.rewrites).not.toHaveProperty("tones-off");
  });
});

describe("2. colour functions, tuples and alpha", () => {
  const raw = {
    colors: {
      seed: {
        base: [76, 110, 245],
        variants: {
          d: { modifiers: [{ darken: 10 }] },
          l: { modifiers: [{ lighten: 8 }] },
          set: { modifiers: [{ setL: 30 }] },
          spin: { modifiers: [{ rotateHue: 40 }] },
          adj: { modifiers: [{ adjust: { l: 60, c: 0.5 } }] },
          glass: { modifiers: [{ alpha: 35 }] },
          chain: { modifiers: [{ darken: 5 }, { alpha: 50 }] },
          other: { ref: "colors.seed.d", modifiers: [{ lighten: 3 }] },
        },
      },
    },
  };
  it("each function is its 0.2 form, the tuple is hex, alpha is 0-1, and each is counted", () => {
    const r = migrate(raw);
    const s = (r.raw["colors"] as R).seed;
    expect(s.base).toBe("#4c6ef5");
    const mod = (m: unknown, ref = "colors.seed") => ({ ref, modifiers: m });
    expect(s.d).toEqual(mod([{ shift: -10 }]));
    expect(s.l).toEqual(mod([{ shift: 8 }]));
    expect(s.set).toEqual(mod([{ adjust: { l: 30 } }]));
    expect(s.spin).toEqual(mod([{ adjust: { h: 40 } }]));
    expect(s.adj).toEqual(mod([{ adjust: { l: 60, c: 0.5 } }]));
    expect(s.glass).toEqual(mod([{ alpha: 0.35 }]));
    expect(s.chain).toEqual(mod([{ shift: -5 }, { alpha: 0.5 }]));
    expect(s.other).toEqual(mod([{ shift: 3 }], "colors.seed.d"));
    expect(r.rewrites).toMatchObject({ tuple: 1, alpha: 2, "colour-function": 6 });
  });
  it("the theme builds, the alpha is as written and the base is the tuple (the other values are measured against 0.1's own in golden.test.ts)", async () => {
    const r = migrate(raw);
    const b = await built(r.raw);
    expect(b.errors).toEqual([]);
    expect(colourOf(b.css, "--df-color-seed-glass").a).toBeCloseTo(0.35, 3);
    expect(colourOf(b.css, "--df-color-seed-chain").a).toBeCloseTo(0.5, 3);
    expect(dE(colourOf(b.css, "--df-color-seed").rgb, "#4c6ef5")).toBeLessThanOrEqual(1);
  });
  it("a colour derived from a token keeps its functions rewritten, and an unknown function is not rewritten", () => {
    const r = migrate({ colors: { a: "#000", b: { ref: "colors.a", modifiers: [{ lighten: 20 }, { alpha: 10 }] }, c: { base: "#fff", variants: { x: { modifiers: [{ mix: 5 }] } } } } });
    const c = r.raw["colors"] as R;
    expect(c.b).toEqual({ ref: "colors.a", modifiers: [{ shift: 20 }, { alpha: 0.1 }] });
    // a function 0.1 did not have is copied with its token and listed
    expect(c.c.variants.x.modifiers).toEqual([{ mix: 5 }]);
    expect(r.items.map((i) => `${i.kind}:${i.path}`)).toContain("unmigrated:colors.c.variants");
  });
});

describe("3. the typography algorithm (Q1182)", () => {
  const modular = (b: number, k: string, step: number): number => b * Math.pow(1.25, step);
  it("a modular algorithm is scale data: the least-squares ratio, the anchor, precision 0, and the built steps are within 0.5px of the function's", async () => {
    const r = migrate({ typography: { fontSize: { base: 16, ratio: "major-third", precision: 0, algorithm: modular, variants: { hero: 72 } } } });
    const fs = (r.raw["typography"] as R).fontSize;
    expect(fs.scale).toEqual({ curve: "modular", ratio: 1.25, steps: ["xs", "sm", "md", "lg", "xl", "2xl", "3xl", "4xl"], anchor: "md", precision: 0 });
    expect(fs.hero).toBe(72);
    expect(fs).not.toHaveProperty("algorithm");
    expect(items(r, "no-curve")).toEqual([]);
    expect(r.rewrites["algorithm"]).toBe(1);
    const b = await built(r.raw);
    expect(b.errors).toEqual([]);
    [["xs", -2], ["sm", -1], ["md", 0], ["lg", 1], ["xl", 2], ["2xl", 3], ["3xl", 4], ["4xl", 5]].forEach(([k, e]) => {
      expect(Math.abs(px(b.css, `--df-text-${k}`) - Number(modular(16, "", e as number).toFixed(0)))).toBeLessThanOrEqual(0.5);
    });
  });
  it("an irregular algorithm is written out step by step, with one no-curve item", async () => {
    const T: Record<string, number> = { xs: 10, sm: 11, md: 16, lg: 18, xl: 30, "2xl": 31, "3xl": 70, "4xl": 71 };
    const r = migrate({ typography: { fontSize: { base: 16, ratio: "major-third", precision: 0, algorithm: (_b: number, k: string) => T[k]! } } });
    const fs = (r.raw["typography"] as R).fontSize;
    expect(fs).not.toHaveProperty("scale");
    expect(fs.base).toBe(16);
    for (const [k, v] of Object.entries(T)) if (k !== "md") expect(fs[k]).toBe(v);
    expect(items(r, "no-curve")).toHaveLength(1);
    expect(items(r, "no-curve")[0]).toMatchObject({ path: "typography.fontSize", what: expect.stringContaining("no modular curve") });
    const b = await built(r.raw);
    expect(b.errors).toEqual([]);
    for (const [k, v] of Object.entries(T)) expect(px(b.css, `--df-text-${k}`)).toBe(v);
  });
  it("a ratio with no algorithm is a modular scale at the font size's own precision; an authored step on a scale's name is a pin", () => {
    const r = migrate({ typography: { fontSize: { base: 16, ratio: "perfect-fourth", variants: { "4xl": 60 } } } });
    expect(((r.raw["typography"] as R).fontSize as R).scale).toEqual({ curve: "modular", ratio: "perfect-fourth", steps: ["xs", "sm", "md", "lg", "xl", "2xl", "3xl", "4xl"], anchor: "md", precision: 4, at: { "4xl": 60 } });
  });
  it("a function that throws is listed, not guessed", () => {
    const r = migrate({ typography: { fontSize: { base: 16, ratio: "major-third", algorithm: () => { throw new Error("no"); } } } });
    expect(r.items.map((i) => `${i.kind}:${i.path}`)).toContain("unmigrated:typography.fontSize.algorithm");
  });
});

describe("4. modes, variants, shadesFollowModes and responsive", () => {
  const raw = fixture("values-modes");
  const r = migrate(raw);
  const colors = r.raw["colors"] as R;

  it("a mode list is the token's table, a targeted entry is its child's, extras sit in the entry, and the whole theme builds", async () => {
    expect(colors.surface).toEqual({ base: "#ffffff", raised: "#f8f9fa", modes: { theme: { dark: "#111827" } } });
    expect(colors.fill.modes).toEqual({ tone: { danger: { ref: "colors.danger" } } });
    expect(colors.accent.modes).toEqual({ theme: { dark: { base: "#f783ac", text: "#000000" } } });
    expect(colors.accent.dark).toEqual({ base: "#a61e4d", modes: { theme: { dark: "#c2255c" } }, when: [{ if: { at: { max: "sm" } }, value: "#c92a2a" }] });
    expect(colors.accent.when).toEqual([{ if: { at: "xl" }, value: "#f03e3e" }]);
    const b = await built(r.raw);
    expect(b.errors).toEqual([]);
    expect(r.rewrites).toMatchObject({ modes: 5, responsive: 2 });
    expect(r.rewrites["ladder"]).toBeGreaterThan(0);
  });

  it("without shadesFollowModes what a mode's seed moves is a colour-table row naming the cell to pin, and what a mode entry sets itself is not; with it the shades follow and nothing is listed", () => {
    // the rows are measured against 0.1's own variables in golden.test.ts; here: which cells, and the cell each pin names
    const row = r.colours.find((c) => c.token === "colors.brand.500")!;
    expect(row).toMatchObject({ cell: "theme=dark", from: setLightnessHex(rgbOf("#6d28d9"), 50), to: setLightnessHex(rgbOf("#a78bfa"), 50), pin: "colors.brand.modes.theme.dark.ladder.at.500" });
    expect(row.deltaE).toBeGreaterThan(2);
    expect(r.report).toContain("| colors.brand.500 | theme=dark |");
    expect(r.report).toContain("colors.brand.modes.theme.dark.ladder.at.500");
    expect(r.colours.every((c) => c.token.startsWith("colors.") && c.pin !== undefined && c.deltaE > 2)).toBe(true);
    const f = migrate(raw, { shadesFollowModes: true });
    expect(f.colours).toEqual([]);
    expect(f.report).toContain("shades follow modes: yes (flag)");
    expect(r.report).toContain("shades follow modes: no (0.1's default)");
    expect(f.raw).toEqual(r.raw);
    // a lower threshold keeps what a higher one drops
    expect(migrate(raw, { deltaE: 50 }).colours).toEqual([]);
  });

  it("a palette's mode and breakpoint lists it cannot read stay, listed once under the token (the theme names md, so 0.1's default widths are written: step 221's done line)", () => {
    const out = migrate({ colors: { a: { base: "#fff", variants: { hover: "#eee" }, modes: [{ mode: "dark", base: "#000", target: "steps.500" }], responsive: [{ breakpoint: "md", orientation: "landscape", base: "#ccc" }] } } });
    const a = (out.raw["colors"] as R).a;
    expect(a.hover).toBe("#eee");
    expect(a.modes).toEqual([{ mode: "dark", base: "#000", target: "steps.500" }]);
    expect(a.responsive).toEqual([{ breakpoint: "md", orientation: "landscape", base: "#ccc" }]);
    expect(out.items.map((i) => `${i.kind}:${i.path}`)).toEqual(["done:breakpoints", "unmigrated:colors.a.modes", "unmigrated:colors.a.responsive"]);
  });

  it("a variant's extra is a child named for it, and the rename is listed", () => {
    const out = migrate(fixture("values-colours"));
    const c = out.raw["colors"] as R;
    expect(c.info).toEqual({ base: "#1c7ed6", line: "#74c0fc", "line-text": "#0b7285" });
    expect(items(out, "rename").find((i) => i.path === "colors.info")!.entries).toEqual(["colors.info.line.text -> colors.info.line-text"]);
  });
});

describe("5. tokens that are not colours", () => {
  const raw = fixture("values-tokens");
  const r = migrate(raw);
  const t = r.raw as R;
  it("variants are children, a ramp is scale data, responsive is when, modes is the table; it builds and the steps are 0.1's", async () => {
    expect(t.typography.lineHeight).toEqual({ base: 1.5, tight: 1.2, relaxed: 1.7 });
    expect(t.typography.fontSize.scale).toMatchObject({ curve: "modular", ratio: "major-third", anchor: "md", precision: 0, at: { "4xl": 56 } });
    expect(t.typography.fontSize.hero).toBe(72);
    expect(t.layout.spacing).toEqual({ base: 4, scale: { curve: "multiples", factors: { xs: 1, sm: 2, md: 4, lg: 6 } }, touch: 44, modes: { density: { compact: 3 } }, none: 0 });
    expect(t.layout.gutters).toEqual({ base: 16, none: 0, when: [{ if: { at: "md" }, value: 24 }, { if: { at: { max: "sm" } }, value: 12 }] });
    expect(t.layout.sizes.scale).toEqual({ curve: "modular", ratio: 2, steps: ["xs", "sm", "md"], anchor: "xs", precision: 4 });
    expect(t.borders.radius).toEqual({ base: 4, card: { ref: "layout.spacing.md" }, pill: 999, modes: { theme: { dark: 6 } } });
    const b = await built(r.raw);
    expect(b.errors).toEqual([]);
    // 0.1: the font steps are base * 1.25^n rounded to whole px; the spacing steps are step * multiplier; the sizes are base * 2^index
    for (const [k, v] of Object.entries({ xs: 10, sm: 13, md: 16, lg: 20, xl: 25, "2xl": 31, "3xl": 39, "4xl": 56 })) expect(px(b.css, `--df-text-${k}`), k).toBe(v);
    for (const [k, v] of Object.entries({ xs: 4, sm: 8, md: 16, lg: 24 })) expect(px(b.css, `--df-spacing-${k}`), k).toBe(v);
    for (const [k, v] of Object.entries({ xs: 100, sm: 200, md: 400 })) expect(px(b.css, `--df-sizes-${k}`), k).toBe(v);
    expect(r.rewrites).toMatchObject({ ramp: 3, responsive: 2, modes: 2 });
    expect(r.rewrites["variant"]).toBeGreaterThan(0);
  });
  it("a token with a variant that is a structure, or a base that is one, is left to the copy and listed (layout's container is the structures pass's since 220b, never a token)", () => {
    const out = migrate({ layout: { container: { base: "fixed", variants: { narrow: { base: "fixed", maxWidth: "md" } } }, spacing: { base: 4, variants: { a: 1 } } }, effects: { shadow: { base: { offsetX: 0 }, variants: { s: { offsetX: 1 } } } } });
    expect(Object.keys(out.raw["layout"] as R)).toEqual(["container", "spacing"]);
    expect((out.raw["layout"] as R).container).toEqual({ base: "fixed", inset: { ref: "layout.spacing" }, narrow: { base: "fixed", maxWidth: "md" } });
    expect(out.items.map((i) => `${i.kind}:${i.path}`)).toEqual(expect.arrayContaining(["unmigrated:effects.shadow.variants"]));
    expect(out.items.filter((i) => i.kind === "unmigrated").map((i) => i.path)).toEqual(["effects.shadow.variants"]);
    expect((out.raw["layout"] as R).spacing).toEqual({ base: 4, a: 1, none: 0 });
  });
  it("the tokens keep 0.1's order inside a subsystem, the rewritten ones among the copied", () => {
    const out = migrate({ layout: { a: 1, b: { base: 2, variants: { x: 3 } }, c: 3 } });
    expect(Object.keys(out.raw["layout"] as R)).toEqual(["a", "b", "c", "container"]); // the container 0.1 printed is written after the tokens
  });
  it("a baseFontSize other than 16 is listed as the top-level rootSize", () => {
    const out = migrate({ typography: { fontSize: { base: 16, ratio: "major-third", baseFontSize: 10 } } });
    expect(out.items.map((i) => `${i.kind}:${i.path}`)).toContain("unmigrated:typography.fontSize.baseFontSize");
  });
});

describe("6. the pass shares the domains with `domains`", () => {
  it("a token the values pass writes is not copied again, and an untouched one is copied once with its 0.1-only keys listed", () => {
    const out = migrate({ colors: { a: { base: "#fff", variants: { x: "#000" } }, plain: "#111", recipes: { solid: {} } } });
    const colors = out.raw["colors"] as R;
    // the recipes are the components pass's (217): an empty group is an empty mixin group
    expect(Object.keys(colors)).toEqual(["a", "plain", "mixins"]);
    expect(colors.a).toEqual({ base: "#fff", x: "#000" });
    expect(out.items.map((i) => `${i.kind}:${i.path}`)).toEqual([]);
  });
});

describe("7. the command", () => {
  const made: string[] = [];
  const temp = (files: Record<string, string>): string => {
    const dir = mkdtempSync(join(tmpdir(), "refract-migrate-values-"));
    made.push(dir);
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
    return dir;
  };
  afterAll(() => {
    for (const d of made) rmSync(d, { recursive: true, force: true });
  });
  const run = async (cwd: string, ...args: string[]): Promise<{ code: number; out: string; err: string }> => {
    let out = "";
    let err = "";
    const code = await runMigrate(args, { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
    return { code, out, err };
  };

  it("the colour, token and mode fixtures migrate to a theme that builds (exit 0), with the mechanical table in the report", async () => {
    for (const name of ["values-colours", "values-tokens", "values-modes"]) {
      const dir = temp({ [`${name}.json`]: readFileSync(`${HERE}fixtures/0.1/${name}.json`, "utf8") });
      const r = await run(dir, `${name}.json`);
      expect(r.code, `${name}: ${r.out}${r.err}`).toBe(0);
      const report = readFileSync(join(dir, "migrate-report.md"), "utf8");
      expect(report).toContain("## Mechanical rewrites");
      expect(report).toContain(name === "values-tokens" ? "| variant |" : "| ladder |");
      // every error of core's check would be an item
      expect(report).not.toContain("check:");
    }
  });

  it("a build config's shadesFollowModes is read, and an algorithm in a TS theme is evaluated", async () => {
    const src = `export default {
  raw: {
    typography: { fontSize: { base: 16, ratio: "major-third", precision: 0, algorithm: (b, k, step) => b * Math.pow(1.25, step) } },
    colors: { brand: { base: "#6d28d9", steps: [500], modes: [{ mode: "dark", base: "#a78bfa" }] } },
  },
  shadesFollowModes: true,
  targets: [],
};\n`;
    const dir = temp({ "theme.config.mts": src });
    const r = await run(dir, "theme.config.mts", "--json");
    expect(r.code, r.out + r.err).toBe(0);
    const theme = JSON.parse(readFileSync(join(dir, "theme.json"), "utf8")) as R;
    expect(theme.typography.fontSize.scale).toMatchObject({ curve: "modular", ratio: 1.25, precision: 0 });
    expect(theme.colors.brand.modes).toEqual({ theme: { dark: "#a78bfa" } });
    const report = readFileSync(join(dir, "migrate-report.md"), "utf8");
    expect(report).toContain("shades follow modes: yes (config)");
    expect(report).not.toContain("## Colour changes");
    // without the flag the same theme lists the moved shade
    const dir2 = temp({ "theme.config.mts": src.replace("shadesFollowModes: true,", "") });
    expect((await run(dir2, "theme.config.mts")).code).toBe(0);
    expect(readFileSync(join(dir2, "migrate-report.md"), "utf8")).toContain("## Colour changes (ΔE > 2.0)");
  });

  it("the source line of a moved token is its 0.1 line", async () => {
    const dir = temp({ "v.json": readFileSync(`${HERE}fixtures/0.1/values-colours.json`, "utf8") });
    const r = await run(dir, "v.json", "--json");
    const items = (JSON.parse(r.out) as { result: { items: ReportItem[] } }).result.items;
    const rename = items.find((i) => i.kind === "rename" && i.path === "colors.brand")!;
    expect(rename.source).toEqual({ file: "v.json", line: 7 });
  });
});

describe("8. the fix round of the review (Q1205-Q1209, findings 3, 4, 8, 9)", () => {
  it("a bare alias in a variant or in a mode entry gets its path, and the theme builds (finding 4)", async () => {
    const out = migrate({ colors: { link: { base: "#1c7ed6", variants: { hover: "#1971c2", active: { ref: "hover" } }, modes: [{ mode: "dark", base: "#74c0fc" }, { mode: "dark", target: "active", ref: "hover" }] } } });
    const c = (out.raw["colors"] as R).link;
    expect(c.active.base).toEqual({ ref: "colors.link.hover" });
    expect(c.active.modes).toEqual({ theme: { dark: { ref: "colors.link.hover" } } });
    expect((await built(out.raw)).errors).toEqual([]);
  });

  it("the extra a variant inherits is in the rename table (finding 8)", () => {
    const o = { colors: { brand: { base: "#6d28d9", text: "#fff", variants: { hover: "#5b21b6", own: { base: "#111", text: "#eee" } } } } };
    const map = renamesOf(o);
    expect(map.get("colors.brand.hover.text")).toBe("colors.brand.text");
    expect(map.get("colors.brand.own.text")).toBe("colors.brand.own-text");
  });

  it("alpha is held to 0-100, a pin of adjust gets its lightness, steps: [] is no steps, spacing keeps its none (finding 9)", async () => {
    const out = migrate({
      colors: {
        a: { base: "#6d28d9", tones: false, variants: { fade: { modifiers: [{ alpha: 150 }] }, clear: { modifiers: [{ alpha: -5 }] } } },
        b: { base: "#6d28d9", steps: [100, 500], variants: { 500: { modifiers: [{ adjust: { c: 0.5 } }] } } },
        e: { base: "#2f9e44", steps: [] },
        use: { ref: "colors.e.light" },
      },
      layout: { spacing: { base: 4, step: 4 } },
    });
    const c = out.raw["colors"] as R;
    expect(c.a.fade).toEqual({ ref: "colors.a", modifiers: [{ alpha: 1 }] });
    expect(c.a.clear).toEqual({ ref: "colors.a", modifiers: [{ alpha: 0 }] });
    expect(c.b.ladder.at["500"]).toEqual({ l: expect.any(Number), c: 0.5 });
    expect(c.e.light).toEqual({ ref: "colors.e", modifiers: [{ shift: 10 }] });
    expect(c.e).not.toHaveProperty("ladder");
    expect((out.raw["layout"] as R).spacing.none).toBe(0);
    expect((await built(out.raw)).errors).toEqual([]);
  });

  it("a tone after an authored derived tone is the base shifted by the sum; after a literal it is chained (finding 3)", () => {
    const out = migrate({
      colors: {
        d: { base: "#4c6ef5", variants: { dark: { modifiers: [{ darken: 5 }] } } },
        l: { base: "#4c6ef5", variants: { dark: "#364fc7" } },
        use: { variants: { x: { ref: "colors.d.darker" }, y: { ref: "colors.l.darker" } }, base: "#000000" },
      },
    });
    const c = out.raw["colors"] as R;
    expect(c.d.darker).toEqual({ ref: "colors.d", modifiers: [{ shift: -20 }] });
    expect(c.l.darker).toEqual({ ref: "colors.l.dark", modifiers: [{ shift: -10 }] });
  });

  it("--keep-tones writes every named tone, and nothing is dropped (Q1206)", () => {
    const o = { colors: { a: { base: "#e64980" } } };
    const kept = migrate(o, { keepTones: true });
    expect(Object.keys((kept.raw["colors"] as R).a)).toEqual(["base", "light", "lighter", "dark", "darker"]);
    expect(kept.dropped).toEqual([]);
    expect(migrate(o).dropped).toEqual([{ token: "colors.a", names: ["light: --<prefix>-colors-a-light", "lighter: --<prefix>-colors-a-lighter", "dark: --<prefix>-colors-a-dark", "darker: --<prefix>-colors-a-darker"] }]);
  });

  it("a ramp that is exactly modular at 0.1's precision keeps that precision; a ramp of a kind that refuses precision gets none (Q1208)", async () => {
    const exact = migrate({ typography: { fontSize: { base: 16, ratio: "major-third", algorithm: (b: number, _k: string, step: number) => b * Math.pow(1.25, step) } } });
    expect(((exact.raw["typography"] as R).fontSize as R).scale).toMatchObject({ curve: "modular", ratio: 1.25, precision: 4 });
    const t = migrate({ animation: { duration: { base: 200, ratio: 1.5 } }, layout: { sizes: { base: 100, ratio: 1.5 } } });
    expect(((t.raw["animation"] as R).duration as R).scale).not.toHaveProperty("precision");
    expect(((t.raw["layout"] as R).sizes as R).scale).toHaveProperty("precision", 4);
    expect((await built(t.raw)).errors).toEqual([]);
  });

  it("a keyword seed in a mode is one item per palette and cell, naming the cell to pin (Q1205)", () => {
    const out = migrate({ colors: { a: { base: "#4c6ef5", steps: [100, 500], modes: [{ mode: "dark", base: "tomato" }] } } });
    const it = out.items.find((i) => i.kind === "colour-unmeasured")!;
    expect(it.path).toBe("colors.a");
    expect(it.entries).toEqual(["colors.a.100", "colors.a.500"]);
    expect(it.fix).toContain("colors.a.modes.theme.dark.ladder.at.100");
  });

  it("a ladder step a mode entry sets itself is its pin in that mode's cell, and is no row (finding 2)", async () => {
    const out = migrate({ colors: { a: { base: "#4c6ef5", steps: [100, 500], modes: [{ mode: "dark", base: "#91a7ff" }, { mode: "dark", target: "500", base: "#102040" }] } } });
    expect(((out.raw["colors"] as R).a as R).modes).toEqual({ theme: { dark: { base: "#91a7ff", ladder: { at: { "500": "#102040" } } } } });
    expect(out.colours.map((c) => c.token)).not.toContain("colors.a.500");
    expect((await built(out.raw)).errors).toEqual([]);
  });

  it("a harmony on a palette with a ladder is an item: 0.2 gives each member the source's ladder (Q1209)", () => {
    const out = migrate({ colors: { a: { base: "#0d9488", steps: [100, 500], harmony: "complement" } } });
    expect(out.items.map((i) => i.kind)).toContain("harmony-ladder");
  });
});
