// M1.T5.S6 (step 146): the read descriptor of a `within` subject on a part rule (S0 §6, ADR 0004 decision 4, Q886).
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import type { Rule } from "../src/core/model/types";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const BASE: R = { format: 2 };
const readOf = async (components: R, part = "icon", extra: R = {}): Promise<Rule["read"][]> => {
  const r = await build({ ...BASE, ...extra, components } as never, NONE);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return r.model!.rules.filter((x) => x.owner.kind === "part" && x.part === part && x.condition.within !== undefined).map((x) => x.read);
};
const reader = (within: R, { states, ...extra }: R = {}): R => ({ ...extra, parts: { root: states ? { states } : {}, icon: { when: [{ if: { within }, css: { color: "red" } }] } } });

describe("the read form", () => {
  it("a same-component read in a nests: true component is the chain, depth 2 by default", async () => {
    expect(await readOf({ b: reader({ part: "root", state: "hover" }, { nests: true }) })).toEqual([{ form: "chain", depth: 2, excludeDisabled: false }]);
  });
  it("depth carries to the descriptor", async () => {
    expect(await readOf({ b: reader({ part: "root", state: "hover", depth: 3 }, { nests: true }) })).toEqual([{ form: "chain", depth: 3, excludeDisabled: false }]);
  });
  it("without nests: plain (taken not to nest, Q880)", async () => {
    expect(await readOf({ b: reader({ part: "root", state: "hover" }) })).toEqual([{ form: "plain", excludeDisabled: false }]);
  });
  it("another component's part is plain, even under nests", async () => {
    expect(await readOf({ card: { parts: { root: {} } }, b: reader({ part: "card.root", state: "hover" }, { nests: true }) })).toEqual([{ form: "plain", excludeDisabled: false }]);
  });
  it("a plain disabled read is plain", async () => {
    expect(await readOf({ b: reader({ part: "root", state: "disabled" }, { nests: true }) })).toEqual([{ form: "plain", excludeDisabled: false }]);
  });
  it("the disabled exclusion: the subject part has a disabled entry; within.disabled: true lifts it; a subject naming disabled is never excluded (Q862)", async () => {
    const states = { disabled: { css: { opacity: "0.5" } } };
    expect((await readOf({ b: reader({ part: "root", state: "hover" }, { states }) }))[0]!.excludeDisabled).toBe(true);
    expect((await readOf({ b: reader({ part: "root", state: "hover", disabled: true }, { states }) }))[0]!.excludeDisabled).toBe(false);
    expect((await readOf({ b: reader({ part: "root", state: ["hover", "disabled"] }, { states }) }))[0]!.excludeDisabled).toBe(false);
  });
  it("Q887: only a pointer read is excluded (hover, active, an alias holding hover); checked and focusWithin are not", async () => {
    const states = { disabled: { css: { opacity: "0.5" } } };
    const ex = async (state: unknown, extra: R = {}) => (await readOf({ b: reader({ part: "root", state }, { states }) }, "icon", extra))[0]!.excludeDisabled;
    expect(await ex("active")).toBe(true);
    expect(await ex("checked")).toBe(false);
    expect(await ex("focusWithin")).toBe(false);
    expect(await ex({ any: ["hover", "focusWithin"] })).toBe(true);
    expect(await ex("over", { states: { over: [{ state: "hover" }, { data: "over" }] } })).toBe(true);
  });
  it("an alias of disabled is a disabled read: never excluded, but not plain (it reads the chain under nests)", async () => {
    const states = { disabled: { css: { opacity: "0.5" } } };
    expect(await readOf({ b: reader({ part: "root", state: "off2" }, { states, nests: true }) }, "icon", { states: { off2: [{ state: "disabled" }] } })).toEqual([{ form: "chain", depth: 2, excludeDisabled: false }]);
  });
  it("Q888: the exclusion applies to another component's subject", async () => {
    expect(await readOf({ card: { parts: { root: { states: { disabled: { css: { opacity: "0.5" } } } } } }, b: reader({ part: "card.root", state: "hover" }) })).toEqual([{ form: "plain", excludeDisabled: true }]);
  });
  it("an axis read never excludes disabled", async () => {
    const states = { disabled: { css: { opacity: "0.5" } } };
    expect((await readOf({ b: { axes: { kind: ["a", "b"] }, ...reader({ part: "root", axis: { kind: "b" } }, { states }) } }))[0]!.excludeDisabled).toBe(false);
  });
});
