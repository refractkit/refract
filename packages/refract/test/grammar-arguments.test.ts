// M1.T1.S8 (part 5): one argument shape per shipped function (step 72 section 4).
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
const text = (d: unknown) => errors(d).map((x) => `${x.code} ${x.path}: ${x.problem} / ${x.fix}`).join("\n");

/** One derived colour token with one modifier. */
const mod = (m: object) => theme({ colors: { a: { ref: "colors.b", modifiers: [m] } } });
const pass = (m: object) => {
  const d = mod(m);
  expect(errors(d)).toEqual([]);
  expect(validateTs(d)).toBe(true);
};
const fail = (m: object): string => {
  const d = mod(m);
  expect(errors(d).length).toBeGreaterThan(0);
  expect(validateTs(d)).toBe(false);
  return text(d);
};
const two = [{ ref: "colors.white" }, "#111"];

describe("1. goldens", () => {
  it("every golden still passes and type-checks", async () => {
    for (const f of ["json/theme.json", "json/brand-blue.json", "extras/json/extras.json", "harmony/json/harmony.json", "structures/json/structures.json"]) {
      expect(json(readJson(f))).toEqual([]);
      expect(validateJson(readJson(f))).toBe(true);
    }
    for (const f of ["theme/theme.ts", "theme/brand-blue.ts", "extras/theme/extras.ts", "harmony/theme/harmony.ts", "structures/theme/structures.ts"]) {
      const mod = (await import(pathToFileURL(golden(...f.split("/"))).href)) as { default: unknown };
      expect(ts(mod.default)).toEqual([]);
      expect(validateTs(mod.default)).toBe(true);
    }
    const d = emitTs([RawTheme, RawTheme.partial()]);
    for (const t of ["AlphaArg", "ContrastCandidates", "ContrastCandidate", "AdjustArg"]) expect(d).toContain(`type ${t} =`);
  });
});

describe("2. colour functions", () => {
  it("alpha", () => {
    for (const v of [0, 0.5, 1, { ref: "effects.opacity.disabled" }]) pass({ alpha: v });
    for (const v of [1.2, -0.1, "0.5", { ref: "a", modifiers: [{ pow: 2 }] }, { var: "--o" }]) fail({ alpha: v });
    expect(fail({ alpha: { ref: "a", modifiers: [{ pow: 2 }] } })).toContain("a derived opacity gets its own token");
  });
  it("shift", () => {
    for (const v of [-100, 0, 100, { ref: "x" }, { ref: "x", modifiers: [{ multiply: 2 }] }]) pass({ shift: v });
    for (const v of [120, -101]) fail({ shift: v });
  });
  it("adjust", () => {
    for (const v of [{ c: 0 }, { l: 50, c: 0.1, h: -20 }, { h: 300 }]) pass({ adjust: v });
    for (const v of [{}, { l: { ref: "x" } }, { l: 101 }, { c: -1 }, { x: 1 }, 5]) fail({ adjust: v });
  });
  it("contrast", () => {
    pass({ contrast: two });
    pass({ contrast: { candidates: two, method: "apca" } });
    pass({ contrast: { candidates: two } });
    fail({ contrast: [{ ref: "colors.white" }] });
    fail({ contrast: [{ ref: "a", modifiers: [{ alpha: 0.5 }] }, "#000"] });
    fail({ contrast: { candidates: two, method: "wcag3" } });
    fail({ contrast: { method: "apca" } });
    fail({ contrast: [{ ref: "colors.white" }, { join: ["a"] }] });
  });
});

describe("3. core functions", () => {
  it("multiply, add, pow, round", () => {
    for (const m of [{ multiply: 2 }, { multiply: { ref: "x", modifiers: [{ pow: 2 }] } }, { add: "1px" }, { add: 4 }, { add: { ref: "x" } }, { pow: 2 }, { pow: { ref: "x" } }, { round: 1 }, { round: 0.5 }]) pass(m);
    expect(fail({ multiply: [2, 3] })).toContain("[{ multiply: 2 }, { multiply: 3 }]");
    for (const m of [{ round: 0 }, { round: -1 }, { pow: "2" }, { add: { var: "--x" } }, { multiply: { external: "x.y" } }, { pow: { ref: "x", modifiers: [{ alpha: 1 }] } }]) fail(m);
    expect(fail({ add: { var: "--x" } })).toContain("its own token");
  });
  it("one function per entry and the near hint", () => {
    expect(fail({ alpah: 0.5 })).toContain('did you mean "alpha"');
    expect(text(mod({ alpha: 0.5, shift: 2 }))).toContain("shape.unknown-key");
  });
});

describe("4. JSON", () => {
  const j = (m: object) => theme({ colors: { a: { ref: "colors.b", modifiers: [m] } } });
  it("alias strings are refs in JSON and an error in TS", () => {
    for (const m of [{ alpha: "{effects.opacity.disabled}" }, { contrast: ["{colors.white}", "#111"] }, { shift: "{x.y}" }, { multiply: "{x.y}" }, { add: "{x.y}" }, { pow: "{x.y}" }]) {
      expect(json(j(m)).filter((x) => x.level === "error")).toEqual([]);
      expect(validateJson(j(m))).toBe(true);
      const t = errors(j(m));
      expect(t.length).toBeGreaterThan(0);
      expect(t.every((x) => x.code === "ref.alias-in-ts")).toBe(true);
      expect(validateTs(j(m))).toBe(false);
    }
    expect(json(j({ alpha: "half" })).filter((x) => x.level === "error").length).toBe(1);
    expect(validateJson(j({ alpha: "half" }))).toBe(false);
  });
});
