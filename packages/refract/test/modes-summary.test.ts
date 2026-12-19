// M1.T4.S5: the theme mode's rules from the modes records (Q435-Q441) that had no test of their own, padding in the model, and the build summary's mode fields (ADR 0003 decision 4, ADR 0011 decision 10, Q529).
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { padName } from "../src/core/names/pad";
import { partVarName } from "../src/core/names/index";
import { padNames } from "../src/core/build/hooks";
import { buildContext } from "../src/core/model/context";
import type { RawThemeInput } from "../src/index";

const NONE = { adapters: [] } as unknown as RefractConfig;
const run = (theme: object) => build({ format: 2, ...theme }, NONE);
const errs = (r: Awaited<ReturnType<typeof run>>) => r.messages.filter((m) => m.level === "error");

describe("bind features are a closed list (Q439)", () => {
  it("each of the five is accepted and stored as a descriptor", () => {
    const features: [string, string, string][] = [
      ["prefers-color-scheme", "dark", "(prefers-color-scheme: dark)"],
      ["prefers-contrast", "more", "(prefers-contrast: more)"],
      ["prefers-reduced-motion", "reduce", "(prefers-reduced-motion: reduce)"],
      ["prefers-reduced-transparency", "reduce", "(prefers-reduced-transparency: reduce)"],
      ["forced-colors", "active", "(forced-colors: active)"],
    ];
    for (const [feature, value, query] of features) {
      const { context, messages } = buildContext({ modes: { m: { values: ["a", "b"], bind: { b: query } } } } as RawThemeInput);
      expect(messages, feature).toEqual([]);
      expect((context.modes["m"] as { bind?: unknown }).bind).toEqual({ b: { feature, value } });
    }
  });
  it("a feature outside the list is an error", () => {
    const { messages } = buildContext({ modes: { m: { values: ["a", "b"], bind: { b: "(hover: none)" } } } } as RawThemeInput);
    expect(messages.map((m) => m.code)).toEqual(["build.mode-bind-query"]);
  });
});

describe("pad (ADR 0003 decision 4)", () => {
  it("pad: true on the theme mode is an error naming the key; pad: false is fine", () => {
    const bad = buildContext({ modes: { theme: { values: ["light", "dark"], pad: true } } } as RawThemeInput).messages;
    expect(bad.map((m) => [m.code, m.level, m.path])).toEqual([["build.mode-pad-theme", "error", "modes.theme.pad"]]);
    expect(buildContext({ modes: { theme: { values: ["light", "dark"], pad: false } } } as RawThemeInput).messages).toEqual([]);
  });
});

describe("tagged rules (Q436, Q438, Q439, Q440)", () => {
  it("Q436: a pair targets the mode that declares scheme, under any name, and gives its second value to the dark-scheme value", async () => {
    const r = await run({ modes: { appearance: { values: ["day", "night"], scheme: { day: "light", night: "dark" } } }, colors: { ink: ["#111111", "#eeeeee"] } });
    expect(errs(r)).toEqual([]);
    const ink = r.model!.tokens.find((t) => t.path === "colors.ink")!;
    expect(ink.overrides.map((o) => o.condition.mode)).toEqual([{ appearance: "night" }]);
  });
  it("Q438: a table value a written registry entry doesn't list is an error naming the entry, with a did-you-mean", async () => {
    const r = await run({ modes: { tone: ["calm", "loud"] }, colors: { ink: { base: "#111111", modes: { tone: { lowd: "#222222" } } } } });
    const e = errs(r);
    expect(e.map((m) => m.code)).toEqual(["build.mode-value-unknown"]);
    expect(e[0]!.problem).toContain("modes.tone");
    expect(e[0]!.fix).toContain('did you mean "loud"');
  });
  it("Q439: each feature accepts only its own values", () => {
    const sets: [string, string[], string[]][] = [
      ["prefers-color-scheme", ["light", "dark"], ["maybe"]],
      ["prefers-contrast", ["more", "less"], ["custom", "no-preference", "high"]],
      ["prefers-reduced-motion", ["reduce"], ["no-preference", "slow"]],
      ["prefers-reduced-transparency", ["reduce"], ["no-preference", "clear"]],
      ["forced-colors", ["active"], ["none", "on"]],
    ];
    for (const [feature, good, bad] of sets) {
      for (const v of good) expect(buildContext({ modes: { m: { values: ["a", "b"], bind: { b: `(${feature}: ${v})` } } } } as RawThemeInput).messages, `${feature}: ${v}`).toEqual([]);
      for (const v of bad) expect(buildContext({ modes: { m: { values: ["a", "b"], bind: { b: `(${feature}: ${v})` } } } } as RawThemeInput).messages.map((m) => m.code), `${feature}: ${v}`).toEqual(["build.mode-bind-query"]);
    }
  });
  it("Q440: an absent attribute follows the binding: the stored descriptor is what the printer turns into a :root:not(:where([data-…])) block", () => {
    const m = buildContext({ modes: { theme: ["light", "dark"] } } as RawThemeInput).context.modes["theme"] as { bind?: unknown };
    expect(m.bind).toEqual({ dark: { feature: "prefers-color-scheme", value: "dark" } });
  });
});

