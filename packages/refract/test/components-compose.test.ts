// M1.T5.S1 part 2 (step 140b): mixin contributions folded into each part's composed list (S0 §2, Q863, Q867), the name checks
// (build.mixin-cycle, build.axis-unknown, build.part-unknown, condition.use-merge, a mixin's depth, the attribute name.clash).
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { axesRegistry, checkComponentNames, composeEntries, cutCondition, lowerComponents } from "../src/core/model/components";
import { conditionKey } from "../src/core/model/condition";
import type { Context } from "../src/core/model/types";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const key = (c: R) => conditionKey(c as never);
const px = (value: number) => ({ kind: "length" as const, value, unit: "px" as const });
const CONTEXT = {
  breakpoints: [{ name: "sm", px: 640 }, { name: "md", px: 768 }, { name: "lg", px: 1024 }, { name: "xl", px: 1280 }],
  containers: [{ name: "card", type: "inline-size", sizes: { sm: px(320), md: px(480), lg: px(640) } }],
  rootSize: 16,
  axes: {},
} as unknown as Context;
const compose = (raw: R) => {
  const theme = { format: 2, ...raw };
  const lowered = lowerComponents(theme);
  const r = composeEntries(lowered.entries, theme, { ...CONTEXT, axes: axesRegistry(theme) });
  return { ...r, messages: [...lowered.messages, ...r.messages] };
};
const listOf = (r: ReturnType<typeof compose>, path: string, part = "root") => r.composed.find((c) => c.owner.path === path && c.part === part)!.entries;
const decls = (e: { declarations: readonly { property: string; source: string }[] }) => e.declarations.map((d) => [d.property, d.source]);

describe("the fold (S0 §2)", () => {
  it("base use first, a conditional use after it, mixins in list order, a mixin's own use before its entries, own declarations last", () => {
    const r = compose({
      colors: { mixins: { a: { css: { color: "red", background: "white" } }, b: { use: ["colors.mixins.c"], css: { color: "blue" } }, c: { css: { color: "green", borderColor: "gray" } } } },
      components: { chip: { css: { background: "black" }, use: ["colors.mixins.a", "colors.mixins.b"], states: { hover: { use: ["colors.mixins.a"], css: { color: "pink" } } } } },
    });
    expect(r.messages).toEqual([]);
    const [base, hover] = listOf(r, "components.chip");
    expect(base!.condition).toEqual({});
    // a then b; b's used c before b's own colour; the part's background last (a property sits where its last writer put it)
    expect(decls(base!)).toEqual([
      ["borderColor", "colors.mixins.c.css.borderColor"],
      ["color", "colors.mixins.b.css.color"],
      ["background", "components.chip.css.background"],
    ]);
    expect(base!.from).toEqual(["colors.mixins.a", "colors.mixins.c", "colors.mixins.b"]);
    expect(hover!.condition).toEqual({ state: { all: ["hover"] } });
    expect(decls(hover!)).toEqual([
      ["background", "colors.mixins.a.css.background"],
      ["color", "components.chip.states.hover.css.color"],
    ]);
    expect([base!.own, hover!.own, hover!.source]).toEqual([true, true, "components.chip.states.hover"]);
  });
  it("the site order, not written order: the narrower use site folds after the wider one, whichever is written first", () => {
    const r = compose({
      colors: { mixins: { a: { states: { focus: { css: { color: "red" } } } }, b: { css: { color: "blue" } } } },
      components: { chip: { when: [{ if: { state: ["hover", "focus"] }, use: ["colors.mixins.b"] }, { if: { state: "hover" }, use: ["colors.mixins.a"] }] } },
    });
    const both = listOf(r, "components.chip").find((e) => conditionKey(e.condition) === key({ state: { all: ["focus", "hover"] } }))!;
    expect(decls(both)).toEqual([["color", "colors.mixins.b.css.color"]]);
    expect(both.from).toEqual(["colors.mixins.a.states.focus", "colors.mixins.b"]);
  });
  it("a mixin's own use sites are sorted the same way (F1): swapping their written order changes nothing", () => {
    const mk = (swap: boolean) => {
      const sites = [["hover", "colors.mixins.p"], ["focus", "colors.mixins.q"]];
      const states = Object.fromEntries((swap ? [...sites].reverse() : sites).map(([k, m]) => [k, { use: [m] }]));
      const r = compose({ colors: { mixins: { p: { states: { focus: { css: { color: "red" } } } }, q: { states: { hover: { css: { color: "blue" } } } }, m: { states } } }, components: { x: { use: ["colors.mixins.m"] } } });
      return decls(listOf(r, "components.x").find((e) => conditionKey(e.condition) === key({ state: { all: ["focus", "hover"] } }))!);
    };
    expect(mk(false)).toEqual(mk(true));
  });
  it("an own entry keeps its depth when a contribution shares its identity; the use site's depth wins over a mixin's (Q875)", () => {
    const within = { part: "item", state: "expanded" };
    const r = compose({
      components: {
        mixins: { m: { when: [{ if: { within }, css: { color: "red" } }] }, d: { when: [{ if: { within: { ...within, depth: 3 } }, css: { color: "blue" } }] } },
        tree: { nests: true, parts: { item: { use: ["components.mixins.m"], when: [{ if: { within: { ...within, depth: 2 } }, css: { display: "block" } }, { if: { within: { ...within, depth: 2 } }, use: ["components.mixins.d"] }] } } },
      },
    });
    const e = listOf(r, "components.tree", "item").find((x) => x.condition.within)!;
    expect(e.condition.within?.depth).toBe(2);
    // m (base site) then d (the within site, narrower), each at depth 2 here; the part's own display last
    expect([e.from, decls(e).map((d) => d[1])]).toEqual([["components.mixins.m.when[0]", "components.mixins.d.when[0]"], ["components.mixins.d.when[0].css.color", "components.tree.parts.item.when[0].css.display"]]);
  });
  it("a use-only site with nothing landing on it leaves no empty entry", () => {
    const r = compose({ colors: { mixins: { a: { states: { focus: { css: { color: "red" } } } } } }, components: { x: { states: { hover: { use: ["colors.mixins.a"] } } } } });
    expect(listOf(r, "components.x").map((e) => conditionKey(e.condition))).toEqual([key({ state: { all: ["focus", "hover"] } })]);
  });
});

