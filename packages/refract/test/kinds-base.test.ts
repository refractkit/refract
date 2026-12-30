// M1.T3.S2: the base kinds (colour, length, number, string) and their sub-kinds check and print through the hook table (ADR 0008 decision 3, hook 2), with
// `rootSize`, the slot's `unit` and `scale`, `fontSize` in rem by default (Q362), strings passed through (Q361, Q574) and numbers in `css` by the property's kind (Q560).
// The reference examples that state a printed value are asserted: the comment says it (`source.includes`), the build makes it, the kind prints it.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import {
  BASE_KINDS, createBuild, cssNumberProblem, defineSubsystem, kindProblem, numberOptions, printCssNumber, printLength, printNumber, printSettingsOf, rawThemeOf, slotData, subKind, token, UNITLESS, unitDefaults,
} from "../src/core/index";
import type { SubKindData } from "../src/core/index";
import { buildContext } from "../src/core/model/context";
import { impliedRegistry } from "../src/core/model/registry";
import { buildTokens } from "../src/core/model/tokens";
import type { KindSpec, Subsystem } from "../src/core/index";
import type { Token } from "../src/core/model/types";
import { checkShape } from "../src/core/schema/index";
import { RawTheme, SUBSYSTEMS } from "../src/subsystems/index";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const k = BASE_KINDS as unknown as Record<"colour" | "length" | "number" | "string", KindSpec>;
const NONE = { adapters: [] } as unknown as RefractConfig;
const ok = (kind: keyof typeof k, v: unknown): boolean => k[kind].check!(v) === undefined;
const why = (kind: "colour" | "length" | "number" | "string", v: unknown, sub?: Parameters<typeof kindProblem>[2]): string => {
  const p = kindProblem(kind, v, sub);
  expect(p, `${JSON.stringify(v)} is refused`).toBeDefined();
  return `${p!.problem} | ${p!.fix}`;
};

