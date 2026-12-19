// M1.T5.S14 (step 156): the printed `at` and `container` forms and the container establishment (ADR 0004 decision 2, ADR 0002 decision 13; Q422, Q427, Q431).
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import type { Condition, Rule } from "@theme-registry/refract/adapter";
import { containerDeclaration, containerRules, printPartRule } from "../src/selectors.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const theme = (extra: R = {}): R => ({
  format: 2,
  breakpoints: { sm: 640, md: 768, lg: 1024 },
  containers: { $sizes: { sm: 320, md: 480 }, card: {} },
  components: { panel: { parts: { root: { container: true }, body: { container: "card" } } } },
  ...extra,
});
const made = async (extra?: R) => (await build(theme(extra) as never, { adapters: [] } as never)).model!;
const rule = (condition: Condition): Rule => ({ owner: { kind: "part", path: "components.panel" }, part: "root", condition, band: "base", order: 0, tier: 0, declarations: [], source: "x" }) as unknown as Rule;
const wrappers = async (c: Condition, extra?: R) => printPartRule(rule(c), (await made(extra)).context, "df")![0]!.wrappers;

describe("rule 1: printed edges and units", () => {
  it("{ max } prints (width < edge), { min, max } a range, { only } runs to the next breakpoint", async () => {
    expect(await wrappers({ at: { max: "md" } })).toEqual(["@media (width < 768px)"]);
    expect(await wrappers({ at: { min: "sm", max: "md" } })).toEqual(["@media (640px <= width < 768px)"]);
    expect(await wrappers({ at: { only: "md" } })).toEqual(["@media (768px <= width < 1024px)"]);
  });
  it("queryUnit em and rem print media at 16px per unit; container thresholds stay px", async () => {
    expect(await wrappers({ at: { min: "md" } }, { queryUnit: "em" })).toEqual(["@media (width >= 48em)"]);
    expect(await wrappers({ at: { max: "sm" } }, { queryUnit: "rem" })).toEqual(["@media (width < 40rem)"]);
    expect(await wrappers({ container: { card: { min: "md" } } }, { queryUnit: "em" })).toEqual(["@container df-card (width >= 480px)"]);
  });
  it("container ranges: max exclusive, only to the next size", async () => {
    expect(await wrappers({ container: { card: { max: "md" } } })).toEqual(["@container df-card (width < 480px)"]);
    expect(await wrappers({ container: { card: { only: "sm" } } })).toEqual(["@container df-card (320px <= width < 480px)"]);
  });
});

describe("L4: one rule holding at and container", () => {
  it("the media is outside, the container inside", async () => {
    expect(await wrappers({ at: { min: "md" }, container: { card: { min: "sm" } } })).toEqual(["@media (width >= 768px)", "@container df-card (width >= 320px)"]);
  });
});

describe("rule 3: a part's at keys print", () => {
  it("at md and at @card/md print the media and the container query, the container inside the media when both are read", async () => {
    const m = await made({ components: { panel: { parts: { root: { container: true, css: { color: "red" }, at: { md: { css: { color: "blue" } }, "@panel/sm": { css: { color: "green" } } } } } } } });
    const rules = m.rules.filter((r) => r.owner.path === "components.panel" && Object.keys(r.condition).length > 0);
    expect(rules.map((r) => printPartRule(r, m.context, "df")![0]!.wrappers)).toEqual([["@media (width >= 768px)"], ["@container df-panel (width >= 320px)"]]);
  });
});

describe("rule 4: establishing a container (Q431)", () => {
  it("the declaration is container: <prefixed name> / <type>", async () => {
    const m = await made({ containers: { $sizes: { sm: 320 }, card: { type: "size" } } });
    expect(containerDeclaration(m.context.containers.find((c) => c.name === "card")!, "df")).toBe("container: df-card / size");
    expect(containerDeclaration(m.context.containers.find((c) => c.name === "panel")!, "")).toBe("container: panel / inline-size");
  });
  it("each establishing part gets the declaration, and the anchor class -cq- follows", async () => {
    const m = await made();
    expect(containerRules(m.context.containers.find((c) => c.name === "panel")!, "df")).toEqual([
      { selector: ".df-panel", declaration: "container: df-panel / inline-size" },
      { selector: ".df-cq-panel", declaration: "container: df-panel / inline-size" },
    ]);
    expect(containerRules(m.context.containers.find((c) => c.name === "card")!, "df").map((r) => r.selector)).toEqual([".df-panel-body", ".df-cq-card"]);
  });
  it("a declared container no part establishes still prints its anchor class; an empty prefix gives cq-<name>", async () => {
    const m = await made({ containers: { $sizes: { sm: 320 }, card: {}, side: {} } });
    expect(containerRules(m.context.containers.find((c) => c.name === "side")!, "")).toEqual([{ selector: ".cq-side", declaration: "container: side / inline-size" }]);
  });
});
