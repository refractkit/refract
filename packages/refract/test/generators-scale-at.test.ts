// M1.T7.S16 (213): `scale.at`, a pin form for scale steps (Q1174, Q1175, Q1187, Q1188). A pinned step is a literal of the token's kind: it stops following the seed and the ratio, in the cells that hold the pin.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { BuildResult } from "../src/build";
import type { RefractConfig } from "../src/config";
import type { Token } from "../src/core/model/types";
import { mergeScale, scaleForm, SCALE_PARAMS } from "../src/core/generators/scale";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const run = async (theme: R, extra: R = {}, options: R = {}): Promise<{ r: BuildResult; tokens: Record<string, Token> }> => {
  const r = await build({ format: 2, modes: { density: { values: ["roomy", "compact"], flip: false } }, ...extra, ...theme } as never, NONE, options as never);
  return { r, tokens: Object.fromEntries((r.model?.tokens ?? []).map((t) => [t.path, t])) };
};
const errs = (r: BuildResult) => r.messages.filter((m) => m.level === "error");
/** One error: its code and path, and the words its problem and fix hold. */
const only = (r: BuildResult, code: string, path: string, problem: string, fix = "") => {
  const e = errs(r);
  expect(e.map((m) => `${m.code} ${m.path}`)).toEqual([`${code} ${path}`]);
  expect(e[0]!.problem).toContain(problem);
  expect(e[0]!.fix).toContain(fix);
};
const px = (t: Token | undefined): unknown => (t?.value.kind === "literal" ? (t.value.value as { value: number }).value : t?.value.kind);
const spacing = (scale: R, rest: R = {}) => ({ layout: { spacing: { base: 4, scale, ...rest } } });
const lit = (value: number) => ({ kind: "literal", value: { kind: "length", value, unit: "px" } });
const compact = (scale: R) => ({ modes: { density: { compact: { scale } } } });

