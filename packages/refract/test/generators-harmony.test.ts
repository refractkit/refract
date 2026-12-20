// M1.T3.S13 (106a, 106b): the harmony generator. The five schemes (0.1's members and rotations), the object form and its count error (P5), members as derivations of the source, each a palette of its own
// taking the source's ladder (the `{ l, c, h }` pins carry, a plain-colour pin stays, Q353), the mapped-member note (Q505, C61); re-derivation under a mode, a child theme and a brand (A0002.9);
// the clashes on printed names (Q507); and the harmony golden (`theme-fixtures/golden/harmony/`). No CSS printer yet (M1.T4.S2): the golden's values are the model's, resolved here and spelled by `oklchText`.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { NAMESPACES, varName } from "./var-name";
import { golden } from "@theme-registry/theme-fixtures";
import { build } from "../src/build";
import type { BuildResult } from "../src/build";
import type { RefractConfig } from "../src/config";
import { normalizeColour, parseColour } from "../src/core/colour/index";
import type { ColourValue } from "../src/core/colour/index";
import { mappedChroma } from "../src/core/colour/gamut";
import { oklchText } from "../src/core/colour/text";
import { checkPrintedNames, runTokens, tokenNames } from "../src/core/build/hooks";
import { evaluateChain } from "../src/core/functions/index";
import type { FunctionTable } from "../src/core/functions/index";
import type { KindTable } from "../src/core/functions/evaluate";
import { mergeBrands } from "../src/core/model/merge";
import { buildContext } from "../src/core/model/context";
import { buildTokens } from "../src/core/model/tokens";
import type { Expr, Token } from "../src/core/model/types";
import { CORE_SUBSYSTEM } from "../src/core/registry";
import { unitDefaults } from "../src/core/subsystem";
import { RawTheme, SUBSYSTEMS } from "../src/subsystems/index";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const HM = { prefix: "hm", adapters: [] } as unknown as RefractConfig;
const ELEVEN = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const FUNCTIONS: FunctionTable = Object.assign({}, ...[CORE_SUBSYSTEM, ...SUBSYSTEMS].map((x) => x.functions ?? {}));
const KINDS: KindTable = Object.assign({}, ...[CORE_SUBSYSTEM, ...SUBSYSTEMS].map((x) => x.kinds ?? {}));

const make = async (theme: R, config: RefractConfig = NONE): Promise<{ r: BuildResult; tokens: Record<string, Token> }> => {
  const r = await build({ format: 2, ...theme } as never, config);
  return { r, tokens: Object.fromEntries((r.model?.tokens ?? []).map((t) => [t.path, t])) };
};
/** The token stage alone, over a theme as a brand merge writes it. */
function stage(theme: R, fresh: string[] = []) {
  const raw = { format: 2, ...theme } as never;
  const { context } = buildContext(raw);
  const units = unitDefaults(SUBSYSTEMS);
  const walked = buildTokens(raw, context, { grammar: RawTheme, units });
  const ran = runTokens(SUBSYSTEMS, raw as Record<string, unknown>, { grammar: RawTheme, context, units, fresh: new Set(fresh) }, walked.tokens, walked.messages);
  return { tokens: Object.fromEntries(ran.value.map((t) => [t.path, t])) as Record<string, Token>, list: ran.value, messages: [...ran.messages, ...checkPrintedNames(tokenNames(ran.value, "", NAMESPACES), ran.origins)] };
}
const problems = (messages: readonly { level: string }[]) => messages.filter((m) => m.level === "error" || m.level === "warning");
const colourOf = (text: string): ColourValue => normalizeColour((parseColour(text) as { colour: ColourValue }).colour).colour;

/** The colour a token holds, resolved by the one evaluator: a literal, a reference followed (under `cell`: the override of that mode value where the token has one), a derivation of its operand. */
function resolve(tokens: Record<string, Token>, e: Expr, cell?: R): ColourValue {
  if (e.kind === "literal") return colourOf(String((e.value as { value: unknown }).value));
  if (e.kind === "ref") {
    const t = tokens[e.path]!;
    const o = cell && t.overrides.find((x) => JSON.stringify((x.condition as R).mode) === JSON.stringify(cell));
    return resolve(tokens, (o ?? t).value, cell);
  }
  expect(e.kind).toBe("derive");
  const d = e as Extract<Expr, { kind: "derive" }>;
  const res = evaluateChain({ kind: "color", value: resolve(tokens, d.args[0]!, cell) }, [{ [d.fn]: d.params }], { path: "colors.x", functions: FUNCTIONS, kinds: KINDS, resolve: () => undefined });
  expect(res.messages).toEqual([]);
  return res.value!.value as ColourValue;
}
const valueOf = (tokens: Record<string, Token>, path: string, cell?: R): ColourValue => {
  const t = tokens[path]!;
  const o = cell && t.overrides.find((x) => JSON.stringify((x.condition as R).mode) === JSON.stringify(cell));
  return resolve(tokens, (o ?? t).value, cell);
};
const hueDiff = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

