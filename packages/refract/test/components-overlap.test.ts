// M1.T5.S3 part 2 (step 142b): can both match (S0 §4.3 rules 1–5) and `cascade.overlap`: every error and no-error line of S0 §4.4.
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { canBothMatch } from "../src/core/model/overlap";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const BASE: R = {
  format: 2,
  breakpoints: { sm: 640, md: 768, lg: 1024, xl: 1280 },
  modes: { theme: ["light", "dark"], density: ["comfortable", "compact"] },
  states: { highlighted: { as: "focusVisible", members: [{ data: "highlighted" }] }, opened: [{ data: { state: "open" } }], closed: [{ data: { state: "shut" } }] },
};
const run = async (theme: R) => {
  const r = await build({ ...BASE, ...theme } as never, NONE);
  const other = r.messages.filter((m) => m.level === "error" && m.code !== "cascade.overlap");
  expect(other).toEqual([]);
  return r.messages.filter((m) => m.code === "cascade.overlap");
};
/** The overlap messages of two (or more) `when` entries on `b.root`, each setting `color` to a different value. */
const tie = async (...conds: R[]) => run({ components: { b: { when: conds.map((c, i) => ({ if: c, css: { color: `#00000${i}` } })) } } });

describe("S0 §4.4: overlap errors (one property, different values)", () => {
  it.each([
    ["two data conditions", { data: { a: "1" } }, { data: { b: "1" } }],
    ["data against an unlisted aria", { data: { a: "1" } }, { aria: { haspopup: "menu" } }],
    ["two mode entries, one key each", { mode: { theme: "dark" } }, { mode: { density: "compact" } }],
    ["at md against max lg (partial)", { at: "md" }, { at: { max: "lg" } }],
    ["{ min sm, max lg } against { min md, max xl } (partial)", { at: { min: "sm", max: "lg" } }, { at: { min: "md", max: "xl" } }],
    ["at md against print", { at: "md" }, { env: "print" }],
    ["at md against rtl", { at: "md" }, { env: { dir: "rtl" } }],
    ["reduced-motion against more-contrast (Q869)", { env: "reduced-motion" }, { env: "more-contrast" }],
  ])("%s", async (_t, a, b) => {
    const m = await tie(a, b);
    expect(m.map((x) => [x.level, x.problem.includes("both set color"), x.problem.includes("neither sorts after the other")])).toEqual([["error", true, true]]);
  });
  it("names both entries, the property and the combination entry in C13 form; at the later source", async () => {
    const [m] = await tie({ data: { a: "1" } }, { data: { b: "1" } });
    // the later in sorted order: equal tuples, so identity order, a=1 before b=1, whichever is written first
    expect(m!.path).toBe("components.b.when[1]");
    const [n] = await tie({ data: { b: "1" } }, { data: { a: "1" } });
    expect(n!.path).toBe("components.b.when[0]");
    expect(m!.sources?.map((s) => s.path)).toHaveLength(1);
    expect(m!.fix).toMatch(/^add the entry .*a=1.*b=1.* setting color, or set color in only one of them$/);
  });
  it("the fix writes the entry as state: [...], not the short first:odd form", async () => {
    const [m] = await run({ components: { row: { css: { padding: 0 }, states: { first: { css: { padding: 4 } }, odd: { css: { padding: 8 } } } } } });
    expect(m!.fix).toMatch(/^add the entry state: \["first", "odd"\] setting padding, or set padding in only one of them/);
  });
  it("two within of different parts: the alias fix text (Q868)", async () => {
    const m = await run({ components: { b: { parts: { root: {}, input: {}, label: { when: [{ if: { within: { part: "root", state: "hover" } }, css: { color: "red" } }, { if: { within: { part: "input", state: "hover" } }, css: { color: "blue" } }] } } } } });
    expect(m.map((x) => x.fix?.includes("through a state alias"))).toEqual([true]);
  });
  it("a tie with only a non-exact entry for a ∧ b present (here narrower: P10)", async () => {
    expect(await tie({ data: { a: "1" } }, { data: { b: "1" } }, { data: { a: "1", b: "1" }, mode: { theme: "dark" } })).toHaveLength(1);
  });
  it("each (pair, property) once", async () => {
    const m = await run({ components: { b: { when: [{ if: { data: { a: "1" } }, css: { color: "red", width: 1 } }, { if: { data: { b: "1" } }, css: { color: "blue", width: 2 } }] } } });
    expect(m.map((x) => x.problem.match(/both set (\w+)/)![1]).sort()).toEqual(["color", "width"]);
  });
});

