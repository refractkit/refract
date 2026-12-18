// M1.T1.S8 (part 7): what the builder carries (tuples, maxItems, maxProps), refine on the keys it reads, and the messages (73g).
import { Ajv2020 } from "ajv/dist/2020.js";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { arr, checkShape, def, emitJsonSchema, emitTs, num, obj, opt, str } from "../src/core/schema/index";
import { RawTheme } from "../src/subsystems/index";

const theme = (o: object) => ({ format: 2, ...o });
const errors = (d: unknown) => checkShape(RawTheme, d).filter((m) => m.level === "error");
const validate = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawTheme));
/** Fails in the runtime check and in Ajv; returns the messages. */
const fail = (d: unknown) => {
  const m = errors(d);
  expect(m.length).toBeGreaterThan(0);
  expect(validate(d)).toBe(false);
  return m;
};
const pass = (d: unknown) => {
  expect(errors(d)).toEqual([]);
  expect(validate(d)).toBe(true);
};
const text = (d: unknown) => errors(d).map((m) => `${m.problem} / ${m.fix}`).join("\n");

const stops = [{ color: { ref: "colors.a" } }, { color: { ref: "colors.b" } }];
const ladder = (l: object) => theme({ colors: { brand: { base: "#0a5", ladder: l } } });
const gradient = (g: object) => theme({ effects: { gradient: { g } } });

describe("1. the builder carries counts", () => {
  it("a list of exactly two: ladder lightness and gradient at", () => {
    pass(ladder({ curve: "linear", lightness: [96, 10] }));
    for (const v of [[96, 10, 5], [96], []]) fail(ladder({ curve: "linear", lightness: v }));
    pass(gradient({ type: "radial", position: [50, 50], stops }));
    for (const v of [[1, 2, 3], [1]]) fail(gradient({ type: "radial", position: v, stops }));
  });
  it("a harmony with two schemes, or too many names", () => {
    const harmony = (h: object) => theme({ colors: { brand: { base: "#0a5", harmony: h } } });
    pass(harmony({ triadic: ["a", "b"] }));
    fail(harmony({ triadic: ["a", "b"], analogous: ["c", "d"] }));
    expect(text(harmony({ triadic: ["a", "b"], analogous: ["c", "d"] }))).toContain("a harmony has one scheme");
    fail(harmony({ triadic: ["a", "b", "c"] }));
    fail(harmony({ complement: [] }));
  });
  it("the emitters carry them: maxItems, maxProperties, a tuple", () => {
    const N = def("N", () => obj({ pair: opt(arr(num(), { minItems: { n: 2, msg: { problem: "two" } }, maxItems: { n: 2, msg: { problem: "two" } }, partialItems: false })) }, { maxProps: { n: 1, msg: { problem: "one" } } }));
    const schema = emitJsonSchema(N) as { $defs: { N: Record<string, unknown> } };
    expect(schema.$defs.N["maxProperties"]).toBe(1);
    expect((schema.$defs.N["properties"] as { pair: object }).pair).toMatchObject({ minItems: 2, maxItems: 2 });
    expect(emitTs([N])).toContain("pair?: readonly [number, number];");
    const bad = checkShape(N, { pair: [1, 2], other: 1 });
    expect(bad.length).toBeGreaterThan(0);
    expect(checkShape(obj({ a: opt(str()), b: opt(str()) }, { maxProps: { n: 1, msg: { problem: "one key" } } }), { a: "x", b: "y" }).map((m) => m.problem)).toEqual(["one key"]);
  });
});

