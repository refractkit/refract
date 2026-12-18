// M1.T1.S8 (part 3): the structured kinds: shadow, gradient, transition, animation, keyframes (step 72 section 3).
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
  return m.map((x) => `${x.code} ${x.path}: ${x.problem} / ${x.fix}`).join("\n");
};
const shadow = (v: unknown) => theme({ effects: { shadow: v } });
const gradient = (v: unknown) => theme({ effects: { gradient: v } });
const transitions = (v: unknown) => theme({ animation: { transitions: v } });
const animations = (v: unknown) => theme({ animation: { animations: v } });
const keyframes = (v: unknown) => theme({ animation: { keyframes: v } });

const ink = { ref: "colors.ink" };
const layer = { offsetY: 1, blur: 2, color: ink };
const stops = [{ color: { ref: "colors.a" } }, { color: { ref: "colors.b" }, position: 1 }];

describe("1. goldens", () => {
  it("every golden still passes, and no structured slot is left unknown", async () => {
    for (const f of ["json/theme.json", "json/brand-blue.json", "extras/json/extras.json", "harmony/json/harmony.json", "structures/json/structures.json"]) {
      expect(json(readJson(f))).toEqual([]);
      expect(validateJson(readJson(f))).toBe(true);
    }
    for (const f of ["theme/theme.ts", "theme/brand-blue.ts", "extras/theme/extras.ts", "harmony/theme/harmony.ts", "structures/theme/structures.ts"]) {
      const mod = (await import(pathToFileURL(golden(...f.split("/"))).href)) as { default: unknown };
      expect(ts(mod.default)).toEqual([]);
      expect(validateTs(mod.default)).toBe(true);
    }
    const d = emitTs([RawTheme]);
    for (const t of ["ShadowToken", "GradientToken", "TransitionToken", "AnimationToken", "KeyframesToken", "ShadowLayer", "Gradient", "Transition", "Animation", "Keyframes"]) expect(d).toContain(`type ${t} =`);
    expect(d).not.toMatch(/(shadow|gradient|transitions|animations|keyframes)\??: unknown/);
  });
});

describe("2. shadow and gradient", () => {
  it("passes layers, lists, none and references", () => {
    for (const v of [layer, [layer, { ...layer, inset: true, spread: -2, offsetX: "2px" }], "none", { ref: "effects.shadow.base" }, { external: "effects.shadow.base" }, { var: "--s" }, { ...layer, color: { ref: "colors.ink", modifiers: [{ alpha: 0.1 }] } }, { ...layer, color: "transparent" }, { ...layer, blur: { ref: "layout.spacing.sm" } }]) pass(shadow(v));
    pass(gradient({ type: "radial", stops, position: [50, 50] }));
    expect(fail(gradient({ stops, position: [50, 50] }), true)).toContain("no centre");
    pass(gradient([{ type: "radial", shape: "circle", position: [50, 50], stops }, { type: "conic", angle: 90, stops }, "none"].slice(0, 2)));
    pass(gradient("none"));
  });
  it("a literal colour is an error with the fix", () => {
    const m = fail(shadow({ ...layer, color: "#000" }));
    expect(m).toContain("literal colour in a structured field");
    expect(m).toContain('ref("colors.ink")');
    fail(gradient({ stops: [{ color: "#fff" }, { color: { ref: "colors.b" } }] }));
  });
  it("names a missing key, an empty list, and the layer form for a CSS string", () => {
    expect(fail(shadow({ offsetY: 1, color: ink }))).toContain("blur");
    expect(fail(shadow({ blur: 2, color: ink }))).toContain("offsetY");
    expect(fail(shadow([]))).toContain("empty");
    const m = fail(shadow("0 1px 2px #000"));
    expect(m).toContain("shape.old-spelling");
    expect(m).toContain("offsetY");
  });
  it("gradient stops, positions and the per-type keys", () => {
    expect(fail(gradient({ stops: [{ color: ink }] }))).toContain("at least two");
    expect(fail(gradient({ stops: [{ color: ink, position: 1.5 }, { color: ink }] }))).toContain("0–1");
    expect(fail(gradient({ stops: [{ color: ink, position: 0.8 }, { color: ink, position: 0.2 }] }), true)).toContain("not decreasing");
    expect(fail(gradient({ type: "radial", angle: 90, stops }), true)).toContain("radial");
    expect(fail(gradient({ type: "linear", shape: "circle", stops }), true)).toContain("shape");
    expect(fail(gradient({ shape: "circle", stops }), true)).toContain("shape");
    expect(fail(gradient({ type: "conic", stops, position: [50] }), true)).toContain("two numbers");
    expect(fail(gradient({ type: "diagonal", stops }))).toContain("linear");
  });
});