describe("contributions only", () => {
  it("a mixin's hover with no own hover entry is a composed entry of contributions, sourced at the use site", () => {
    const r = compose({ colors: { mixins: { a: { css: { color: "red" }, states: { hover: { css: { color: "blue" } } } } } }, components: { chip: { use: ["colors.mixins.a"] } } });
    const hover = listOf(r, "components.chip")[1]!;
    expect([conditionKey(hover.condition), hover.own, hover.source, hover.from]).toEqual([key({ state: { all: ["hover"] } }), false, "components.chip", ["colors.mixins.a.states.hover"]]);
  });
});

describe("U ∧ M, an intersection (Q867)", () => {
  const cut = (u: R, m: R) => cutCondition(u as never, m as never, CONTEXT, "b");
  it("repeats collapse; ranges intersect, written with the tighter bounds; bare data gives the valued", () => {
    expect(cut({ state: { all: ["hover"] } }, { state: { all: ["hover"] } })).toEqual({ state: { all: ["hover"] } });
    expect(cut({ at: { min: "md" } }, { at: { max: "xl" } })).toEqual({ at: { min: "md", max: "xl" } });
    // one band is written { only } (Q497), so it folds with an own { only: md }
    expect(cut({ at: { min: "md" } }, { at: { max: "lg" } })).toEqual({ at: { only: "md" } });
    expect(cut({ at: { min: "md" } }, { at: { max: "huge" } })).toBe("drop");
    expect(cut({ at: { min: "md" } }, { at: { min: "sm" } })).toEqual({ at: { min: "md" } });
    expect(cut({ at: { only: "md" } }, { at: { min: "sm" } })).toEqual({ at: { only: "md" } });
    expect(cut({ container: { card: { min: "sm" } } }, { container: { card: { max: "lg" } } })).toEqual({ container: { card: { min: "sm", max: "lg" } } });
    expect(cut({ data: { open: "" } }, { data: { open: "yes" } })).toEqual({ data: { open: "yes" } });
  });
  it("what can't match drops: two values, an empty range, rtl with ltr, two pseudo-elements", () => {
    expect(cut({ axis: { kind: "solid" } }, { axis: { kind: "soft" } })).toBe("drop");
    expect(cut({ at: { min: "lg" } }, { at: { max: "md" } })).toBe("drop");
    expect(cut({ env: [{ dir: "rtl" }] }, { env: [{ dir: "ltr" }] })).toBe("drop");
    expect(cut({ pseudo: "before" }, { pseudo: "after" })).toBe("drop");
    expect(cut({ state: { all: ["hover"], not: ["disabled"] } }, { state: { all: ["disabled"] } })).toBe("drop");
    expect(cut({ state: { any: ["focus", "hover"] } }, { state: { any: ["hover", "focus"] } })).toEqual({ state: { any: ["focus", "hover"] } });
  });
  it("same-part subjects merge, qualified by the using component; two parts or two any lists can't be held", () => {
    expect(cut({ within: { part: "b.root", state: { all: ["hover"] } } }, { within: { part: "root", aria: { expanded: "true" } } })).toEqual({ within: { part: "b.root", state: { all: ["hover"] }, aria: { expanded: "true" } } });
    expect(cut({ within: { part: "b.root" } }, { within: { part: "item" } })).toEqual({ clash: "reads of two parts (b.root, b.item)" });
    expect(cut({ state: { any: ["hover", "focus"] } }, { state: { any: ["active", "checked"] } })).toEqual({ clash: "two state: { any } lists" });
  });
  it("condition.use-merge at the use site, naming the mixin entry; a dropped contribution is silent", () => {
    const r = compose({
      colors: { mixins: { pick: { when: [{ if: { within: { part: "item", state: "hover" } }, css: { color: "red" } }] }, soft: { when: [{ if: { axis: { kind: "soft" } }, css: { color: "gray" } }] } } },
      components: { menu: { axes: { kind: { $part: "label", solid: {}, soft: {} } }, parts: { root: {}, item: {}, label: { when: [{ if: { within: { part: "root", state: "focus" } }, use: ["colors.mixins.pick"] }, { if: { axis: { kind: "solid" } }, use: ["colors.mixins.soft"] }] } } } },
    });
    expect(r.messages.map((m) => [m.code, m.path])).toEqual([["condition.use-merge", "components.menu.parts.label.when[0].use[0]"]]);
    expect(r.messages[0]!.problem).toContain("colors.mixins.pick.when[0]");
    expect(listOf(r, "components.menu", "label").filter((e) => !e.own)).toEqual([]);
  });
});

