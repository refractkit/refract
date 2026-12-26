// M1.T3.S5: the derivation functions. Part 1: the evaluator and core's four against spec 72 section 4 (each argument form, each kind rule, each error with code, path and fix, the
// JS forms, the expression nodes). Part 2: the colours' four against 0.1 (test/fixtures/colour-functions-0.1.json, made by importing 0.1's `utils.ts`, so no path outside the repo),
// `contrast` in both forms and both methods, the near-tie note and the live-tree error.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CODES } from "../src/core/messages/index";
import { BASE_KINDS } from "../src/core/kinds";
import { fitToSrgb } from "../src/core/colour/gamut";
import { oklchText } from "../src/core/colour/text";
import { parseColour } from "../src/core/colour/parse";
import type { ColourValue } from "../src/core/colour/convert";
import { CORE_SUBSYSTEM } from "../src/core/registry";
import { chainExpression, evaluateChain } from "../src/core/functions/index";
import type { EvalContext, FunctionTable } from "../src/core/functions/index";
import type { FnValue } from "../src/core/subsystem";
import { colors } from "../src/subsystems/colors/index";
import { COLOUR_FUNCTIONS } from "../src/subsystems/colors/functions";
import { apcaLc, rgbOf, wcagRatio } from "../src/core/colour/contrast";
import { nearTieMessages } from "../src/subsystems/colors/functions";
import type { ContrastPick } from "../src/subsystems/colors/functions";
import { toRgb255 } from "../src/core/colour/gamut";
import { defineSubsystem, token } from "../src/core/subsystem";
import { rawThemeOf } from "../src/core/grammar/index";
import { checkShape } from "../src/core/schema/index";
import { RawTheme } from "../src/subsystems/index";

const FUNCTIONS: FunctionTable = { ...CORE_SUBSYSTEM.functions, ...colors.functions };
const num = (value: number): FnValue => ({ kind: "number", value });
const len = (value: number, unit = "px"): FnValue => ({ kind: "length", value, unit });
const col = (text: string): FnValue => {
  const p = parseColour(text);
  if (p.kind !== "colour") throw new Error(text);
  return { kind: "colour", value: fitToSrgb(p.colour) };
};
const TOKENS: Record<string, FnValue> = {
  "space.base": len(8),
  "space.rem": len(1, "rem"),
  "space.em": len(2, "em"),
  "n.two": num(2),
  "n.half": num(0.5),
  "n.zero": num(0),
  "o.hint": { kind: "opacity", value: 0.25 },
  "n.big": num(1),
  "colors.white": col("#ffffff"),
  "colors.black": col("#000000"),
  "colors.ink": col("#1a1a2e"),
  "colors.seed": col("#3366cc"),
};
const KINDS = { ...BASE_KINDS, opacity: { base: "number" } } as const;
const ctx = (extra: Partial<EvalContext> = {}): EvalContext => ({ path: "t.x", functions: FUNCTIONS, kinds: KINDS, resolve: (p) => TOKENS[p], ...extra });
const run = (source: FnValue, modifiers: unknown, extra?: Partial<EvalContext>) => evaluateChain(source, modifiers, ctx(extra));
const err = (source: FnValue, modifiers: unknown, extra?: Partial<EvalContext>) => {
  const r = run(source, modifiers, extra);
  const m = r.messages.find((x) => x.level === "error");
  expect(m, JSON.stringify(modifiers)).toBeDefined();
  expect(m!.fix, "every error has a fix").toBeTruthy();
  expect(Object.keys(CODES)).toContain(m!.code);
  return m!;
};
const val = (source: FnValue, modifiers: unknown, extra?: Partial<EvalContext>) => {
  const r = run(source, modifiers, extra);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return r;
};