const SCHEMES: Record<string, [string, number][]> = {
  complement: [["complement", 180]],
  analogous: [["analogous1", -30], ["analogous2", 30]],
  "split-complement": [["split1", 150], ["split2", 210]],
  triadic: [["triadic1", 120], ["triadic2", 240]],
  tetradic: [["tetradic1", 90], ["complement", 180], ["tetradic2", 270]],
};

describe("106a. the schemes and the object form", () => {
  for (const [scheme, members] of Object.entries(SCHEMES)) {
    it(`${scheme}: ${members.map(([n, d]) => `${n} ${d}°`).join(", ")}, each a palette beside the source, a derivation holding lightness and chroma`, async () => {
      const { r, tokens } = await make({ colors: { c: { base: "oklch(60% 0.05 100)", harmony: scheme } } });
      expect(problems(r.messages)).toEqual([]);
      expect(Object.keys(tokens)).toEqual(["colors.c", ...members.map(([n]) => `colors.c-${n}`)]);
      const seed = colourOf("oklch(60% 0.05 100)");
      for (const [n, deg] of members) {
        const t = tokens[`colors.c-${n}`]!;
        expect(t.value, "a derivation of the source, not a value").toEqual({ kind: "derive", fn: "adjust", args: [{ kind: "ref", path: "colors.c" }], params: { h: deg } });
        const c = valueOf(tokens, t.path);
        expect(c.l).toBeCloseTo(seed.l, 6);
        expect(c.c).toBeCloseTo(seed.c, 6);
        expect(hueDiff(c.h, seed.h + deg)).toBeLessThan(1e-6);
        expect(t.kind).toBe("color");
        expect(t.extensions).toEqual({ "com.refractkit.profile": { source: "colors.c.harmony" } });
      }
    });
  }
  it("the object form renames the members in order (0.1's tetradic keeps its own middle name when written as a string)", async () => {
    const { r, tokens } = await make({ colors: { c: { base: "oklch(60% 0.05 100)", harmony: { tetradic: ["a", "b", "c"] } } } });
    expect(problems(r.messages)).toEqual([]);
    expect(Object.keys(tokens)).toEqual(["colors.c", "colors.c-a", "colors.c-b", "colors.c-c"]);
    expect(tokens["colors.c-b"]!.value).toMatchObject({ params: { h: 180 } });
  });
  it("P5: a list shorter or longer than the scheme's members is an error naming the count", async () => {
    for (const [harmony, count] of [[{ triadic: ["a"] }, "2 colour names"], [{ triadic: ["a", "b", "c"] }, "2 colour names"], [{ complement: [] }, "1 colour name"], [{ tetradic: ["a", "b"] }, "3 colour names"]] as const) {
      const { r } = await make({ colors: { c: { base: "#0d9488", harmony } } });
      const e = r.messages.filter((m) => m.level === "error");
      expect(e.length, JSON.stringify(harmony)).toBeGreaterThan(0);
      expect(e[0]!.problem).toContain(count);
    }
  });
  it("a role names a member's seed with a reference to the palette (Q350)", async () => {
    const { r, tokens } = await make({ colors: { c: { base: "oklch(60% 0.05 100)", harmony: "complement" }, accent: { ref: "colors.c-complement" } } });
    expect(problems(r.messages)).toEqual([]);
    expect(tokens["colors.accent"]!.value).toEqual({ kind: "ref", path: "colors.c-complement" });
    const bad = await make({ colors: { c: { base: "oklch(60% 0.05 100)", harmony: "complement" }, accent: { ref: "colors.c-nope" } } });
    expect(bad.r.messages.some((m) => m.level === "error" && m.problem.includes("colors.c-nope"))).toBe(true);
  });
});