describe("the build summary's modes (Q529)", () => {
  const spacing = (mode: string, value: string) => ({ layout: { spacing: { base: 4, modes: { [mode]: { [value]: 2 } } } } });
  it("a mode whose own table gives a length a value is padded, why non-colour, and lists the token", async () => {
    const r = await run({ modes: { size: ["md", "sm"] }, ...spacing("size", "sm") });
    expect(r.summary!.modes["size"]).toEqual({ padded: true, why: "non-colour", nonColourTokens: ["layout.spacing"], padLines: 1 });
    expect(r.model!.context.modes["size"]).toMatchObject({ padded: true });
  });
  it("pad: false lists the tokens and is not padded; pad: true on a colour-only mode says why", async () => {
    const off = await run({ modes: { size: { values: ["md", "sm"], pad: false } }, ...spacing("size", "sm") });
    expect(off.summary!.modes["size"]).toMatchObject({ padded: false, nonColourTokens: ["layout.spacing"] });
    expect(off.summary!.modes["size"]).not.toHaveProperty("why");
    expect(off.model!.context.modes["size"]).not.toHaveProperty("padded");
    const on = await run({ modes: { tone: { values: ["calm", "loud"], pad: true } }, colors: { ink: { base: "#111111", modes: { tone: { loud: "#222222" } } } } });
    expect(on.summary!.modes["tone"]).toEqual({ padded: true, why: "pad", nonColourTokens: [], padLines: 1 });
  });
  it("a flip: false mode is listed only with pad: true, and then why is pad: true", async () => {
    const r = await run({ modes: { size: { values: ["md", "sm"], flip: false, pad: true } }, ...spacing("size", "sm") });
    expect(r.summary!.modes["size"]).toMatchObject({ padded: true, why: "pad" });
  });
  it("the theme mode is reported, never padded; a flip: false mode is not reported", async () => {
    const r = await run({ modes: { theme: ["light", "dark"], size: { values: ["md", "sm"], flip: false } }, ...spacing("size", "sm"), colors: { ink: ["#111111", "#eeeeee"] } });
    expect(r.summary!.modes["theme"]).toMatchObject({ padded: false });
    expect(r.summary!.modes).not.toHaveProperty("size");
  });
  it("padLines is n(n-1)/2 declarations (a guard on a long ladder) and an on/off mode has one", async () => {
    const r = await run({ modes: { size: ["a", "b", "c", "d"], dense: [true] }, layout: { spacing: { base: 4, modes: { size: { b: 1, c: 2, d: 3 } } }, gutters: { base: 8, modes: { dense: { true: 2 } } } } });
    expect(errs(r)).toEqual([]);
    expect(r.summary!.modes["size"]!.padLines).toBe(6);
    expect(r.summary!.modes["dense"]!.padLines).toBe(1);
  });
  it("Q794: a brand's own table giving a non-colour token a value pads the mode, in the theme and the brand context", async () => {
    const theme = { modes: { size: ["md", "sm"] }, colors: { ink: { base: "#111111", modes: { size: { sm: "#222222" } } } }, layout: { spacing: 4 }, brands: { roomy: { layout: { spacing: { modes: { size: { sm: 2 } } } } } } };
    const r = await run(theme);
    expect(errs(r)).toEqual([]);
    expect(r.summary!.modes["size"]).toMatchObject({ padded: true, why: "non-colour", nonColourTokens: ["layout.spacing"] });
    expect(r.model!.context.modes["size"]).toMatchObject({ padded: true });
    const noBrand = await run({ ...theme, brands: undefined });
    expect(noBrand.summary!.modes["size"]).toMatchObject({ padded: false });
  });
  it("no model, no summary", async () => {
    const r = await run({ modes: { m: { values: ["a", "a"] } } });
    expect(errs(r).length).toBeGreaterThan(0);
    expect(r.summary).toBeUndefined();
  });
});

describe("padName (F9)", () => {
  it("--<prefix>-_pad-<mode>-<k>, the mode kebab, an empty or absent prefix left out", () => {
    expect(padName("size", 1, { prefix: "df" })).toBe("--df-_pad-size-1");
    expect(padName("highContrast", 2, { prefix: "df" })).toBe("--df-_pad-high-contrast-2");
    expect(padName("size", 1, { prefix: "" })).toBe("--_pad-size-1");
    expect(padName("size", 1)).toBe("--_pad-size-1");
  });
  it("does not meet a generated part variable: those end in a CSS property, never a bare integer, so even a component named pad cannot print it", () => {
    expect(partVarName("pad", "size", "padding")).toBe("--_pad-size-padding");
    expect(partVarName("pad", "size", "padding", { prefix: "df" })).toBe("--_df-pad-size-padding");
    expect(padName("size", 1, { prefix: "df" })).not.toBe(partVarName("pad", "size", "1", { prefix: "df" }));
  });
  it("the uniqueness check reserves the padding names a mode could take, none for pad: false", () => {
    const modes = buildContext({ modes: { size: ["md", "sm", "lg"], dense: [true], tone: { values: ["a", "b"], pad: false } } } as RawThemeInput).context.modes;
    expect(padNames(modes, "df").map((n) => n.name)).toEqual(["--df-_pad-size-1", "--df-_pad-size-2", "--df-_pad-dense-1"]);
  });
});
