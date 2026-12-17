// M1.T1.S8 (part 2): the generator shapes: `ladder`, `harmony`, `scale`, and the colour extra `on` (step 72 section 2).
import { Ajv2020 } from "ajv/dist/2020.js";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { checkShape, emitJsonSchema, emitTs } from "../src/core/schema/index";
import { RawTheme, RawThemeJson } from "../src/subsystems/index";

const theme = (o: object) => ({ format: 2, ...o });
const ts = (d: unknown) => checkShape(RawTheme, d);
const json = (d: unknown) => checkShape(RawThemeJson, d);
const validateTs = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawTheme));
const validateJson = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawThemeJson));
const errors = (d: unknown) => ts(d).filter((m) => m.level === "error");
const readJson = (f: string): unknown => JSON.parse(readFileSync(golden(...f.split("/")), "utf8"));

/** Passes in both the runtime check and Ajv. */
const pass = (d: unknown) => {
  expect(errors(d)).toEqual([]);
  expect(validateTs(d)).toBe(true);
};
/** Fails in the runtime check (the text returned) and, unless `looser`, in Ajv too. */
const fail = (d: unknown, looser = false): string => {
  const m = errors(d);
  expect(m.length).toBeGreaterThan(0);
  if (!looser) expect(validateTs(d)).toBe(false);
  return m.map((x) => `${x.path}: ${x.problem} / ${x.fix}`).join("\n");
};
const ladder = (l: unknown) => theme({ colors: { brand: { base: "#0a5", ladder: l } } });
const harmony = (h: unknown) => theme({ colors: { brand: { base: "#0a5", harmony: h } } });
const fs = (s: unknown) => theme({ typography: { fontSize: { base: 16, scale: s } } });

describe("1. goldens", () => {
  it("every golden still passes, and no key is left unknown", async () => {
    for (const f of ["json/theme.json", "json/brand-blue.json", "extras/json/extras.json", "harmony/json/harmony.json", "harmony/json/clash.json", "structures/json/structures.json"]) {
      expect(json(readJson(f))).toEqual([]);
      expect(validateJson(readJson(f))).toBe(true);
    }
    for (const f of ["theme/theme.ts", "theme/brand-blue.ts", "extras/theme/extras.ts", "harmony/theme/harmony.ts", "harmony/theme/clash.ts", "structures/theme/structures.ts"]) {
      const mod = (await import(pathToFileURL(golden(...f.split("/"))).href)) as { default: unknown };
      expect(ts(mod.default)).toEqual([]);
      expect(validateTs(mod.default)).toBe(true);
    }
    const d = emitTs([RawTheme]);
    expect(d).not.toMatch(/(ladder|harmony|scale|on)\??: unknown/);
  });
});

describe("2. ladder and harmony", () => {
  it("passes the documented forms", () => {
    for (const l of [true, "#0a5", { curve: "table" }, { curve: "linear", labels: [0, 1000] }, { curve: "linear", lightness: [96, 10] }, { labels: [100, 500, 900], at: { 200: { l: 90 }, 750: "#e9c8d0" }, anchor: 500 }]) pass(ladder(l));
    pass(theme({ colors: { brand: { base: "#0a5", modes: { palette: { pastel: { ladder: { at: { 200: "#e9c8d0" } } } } } } } }));
  });
  it("labels 0 and 1000 under table name colors.white; linear allows them", () => {
    expect(fail(ladder({ labels: [0, 500] }), true)).toContain("colors.white");
    expect(fail(ladder({ labels: [500, 1000] }), true)).toContain("colors.black");
    expect(fail(ladder({ at: { 1000: "#000" } }), true)).toContain("colors.black");
    expect(fail(ladder({ curve: "linear", labels: [1001] }), true)).toContain("0–1000");
    expect(fail(ladder({ labels: [500, 500] }))).toContain("twice");
    fail(ladder({ labels: [] }));
    fail(ladder({ labels: [1.5] }));
  });
  it("anchor and lightness depend on the curve", () => {
    expect(fail(ladder({ curve: "linear", anchor: 500 }), true)).toContain("table");
    expect(fail(ladder({ lightness: [96, 10] }), true)).toContain("linear");
    expect(fail(ladder({ curve: "linear", lightness: [10, 96] }), true)).toContain("lo not below hi");
    fail(ladder({ curve: "linear", lightness: [96] }));
    fail(ladder({ anchor: 550 }));
    fail(ladder({ at: { 200: { l: 120 } } }));
    fail(ladder({ at: { 200: { c: 0.1 } } }));
    fail(ladder({ at: { two: "#fff" } }));
  });
  it("keeps 0006.5's messages", () => {
    expect(errors(ladder({})).map((m) => m.code)).toEqual(["shape.empty"]);
    expect(errors(ladder(false))[0]!.problem).toContain("ladder: false");
  });
  it("harmony takes a scheme or one scheme with its members", () => {
    for (const h of ["triadic", { triadic: ["mint", "coral"] }, { complement: ["gold"] }, { tetradic: ["a", "b", "c"] }]) pass(harmony(h));
    expect(fail(harmony({ triadic: ["mint"] }))).toContain("2 colour names");
    expect(fail(harmony({ triadic: ["a", "b", "c"] }), true)).toContain("2 colour names");
    expect(fail(harmony({ triadic: ["a", "b"], complement: ["c"] }), true)).toContain("one scheme");
    expect(fail(harmony("tetradik"))).toContain('did you mean "tetradic"');
    expect(fail(harmony({ tetradik: ["a", "b", "c"] }))).toContain("tetradic");
    expect(fail(harmony("nothing-like-it"))).toContain("complement");
  });
});

