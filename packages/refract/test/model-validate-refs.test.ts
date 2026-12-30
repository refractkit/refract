import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { CODES } from "../src/core/messages/codes";
import type { Message } from "../src/core/messages/index";
import { generatedNames } from "../src/core/model/generated";
import { referencesOf } from "../src/core/model/refs";
import { tokenSlotsOf } from "../src/core/model/tokens";
import { formatPath } from "../src/core/schema/index";
import { resolveExtends } from "../src/core/model/merge";
import { buildRegistry } from "../src/core/model/registry";
import { buildTokens } from "../src/core/model/tokens";
import type { Token } from "../src/core/model/types";
import { near, validateReferences } from "../src/core/model/validate-refs";
import { RawTheme, RawThemeJson } from "../src/subsystems/index";

// The reference examples import their helpers from the package's published name: here that is this package's source.
vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const grammarOf = (json: boolean) => (json ? RawThemeJson : RawTheme);

/** Builds the registry and the tokens (both must be free of errors, so what is reported is this pass's) and validates the references. */
function check(theme: R, o: { json?: boolean; upstream?: "ignore" } = {}): Message[] {
  const grammar = grammarOf(o.json === true);
  const raw = { format: 2, ...theme } as never;
  const reg = buildRegistry(raw, { grammar });
  const tk = buildTokens(raw, reg.context, { grammar, units: {} });
  if (o.upstream !== "ignore") {
    expect(reg.messages.filter((m) => m.level === "error"), "the registry builds clean").toEqual([]);
    expect(tk.messages.filter((m) => m.level === "error"), "the tokens build clean").toEqual([]);
  }
  return validateReferences(raw, { context: reg.context, tokens: tk.tokens }, { grammar });
}
const sample = (extra: R = {}): R => ({
  colors: { neutral: { ladder: "#64748b" }, ink: "#111111", ...(extra["colors"] ?? {}) },
  layout: { spacing: { base: 4, lg: 24, xlg: 32 }, ...(extra["layout"] ?? {}) },
  ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== "colors" && k !== "layout")),
});
const readColor = (target: string, extra: R = {}) => sample({ ...extra, colors: { fg: { ref: target }, ...(extra["colors"] ?? {}) } });
const summary = (ms: Message[]) => ms.map((m) => `${m.code} ${m.path}`);

