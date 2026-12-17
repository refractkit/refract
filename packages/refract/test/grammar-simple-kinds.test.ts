// M1.T1.S8 (part 4): the simple kinds' literal forms, and `css` lists and the number rule (step 72 sections 1, 5).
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
/** Fails in both; returns the messages. */
const fail = (d: unknown): string => {
  const m = errors(d);
  expect(m.length).toBeGreaterThan(0);
  expect(validateTs(d)).toBe(false);
  return m.map((x) => `${x.code} ${x.path}: ${x.problem} / ${x.fix}`).join("\n");
};
const slot = (domain: string, key: string) => (v: unknown) => theme({ [domain]: { [key]: v } });
const fontWeight = slot("typography", "fontWeight");
const textTransform = slot("typography", "textTransform");
const fontFamily = slot("typography", "fontFamily");
const lineHeight = slot("typography", "lineHeight");
const aspectRatio = slot("layout", "aspectRatio");
const style = slot("borders", "style");
const opacity = slot("effects", "opacity");
const zIndex = slot("effects", "zIndex");
const easing = slot("animation", "easing");
const css = (c: object) => theme({ components: { card: { css: c } } });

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
    for (const t of ["FontWeightToken", "TextTransformToken", "StrokeStyleToken", "OpacityToken", "IntegerToken", "RatioToken", "EasingToken", "CssListValue", "CssNoNumberValue"]) expect(d).toContain(`type ${t} =`);
    expect(d).not.toMatch(/type Css(Filter|Transform|BackdropFilter)Value =/);
  });
});

describe("2. kinds", () => {
  it("fontWeight", () => {
    for (const v of [450, "bold", 1, 1000, "normal", "lighter", "bolder"]) pass(fontWeight(v));
    for (const v of [1200, 450.5, 0, "heavy", ""]) fail(fontWeight(v));
    expect(fail(fontWeight("bld"))).toContain('did you mean "bold"');
  });
  it("textTransform", () => {
    pass(textTransform("uppercase"));
    pass(textTransform("full-size-kana"));
    expect(fail(textTransform("uppercse"))).toContain('did you mean "uppercase"');
    expect(fail(textTransform(4))).toContain("write one of: none, capitalize");
  });
  it("fontFamily and lineHeight", () => {
    pass(fontFamily("Inter, sans-serif"));
    fail(fontFamily(""));
    fail(fontFamily("   "));
    fail(fontFamily(400));
    for (const v of [1.5, 0, "24px", "normal"]) pass(lineHeight(v));
    fail(lineHeight(-1));
  });
  it("borders.style", () => {
    pass(style({ base: "solid", dashed: "dashed" }));
    expect(fail(style({ base: "solid", dashed: "wavy" }))).toContain("borders.style.dashed");
    expect(fail(style("wavy"))).toContain("wavy");
    fail(style(1));
  });
  it("opacity and zIndex", () => {
    pass(opacity({ base: 1, disabled: 0.4 }));
    pass(opacity(0));
    expect(fail(opacity({ base: 1, disabled: 1.4 }))).toContain("effects.opacity.disabled");
    fail(opacity("0.5"));
    pass(zIndex(-1));
    pass(zIndex({ base: 0, modal: 400 }));
    fail(zIndex(1.5));
    fail(zIndex("10"));
  });
  it("aspectRatio", () => {
    for (const v of ["16 / 9", "16/9", "1.5 / 1", 1.5]) pass(aspectRatio(v));
    for (const v of ["16:9", "0 / 9", "16 / 0", 0, -1, "16 /"]) fail(aspectRatio(v));
  });
  it("easing", () => {
    for (const v of ["ease", "linear", "step-end", "cubic-bezier(0.2, 0, 0, 1)", "cubic-bezier(.2,0,0,1.5)", "steps(4)", "steps(4, jump-end)", "steps(1, start)", "linear(0, 0.25 50%, 1)"]) pass(easing(v));
    for (const v of ["cubic-bezier(0.2, 0)", "bounce", "steps(0)", "steps(4, middle)", "linear()", 1]) fail(easing(v));
    expect(fail(easing("cubic-bezier(0.2, 0)"))).toContain("four numbers");
    expect(fail(easing("ese-in"))).toContain('did you mean "ease-in"');
  });
  it("a transition's and an animation's timingFunction read the same easing", () => {
    pass(theme({ animation: { transitions: { fade: { duration: 200, timingFunction: "steps(4, jump-end)" } } } }));
    expect(fail(theme({ animation: { transitions: { fade: { duration: 200, timingFunction: "bounce" } } } }))).toContain("not an easing");
    fail(theme({ animation: { animations: { spin: { keyframes: "k", timingFunction: "bounce" } } } }));
  });
});

