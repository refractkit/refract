// M2.6.T1 (spec 218): fluid scales in core. A step holds its small end as its value and the large end and the range beside it, in every mode, brand and width.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import type { Token } from "../src/core/model/types";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const BPS = { sm: 320, md: 768, xl: 1120 };
const make = async (theme: R, ok = true) => {
  const r = await build({ format: 2, breakpoints: BPS, ...theme } as never, NONE);
  const tokens: Record<string, Token> = Object.fromEntries((r.model?.tokens ?? []).map((t) => [t.path, t]));
  if (ok && !r.model) throw new Error(r.messages.map((m) => `${m.code} ${m.path}: ${m.problem} → ${m.fix}`).join("\n"));
  return { tokens, messages: r.messages, lines: r.messages.map((m) => `${m.level} ${m.code} ${m.path}`), errors: r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}: ${m.problem}`) };
};
/** `16..20 @320-1120`, `16` for a plain length, with `container` where it follows one. */
const show = (c: unknown): string | undefined => {
  const v = c as { value: number; fluid?: { max: number; from: number; to: number; follow?: string } } | undefined;
  return v && (v.fluid ? `${v.value}..${v.fluid.max} @${v.fluid.from}-${v.fluid.to}${v.fluid.follow ? ` ${v.fluid.follow}` : ""}` : `${v.value}`);
};
const spacing = (fluid: unknown, more: R = {}, top: R = {}, ok = true) => make({ layout: { spacing: { base: 4, scale: { sm: 2, md: 4, xl: 12 }, ...(fluid !== undefined && { fluid }), ...more } }, ...top }, ok);
/** The value in a combination of modes, the others at their defaults. */
const at = (t: Token | undefined, mode: R) => show(t?.cells?.find((c) => Object.entries(c.modes).every(([m, v]) => v === (mode[m] ?? "default")))?.computed);

describe("the ends", () => {
  it("a modular scale: each end is its own scale, rounded", async () => {
    const { tokens, lines } = await make({ typography: { fontSize: { base: 16, scale: "major-third", fluid: { to: "xl", base: 20, ratio: "perfect-fourth" } } } });
    expect(["xs", "sm", "md", "lg", "xl", "2xl"].map((s) => show(tokens[`typography.fontSize.${s}`]!.computed))).toEqual(["10..11", "13..15", "16..20", "20..27", "25..36", "31..47"].map((x) => `${x} @320-1120`));
    expect(show(tokens["typography.fontSize"]!.computed)).toBe("16");
    expect(lines).toContain("note value.fluid-range typography.fontSize.fluid");
  });
  it("a large end left out is the small one's, and a step with equal ends is plain", async () => {
    const t = (await make({ typography: { fontSize: { base: 16, scale: "major-third", fluid: { from: "sm", to: "xl", ratio: 1.5 } } } })).tokens;
    expect(show(t["typography.fontSize.md"]!.computed)).toBe("16");
    expect(show(t["typography.fontSize.lg"]!.computed)).toBe("20..24 @320-1120");
  });
  it("widths in px and rem, and a pinned step", async () => {
    const { tokens, lines } = await make({ typography: { fontSize: { base: 16, scale: { ratio: 1.25, at: { lg: 22 } }, fluid: { from: 400, to: "60rem", base: 20 } } } });
    expect(show(tokens["typography.fontSize.md"]!.computed)).toBe("16..20 @400-960");
    expect(show(tokens["typography.fontSize.lg"]!.computed)).toBe("22");
    expect(lines.filter((l) => l.includes("fluid"))).toEqual([]);
  });
  it("a size that reads a step is fluid, and so is one worked out from it", async () => {
    const t = (await spacing({ base: 5 }, { role: { ref: "layout.spacing.md" }, double: { ref: "layout.spacing.md", modifiers: [{ multiply: 2 }, { add: "1px" }] } })).tokens;
    expect(show(t["layout.spacing.role"]!.computed)).toBe("16..20 @320-1120");
    expect(show(t["layout.spacing.double"]!.computed)).toBe("33..41 @320-1120");
  });
  it("a scale that grows from a fluid step", async () => {
    const t = (await spacing({ base: 5 }, {}, { borders: { radius: { base: { ref: "layout.spacing.sm" }, scale: { md: 1, lg: 2 } } } })).tokens;
    expect(show(t["borders.radius.lg"]!.computed)).toBe("16..20 @320-1120");
  });
});

describe("modes, brands and widths", () => {
  const DENSITY = {};
  it("a mode entry merges field by field, and null removes it", async () => {
    const entry = async (e: R) => at((await spacing({ from: 400, to: 800, base: 5 }, { modes: { density: { compact: e } } }, DENSITY)).tokens["layout.spacing.md"], { density: "compact" });
    expect(await entry({ base: 3, fluid: { base: 4 } })).toBe("12..16 @400-800");
    expect(await entry({ base: 3 })).toBe("12..20 @400-800");
    expect(await entry({ fluid: { to: 1000 } })).toBe("16..20 @400-1000");
    expect(await entry({ fluid: null })).toBe("16");
  });
  it("a mode entry may be the only fluid one; null with none to remove warns", async () => {
    const t = await spacing(undefined, { modes: { density: { compact: { fluid: { from: 400, to: 800, base: 5 } } } } }, DENSITY);
    expect(t.errors).toEqual([]);
    expect(show(t.tokens["layout.spacing.md"]!.computed)).toBe("16");
    expect(at(t.tokens["layout.spacing.md"], { density: "compact" })).toBe("16..20 @400-800");
    expect((await spacing(undefined, { modes: { density: { compact: { fluid: null } } } }, DENSITY)).lines).toContain("warning merge.null-missing layout.spacing.modes.density.compact.fluid");
  });
  it("a brand changes an end, or removes it with what the theme's entries set on it", async () => {
    const t = (await spacing({ from: 400, to: 800, base: 5 }, { modes: { density: { compact: { fluid: { base: 6 } } } } }, { ...DENSITY, brands: { a: { layout: { spacing: { fluid: { base: 8 } } } }, b: { layout: { spacing: { fluid: null } } } } })).tokens["layout.spacing.md"];
    expect(at(t, { brand: "a" })).toBe("16..32 @400-800");
    expect(at(t, { density: "compact" })).toBe("16..24 @400-800");
    expect(at(t, { brand: "b" })).toBe("16");
    expect(at(t, { brand: "b", density: "compact" })).toBe("16");
  });
  it("a width entry takes the clamp's place", async () => {
    const t = (await spacing({ base: 5 }, { when: [{ if: { at: "md" }, value: 6 }] })).tokens["layout.spacing.md"]!;
    expect(t.overrides.map((o) => [o.condition.at, show(o.computed)])).toEqual([[{ min: "md" }, "24"]]);
  });
  it("a step that shrinks is noted once, a brand's only where the theme's does not", async () => {
    const { tokens, lines } = await spacing({ base: 3 }, {}, { brands: { a: { layout: { spacing: { base: 6 } } } } });
    expect(show(tokens["layout.spacing.md"]!.computed)).toBe("16..12 @320-1120");
    expect(lines.filter((l) => l.includes("fluid-shrinks"))).toEqual(["sm", "md", "xl"].map((s) => `note value.fluid-shrinks layout.spacing.${s}`));
  });
});

describe("one token between two", () => {
  it("runs from the small step's small end to the large step's large end", async () => {
    const t = (await spacing({ base: 5 }, { gap: { ref: "layout.spacing.md", fluid: { value: { ref: "layout.spacing.xl" } } }, half: { ref: "layout.spacing.md", fluid: { to: 720, value: { ref: "layout.spacing.xl" } } } })).tokens;
    expect(show(t["layout.spacing.gap"]!.computed)).toBe("16..60 @320-1120");
    expect(show(t["layout.spacing.half"]!.computed)).toBe("16..60 @320-720"); // the steps' own ends, over a range of its own
  });
  it("is the same size in a live tree, whatever its range and its steps' are", async () => {
    const of = async (live: boolean) => {
      const { tokens, errors } = await make({ typography: { fontSize: { base: 16, ...(live && { live: true }), scale: "major-third", fluid: { base: 20 }, lead: { ref: "typography.fontSize.md", fluid: { from: 500, to: 900, value: { ref: "typography.fontSize.xl" } } } } } });
      expect(errors).toEqual([]);
      return show(tokens["typography.fontSize.lead"]!.computed);
    };
    expect(await of(false)).toBe("16..31 @500-900");
    expect(await of(true)).toBe("16..31 @500-900");
  });
  it("of a live scale and one that is not live is refused: retheme would move one end only", async () => {
    const sizes = (extra: R) => ({ layout: { spacing: { base: 4, live: true, scale: { sm: 2, md: 4 }, fluid: { base: 6 } }, sizes: { base: 10, scale: { a: 2 }, fluid: { base: 14 }, ...extra, mix: { ref: "layout.sizes.a", fluid: { value: { ref: "layout.spacing.md" } } } } } });
    expect((await make(sizes({}), false)).messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem} | ${m.fix}`)).toEqual([
      "layout.sizes.mix: layout.sizes.mix runs between a size of a live scale and layout.sizes.a, which is not live: a seed set at runtime would move one end only | add live: true to the scale of layout.sizes.a, or point both ends at sizes that are not live",
    ]);
    expect((await make(sizes({ live: true }))).errors).toEqual([]);
    const own = { layout: { spacing: { base: 4, live: true, scale: { sm: 2 } }, sizes: { hero: "40px", mix: { ref: "layout.spacing.sm", fluid: { value: { ref: "layout.sizes.hero" } } } } } };
    expect((await make(own, false)).messages.filter((m) => m.level === "error").map((m) => m.fix)).toEqual(["point that end at a step of a live scale, or point both ends at sizes that are not live"]);
  });
  it("says when a range has no length, and which end was left out", async () => {
    const said = async (fluid: R) => (await make({ breakpoints: { md: 700 }, typography: { fontSize: { base: 10, scale: "major-third", fluid: { base: 12, ...fluid } } } }, false)).messages.filter((m) => m.level === "error").map((m) => `${m.problem} | ${m.fix}`);
    expect(await said({})).toEqual(["the range runs from 700px to 700px: the theme has one breakpoint | write from as a smaller width (from: 320), or declare another breakpoint"]);
    expect(await said({ to: "md" })).toEqual(["the range runs from 700px to 700px: from is not written, so it is the theme's first breakpoint | write from as a smaller width (from: 320), or declare another breakpoint"]);
    expect(await said({ from: 2000 })).toEqual(["the range runs from 2000px to 700px: to is not written, so it is the theme's last breakpoint | write to as a larger width (to: 4000), or declare another breakpoint"]);
    expect(await said({ from: 900, to: 800 })).toEqual(["from (900px) is after to (800px) | write the range from the smaller width to the larger"]);
  });
  it("says which end is no length, and how to turn round a pair that shrinks", async () => {
    const pair = async (value: string, ref = "layout.spacing.sm", extra: R = {}) => {
      const r = await build({ format: 2, breakpoints: { sm: 320, xl: 1120 }, colors: { ink: "#111111" }, layout: { spacing: { base: 4, scale: { sm: 2, xl: 12 }, odd: "clamp(1px, 2vw, 9px)", gap: { ref, fluid: { value: { ref: value } } } } }, ...extra } as never, { adapters: [] } as never);
      return r.messages.filter((m) => m.code !== "value.fluid-range" && m.code !== "value.kind-mismatch").map((m) => `${m.code}: ${m.problem} | ${m.fix}`);
    };
    expect(await pair("layout.spacing.odd")).toEqual(["value.function-kind: a fluid size runs between two lengths in px or rem, and the large end of layout.spacing.gap is a text the build does not work out | point ref and value at tokens in px or rem"]);
    expect(await pair("colors.ink")).toEqual(["value.function-kind: a fluid size runs between two lengths in px or rem, and the large end of layout.spacing.gap is a colour | point ref and value at tokens in px or rem"]);
    expect(await pair("layout.spacing.sm", "layout.spacing.xl")).toEqual(["value.fluid-shrinks: layout.spacing.gap is larger at its small end than at its large one, so it gets smaller as the window grows | swap ref and value if it should grow"]);
  });
  it("two numbers for one size say to write two tokens", async () => {
    const said = async (hero: R) => {
      const r = await build({ format: 2, breakpoints: { sm: 320, xl: 1120 }, layout: { spacing: { base: 4, scale: { sm: 2 }, hero } } } as never, { adapters: [] } as never);
      return r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem} | ${m.fix}`);
    };
    const fix = 'give both ends a token and point at them: { ref: "layout.sizes.small", fluid: { value: ref("layout.sizes.large") } }; or write the text yourself: "clamp(40px, 2rem + 2vw, 72px)"';
    expect(await said({ base: 40, fluid: { value: 72 } })).toEqual([`layout.spacing.hero.fluid: fluid makes the steps of a scale grow, and this token has none | ${fix}`]);
    expect(await said({ ref: "layout.spacing.sm", fluid: { value: 72 } })).toEqual([`layout.spacing.hero.fluid.value: expected a reference, got 72 | ${fix}`]);
  });
  it("follows its steps in a mode and a brand", async () => {
    const t = (await spacing(undefined, { gap: { ref: "layout.spacing.sm", fluid: { value: { ref: "layout.spacing.md" } } } }, { brands: { a: { layout: { spacing: { base: 5 } } } } })).tokens["layout.spacing.gap"];
    expect(show(t!.computed)).toBe("8..16 @320-1120");
    expect(show(t!.cells?.find((c) => c.modes["brand"] === "a")?.computed)).toBe("10..20 @320-1120");
  });
  it("follows a container", async () => {
    const t = (await spacing(undefined, { gap: { ref: "layout.spacing.sm", fluid: { follow: "container", from: "@card/sm", to: "@card/lg", value: { ref: "layout.spacing.md" } } } }, { containers: { card: { sizes: { sm: 280, lg: "40rem" } } } })).tokens["layout.spacing.gap"];
    expect(show(t!.computed)).toBe("8..16 @280-640 container");
  });
});

describe("live", () => {
  it("the ends read unitless tokens, and the large end has its own", async () => {
    const { tokens: t, errors } = await make({ typography: { fontSize: { base: 16, live: true, scale: "major-third", fluid: { base: 20, ratio: 1.5 } } } });
    expect(errors).toEqual([]);
    expect(t["typography.fontSize.fluid.base"]!.computed).toEqual({ kind: "number", value: 20 });
    expect(t["typography.fontSize.fluid.ratio"]!.computed).toEqual({ kind: "number", value: 1.5 });
    const lg = t["typography.fontSize.lg"]!;
    expect(show(lg.computed)).toBe("20..30 @320-1120");
    expect(lg.form?.css).toBe("expression");
    expect(JSON.stringify(lg.value)).toContain("typography.fontSize.px");
  });
  it("a large end left out has no token; a scale of factors reads px too", async () => {
    const { tokens: t, errors } = await spacing({ base: 5 }, { live: true, gap: { ref: "layout.spacing.sm", fluid: { value: { ref: "layout.spacing.xl" } } } });
    expect(errors).toEqual([]);
    expect(t["layout.spacing.fluid.ratio"]).toBeUndefined();
    expect(show(t["layout.spacing.gap"]!.computed)).toBe("8..60 @320-1120");
    expect(JSON.stringify(t["layout.spacing.gap"]!.value)).not.toContain('"layout.spacing.sm"');
  });
  it("a pair of a live scale with no unitless form is an error", async () => {
    expect((await spacing(undefined, { live: true, gap: { ref: "layout.spacing.sm", fluid: { value: { ref: "layout.spacing.xl" } } } }, {}, false)).errors[0]).toContain("build.generator-invalid layout.spacing.gap");
  });
});

describe("what is wrong", () => {
  it.each([
    ["a name that is no breakpoint", { to: "big", base: 5 }, {}, 'to is "big"'],
    ["a range backwards", { from: "xl", to: "sm", base: 5 }, {}, "from 1120px to 320px"],
    ["no breakpoint to default to", { base: 5 }, { breakpoints: undefined }, "the range has no from"],
    ["a container that is not there", { follow: "container", from: "@card/sm", to: "@card/lg", base: 5 }, {}, 'the container "card"'],
    ["a ratio over factors", { base: 5, ratio: 1.5 }, {}, "made of factors"],
  ])("%s", async (_, fluid, top, text) => {
    const { errors } = await spacing(fluid, {}, top, false);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("layout.spacing.fluid");
    expect(errors[0]).toContain(text);
  });
  it("fluid with no scale", async () => {
    expect((await make({ layout: { gutters: { base: 16, fluid: { base: 24 } } } }, false)).errors[0]).toContain("has no scale");
  });
  it("a source the build can't know", async () => {
    expect((await spacing({ base: 5 }, { base: { var: "--space" } }, {}, false)).errors[0]).toContain("a fluid size needs both its ends as numbers");
  });
  it("a font size that grows more than 2.5 times, in the theme or a brand", async () => {
    const fontSize = { base: 10, scale: { ratio: 1.2, steps: ["md", "lg"] }, fluid: { base: 20, ratio: 1.6 } };
    const { messages } = await make({ typography: { fontSize }, brands: { a: { typography: { fontSize: { fluid: { base: 26 } } } } } });
    const zoom = messages.filter((m) => m.code === "value.fluid-zoom");
    expect(zoom.map((m) => `${m.level} ${m.path}`)).toEqual(["warning typography.fontSize.md", "warning typography.fontSize.lg"]);
    expect(zoom[0]!.problem).toContain("2.6 times apart (brand a)");
  });
  it("a font size that shrinks is not warned about: zooming narrows the window, so it only grows", async () => {
    const { lines } = await make({ typography: { fontSize: { base: 48, scale: { md: 1 }, fluid: { base: 16 } } } });
    expect(lines.filter((l) => l.includes("fluid-zoom"))).toEqual([]);
    expect(lines).toContain("note value.fluid-shrinks typography.fontSize.md");
  });
});