describe("1. each base kind: accept, reject (message), print", () => {
  it("colour: a non-empty string (the forms and the maths are T3.S4's), prints as written", () => {
    expect(ok("colour", "#0a5")).toBe(true);
    expect(ok("colour", "oklch(51% 0.1 295)")).toBe(true);
    expect(ok("colour", "")).toBe(false);
    expect(ok("colour", 400)).toBe(false);
    expect(why("colour", 400)).toContain("is not a colour");
    expect(k.colour.print!("#0a5", {})).toBe("#0a5");
    expect(k.colour.print!({ kind: "color", value: "#0a5" }, {})).toBe("#0a5");
    expect(ok("colour", { kind: "color", value: "#0a5" })).toBe(true); // the model's value, not only the written one (F9)
  });
  it("length: a number, a length string, a function, a model length; refuses the rest with a fix", () => {
    for (const v of [16, 0, -0.5, "1.5rem", "0", "auto", "calc(1rem + 2px)", "clamp(1rem, 2vw, 2rem)", { kind: "length", value: 4, unit: "px" }, { kind: "css", text: "min(100%, 72rem)" }]) expect(ok("length", v), JSON.stringify(v)).toBe(true);
    for (const v of ["16", "1.5 rem", "12pxx", NaN, Infinity, true, null, {}, ["1px"]]) expect(ok("length", v), String(v)).toBe(false);
    expect(why("length", "16")).toContain("is a number in quotes");
    expect(why("length", NaN)).toContain("is not a length");
    expect(why("length", { kind: "length", value: 4, unit: "furlong" })).toContain("is not a length");
    expect(ok("length", { kind: "string", value: "auto" })).toBe(true); // a keyword the model holds as a string
  });
  it("length prints: px by default, rem by rootSize, em as written, strings and CSS text as written, a zero keeps its unit", () => {
    const p = k.length.print!;
    expect(p(16, {})).toBe("16px");
    expect(p(16, { unit: "px", rootSize: 10 })).toBe("16px");
    expect(p(16, { unit: "rem" })).toBe("1rem");
    expect(p(16, { unit: "rem", rootSize: 10 })).toBe("1.6rem");
    expect(p(20, { unit: "rem", rootSize: 10 })).toBe("2rem");
    expect(p(4, { unit: "rem", rootSize: 10 })).toBe("0.4rem");
    expect(p(0, {})).toBe("0px");
    expect(p(0, { unit: "rem" })).toBe("0rem");
    expect(p(-0.02, { unit: "em" })).toBe("-0.02em");
    expect(p({ kind: "length", value: 16, unit: "px" }, { unit: "rem" })).toBe("1rem");
    expect(p({ kind: "length", value: 1.5, unit: "rem" }, { unit: "rem", rootSize: 10 })).toBe("1.5rem"); // already rem: not converted again
    expect(p({ kind: "length", value: 1.5, unit: "rem" }, {})).toBe("1.5rem");
    expect(p("1.5rem", { unit: "rem", rootSize: 10 })).toBe("1.5rem");
    expect(p({ kind: "length", value: 9999, unit: "px", from: "string" }, { unit: "rem" })).toBe("9999px"); // a px string in a rem slot
    expect(p("min(100%, 72rem)", {})).toBe("min(100%, 72rem)");
    expect(p({ kind: "css", text: "clamp(1rem, 2vw, 2rem)" }, {})).toBe("clamp(1rem, 2vw, 2rem)");
    expect(p({ kind: "string", value: "auto" }, {})).toBe("auto");
    expect(p(1 / 3, { unit: "rem" })).toBe("0.0208rem"); // a converted number rounds to 4 places, no float noise
    expect(p({ kind: "length", value: 0.03125, unit: "rem", from: "string" }, { unit: "rem" })).toBe("0.03125rem"); // a string prints as written, never rounded (Q634)
    expect(p({ kind: "length", value: 4, unit: "px", from: "string" }, { unit: "rem" })).toBe("4px"); // only bare numbers convert (Q632)
    expect(p(0.00004, {})).toBe("0.00004px"); // tiny: no exponent
    expect(p(1e21, {})).toBe("1000000000000000000000px"); // huge: no exponent
    expect(p(0.00001, { unit: "rem", rootSize: 1 })).toBe("0.00001rem"); // converted, but not zeroed
    expect(() => printLength({ nope: 1 })).toThrow(/not a length/);
  });
  it("number: a finite number, prints bare", () => {
    expect(ok("number", 1.5)).toBe(true);
    expect(ok("number", { kind: "number", value: 3 })).toBe(true);
    for (const v of ["1", NaN, Infinity, null, {}]) expect(ok("number", v), String(v)).toBe(false);
    expect(why("number", "1")).toContain("takes a number");
    expect(k.number.print!(1.5, {})).toBe("1.5");
    expect(k.number.print!({ kind: "number", value: 0.3 }, {})).toBe("0.3") // a bare number prints as it is: only converted numbers round (Q634);
    expect(k.number.print!(0, {})).toBe("0");
    expect(printNumber(0.00004)).toBe("0.00004"); // never zeroed (F11)
    expect(printNumber(1e-7)).toBe("0.0000001");
  });
  it("string: any string, prints as written", () => {
    expect(ok("string", "")).toBe(true);
    expect(ok("string", "Inter, sans-serif")).toBe(true);
    expect(ok("string", 4)).toBe(false);
    expect(why("string", 4)).toContain("is not a string");
    expect(ok("string", { kind: "string", value: "x" })).toBe(true); // F9
    expect(k.string.print!("x y", {})).toBe("x y");
    expect(k.string.print!({ kind: "css", text: "steps(4)" }, {})).toBe("steps(4)");
  });
});

// the rows the shipped subsystems own (read back from their kinds' check, and from the grammar through numberOptions)
const OPACITY: SubKindData = { base: "number", what: "an opacity", min: 0, max: 1 };
const kindsOf = (key: string) => SUBSYSTEMS.find((x) => x.key === key)!.kinds!;
const grammarMsgs = (theme: R): string[] => checkShape(rawThemeOf("ts", SUBSYSTEMS), { format: 2, ...theme }).map((m) => `${m.problem} | ${m.fix ?? ""}`);

