// M1.T1.S14: the token `at` map, palette steps, and what S5/S8 left loose (A0002.5, A0002.12, A0004.4).
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { RawTheme, RawThemeJson } from "../src/subsystems/index";
import type { RawTheme as RawThemeType } from "../src/core/types/index";
import { checkShape, emitJsonSchema, emitTs } from "../src/core/schema/index";

const theme = (o: object) => ({ format: 2, ...o });
const errors = (node: typeof RawTheme, d: unknown) => checkShape(node, d).filter((m) => m.level === "error");
const validate = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawThemeJson));
const ref = (path: string) => ({ ref: path });

/** Accepted by the TS check and, with the alias written as `{ ref }`, by the JSON check and Ajv. */
const pass = (d: unknown) => {
  expect(errors(RawTheme, d)).toEqual([]);
  expect(errors(RawThemeJson, d)).toEqual([]);
  expect(validate(d)).toBe(true);
};
/** Rejected with a fix by both checks; returns the TS messages. `carried`: whether Ajv rejects it too (false: a `refine` rule). */
const fail = (d: unknown, carried = true) => {
  const ms = errors(RawTheme, d);
  expect(ms.length).toBeGreaterThan(0);
  for (const m of ms) expect(m.fix, `${m.path}: ${m.problem}`).toBeTruthy();
  expect(errors(RawThemeJson, d).length).toBeGreaterThan(0);
  expect(validate(d)).toBe(!carried);
  return ms;
};

describe("1. accepted", () => {
  it("a token at map: a number, a ref, a child, a mode entry", () => {
    pass(theme({ layout: { gutters: { base: 16, at: { md: 24, lg: 32 } } } }));
    pass(theme({ colors: { x: "#111", a: { base: "#fff", at: { md: ref("colors.x") } } } }));
    pass(theme({ colors: { a: { base: "#fff", hover: { base: "#eee", at: { md: "#ddd" } } } } }));
    pass(theme({ colors: { a: { base: "#fff", modes: { theme: { dark: { base: "#111", at: { md: "#222" } } } } } } }));
    pass(theme({ colors: { a: { base: "#fff", modes: { theme: { dark: { hover: { base: "#111", at: { md: "#222" } } } } } } } }));
  });
  it("every slot takes at, beside when", () => {
    pass(theme({ typography: { fontWeight: { base: 400, at: { md: 500 } } }, borders: { style: { base: "solid", at: { md: "dashed" } } }, effects: { shadow: { base: "none", at: { md: "none" } } } }));
    pass(theme({ layout: { spacing: { base: 4, at: { md: 8 }, when: [{ if: { at: "lg" }, value: 12 }] } } }));
  });
  it("palette steps: a number, { step }, a label, a pair, a mode entry", () => {
    pass(theme({ colors: { accent: { palette: "violet", base: 400, hover: 300, subtle: { step: "750a" }, modes: { theme: { dark: 300 } } } } }));
    pass(theme({ colors: { accent: { palette: "violet", base: [600, 300], hover: { base: { step: 500 }, at: { md: 400 }, when: [{ if: { at: "md" }, value: { step: "100" } }] } } } }));
    pass(theme({ colors: { accent: { palette: "violet", modes: { theme: { dark: { base: 200, hover: { base: 100, modes: { tone: { danger: { step: 3 } } } } } } } } } }));
  });
  it("text is an ordinary name; on is any value", () => {
    pass(theme({ colors: { text: "#111", accent: { base: "#0a5", text: "#fff", on: "#fff" } } }));
    pass(theme({ colors: { brand: { base: "#0a5", on: ref("colors.text") }, text: "#111" } }));
    pass(theme({ colors: { brand: { base: "#0a5", on: { join: ["#", "fff"] } } } }));
  });
  it("a child theme may write at or a step without the palette (the merge decides)", () => {
    const partial = RawTheme.partial();
    expect(checkShape(partial, { format: 2, colors: { accent: { base: 400, at: { md: 300 } } } })).toEqual([]);
  });
});

