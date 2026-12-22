// M1.T5.S12 (step 154): the rules of ADR 0004 decision 5 and decision 7 about state names, member lists and the one spelling per DOM state, one test each. The member table itself (rule 1) is refract-css's test.
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { CORE_BANDS } from "../src/core/grammar/conditions";
import { buildContext } from "../src/core/model/context";
import { mergeTheme } from "../src/core/model/merge";
import { checkMemberSpelling } from "../src/core/model/state-spelling";
import { RawTheme } from "../src/subsystems/index";
import type { RawThemeInput } from "../src/index";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const T = (o: R): R => ({ format: 2, breakpoints: { md: 768 }, modes: { tone: ["calm", "loud"] }, containers: { card: { sizes: { sm: 300 } } }, ...o });
const errs = (ms: readonly { level: string }[]) => ms.filter((m) => m.level === "error") as unknown as { code: string; path: string; problem: string; fix?: string }[];
const line = (m: { code: string; path: string }) => `${m.code} ${m.path}`;
const built = async (theme: R) => build(theme as never, NONE);
const part = (when: R[], states: R = {}): R => T({ states, components: { b: { parts: { root: { when }, icon: {} } } } });

describe("rule 2: one spelling per DOM state", () => {
  const states = { open: [{ data: { state: "open" } }], busy: [{ aria: "busy" }, { data: "loading" }] };
  const read = async (cond: R, theme: (w: R[]) => R = (w) => part(w, states)) => errs((await built(theme([{ if: cond, css: { color: "red" } }]))).messages).map(line);
  it("a core aria form on a part, a has subject and a within subject names the state to write", async () => {
    expect(await read({ aria: "pressed" })).toEqual(["condition.one-spelling components.b.parts.root.when[0].if.aria"]);
    expect(await read({ has: { aria: "pressed" } })).toEqual(["condition.one-spelling components.b.parts.root.when[0].if.has.aria"]);
    expect(await read({ within: { part: "root", aria: { checked: "mixed" } } })).toEqual(["condition.one-spelling components.b.parts.root.when[0].if.within.aria.checked"]);
  });
  it("an aria or data condition equal to a member of an alias or of an extended core state is the same error, with the state in the fix", async () => {
    const r = errs((await built(part([{ if: { aria: "busy" }, css: { padding: 1 } }, { if: { data: { state: "open" } }, css: { margin: 1 } }, { if: { data: "loading" }, css: { background: "blue" } }], states))).messages);
    expect(r.map((m) => [line(m), m.fix])).toEqual([
      ["condition.one-spelling components.b.parts.root.when[0].if.aria", 'write state: "busy"'],
      ["condition.one-spelling components.b.parts.root.when[1].if.data.state", 'write state: "open"'],
      ["condition.one-spelling components.b.parts.root.when[2].if.data", 'write state: "busy"'],
    ]);
  });
  it("on a global element", async () => {
    const on = (c: R) => T({ states, globals: { elements: { a: { when: [{ if: c, css: { color: "red" } }] } } } });
    expect(errs((await built(on({ aria: "disabled" }))).messages).map(line)).toEqual(["condition.one-spelling globals.elements.a.when[0].if.aria"]);
    expect(errs((await built(on({ data: "loading" }))).messages).map(line)).toEqual(["condition.one-spelling globals.elements.a.when[0].if.data"]);
  });
  it("a mixin of any domain, and a nested subject (within.has.aria), are read too", async () => {
    const mixin = T({ states, colors: { mixins: { ctl: { when: [{ if: { data: "loading" }, css: { color: "red" } }] } } } });
    expect(errs((await built(mixin)).messages).map(line)).toEqual(["condition.one-spelling colors.mixins.ctl.when[0].if.data"]);
    expect(await read({ within: { part: "root", has: { aria: "pressed" } } })).toEqual(["condition.one-spelling components.b.parts.root.when[0].if.within.has.aria"]);
  });
  it("a condition holding every attribute of a member is the error too, at the matching attribute (Q912)", async () => {
    expect(await read({ data: { state: "open", side: "top" } })).toEqual(["condition.one-spelling components.b.parts.root.when[0].if.data.state"]);
    expect(await read({ aria: ["live", "busy"] })).toEqual(["condition.one-spelling components.b.parts.root.when[0].if.aria[1]"]);
    expect(await read({ data: { state: "closed", side: "top" } })).toEqual([]);
  });
  it("a member of several attributes reads as `data-a=\"1\" with data-b=\"2\"`", async () => {
    const t = part([{ if: { data: { a: "1", b: "2" } }, css: { color: "red" } }], { two: [{ data: { a: "1", b: "2" } }] });
    expect(errs((await built(t)).messages)[0]!.problem).toBe('data-a="1" with data-b="2" is a member of the state two');
  });
  it("an if key that is no condition (a component or a part named if) is not read", () => {
    const ctx = buildContext({ format: 2, states: { busy: [{ data: "loading" }] } } as RawThemeInput).context;
    expect(checkMemberSpelling({ components: { if: { parts: { if: { data: "loading" } } }, b: { if: { data: "loading" } } } }, ctx)).toEqual([]);
    expect(checkMemberSpelling({ components: { b: { when: [{ if: { data: "loading" } }] } } }, ctx).map(line)).toEqual(["condition.one-spelling components.b.when[0].if.data"]);
  });
  it("two states declaring one member is an error naming both", () => {
    const ctx = buildContext({ format: 2, states: { busy: [{ aria: "busy" }], working: [{ aria: "busy" }], open: [{ data: "o" }], shown: [{ data: "o" }] } } as RawThemeInput).context;
    const ms = checkMemberSpelling({}, ctx);
    expect(ms.map((m) => [line(m), m.problem])).toEqual([
      ["condition.one-spelling states.working", 'aria-busy is already a member of the state busy'],
      ["condition.one-spelling states.shown", 'data-o is already a member of the state open'],
    ]);
  });
  it("a condition that is not a member stays an aria or data condition", async () => {
    expect(await read({ aria: { busy: "false" } })).toEqual([]);
    expect(await read({ data: "other" })).toEqual([]);
  });
});