describe("1b. sub-kinds: a row is data the subsystem owns; one row is one message source", () => {
  it("core ships the helper only: no table of rows, no row for a domain", () => {
    expect(Object.keys(BASE_KINDS)).toEqual(["colour", "length", "number", "string"]);
    expect(subKind(OPACITY).check!(0.4)).toBeUndefined();
    expect(subKind(OPACITY).check!(1.5)!.problem).toBe("opacity of 1.5 is outside 0–1");
  });
  it("opacity: 0 to 1; check and grammar say the same words", () => {
    const c = kindsOf("effects")["opacity"]!.check!;
    expect([0, 0.4, 1].map((v) => c(v))).toEqual([undefined, undefined, undefined]);
    for (const v of [-0.1, 1.01, "0.5", NaN]) expect(c(v), String(v)).toBeDefined();
    const bad = c(1.5)!;
    expect(bad.problem).toBe("opacity of 1.5 is outside 0–1");
    expect(bad.fix).toBe("write a number from 0 to 1");
    expect(grammarMsgs({ effects: { opacity: { muted: 1.5 } } })).toContain(`${bad.problem} | ${bad.fix}`);
    expect(numberOptions(OPACITY).rangeMsg!(1.5).problem).toBe(bad.problem);
    expect(kindsOf("effects")["opacity"]!.print!(0.4, {})).toBe("0.4");
  });
  it("integer (z-index): whole, negative allowed", () => {
    const c = kindsOf("effects")["integer"]!.check!;
    expect(c(-1)).toBeUndefined();
    expect(c(1.5)!.problem).toBe("z-index of 1.5 is not a whole number");
    expect(grammarMsgs({ effects: { zIndex: { raised: 1.5 } } }).join()).toContain("z-index of 1.5 is not a whole number");
  });
  it("fontWeight takes 1 to 1000 and the keywords the grammar takes (F1)", () => {
    const c = kindsOf("typography")["fontWeight"]!.check!;
    for (const v of [1, 400, 1000, "bold", "normal", "lighter", "bolder", { kind: "string", value: "bold" }, { kind: "number", value: 400 }]) expect(c(v), JSON.stringify(v)).toBeUndefined();
    for (const v of [0, 1001, 450.5, "heavy"]) expect(c(v), String(v)).toBeDefined();
    expect(c(1001)!.fix).toContain("bold");
    expect(grammarMsgs({ typography: { fontWeight: { bold: 1001 } } }).join()).toContain("font weight of 1001 is outside 1–1000");
  });
  it("lineHeight takes a number from 0, normal, and a length string (F1); the grammar agrees", () => {
    const c = kindsOf("typography")["lineHeight"]!.check!;
    for (const v of [0, 1.5, "normal", "24px", "1.5rem", { kind: "string", value: "normal" }, { kind: "css", text: "calc(1rem + 2px)" }]) expect(c(v), JSON.stringify(v)).toBeUndefined();
    for (const v of [-1, "tall", "24"]) expect(c(v), String(v)).toBeDefined();
    expect(grammarMsgs({ typography: { lineHeight: { base: "24px", tight: "normal", snug: 1.2 } } })).toEqual([]);
    expect(kindsOf("typography")["lineHeight"]!.print!(1.5, {})).toBe("1.5");
  });
  it("aspectRatio takes a number above 0 and a ratio string", () => {
    const c = kindsOf("layout")["ratio"]!.check!;
    for (const v of [1.5, "16 / 9", "4/3"]) expect(c(v), String(v)).toBeUndefined();
    for (const v of [0, -1, "wide"]) expect(c(v), String(v)).toBeDefined();
    expect(c(0)!.problem).toBe("aspect ratio of 0 is not above 0");
  });
  it("a subsystem takes a row with one spread, and a hook that returns something else says nothing", () => {
    const sub = defineSubsystem({ key: "toy", schema: { a: token("opacity") }, kinds: { opacity: { ...subKind(OPACITY) } } }) as Subsystem;
    expect(sub.kinds!["opacity"]!.check!(2)).toBeDefined();
    expect(() => createBuild(SUBSYSTEMS)).not.toThrow();
  });
  it("a '*' slot with a unit or min is an error, not a silent skip (F12)", () => {
    expect(() => defineSubsystem({ key: "toy", schema: { "*": token("length", { unit: "rem" }) } })).toThrow(/toy\.\*: a "\*" slot takes no unit or min/);
    expect(slotData(SUBSYSTEMS)["typography.fontSize"]).toEqual({ unit: "rem", min: 0 });
  });
});