describe("every reference in a message names its source, with did-you-mean (acceptance 1)", () => {
  it("every code this pass emits is registered", () => {
    for (const c of ["ref.unknown-token", "ref.relative", "ref.group", "ref.unknown-mixin", "ref.unknown-state", "ref.local-unset", "value.kind-mismatch"]) expect(CODES).toHaveProperty(c);
  });
  it("a theme whose references all resolve has no message", () => {
    expect(check(readColor("colors.neutral.900"))).toEqual([]);
  });
  it("rule 1: complete a prefix (colors.neutral.90 -> .900), one candidate", () => {
    const m = check(readColor("colors.neutral.90"));
    expect(summary(m)).toEqual(["ref.unknown-token colors.fg.ref"]);
    expect(m[0]!.problem).toBe('unknown token "colors.neutral.90"');
    expect(m[0]!.fix).toBe('did you mean "colors.neutral.900"?');
  });
  it("rule 1: every candidate is listed, never cut short", () => {
    const m = check(readColor("colors.neutral.9"));
    expect(m[0]!.fix).toBe('did you mean one of "colors.neutral.900", "colors.neutral.950"?');
  });
  it("rule 2: correct a subsystem name (color. -> colors.)", () => {
    const m = check(readColor("color.neutral.900"));
    expect(m[0]!.code).toBe("ref.unknown-token");
    expect(m[0]!.fix).toBe('did you mean "colors.neutral.900"?');
  });
  it("rule 2 then rule 1: the corrected path is completed", () => {
    expect(check(readColor("color.neutral.90"))[0]!.fix).toBe('did you mean "colors.neutral.900"?');
  });
  it("rule 3: the parent's children that end in the same last two characters, all of them", () => {
    const l = check(readColor("layout.spacing.2lg"));
    expect(l[0]!.fix).toBe('did you mean one of "layout.spacing.lg", "layout.spacing.xlg"?');
  });
  it("rule 3: else the parent", () => {
    const m = check(readColor("layout.spacing.zzz"));
    expect(m[0]!.fix).toBe('did you mean "layout.spacing"?');
  });
  it("rule 4: a step of a token with no generator names the generator key to add", () => {
    const m = check(readColor("colors.ink.500"));
    expect(m[0]!.code).toBe("ref.unknown-token");
    expect(m[0]!.fix).toBe('"colors.ink" has no generator, so it makes no step "500": write it as ink: { base: "#111111", ladder: true }');
    // a token that has children of its own and is not asked for a number is not a step guess: the parent
    expect(check(readColor("layout.spacing.md"))[0]!.fix).toBe('did you mean "layout.spacing"?');
    // a numeric step is, whatever else the token holds
    expect(check(readColor("layout.spacing.500"))[0]!.fix).toContain("write it as spacing: { base: 4, scale: 1.25 }");
  });
  it("a reference to a group with no value of its own lists its children", () => {
    const m = check(sample({ borders: { radius: { none: 0, sm: 4, md: 8 } }, colors: { edge: { ref: "borders.radius" } } }));
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ code: "ref.group", path: "colors.edge.ref" });
    expect(m[0]!.problem).toBe('"borders.radius" has no value of its own, only children "none", "sm", "md"');
    expect(m[0]!.fix).toContain("borders.radius.none");
  });
  it("a relative path is rejected and points at refract migrate", () => {
    const m = check(readColor("900"));
    expect(summary(m)).toEqual(["ref.relative colors.fg.ref"]);
    expect(m[0]!.problem).toBe('"900" is a relative path');
    expect(m[0]!.fix).toContain("refract migrate");
  });
  it("JSON alias strings are references too: unknown, relative and resolving", () => {
    const json = { colors: { neutral: { ladder: "#64748b" }, a: "{colors.neutral.90}", b: "{900}", c: "{colors.neutral.900}" } };
    const m = check(json, { json: true });
    expect(summary(m)).toEqual(["ref.unknown-token colors.a", "ref.relative colors.b"]);
    expect(m[0]!.fix).toBe('did you mean "colors.neutral.900"?');
  });
  it("a mixin that does not exist suggests the nearest, and lists what the group holds", () => {
    const theme = sample({ colors: { mixins: { solid: { css: { color: "red" } }, outline: { css: { color: "blue" } } } }, components: { button: { use: ["colors.mixins.solif"], css: { color: "red" } } } });
    const m = check(theme);
    expect(summary(m)).toEqual(["ref.unknown-mixin components.button.use[0]"]);
    expect(m[0]!.fix).toBe('did you mean "colors.mixins.solid"?');
    const none = check(sample({ colors: { mixins: { solid: { css: { color: "red" } } } }, components: { button: { use: ["colors.mixins.zzzz"], css: { color: "red" } } } }));
    expect(none[0]!.fix).toBe('colors.mixins holds "solid"');
  });
  it("a state a condition names that nothing declares lists every state; an alias or a preset's alias resolves", () => {
    const part = (state: string) => sample({ states: { busy: [{ aria: "busy" }] }, components: { button: { css: { color: "red" }, when: [{ if: { state }, css: { color: "blue" } }] } } });
    expect(check(part("hover"))).toEqual([]);
    expect(check(part("busy"))).toEqual([]);
    const m = check(part("hovr"));
    expect(summary(m)).toEqual(["ref.unknown-state components.button.when[0].if.state"]);
    expect(m[0]!.fix).toContain('did you mean "hover"?');
    expect(m[0]!.fix).toContain('"busy"');
  });
});