describe("106a. a member takes the source's ladder", () => {
  it("no ladder on the source: the member is one colour; a ladder: the member has its own eleven steps, each the table curve over the member's own seed", async () => {
    const plain = await make({ colors: { c: { base: "#0d9488", harmony: "complement" } } });
    expect(Object.keys(plain.tokens)).toEqual(["colors.c", "colors.c-complement"]);
    const { r, tokens } = await make({ colors: { c: { base: "#0d9488", ladder: true, harmony: "complement" } } });
    expect(problems(r.messages)).toEqual([]);
    expect(Object.keys(tokens)).toEqual(["colors.c", ...ELEVEN.map((l) => `colors.c.${l}`), "colors.c-complement", ...ELEVEN.map((l) => `colors.c-complement.${l}`)]);
    // the same steps as a ladder written on a colour that is the member's seed
    const member = valueOf(tokens, "colors.c-complement");
    const alone = await make({ colors: { m: { base: oklchText(member), ladder: true } } });
    for (const l of ELEVEN) {
      const [a, b] = [valueOf(tokens, `colors.c-complement.${l}`), valueOf(alone.tokens, `colors.m.${l}`)];
      expect(a.l, `${l} L`).toBeCloseTo(b.l, 4);
      expect(a.c, `${l} C`).toBeCloseTo(b.c, 3);
      expect(hueDiff(a.h, b.h), `${l} h`).toBeLessThan(0.01);
    }
  });
  it("the ladder's labels, curve and anchor carry: a linear ladder with its own labels; an explicit anchor", async () => {
    const { r, tokens } = await make({ colors: { c: { base: "#0d9488", ladder: { curve: "linear", labels: [100, 500, 900] }, harmony: "complement" } } });
    expect(problems(r.messages)).toEqual([]);
    expect(Object.keys(tokens).filter((p) => p.startsWith("colors.c-complement."))).toEqual(["colors.c-complement.100", "colors.c-complement.500", "colors.c-complement.900"]);
    const k = await make({ colors: { c: { base: "#0d9488", ladder: { anchor: 300 }, harmony: "complement" } } });
    expect(k.tokens["colors.c-complement.300"]!.value).toEqual({ kind: "ref", path: "colors.c-complement" });
  });
  it("Q353: the { l, c, h } pins carry and follow the member's seed; a plain-colour pin stays on the source", async () => {
    const { r, tokens } = await make({ colors: { c: { base: "oklch(62% 0.1 255)", ladder: { at: { 100: { l: 95, c: 0.4 }, 300: { l: 80, h: 30 }, 900: "#1e1b4b" } }, harmony: "complement" } } });
    expect(problems(r.messages)).toEqual([]);
    expect(tokens["colors.c.900"]!.value).toEqual({ kind: "literal", value: { kind: "color", value: "#1e1b4b" } });
    expect(tokens["colors.c-complement.900"]!.value.kind, "the curve's value, not the plain pin").toBe("derive");
    expect(tokens["colors.c-complement.100"]!.value).toEqual({ kind: "derive", fn: "adjust", args: [{ kind: "ref", path: "colors.c-complement" }], params: { l: 95, c: 0.4 } });
    const seed = valueOf(tokens, "colors.c-complement");
    const s300 = valueOf(tokens, "colors.c-complement.300");
    expect(hueDiff(s300.h, seed.h + 30)).toBeLessThan(1e-6);
    expect(valueOf(tokens, "colors.c-complement.100").c).toBeCloseTo(seed.c * 0.4, 6);
  });
  it("a plain pin on a label only it makes (750) is not the member's: no step to take", async () => {
    const { r, tokens } = await make({ colors: { c: { base: "#0d9488", ladder: { at: { 750: "#123456", 800: { l: 40 } } }, harmony: "complement" } } });
    expect(problems(r.messages)).toEqual([]);
    expect(tokens["colors.c.750"]).toBeDefined();
    expect(tokens["colors.c-complement.750"]).toBeUndefined();
    expect(tokens["colors.c-complement.800"]).toBeDefined();
  });
  it("ladder: '<colour>' seeds the source and each member has the ladder; a source that is a reference to a palette works too", async () => {
    const viaRef = await make({ colors: { ground: "#0d9488", c: { base: { ref: "colors.ground" }, ladder: true, harmony: "complement" } } });
    expect(problems(viaRef.r.messages)).toEqual([]);
    expect(Object.keys(viaRef.tokens).filter((p) => p.startsWith("colors.c-complement.")).length).toBe(11);
    expect(hueDiff(valueOf(viaRef.tokens, "colors.c-complement").h, colourOf("#0d9488").h + 180)).toBeLessThan(1e-6);
    const { r, tokens } = await make({ colors: { c: { ladder: "#0d9488", harmony: "analogous" } } });
    expect(problems(r.messages)).toEqual([]);
    expect(Object.keys(tokens).filter((p) => p.startsWith("colors.c-analogous1.")).length).toBe(11);
    expect(Object.keys(tokens).filter((p) => p.startsWith("colors.c-analogous2.")).length).toBe(11);
  });
  it("members come after the source's steps, and each member's steps right after it", async () => {
    const { tokens } = await make({ colors: { c: { base: "#0d9488", harmony: "complement", ladder: { labels: [100, 500] } } } });
    expect(Object.keys(tokens)).toEqual(["colors.c", "colors.c.100", "colors.c.500", "colors.c-complement", "colors.c-complement.100", "colors.c-complement.500"]);
  });
});

describe("106a. a member the map lowers is a note (Q505, C61)", () => {
  it("names the member, the chroma asked and printed, and the source's harmony setting; one per member, not per step", async () => {
    const { r } = await make({ colors: { c: { base: "oklch(62% 0.16 255)", ladder: true, harmony: "complement" } } });
    const notes = r.messages.filter((m) => m.code === "value.mapped-srgb");
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({
      level: "note",
      path: "colors.c-complement",
      problem: "chroma lowered 0.16 → 0.1308 to fit sRGB: the member is duller than its source",
      fix: "fine if intended; for a member that keeps its chroma, lower the source's chroma or set the member by hand",
      sources: [{ path: "colors.c.harmony" }],
    });
  });
  it("none for a member inside sRGB", async () => {
    const { r } = await make({ colors: { c: { base: "oklch(60% 0.05 100)", harmony: "tetradic" } } });
    expect(r.messages.filter((m) => m.code === "value.mapped-srgb")).toEqual([]);
  });
});

