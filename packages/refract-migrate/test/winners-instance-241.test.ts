// Step 241 (M1.T7.S20, Q1358): the parent's instance layer against the nested component's own base. 0.1 printed both classes at equal specificity, the later component's winning; 0.2 prints the layer last.
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { compareWinners } from "../src/index.ts";
import type { PlanRule, WinnerPlan } from "../src/types.ts";

type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let idx = 0;
const rule = (part: string, cond: Dict, css: Dict, order?: number): PlanRule => ({ part, recipe: 0, cond, css, vars: {}, from: ["components", "recipes", "c", String(idx)], idx: idx++, ...(order !== undefined && { order }) });
const rail = (rules: PlanRule[]): WinnerPlan => ({ component: "rail", parts: ["root", "header"], single: false, axes: {}, variants: {}, rules, instances: { header: "railheader" } });
const railheader = (rules: PlanRule[]): WinnerPlan => ({ component: "railheader", parts: ["root"], single: true, axes: {}, variants: {}, rules });
async function run(layer: Dict, plans: WinnerPlan[]): Promise<ReturnType<typeof compareWinners>> {
  const raw = { format: 2, components: { rail: { parts: { root: { css: { display: "flex" } }, header: { instance: "railheader", ...layer } } }, railheader: { css: { width: "208px" } } } };
  const b = await build(raw as never, { prefix: "t", adapters: [] } as never, { json: true, adapters: [] } as never);
  expect(b.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return compareWinners(plans, raw, b.model, new Set()).filter((i) => i.kind === "changed-winner");
}
describe("241: instance layers against the nested base", () => {
  const layer = { css: { width: "auto" } };
  it("the child is declared after the parent: its base wins in 0.1, the layer in 0.2: one item naming both", async () => {
    const p = rail([rule("root", {}, { display: "flex" }), rule("header", {}, { width: "auto" })]);
    const c = railheader([rule("root", {}, { width: "208px" })]);
    const items = await run(layer, [p, c]);
    expect(items).toHaveLength(1);
    expect(items[0]!.path).toBe("components.rail.parts.header");
    expect(items[0]!.what).toContain("0.1: 208px from railheader's base");
    expect(items[0]!.what).toContain("0.2: auto from rail's instance layer");
    expect(items[0]!.fix).toBe("to keep 0.1's look, remove width from the instance layer (components.rail.parts.header)");
    expect(items[0]!.longhands).toEqual(["width"]);
  });
  it("the child is declared before the parent: both versions agree, no item", async () => {
    const p = rail([rule("root", {}, { display: "flex" }), rule("header", {}, { width: "auto" })]);
    const c = railheader([rule("root", {}, { width: "208px" })]);
    expect(await run(layer, [c, p])).toEqual([]);
  });
  it("the layer's hover over a plain child base: the layer won in both, no item", async () => {
    const hover = { states: { hover: { css: { width: "auto" } } } };
    const p = rail([rule("root", {}, { display: "flex" }), rule("header", { state: "hover" }, { width: "auto" }, 40)]);
    const c = railheader([rule("root", {}, { width: "208px" })]);
    expect(await run(hover, [p, c])).toEqual([]);
  });
  it("equal values: no item", async () => {
    const p = rail([rule("header", {}, { width: "208px" })]);
    const c = railheader([rule("root", {}, { width: "208px" })]);
    expect(await run({ css: { width: "208px" } }, [p, c])).toEqual([]);
  });
});