describe("a generator's step names resolve before the generators are expanded (acceptance 2)", () => {
  const token = (extra: Partial<Token> = {}): Token => ({ path: "colors.accent", kind: "color", value: { kind: "literal", value: { kind: "color", value: "#000" } }, overrides: [], rawPath: "colors.accent", ...extra });
  const slotOf = (domain: string, key: string, value: unknown = "x") => tokenSlotsOf({ [domain]: { [key]: value } }, RawTheme)[0]!.slot;
  const ladder = (data: unknown, t: Partial<Token> = {}) => generatedNames(token(t), { key: "ladder", data, source: "x" }, slotOf("colors", "accent"));
  const scaled = (data: unknown) => generatedNames(token({ path: "layout.spacing", kind: "length" }), { key: "scale", data, source: "x" }, slotOf("layout", "spacing"));
  const steps = (r: { paths: string[] }) => r.paths.map((p) => p.slice(p.lastIndexOf(".") + 1));
  it("a ladder makes the default eleven, or the written labels plus the at labels", () => {
    expect(steps(ladder(true))).toEqual(["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"]);
    expect(ladder(true).paths[0]).toBe("colors.accent.50");
    expect(ladder("#0af").paths).toHaveLength(11);
    expect(steps(ladder({ labels: [100, 500], at: { 750: "#123456" } }))).toEqual(["100", "500", "750"]);
    expect(ladder({ anchor: 500 }).paths).toHaveLength(11);
  });
  it("a scale makes its step keys: the default six, the written steps, the factor keys", () => {
    expect(steps(scaled(1.25))).toEqual(["xs", "sm", "md", "lg", "xl", "2xl"]);
    expect(steps(scaled("major-third"))).toEqual(["xs", "sm", "md", "lg", "xl", "2xl"]);
    expect(steps(scaled({ ratio: 1.2, steps: ["a", "b"], anchor: "a" }))).toEqual(["a", "b"]);
    expect(steps(scaled({ ratio: 1.2 }))).toEqual(["xs", "sm", "md", "lg", "xl", "2xl"]);
    expect(steps(scaled({ curve: "multiples", factors: { sm: 1, lg: 2 } }))).toEqual(["sm", "lg"]);
    expect(steps(scaled({ sm: 1, md: 2 }))).toEqual(["sm", "md"]);
  });
  it("a linear ladder with no labels is the one case the data does not say: that token's names may exist", () => {
    expect(ladder({ curve: "linear" })).toEqual({ paths: [], open: ["colors.accent"] });
    expect(ladder({ curve: "linear", labels: [100, 900] }).paths).toEqual(["colors.accent.100", "colors.accent.900"]);
  });
  it("a harmony makes <source>-<member> palettes with the source's ladder steps (colors/07)", () => {
    const h = (data: unknown, ladderData: unknown = true) =>
      generatedNames(token({ generators: [{ key: "ladder", data: ladderData, source: "x" }] }), { key: "harmony", data, source: "x" }, slotOf("colors", "accent"));
    expect(h("complement").paths).toContain("colors.accent-complement");
    expect(h("complement").paths).toContain("colors.accent-complement.500");
    expect(h("analogous").paths.filter((p) => !p.includes(".5"))).toEqual(expect.arrayContaining(["colors.accent-analogous1", "colors.accent-analogous2"]));
    expect(h({ triadic: ["mint", "coral"] }).paths).toContain("colors.accent-coral.950");
    expect(h("complement", { labels: [100] }).paths).toEqual(["colors.accent-complement", "colors.accent-complement.100"]);
    expect(h("complement", { curve: "linear" }).open).toEqual(["colors.accent-complement"]);
  });
  it("a generator key whose node makes no children (`fluid`, a plain setting) makes no names", () => {
    expect(generatedNames(token(), { key: "fluid", data: {}, source: "x" }, slotOf("colors", "accent"))).toEqual({ paths: [] });
  });
  it("colors.accent.500 resolves when accent has a ladder, and gets the ladder suggestion when it does not", () => {
    expect(check(readColor("colors.accent.500", { colors: { accent: { ladder: "#0af" } } }))).toEqual([]);
    const m = check(readColor("colors.accent.500", { colors: { accent: "#0af" } }));
    expect(m[0]!.code).toBe("ref.unknown-token");
    expect(m[0]!.fix).toBe('"colors.accent" has no generator, so it makes no step "500": write it as accent: { base: "#0af", ladder: true }');
  });
  it("a step the ladder's labels leave out does not resolve", () => {
    const labels = { colors: { accent: { base: "#0af", ladder: { labels: [100, 500] } } } };
    expect(check(readColor("colors.accent.500", labels))).toEqual([]);
    expect(check(readColor("colors.accent.600", labels))[0]!.code).toBe("ref.unknown-token");
  });
  it("a step only a mode entry's ladder makes is not the base's: the error names the mode and what the base makes (Q597)", () => {
    const moded = { colors: { accent: { base: "#0af", ladder: { labels: [100, 500] }, modes: { theme: { dark: { ladder: { labels: [100, 500, 750] } } } } } } };
    expect(check(readColor("colors.accent.500", moded))).toEqual([]);
    const m = check(readColor("colors.accent.750", moded));
    expect(summary(m)).toEqual(["ref.unknown-token colors.fg.ref"]);
    expect(m[0]!.problem).toBe('"colors.accent.750" is made only by the generator of mode theme=dark, not by the base');
    expect(m[0]!.fix).toContain('the base makes "100", "500"');
  });
  it("a step only a brand's ladder makes is not the base's either", () => {
    const branded = { colors: { accent: { base: "#0af", ladder: { labels: [100] } } }, brands: { ocean: { colors: { accent: { ladder: { labels: [100, 750] } } } } } };
    const m = check(readColor("colors.accent.750", branded));
    expect(m[0]!.problem).toBe('"colors.accent.750" is made only by the generator of brand ocean, not by the base');
  });
  it("a scale's steps resolve; a step the scale lacks gets did-you-mean", () => {
    const scaled = { layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } } };
    const ok = check(sample({ ...scaled, colors: { edge: { ref: "layout.spacing.md" } } }));
    expect(ok.map((x) => x.code)).toEqual(["value.kind-mismatch"]); // md exists (no unknown-token); the colour token reading a length is the kind check
    const m = check(sample({ ...scaled, colors: { edge: { ref: "layout.spacing.lg" } } }));
    expect(m.map((x) => x.code)).toEqual(["ref.unknown-token"]);
    expect(m[0]!.fix).toBe('did you mean "layout.spacing"?'); // no sibling ends like "lg": the parent
  });
  it("a name the data does not say (a linear ladder with no labels) may exist, for that token only", () => {
    const linear = { colors: { accent: { base: "#0af", ladder: { curve: "linear" } } } };
    expect(check(readColor("colors.accent.500", linear))).toEqual([]);
    expect(check(readColor("colors.ink.500", linear))[0]!.code).toBe("ref.unknown-token");
  });
  it("a harmony's members and their steps resolve, and a typo in one is an error (it no longer opens the domain)", () => {
    const harmony = { colors: { sun: { ladder: "#f59e0b", harmony: { triadic: ["mint", "coral"] } } } };
    expect(check(readColor("colors.sun-mint.400", harmony))).toEqual([]);
    const m = check(readColor("colors.sun-mnt.400", harmony));
    expect(summary(m)).toEqual(["ref.unknown-token colors.fg.ref"]);
    expect(m[0]!.fix).toContain('"colors.sun-mint.400"');
    expect(check(readColor("colors.sun-mint.401", harmony))[0]!.code).toBe("ref.unknown-token");
  });
});