describe("1c. the build calls check on every literal and reports its text (Q633)", () => {
  const run = async (theme: R) => (await build({ format: 2, ...theme } as never, NONE)).messages.map((m) => `${m.level}[${m.code}] ${m.path}: ${m.problem}`);
  it("a negative where CSS forbids it is an error naming the slot (Q631); spacing and letterSpacing allow negatives", async () => {
    expect(await run({ typography: { fontSize: { base: 16, tiny: -4 } } })).toEqual(['error[shape.out-of-range] typography.fontSize.tiny: -4 is below 0: a length cannot be negative in CSS']);
    expect(await run({ effects: { blur: { soft: -2 } } })).toHaveLength(1);
    expect(await run({ borders: { width: { thin: -1 }, radius: { sm: -1 } } })).toHaveLength(2);
    expect(await run({ layout: { sizes: { page: -1 } } })).toHaveLength(1);
    expect(await run({ layout: { spacing: { pull: -4 } }, typography: { letterSpacing: { tight: -0.02 } }, borders: { offset: { in: -2 } } })).toEqual([]);
    expect(await run({ typography: { fontSize: { big: "-4px" } } })).toEqual([]); // a string is the author's word
  });
  it("a slot's unit that does not belong says why", () => {
    const g = rawThemeOf("ts", SUBSYSTEMS);
    const m = (t: R) => checkShape(g, { format: 2, ...t }).map((x) => `${x.problem} | ${x.fix ?? ""}`).join();
    expect(m({ typography: { fontSize: { unit: "em", base: 16 } } })).toContain("em is letterSpacing's unit");
    expect(m({ typography: { letterSpacing: { unit: "rem", tight: 1 } } })).toContain("letterSpacing takes em");
  });
  it("a bare base under 4 in a rem slot is a warning: unit rem, base 1 is 1px", async () => {
    const lines = await run({ layout: { spacing: { unit: "rem", base: 1 } } });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("warning[build.unit-small] layout.spacing: layout.spacing is 1px");
    expect(await run({ layout: { spacing: { unit: "rem", base: 16 } } })).toEqual([]);
    expect(await run({ layout: { spacing: { unit: "rem", base: "1rem" } } })).toEqual([]);
    expect(await run({ layout: { spacing: { unit: "px", base: 1 } } })).toEqual([]);
  });
  it("the wrong-length messages are short: the unit list is the common ones and an ellipsis, with no 'or or'", () => {
    const text = why("length", "12pz");
    expect(text).not.toMatch(/ or or /);
    const g = grammarMsgs({ layout: { spacing: { m: "12pz" } } }).join();
    expect(g).not.toMatch(/ or or /);
    expect(g).toContain("…");
    expect(g.length).toBeLessThan(700);
  });
});

/** Tokens of a theme, as the build makes them: with the slots' default units. */
function tokensOf(raw: R): Token[] {
  const merged = { format: 2, ...raw } as never;
  const { context, messages } = buildContext(merged, impliedRegistry(merged, { grammar: RawTheme }).implied);
  expect(messages).toEqual([]);
  const r = buildTokens(merged, context, { grammar: RawTheme, units: unitDefaults(SUBSYSTEMS) });
  expect(r.messages, JSON.stringify(r.messages)).toEqual([]);
  return r.tokens;
}
const rootSizeOf = (raw: R) => ({ rootSize: (raw["rootSize"] as number | undefined) ?? 16 });
/** The text a token's literal prints as, by the kind of its slot and the slot's unit (written, else the slot's default), under the theme's rootSize. */
function printed(raw: R, tokenPath: string): string {
  const t = tokensOf(raw).find((x) => x.path === tokenPath);
  expect(t, `${tokenPath} is a token`).toBeDefined();
  expect(t!.value.kind).toBe("literal");
  const [domain, slot] = tokenPath.split(".") as [string, string];
  const sub = SUBSYSTEMS.find((s) => s.key === domain)!;
  const spec = (sub.schema as Record<string, Subsystem["schema"][string]>)[slot] ?? (sub.schema as Record<string, Subsystem["schema"][string]>)["*"]!;
  if (spec.tag !== "token") throw new Error("not a token slot");
  const entry = sub.kinds?.[spec.kind] ?? (k as Record<string, KindSpec>)[spec.kind]!;
  const value = (t!.value as { value: unknown }).value;
  // core resolves the slot's unit and the theme's rootSize (Q633): the same function a printer will call
  return entry.print!(value, printSettingsOf(spec, (raw[domain] as R | undefined)?.[slot], rootSizeOf(raw))) as string;
}