describe("3. motion", () => {
  it("transitions", () => {
    pass(transitions({ fade: { property: ["color", "boxShadow"], duration: 200 } }));
    pass(transitions({ fade: [{ property: "all", duration: "0.2s", timingFunction: "ease", delay: 10 }, { duration: { ref: "animation.duration.fast" } }], none: "none" }));
    expect(fail(transitions({ fade: { property: "box-shadow", duration: 200 } }))).toContain('"boxShadow"');
    expect(fail(transitions({ fade: { property: "opacity" } }))).toContain("duration");
    expect(fail(transitions({ property: "opacity" }))).toContain("duration");
    fail(transitions({ fade: { property: [], duration: 1 } }));
    fail(transitions("opacity 200ms"));
  });
  it("animations", () => {
    pass(animations({ spin: { keyframes: "fade-in", duration: 200, iterationCount: "infinite", direction: "alternate", fillMode: "both", playState: "paused" } }));
    pass(animations({ spin: { keyframes: { ref: "animation.keyframes.fade-in" }, iterationCount: 0 } }));
    fail(animations({ spin: { keyframes: "fade-in", iterationCount: "forever" } }));
    fail(animations({ spin: { keyframes: "fade-in", iterationCount: -1 } }));
    fail(animations({ spin: { keyframes: "fade-in", direction: "sideways" } }));
    expect(fail(animations({ spin: [{ keyframes: "fade-in" }] }))).toContain("an animation is one object; give each its own name (animations.fade, animations.slide)");
    fail(animations({ spin: "fade-in 1s" }));
  });
  it("keyframes", () => {
    pass(keyframes({ spin: { from: { opacity: 0 }, "50%": { opacity: 0.5 }, to: { opacity: 1 } } }));
    pass(keyframes({ pulse: { "0%, 100%": { opacity: 1 }, "50.5%": { opacity: { ref: "effects.opacity.disabled" } } } }));
    pass(keyframes({ from: { opacity: 0 }, to: { opacity: 1 } }));
    expect(fail(keyframes({ spin: { "120%": { opacity: 1 } } }))).toContain("0% to 100%");
    fail(keyframes({ spin: { start: { opacity: 1 } } }));
    fail(keyframes({ spin: { from: { opacity: 0 }, middle: { opacity: 1 } } }));
    fail(keyframes({ spin: { from: {} } }));
    fail(keyframes({ spin: { from: { "background-color": "red" } } }));
    expect(fail(keyframes({ spin: [{ from: { opacity: 0 } }] }))).toContain("a keyframes block is one object; give each its own name (keyframes.fade-in, keyframes.slide)");
  });
  it("a TS keyframes declaration written as an alias is the alias-in-TS error, JSON reads it as a reference", () => {
    const d = (v: string) => keyframes({ spin: { from: { transitionDuration: v } } });
    expect(fail(d("{animation.duration}"), true)).toContain("ref.alias-in-ts");
    expect(json(d("{animation.duration}")).filter((m) => m.level === "error")).toEqual([]);
    expect(validateJson(d("{animation.duration}"))).toBe(true);
    expect(json(animations({ a: { keyframes: "{animation.keyframes.spin}" } })).filter((m) => m.level === "error")).toEqual([]);
    expect(json(shadow("{effects.shadow.base}")).filter((m) => m.level === "error")).toEqual([]);
    expect(fail(shadow("{effects.shadow.base}"), true)).toContain("ref.alias-in-ts");
  });
});