describe("S0 §4.4: no error", () => {
  it.each([
    ["at md against max md (Q422)", { at: "md" }, { at: { max: "md" } }],
    ["at md against max sm", { at: "md" }, { at: { max: "sm" } }],
    ["aria current page against step", { aria: { current: "page" } }, { aria: { current: "step" } }],
    ["odd against even (not extended)", { state: "odd" }, { state: "even" }],
    ["rtl against ltr", { env: { dir: "rtl" } }, { env: { dir: "ltr" } }],
    ["only md against { min sm, max lg } (contained)", { at: { only: "md" } }, { at: { min: "sm", max: "lg" } }],
    ["only md against { min md, max xl } (contained)", { at: { only: "md" } }, { at: { min: "md", max: "xl" } }],
    ["the aliases opened / closed", { state: "opened" }, { state: "closed" }],
    ["a bare data name against one of its values: the narrower sorts last (Q881)", { data: "state" }, { data: { state: "ajar" } }],
    ["any [checked, pressed] against both (Q881)", { state: { any: ["checked", "pressed"] } }, { state: ["checked", "pressed"] }],
    ["reduced-motion against motion-safe", { env: "reduced-motion" }, { env: "motion-safe" }],
    ["an alias against the raw attribute value it excludes", { state: "opened" }, { data: { state: "closed" } }],
  ])("%s", async (_t, a, b) => expect(await tie(a, b)).toEqual([]));
  it("the same value on every shared property", async () => {
    expect(await run({ components: { b: { when: [{ if: { data: { a: "1" } }, css: { color: "red" } }, { if: { data: { b: "1" } }, css: { color: "red" } }] } } })).toEqual([]);
  });
  it("a tie with the a ∧ b entry present", async () => {
    expect(await tie({ data: { a: "1" } }, { data: { b: "1" } }, { data: { a: "1", b: "1" } })).toEqual([]);
  });
  it("an own entry and a mixin contribution of one identity", async () => {
    expect(await run({ colors: { mixins: { m: { states: { hover: { css: { color: "red" } } } } } }, components: { b: { use: ["colors.mixins.m"], states: { hover: { css: { color: "blue" } } } } } })).toEqual([]);
  });
});

describe("a mixin's internal tie: once, at the mixin", () => {
  it("one message at the mixin, none per using part", async () => {
    const m = await run({
      colors: { mixins: { m: { when: [{ if: { data: { a: "1" } }, css: { color: "red" } }, { if: { data: { b: "1" } }, css: { color: "blue" } }] } } },
      components: { b: { use: ["colors.mixins.m"] }, c: { parts: { root: { use: ["colors.mixins.m"] }, label: { use: ["colors.mixins.m"] } } } },
    });
    expect(m.map((x) => x.path.startsWith("colors.mixins.m"))).toEqual([true]);
  });
});

describe("shared positions (ADR 0004 d7's table; step 144)", () => {
  // comma-separated states share one position: they tie, and can both match, so one property set differently is an overlap error
  it.each([["required", "optional"], ["invalid", "userInvalid"], ["first", "odd"]])("%s against %s: an overlap error", async (x, y) => {
    expect(await tie({ state: x }, { state: y })).toHaveLength(1);
  });
  it.each([["odd", "even"], ["first", "even"], ["only", "even"]])("%s against %s tie too, and never match together (P9, Q883): no error", async (x, y) => {
    expect(await tie({ state: x }, { state: y })).toEqual([]);
  });
});

describe("canBothMatch: rule 5 inside subjects", () => {
  it("within(root/kind=solid) against within(root/kind=soft) never; different parts can", async () => {
    const r = await build({ ...BASE, components: { b: { axes: { kind: ["solid", "soft"] }, parts: { root: {}, label: {} } } } } as never, NONE);
    const ctx = r.model!.context;
    const w = (part: string, kind: string) => ({ within: { part, axis: { kind } } }) as never;
    expect([canBothMatch(w("b.root", "solid"), w("b.root", "soft"), ctx, "b"), canBothMatch(w("b.root", "solid"), w("b.label", "soft"), ctx, "b")]).toEqual([false, true]);
    // another component's part prints plain (an element can sit under two instances): never says never
    expect(canBothMatch(w("x.root", "solid"), w("x.root", "soft"), ctx, "b")).toBe(true);
  });
});