describe("106b. re-derived when the source changes", () => {
  const MODES = { theme: ["light", "dark"] };
  it("a mode value of the source is a cell of each member: the member holds the hue-turned value there, and its steps are re-derived around it", async () => {
    const { r, tokens } = await make({ modes: MODES, colors: { c: { base: "#0d9488", ladder: true, harmony: "complement", modes: { theme: { dark: "#14b8a6" } } } } });
    expect(problems(r.messages)).toEqual([]);
    const m = tokens["colors.c-complement"]!;
    expect(m.overrides).toHaveLength(1);
    expect(m.overrides[0]!.condition).toMatchObject({ mode: { theme: "dark" } });
    const dark = colourOf("#14b8a6");
    const got = valueOf(tokens, "colors.c-complement", { theme: "dark" });
    expect(hueDiff(got.h, dark.h + 180)).toBeLessThan(1e-6);
    expect(got.l).toBeCloseTo(dark.l, 6);
    // the steps in the dark cell equal a ladder over the dark member seed
    const alone = await make({ colors: { m: { base: oklchText(got), ladder: { anchor: 500 } } } });
    const k700 = tokens["colors.c-complement.700"]!;
    expect(k700.overrides).toHaveLength(1);
    const a = resolve(tokens, k700.overrides[0]!.value, { theme: "dark" });
    const b = valueOf(alone.tokens, "colors.m.700");
    expect(a.l).toBeCloseTo(b.l, 3);
    expect(hueDiff(a.h, b.h)).toBeLessThan(0.05);
  });
  it("the mode value of the token the source refers to is a cell too (Q663)", async () => {
    const { r, tokens } = await make({ modes: MODES, colors: { ground: { base: "#0d9488", modes: { theme: { dark: "#14b8a6" } } }, c: { base: { ref: "colors.ground" }, ladder: true, harmony: "complement" } } });
    expect(problems(r.messages)).toEqual([]);
    expect(tokens["colors.c-complement"]!.overrides.map((o) => (o.condition as R).mode)).toEqual([{ theme: "dark" }]);
  });
  it("a mode entry's own ladder carries, its plain pins left on the source", async () => {
    const { r, tokens } = await make({ modes: MODES, colors: { c: { base: "#0d9488", ladder: true, harmony: "complement", modes: { theme: { dark: { base: "#14b8a6", ladder: { at: { 100: { l: 20 }, 200: "#112233" } } } } } } } });
    expect(problems(r.messages)).toEqual([]);
    expect(tokens["colors.c.200"]!.overrides[0]!.value).toEqual({ kind: "literal", value: { kind: "color", value: "#112233" } });
    expect(tokens["colors.c-complement.200"]!.overrides[0]!.value.kind).toBe("derive");
    expect(tokens["colors.c-complement.100"]!.overrides[0]!.value).toMatchObject({ kind: "derive", params: { l: 20 } });
  });
  it("a child theme that re-seeds the source re-derives the members, keeping the parent's anchor", async () => {
    const parent = { format: 2, colors: { c: { base: "#0d9488", ladder: true, harmony: "triadic" } } };
    const r = await build({ extends: parent, colors: { c: "#34d399" } } as never, NONE);
    const tokens = Object.fromEntries((r.model?.tokens ?? []).map((t) => [t.path, t]));
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const seed = colourOf("#34d399");
    for (const [n, deg] of [["triadic1", 120], ["triadic2", 240]] as const) {
      const c = valueOf(tokens, `colors.c-${n}`);
      expect(hueDiff(c.h, seed.h + deg)).toBeLessThan(1e-6);
      expect(tokens[`colors.c-${n}.500`]!.value, "the parent's anchor label").toEqual({ kind: "ref", path: `colors.c-${n}` });
    }
  });
  it("a re-seed far from the anchor is the source's far-seed warning, reported once, not once per member", async () => {
    const parent = { format: 2, colors: { c: { base: "#0d9488", ladder: true, harmony: "triadic" } } };
    const r = await build({ extends: parent, colors: { c: "oklch(0.98 0.02 100)" } } as never, NONE);
    expect(r.messages.filter((m) => m.code === "value.far-seed").map((m) => m.path)).toEqual(["colors.c"]);
  });
  it("a child theme that changes the scheme replaces the members", async () => {
    const parent = { format: 2, colors: { c: { base: "#0d9488", harmony: "complement" } } };
    const r = await build({ extends: parent, colors: { c: { harmony: "analogous" } } } as never, NONE);
    const paths = (r.model?.tokens ?? []).map((t) => t.path);
    expect(paths).toEqual(["colors.c", "colors.c-analogous1", "colors.c-analogous2"]);
  });
  it("a brand that re-seeds the source has its own members, from the brand's seed, with the source's ladder and anchor", async () => {
    const theme = { format: 2, colors: { c: { base: "#6d28d9", ladder: true, harmony: "complement" } }, brands: { sun: { colors: { c: "#7c3aed" } } } };
    const r = await build(theme as never, NONE);
    expect(problems(r.messages)).toEqual([]);
    const merged = mergeBrands(theme as never, { grammar: RawTheme });
    const brand = merged.brands[0]!.theme as R;
    expect(brand["colors"].c.harmony).toBe("complement");
    const t = stage(brand);
    expect(problems(t.messages)).toEqual([]);
    const seed = colourOf("#7c3aed");
    expect(hueDiff(valueOf(t.tokens, "colors.c-complement").h, seed.h + 180)).toBeLessThan(1e-6);
    expect(t.tokens["colors.c-complement.700"]!.value, "the parent's seed #6d28d9 anchored at 700").toEqual({ kind: "ref", path: "colors.c-complement" });
    expect(Object.keys(t.tokens).filter((p) => p.startsWith("colors.c-complement.")).length).toBe(11);
  });
});