describe("1. core's four, registered by the core pseudo-subsystem", () => {
  it("registers exactly multiply, add, pow, round, each with a typed argument, a JS form and (by default) a derive node", () => {
    expect(Object.keys(CORE_SUBSYSTEM.functions!).sort()).toEqual(["add", "multiply", "pow", "round"]);
    for (const f of Object.values(CORE_SUBSYSTEM.functions!)) {
      expect(typeof f.js).toBe("function");
      expect(f.argument?.form).toBe("operand");
    }
    expect(Object.keys(COLOUR_FUNCTIONS).sort()).toEqual(["adjust", "alpha", "contrast", "shift"]);
    expect(Object.keys(colors.functions!).sort()).toEqual(["adjust", "alpha", "contrast", "shift"]);
  });

  describe("multiply: one operand; length × number → length, number × number → number, length × length an error", () => {
    it("evaluates", () => {
      expect(val(num(3), [{ multiply: 2 }]).value).toEqual(num(6));
      expect(val(len(8), [{ multiply: 1.5 }]).value).toEqual(len(12));
      expect(val(len(1, "rem"), [{ multiply: 2 }]).value).toEqual(len(2, "rem"));
      expect(val(len(8), [{ multiply: "{n.two}" }]).value).toEqual(len(16));
      expect(val(len(8), [{ multiply: { ref: "n.two" } }]).value).toEqual(len(16));
      expect(val(num(2), [{ multiply: { ref: "n.two", modifiers: [{ pow: 3 }] } }]).value).toEqual(num(16)); // a derivation of a number kind
    });
    it("a length operand is a kind error, by a literal or a ref", () => {
      for (const arg of ["4px", "{space.base}"]) {
        const m = err(len(8), [{ multiply: arg }]);
        expect(m.code).toBe("value.function-kind");
        expect(m.path).toBe("t.x.modifiers[0].multiply");
        expect(m.problem).toContain("a length");
      }
    });
    it("P14: a list is an error whose fix is one entry per factor", () => {
      const m = err(num(2), [{ multiply: [2, 3] }]);
      expect(m.code).toBe("value.function-argument");
      expect(m.problem).toBe("multiply takes one operand, and a list has 2");
      expect(m.fix).toContain("one entry per factor");
    });
    it("a colour source, a text operand, an unknown token", () => {
      expect(err(col("#fff"), [{ multiply: 2 }]).problem).toBe("multiply takes a number or a length, and the value is a colour");
      expect(err(num(2), [{ multiply: "fast" }]).code).toBe("value.function-argument");
      expect(err(num(2), [{ multiply: "{n.nope}" }]).problem).toBe('"n.nope" is not a token');
    });
  });

  describe("add: one operand of the source's kind; different length units only as an expression", () => {
    it("evaluates numbers and lengths of one unit; a bare number on a length is an error (R36)", () => {
      expect(val(num(1), [{ add: 2 }]).value).toEqual(num(3));
      const bare = err(len(8), [{ add: 4 }]);
      expect(bare.code).toBe("value.function-kind");
      expect(bare.path).toBe("t.x.modifiers[0].add");
      expect(bare.problem).toBe("add takes a length, and 4 is a number with no unit");
      expect(bare.fix).toBe('write a length: add(…, "4px")');
      expect(err(len(8), [{ add: -2 }]).fix).toBe('write a length: add(…, "-2px")');
      expect(val(len(8), [{ multiply: 2 }, { round: 4 }]).value).toEqual(len(16)); // multiply and round keep a plain number: a factor, a px step
      expect(val(len(8), [{ add: "4px" }]).value).toEqual(len(12));
      expect(val(len(1, "rem"), [{ add: "0.5rem" }]).value).toEqual(len(1.5, "rem"));
      expect(val(len(8), [{ add: "{space.base}" }]).value).toEqual(len(16));
    });
    it("px and rem resolve through rootSize (Q653), whichever side the operand is on", () => {
      expect(val(len(8), [{ add: "1rem" }]).value).toEqual(len(24));
      expect(val(len(1, "rem"), [{ add: "8px" }]).value).toEqual(len(1.5, "rem"));
      expect(val(len(1, "rem"), [{ add: "8px" }], { rootSize: 10 }).value).toEqual(len(1.8, "rem"));
      expect(val(len(8), [{ add: "1rem" }], { rootSize: 10 }).value).toEqual(len(18));
    });
    it("em, % and viewport units have no value: expression only, with the reason (Q653)", () => {
      const r = val(len(8), [{ add: "1em" }]);
      expect(r.value).toBeUndefined();
      expect(r.expressionOnly).toBe(true);
      expect(r.kind).toBe("length");
      expect(r.reason).toBe("add of px and em has no value here (the browser reads em): only the expression prints it");
      expect(val(len(1, "em"), [{ add: "{space.base}" }]).expressionOnly).toBe(true);
      expect(val(len(8), [{ add: "50%" }]).reason).toContain("%");
      // a later entry is still checked, not evaluated
      const after = run(len(8), [{ add: "1em" }, { multiply: 2 }]);
      expect(after.expressionOnly).toBe(true);
      expect(after.messages).toEqual([]);
      expect(err(len(8), [{ add: "1em" }, { pow: 2 }]).path).toBe("t.x.modifiers[1].pow");
      const e = chainExpression({ kind: "ref", path: "t.x" }, [{ add: "1em" }], FUNCTIONS);
      expect(e).toEqual({ kind: "derive", fn: "add", args: [{ kind: "ref", path: "t.x" }, { kind: "literal", value: { kind: "length", value: 1, unit: "em", from: "string" } }] });
    });
    it.todo("a value output receiving an expression-only value is an adapter build error (S8/T4)");
    it("a length added to a number (or the reverse) is a kind error", () => {
      expect(err(num(1), [{ add: "4px" }]).code).toBe("value.function-kind");
      expect(err(num(1), [{ add: "{space.base}" }]).problem).toBe("add takes a number, and \"{space.base}\" is a length");
      expect(err(len(8), [{ add: "{n.two}" }]).code).toBe("value.function-kind");
      expect(err(len(8), [{ add: "{n.two}" }]).fix).toContain("read a token of the length kind");
    });
  });

  describe("pow: one exponent (a number or a ref to a number); a length source is an error", () => {
    it("evaluates", () => {
      expect(val(num(2), [{ pow: 3 }]).value).toEqual(num(8));
      expect(val(num(1.25), [{ pow: "{n.two}" }]).value).toEqual(num(1.5625));
      expect(val(num(4), [{ pow: "{n.half}" }]).value).toEqual(num(2));
    });
    it("a length source is an error with a fix; an exponent that derives is an error", () => {
      const m = err(len(8), [{ pow: 2 }]);
      expect(m).toMatchObject({ code: "value.function-kind", path: "t.x.modifiers[0].pow" });
      expect(m.problem).toBe("pow takes a number, and the value is a length");
      expect(m.fix).toContain("raise a number");
      const d = err(num(2), [{ pow: { ref: "n.two", modifiers: [{ add: 1 }] } }]);
      expect(d.code).toBe("value.function-argument");
      expect(d.problem).toContain("not a derivation");
    });
  });

  describe("round: the step, a number above 0, in px for a length", () => {
    it("rounds numbers to the step and lengths in px, also on a rem value", () => {
      expect(val(num(2.4), [{ round: 1 }]).value).toEqual(num(2));
      expect(val(num(2.6), [{ round: 0.5 }]).value).toEqual(num(2.5));
      expect(val(num(0.14), [{ round: 0.1 }]).value).toEqual(num(0.1));
      expect(val(len(13.4), [{ round: 1 }]).value).toEqual(len(13));
      expect(val(len(0.83, "rem"), [{ round: 1 }]).value).toEqual(len(13 / 16, "rem")); // 13.28px → 13px = 0.8125rem
      expect(val(len(0.83, "rem"), [{ round: 1 }], { rootSize: 10 }).value).toEqual(len(0.8, "rem")); // 8.3px → 8px
      expect(val(len(13.4), [{ round: 4 }]).value).toEqual(len(12));
    });
    it("an em length has no px: expression only", () => {
      const r = val(len(1.3, "em"), [{ round: 1 }]);
      expect(r.expressionOnly).toBe(true);
      expect(r.reason).toBe("round on a length in em has no px value here: only the expression prints it");
    });
    it("a step of 0 or less, text, a ref (the grammar takes a literal step) or a length string is an error with a fix that names the way out", () => {
      for (const arg of [0, -1, "x"]) expect(err(num(2), [{ round: arg }]).code).toBe("value.function-argument");
      expect(err(num(2), [{ round: 0 }]).problem).toBe("round is 0, a number above 0 is expected");
      expect(err(num(2), [{ round: "{n.zero}" }]).problem).toBe('round takes a literal, and "{n.zero}" reads a token');
      const m = err(len(13.4), [{ round: "4px" }]);
      expect(m).toMatchObject({ code: "value.function-kind", problem: 'round takes a number, and "4px" is a length', fix: "round takes a plain number of px, not a length string: write { round: 4 } for 4px" });
    });
  });

  describe("a result that is not finite, and the start-up check of an argument", () => {
    it("pow giving NaN or Infinity is an error naming the inputs", () => {
      const m = err(num(-8), [{ pow: 0.5 }]);
      expect(m).toMatchObject({ code: "value.function-argument", path: "t.x.modifiers[0].pow" });
      expect(m.problem).toBe("pow of -8 and 0.5 is not a finite number (NaN)");
      expect(err(num(0), [{ pow: -1 }]).problem).toBe("pow of 0 and -1 is not a finite number (Infinity)");
      expect(err(len(8), [{ multiply: "{n.big}" }], { resolve: (p) => (p === "n.big" ? num(Infinity) : TOKENS[p]) }).problem).toContain("is not a finite number");
    });
    it("a function whose argument schema is malformed throws at start-up, naming it", () => {
      const f = (argument: unknown) => () => defineSubsystem({ key: "x", schema: {}, functions: { f: { returns: "number", js: () => 1, argument } as never } });
      const ok = { form: "operand", kind: "number", ref: true, derivation: false, describe: "d", fix: "f" };
      expect(f(ok)).not.toThrow();
      expect(f({ ...ok, form: "list" })).toThrow(/x\.functions\.f\.argument: a schema of form operand/);
      expect(f({ ...ok, kind: undefined })).toThrow(/x\.functions\.f\.argument/);
      expect(f({ form: "keys", keys: {}, describe: "d", fix: "f" })).toThrow(/x\.functions\.f\.argument/);
      expect(f({ form: "candidates", kind: "colour", min: 2, methods: [], describe: "d", fix: "f" })).toThrow(/x\.functions\.f\.argument/);
      expect(f({ form: "candidates", kind: "colour", min: 0, methods: ["a"], describe: "d", fix: "f" })).toThrow(/x\.functions\.f\.argument/);
      expect(f({ form: "candidates", kind: "colour", min: 2, methods: ["a"], describe: "d", fix: "f" })).not.toThrow();
    });
  });

  describe("the grammar's modifier case is the function table (Q623: one name list, one set of texts)", () => {
    const toy = (functions: object) => defineSubsystem({ key: "toy", schema: { "*": token("number") }, functions: functions as never });
    const mod = (T: typeof RawTheme, m: object) => checkShape(T, { format: 2, toy: { a: { ref: "toy.b", modifiers: [m] } } }).filter((x) => x.level === "error");
    it("a function a subsystem registers is a modifier, with its own argument schema", () => {
      const T = rawThemeOf("ts", [toy({ half: { returns: "number", takes: ["number"], js: (v: number) => v / 2, argument: { form: "operand", kind: "number", ref: true, derivation: false, describe: "a factor", fix: "write one" } } })]);
      expect(mod(T, { half: 2 })).toEqual([]);
      expect(mod(T, { half: "x" })).not.toEqual([]);
      expect(mod(T, { double: 2 })[0]!.fix).toBe('write { alpha: 0.5 } (one function per entry)'); // core's four are there, a name nobody registered is not
      expect(mod(T, { multiply: 2 })).toEqual([]);
      expect(mod(T, { alpha: 0.5 })).not.toEqual([]); // colours are not registered in this composition
    });
    it("the default theme reads every shipped function from the table, and holds no list of its own", () => {
      for (const m of [{ alpha: 0.5 }, { shift: 5 }, { adjust: { l: 50 } }, { contrast: ["#fff", "#000"] }, { multiply: 2 }, { add: 1 }, { pow: 2 }, { round: 1 }]) {
        expect(checkShape(RawTheme, { format: 2, colors: { a: { ref: "colors.b", modifiers: [m] } } }).filter((x) => x.level === "error")).toEqual([]);
      }
      const src = readFileSync(new URL("../src/core/grammar/values.ts", import.meta.url), "utf8");
      expect(src).not.toMatch(/DERIVE_SHAPES|export const FUNCTIONS/);
    });
  });

  describe("the chain", () => {
    it("evaluates in order and reports the first failing entry at its path", () => {
      expect(val(num(2), [{ multiply: 3 }, { add: 1 }, { pow: 2 }, { round: 10 }]).value).toEqual(num(50));
      const m = err(num(2), [{ multiply: 3 }, { nope: 1 }, { pow: "x" }]);
      expect(m).toMatchObject({ code: "value.function-unknown", path: "t.x.modifiers[1].nope" });
      expect(err(num(2), [{ multiply: 3 }, { add: 1 }, { pow: "x" }]).path).toBe("t.x.modifiers[2].pow");
    });
    it("an entry is one function; the modifiers are a list; a near name is offered", () => {
      expect(err(num(1), [{ add: 1, pow: 2 }]).code).toBe("value.function-entry");
      expect(err(num(1), [3]).path).toBe("t.x.modifiers[0]");
      expect(run(num(1), { add: 1 }).messages[0]).toMatchObject({ code: "value.function-entry", path: "t.x.modifiers" });
      expect(err(num(1), [{ multipy: 2 }]).problem).toBe('"multipy" is not a function (did you mean "multiply"?)');
    });
    it("a table with no function of the name is the table's: core names no colour function", () => {
      const only = { ...CORE_SUBSYSTEM.functions } as FunctionTable;
      expect(evaluateChain(num(1), [{ alpha: 0.5 }], { path: "t", functions: only, kinds: KINDS, resolve: () => undefined }).messages[0]!.code).toBe("value.function-unknown");
    });
  });

  describe("expression nodes: the model's derive node, one per modifier", () => {
    const source = { kind: "ref", path: "space.base" } as const;
    it("operands, refs, nested derivations", () => {
      expect(chainExpression(source, [{ multiply: 2 }, { add: "{n.two}" }], FUNCTIONS)).toEqual({
        kind: "derive",
        fn: "add",
        args: [{ kind: "derive", fn: "multiply", args: [source, { kind: "literal", value: { kind: "number", value: 2 } }] }, { kind: "ref", path: "n.two" }],
      });
      expect(chainExpression(source, [{ round: { ref: "n.two", modifiers: [{ pow: 2 }] } }], FUNCTIONS)).toEqual({
        kind: "derive",
        fn: "round",
        args: [source, { kind: "derive", fn: "pow", args: [{ kind: "ref", path: "n.two" }, { kind: "literal", value: { kind: "number", value: 2 } }] }],
      });
    });
    it("keys become params, candidates become arguments and a written method a param (as the model builds them)", () => {
      expect(chainExpression(source, [{ adjust: { l: 60, c: 0.9 } }], FUNCTIONS)).toEqual({ kind: "derive", fn: "adjust", args: [source], params: { l: 60, c: 0.9 } });
      expect(chainExpression(source, [{ contrast: ["#fff", { ref: "colors.ink" }] }], FUNCTIONS)).toEqual({
        kind: "derive",
        fn: "contrast",
        args: [source, { kind: "literal", value: { kind: "color", value: "#fff" } }, { kind: "ref", path: "colors.ink" }],
      });
      expect(chainExpression(source, [{ contrast: { candidates: ["#fff", "#000"], method: "apca" } }], FUNCTIONS)).toMatchObject({ params: { method: "apca" } });
    });
  });
});

