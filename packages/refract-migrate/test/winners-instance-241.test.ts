// Step 241 (M1.T7.S20, Q1358, Q1360): the parent's instance layer against the nested component's own root rules. 0.1 printed both classes on one element (the more specific rule won, then the one printed later, and
// the components in the theme's order); 0.2 prints the layer after the child's parts in each band, every condition in `:where()`, so in one band the layer wins. Each case is one rule list as 0.1's plan holds it plus the 0.2 theme core builds.
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { compareWinners, migrate } from "../src/index.ts";
import type { PlanRule, WinnerPlan } from "../src/types.ts";

type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let idx = 0;
const rule = (part: string, cond: Dict, css: Dict, order?: number): PlanRule => ({ part, recipe: 0, cond, css, vars: {}, from: ["components", "recipes", "c", String(idx)], idx: idx++, ...(order !== undefined && { order }) });
const rail = (rules: PlanRule[], axes: WinnerPlan["axes"] = {}): WinnerPlan => ({ component: "rail", parts: ["root", "header"], single: false, axes, variants: {}, rules, instances: { header: "railheader" } });
const railheader = (rules: PlanRule[], axes: WinnerPlan["axes"] = {}, parts = ["root"]): WinnerPlan => ({ component: "railheader", parts, single: parts.length === 1, axes, variants: {}, rules });
const COL = { collapsed: { values: [true as const] } };
async function run(layer: Dict, childDef: Dict, plans: WinnerPlan[], railDef: Dict = {}): Promise<ReturnType<typeof compareWinners>> {
  const raw = { format: 2, components: { rail: { ...railDef, parts: { root: { css: { display: "flex" } }, header: { instance: "railheader", ...layer } } }, railheader: childDef } };
  const b = await build(raw as never, { prefix: "t", adapters: [] } as never, { json: true, adapters: [] } as never);
  expect(b.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return compareWinners(plans, raw, b.model, new Set());
}
const changed = (items: Awaited<ReturnType<typeof run>>): Awaited<ReturnType<typeof run>> => items.filter((i) => i.kind === "changed-winner" && i.what.includes("instance layer ("));
const checks = (items: Awaited<ReturnType<typeof run>>): Awaited<ReturnType<typeof run>> => items.filter((i) => i.kind === "check" && i.what.includes("the instance layer on"));

describe("241: instance layers against the nested root rules", () => {
  const layer = { css: { width: "auto" } };
  it("the child is declared after the parent: its base wins in 0.1, the layer in 0.2: one item naming both", async () => {
    const p = rail([rule("root", {}, { display: "flex" }), rule("header", {}, { width: "auto" })]);
    const c = railheader([rule("root", {}, { width: "208px" })]);
    const items = changed(await run(layer, { css: { width: "208px" } }, [p, c]));
    expect(items).toHaveLength(1);
    expect(items[0]!.path).toBe("components.rail.parts.header");
    expect(items[0]!.what).toContain("0.1: 208px from railheader's base");
    expect(items[0]!.what).toContain("0.2: auto from rail's instance layer");
    expect(items[0]!.what).toContain("components.railheader");
    expect(items[0]!.fix).toBe("to keep 0.1's look, remove width from the instance layer (components.rail.parts.header), from its base css and from every state or when entry that sets it");
    expect(items[0]!.longhands).toEqual(["width"]);
  });
  it("the child is declared before the parent: both versions agree, no item", async () => {
    const p = rail([rule("header", {}, { width: "auto" })]);
    const c = railheader([rule("root", {}, { width: "208px" })]);
    expect(changed(await run(layer, { css: { width: "208px" } }, [c, p]))).toEqual([]);
  });
  it("the layer's hover over a plain child base: the layer won in both: no item", async () => {
    const p = rail([rule("header", { state: "hover" }, { width: "auto" }, 40)]);
    const c = railheader([rule("root", {}, { width: "208px" })]);
    const items = await run({ states: { hover: { css: { width: "auto" } } } }, { css: { width: "208px" } }, [p, c]);
    expect(changed(items)).toEqual([]);
    expect(checks(items)).toHaveLength(1);
    expect(checks(items)[0]!.what).toContain("1 pair of rules that read different states");
  });
  it("the same state on both sides (layer hover red, later child hover blue): 0.1 shows blue, 0.2 red: one item (fails when the layer's value is read from the base block only)", async () => {
    const p = rail([rule("header", {}, { color: "black" }), rule("header", { state: "hover" }, { color: "red" }, 40)]);
    const c = railheader([rule("root", {}, { color: "black" }), rule("root", { state: "hover" }, { color: "blue" }, 40)]);
    const items = changed(await run({ css: { color: "black" }, states: { hover: { css: { color: "red" } } } }, { css: { color: "black" }, states: { hover: { css: { color: "blue" } } } }, [p, c]));
    expect(items).toHaveLength(1);
    expect(items[0]!.what).toContain("0.1: blue from railheader's hover");
    expect(items[0]!.what).toContain("0.2: red from rail's instance layer (hover)");
    expect(items[0]!.sets).toEqual(["hover"]);
  });
  it("equal values: no item", async () => {
    const p = rail([rule("header", {}, { width: "208px" })]);
    const c = railheader([rule("root", {}, { width: "208px" })]);
    expect(changed(await run({ css: { width: "208px" } }, { css: { width: "208px" } }, [p, c]))).toEqual([]);
  });
  it("a layer shorthand against a later child longhand, and the reverse: each listed, by longhand", async () => {
    const a = changed(await run({ css: { padding: "4px" } }, { css: { paddingInline: "8px" } }, [rail([rule("header", {}, { padding: "4px" })]), railheader([rule("root", {}, { paddingInline: "8px" })])]));
    expect(a).toHaveLength(1);
    expect(a[0]!.longhands).toContain("paddingInlineStart");
    expect(a[0]!.longhands).not.toContain("paddingTop");
    expect(a[0]!.what).toContain("0.1: 8px");
    expect(a[0]!.what).toContain("0.2: 4px");
    const b = changed(await run({ css: { paddingInline: "4px" } }, { css: { padding: "8px" } }, [rail([rule("header", {}, { paddingInline: "4px" })]), railheader([rule("root", {}, { padding: "8px" })])]));
    expect(b).toHaveLength(1);
    expect(b[0]!.what).toContain("0.1: 8px");
    expect(b[0]!.what).toContain("0.2: 4px");
  });
  it("the layer's own axis rule against the later child base (b2bean collapsed 43px against 208px): listed beside the base item, the fix names both", async () => {
    const def = { axes: { collapsed: [true] } };
    const p = rail([rule("header", {}, { width: "auto" }), rule("header", { axis: { collapsed: true } }, { width: "43px" })], COL);
    const c = railheader([rule("root", {}, { width: "208px" })]);
    const items = changed(await run({ css: { width: "auto" }, when: [{ if: { axis: { collapsed: true } }, css: { width: "43px" } }] }, { css: { width: "208px" } }, [p, c], def));
    expect(items).toHaveLength(2);
    const ax = items.find((i) => i.what.includes("rail: collapsed"))!;
    expect(ax.what).toContain("0.1: 208px");
    expect(ax.what).toContain("0.2: 43px from rail's instance layer (collapsed)");
    expect(ax.fix).toContain("from its base css and from every state or when entry");
  });
  it("the child's own axis rule on its root, later than the layer: 0.1 shows 44px, 0.2 the layer's auto", async () => {
    const p = rail([rule("header", {}, { width: "auto" })]);
    const c = railheader([rule("root", {}, { display: "flex" }), rule("root", { axis: { collapsed: true } }, { width: "44px" })], COL);
    const items = changed(await run(layer, { axes: COL, css: { display: "flex" }, when: [{ if: { axis: { collapsed: true } }, css: { width: "44px" } }] }, [p, c]));
    expect(items).toHaveLength(1);
    expect(items[0]!.what).toContain("railheader: collapsed");
    expect(items[0]!.what).toContain("0.1: 44px from railheader's collapsed");
    expect(items[0]!.what).toContain("0.2: auto");
  });
  it("a layer value the written theme does not hold (edited): no item, one check line", async () => {
    const p = rail([rule("header", {}, { width: "auto" })]);
    const c = railheader([rule("root", {}, { width: "208px" })]);
    const items = await run({ css: { width: "100%" } }, { css: { width: "208px" } }, [p, c]);
    expect(changed(items)).toEqual([]);
    expect(checks(items)).toHaveLength(1);
    expect(checks(items)[0]!.what).toContain("1 winning declaration the written theme does not hold as 0.1 had it");
  });
  it("the child's edited value is checked as well", async () => {
    const p = rail([rule("header", {}, { width: "auto" })]);
    const c = railheader([rule("root", {}, { width: "208px" })]);
    const items = await run(layer, { css: { width: "auto" } }, [p, c]);
    expect(changed(items)).toEqual([]);
    expect(checks(items)).toHaveLength(1);
  });
  it("the child's root is read by name, not as the first part", async () => {
    const p = rail([rule("header", {}, { width: "auto" })]);
    const c = railheader([rule("icon", {}, { width: "1px" }), rule("root", {}, { width: "208px" })], {}, ["icon", "root"]);
    const items = changed(await run(layer, { parts: { root: { css: { width: "208px" } }, icon: { css: { width: "1px" } } } }, [p, c]));
    expect(items).toHaveLength(1);
    expect(items[0]!.what).toContain("0.1: 208px");
  });
  it("a rule that reads within is counted in the check line, not compared", async () => {
    const p = rail([rule("header", {}, { width: "auto" })]);
    const c = railheader([rule("root", {}, { width: "208px" }), rule("root", { within: { part: "root", state: "hover" } }, { width: "1px" })]);
    const items = await run(layer, { css: { width: "208px" } }, [p, c]);
    expect(checks(items)[0]!.what).toContain("1 pair where a rule reads within, has, at, mode or env");
  });
});

describe("241: through migrate's components pass", () => {
  it("an instances line of the map reaches the plan, and the layer against the later child is listed", async () => {
    const old = { components: { recipes: { rail: { root: { css: { display: "flex" } }, header: { css: { width: "auto" } } }, railheader: { root: { css: { width: "208px" } } } } } };
    const r = migrate(old, { axes: { rail: { root: "root", instances: { header: "railheader" } }, railheader: { root: "root" } } as never });
    const plan = r.winners.find((w) => w.component === "rail")!;
    expect(plan.instances).toEqual({ header: "railheader" });
    const b = await build(r.raw as never, { prefix: "t", adapters: [] } as never, { json: true, adapters: [] } as never);
    const items = changed(compareWinners(r.winners, r.raw, b.model, new Set()));
    expect(items).toHaveLength(1);
    expect(items[0]!.what).toContain("0.1: 208px");
    expect(items[0]!.what).toContain("0.2: auto");
  });
});
