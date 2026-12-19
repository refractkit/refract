// M1.T5.S11 (step 153): the build note `cascade.has-nesting` (ADR 0004 open point, question 87): a `has` read in a component marked `nests: true` matches through a nested instance.
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const notes = async (component: R) => {
  const r = await build({ format: 2, components: { menu: component, card: { parts: { root: {} } } } } as never, NONE);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return r.messages.filter((m) => m.code === "cascade.has-nesting");
};
const parts = (cond: R): R => ({ root: {}, item: { when: [{ if: cond, css: { paddingTop: "9px" } }] }, check: {} });

describe("cascade.has-nesting", () => {
  it("a has read of the component's own part in a nests: true component is a note naming the leak and the fix", async () => {
    const n = await notes({ nests: true, parts: parts({ has: { part: "check", state: "checked" } }) });
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ level: "note", path: "components.menu.parts.item.when[0].if.has" });
    expect(n[0]!.problem).toContain("nests: true");
    expect(n[0]!.fix).toContain("a has cannot be bounded to one instance");
  });
  it("a within.has read too", async () => {
    const n = await notes({ nests: true, parts: parts({ within: { part: "root", has: { part: "check", state: "checked" } } }) });
    expect(n.map((m) => m.path)).toEqual(["components.menu.parts.item.when[0].if.within.has"]);
    expect(n[0]!.problem).toContain("outer sibling");
  });
  it("Q908: any part, another component's included", async () => {
    expect(await notes({ nests: true, parts: parts({ has: { part: "card.root", state: "checked" } }) })).toHaveLength(1);
  });
  it("no note without nests, or for a read that is not a has", async () => {
    expect(await notes({ parts: parts({ has: { part: "check", state: "checked" } }) })).toEqual([]);
    expect(await notes({ nests: true, parts: parts({ within: { part: "root", state: "hover" } }) })).toEqual([]);
  });
  it("a has that arrives through a mixin is reported at the use site; without nests it is not", async () => {
    const mixins = { m: { when: [{ if: { has: { part: "menu.check", state: "checked" } }, css: { paddingTop: "9px" } }] } };
    const run = async (nests: boolean) => {
      const r = await build({ format: 2, components: { mixins, menu: { ...(nests && { nests }), parts: { root: {}, item: { use: ["components.mixins.m"] }, check: {} } } } } as never, NONE);
      expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
      return r.messages.filter((m) => m.code === "cascade.has-nesting");
    };
    const n = await run(true);
    expect(n.map((m) => m.path)).toEqual(["components.menu.parts.item.use[0]"]);
    expect(await run(false)).toEqual([]);
  });
});