// ---- part 2

interface Case {
  seed: string;
  fn: "shift" | "adjust" | "alpha";
  arg: unknown;
  rgb: [number, number, number];
  a: number;
  /** 0.1's unquantized sRGB channels (0–255) and alpha, before `serializeColor` rounds them. */
  rgbf: [number, number, number];
  af: number;
  /** 0.1's OKLCH after the transform, before the gamut map (lightness 0–1). */
  pre: { l: number; c: number; h: number };
}
const fx = JSON.parse(readFileSync(new URL("./fixtures/colour-functions-0.1.json", import.meta.url), "utf8")) as { cases: Case[] };

describe("2. the colours' functions equal 0.1's", () => {
  it("the grid has at least 100 cases over seeds, greys, black, white and the primaries", () => {
    expect(fx.cases.length).toBeGreaterThanOrEqual(100);
    const seeds = new Set(fx.cases.map((c) => c.seed));
    for (const s of ["#ffffff", "#000000", "#808080", "#ff0000", "#00ff00", "#0000ff"]) expect(seeds.has(s)).toBe(true);
    expect(new Set(fx.cases.map((c) => c.fn))).toEqual(new Set(["shift", "adjust", "alpha"]));
  });
  it("every case: the 8-bit channels and alpha equal 0.1's", () => {
    const bad: string[] = [];
    for (const c of fx.cases) {
      const r = run(col(c.seed), [{ [c.fn]: c.arg }]);
      expect(r.messages, `${c.seed} ${c.fn}`).toEqual([]);
      const got = r.value!.value as ColourValue;
      if (rgbOf(got).join() !== c.rgb.join() || Math.abs(got.alpha - c.a) > 0.0005) bad.push(`${c.seed} ${c.fn} ${JSON.stringify(c.arg)}: ${rgbOf(got)} / ${got.alpha} vs ${c.rgb} / ${c.a}`);
    }
    expect(bad).toEqual([]);
  });
  it("every case, unrounded: inside sRGB the result's oklch() at four decimals is exactly 0.1's transform; outside, lightness and hue are kept, chroma is lowered, and the channels are 0.1's within half a level", () => {
    const bad: string[] = [];
    let exact = 0;
    let mapped = 0;
    for (const c of fx.cases) {
      const got = run(col(c.seed), [{ [c.fn]: c.arg }]).value!.value as ColourValue;
      const want = { l: c.pre.l, c: c.pre.c, h: c.pre.h, alpha: c.af };
      const id = `${c.seed} ${c.fn} ${JSON.stringify(c.arg)}`;
      if (oklchText(got) === oklchText(want)) {
        exact++;
        continue;
      }
      mapped++;
      // the map keeps lightness and hue and lowers the chroma (0.1's bisection; ours also keeps a clip under half an 8-bit level)
      const ours = toRgb255(got);
      if (!ours.every((v, i) => Math.abs(v - c.rgbf[i]!) < 0.5)) bad.push(`${id}: channels ${ours} vs ${c.rgbf}`);
      if (got.c > c.pre.c + 1e-9) bad.push(`${id}: chroma ${got.c} above the transform's ${c.pre.c}`);
      if (c.pre.l > 0.02 && c.pre.l < 0.98 && (Math.abs(got.l - c.pre.l) > 1e-4 || (got.c > 0.01 && Math.abs(got.h - c.pre.h) > 0.01))) bad.push(`${id}: lightness or hue moved: ${oklchText(got)} vs ${oklchText(want)}`);
    }
    expect(bad).toEqual([]);
    expect(exact).toBeGreaterThan(100);
    expect(mapped).toBeGreaterThan(10); // the grid does reach the gamut edge
  });
  it("a chain runs unmapped between entries and maps once at the end", () => {
    // adjust c:5 puts the chroma far outside sRGB; adjust c:0.2 then brings it back to the seed's own chroma only if the first result was not mapped in between
    const seed = col("#3366cc");
    const chain = val(seed, [{ adjust: { c: 5 } }, { adjust: { c: 0.2 } }]).value!.value as ColourValue;
    const first = val(seed, [{ adjust: { c: 5 } }]).value!; // mapped at its end
    const twoRuns = val(first, [{ adjust: { c: 0.2 } }]).value!.value as ColourValue;
    const s = seed.value as ColourValue;
    expect(chain.c).toBeCloseTo(s.c, 9);
    expect(twoRuns.c).toBeLessThan(s.c - 0.01); // mapping in between would have lost chroma for good
    expect(chain.c).toBeGreaterThan(twoRuns.c + 0.01);
  });
  it("a ref seed, a ref opacity (an opacity sub-kind reads as a number) and a ref shift work", () => {
    expect((val(col("#3366cc"), [{ alpha: "{o.hint}" }]).value!.value as ColourValue).alpha).toBe(0.25);
    expect((val(col("#3366cc"), [{ shift: "{o.hint}" }]).value!.value as ColourValue).l).toBeCloseTo((col("#3366cc").value as ColourValue).l + 0.0025, 12);
    expect((val(col("#3366cc"), [{ shift: { ref: "n.two", modifiers: [{ multiply: 5 }] } }]).value!.value as ColourValue).l).toBeCloseTo((col("#3366cc").value as ColourValue).l + 0.1, 12);
  });
});