describe("4. token form around them", () => {
  it("base, modes and children hold structured values", () => {
    pass(shadow({ base: layer, modes: { theme: { dark: { ...layer, blur: 4 } } }, lg: [layer, layer], sm: { base: layer, modes: { theme: { dark: [layer] } } }, $description: "x" }));
    pass(gradient({ base: { stops }, hero: { base: { stops }, modes: { theme: { dark: { stops } } } } }));
    pass(transitions({ base: { duration: 100 }, slow: { base: { duration: 300 }, modes: { motion: { reduced: "none" } } } }));
  });
  it("only a kind's identifying keys are reserved: its other fields stay free token names", () => {
    pass(shadow({ inset: layer, color: layer, spread: layer }));
    pass(transitions({ delay: { duration: 3 }, property: { duration: 5 } }));
    pass(animations({ delay: { keyframes: "a" }, direction: { keyframes: "b" } }));
    pass(gradient({ type: { stops }, angle: { stops } }));
    // the identifying key makes the object a value of the kind: `blur` here is a layer without offsetY, not a child name
    expect(fail(shadow({ base: layer, blur: 2 }))).toContain("offsetY");
    expect(fail(gradient({ stops: "x" }), true)).toContain("stops");
    expect(fail(keyframes({ from: "x" }), true)).toBeTruthy();
  });
  it("a light/dark pair is not a form on these slots", () => {
    expect(fail(animations([{ keyframes: "a" }, { keyframes: "b" }]))).toContain("an animation is one object; give each its own name");
    fail(keyframes([{ from: { opacity: 0 } }]));
  });
});

describe("5. holes (73f)", () => {
  it("a keyframe offset over 100% fails", () => {
    expect(fail(keyframes({ spin: { "100.5%": { opacity: 1 } } }))).toContain("0% to 100%");
    fail(keyframes({ spin: { "101%": { opacity: 1 } } }));
    pass(keyframes({ spin: { "100%": { opacity: 1 }, "100.0%": { opacity: 1 }, "99.5%": { opacity: 1 }, "0%": { opacity: 0 } } }));
  });
  it("a number as a whole colour token fails, naming the colour forms; a palette step stays", () => {
    const m = fail(theme({ colors: { brand: 42 } }));
    expect(m).toContain("palette step");
    expect(m).toContain('"#0a5"');
    pass(theme({ colors: { accent: { palette: "violet", base: 400, hover: 300, modes: { theme: { dark: 300 } } } } }));
    expect(json(theme({ colors: { brand: 42 } })).filter((x) => x.level === "error").length).toBeGreaterThan(0);
    expect(validateJson(theme({ colors: { brand: 42 } }))).toBe(false);
  });
  it("shadow blur is not negative; offsets and spread stay signed", () => {
    expect(fail(shadow({ ...layer, blur: -2 }))).toContain("effects.shadow.blur");
    pass(shadow({ offsetX: -2, offsetY: -1, blur: 0, spread: -3, color: ink }));
  });
  it("a transition property list has each property once, and never all", () => {
    expect(fail(transitions({ fade: { property: ["color", "color"], duration: 1 } }))).toContain("twice");
    expect(fail(transitions({ fade: { property: ["all", "color"], duration: 1 } }))).toContain('"all"');
    fail(transitions({ fade: { property: ["all"], duration: 1 } }));
    pass(transitions({ fade: { property: "all", duration: 1 } }));
    pass(transitions({ fade: { property: ["color", "opacity"], duration: 1 } }));
  });
  it("keyframes: a name that is no offset gets the keyframes offset message", () => {
    const m = fail(keyframes({ spin: { start: { opacity: 1 } } }));
    expect(m).toContain('"start" is not a keyframe offset');
    expect(m).toContain("from, to, a percentage");
    expect(m).not.toContain("shape.too-deep");
  });
  it("a field hint on another kind still reads from the flagged row", () => {
    const m = fail(shadow({ base: layer, lg: { color: ink } }));
    expect(m).toContain("a shadow value is one object with offsetY, blur and color");
  });
  it("animations.off: none is a value; keyframes take no string", () => {
    pass(animations({ off: "none", spin: { keyframes: "k" } }));
    fail(keyframes({ spin: "none" }));
    fail(animations({ off: "spin 1s" }));
  });
});