describe("rule 3: a child theme and member lists (Q444)", () => {
  const parent = T({
    states: { busy: [{ aria: "busy" }, { data: "loading" }], open: [{ data: "o" }], highlighted: { as: "focusVisible", members: [{ data: "h" }] } },
    components: { b: { parts: { root: { when: [{ if: { state: "busy" }, css: { color: "red" } }, { if: { state: "open" }, css: { color: "blue" } }] } } } },
  });
  const merge = (child: R, more: R = {}) => mergeTheme(parent, { format: 2, ...child }, { grammar: RawTheme, ...more } as never) as unknown as { theme: R; messages: { code: string; level: string; path: string; problem: string; fix?: string }[] };
  it("a child's list for a state the parent declares adds to it", () => {
    expect(merge({ states: { busy: [{ data: "working" }] } }).theme["states"].busy).toEqual([{ aria: "busy" }, { data: "loading" }, { data: "working" }]);
  });
  it("{ data, remove: true } removes one member", () => {
    expect(merge({ states: { busy: [{ data: "loading", remove: true }] } }).theme["states"].busy).toEqual([{ aria: "busy" }]);
  });
  it("busy: null removes the alias, and entries still reading it are dropped with a build note", () => {
    const r = merge({ states: { busy: null } });
    expect(r.theme["states"]).not.toHaveProperty("busy");
    expect(r.messages.map((m) => [m.code, m.level, m.path])).toEqual([["merge.removed-condition", "note", "components.b.parts.root.when[0]"]]);
    expect(r.theme["components"].b.parts.root.when).toHaveLength(1);
  });
  it("on a core state null drops only the members a theme added, never the state", () => {
    const r = merge({ states: { open: null } });
    expect(r.theme["states"]).not.toHaveProperty("open");
    expect(r.messages).toEqual([]);
    const ctx = buildContext(r.theme as RawThemeInput).context.vocabulary.states.find((s) => s.name === "open");
    expect(ctx).toMatchObject({ core: true, band: "selected" });
    expect(ctx!.members).toBeUndefined();
  });
  it("an unscoped child may change as", () => {
    const r = merge({ states: { highlighted: { as: "active", members: [{ data: "h" }] } } });
    expect(r.messages).toEqual([]);
    expect(buildContext(r.theme as RawThemeInput).context.vocabulary.states.find((s) => s.name === "highlighted")).toMatchObject({ as: "active", band: "interactive" });
  });
  it("a scoped child (an island, a brand-mode child) may not touch states: an error, the parent's states kept", () => {
    for (const route of ["island", "mode"] as const) {
      const r = merge({ states: { busy: [{ data: "working" }], fresh: [{ data: "f" }] } }, { route, name: "lake" });
      expect(r.messages.map((m) => [m.code, m.level, m.path])).toEqual([["merge.scoped-structure", "error", "states"]]);
      expect(r.messages[0]).toMatchObject({ problem: expect.stringContaining(" lake can't write states"), fix: expect.stringContaining("even a restatement") });
      expect(r.theme["states"]).toEqual(parent["states"]);
    }
  });
  it("a brand may not touch states: a brand holds values only", async () => {
    const r = await built(T({ brands: { lake: { states: { busy: [{ aria: "busy" }] } } } }));
    expect(errs(r.messages).map((m) => m.code)).toContain("shape.unknown-key");
  });
});

