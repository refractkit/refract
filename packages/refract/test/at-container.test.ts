// M1.T5.S14 (step 156): the `at` and `container` rules of ADR 0004 decisions 2, 4, 7 (Q422, Q425, Q431–Q433), one test per rule. Printed forms are refract-css's.
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const BASE: R = { format: 2, breakpoints: { sm: 640, md: 768, lg: 1024 }, containers: { $sizes: { sm: 320, md: 480 }, card: {} } };
const run = (theme: R) => build({ ...BASE, ...theme } as never, NONE);
const tie = async (...conds: R[]) => (await run({ components: { b: { when: conds.map((c, i) => ({ if: c, css: { color: `#00000${i}` } })) } } })).messages.filter((m) => m.code === "cascade.overlap");

describe("rule 1: upper-exclusive ranges (Q422)", () => {
  it("the model keeps the range as written; { only } stays as written", async () => {
    const r = await run({ components: { b: { when: [{ if: { at: { max: "md" } }, css: { color: "red" } }, { if: { at: { only: "sm" } }, css: { width: 1 } }] } } });
    expect(r.model!.rules.filter((x) => x.condition.at).map((x) => x.condition.at)).toEqual([{ max: "md" }, { only: "sm" }]);
    expect(r.model!.context.breakpoints.map((b) => b.px)).toEqual([640, 768, 1024]);
  });
  it("queryUnit is carried (px by default) for media; container sizes are px in the model", async () => {
    expect((await run({})).model!.context.queryUnit).toBe("px");
    const r = await run({ queryUnit: "rem", containers: { card: { sizes: { sm: "20rem" } } } });
    expect([r.model!.context.queryUnit, r.model!.context.containers.find((c) => c.name === "card")!.sizes["sm"]!.unit]).toEqual(["rem", "px"]);
  });
});

describe("rule 2 and 3: part keys lower to conditions (Q425, Q431, Q433)", () => {
  it("at: { md } and at: { '@card/md' } on a part become an `at` min and a `container` min", async () => {
    const r = await run({ components: { b: { parts: { root: { css: { color: "red" }, at: { md: { css: { color: "blue" } }, "@card/md": { css: { color: "green" } } } } } } } });
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(r.model!.rules.filter((x) => x.owner.path === "components.b").map((x) => x.condition)).toEqual([{}, { at: { min: "md" } }, { container: { card: { min: "md" } } }]);
  });
  it("container sorts after at: the container rule has the later order (Q433)", async () => {
    const r = await run({ components: { b: { parts: { root: { css: { color: "red" }, at: { "@card/md": { css: { color: "green" } }, md: { css: { color: "blue" } } } } } } } });
    const o = (k: string) => r.model!.rules.find((x) => x.condition[k as "at"] !== undefined)!.order;
    expect(o("at")).toBeLessThan(o("container"));
    expect(r.messages.filter((m) => m.code === "cascade.overlap")).toEqual([]);
  });
});

describe("rule 4: container: true (Q431)", () => {
  it("names a container after the component, on the shared $sizes, and records the establishing part", async () => {
    const r = await run({ containers: { $sizes: { sm: 320, md: 480 } }, components: { panel: { parts: { root: { container: true }, body: {} } } } });
    const c = r.model!.context.containers.find((x) => x.name === "panel")!;
    expect([c.type, Object.keys(c.sizes), c.establishedBy]).toEqual(["inline-size", ["sm", "md"], [{ component: "panel", part: "root", source: "components.panel.parts.root.container" }]]);
  });
  it("a named container records its establisher; the one-part shorthand is the root", async () => {
    const r = await run({ components: { a: { container: "card" }, b: { parts: { root: {}, body: { container: "card" } } } } });
    expect(r.model!.context.containers.find((x) => x.name === "card")!.establishedBy!.map((e) => `${e.component}.${e.part}`)).toEqual(["a.root", "b.body"]);
  });
});

describe("rule 5: warnings (Q432)", () => {
  it("a part that queries the container it establishes warns, once", async () => {
    const r = await run({ components: { b: { parts: { root: { container: "card", css: { color: "red" }, at: { "@card/md": { css: { color: "blue" } } } }, body: { at: { "@card/md": { css: { color: "blue" } } } } } } } });
    const w = r.messages.filter((m) => m.code === "cascade.own-container");
    expect(w.map((m) => [m.level, m.path])).toEqual([["warning", "components.b.parts.root.at[\"@card/md\"]"]]);
    expect(w[0]!.problem).toContain("nearest outer card");
  });
  it("a size container whose establishing part sets no height warns; a height silences it", async () => {
    const t = (css: R) => run({ containers: { card: { type: "size", sizes: { sm: 320 } } }, components: { b: { parts: { root: { container: "card", css } } } } });
    const w = (await t({ color: "red" })).messages.filter((m) => m.code === "cascade.container-height");
    expect(w.map((m) => [m.level, m.path])).toEqual([["warning", "components.b.parts.root.container"]]);
    expect((await t({ height: 10 })).messages.filter((m) => m.code === "cascade.container-height")).toEqual([]);
  });
  it("an inline-size container never warns about height", async () => {
    const r = await run({ components: { b: { parts: { root: { container: "card", css: { color: "red" } } } } } });
    expect(r.messages.filter((m) => m.code === "cascade.container-height")).toEqual([]);
  });
});

