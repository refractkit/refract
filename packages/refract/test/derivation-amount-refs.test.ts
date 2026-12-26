// Step 279 (R35, R36): a derivation's amount may be a token of any number kind (an opacity, a line height), per mode when the token has modes;
// a unitless number added to a length is an error with the fix.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import { tokenCells } from "../src/query";

const NONE = { adapters: [] } as never;
const errors = (r: Awaited<ReturnType<typeof build>>) => r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`);
const value = (r: Awaited<ReturnType<typeof build>>, path: string): unknown => r.model!.tokens.find((x) => x.path === path)!.computed;

describe("a derivation's amount reads an opacity or number token (R35)", () => {
  const raw = (extra: object = {}) => ({
    format: 2,
    colors: { ink: "#336699", a: { ref: "colors.ink", modifiers: [{ alpha: { ref: "effects.opacity.half" } }] }, b: { ref: "colors.ink", modifiers: [{ shift: { ref: "effects.opacity.half" } }] } },
    effects: { opacity: { half: 0.5 } },
    layout: { spacing: { base: 4, scale: { md: 4 } }, sizes: { s: { ref: "layout.spacing.md", modifiers: [{ multiply: { ref: "effects.opacity.half" } }] } } },
    ...extra,
  });
  it("alpha, shift and multiply take an opacity token", async () => {
    const r = await build(raw() as never, NONE);
    expect(errors(r)).toEqual([]);
    expect(value(r, "layout.sizes.s")).toMatchObject({ kind: "length", value: 8 });
    expect(value(r, "colors.a")).toBeDefined();
  });
  it("a token with modes gives the amount per mode", async () => {
    const r = await build(raw({ modes: { theme: ["light", "dark"] }, effects: { opacity: { half: [0.5, 0.25] } } }) as never, NONE);
    expect(errors(r)).toEqual([]);
    const cells = tokenCells(r.model!, "layout.sizes.s").map((c) => ({ ...c.modes, v: (c.computed as { value: number }).value }));
    expect(cells).toEqual([{ theme: "light", v: 8 }, { theme: "dark", v: 4 }]);
  });
  it("a colour token is still not an amount", async () => {
    const r = await build(raw({ layout: { spacing: { base: 4, scale: { md: 4 } }, sizes: { s: { ref: "layout.spacing.md", modifiers: [{ multiply: { ref: "colors.ink" } }] } } } }) as never, NONE);
    expect(errors(r).join()).toMatch(/value\.(kind-mismatch|function-kind)/);
  });
});

describe("a wrong kind as the amount is told once", () => {
  it("a length token as the alpha amount is one value.function-kind, no kind-mismatch beside it", async () => {
    const r = await build({ format: 2, colors: { ink: "#336699", byLen: { ref: "colors.ink", modifiers: [{ alpha: { ref: "layout.spacing.md" } }] } }, layout: { spacing: { base: 4, scale: { md: 4 } } } } as never, NONE);
    expect(errors(r)).toEqual(["value.function-kind colors.byLen.modifiers[0].alpha"]);
  });
});

describe("a unitless number added to a length (R36)", () => {
  const sizes = (modifiers: unknown[]) => ({ format: 2, layout: { spacing: { base: 4, scale: { md: 4 } }, sizes: { s: { ref: "layout.spacing.md", modifiers } } } });
  it("add: 4 is an error whose fix writes the length", async () => {
    const r = await build(sizes([{ add: 4 }]) as never, NONE);
    const m = r.messages.find((x) => x.code === "value.function-kind")!;
    expect(m.problem).toBe("add takes a length, and 4 is a number with no unit");
    expect(m.fix).toBe('write a length: add(…, "4px")');
  });
  it("add: \"4px\", multiply by a number and round by a px step stay valid", async () => {
    const r = await build(sizes([{ add: "4px" }, { multiply: 2 }, { round: 4 }]) as never, NONE);
    expect(errors(r)).toEqual([]);
  });
});