describe("rule 4: names (Q446, Q448)", () => {
  const aliasErrors = async (name: string) => errs((await built(part([], { [name]: [{ aria: "busy" }] }))).messages).map(line);
  it("an alias is camelCase: a kebab or capitalised name is an error with the camelCase fix", async () => {
    expect(await aliasErrors("is-busy")).toEqual(["condition.one-spelling states.is-busy"]);
    expect((await built(part([], { "is-busy": [{ aria: "busy" }] }))).messages.find((m) => m.path === "states.is-busy")!.fix).toBe('write "isBusy"');
    expect(await aliasErrors("IsBusy")).toEqual(["condition.one-spelling states.IsBusy"]);
  });
  it.each(["groupFoo", "maxWidth", "onlyChild", "dataLoading", "ariaBusy", "notBusy", "max", "only", "group", "data", "aria", "not"])("an alias whose kebab form starts with group-, max-, only-, data-, aria- or not-: %s", async (name) => {
    const bare = ["max", "only", "group", "data", "aria", "not"].includes(name);
    // a bare prefix word has no dash after it in its kebab form, so it is a plain name; a camelCase compound prints `prefix-rest`
    expect(await aliasErrors(name)).toEqual(bare ? [] : [`name.reserved states.${name}`]);
  });
  it("an alias named like a breakpoint, a declared container, a listed mode value or an env value is a name.clash, compared in kebab form", async () => {
    const t = (name: string) => part([], { [name]: [{ aria: "busy" }] });
    for (const [name, what, extra] of [["md", "breakpoint", {}], ["card", "container", {}], ["calm", "mode", {}], ["print", "env value", {}], ["reducedMotion", "env value", {}], ["highContrast", "mode", { modes: { contrast: ["high-contrast", "low"] } }], ["wideUp", "breakpoint", { breakpoints: { "wide-up": 1400 } }]] as const) {
      const ms = errs((await built({ ...t(name), ...extra })).messages).filter((m) => m.path === `states.${name}`);
      expect(ms.map(line)).toEqual([`name.clash states.${name}`]);
      expect(ms[0]!.problem).toContain(what);
    }
  });
  it("a container size and a component's own container are not in the alias namespace (Q913)", async () => {
    expect(errs((await built(part([], { sm: [{ aria: "busy" }] }))).messages)).toEqual([]);
    const own = T({ states: { panel: [{ aria: "busy" }] }, components: { panel: { parts: { root: { container: true } } } } });
    expect(errs((await built(own)).messages)).toEqual([]);
  });
  it("a breakpoint or a declared container named like a core state or an env value is a name.clash (Q914), and one named like an alias is the alias's name.clash", async () => {
    const ms = errs((await built(T({ breakpoints: { md: 768, hover: 900, print: 1000, busy: 1100 }, containers: { open: { sizes: { sm: 300 } } }, states: { busy: [{ aria: "busy" }] } }))).messages);
    expect(ms.map(line).sort()).toEqual(["name.clash breakpoints.hover", "name.clash breakpoints.print", "name.clash containers.open", "name.clash states.busy"]);
  });
  it("a mode value may share a name with a breakpoint, a size or another mode's value (Q417)", async () => {
    expect(errs((await built(T({ modes: { tone: ["md", "sm"], other: ["md"] } }))).messages)).toEqual([]);
  });
  it("a core state's name in another case or with dashes is an error naming the core state", async () => {
    expect(errs((await built(part([], { "focus-visible": [{ data: "x" }] }))).messages).map((m) => [m.code, m.fix])).toEqual([["condition.one-spelling", "write focusVisible (a key naming a core state extends it)"]]);
  });
  it("an alias may share a name with a part, a component, a mode name or an axis: state keys are grouped (Q448), so nothing clashes", async () => {
    const t = T({ states: { icon: [{ aria: "busy" }], b: [{ aria: "x" }], tone: [{ data: "t" }], size: [{ data: "s" }] }, components: { b: { axes: { size: ["sm", "lg"] }, parts: { root: { states: { icon: { css: { color: "red" } } } }, icon: {} } } } });
    const r = await built(t);
    expect(errs(r.messages)).toEqual([]);
  });
});