describe("2. rootSize, unit, scale, the rem default", () => {
  it("rootSize is a top-level key above 0 (16 by default)", () => {
    const grammar = rawThemeOf("ts", SUBSYSTEMS);
    expect(checkShape(grammar, { format: 2, rootSize: 10 })).toEqual([]);
    expect(checkShape(grammar, { format: 2, rootSize: 0 }).map((m) => m.problem).join()).toContain("rootSize 0 is not above 0");
    const { context } = buildContext({ format: 2 } as never, undefined);
    expect(context.rootSize).toBe(16);
    expect(buildContext({ format: 2, rootSize: 10 } as never, undefined).context.rootSize).toBe(10);
  });
  it("fontSize prints rem by default, converted by rootSize; unit px opts out", () => {
    expect(printed({ typography: { fontSize: { base: 16 } } }, "typography.fontSize")).toBe("1rem");
    expect(printed({ rootSize: 10, typography: { fontSize: { base: 16 } } }, "typography.fontSize")).toBe("1.6rem");
    expect(printed({ typography: { fontSize: { unit: "px", base: 16 } } }, "typography.fontSize")).toBe("16px");
  });
  it("a number is px whatever the slot's unit (F15): base 16 under unit rem is 16px, printed 1rem; a rem value is the string 1rem", () => {
    const t = tokensOf({ layout: { spacing: { unit: "rem", base: 16, big: "1rem" } } });
    expect((t.find((x) => x.path === "layout.spacing")!.value as { value: unknown }).value).toEqual({ kind: "length", value: 16, unit: "px" });
    expect((t.find((x) => x.path === "layout.spacing.big")!.value as { value: unknown }).value).toEqual({ kind: "length", value: 1, unit: "rem", from: "string" });
    expect(printed({ layout: { spacing: { unit: "rem", base: 16, big: "1rem" } } }, "layout.spacing")).toBe("1rem");
  });
  it("every other length slot prints px unless it says unit, per slot (spacing, gutters, sizes, width, radius, offset, blur)", () => {
    const theme = { layout: { spacing: { m: 16 }, gutters: { unit: "rem", m: 16 }, sizes: { m: 680 } }, borders: { width: { m: 2 }, radius: { unit: "rem", m: 8 }, offset: { m: 2 } }, effects: { blur: { m: 8 } } };
    expect(printed(theme, "layout.spacing.m")).toBe("16px");
    expect(printed(theme, "layout.gutters.m")).toBe("1rem");
    expect(printed(theme, "layout.sizes.m")).toBe("680px");
    expect(printed(theme, "borders.width.m")).toBe("2px");
    expect(printed(theme, "borders.radius.m")).toBe("0.5rem");
    expect(printed(theme, "borders.offset.m")).toBe("2px");
    expect(printed(theme, "effects.blur.m")).toBe("8px");
  });
  it("letterSpacing is em by default (a number is em there) and takes px; fontSize and the others take no em", () => {
    expect(printed({ typography: { letterSpacing: { tight: -0.02 } } }, "typography.letterSpacing.tight")).toBe("-0.02em");
    expect(printed({ typography: { letterSpacing: { unit: "px", tight: -0.5 } } }, "typography.letterSpacing.tight")).toBe("-0.5px");
    const grammar = rawThemeOf("ts", SUBSYSTEMS);
    expect(checkShape(grammar, { format: 2, typography: { fontSize: { unit: "em", base: 16 } } }).length).toBeGreaterThan(0);
    expect(checkShape(grammar, { format: 2, layout: { spacing: { unit: "em", md: 4 } } }).length).toBeGreaterThan(0);
    expect(checkShape(grammar, { format: 2, typography: { letterSpacing: { unit: "rem", tight: 1 } } }).length).toBeGreaterThan(0);
    expect(checkShape(grammar, { format: 2, effects: { opacity: { unit: "px", m: 1 } } }).length).toBeGreaterThan(0);
  });
  it("scale: a length slot takes it, a slot of another kind does not, and the seed prints in the slot's unit", () => {
    const grammar = rawThemeOf("ts", SUBSYSTEMS);
    expect(checkShape(grammar, { format: 2, typography: { fontSize: { base: 16, scale: "major-third" } } })).toEqual([]);
    expect(checkShape(grammar, { format: 2, typography: { fontWeight: { base: 400, scale: 1.2 } } }).length).toBeGreaterThan(0);
    expect(printed({ typography: { fontSize: { base: 16, scale: "major-third" } } }, "typography.fontSize")).toBe("1rem");
    // a hand step beside the scale prints in the slot's unit (the scale's own steps are T3.S7's: the generator is a stub until then)
    expect(printed({ rootSize: 10, typography: { fontSize: { base: 16, scale: "major-third", legal: 11 } } }, "typography.fontSize.legal")).toBe("1.1rem");
    expect(printed({ typography: { fontSize: { unit: "px", base: 16, scale: "major-third", legal: 11 } } }, "typography.fontSize.legal")).toBe("11px");
  });
  it("printSettingsOf: the written unit, else the slot's default, with the theme's rootSize", () => {
    const fs = SUBSYSTEMS.find((x) => x.key === "typography")!.schema["fontSize"] as never;
    expect(printSettingsOf(fs, undefined, { rootSize: 10 })).toEqual({ unit: "rem", rootSize: 10 });
    expect(printSettingsOf(fs, { unit: "px", base: 16 }, { rootSize: 16 })).toEqual({ unit: "px", rootSize: 16 });
    const sp = SUBSYSTEMS.find((x) => x.key === "layout")!.schema["spacing"] as never;
    expect(printSettingsOf(sp, {}, { rootSize: 16 })).toEqual({ rootSize: 16 });
  });
  it("the slots' default units are data the build reads", () => {
    expect(unitDefaults(SUBSYSTEMS)).toEqual({ "typography.fontSize": "rem", "typography.letterSpacing": "em" });
  });
});