describe("kinds, component variables, one message per source (acceptance 3)", () => {
  it("a colour token that reads a length token is an error naming both kinds", () => {
    const m = check(sample({ colors: { bad: { ref: "layout.spacing" } } }));
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ code: "value.kind-mismatch", path: "colors.bad.ref" });
    expect(m[0]!.problem).toBe("colors.bad is a color token and reads layout.spacing, a length token");
    expect(m[0]!.fix).toContain("color");
  });
  it("a derivation over the wrong kind is reported once; a number is a fine operand", () => {
    const m = check(sample({ colors: { bad: { ref: "layout.spacing", modifiers: [{ alpha: 0.5 }] } } }));
    expect(summary(m)).toEqual(["value.kind-mismatch colors.bad.ref"]);
    expect(check(sample({ colors: { soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } } }))).toEqual([]);
  });
  it("a wrong token read by many is told once, at the token, not at each reader", () => {
    const m = check(
      sample({
        colors: { bad: { ref: "layout.spacing" }, a: { ref: "colors.bad" }, b: { ref: "colors.bad" } },
        components: { one: { css: { color: { ref: "colors.bad" } } }, two: { css: { color: { ref: "colors.bad" } } } },
      }),
    );
    expect(summary(m)).toEqual(["value.kind-mismatch colors.bad.ref"]);
  });
  it("an unknown path inside a token read by many is told once, where it is written", () => {
    const m = check(
      sample({ colors: { bad: { ref: "colors.nope" }, a: { ref: "colors.bad" }, b: { ref: "colors.bad" } }, components: { one: { css: { color: { ref: "colors.bad" } } } } }),
    );
    expect(summary(m)).toEqual(["ref.unknown-token colors.bad.ref"]);
  });
  it("each written place of one unknown name is its own message, in document order", () => {
    const m = check(sample({ colors: { a: { ref: "colors.nope" } }, components: { one: { css: { color: { ref: "colors.nope" } } } } }));
    expect(summary(m)).toEqual(["ref.unknown-token colors.a.ref", "ref.unknown-token components.one.css.color.ref"]);
  });
  const card = (vars: R, read: string, extra: R = {}) =>
    sample({ components: { card: { parts: { root: { vars, css: { background: "white" } }, body: { css: { padding: { local: read } } } }, ...extra } } });
  it("a local read that a part of the component sets resolves", () => {
    expect(check(card({ pad: 8 }, "pad"))).toEqual([]);
  });
  it("a local read with no set names the component, the variables it does set, and the nearest", () => {
    const m = check(card({ pad: 8, gap: 4 }, "padd"));
    expect(summary(m)).toEqual(["ref.local-unset components.card.parts.body.css.padding.local"]);
    expect(m[0]!.problem).toBe('components.card reads the variable "padd", which none of its parts set');
    expect(m[0]!.fix).toBe('did you mean "pad"? components.card sets "pad", "gap"; set "padd" in a part\'s vars, or read one of those');
  });
  it("a component that sets no variable says so", () => {
    const m = check(card({}, "pad"));
    expect(m[0]!.code).toBe("ref.local-unset");
    expect(m[0]!.fix).toContain("components.card sets no variables");
  });
  it("a variable another component sets does not count", () => {
    const m = check(sample({ components: { a: { css: { padding: { local: "pad" } } }, b: { css: { color: "red" }, vars: { pad: 4 } } } }));
    expect(summary(m)).toEqual(["ref.local-unset components.a.css.padding.local"]);
  });
  const boxed = (extra: R = {}) => ({
    mixins: { box: { css: { padding: { local: "line" } } } },
    card: { use: ["components.mixins.box"], css: { color: "red" }, ...extra },
  });
  it("a used mixin's variable is checked in each component that uses it; a full-path set resolves it", () => {
    expect(check(sample({ components: boxed({ vars: { "components.mixins.box.line": 2 } }) }))).toEqual([]);
    const bad = check(sample({ components: boxed() }));
    expect(summary(bad)).toEqual(["ref.local-unset components.mixins.box.css.padding.local"]);
    expect(bad[0]!.problem).toBe('components.mixins.box reads the variable "line", which "components.card" does not set');
    expect(bad[0]!.fix).toContain('"components.mixins.box.line"');
  });
  it("a mixin nobody uses is not checked for sets, and the mixin's own vars set its read", () => {
    expect(check(sample({ components: { mixins: { box: { css: { padding: { local: "line" } } } } } }))).toEqual([]);
    expect(check(sample({ components: { mixins: { box: { css: { padding: { local: "line" } }, vars: { line: 1 } } }, card: { use: ["components.mixins.box"], css: { color: "red" } } } }))).toEqual([]);
  });
  it("variables are not pooled: one component's set does not serve another that uses the mixin", () => {
    const m = check(sample({ components: { ...boxed({ vars: { "components.mixins.box.line": 2 } }), other: { use: ["components.mixins.box"], css: { color: "red" } } } }));
    expect(m[0]!.problem).toBe('components.mixins.box reads the variable "line", which "components.other" does not set');
  });
  it("a full-path set names the mixin and the variable: unknown ones get did-you-mean", () => {
    const m = check(sample({ components: boxed({ vars: { "components.mixins.bx.line": 2, "components.mixins.box.lin": 1 } }) }));
    expect(m.map((x) => [x.code, x.fix])).toEqual(
      expect.arrayContaining([
        ["ref.unknown-mixin", 'did you mean "components.mixins.box.line"?'],
        ["ref.unknown-variable", 'did you mean "components.mixins.box.line"?'],
      ]),
    );
  });
  it("a local read outside any component is an error", () => {
    const m = check(sample({ globals: { elements: { a: { css: { padding: { local: "x" } } } } } }), { upstream: "ignore" });
    expect(m.some((x) => x.code === "ref.local-unset" && x.problem.includes("outside a component"))).toBe(true);
  });
  it("messages come in the document order of the raw theme", () => {
    const m = check(sample({ components: { a: { css: { padding: { local: "x" } } } }, colors: { z: { ref: "colors.nope" }, bad: { ref: "layout.spacing" } } }));
    expect(summary(m)).toEqual(["ref.unknown-token colors.z.ref", "value.kind-mismatch colors.bad.ref", "ref.local-unset components.a.css.padding.local"]);
  });
  it("names of breakpoints, containers and modes are the registry's, not repeated here", () => {
    const theme = sample({ components: { a: { css: { color: "red" }, at: { nope: { css: { color: "blue" } } } } } });
    const grammar = RawTheme;
    const raw = { format: 2, ...theme } as never;
    const reg = buildRegistry(raw, { grammar });
    expect(reg.messages.some((x) => x.code === "build.breakpoint-unknown")).toBe(true);
    const tk = buildTokens(raw, reg.context, { grammar, units: {} });
    expect(validateReferences(raw, { context: reg.context, tokens: tk.tokens }, { grammar })).toEqual([]);
  });
  it("near(): TypeScript's bound, case-insensitive, every name within it", () => {
    expect(near("color", ["colors", "colours", "layout"])).toEqual(["colors", "colours"]);
    expect(near("Sm", ["sm", "md"])).toEqual(["sm"]); // under 3 characters: by case only
    expect(near("sm", ["md", "xs"])).toEqual([]);
    expect(near("neutrl", ["neutral", "ink"])).toEqual(["neutral"]);
    expect(near("ink", ["ink"])).toEqual([]); // exact is not a typo
  });
  it("rule 5: per segment from the deepest existing ancestor, every near name; a group says what it holds", () => {
    expect(check(readColor("colors.neutrl.900"))[0]!.fix).toBe('did you mean "colors.neutral.900"?');
    expect(check(readColor("colour.neutral.900"))[0]!.fix).toBe('did you mean "colors.neutral.900"?');
    const g = check(sample({ borders: { radius: { none: 0, sm: 4, md: 8 } }, colors: { edge: { ref: "borders.radiu" } } }));
    expect(g[0]!.code).toBe("ref.unknown-token");
    expect(g[0]!.fix).toBe('borders.radius holds "none", "sm", "md"');
  });
  it("the parent is offered only when it is a token; a group says what it holds; nothing near names a token the theme has", () => {
    expect(check(readColor("layout.spacing.zzz"))[0]!.fix).toBe('did you mean "layout.spacing"?');
    expect(check(sample({ borders: { radius: { none: 0, sm: 4 } }, colors: { edge: { ref: "borders.radius.zzz" } } }))[0]!.fix).toBe('borders.radius holds "none", "sm"');
    expect(check(readColor("qqqqqq.wwwwww"))[0]!.fix).toMatch(/^write the path of a token this theme has \(/);
  });
  it("rule 4 reaches a nested token: the slot is found by the domain and the first key", () => {
    const m = check(readColor("colors.brand.hover.500", { colors: { brand: { base: "#111111", hover: "#222222" } } }));
    expect(m[0]!.fix).toBe('"colors.brand.hover" has no generator, so it makes no step "500": write it as hover: { base: "#222222", ladder: true }');
  });
  it("an exclude path in full is checked like any other path", () => {
    const m = check(sample({ utilities: { colors: { exclude: ["colors.nope"] } } }));
    expect(summary(m)).toEqual(["ref.unknown-token utilities.colors.exclude[0]"]);
  });
  it("a palette that does not exist, and a step the palette lacks, are told at the token that writes them", () => {
    const roles = { colors: { sun: { ladder: "#f59e0b" }, good: { palette: "sun", base: 600 }, a: { palette: "sunn", base: 600 }, b: { palette: "sun", base: 650 } } };
    const m = check(sample(roles));
    expect(summary(m)).toEqual(["ref.unknown-token colors.a.palette", "ref.unknown-token colors.b"]);
    expect(m[0]!.problem).toBe('"colors.a" names the palette "sunn", and colors has no palette of that name');
    expect(m[0]!.fix).toMatch(/^did you mean "sun"\? the palettes there are: /);
    expect(m[1]!.problem).toBe('unknown token "colors.sun.650"');
  });
  it("a reference inside a structured value is found once", () => {
    const m = check(sample({ effects: { shadow: { md: [{ offsetY: 2, blur: 4, color: { ref: "colors.nope" } }] } } }));
    expect(m.filter((x) => x.code === "ref.unknown-token")).toHaveLength(1);
  });
  it("a brand's write of a token is kind-checked against the theme's token", () => {
    const m = check(sample({ brands: { ocean: { colors: { ink: { ref: "layout.spacing" } } } } }));
    expect(summary(m)).toEqual(["value.kind-mismatch brands.ocean.colors.ink.ref"]);
    expect(check(sample({ brands: { ocean: { colors: { ink: { ref: "colors.neutral.500" } } } } }))).toEqual([]);
  });
  it("a state name unknown in a condition lists the aliases and near names first; a declaring key is not read twice", () => {
    const theme = sample({ states: { busy: [{ aria: "busy" }] }, components: { b: { css: { color: "red" }, when: [{ if: { state: "busyy" }, css: { color: "blue" } }] } } });
    const m = check(theme);
    expect(m[0]!.fix?.startsWith('did you mean "busy"? this theme\'s aliases: "busy"; core states: "first"')).toBe(true);
    expect(m.filter((x) => x.code === "ref.unknown-state")).toHaveLength(1);
  });
  it("a relative path offers the full paths that end in it, and mentions refract migrate only for 0.1", () => {
    const m = check(readColor("lg"));
    expect(m[0]!.fix).toBe('write the full path ("layout.spacing.lg"); converting a 0.1 theme: `refract migrate` rewrites its relative references');
  });
  it("a utility family's own names (ink) are the family's to resolve; a full path there is checked", () => {
    expect(check(sample({ utilities: { colors: { include: { tokens: ["ink", "neutral"] } } } }))).toEqual([]);
    const m = check(sample({ utilities: { colors: { include: { tokens: ["colors.pink"] } } } }));
    expect(summary(m)).toEqual(["ref.unknown-token utilities.colors.include.tokens[0]"]);
    expect(m[0]!.fix).toBe('did you mean "colors.ink"?');
  });
});