describe("3. scale", () => {
  it("passes the shorthands and the parameter forms on typography.fontSize", () => {
    for (const s of ["major-third", 1.25, { sm: 2, md: 4 }, { ratio: "golden", steps: ["sm", "md", "lg"], anchor: "md" }, { ratio: 1.2, precision: 2 }, { curve: "multiples", factors: { a: 1, b: 2.5 }, precision: 4 }, { precision: 1 }]) pass(fs(s));
  });
  it("fails what step 72 section 2.2 rules out", () => {
    fail(fs(1));
    fail(fs("major-fourth"));
    expect(fail(fs({ ratio: 1.2, factors: { sm: 1 } }), true)).toContain("both written");
    expect(fail(fs({ curve: "multiples", ratio: 1.2 }), true)).toContain("modular");
    expect(fail(fs({ curve: "modular", factors: { a: 1 } }), true)).toContain("multiples");
    expect(fail(fs({ px: 2 }))).toContain("px");
    expect(fail(fs({ fluid: 1 }))).toContain("fluid");
    fail(fs({ precision: 7, ratio: 1.2 }));
    fail(fs({ sm: -1 }));
    fail(fs({}), true);
    fail(fs({ ratio: 1.2, steps: [] }));
    expect(fail(fs({ ratio: 1.2, steps: ["sm", "sm"] }), true)).toContain("twice");
    expect(fail(fs({ ratio: 1.2, steps: ["sm", "ratio"] }))).toContain("scale parameter");
    expect(fail(fs({ ratio: 1.2, anchor: "px" }))).toContain("scale parameter");
    expect(fail(fs({ ratio: 1.2, steps: ["sm", "md"], anchor: "lg" }), true)).toContain("not in steps");
    pass(fs({ ratio: 1.2, steps: ["xs", "2xl"], anchor: "xs" }));
  });
  it("precision is for length slots; the others name their rounding", () => {
    const op = (s: unknown) => theme({ effects: { opacity: { base: 1, scale: s } } });
    pass(op({ factors: { a: 0.5 } }));
    pass(op("minor-third"));
    expect(fail(op({ factors: { a: 0.5 }, precision: 2 }))).toContain("opacity steps round to 2 places");
    expect(fail(theme({ animation: { duration: { base: 200, scale: { ratio: 1.5, precision: 1 } } } }))).toContain("whole ms");
    pass(theme({ layout: { spacing: { base: 4, scale: { ratio: 1.5, precision: 1 } } }, borders: { radius: { base: 2, scale: { precision: 0, ratio: 2 } } } }));
  });
  it("a scale under a mode entry is the same form", () => {
    pass(theme({ layout: { spacing: { base: 4, modes: { density: { compact: { scale: "minor-third" } } } } } }));
    pass(theme({ layout: { spacing: { base: 4, modes: { density: { compact: { scale: { ratio: 1.1, precision: 2 } } } } } } }));
    fail(theme({ effects: { opacity: { base: 1, modes: { density: { compact: { scale: { precision: 2 } } } } } } }));
  });
  it("slots of a kind share the type names", () => {
    const d = emitTs([RawTheme]);
    expect(d.match(/^export type LengthScale =/gm)).toHaveLength(1);
    // a kind that is not a length names its own scale (its rounding words are in the precision message)
    for (const t of ["OpacityScale", "IntegerScale", "TimeScale"]) expect(d.match(new RegExp(`^export type ${t} =`, "gm"))).toHaveLength(1);
    expect(d.match(/^export type Ladder =/gm)).toHaveLength(1);
    expect(d).toMatch(/precision\?: never/);
  });
});

describe("4. on", () => {
  it("is a colour extra holding any value form", () => {
    pass(theme({ colors: { brand: { base: "#0a5", on: "#fff" } } }));
    pass(theme({ colors: { brand: { base: "#0a5", on: { ref: "colors.white" } } } }));
    pass(theme({ colors: { white: "#fff", on: "#111" } }));
    expect(json(theme({ colors: { brand: { base: "#0a5", on: "{colors.white}" } } }))).toEqual([]);
  });
  it("is a mode-entry key (a role's dark on), but not a child's key", () => {
    pass(theme({ colors: { brand: { base: "#0a5", on: "#fff", modes: { theme: { dark: { on: "#000" } } } } } }));
    expect(fail(theme({ colors: { brand: { base: "#0a5", hover: { base: "#111", on: "#fff" } } } }))).toContain("on");
  });
});
