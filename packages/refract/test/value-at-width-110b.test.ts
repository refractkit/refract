// Step 110b (review of 110): mode x width through a reference, deep chains and diamonds (one walk per token), the stated order of `when`, the bounded width memo, a caller's modes cannot set the width key.
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import { valueAt } from "../src/query";
import { defineAdapter } from "../src/adapter";
import { walks } from "../src/core/build/adapter-core";
import type { Core, ThemeModel, ValueEntry } from "../src/adapter";

vi.mock("@refractkit/core", async () => await import("../src/index"));

const built = async (spacing: Record<string, unknown>): Promise<{ model: ThemeModel; core: Core }> => {
  let kept: { model: ThemeModel; core: Core } | undefined;
  const spy = defineAdapter({ name: "spy", capabilities: { kinds: ["length", "number"], cascade: "tokens" }, print: (model, core) => { kept = { model, core }; return []; } });
  const theme = { format: 2, modes: { density: ["cozy", "compact"] }, breakpoints: { sm: 640, md: 768, lg: 1024 }, layout: { spacing: { base: 16, ...spacing } } };
  const r = await build(theme as never, { adapters: [{ use: spy }] } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return kept!;
};
const E = (list: ValueEntry[], p: string) => list.find((e) => e.path === `layout.spacing.${p}`)!;
const brief = (e: ValueEntry) => e.when.map((w) => ({ min: w.condition.min, max: w.condition.max, combo: w.combo, value: (w.value as { value?: number } | undefined)?.value, via: w.via }));

describe("mode x width through a reference", () => {
  const spacing = { mg: { base: 16, at: { md: 24 }, modes: { density: { compact: 8 } } }, mf: { base: 1, at: { md: { ref: "layout.spacing.mg" } } }, me: { ref: "layout.spacing.mg" } };
  it("an entry that reads a token with a mode value carries each combination: compact at md is 8, cozy 24", async () => {
    const { model, core } = await built(spacing);
    expect(valueAt(model, "layout.spacing.mf", { density: "compact" }, { width: 800 })).toMatchObject({ value: 8 });
    expect(brief(E(core.values(model), "mf"))).toEqual([
      { min: 768, max: undefined, combo: { density: "cozy" }, value: 24, via: undefined },
      { min: 768, max: undefined, combo: { density: "compact" }, value: 8, via: undefined },
    ]);
  });
  it("a plain alias of it gets the combination too (via)", async () => {
    const { core, model } = await built(spacing);
    const w = brief(E(core.values(model), "me"));
    expect(w.filter((x) => x.min === 768).map((x) => [x.combo, x.value])).toEqual(expect.arrayContaining([[{ density: "compact" }, 8], [{ density: "cozy" }, 24]]));
  });
});

describe("deep chains and diamonds", () => {
  it("a 20-token alias chain: every token has its via entries, at any depth", async () => {
    const chain: Record<string, unknown> = { gap: { base: 16, at: { md: 24 } }, a0: { ref: "layout.spacing.gap" } };
    for (let i = 1; i < 20; i++) chain[`a${i}`] = { ref: `layout.spacing.a${i - 1}` };
    const { model, core } = await built(chain);
    const list = core.values(model);
    for (let i = 0; i < 20; i++) expect(brief(E(list, `a${i}`)), `a${i}`).toEqual([{ min: 768, max: undefined, combo: undefined, value: 24, via: "layout.spacing.gap" }]);
    expect(valueAt(model, "layout.spacing.a19", {}, { width: 800 })).toMatchObject({ value: 24 });
  });
  it("a 14-level diamond is walked once per token, not once per path", async () => {
    const d: Record<string, unknown> = { gap: { base: 16, at: { md: 24 } }, l0a: { ref: "layout.spacing.gap" }, l0b: { ref: "layout.spacing.gap" } };
    for (let i = 1; i < 14; i++) for (const s of ["a", "b"]) d[`l${i}${s}`] = { ref: `layout.spacing.l${i - 1}a`, modifiers: [{ add: { ref: `layout.spacing.l${i - 1}b` } }] };
    const { model, core } = await built(d);
    const before = walks.n;
    const list = core.values(model);
    const tokens = Object.keys(d).length;
    expect(walks.n - before).toBeLessThanOrEqual(tokens);
    expect(brief(E(list, "l13a")).length).toBe(1);
    expect(brief(E(list, "l13a"))[0]!.value).toBe(24 * 2 ** 13);
  });
});

describe("the order of when", () => {
  it("wide to narrow, the last that holds wins; a via entry is clipped to where the token's own entries do not hold", async () => {
    const { core, model } = await built({ gap: { base: 16, at: { md: 24 } }, t: { base: { ref: "layout.spacing.gap" }, at: { lg: 99 } } });
    expect(brief(E(core.values(model), "t"))).toEqual([
      { min: 768, max: 1024, combo: undefined, value: 24, via: "layout.spacing.gap" },
      { min: 1024, max: undefined, combo: undefined, value: 99, via: undefined },
    ]);
  });
  it("own entries are in width order whatever the order they were written in", async () => {
    const { core, model } = await built({ r: { base: 1, at: { lg: 3, sm: 2 } } });
    expect(brief(E(core.values(model), "r")).map((w) => w.min)).toEqual([640, 1024]);
  });
});

describe("the width key", () => {
  it("a caller's modes cannot set it", async () => {
    const { model } = await built({ gap: { base: 16, at: { md: 24 } } });
    expect(valueAt(model, "layout.spacing.gap", { "\0width": 800 } as never)).toMatchObject({ value: 16 });
  });
  it("reads at any width inside one breakpoint interval agree, and across a long scan the answers are the right ones", async () => {
    const { model } = await built({ gap: { base: 16, at: { sm: 20, md: 24 } } });
    const got = Array.from({ length: 2000 }, (_, i) => (valueAt(model, "layout.spacing.gap", {}, { width: i }) as { value: number }).value);
    expect(got.map((v, i) => [i, v]).filter(([i, v]) => v !== (i! < 640 ? 16 : i! < 768 ? 20 : 24))).toEqual([]);
  });
});