// ---- the reference examples: every file that builds clean through the registry and the tokens validates with no message

const EXAMPLES = process.env["REFRACT_EXAMPLES_DIR"] ?? fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url));
const folders = existsSync(EXAMPLES) ? readdirSync(EXAMPLES, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== "check" && d.name !== "node_modules").map((d) => d.name).sort() : [];
const found = folders.flatMap((d) => readdirSync(path.join(EXAMPLES, d)).filter((f) => f.endsWith(".ts") && !f.startsWith("_")).sort().map((f) => `${d}/${f}`));

/** The themes a file exports: the default, and each named export that extends a parent, with the parent merged in (a child is validated as built). */
async function themesOf(file: string): Promise<[string, R][]> {
  const mod = (await import(/* @vite-ignore */ path.join(EXAMPLES, file))) as R;
  const out: [string, R][] = [];
  for (const [name, v] of Object.entries(mod)) {
    if (name !== "default" && !(v && typeof v === "object" && "extends" in v)) continue;
    out.push([name, v && typeof v === "object" && "extends" in v ? (await resolveExtends(v, { grammar: RawTheme, load: () => ({}) })).theme : (v as R)]);
  }
  return out;
}

describe.skipIf(!existsSync(EXAMPLES))("the reference examples validate with no message (acceptance 4)", () => {
  it("finds the example folders", () => {
    expect(folders.length).toBeGreaterThanOrEqual(15);
    expect(found.length).toBeGreaterThan(200);
  });
  let mutated = 0;
  for (const file of found) {
    it(file, async () => {
      const themes = await themesOf(file);
      expect(themes.length, `${file} exports a theme`).toBeGreaterThan(0);
      for (const [name, raw] of themes) {
        // `check` asserts the registry and the tokens build with no error: a file that did not would fail here, not pass vacuously
        const out = check(raw);
        expect(out, `${file} [${name}]: ${JSON.stringify(out)}`).toEqual([]);
        // the same theme with one reference corrupted gives exactly that one error, at that place: the loop can fail
        const ref = referencesOf(raw, RawTheme).find((r) => r.kind === "token" && !r.scoped && !r.key);
        if (ref === undefined) continue;
        const copy = structuredClone(raw);
        let node: any = copy; // eslint-disable-line @typescript-eslint/no-explicit-any
        for (const seg of ref.path.slice(0, -1)) node = node[seg];
        const last = ref.path[ref.path.length - 1]!;
        node[last] = `${String(node[last])}zzqq`;
        const bad = check(copy);
        const at = formatPath(ref.path);
        expect(bad.filter((m) => m.code === "ref.unknown-token").map((m) => m.path), `${file} [${name}] corrupted at ${at}: ${JSON.stringify(bad)}`).toEqual([at]);
        mutated++;
      }
    });
  }
  it("the corruption ran on most of the files (the loop is not vacuous)", () => {
    expect(mutated).toBeGreaterThan(100);
  });

  // An example whose comment shows a reference error on purpose: the comment is quoted (`says`, checked to be in the file), and the error is made from the example.
  it("borders/02: a reference to `borders.radius` itself is an error that lists its children", async () => {
    const file = "borders/02-border-tokens.ts";
    const says = "ref to `borders.radius` itself is an error that lists them";
    expect(readFileSync(path.join(EXAMPLES, file), "utf8").includes(says), `${file} says: ${says}`).toBe(true);
    const raw = structuredClone((await import(/* @vite-ignore */ path.join(EXAMPLES, file))).default) as R;
    raw["components"] = { pill: { css: { borderRadius: { ref: "borders.radius" } } } };
    const m = check(raw);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ code: "ref.group", path: "components.pill.css.borderRadius.ref" });
    expect(m[0]!.problem).toBe('"borders.radius" has no value of its own, only children "none", "sm", "md", "lg", "full", "circle"');
  });
  it("components/09: a local read that no part sets errors, naming the variables the component does set", async () => {
    const file = "components/09-vars-and-sets.ts";
    const says = "the build checks that one is set";
    expect(readFileSync(path.join(EXAMPLES, file), "utf8").includes(says), `${file} says: ${says}`).toBe(true);
    const raw = structuredClone((await import(/* @vite-ignore */ path.join(EXAMPLES, file))).default) as R;
    raw["components"]["card"]["parts"]["body"]["css"]["padding"] = { local: "padding" };
    const m = check(raw);
    expect(summary(m)).toEqual(["ref.local-unset components.card.parts.body.css.padding.local"]);
    expect(m[0]!.fix).toContain('components.card sets "pad"');
  });
  it("colors/05: a step of a palette that has no ladder names the generator to add", async () => {
    const raw = structuredClone((await import(/* @vite-ignore */ path.join(EXAMPLES, "colors/05-functions.ts"))).default) as R;
    raw["colors"]["flat"] = "#123456";
    raw["colors"]["tint"] = { ref: "colors.flat.500" };
    const m = check(raw);
    expect(summary(m)).toEqual(["ref.unknown-token colors.tint.ref"]);
    expect(m[0]!.fix).toContain('write it as flat: { base: "#123456", ladder: true }');
  });
});