describe("106b. a printed name clash is an error per clashing variable (Q507)", () => {
  const messageFields = (m: R) => ({ code: m["code"], level: m["level"], path: m["path"], problem: m["problem"], fix: m["fix"], sources: m["sources"] });
  it("the clash golden: an authored palette, a child of the source, two ladder steps (clash.ts) equal expected/clash-messages.json", async () => {
    const theme = (await import(pathToFileURL(golden("harmony", "theme", "clash.ts")).href)).default as object;
    const r = await build({ format: 2, ...theme } as never, HM);
    const want = JSON.parse(readFileSync(golden("harmony", "expected", "clash-messages.json"), "utf8")) as R[];
    // the errors are exactly the golden's, in the theme's order; a member the map lowers is still its note beside them
    expect(r.messages.filter((m) => m.level === "error").map(messageFields)).toEqual(want.map(messageFields));
    // the two member notes and the model's one mapped count (M1.T3.S11), in C8's order (by path)
    expect(r.messages.filter((m) => m.level !== "error").map((m) => m.code)).toEqual(["value.mapped-srgb", "value.mapped-count", "value.mapped-srgb"]);
  });
  it("the same case from clash.json", async () => {
    const theme = JSON.parse(readFileSync(golden("harmony", "json", "clash.json"), "utf8")) as object;
    const r = await build(theme as never, HM);
    const want = JSON.parse(readFileSync(golden("harmony", "expected", "clash-messages.json"), "utf8")) as R[];
    expect(r.messages.filter((m) => m.level === "error").map(messageFields)).toEqual(want.map(messageFields));
  });
  it("the clash is one error; the clashing member and the others are made, the authored palette kept", () => {
    const t = stage({ colors: { c: { base: "#0d9488", harmony: "tetradic" }, "c-complement": "#d97706" } });
    expect(t.messages.filter((m) => m.code === "name.clash").map((m) => [m.path, m.sources])).toEqual([["colors.c-complement", [{ path: "colors.c.harmony" }]]]);
    expect(t.list.filter((x) => x.path === "colors.c-complement")).toHaveLength(2);
    expect(t.tokens["colors.c-tetradic1"]).toBeDefined();
    expect(t.tokens["colors.c-tetradic2"]).toBeDefined();
  });
  it("a member's own step against an authored name, and an authored child against a member's step, both print one variable: one error each", async () => {
    // the member c-x has a ladder; its step colors.c-x.500 prints --color-c-x-500, as the authored colors.c-x-500
    const a = stage({ colors: { c: { base: "#0d9488", ladder: { labels: [500] }, harmony: { complement: ["x"] } }, "c-x-500": "#111111" } });
    expect(a.messages.filter((m) => m.code === "name.clash").map((m) => m.path)).toEqual(["colors.c-x-500"]);
    expect(a.messages.find((m) => m.code === "name.clash")!.problem).toContain("colors.c-x.500");
    // and the other way: the authored palette is the one with a ladder
    const b = stage({ colors: { c: { base: "#0d9488", harmony: { complement: ["x-500"] } }, "c-x": { base: "#111111", ladder: { labels: [500] } } } });
    expect(b.messages.filter((m) => m.code === "name.clash")).toHaveLength(1);
  });
  it("two sources that make the same name clash by the generated side too", async () => {
    const { r } = await make({ colors: { a: { base: "#0d9488", harmony: { complement: ["b-x"] } }, "a-b": { base: "#0d9488", harmony: { complement: ["x"] } } } });
    const clash = r.messages.filter((m) => m.code === "name.clash");
    expect(clash.map((m) => m.path)).toEqual(["colors.a-b-x"]);
    expect(clash[0]!.problem).toBe("colors.a-b-x and colors.a-b's harmony member x (colors.a-b-x) both print --rf-color-a-b-x");
  });
  it("no prefix given to a hook run on its own: the variable is spelled without one", () => {
    const t = stage({ colors: { c: { base: "#0d9488", harmony: "complement" }, "c-complement": "#d97706" } });
    expect(t.messages.find((m) => m.code === "name.clash")!.problem).toContain("both print --color-c-complement");
  });
});