describe("3. references and modes", () => {
  it("each slot takes a reference unchanged (TS data and JSON alias)", () => {
    const slots: [string, string, string][] = [
      ["typography", "fontWeight", "typography.fontWeight.bold"],
      ["typography", "textTransform", "typography.textTransform.caps"],
      ["typography", "fontFamily", "typography.fontFamily.body"],
      ["typography", "lineHeight", "typography.lineHeight.base"],
      ["layout", "aspectRatio", "layout.aspectRatio.wide"],
      ["borders", "style", "borders.style.base"],
      ["effects", "opacity", "effects.opacity.disabled"],
      ["effects", "zIndex", "effects.zIndex.modal"],
      ["animation", "easing", "animation.easing.out"],
    ];
    for (const [d, k, p] of slots) {
      pass(slot(d, k)({ ref: p }));
      pass(slot(d, k)({ base: { external: p } }));
      pass(slot(d, k)({ base: { var: "--x" } }));
      expect(json(slot(d, k)(`{${p}}`)).filter((m) => m.level === "error")).toEqual([]);
      expect(validateJson(slot(d, k)(`{${p}}`))).toBe(true);
      // a TS alias is the alias-in-TS error
      expect(errors(slot(d, k)(`{${p}}`)).map((m) => m.code)).toContain("ref.alias-in-ts");
    }
  });
  it("a mode entry with a bad literal fails at its path", () => {
    pass(opacity({ base: 1, modes: { theme: { dark: 0.8 } } }));
    const m = fail(opacity({ base: 1, modes: { theme: { dark: 2 } } }));
    expect(m).toContain("effects.opacity.modes.theme.dark");
    expect(fail(textTransform({ base: "none", modes: { theme: { dark: "loud" } } }))).toContain("typography.textTransform.modes.theme.dark");
    expect(fail(easing({ ease: { base: "ease", modes: { motion: { reduced: "bounce" } } } }))).toContain("animation.easing.ease.modes.motion.reduced");
  });
  it("the light/dark pair stays loose until M1.T1.S14", () => {
    pass(fontWeight([400, 700]));
  });
});

describe("4. css lists and the number rule", () => {
  it("a list on a list property", () => {
    pass(css({ boxShadow: [{ ref: "effects.shadow.sm" }, "0 0 0 1px red"], transition: ["opacity 1s", { ref: "animation.transitions.fade" }], backgroundImage: "none" }));
    expect(fail(css({ boxShadow: [] }))).toContain("shape.empty");
  });
  it("a list elsewhere says the string form", () => {
    const m = fail(css({ transitionProperty: ["color", "opacity"] }));
    expect(m).toContain('"color, opacity"');
    fail(css({ margin: [1, 2] }));
  });
  it("a number on a function-valued property names the function form", () => {
    expect(fail(css({ filter: 4 }))).toContain('filter: "blur(4px)"');
    expect(fail(css({ transform: 4 }))).toContain("translateX(4px)");
    pass(css({ filter: "blur(4px)", backdropFilter: { ref: "effects.blur.sm" }, transform: "none", margin: 4 }));
  });
  it("keyframes read the same declarations", () => {
    pass(theme({ animation: { keyframes: { spin: { from: { boxShadow: ["a", "b"] }, to: { transform: "none" } } } } }));
    fail(theme({ animation: { keyframes: { spin: { from: { filter: 3 } } } } }));
  });
  it("JSON agrees", () => {
    const d = css({ boxShadow: ["a", "b"], filter: 4 });
    expect(validateJson(d)).toBe(false);
    expect(json(d).filter((m) => m.level === "error").length).toBeGreaterThan(0);
  });
});

describe("5. value forms per kind (73f)", () => {
  const colours = (v: unknown) => theme({ colors: { x: v } });
  it("{ literal } takes any string on a kind that checks one (step 77b, Q573: the escape for CSS the pattern doesn't know)", () => {
    pass(fontWeight({ literal: "heavy" }));
    pass(fontWeight({ literal: "bold" }));
    // the escape for text that reads as an alias stays where any string is allowed
    expect(json(colours({ literal: "{draft}" })).filter((m) => m.level === "error")).toEqual([]);
    expect(validateJson(colours({ literal: "{draft}" }))).toBe(true);
    pass(colours({ literal: "{draft}" }));
    expect(fail(theme({ effects: { shadow: { sm: { literal: "0 1px 2px #000" } } } }))).toContain("shape.old-spelling");
    pass(theme({ effects: { shadow: { sm: { literal: "none" } } } }));
  });
  it("join is a value on string-valued kinds only", () => {
    const j = { join: ["calc(", { ref: "layout.spacing.sm" }, " * 2)"] };
    pass(theme({ layout: { spacing: { x: j } } }));
    pass(fontFamily(j));
    pass(lineHeight(j));
    pass(colours(j));
    pass(easing(j));
    expect(fail(theme({ effects: { shadow: { sm: j } } }))).toContain("write the value, or ref() a token");
    for (const f of [fontWeight, textTransform, style, opacity, zIndex, aspectRatio]) expect(fail(f(j))).toContain("write the value, or ref() a token");
    fail(theme({ effects: { gradient: { g: j } } }));
    fail(theme({ animation: { transitions: { t: j }, animations: { a: j }, keyframes: { k: j } } }));
    expect(json(fontWeight(j)).filter((m) => m.level === "error").length).toBeGreaterThan(0);
  });
  it("none switches an animation off", () => {
    pass(theme({ animation: { animations: { off: "none" } } }));
  });
  it("the light/dark pair is two values, each the slot's own", () => {
    pass(fontWeight([400, 700]));
    pass(fontWeight(["normal", "bold"]));
    pass(opacity([1, 0.8]));
    pass(colours(["#fff", "#000"]));
    pass(colours([{ ref: "colors.a" }, "#000"]));
    expect(fail(fontWeight(["heavy", 1200]))).toContain("heavy");
    expect(fail(fontWeight([400, 500, 600]))).toContain("modes table");
    expect(fail(fontWeight([400]))).toContain("two values");
    expect(fail(opacity([0.5, 7]))).toContain("effects.opacity");
    fail(opacity([0.5, "x"]));
    fail(easing(["ease", "bounce"]));
    fail(fontWeight([[400, 500], 700]));
  });
  it("a fontFamily list is no form: it names the stack", () => {
    const m = fail(fontFamily(["Inter", "sans-serif"]));
    expect(m).toContain("Inter, sans-serif");
    fail(fontFamily(["Inter"]));
  });
});