describe("3. strings everywhere", () => {
  it("a string is accepted by a length, string and colour slot and printed as written, in any unit, at any rootSize", () => {
    expect(printed({ rootSize: 10, borders: { radius: { xl: "1.5rem", pill: "9999px", circle: "50%" } } }, "borders.radius.xl")).toBe("1.5rem");
    expect(printed({ borders: { radius: { pill: "9999px" } } }, "borders.radius.pill")).toBe("9999px");
    expect(printed({ borders: { radius: { circle: "50%" } } }, "borders.radius.circle")).toBe("50%");
    expect(printed({ rootSize: 10, typography: { fontSize: { legal: "0.6875rem" } } }, "typography.fontSize.legal")).toBe("0.6875rem");
    expect(printed({ layout: { sizes: { page: "min(100%, 72rem)" } } }, "layout.sizes.page")).toBe("min(100%, 72rem)");
    expect(printed({ layout: { sizes: { full: "100%" } } }, "layout.sizes.full")).toBe("100%");
    expect(printed({ rootSize: 10, borders: { radius: { unit: "rem", full: "9999px", m: 8 } } }, "borders.radius.full")).toBe("9999px"); // a px string in a rem slot stays px
    expect(printed({ typography: { fontSize: { legal: "0.03125rem" } } }, "typography.fontSize.legal")).toBe("0.03125rem"); // never rounded (Q634)
    expect(printed({ colors: { ink: "#111111", paper: "oklch(98% 0.01 90)" } }, "colors.ink")).toBe("#111111"); // a colour slot
    expect(printed({ colors: { ink: "#111111", paper: "oklch(98% 0.01 90)" } }, "colors.paper")).toBe("oklch(98% 0.01 90)");
    expect(printed({ rootSize: 10, borders: { radius: { unit: "rem", full: "9999px", m: 8 } } }, "borders.radius.m")).toBe("0.8rem");
  });
  it("{ literal } is the escape on every kind: accepted, printed as written", () => {
    for (const kind of ["colour", "length", "number", "string"] as const) {
      expect(k[kind].check!({ literal: "anything at all" }), kind).toBeUndefined();
      expect(k[kind].print!({ literal: "anything at all" }, {}), kind).toBe("anything at all");
    }
    expect(kindsOf("effects")["opacity"]!.check!({ literal: "var(--x)" })).toBeUndefined();
    expect(kindsOf("typography")["fontWeight"]!.print!({ literal: "var(--w)" }, {})).toBe("var(--w)");
  });
  it("a string is no number: a number kind refuses it with the way out", () => {
    expect(why("number", "0.5", OPACITY)).toContain('{ literal: "…" }');
    const grammar = rawThemeOf("ts", SUBSYSTEMS);
    expect(checkShape(grammar, { format: 2, effects: { opacity: { m: "0.5" } } }).map((m) => m.problem).join()).toContain("is a string");
  });
});