describe("106b. the harmony golden", () => {
  const read = (...p: string[]): string => readFileSync(golden("harmony", ...p), "utf8");
  const wantCss = (): Map<string, string> => new Map([...read("expected", "theme.css").matchAll(/--hm-(color-[\w-]+): (oklch\([^)]*\));/g)].map((m) => [m[1]!, m[2]!]));
  /** A variable's token path: the theme's tokens by their printed name (the printer has not landed). */
  const printedBy = (tokens: Record<string, Token>): Map<string, Token> => new Map(Object.values(tokens).map((t) => [varName(t.path).slice(2), t]));
  const ts = async (): Promise<R> => (await import(pathToFileURL(golden("harmony", "theme", "harmony.ts")).href)).default as R;

  it("every custom property of expected/theme.css equals the model's resolved value, spelled by oklchText, in the same order (the printer is M1.T4.S2: compared at the model)", async () => {
    const { r, tokens } = await make(await ts(), HM);
    const by = printedBy(tokens);
    const want = wantCss();
    expect(want.size).toBe(37);
    expect([...by.keys()]).toEqual([...want.keys()]);
    const off: string[] = [];
    for (const [name, text] of want) {
      const got = oklchText(valueOf(tokens, by.get(name)!.path));
      if (got !== text) off.push(`${name}: ${got} vs ${text}`);
    }
    // all 37 equal as traced (Q671: a derived colour is mapped strictly, the half-8-bit-level tolerance is for literals)
    expect(off).toEqual([]);
    expect(r.messages.filter((m) => m.level === "error" || m.level === "warning")).toEqual([]);
  });
  it("the build's messages are expected/messages.json: the three notes", async () => {
    const { r } = await make(await ts(), HM);
    const want = JSON.parse(read("expected", "messages.json")) as R[];
    const fields = (m: R) => ({ code: m["code"], level: m["level"], path: m["path"], problem: m["problem"], fix: m["fix"], sources: m["sources"] });
    expect(r.messages.map(fields)).toEqual(want.map(fields));
  });
  it("the model's tokens are the manifest's tokens, in its order, with the member's $extensions source (P8)", async () => {
    const { tokens } = await make(await ts(), HM);
    const manifest = (JSON.parse(read("expected", "manifest.json")) as { tokens: Record<string, { variable: string; kind: string; $extensions?: unknown }> }).tokens;
    expect(Object.keys(tokens)).toEqual(Object.keys(manifest));
    for (const [path, m] of Object.entries(manifest)) {
      expect(varName(path, "hm"), path).toBe(m.variable);
      expect(tokens[path]!.kind === "color" ? "color" : tokens[path]!.kind).toBe(m.kind);
      expect(tokens[path]!.extensions, path).toEqual(m.$extensions);
    }
  });
  it("the JSON form of the theme builds the same tokens", async () => {
    const a = await make(await ts(), HM);
    const j = JSON.parse(read("json", "harmony.json")) as R;
    const b = await build(j as never, HM);
    const strip = (t: Token) => ({ path: t.path, value: t.value, overrides: t.overrides.map((o) => ({ condition: o.condition, value: o.value })), extensions: t.extensions });
    expect(b.model!.tokens.map(strip)).toEqual(Object.values(a.tokens).map(strip));
    expect(b.messages.map((m) => [m.code, m.path])).toEqual(a.r.messages.map((m) => [m.code, m.path]));
  });
});