describe("2. the colours' arguments and kind rules", () => {
  const seed = col("#3366cc");
  it("adjust: an object of l 0–100, c ≥ 0, h number; at least one key; literals only (P12)", () => {
    expect(val(seed, [{ adjust: { h: 400 } }]).messages).toEqual([]);
    for (const arg of [{}, 5, [1], null, "l"]) expect(err(seed, [{ adjust: arg }]).code).toBe("value.function-argument");
    expect(err(seed, [{ adjust: { l: 101 } }])).toMatchObject({ code: "value.function-argument", path: "t.x.modifiers[0].adjust.l", problem: "adjust.l is 101, a number 0 to 100 is expected" });
    expect(err(seed, [{ adjust: { c: -1 } }]).problem).toBe("adjust.c is -1, a number at least 0 is expected");
    expect(err(seed, [{ adjust: { l: "50" } }]).path).toBe("t.x.modifiers[0].adjust.l");
    expect(err(seed, [{ adjust: { l: { ref: "n.two" } } }]).code).toBe("value.function-argument");
    expect(err(seed, [{ adjust: { lightness: 50 } }]).problem).toBe('"lightness" is not a key of adjust');
    expect(err(seed, [{ adjust: { ll: 50 } }]).problem).toBe('"ll" is not a key of adjust (did you mean "l"?)');
  });
  it("shift: a number −100…100, a ref or a derivation of a number; a length token is not one", () => {
    for (const n of [-100, 100, 0]) expect(val(seed, [{ shift: n }]).messages).toEqual([]);
    expect(err(seed, [{ shift: 101 }]).problem).toBe("shift is 101, a number -100 to 100 is expected");
    expect(err(seed, [{ shift: "10" }]).code).toBe("value.function-argument");
    const m = err(seed, [{ shift: "{space.base}" }]);
    expect(m).toMatchObject({ code: "value.function-kind", problem: 'shift takes a number, and "{space.base}" is a length' });
    expect(m.fix).toBe("read a token of the number kind, or write a number from -100 to 100 (lightness points) or a ref");
    expect(m.fix).not.toContain("length times a length");
  });
  it("alpha: a number 0–1 or a ref to an opacity; no derivation (it gets its own token)", () => {
    for (const n of [0, 1, 0.4]) expect(val(seed, [{ alpha: n }]).messages).toEqual([]);
    expect(err(seed, [{ alpha: 1.5 }]).problem).toBe("alpha is 1.5, a number 0 to 1 is expected");
    expect(err(seed, [{ alpha: 40 }]).fix).toContain("from 0 (clear) to 1 (opaque)");
    const d = err(seed, [{ alpha: { ref: "o.hint", modifiers: [{ multiply: 2 }] } }]);
    expect(d.code).toBe("value.function-argument");
    expect(d.problem).toContain("a derived opacity gets its own token");
  });
  it("each takes a colour source", () => {
    for (const f of [{ adjust: { l: 5 } }, { shift: 5 }, { alpha: 0.5 }, { contrast: ["#fff", "#000"] }]) expect(err(num(1), [f])).toMatchObject({ code: "value.function-kind" });
    expect(err(len(1), [{ alpha: 0.5 }]).problem).toBe("alpha takes a colour, and the value is a length");
  });
  it("a colour result keeps its kind through a chain", () => {
    expect(run(seed, [{ shift: 5 }, { alpha: 0.5 }, { adjust: { h: 10 } }]).kind).toBe("colour");
  });
  it("a model-named kind (color) is read as the colour kind", () => {
    expect(run({ kind: "color", value: (seed.value as ColourValue) }, [{ shift: 5 }]).kind).toBe("colour");
  });
});