describe("2. rejected, with a fix", () => {
  it("a container query in at: it lives on a part", () => {
    const [m] = fail(theme({ layout: { gutters: { base: 1, at: { "@card/md": 1 } } } }));
    expect(m).toMatchObject({ path: 'layout.gutters.at["@card/md"]', code: "name.invalid" });
    expect(m!.fix).toContain("on a part");
  });
  it("an empty at map", () => {
    const [m] = fail(theme({ layout: { gutters: { base: 1, at: {} } } }));
    expect(m).toMatchObject({ code: "shape.empty", path: "layout.gutters.at" });
  });
  it("a value that is not a value of the slot", () => {
    fail(theme({ layout: { gutters: { base: 1, at: { md: { css: {} } } } } }));
    fail(theme({ colors: { a: { base: "#fff", at: { md: { css: {} } } } } }));
  });
  it("a step without a palette: at the place, with the fix (a refine rule: Ajv can't carry it)", () => {
    const [m] = fail(theme({ colors: { accent: { base: 400 } } }), false);
    expect(m).toMatchObject({ path: "colors.accent.base", problem: "a palette step needs the role's palette" });
    expect(m!.fix).toContain('palette: "<name>"');
    expect(fail(theme({ colors: { accent: { hover: { step: 300 } } } }), false).map((x) => x.path)).toEqual(["colors.accent.hover"]);
    expect(fail(theme({ colors: { accent: { base: "#fff", modes: { theme: { dark: 300 } }, at: { md: 3 }, when: [{ if: { at: "md" }, value: { step: 1 } }] } } }), false).map((x) => x.path)).toEqual([
      "colors.accent.modes.theme.dark",
      "colors.accent.at.md",
      "colors.accent.when[0].value",
    ]);
    expect(fail(theme({ colors: { accent: { base: [600, 300] } } }), false).map((x) => x.path)).toEqual(["colors.accent.base[0]", "colors.accent.base[1]"]);
  });
  it("a bare number, a bare step or a bare pair of numbers as the whole token", () => {
    const [m] = fail(theme({ colors: { x: 300 } }));
    expect(m!.fix).toContain("palette");
    fail(theme({ colors: { x: { step: 300 } } }));
    fail(theme({ colors: { x: [600, 300] } }));
  });
  it("palette on a child or in a mode entry is the reserved-name error", () => {
    const codes = (d: unknown) => fail(d).map((m) => `${m.code} ${m.path}`);
    expect(codes(theme({ colors: { a: { palette: "v", base: 100, hover: { palette: "w" } } } }))).toContain("name.reserved colors.a.hover");
    expect(codes(theme({ colors: { a: { palette: "v", base: 100, hover: { base: 1, palette: "w" } } } }))).toContain("name.reserved colors.a.hover.palette");
    expect(codes(theme({ colors: { a: { palette: "v", base: 100, modes: { theme: { dark: { palette: "w" } } } } } }))).toContain("name.reserved colors.a.modes.theme.dark.palette");
  });
  it("a step outside colours", () => {
    const [m] = fail(theme({ layout: { spacing: { md: { step: 3 } } } }));
    expect(m!.path).toBe("layout.spacing.md");
    fail(theme({ layout: { spacing: { base: { step: 3 } } } }));
    fail(theme({ typography: { fontWeight: { base: 400, at: { md: { step: 1 } } } } }));
  });
});