describe("rule 5: 0.1's order through as (Q445, Q915)", () => {
  // 0.1 sorted its aria and data states after hover: `as` names the first core state after hover in the interactive band's order (CORE_BANDS), which is focus
  const AFTER_HOVER = CORE_BANDS.interactive[CORE_BANDS.interactive.indexOf("hover") + 1];
  const rulesOf = async (states: R, bothColor = false) => {
    const r = await built(part([{ if: { state: "hover" }, css: { color: "red" } }, { if: { state: "busy" }, css: bothColor ? { color: "blue" } : { background: "blue" } }], states));
    const rules = (r.model?.rules ?? []).filter((x) => x.owner.path === "components.b" && x.part === "root" && x.condition.state !== undefined);
    const at = (n: string) => rules.find((x) => x.condition.state!.all?.includes(n))!;
    return { r, hover: at("hover"), busy: at("busy") };
  };
  it("the first state after hover is focus", () => expect(AFTER_HOVER).toBe("focus"));
  it("as the state after hover: busy sorts after hover, and on one property busy wins with no overlap error", async () => {
    const x = await rulesOf({ busy: { as: AFTER_HOVER, members: [{ aria: "busy" }] } }, true);
    expect(errs(x.r.messages)).toEqual([]);
    expect([x.hover.band, x.busy.band]).toEqual(["interactive", "interactive"]);
    expect(x.busy.order).toBeGreaterThan(x.hover.order);
  });
  it("without as it sorts in the base band, before hover", async () => {
    const x = await rulesOf({ busy: [{ aria: "busy" }] });
    expect([x.hover.band, x.busy.band]).toEqual(["interactive", "base"]);
    expect(x.busy.order).toBeLessThan(x.hover.order);
  });
  it("as: hover sorts directly after hover (Q1258): on one property busy wins with no overlap error, and focus still beats it", async () => {
    const states = { busy: { as: "hover", members: [{ aria: "busy" }] } };
    const x = await rulesOf(states, true);
    expect(errs(x.r.messages)).toEqual([]);
    expect(x.busy.band).toBe(x.hover.band);
    expect(x.busy.order).toBeGreaterThan(x.hover.order);
  });
  it("as may name an alias (Q1261): a chain sorts in its written order, and positions don't move when another alias is added", () => {
    const pos = (states: object) => {
      const st = buildContext({ format: 2, states } as RawThemeInput).context.vocabulary.states;
      return Object.fromEntries(st.filter((s) => !s.core || s.name === "disabled").map((s) => [s.name, s.position]));
    };
    const chain = { busy: { as: "loading", members: [{ aria: "busy" }] }, loading: { as: "disabled", members: [{ data: "loading" }] } };
    const p = pos(chain);
    expect(p["disabled"]! < p["loading"]! && p["loading"]! < p["busy"]! && p["busy"]! < p["disabled"]! + 1).toBe(true);
    expect(pos({ ...chain, other: { as: "disabled", members: [{ data: "other" }] } })["busy"]).toBe(p["busy"]);
  });
  it("two aliases whose as names one state tie: on one property that is the overlap error (Q1261)", async () => {
    const two = { loading: { as: "disabled", members: [{ data: "loading" }] }, busy: { as: "disabled", members: [{ aria: "busy" }] } };
    const st = buildContext({ format: 2, states: two } as RawThemeInput).context.vocabulary.states;
    expect(st.find((s) => s.name === "loading")!.position).toBe(st.find((s) => s.name === "busy")!.position);
    expect(buildContext({ format: 2, states: { x: { as: "nope", members: [{ data: "x" }] } } } as RawThemeInput).messages.map((m) => m.code)).toContain("build.state-as");
    const r = await built(part([{ if: { state: "loading" }, css: { color: "red" } }, { if: { state: "busy" }, css: { color: "blue" } }], two));
    const o = r.messages.filter((m) => m.code === "cascade.overlap");
    expect(o).toHaveLength(1);
    expect(o[0]!.fix).toMatch(/order the two states: give (busy as: "loading"|loading as: "busy")/);
  });

});