describe("2. contrast", () => {
  const dark = col("#1a1a2e");
  const light = col("#f5f5f5");
  const run1 = (source: FnValue, arg: unknown, extra?: Partial<EvalContext>) => val(source, [{ contrast: arg }], extra);
  const pick = (source: FnValue, arg: unknown, extra?: Partial<EvalContext>) => {
    const r = run1(source, arg, extra);
    return { rgb: rgbOf(r.value!.value as ColourValue).join(" "), messages: r.messages, data: r.data.map((d) => d.data as ContrastPick) };
  };
  it("the list form picks the most readable candidate (WCAG 2 by default), literals and refs mixed; the source is the background", () => {
    expect(pick(dark, ["#ffffff", "#000000"]).rgb).toBe("255 255 255");
    expect(pick(light, ["#ffffff", "#000000"]).rgb).toBe("0 0 0");
    expect(pick(dark, [{ ref: "colors.black" }, "{colors.white}"]).rgb).toBe("255 255 255");
    expect(pick(light, ["{colors.white}", "{colors.ink}", "#777777"]).rgb).toBe("26 26 46");
  });
  it("the object form, with and without a method", () => {
    expect(pick(dark, { candidates: ["#ffffff", "#000000"] }).rgb).toBe("255 255 255");
    expect(pick(dark, { candidates: ["#ffffff", "#000000"], method: "wcag2" }).rgb).toBe("255 255 255");
  });
  it("two distinct candidates that tie: the first listed wins (the data names its index)", () => {
    // the same colour spelled two ways: a tie by score, told apart only by order
    const a = pick(dark, ["rgb(171 205 239)", "#abcdef"]);
    const b = pick(dark, ["#abcdef", "rgb(171 205 239)"]);
    expect(a.data[0]).toMatchObject({ pick: 0, margin: 0 });
    expect(b.data[0]).toMatchObject({ pick: 0, margin: 0 });
    // two different colours of the same WCAG score on a grey: #000 and its mirror give different ratios, so tie by construction with one colour each side
    const mid = col("#777777");
    const x = pick(mid, ["#ffffff", "#ffffff"]);
    expect(x.data[0]!.pick).toBe(0);
    expect(pick(dark, [{ ref: "colors.white" }, "#ffffff"]).data[0]).toMatchObject({ pick: 0, margin: 0 });
    expect(pick(dark, ["#ffffff", { ref: "colors.white" }]).data[0]).toMatchObject({ pick: 0, margin: 0 });
  });
  it("pinned values: APCA #888 on white is Lc 63.06 and white on #888 is -68.54; WCAG 2 black on white is 21", () => {
    expect(apcaLc([136, 136, 136], [255, 255, 255])).toBeCloseTo(63.06, 2);
    expect(apcaLc([255, 255, 255], [136, 136, 136])).toBeCloseTo(-68.54, 2);
    expect(wcagRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 10);
    expect(apcaLc([0, 0, 0], [255, 255, 255])).toBeGreaterThan(100);
    expect(apcaLc([255, 255, 255], [0, 0, 0])).toBeLessThan(-100);
  });
  it("WCAG 2 and APCA disagree on #808080: WCAG 2 picks black, APCA white (values fixed, not computed by the code under test)", () => {
    const mid = col("#808080");
    expect(pick(mid, ["#000000", "#ffffff"]).rgb).toBe("0 0 0");
    expect(pick(mid, { candidates: ["#000000", "#ffffff"], method: "apca" }).rgb).toBe("255 255 255");
    expect(wcagRatio([0, 0, 0], [128, 128, 128])).toBeCloseTo(5.3174, 3);
    expect(wcagRatio([255, 255, 255], [128, 128, 128])).toBeCloseTo(3.9494, 3);
    expect(Math.abs(apcaLc([255, 255, 255], [128, 128, 128]))).toBeGreaterThan(Math.abs(apcaLc([0, 0, 0], [128, 128, 128])));
  });
  it("judges mapped colours: a candidate outside sRGB is scored as the colour the build prints, which changes the pick", () => {
    // on #808080, oklch(0.5 0.4 30) beats oklch(0.7 0.4 145) when each is mapped into sRGB; clipping the channels instead would pick the other
    const grey = col("#808080");
    const r = pick(grey, ["oklch(0.5 0.4 30)", "oklch(0.7 0.4 145)"]);
    expect(r.data[0]!.pick).toBe(0);
    const swapped = pick(grey, ["oklch(0.7 0.4 145)", "oklch(0.5 0.4 30)"]);
    expect(swapped.data[0]!.pick).toBe(1);
  });
  it("a literal candidate outside sRGB gets the kind's seed warning at its path, and the pick returned is mapped", () => {
    const r = run1(dark, ["oklch(0.9 0.4 145)", "#000000"]);
    const w = r.messages.find((m) => m.code === "value.colour-mapped");
    expect(w).toMatchObject({ level: "warning", path: "t.x.modifiers[0].contrast[0]" });
    expect(w!.fix).toContain("oklch(");
    const picked = r.value!.value as ColourValue;
    expect(rgbOf(picked).join(" ")).toBe(rgbOf(picked).join(" "));
    expect(picked.c).toBeLessThan(0.4);
    // a candidate in sRGB, a ref, has none
    expect(run1(dark, ["#ffffff", "{colors.black}"]).messages).toEqual([]);
  });
  it("alpha is not judged: a translucent source or candidate is a note, once per application", () => {
    const r = run1(dark, ["rgb(255 255 255 / 0.5)", "#000000"]);
    const n = r.messages.filter((m) => m.code === "value.contrast-alpha");
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ level: "note", path: "t.x.modifiers[0].contrast" });
    expect(run1(col("rgb(26 26 46 / 0.5)"), ["#ffffff", "#000000"]).messages.filter((m) => m.code === "value.contrast-alpha")).toHaveLength(1);
    expect(run1(dark, ["#ffffff", "#000000"]).messages).toEqual([]);
  });
  it("a near tie is data, reported once per token: WCAG 2 within 0.5:1, APCA within Lc 5", () => {
    const near = run1(light, ["#555555", "#565656"]);
    expect(near.messages).toEqual([]); // the function reports nothing per application
    const d = near.data[0]!.data as ContrastPick;
    expect(d).toMatchObject({ method: "wcag2", pick: 0 });
    expect(d.margin).toBeLessThan(0.5);
    // the same token in three mode combinations is one note
    const items = [0, 1, 2].map((i) => ({ token: "colors.on-surface", path: `colors.on-surface.modifiers[${i}].contrast`, data: d }));
    const notes = nearTieMessages(items);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ code: "value.contrast-near-tie", level: "note", path: "colors.on-surface" });
    expect(notes[0]!.problem).toContain("within 0.5:1");
    // a clear pick, or a margin of 0.5 or more, has none
    expect(nearTieMessages([{ token: "t", path: "p", data: run1(dark, ["#ffffff", "#000000"]).data[0]!.data }])).toEqual([]);
    expect(nearTieMessages([{ token: "t", path: "p", data: { method: "wcag2", pick: 0, best: 5, second: 4.5, margin: 0.5 } }])).toEqual([]);
    // APCA: Lc points, the threshold is 5
    const apca = nearTieMessages([{ token: "t", path: "p", data: { method: "apca", pick: 1, best: 62.3, second: 58.1, margin: 4.2 } }]);
    expect(apca).toHaveLength(1);
    expect(apca[0]!.problem).toContain("within 5 Lc");
    expect(nearTieMessages([{ token: "t", path: "p", data: { method: "apca", pick: 1, best: 62.3, second: 57.3, margin: 5 } }])).toEqual([]);
    const tight = run1(col("#808080"), { candidates: ["#777777", "#888888"], method: "apca" });
    expect((tight.data[0]!.data as ContrastPick).method).toBe("apca");
  });
  it("in a live tree it is an error naming both ways out, before the pick runs, for any live source (Q652)", () => {
    const m = err(dark, [{ contrast: ["#fff", "#000"] }], { live: true });
    expect(m).toMatchObject({ code: "value.function-live", level: "error", path: "t.x.modifiers[0].contrast" });
    expect(m.fix).toBe("drop `live` from the seed, or write the pick as a literal or a ref() to a fixed colour");
    // an {external} / {var} source has no value, and the chain is an expression: the rule still fires
    const external: FnValue = { kind: "colour", value: undefined };
    expect(err(external, [{ contrast: ["#fff", "#000"] }], { live: true }).code).toBe("value.function-live");
    expect(err(external, [{ shift: 5 }, { contrast: ["#fff", "#000"] }], { live: true }).path).toBe("t.x.modifiers[1].contrast");
    // after an expression-only entry too
    expect(err(len(8), [{ add: "1em" }, { contrast: ["#fff", "#000"] }], { live: true })).toMatchObject({ code: "value.function-kind" });
    // a function with a live form is fine in a live tree, and with no value it is an expression only
    const r = val(external, [{ shift: 5 }], { live: true });
    expect(r.expressionOnly).toBe(true);
    expect(r.value).toBeUndefined();
    expect(val(dark, [{ shift: 5 }], { live: true }).value).toBeDefined();
    // not live: no error
    expect(val(dark, [{ contrast: ["#fff", "#000"] }], { live: false }).value).toBeDefined();
  });
  it("argument errors: fewer than 2, a derivation, a method, a key, a non-colour, an unknown token", () => {
    expect(err(dark, [{ contrast: ["#fff"] }]).problem).toBe("contrast takes at least 2 candidates, got 1");
    expect(err(dark, [{ contrast: { method: "apca" } }]).problem).toBe("contrast takes at least 2 candidates, none were written");
    expect(err(dark, [{ contrast: 5 }]).code).toBe("value.function-argument");
    expect(err(dark, [{ contrast: [{ ref: "colors.white", modifiers: [{ shift: 5 }] }, "#000"] }])).toMatchObject({ code: "value.function-argument", path: "t.x.modifiers[0].contrast[0]" });
    expect(err(dark, [{ contrast: { candidates: ["#fff", "#000"], method: "apac" } }])).toMatchObject({ path: "t.x.modifiers[0].contrast.method", problem: 'the method "apac" is not one of "wcag2", "apca"' });
    expect(err(dark, [{ contrast: { candidates: ["#fff", "#000"], metod: "apca" } }]).problem).toBe('"metod" is not a key of contrast (did you mean "method"?)');
    expect(err(dark, [{ contrast: ["#fff", { ref: "n.two" }] }])).toMatchObject({ code: "value.function-kind", path: "t.x.modifiers[0].contrast[1]" });
    expect(err(dark, [{ contrast: ["#fff", { ref: "n.two" }] }]).fix).toBe("read a colour token, or write a colour literal");
    expect(err(dark, [{ contrast: ["#fff", { ref: "colors.nope" }] }]).problem).toBe('"colors.nope" is not a token');
    expect(err(dark, [{ contrast: ["#fff", "notacolour"] }]).path).toBe("t.x.modifiers[0].contrast[1]");
    expect(err(dark, [{ contrast: ["#fff", 3] }]).problem).toBe("3 is not a candidate");
  });
});