describe("the name checks", () => {
  it("build.mixin-cycle once per ring, at its first mixin; nothing from the ring is applied", () => {
    const r = compose({ colors: { mixins: { a: { use: ["colors.mixins.b"], css: { color: "red" } }, b: { use: ["colors.mixins.a"] }, c: { css: { color: "blue" } } } }, components: { x: { use: ["colors.mixins.a", "colors.mixins.c"] } } });
    expect(r.messages.map((m) => [m.code, m.path, m.problem])).toEqual([["build.mixin-cycle", "colors.mixins.a.use[0]", "the mixins use each other in a ring: colors.mixins.a → colors.mixins.b → colors.mixins.a"]]);
    expect(decls(listOf(r, "components.x")[0]!)).toEqual([["color", "colors.mixins.c.css.color"]]);
  });
  it("two rings through one mixin are both named, each at the use that leaves its first mixin", () => {
    const r = compose({ colors: { mixins: { z: { css: { color: "red" } }, a: { use: ["colors.mixins.z"], states: { hover: { use: ["colors.mixins.b"] } }, when: [{ if: { state: "focus" }, use: ["colors.mixins.c"] }] }, b: { use: ["colors.mixins.a"] }, c: { use: ["colors.mixins.a"] } } } });
    expect(r.messages.map((m) => [m.code, m.path])).toEqual([
      ["build.mixin-cycle", "colors.mixins.a.states.hover.use[0]"],
      ["build.mixin-cycle", "colors.mixins.a.when[0].use[0]"],
    ]);
  });
  it("build.axis-unknown: a component mixin's axis the using component lacks (at the use site), a part's own read (at the condition)", () => {
    const r = compose({
      components: {
        mixins: { tone: { when: [{ if: { axis: { tone: "danger" } }, css: { color: "red" } }] } },
        a: { axes: { tone: ["calm", "danger"] }, use: ["components.mixins.tone"] },
        b: { use: ["components.mixins.tone"], when: [{ if: { axis: { size: "sm" } }, css: { padding: 2 } }] },
      },
    });
    expect(r.messages.map((m) => [m.code, m.path])).toEqual([
      ["build.axis-unknown", "components.b.when[0].if.axis.size"],
      ["build.axis-unknown", "components.b.use[0]"],
    ]);
  });
  it("an unknown axis in a part's own if is reported once, where it is written (F3), with the near name", () => {
    const r = compose({ components: { b: { axes: { size: ["sm", "md"] }, when: [{ if: { axis: { sise: "sm" } }, css: { color: "red" }, states: { hover: { css: { color: "blue" } } }, when: [{ if: { state: "focus" }, css: { color: "green" } }] }] } } });
    expect(r.messages.map((m) => [m.code, m.path, m.fix])).toEqual([["build.axis-unknown", "components.b.when[0].if.axis.sise", 'did you mean "size"?']]);
  });
  it("build.part-unknown for a within or has part (P13), with the near name; another component's part is fine", () => {
    const r = compose({ components: { card: { parts: { root: {}, header: {} } }, menu: { parts: { root: {}, item: { when: [{ if: { within: { part: "rot", state: "hover" } }, css: { color: "red" } }, { if: { within: { part: "card.header", state: "hover" } }, css: { color: "blue" } }, { if: { has: { part: "nope" } }, css: { color: "green" } }] } } } } });
    expect(r.messages.map((m) => [m.code, m.path, m.fix])).toEqual([
      ["build.part-unknown", "components.menu.parts.item.when[0].if.within.part", 'did you mean "menu.root"?'],
      ["build.part-unknown", "components.menu.parts.item.when[2].if.has.part", "name one of menu's parts: root, item"],
    ]);
  });
  it("a mixin's depth used in a component without nests: true is condition.nests-only at the use site", () => {
    const r = compose({ components: { mixins: { deep: { when: [{ if: { within: { part: "item", state: "expanded", depth: 2 } }, css: { display: "block" } }] } }, tree: { nests: true, parts: { item: { use: ["components.mixins.deep"] } } }, list: { parts: { item: { use: ["components.mixins.deep"] } } } } });
    expect(r.messages.map((m) => [m.code, m.path])).toEqual([["condition.nests-only", "components.list.parts.item.use[0]"]]);
  });
  it("name.clash: two component/axis pairs, or a mode, printing one attribute", () => {
    const ctx = (modes: R = {}) => ({ ...CONTEXT, modes }) as unknown as Context;
    expect(checkComponentNames({ components: { card: { axes: { "header-kind": ["a"] } }, "card-header": { axes: { kind: ["a"] } } } }, ctx()).map((m) => [m.code, m.path])).toEqual([["name.clash", "components.card-header.axes.kind"]]);
    // a mode from the context: an implied one counts like a declared one
    expect(checkComponentNames({ components: { button: { axes: { size: ["sm"] } } } }, ctx({ "button-size": { values: ["sm", "md"] } })).map((m) => [m.code, m.path, m.problem])).toEqual([["name.clash", "components.button.axes.size", "the axis size of button prints data-button-size, which the mode button-size prints too"]]);
  });
});