describe("2. the types", () => {
  const probe = `
const ok1: RawTheme = { format: 2, layout: { aspectRatio: { base: "16/9" } } };
const ok2: RawTheme = { format: 2, layout: { aspectRatio: { base: "16 / 9" } } };
const ok3: RawTheme = { format: 2, layout: { aspectRatio: { base: " 16 /9 " } } };
const ok4: RawTheme = { format: 2, colors: { brand: { base: "#0a5", ladder: { curve: "linear", lightness: [96, 10] } } } };
// @ts-expect-error lightness is exactly two numbers
const bad1: RawTheme = { format: 2, colors: { brand: { base: "#0a5", ladder: { curve: "linear", lightness: [96, 10, 5] } } } };
// @ts-expect-error a gradient centre is exactly two numbers
const bad2: RawTheme = { format: 2, effects: { gradient: { g: { type: "radial", position: [1, 2, 3], stops: [{ color: { ref: "a" } }, { color: { ref: "b" } }] } } } };
// @ts-expect-error a light/dark pair is exactly two values
const bad3: RawTheme = { format: 2, typography: { fontWeight: { base: [400, 500, 600] } } };
export { ok1, ok2, ok3, ok4, bad1, bad2, bad3 };
`;
  it("compile with the tuples, and aspectRatio reads as the check reads it", () => {
    const dir = mkdtempSync(join(tmpdir(), "agreement-"));
    try {
      const file = join(dir, "probe.ts");
      writeFileSync(file, `${emitTs([RawTheme])}${probe}`);
      const program = ts.createProgram([file], { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, skipLibCheck: true, types: [] });
      expect(ts.getPreEmitDiagnostics(program).map((d) => `${d.start}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`).slice(0, 5)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("aspectRatio: the runtime check, Ajv and the template type agree on spaces", () => {
    for (const v of ["16/9", "16 / 9", " 16 /9 ", "16 /9", 1.5]) pass(theme({ layout: { aspectRatio: { base: v } } }));
    for (const v of ["16 x 9", "16/", "0/9", "a/b"]) fail(theme({ layout: { aspectRatio: { base: v } } }));
  });
});

describe("3. refine runs on the keys it reads", () => {
  it("a bad pin and a bad label are reported in one run", () => {
    const m = fail(ladder({ labels: [0], at: { 200: { l: 120 } } }));
    expect(m.map((x) => x.path).sort()).toEqual(["colors.brand.ladder.at.200.l", "colors.brand.ladder.labels[0]"].sort());
  });
  it("a rule whose own key is bad waits", () => {
    // curve is a key every rule reads: while it is bad, no rule runs
    expect(fail(ladder({ curve: "bogus", labels: [0], at: { 0: "#fff" } })).map((x) => x.path)).toEqual(["colors.brand.ladder.curve"]);
    // labels is bad: its rule waits, the pin's rule runs
    expect(fail(ladder({ curve: "table", labels: ["x"], at: { 0: "#fff" } })).map((x) => x.path).sort()).toEqual(["colors.brand.ladder.at.0", "colors.brand.ladder.labels[0]"]);
  });
  it("a plain function rule still runs only on a clean object", () => {
    const N = obj({ a: opt(num()), b: opt(num()) }, { refine: (v) => (v["a"] === 1 ? [{ path: ["a"], text: { problem: "a is not 1" } }] : []) });
    expect(checkShape(N, { a: 1 }).map((m) => m.problem)).toEqual(["a is not 1"]);
    expect(checkShape(N, { a: 1, b: "x" }).map((m) => m.path)).toEqual(["b"]);
  });
});

describe("4. messages", () => {
  it("a string on a structured kind says what to write, with no 0.1", () => {
    const t = text(theme({ effects: { shadow: { sm: "0 1px 2px #000" } } }));
    expect(t).toContain("a CSS string is not a shadow");
    expect(t).toContain("write the layer object");
    expect(t).not.toContain("0.1");
    for (const [d, noun] of [
      [theme({ effects: { gradient: { g: "linear-gradient(red, blue)" } } }), "a gradient"],
      [theme({ animation: { transitions: { t: "opacity 1s" } } }), "a transition"],
      [theme({ animation: { animations: { a: "fade 1s" } } }), "an animation"],
      [theme({ animation: { keyframes: { k: "x" } } }), "a keyframes block"],
    ] as const) {
      const m = text(d);
      expect(m).toContain(`a CSS string is not ${noun}`);
      expect(m).not.toContain("0.1");
    }
  });
  const css = (c: object) => theme({ components: { card: { css: c } } });
  it("a list on a css property that takes none shows the property's own joiner", () => {
    expect(text(css({ margin: [1, 2] }))).toContain('joined by " " ("1 2")');
    for (const p of ["padding", "inset", "gap", "borderRadius", "borderWidth"]) expect(text(css({ [p]: ["1px", "2px"] }))).toContain('joined by " "');
    for (const p of ["transitionProperty", "fontFamily", "willChange"]) expect(text(css({ [p]: ["a", "b"] }))).toContain('joined by ", " ("a, b")');
    expect(text(css({ zIndex: [1, 2] }))).toContain("zIndex takes one string, not a list: write one string");
    pass(css({ boxShadow: ["a", "b"] }));
  });
  it("a structured object written in css is a token", () => {
    expect(text(css({ boxShadow: { offsetY: 1, blur: 2, color: { ref: "colors.ink" } } }))).toContain("a shadow layer is a token: add it under effects.shadow and ref() it");
    expect(text(css({ background: { stops } }))).toContain("a gradient is a token: add it under effects.gradient and ref() it");
    expect(text(css({ animation: { keyframes: "fade-in" } }))).toContain("an animation is a token: add it under animation.animations and ref() it");
    expect(text(css({ color: { x: 1 } }))).not.toContain("is a token");
  });
  it("a list on animations and keyframes says one object, each its own name", () => {
    expect(text(theme({ animation: { animations: { fade: [{ keyframes: "a" }] } } }))).toContain("an animation is one object; give each its own name (animations.fade, animations.slide)");
    expect(text(theme({ animation: { keyframes: { fade: [{ from: { opacity: 0 } }] } } }))).toContain("a keyframes block is one object; give each its own name (keyframes.fade-in, keyframes.slide)");
  });
});