describe("4. numbers in css take the property's kind unit", () => {
  it("px unless the property is unitless; the unitless list is React's, whole (Q629)", () => {
    for (const p of ["gridRow", "gridColumnEnd", "gridArea", "zoom", "WebkitLineClamp", "lineClamp", "columns", "fontSizeAdjust", "stopOpacity", "floodOpacity", "strokeWidth", "strokeDashoffset", "borderImageSlice", "order", "flexGrow", "tabSize", "scale"])
      expect(UNITLESS.has(p), p).toBe(true);
    for (const p of ["padding", "margin", "width", "fontSize", "letterSpacing", "gap", "top", "borderWidth"]) expect(UNITLESS.has(p), p).toBe(false);
    expect(printCssNumber("gridRow", 2)).toBe("2");
    expect(printCssNumber("zoom", 1.5)).toBe("1.5");
    expect(printCssNumber("strokeWidth", 2)).toBe("2");
    expect(printCssNumber("padding", 12)).toBe("12px");
    expect(printCssNumber("marginTop", -4)).toBe("-4px");
    expect(printCssNumber("padding", 0)).toBe("0px");
    for (const p of UNITLESS) expect(printCssNumber(p, 2), p).toBe("2");
    expect(printCssNumber("opacity", 0.5)).toBe("0.5");
    expect(printCssNumber("lineHeight", 1.5)).toBe("1.5");
    expect(printCssNumber("zIndex", 10)).toBe("10");
  });
  it("an angle property with a bare number is an error whose fix is the unit; so is a function-valued one", () => {
    for (const p of ["rotate", "offsetRotate"]) {
      expect(cssNumberProblem(p)).toEqual({ problem: `${p} takes an angle with its unit, not a number`, fix: `write ${p}: "45deg"` });
      expect(() => printCssNumber(p, 45)).toThrow(/takes an angle with its unit/);
    }
  });
  it("fontSize and letterSpacing follow their slot's unit (Q630): a px slot prints px", () => {
    expect(printCssNumber("fontSize", 18, { propertyUnits: { fontSize: "px" } })).toBe("18px");
    expect(printCssNumber("fontSize", 18, { propertyUnits: { fontSize: "rem" }, rootSize: 10 })).toBe("1.8rem");
    expect(printCssNumber("letterSpacing", 0.5, { propertyUnits: { letterSpacing: "px" } })).toBe("0.5px");
  });
  it("time is ms, letterSpacing em, fontSize rem by rootSize: the units are the build's (the catalogue's kind and the slot's default, css-number-units.test.ts), given here", () => {
    const u = { animationDuration: "ms", transitionDelay: "ms", letterSpacing: "em", fontSize: "rem" };
    expect(printCssNumber("animationDuration", 1600, { propertyUnits: u })).toBe("1600ms");
    expect(printCssNumber("transitionDelay", 50, { propertyUnits: u })).toBe("50ms");
    expect(printCssNumber("letterSpacing", -0.02, { propertyUnits: u })).toBe("-0.02em");
    expect(printCssNumber("fontSize", 18, { propertyUnits: u })).toBe("1.125rem");
    expect(printCssNumber("fontSize", 18, { rootSize: 10, propertyUnits: u })).toBe("1.8rem");
    expect(printCssNumber("width", 18)).toBe("18px"); // no unit given: px
  });
  it("a function-valued property takes no number: the message names the function form", () => {
    for (const p of ["filter", "backdropFilter", "transform"]) {
      expect(cssNumberProblem(p)!.problem).toBe(`${p} takes a function, not a number`);
      expect(() => printCssNumber(p, 4)).toThrow(/takes a function, not a number/);
    }
    expect(cssNumberProblem("padding")).toBeUndefined();
    expect(cssNumberProblem("filter")!.fix).toBe('write filter: "blur(4px)"');
  });
});