describe("scale.at: the pin", () => {
  it("pins one step as a literal; the others stay derived", async () => {
    const plain = await run(spacing({ ratio: 1.5 }));
    const { r, tokens } = await run(spacing({ ratio: 1.5, at: { lg: 20 } }));
    expect(errs(r)).toEqual([]);
    expect(tokens["layout.spacing.lg"]!.value).toEqual(lit(20));
    expect(tokens["layout.spacing.lg"]!.overrides).toEqual([]);
    for (const s of ["xs", "sm", "md", "xl", "2xl"]) expect(tokens[`layout.spacing.${s}`]!.value).toEqual(plain.tokens[`layout.spacing.${s}`]!.value);
    expect(plain.tokens["layout.spacing.lg"]!.value.kind).toBe("derive");
  });
  it("takes a length string, and a number in time and opacity kinds", async () => {
    const a = await run(spacing({ ratio: 1.5, at: { lg: "1.25rem" } }));
    expect(errs(a.r)).toEqual([]);
    expect(a.tokens["layout.spacing.lg"]!.value).toEqual({ kind: "literal", value: { kind: "length", value: 1.25, unit: "rem", from: "string" } });
    const t = await run({ animation: { duration: { base: 100, scale: { ratio: 2, at: { lg: 640 } } } } });
    expect(errs(t.r)).toEqual([]);
    expect(px(t.tokens["animation.duration.lg"])).toBe(640);
  });
  it("a pin over a factor map or a named ratio is the object form", async () => {
    const f = await run(spacing({ factors: { sm: 2, md: 4 }, at: { md: 7 } }));
    expect(errs(f.r)).toEqual([]);
    expect(px(f.tokens["layout.spacing.md"])).toBe(7);
    expect(f.tokens["layout.spacing.sm"]!.value.kind).toBe("derive");
    const n = await run(spacing({ ratio: "major-third", at: { xs: 1 } }));
    expect(errs(n.r)).toEqual([]);
    expect(px(n.tokens["layout.spacing.xs"])).toBe(1);
  });
  it("an unknown step is build.generator-invalid at the at key, naming the steps; a pin never adds a step", async () => {
    const { r, tokens } = await run(spacing({ ratio: 1.5, at: { huge: 3 } }));
    only(r, "build.generator-invalid", "layout.spacing.scale.at", '"huge" is not a step of layout.spacing.scale', "pin one of xs, sm, md, lg, xl, 2xl");
    expect(errs(r)[0]!.problem).toContain("xs, sm, md, lg, xl, 2xl");
    expect(tokens["layout.spacing.huge"]).toBeUndefined();
  });
  it("a reference is a shape error at the step; a function, a keyword and a unit that is no px/rem/em are refused with the same words (Q1188)", async () => {
    const ref = await run(spacing({ ratio: 1.5, at: { lg: { ref: "layout.spacing.md" } } }));
    only(ref.r, "shape.no-branch", "layout.spacing.scale.at.lg", "expected a number of px, a px/rem/em length, or null");
    for (const bad of ["calc(1px + 2px)", "2vw", "auto", "50%", "{layout.spacing.md}"]) {
      const { r } = await run(spacing({ ratio: 1.5, at: { lg: bad } }));
      only(r, "shape.pattern", "layout.spacing.scale.at.lg", "a pin is a number of px or a px/rem/em length", 'write a number of px (20), or a length in px, rem or em ("1.25rem")');
    }
    const time = await run({ animation: { duration: { base: 100, scale: { ratio: 2, at: { lg: "640ms" } } } } });
    only(time.r, "shape.no-branch", "animation.duration.scale.at.lg", "expected a number, or null");
  });
  it("at is a reserved step name, with its own reason", async () => {
    const { r } = await run(spacing({ factors: { sm: 2, at: 4 } }));
    only(r, "name.reserved", "layout.spacing.scale.factors.at", "the pins of the scale (scale: { at: { lg: 20 } })");
  });
  it("steps written beside at get one message that says to move them under factors", async () => {
    const { r } = await run(spacing({ sm: 2, md: 4, at: { sm: 3 } }));
    only(r, "shape.unknown-key", "layout.spacing.scale", '"sm", "md" written beside a scale\'s parameters', "move the steps under `factors`: { factors: { sm: 2, md: 4 }, … }");
  });
  it("the kind's check of a pin reports at the pin, with the kind's range in the fix", async () => {
    const base = await run({ effects: { opacity: { base: 0.5, scale: { ratio: 1.2, at: { md: 1.5 } } } } });
    only(base.r, "build.generator-invalid", "effects.opacity.scale.at.md", "the pin of md is 1.5: opacity of 1.5 is outside 0–1", "write a number from 0 to 1");
    const mode = await run({ effects: { opacity: { base: 0.5, scale: { ratio: 1.2 }, ...compact({ at: { md: 1.5 } }) } } });
    only(mode.r, "build.generator-invalid", "effects.opacity.modes.density.compact.scale.at.md", "the pin of md is 1.5", "write a number from 0 to 1");
    expect(errs(mode.r)[0]!.problem).toContain('under {"density":"compact"}');
  });
});