describe("review fixes (step 142b)", () => {
  it("two has reads of one part with exclusive values can both match (Q880): an error", async () => {
    const m = await run({ components: { b: { parts: { root: { when: [{ if: { has: { part: "item", state: "opened" } }, css: { color: "red" } }, { if: { has: { part: "item", state: "closed" } }, css: { color: "blue" } }] }, item: {} } } } });
    expect(m).toHaveLength(1);
  });
  it("container ranges: disjoint never, intersecting error", async () => {
    const c = { containers: { card: { sizes: { sm: 320, md: 480 } } } };
    const w = (x: R, y: R) => run({ ...c, components: { b: { when: [{ if: x, css: { color: "red" } }, { if: y, css: { color: "blue" } }] } } });
    expect(await w({ container: { card: "md" } }, { container: { card: { max: "sm" } } })).toEqual([]);
    expect(await w({ container: { card: "sm" } }, { container: { card: { max: "md" } } })).toHaveLength(1);
  });
  it("not: a state in one's all and the other's not never match together", async () => {
    const r = await build({ ...BASE, components: { b: {} } } as never, NONE);
    expect(canBothMatch({ state: { all: ["hover"], not: ["disabled"] } } as never, { state: { all: ["disabled"] } } as never, r.model!.context)).toBe(false);
  });
  it("odd and even are ordered by position (S0's P9 pair is never tied); canBothMatch still says never while neither is extended", async () => {
    const r = await build({ ...BASE, components: { b: {} } } as never, NONE);
    expect(canBothMatch({ state: { all: ["odd"] } } as never, { state: { all: ["even"] } } as never, r.model!.context)).toBe(false);
    const x = await build({ ...BASE, states: { ...BASE["states"], odd: [{ data: "odd" }] }, components: { b: {} } } as never, NONE);
    expect(canBothMatch({ state: { all: ["odd"] } } as never, { state: { all: ["even"] } } as never, x.model!.context)).toBe(true);
  });
  it("a cleared property beside an uncleared one: only the uncleared is reported", async () => {
    const m = await run({ components: { b: { when: [{ if: { data: { a: "1" } }, css: { color: "red", width: 1 } }, { if: { data: { b: "1" } }, css: { color: "blue", width: 2 } }, { if: { data: { a: "1", b: "1" } }, css: { color: "green" } }] } } });
    expect(m.map((x) => x.problem.match(/both set (\w+)/)![1])).toEqual(["width"]);
  });
  it("an overlap the use sites make is reported once per (mixin, component), not hidden", async () => {
    const m = await run({
      // foo and bar: two base-band aliases, one place, both can hold; md and lg are ordered inside the mixin, not across the use sites
      states: { ...BASE["states"], foo: [{ data: "foo" }], bar: [{ data: "bar" }] },
      colors: { mixins: { m: { when: [{ if: { at: "md" }, css: { color: "red" } }, { if: { at: "lg" }, css: { color: "blue" } }] } } },
      components: { b: { parts: { root: { states: { foo: { use: ["colors.mixins.m"] }, bar: { use: ["colors.mixins.m"] } } }, label: { states: { foo: { use: ["colors.mixins.m"] }, bar: { use: ["colors.mixins.m"] } } } } } },
    });
    expect(m.map((x) => x.path.startsWith("components.b."))).toEqual([true]);
  });
  it("a mixin's axis pair is the using component's to order: no error at the mixin, the component's axes decide", async () => {
    const m = await run({
      components: { mixins: { m: { when: [{ if: { axis: { kind: "solid" } }, css: { color: "red" } }, { if: { axis: { size: "sm" } }, css: { color: "blue" } }] } }, b: { axes: { kind: ["solid", "soft"], size: ["sm", "md"] }, use: ["components.mixins.m"] } },
    });
    expect(m).toEqual([]);
  });
  it("the fix never says to add an entry that exists", async () => {
    const m = await tie({ data: { a: "1" } }, { data: { b: "1" } });
    expect(m[0]!.fix).not.toMatch(/Q\d+/);
  });
});