describe("fix round: the container checks (Q921, Q923)", () => {
  const SIZE = { containers: { card: { type: "size", sizes: { sm: 320, md: 480 } } } };
  const part = (root: R, extra: R = {}) => run({ ...SIZE, ...extra, components: { b: { parts: { root: { container: "card", ...root }, ...(extra["parts"] ?? {}) } } } });
  const codes = (r: { messages: { code: string; problem: string; fix?: string }[] }, c: string) => r.messages.filter((m) => m.code === c);
  it("M1: a pseudo-element rule neither queries the container nor gives the part a height", async () => {
    const r = await part({ css: { color: "red" }, pseudo: { before: { css: { height: 4, content: '""' }, when: [{ if: { container: { card: "md" } }, css: { color: "blue" } }] } } });
    expect(codes(r, "cascade.own-container")).toEqual([]);
    expect(codes(r, "cascade.container-height")).toHaveLength(1);
  });
  it("M2: a used mixin's height silences the warning; its container query on the establishing part warns", async () => {
    const mixins = { colors: { mixins: { tall: { css: { blockSize: 10 } }, wide: { at: { "@card/md": { css: { color: "blue" } } } } } } };
    expect(codes(await part({ use: ["colors.mixins.tall"] }, mixins), "cascade.container-height")).toEqual([]);
    const w = codes(await part({ use: ["colors.mixins.wide"] }, mixins), "cascade.own-container");
    expect(w).toHaveLength(1);
  });
  it.each([["aspectRatio", "1 / 1"], ["minBlockSize", 10], ["containIntrinsicSize", "auto 100px"], ["inset", 0], ["insetBlock", 0], ["minHeight", 10]])("M3: %s counts as a height", async (p, v) => {
    expect(codes(await part({ css: { [p]: v } }), "cascade.container-height")).toEqual([]);
  });
  it("M3: top with bottom counts, one alone does not, and auto counts for nothing", async () => {
    expect(codes(await part({ css: { top: 0, bottom: 0 } }), "cascade.container-height")).toEqual([]);
    expect(codes(await part({ css: { top: 0 } }), "cascade.container-height")).toHaveLength(1);
    const a = codes(await part({ css: { height: "auto" } }), "cascade.container-height");
    expect(a).toHaveLength(1);
    expect(a[0]!.problem).toContain("may collapse to no height unless its parent sizes it");
    expect(a[0]!.fix).toContain("silence");
  });
  it("L5: the one-part shorthand's own-container fix says to add parts or establish it on an outer component", async () => {
    const r = await run({ components: { b: { container: "card", at: { "@card/md": { css: { color: "blue" } } } } } });
    expect(codes(r, "cascade.own-container")[0]!.fix).toBe("add parts and query it from an inner part, or establish the container on an outer component");
  });
  it("Q923: container, containerType and containerName in css of an establishing part are an error", async () => {
    for (const p of ["container", "containerType", "containerName"]) {
      const r = await run({ components: { b: { parts: { root: { container: true, css: { [p]: "x" } } } } } });
      const e = r.messages.filter((m) => m.code === "name.clash");
      expect([e.length, e[0]?.level, e[0]?.problem.includes("the build writes")]).toEqual([1, "error", true]);
    }
    expect((await run({ components: { b: { parts: { root: { css: { containerType: "size" } } } } } })).messages.filter((m) => m.code === "name.clash")).toEqual([]);
  });
});

describe("L1: a class that equals a container's anchor class is a name clash (Q922)", () => {
  it("component cq with part card, and component cq-card, against the container card", async () => {
    for (const comps of [{ cq: { parts: { root: {}, card: {} } } }, { "cq-card": {} }]) {
      const e = (await run({ components: comps })).messages.filter((m) => m.code === "name.clash");
      expect(e).toHaveLength(1);
      expect(e[0]!.problem).toContain("containers.card");
      expect(e[0]!.problem).toMatch(/components\.cq/);
    }
  });
});

describe("rule 6: real range intersection (Q422)", () => {
  it("at: { max: sm } and { min: md } never overlap; { max: md } and { min: sm } do", async () => {
    expect(await tie({ at: { max: "sm" } }, { at: "md" })).toEqual([]);
    expect(await tie({ at: { max: "md" } }, { at: "sm" })).toHaveLength(1);
  });
  it("at: md against { max: md } never overlaps (the edge is exclusive); against { max: lg } it does", async () => {
    expect(await tie({ at: "md" }, { at: { max: "md" } })).toEqual([]);
    expect(await tie({ at: "md" }, { at: { max: "lg" } })).toHaveLength(1);
  });
  it("container ranges follow the same rule", async () => {
    expect(await tie({ container: { card: "md" } }, { container: { card: { max: "md" } } })).toEqual([]);
    expect(await tie({ container: { card: "sm" } }, { container: { card: { max: "md" } } })).toHaveLength(1);
  });
});