describe("scale.at: modes", () => {
  it("a mode entry's scale.at pins in that mode only", async () => {
    const { r, tokens } = await run(spacing({ ratio: 1.5 }, compact({ at: { lg: 22 } })));
    expect(errs(r)).toEqual([]);
    const lg = tokens["layout.spacing.lg"]!;
    expect(lg.value.kind).toBe("derive");
    expect(lg.overrides).toHaveLength(1);
    expect(lg.overrides[0]!.value).toEqual(lit(22));
  });
  it("a base pin plus a mode ratio change keeps the pin in the mode", async () => {
    const { r, tokens } = await run(spacing({ ratio: 1.5, at: { lg: 20 } }, compact({ ratio: 1.2 })));
    expect(errs(r)).toEqual([]);
    expect(tokens["layout.spacing.lg"]!.overrides).toEqual([]);
    expect(tokens["layout.spacing.xl"]!.overrides).toHaveLength(1);
  });
  it("a mode's at merges step by step over the base's, and a null takes a pin away (Q1187)", async () => {
    const parent = scaleForm({ ratio: 1.5, at: { lg: 20, sm: 3 } })!;
    expect(mergeScale(parent, { at: { lg: 22 } })).toMatchObject({ at: { lg: 22, sm: 3 } });
    expect(mergeScale(parent, 1.2)).toMatchObject({ at: { lg: 20, sm: 3 } });
    expect((mergeScale(parent, { at: { lg: null } }) as { at: R }).at).toEqual({ sm: 3 });
    const { r, tokens } = await run(spacing({ ratio: 1.5, at: { lg: 20 } }, compact({ at: { lg: null } })));
    expect(errs(r)).toEqual([]);
    expect(tokens["layout.spacing.lg"]!.value).toEqual(lit(20));
    expect(tokens["layout.spacing.lg"]!.overrides).toHaveLength(1);
    expect(tokens["layout.spacing.lg"]!.overrides[0]!.value.kind).toBe("derive"); // compact follows the seed and the ratio again
  });
  it("a mode entry that writes factors and at keeps the pin", async () => {
    const { r, tokens } = await run(spacing({ factors: { sm: 2, md: 4, lg: 8 } }, compact({ factors: { md: 5 }, at: { lg: 31 } })));
    expect(errs(r)).toEqual([]);
    expect(tokens["layout.spacing.lg"]!.overrides.map((o) => o.value)).toEqual([lit(31)]);
    expect(tokens["layout.spacing.md"]!.overrides).toHaveLength(1);
  });
  it("a reader of a pinned step follows the pin", async () => {
    const { r, tokens } = await run({ layout: { spacing: { base: 4, scale: { ratio: 1.5, at: { lg: 20 } } }, gutters: { base: { ref: "layout.spacing.lg" } } } });
    expect(errs(r)).toEqual([]);
    expect(tokens["layout.gutters"]!.value).toEqual({ kind: "ref", path: "layout.spacing.lg" });
    expect(tokens["layout.gutters"]!.computed).toEqual({ kind: "length", value: 20, unit: "px" });
  });
});

describe("scale.at: a child theme", () => {
  const parent = { format: 2, layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } } };
  const load = async () => parent;
  it("{ at } over a parent's bare factor map keeps the parent's curve and factors", async () => {
    const { r, tokens } = await run({ extends: "@a/p", layout: { spacing: { scale: { at: { sm: 3 } } } } }, { modes: undefined }, { load });
    expect(errs(r)).toEqual([]);
    expect(px(tokens["layout.spacing.sm"])).toBe(3);
    expect(tokens["layout.spacing.md"]!.value.kind).toBe("derive");
  });
  it("a child's null takes the parent's pin away", async () => {
    const pinned = { format: 2, layout: { spacing: { base: 4, scale: { ratio: 1.5, at: { lg: 20 } } } } };
    const { r, tokens } = await run({ extends: "@a/p", layout: { spacing: { scale: { at: { lg: null } } } } }, { modes: undefined }, { load: async () => pinned });
    expect(errs(r)).toEqual([]);
    expect(tokens["layout.spacing.lg"]!.value.kind).toBe("derive");
  });
});

describe("scale.at: the importer's copy of the parameter names", () => {
  it("packages/refract-dtcg-import/src/pin.ts lists the same SCALE_PARAMS as core (a text read: the importer may not import core's source)", () => {
    const text = readFileSync(fileURLToPath(new URL("../../refract-dtcg-import/src/pin.ts", import.meta.url)), "utf8");
    const copy = /export const SCALE_PARAMS = \[([^\]]*)\]/.exec(text)?.[1]?.split(",").map((x) => x.trim().replace(/"/g, ""));
    expect(copy).toEqual([...SCALE_PARAMS]);
  });
});