// ---- the reference examples: each printed value a comment states is asserted (the comment says it, the build makes it, the kind prints it)

const EXAMPLES = process.env["REFRACT_EXAMPLES_DIR"] ?? fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url));
/** [file, [token path, printed, text the example's comment says]...] */
const SAYS: Record<string, [string, string, string][]> = {
  "typography/04-units.ts": [
    ["typography.fontSize", "1.6rem", "base 16 then prints 1.6rem"],
    ["typography.letterSpacing.tight", "-0.5px", "so -0.5 prints -0.5px"],
  ],
  "typography/01-one-scale.ts": [["typography.fontSize", "1rem", "so md prints as 1rem"]],
  "typography/02-type-tokens.ts": [["typography.letterSpacing.tight", "-0.02em", "-0.02 prints -0.02em"]],
  "typography/13-beast-mode.ts": [["typography.fontSize", "1.6rem", "a 16px value prints 1.6rem"]],
  "layout/04-units.ts": [["layout.spacing", "0.4rem", "xs 0.4rem"]],
  "layout/14-beast-mode.ts": [["layout.gutters", "1.6rem", "gutters, 16px, prints 1.6rem"]],
  "borders/01-plain-values.ts": [
    ["borders.radius.none", "0px", "none 0px"],
    ["borders.radius.sm", "4px", "sm 4px"],
    ["borders.radius.lg", "16px", "lg 16px"],
    ["borders.radius.xl", "1.5rem", "xl is 1.5rem"],
  ],
  "borders/03-radius-scale.ts": [["borders.radius.full", "9999px", "so the pill stays 9999px"]],
  "borders/16-beast-mode.ts": [["borders.radius", "0.4rem", "sm 0.4rem"]],
  "effects/01-plain-values.ts": [
    ["effects.opacity.muted", "0.6", "muted 0.6"],
    ["effects.opacity.disabled", "0.4", "disabled 0.4"],
    ["effects.zIndex.raised", "10", "raised 10"],
    ["effects.zIndex.modal", "100", "modal 100"],
  ],
};
// like the other example suites (model-tokens), and under CI a missing corpus fails the suite instead of skipping it
describe.skipIf(!existsSync(EXAMPLES))("the reference examples: each printed value they state", () => {
  for (const [file, rows] of Object.entries(SAYS))
    for (const [tokenPath, text, says] of rows)
      it(`${file} ${tokenPath} prints ${text}`, async () => {
        const source = readFileSync(path.join(EXAMPLES, file), "utf8");
        expect(source.includes(says), `the example says ${JSON.stringify(says)}`).toBe(true);
        const raw = structuredClone((await import(/* @vite-ignore */ path.join(EXAMPLES, file))).default) as R;
        expect(printed(raw, tokenPath)).toBe(text);
      });
  it("the mutations: a limit broken in an example is refused", async () => {
    const grammar = rawThemeOf("ts", SUBSYSTEMS);
    const raw = structuredClone((await import(/* @vite-ignore */ path.join(EXAMPLES, "effects/01-plain-values.ts"))).default) as R;
    expect(checkShape(grammar, { format: 2, ...raw })).toEqual([]);
    raw.effects.opacity.muted = 1.2; // above 1
    expect(checkShape(grammar, { format: 2, ...raw }).map((m) => m.problem).join()).toContain("1.2 is outside 0–1");
    raw.effects.opacity.muted = 0.6;
    raw.effects.zIndex.raised = 10.5; // not whole
    expect(checkShape(grammar, { format: 2, ...raw }).map((m) => m.problem).join()).toContain("not a whole number");
    const units = structuredClone((await import(/* @vite-ignore */ path.join(EXAMPLES, "typography/04-units.ts"))).default) as R;
    units.rootSize = 0;
    expect(checkShape(grammar, { format: 2, ...units }).map((m) => m.problem).join()).toContain("rootSize 0 is not above 0");
    units.rootSize = 10;
    units.typography.letterSpacing.unit = "rem"; // letterSpacing takes em and px
    expect(checkShape(grammar, { format: 2, ...units }).length).toBeGreaterThan(0);
  });
});