describe("3. goldens and the types", () => {
  const TS_GOLDENS = ["theme/theme.ts", "theme/brand-blue.ts", "extras/theme/extras.ts", "harmony/theme/harmony.ts", "harmony/theme/clash.ts", "structures/theme/structures.ts"];
  const JSON_GOLDENS = ["json/theme.json", "json/brand-blue.json", "extras/json/extras.json", "harmony/json/harmony.json", "harmony/json/clash.json", "structures/json/structures.json"];
  it("every golden theme still shape-checks clean", async () => {
    for (const f of TS_GOLDENS) {
      const mod = (await import(pathToFileURL(golden(...f.split("/"))).href)) as { default: unknown };
      expect({ f, m: checkShape(RawTheme, mod.default) }).toEqual({ f, m: [] });
    }
    for (const f of JSON_GOLDENS) expect({ f, m: checkShape(RawThemeJson, JSON.parse(readFileSync(golden(...f.split("/")), "utf8"))) }).toEqual({ f, m: [] });
  });
  it("the types: one At type per slot prefix, one step form, no numbered names", () => {
    const d = emitTs([RawTheme]);
    expect(d).toMatch(/export type ColorAt = \{/);
    expect(d).toMatch(/export type LengthAt = \{/);
    expect(d).toMatch(/export type ColorStep = \{\s+step: number \| string;/);
    expect(d).not.toMatch(/export type [A-Za-z]+\d+At\b/);
    expect(d).not.toMatch(/export type (Length|Value|Number)Step\b/);
  });
});

describe("76b. review fixes", () => {
  const codes = (d: unknown, node: typeof RawTheme = RawTheme) => checkShape(node, d).filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`);

  it("F1: a warning does not switch the palette rule off", () => {
    const ms = checkShape(RawTheme, theme({ colors: { accent: { pallete: "violet", base: 400, hover: 300 } } }));
    expect(ms.some((m) => m.code === "shape.near-key")).toBe(true);
    expect(ms.filter((m) => m.level === "error").map((m) => m.path)).toEqual(expect.arrayContaining(["colors.accent.base", "colors.accent.hover"]));
  });

  it("F2: the whole colour token excludes a number, a step and a pair of numbers (in the types)", () => {
    // Each @ts-expect-error fails `pnpm typecheck` if the line compiles.
    // @ts-expect-error a bare number is not a colour
    const a: RawThemeType = { format: 2, colors: { x: 300 } };
    // @ts-expect-error a lone step is not a colour
    const b: RawThemeType = { format: 2, colors: { x: { step: 300 } } };
    // @ts-expect-error a pair of numbers is not a colour
    const c: RawThemeType = { format: 2, colors: { x: [600, 300] } };
    const ok: RawThemeType = { format: 2, colors: { x: "#fff", y: ["#fff", "#000"], z: { palette: "v", base: [600, 300], hover: { step: 3 }, modes: { theme: { dark: 300 } }, at: { md: 200 }, when: [{ if: { at: "md" }, value: 100 }] } } };
    void [a, b, c, ok];
  });

  it("F3: on is a child token: a value, a step, a pair, or { base, modes?, when?, at? }; the palette rule walks it", () => {
    pass(theme({ colors: { brand: { base: "#0a5", on: "#fff" } } }));
    pass(theme({ colors: { brand: { base: "#0a5", on: ["#fff", "#000"] } } }));
    pass(theme({ colors: { brand: { base: "#0a5", on: { base: "#000", modes: { theme: { dark: "#fff" } }, at: { md: "#111" } } } } }));
    pass(theme({ colors: { brand: { palette: "v", base: 600, on: 50, modes: { theme: { dark: { on: { step: 900 } } } } } } }));
    expect(codes(theme({ colors: { brand: { base: "#0a5", on: 50 } } }))).toEqual(["shape.wrong-form colors.brand.on"]);
    expect(codes(theme({ colors: { brand: { base: "#0a5", on: { base: 50 } } } }))).toEqual(["shape.wrong-form colors.brand.on.base"]);
    expect(codes(theme({ colors: { brand: { base: "#0a5", modes: { theme: { dark: { on: { step: 3 } } } } } } }))).toEqual(["shape.wrong-form colors.brand.modes.theme.dark.on"]);
    fail(theme({ colors: { brand: { base: "#0a5", on: { css: {} } } } }));
  });

  it("F4: a step beside other keys is the reserved name, not a bare step", () => {
    expect(codes(theme({ colors: { a: { base: "#fff", step: "#000" } } }))).toEqual(["name.reserved colors.a.step"]);
    expect(codes(theme({ colors: { a: { palette: "v", step: 300 } } }))).toEqual(["name.reserved colors.a.step"]);
    fail(theme({ colors: { a: { step: 300 } } }));
  });

  it("F5: a child theme may write a bare step, a number or a pair of numbers as a role's value", () => {
    const partial = RawTheme.partial();
    for (const accent of [300, { step: 300 }, [600, 300]]) expect(checkShape(partial, { format: 2, colors: { accent } })).toEqual([]);
  });

  it("F6: palette in a child entry is the reserved-name message", () => {
    const ms = checkShape(RawTheme, theme({ colors: { a: { palette: "v", base: 100, modes: { theme: { dark: { hover: { palette: "w", base: 1 } } } } } } }));
    expect(ms.map((m) => `${m.code} ${m.path}`)).toEqual(["name.reserved colors.a.modes.theme.dark.hover.palette"]);
  });

  it("F7: the where texts list at", () => {
    const msg = (d: unknown) => checkShape(RawTheme, d).map((m) => m.problem).join("\n");
    expect(msg(theme({ colors: { a: { base: "#fff", modes: { theme: { dark: { hover: { base: "#111", wrong: 1 } } } } } } }))).toContain("a mode entry (keys: base, modes, when, at, ladder)");
    expect(msg(theme({ colors: { a: { base: "#fff", hover: { base: "#111", wrong: 1 } } } }))).toContain("keys: base, modes, when, at, $description");

  });

  it("F8: an at key base, a range or a length point to the right place", () => {
    const [b] = fail(theme({ layout: { gutters: { base: 16, at: { base: 16 } } } }));
    expect(b).toMatchObject({ code: "name.reserved" });
    expect(b!.fix).toContain("base: … beside at");
    for (const k of [">=lg", "<sm"]) {
      const [m] = fail(theme({ layout: { gutters: { base: 16, at: { [k]: 24 } } } }));
      expect(m!.fix, k).toContain("when:");
    }
    // a width is declared as a breakpoint (Q1030)
    for (const k of ["768px", "48rem", "768"]) {
      const [m] = fail(theme({ layout: { gutters: { base: 16, at: { [k]: 24 } } } }));
      expect(m!.fix, k).toContain("declare it: breakpoints: { tablet: 700 }, then at: { tablet: … }");
    }
    pass(theme({ layout: { gutters: { base: 16, at: { "2xl": 24, md: 20 } } } }));
  });

  it("F9: core names no colour concept", () => {
    const src = readFileSync(new URL("../src/core/grammar/token.ts", import.meta.url), "utf8");
    expect(src.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "")).not.toMatch(/palette|"colou?r"/);
  });

  it("F10: a step number is a whole number from 0 to 1000", () => {
    for (const bad of [-1.5, 1200, 2.5]) {
      const [m] = fail(theme({ colors: { a: { palette: "v", base: bad } } }));
      expect(m!.problem).toContain("0 to 1000");
      fail(theme({ colors: { a: { palette: "v", base: { step: bad } } } }));
    }
    pass(theme({ colors: { a: { palette: "v", base: 0, hover: 1000, subtle: { step: "1200" } } } }));
  });

  it("slip: palette written as a path says to write the name", () => {
    const [m] = fail(theme({ colors: { a: { palette: "colors.violet", base: 1 } } }));
    expect(m!.fix).toBe('write "violet"');
  });
});