describe("106b (review). a child or a brand overrides a member (Q669)", () => {
  const parent = { format: 2, colors: { c: { base: "#0d9488", ladder: true, harmony: "complement" } } };
  it("a child's colors.<source>-<member> re-seeds the member: its own value, the carried ladder, no clash", async () => {
    const r = await build({ extends: parent, colors: { "c-complement": "#d97706" } } as never, NONE);
    expect(problems(r.messages)).toEqual([]);
    const t = Object.fromEntries((r.model?.tokens ?? []).map((x) => [x.path, x]));
    expect(t["colors.c-complement"]!.value).toEqual({ kind: "literal", value: { kind: "color", value: "#d97706" } });
    expect(t["colors.c-complement"]!.extensions, "an authored palette, not a generated one").toBeUndefined();
    expect(Object.keys(t).filter((p) => p.startsWith("colors.c-complement.")).length, "its ladder is the carried one").toBe(11);
    expect(Object.keys(t).filter((p) => p === "colors.c-complement")).toHaveLength(1);
    expect(t["colors.c-complement.500"]!.value).toEqual({ kind: "ref", path: "colors.c-complement" });
    expect(Object.keys(t).indexOf("colors.c-complement"), "right after the source's steps").toBe(Object.keys(t).indexOf("colors.c.950") + 1);
  });
  it("a child's token form keeps its own ladder over the carried one", async () => {
    const r = await build({ extends: parent, colors: { "c-complement": { base: "#d97706", ladder: { labels: [100, 900] } } } } as never, NONE);
    expect(problems(r.messages)).toEqual([]);
    expect((r.model?.tokens ?? []).filter((x) => x.path.startsWith("colors.c-complement.")).map((x) => x.path)).toEqual(["colors.c-complement.100", "colors.c-complement.900"]);
  });
  it("the same name written in the one layer that has the harmony is still the clash", async () => {
    const r = await build({ ...parent, colors: { ...parent.colors, "c-complement": "#d97706" } } as never, NONE);
    expect(r.messages.filter((m) => m.code === "name.clash")).toHaveLength(1);
  });
  it("a brand overrides a member by value, and builds clean", async () => {
    const theme = { ...parent, brands: { sun: { colors: { "c-complement": "#d97706" } } } };
    const r = await build(theme as never, NONE);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const brand = mergeBrands(theme as never, { grammar: RawTheme }).brands[0]!;
    expect(brand.fresh).toEqual(["colors.c-complement"]);
    const t = stage(brand.theme as R, brand.fresh);
    expect(problems(t.messages)).toEqual([]);
    expect(t.tokens["colors.c-complement"]!.value).toEqual({ kind: "literal", value: { kind: "color", value: "#d97706" } });
    expect(Object.keys(t.tokens).filter((p) => p.startsWith("colors.c-complement.")).length).toBe(11);
  });
  it("a brand build with a real brand: re-seeds the source, a far seed warns once under the brand's path", async () => {
    const r = await build({ ...parent, brands: { sun: { colors: { c: "oklch(0.98 0.02 100)" } } } } as never, NONE);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(r.messages.filter((m) => m.code === "value.far-seed").map((m) => m.path)).toEqual(["brands.sun.colors.c"]);
  });
  it("a retheme-shaped child re-seeds the source with ladder: '<colour>' and the members follow", async () => {
    const r = await build({ extends: parent, colors: { c: { ladder: "#34d399" } } } as never, NONE);
    expect(problems(r.messages)).toEqual([]);
    const t = Object.fromEntries((r.model?.tokens ?? []).map((x) => [x.path, x]));
    expect(hueDiff(valueOf(t, "colors.c-complement").h, colourOf("#34d399").h + 180)).toBeLessThan(1e-6);
  });
});

describe("106b (review). null removes a generator key in a child, not in a brand (Q673)", () => {
  const parent = { format: 2, colors: { c: { base: "#0d9488", ladder: true, harmony: "triadic" } } };
  it("harmony: null takes the members away; ladder: null takes the steps of the source and of every member", async () => {
    const h = await build({ extends: parent, colors: { c: { harmony: null } } } as never, NONE);
    expect(problems(h.messages)).toEqual([]);
    expect((h.model?.tokens ?? []).filter((x) => x.path.includes("triadic"))).toEqual([]);
    const l = await build({ extends: parent, colors: { c: { ladder: null } } } as never, NONE);
    expect(problems(l.messages)).toEqual([]);
    expect((l.model?.tokens ?? []).map((x) => x.path)).toEqual(["colors.c", "colors.c-triadic1", "colors.c-triadic2"]);
  });
  it("a reader of a removed member is an error", async () => {
    const r = await build({ extends: { ...parent, colors: { ...parent.colors, role: { ref: "colors.c-triadic1.500" } } }, colors: { c: { harmony: null } } } as never, NONE);
    expect(r.messages.some((m) => m.level === "error" && m.problem.includes("colors.c-triadic1.500"))).toBe(true);
  });
  it("a brand may not write null: it changes values only (Q575)", async () => {
    const r = await build({ ...parent, brands: { x: { colors: { c: { harmony: null } } } } } as never, NONE);
    expect(r.messages.filter((m) => m.level === "error").map((m) => [m.code, m.path])).toEqual([["shape.wrong-form", "brands.x.colors.c.harmony"]]);
  });
});

