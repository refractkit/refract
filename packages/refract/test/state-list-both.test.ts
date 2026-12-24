// Step 253a (Q1380): `state: [a, b]` stays "all at once" (ADR 0004 decision 4); `check.state-list-both` warns when the list holds hover with a focus state, in an `if` or in a `has` / `within` subject.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const CONFIG = { adapters: [] } as unknown as RefractConfig;
const OFF = { adapters: [], messages: { "check.state-list-both": "off" } } as unknown as RefractConfig;
const card = (cond: R, extra: R = {}): R => ({ format: 2, components: { card: { parts: { root: {}, title: { when: [{ if: cond, css: { color: "red" } }] } }, ...extra } } });
const warn = async (theme: R, config: RefractConfig = CONFIG) => {
  const r = await build(theme as never, config);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return r.messages.filter((m) => m.code === "check.state-list-both").map((m) => ({ level: m.level, path: m.path, problem: m.problem, fix: m.fix }));
};
const FIX = 'for either, write { any: ["hover", "focusWithin"] }; for both, write messages: { "check.state-list-both": "off" }';

describe("the warning", () => {
  it("a state list in an if", async () => {
    expect(await warn(card({ state: ["hover", "focusWithin"] }))).toEqual([
      { level: "warning", path: "components.card.parts.title.when[0].if.state", problem: '["hover", "focusWithin"] means hover and focus-within together', fix: FIX },
    ]);
  });
  it("each focus state: focus, focusVisible, focusWithin; the order of the list does not matter", async () => {
    for (const f of ["focus", "focusVisible", "focusWithin"]) expect(await warn(card({ state: [f, "hover"] }))).toHaveLength(1);
    expect((await warn(card({ state: ["focusVisible", "hover"] })))[0]!.problem).toBe('["focusVisible", "hover"] means focus-visible and hover together');
  });
  it("a has and a within subject", async () => {
    const w = await warn(card({ within: { part: "root", state: ["hover", "focusWithin"] } }));
    expect(w.map((x) => x.path)).toEqual(["components.card.parts.title.when[0].if.within.state"]);
    const h = await warn(card({ has: { state: ["hover", "focus"] } }));
    expect(h.map((x) => x.path)).toEqual(["components.card.parts.title.when[0].if.has.state"]);
    expect(h[0]!.fix).toBe('for either, write { any: ["hover", "focus"] }; for both, write messages: { "check.state-list-both": "off" }');
  });
  it("a mixin, a global element and a one-part component", async () => {
    const mixin = { format: 2, layout: { mixins: { m: { when: [{ if: { state: ["hover", "focus"] }, css: { color: "red" } }] } } } };
    expect((await warn(mixin)).map((x) => x.path)).toEqual(["layout.mixins.m.when[0].if.state"]);
    const global = { format: 2, globals: { elements: { a: { when: [{ if: { state: ["hover", "focusVisible"] }, css: { color: "red" } }] } } } };
    expect((await warn(global)).map((x) => x.path)).toEqual(["globals.elements.a.when[0].if.state"]);
    const one = { format: 2, components: { chip: { when: [{ if: { state: ["hover", "focus"] }, css: { color: "red" } }] } } };
    expect((await warn(one)).map((x) => x.path)).toEqual(["components.chip.when[0].if.state"]);
  });
});

describe("no warning", () => {
  it("any is either, a single state, hover with a non-focus state, focus states alone", async () => {
    expect(await warn(card({ state: { any: ["hover", "focusWithin"] } }))).toEqual([]);
    expect(await warn(card({ state: "hover" }))).toEqual([]);
    expect(await warn(card({ state: ["hover", "active"] }))).toEqual([]);
    expect(await warn(card({ state: ["focus", "focusVisible"] }))).toEqual([]);
    expect(await warn(card({ within: { part: "root", state: { any: ["hover", "focusWithin"] } } }))).toEqual([]);
  });
  it("prefixes stacked in apply are an explicit and, not a list", async () => {
    expect(await warn({ format: 2, components: { button: { apply: "hover:focus-visible:underline" } } })).toEqual([]);
  });
  it("turned off by the config", async () => {
    expect(await warn(card({ state: ["hover", "focusWithin"] }), OFF)).toEqual([]);
  });
});

describe("it is a warning, not an error", () => {
  it("the rule still builds as both at once (a hover-while-focused rule is valid)", async () => {
    const r = await build(card({ state: ["hover", "focusWithin"] }) as never, CONFIG);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(r.model!.rules.filter((x) => x.condition.state !== undefined).map((x) => x.condition.state)).toEqual([{ all: ["focusWithin", "hover"] }]);
  });
});