// ---- the reference examples: no new error; 08's contributions as its comments say
describe("140b: the examples compose with no error", () => {
  const dir = [process.env["REFRACT_EXAMPLES_DIR"], fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url))].find((c) => c !== undefined && existsSync(join(c, "components")));
  const required = Boolean(process.env["CI"] ?? process.env["REFRACT_EXAMPLES_DIR"]);
  if (!dir && required) it("the examples corpus is found", () => expect.fail("the examples corpus is missing: set REFRACT_EXAMPLES_DIR"));
  const suite = dir ? describe : describe.skip;
  const files = dir ? ["components", "states"].flatMap((d) => readdirSync(join(dir, d)).filter((f) => /^\d\d-.*\.ts$/.test(f)).map((f) => `${d}/${f}`)) : [];
  const OURS = ["build.mixin-cycle", "build.axis-unknown", "build.part-unknown", "condition.use-merge", "name.clash", "condition.nests-only"];
  const load = async (rel: string): Promise<R> => ((await import(/* @vite-ignore */ pathToFileURL(join(dir!, rel)).href)) as R)["default"];
  suite("built for real", () => {
    it.each(files)("%s", async (rel) => {
      const r = await build(structuredClone(await load(rel)), NONE);
      expect(r.messages.filter((m) => OURS.includes(m.code))).toEqual([]);
    });
    it("08: the focus ring is the outline mixin under focusVisible; the elevated card's hover takes raised's shadow", async () => {
      const t = await load("components/08-use-mixins.ts");
      const theme = { format: 2, ...t };
      const r = composeEntries(lowerComponents(theme).entries, theme, { ...CONTEXT, axes: axesRegistry(theme) });
      const button = r.composed.find((c) => c.owner.path === "components.button")!.entries;
      const focus = button.find((e) => conditionKey(e.condition) === key({ state: { all: ["focusVisible"] } }))!;
      expect(focus.declarations.map((d) => d.property)).toEqual(["outlineWidth", "outlineStyle", "outlineOffset", "outlineColor"]);
      const card = r.composed.find((c) => c.owner.path === "components.card")!.entries;
      const hover = card.find((e) => conditionKey(e.condition) === key({ axis: { elevated: "true" }, state: { all: ["hover"] } }))!;
      expect(hover.declarations.map((d) => [d.property, d.source])).toEqual([["boxShadow", "effects.mixins.raised.css.boxShadow"]]);
      const elevated = card.find((e) => conditionKey(e.condition) === key({ axis: { elevated: "true" } }))!;
      expect(elevated.declarations.map((d) => d.source)).toEqual(["effects.mixins.elevated.css.boxShadow"]);
    });
  });
});