describe("106b (review). strict map, one note naming the cells, the carried anchor, the guard", () => {
  it("harmony in a mode entry says it belongs on the token, not the palette text", async () => {
    const { r } = await make({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "#0d9488", harmony: "complement", modes: { theme: { dark: { base: "#14b8a6", harmony: "triadic" } } } } } });
    const e = r.messages.find((m) => m.path === "colors.c.modes.theme.dark.harmony")!;
    expect(e.fix).toContain("a mode entry has none of its own");
    expect(e.fix).not.toContain("palette");
  });
  it("Q671: a derived colour is mapped strictly; a literal keeps the half-8-bit-level tolerance", async () => {
    const { tokens } = await make({ colors: { c: { base: "oklch(62% 0.16 255)", ladder: true, harmony: "complement" } } });
    const c = valueOf(tokens, "colors.c-complement.200");
    expect(c.c).toBeCloseTo(mappedChroma(c.l, c.c, c.h), 8);
  });
  it("Q672: a member the map lowers only in a mode cell is one note naming the cell", async () => {
    const { r } = await make({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "oklch(60% 0.05 100)", harmony: "complement", modes: { theme: { dark: "oklch(62% 0.16 255)" } } } } });
    const notes = r.messages.filter((m) => m.code === "value.mapped-srgb");
    expect(notes).toHaveLength(1);
    expect(notes[0]!.path).toBe("colors.c-complement");
    expect(notes[0]!.problem).toBe("chroma lowered to fit sRGB in colors.c.modes.theme.dark: 0.16 → 0.1308: the member is duller than its source there");
  });
  it("Q672: lowered in the base and in a cell: one note, the base first and the cell after", async () => {
    const { r } = await make({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "oklch(62% 0.16 255)", harmony: "complement", modes: { theme: { dark: "oklch(62% 0.16 255)" } } } } });
    const notes = r.messages.filter((m) => m.code === "value.mapped-srgb");
    expect(notes).toHaveLength(1);
    expect(notes[0]!.problem).toBe("chroma lowered 0.16 → 0.1308 to fit sRGB: the member is duller than its source; also in colors.c.modes.theme.dark: 0.16 → 0.1308");
  });
  it("F4: a plain pin on the nearest label moves the source's anchor, and the member keeps that anchor (TRACE P3)", async () => {
    const { r, tokens } = await make({ colors: { c: { base: "#0d9488", ladder: { at: { 500: "#123456" } }, harmony: "complement" } } });
    expect(problems(r.messages)).toEqual([]);
    expect(tokens["colors.c.600"]!.value, "the source's anchor, the nearest unpinned label").toEqual({ kind: "ref", path: "colors.c" });
    expect(tokens["colors.c-complement.600"]!.value).toEqual({ kind: "ref", path: "colors.c-complement" });
    expect(tokens["colors.c-complement.500"]!.value.kind).toBe("derive");
  });
  it("a generator that makes a token writing its own key is an error, not a loop", () => {
    const colorsLoop = {
      ...SUBSYSTEMS.find((x) => x.key === "colors")!,
      generators: {
        ...SUBSYSTEMS.find((x) => x.key === "colors")!.generators,
        table: {
          for: "ladder",
          curveOf: () => "table",
          expand: (_d: unknown, seed: string, _c: unknown, from: { token: Token }): Token[] => [{ ...from.token, path: `${seed}.x`, overrides: [], generators: [{ key: "ladder", data: true, source: seed }] }],
        },
      },
    };
    const subs = SUBSYSTEMS.map((x) => (x.key === "colors" ? colorsLoop : x));
    const raw = { format: 2, colors: { c: { base: "#0d9488", ladder: true } } } as never;
    const { context } = buildContext(raw);
    const units = unitDefaults(subs);
    const walked = buildTokens(raw, context, { grammar: RawTheme, units });
    const ran = runTokens(subs, raw as Record<string, unknown>, { grammar: RawTheme, context, units }, walked.tokens, walked.messages);
    expect(ran.messages.filter((m) => m.code === "build.generator-invalid").map((m) => m.path)).toEqual(["colors.c.x"]);
    expect(ran.value.map((t) => t.path)).toEqual(["colors.c", "colors.c.x"]);
  });
});

describe("106b (review). the examples page: colors/07-harmony.ts", () => {
  // transcribed from scratch/subsystem-examples/colors/07-harmony.ts (ref() is { ref } in data)
  const example = {
    colors: {
      brand: { ladder: "#0d9488", harmony: "complement" },
      accent: { ladder: "#7c3aed", harmony: "analogous" },
      sun: { ladder: "#f59e0b", harmony: { triadic: ["mint", "coral"] } },
      highlight: { ref: "colors.brand-complement.400" },
      success: { palette: "sun-mint", base: 600, subtle: 100 },
    },
  };
  it("builds clean, and the comments' members exist with their own ladders and hues", async () => {
    const { r, tokens } = await make(example);
    expect(r.messages.filter((m) => m.level === "error" || m.level === "warning")).toEqual([]);
    const steps = (p: string) => Object.keys(tokens).filter((x) => x.startsWith(`${p}.`)).length;
    for (const [p, src, deg] of [["colors.brand-complement", "#0d9488", 180], ["colors.accent-analogous1", "#7c3aed", -30], ["colors.accent-analogous2", "#7c3aed", 30], ["colors.sun-mint", "#f59e0b", 120], ["colors.sun-coral", "#f59e0b", 240]] as const) {
      expect(steps(p), p).toBe(11);
      expect(hueDiff(valueOf(tokens, p).h, colourOf(src).h + deg), p).toBeLessThan(1e-6);
    }
    expect(tokens["colors.highlight"]!.value).toEqual({ kind: "ref", path: "colors.brand-complement.400" });
    expect(Object.keys(tokens).filter((p) => /^colors\.(brand|accent|sun)-[a-z0-9]+$/.test(p))).toEqual(["colors.brand-complement", "colors.accent-analogous1", "colors.accent-analogous2", "colors.sun-mint", "colors.sun-coral"]);
  });
});
