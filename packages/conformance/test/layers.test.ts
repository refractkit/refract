// M1.T6.S16: the layers form without a browser: a stub runner stands in for the engine. It checks the suite's own plumbing (the probes made from the manifest, the oracle, the report, known divergences); the three-engine run is in browser-tests.
import { describe, expect, it } from "vitest";
import { css } from "@refractkit/css";
import { json } from "@refractkit/json";
import { layerLines, layersConformance } from "../src/index.ts";
import type { LayersFixture, LayersObservation, LayersRunner } from "../src/index.ts";
import { conditionsTheme } from "../src/layers-fixtures.ts";

const theme = {
  format: 2,
  modes: { tone: ["plain", "loud"] },
  layout: { spacing: { sm: { base: 8, modes: { tone: { loud: 16 } } } } },
  components: { c: { axes: { kind: ["solid", "soft"] }, parts: { root: { css: { paddingLeft: { ref: "layout.spacing.sm" } }, when: [{ if: { axis: { kind: "soft" } }, css: { paddingTop: "3px" } }] } } } },
};
const fx: LayersFixture = { name: "small", theme };
/** A runner that is a perfect engine: what the model says is what it reads. */
const agree: LayersRunner = async (page) => page.probes.flatMap((p) => Object.entries(p.props).map(([prop, v]): LayersObservation => ({ id: p.id, prop, got: v, want: v, taken: true })));
/** The same, except for one probe's one property. */
const wrongAt = (axes: Record<string, string>, prop: string, got: string): LayersRunner => async (page) =>
  (await agree(page)).map((o) => (o.prop === prop && JSON.stringify(page.probes.find((p) => p.id === o.id)!.context) === JSON.stringify({ axes }) ? { ...o, got } : o));

describe("layersConformance plumbing", () => {
  it("makes a probe per context and reports what it compared", async () => {
    const seen: string[] = [];
    const r = await layersConformance({ adapter: css, fixtures: [fx], run: async (page) => { seen.push(...page.probes.map((p) => p.label)); return agree(page); } });
    expect(layerLines(r)).toEqual([]);
    // the defaults, kind=soft, tone=loud, tone=loud with kind=soft, and the nearest attribute winning (loud outside, plain inside)
    expect(seen.length).toBe(5);
    expect(r.counts["checks"]).toBeGreaterThanOrEqual(6);
    expect(r.skipped.join("\n")).toContain("undeclared");
  });
  it("fails a reading that differs, naming the probe and the property", async () => {
    const r = await layersConformance({ adapter: css, fixtures: [fx], run: wrongAt({ kind: "soft" }, "paddingTop", "0px") });
    expect(layerLines(r)).toHaveLength(1);
    expect(layerLines(r)[0]).toMatch(/^small c\.root .*paddingTop: the engine computes 0px/);
    expect(r.failures[0]).toMatchObject({ part: "c.root", prop: "paddingTop", got: "0px", context: { axes: { kind: "soft" } } });
  });
  it("compares a colour within the token form's tolerance", async () => {
    const colours: LayersFixture = { name: "c", theme: { format: 2, colors: { ink: "oklch(50% 0.1 200)" }, components: { c: { parts: { root: { css: { color: { ref: "colors.ink" } } } } } } } };
    const near: LayersRunner = async (page) => (await agree(page)).map((o) => ({ ...o, got: "oklch(0.5 0.1 200.001)", want: "oklch(0.5 0.1 200)" }));
    const far: LayersRunner = async (page) => (await agree(page)).map((o) => ({ ...o, got: "oklch(0.52 0.1 200)", want: "oklch(0.5 0.1 200)" }));
    expect(layerLines(await layersConformance({ adapter: css, fixtures: [colours], run: near }))).toEqual([]);
    expect(layerLines(await layersConformance({ adapter: css, fixtures: [colours], run: far })).length).toBeGreaterThan(0);
  });
  it("a state the runner could not reach fails the run, naming it", async () => {
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "s", theme: { format: 2, components: { c: { parts: { root: { css: { paddingLeft: "1px" }, states: { hover: { css: { paddingLeft: "2px" } } } } } } } } }], run: async (page) => (await agree(page)).map((o) => (page.probes.find((p) => p.id === o.id)!.interact ? { ...o, forced: false, unreached: "hover: not held" } : o)) });
    expect(layerLines(r)[0]).toContain("a state could not be reached in this engine (hover: not held)");
  });
  it("moves a declared known divergence to known (scope, part, context, property and the observed value), and fails one that no longer happens or computes another value", async () => {
    const known = { part: "c.root", context: { axes: { kind: "soft" } }, property: "paddingTop", got: "0px", why: "pinned" };
    const ok = await layersConformance({ adapter: css, fixtures: [{ ...fx, known: [known] }], run: wrongAt({ kind: "soft" }, "paddingTop", "0px") });
    expect(layerLines(ok)).toEqual([]);
    expect(ok.known).toHaveLength(1);
    const stale = await layersConformance({ adapter: css, fixtures: [{ ...fx, known: [known] }], run: agree });
    expect(layerLines(stale)[0]).toContain("no longer happens");
    const other = await layersConformance({ adapter: css, fixtures: [{ ...fx, known: [known] }], run: wrongAt({ kind: "soft" }, "paddingTop", "9px") });
    expect(layerLines(other).length).toBe(2); // the failure itself, and the declaration nothing equals
  });
  it("reports a build that fails", async () => {
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "broken", theme: { format: 2, nope: 1 } }], run: agree });
    expect(layerLines(r)[0]).toContain("the build failed");
  });
  it("an adapter that does not state cascade: layers is an error, not a note", async () => {
    const r = await layersConformance({ adapter: json as never, fixtures: [fx], run: agree });
    expect(layerLines(r)[0]).toContain('needs "layers"');
  });
});

describe("breakpoints, containers, has and forced colors (M2.1.T3.S3)", () => {
  const conditions: LayersFixture = { name: "conditions", theme: conditionsTheme };
  const probes = async (run: LayersRunner = agree) => {
    const seen: { part: string; context: Record<string, unknown>; emulate: Record<string, unknown> }[] = [];
    const r = await layersConformance({ adapter: css, fixtures: [conditions], run: async (page) => { page.probes.forEach((p) => seen.push({ part: p.part, context: p.context, emulate: { ...page.emulate } })); return run(page); } });
    return { r, seen };
  };
  it("makes a probe per interval edge, container size, descendant and forced-colors page, and names none of the four as unprobed", async () => {
    const { r, seen } = await probes();
    expect(layerLines(r)).toEqual([]);
    // at: one width below and at each edge of bp.root (480, 768, and the literal 1000..1200)
    expect(seen.filter((x) => x.part === "bp.root" && x.emulate["viewportWidth"] !== undefined).map((x) => x.emulate["viewportWidth"])).toEqual([479, 480, 767, 768, 999, 1000, 1199, 1200]);
    // container: below and at each edge, on the root that establishes it (panel.body) and an anchor (tile.root)
    expect(seen.filter((x) => x.part === "panel.body" && x.context["containers"] !== undefined).map((x) => (x.context["containers"] as Record<string, number>)["panel"])).toEqual([319, 320, 479, 480]);
    expect(seen.filter((x) => x.part === "tile.root" && x.context["containers"] !== undefined).map((x) => (x.context["containers"] as Record<string, number>)["panel"])).toEqual([319, 320]);
    // has: with the facts the rule names, and a bare descendant
    expect(seen.filter((x) => x.part === "menu.item" && x.context["has"] !== undefined).map((x) => JSON.stringify(x.context["has"]))).toEqual([
      '{"part":"menu.check","states":["checked"]}', '{"part":"menu.check"}', '{"part":"menu.check","axes":{"tone":"loud"}}',
    ]);
    expect(seen.some((x) => x.part === "menu.check" && x.emulate["forcedColors"] === "active")).toBe(true);
    expect(r.skipped.filter((x) => /breakpoint|container|forced|\bhas\b/i.test(x) && !/token that varies|nested instance/.test(x))).toEqual([]);
  });
  it("a wrong reading at a width, in a container, beside a descendant or under forced colors fails, naming the part, the condition and the property", async () => {
    const wrongWhere = (match: (c: Record<string, unknown>, emulate: unknown) => boolean, prop: string): LayersRunner => async (page) =>
      (await agree(page)).map((o) => { const p = page.probes.find((x) => x.id === o.id)!; return o.prop === prop && match(p.context, page.emulate) ? { ...o, got: "77px" } : o; });
    const cases: [string, LayersRunner, RegExp][] = [
      ["at", wrongWhere((c) => c["width"] === 767, "paddingTop"), /bp\.root .*"width":767.*paddingTop/],
      ["container", wrongWhere((c) => (c["containers"] as Record<string, number> | undefined)?.["panel"] === 479, "paddingTop"), /panel\.body .*"containers":\{"panel":479\}.*paddingTop/],
      ["has", wrongWhere((c) => (c["has"] as { states?: string[] } | undefined)?.states?.[0] === "checked", "paddingTop"), /menu\.item .*"has":\{"part":"menu\.check","states":\["checked"\]\}.*paddingTop/],
      ["forced colors", wrongWhere((c) => c["env"] === "forced-colors", "outlineWidth"), /menu\.check .*"env":"forced-colors".*outlineWidth/],
    ];
    for (const [kind, run, re] of cases) {
      const { r } = await probes(run);
      expect(layerLines(r).some((l) => re.test(l)), kind + "\n" + layerLines(r).join("\n")).toBe(true);
    }
  });
  it("a runner that cannot emulate forced colors says so, naming the engine: skipped, not passed or failed", async () => {
    const none: LayersRunner = async (page) => (await agree(page)).map((o) => (page.emulate?.forcedColors === "active" ? { ...o, skip: "forced colors: toy does not emulate forced-colors: active" } : o));
    const { r } = await probes(none);
    expect(layerLines(r)).toEqual([]);
    expect(r.skipped.some((x) => /forced colors: toy does not emulate/.test(x))).toBe(true);
  });
});

describe("parts the oracle cannot name or fully model are skipped, counted by reason", () => {
  const seenParts = async (theme: Record<string, unknown>): Promise<{ parts: Set<string>; counts: Record<string, number> }> => {
    const parts = new Set<string>();
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "s", theme }], run: async (page) => { page.probes.forEach((p) => parts.add(p.part)); return agree(page); } });
    expect(layerLines(r)).toEqual([]);
    return { parts, counts: r.counts };
  };
  it("an instance part is not read (the model holds the parent's layer on the nested root, not a part of that name)", async () => {
    const { parts, counts } = await seenParts({
      format: 2,
      components: { b: { parts: { root: { element: "button", css: { paddingLeft: "1px" } } } }, r: { parts: { root: { css: { paddingLeft: "2px" } }, item: { instance: "b", css: { marginTop: "auto" } } } } },
    });
    expect([...parts].some((p) => p.startsWith("b."))).toBe(true);
    expect([...parts].some((p) => p === "r.item")).toBe(false);
    expect(Object.keys(counts).some((k) => k.startsWith("skipped:an instance part"))).toBe(true);
  });
  it("a part with a within read that has is not read (the oracle's ancestors carry no descendants)", async () => {
    const { parts, counts } = await seenParts({
      format: 2,
      components: { w: { parts: { root: { css: { paddingLeft: "1px" } }, box: { css: { paddingLeft: "2px" }, when: [{ if: { within: { part: "root", has: { state: "checked" } } }, css: { paddingLeft: "3px" } }] }, plain: { css: { paddingLeft: "4px" } } } } },
    });
    expect(parts.has("w.box")).toBe(false);
    expect(parts.has("w.plain")).toBe(true);
    expect(Object.keys(counts).some((k) => k.startsWith("skipped:a part with a within read with has (the oracle does not model it)"))).toBe(true);
  });
});

describe("pageSize", () => {
  it("splits the probes over pages of at most pageSize, every probe read once, the body probe kept with its page", async () => {
    const sizes: number[] = [];
    const bodies: string[] = [];
    const run: LayersRunner = async (page) => { sizes.push(page.probes.length); bodies.push(page.html.match(/<body([^>]*)>/)![1]!); return agree(page); };
    const all = await layersConformance({ adapter: css, fixtures: [{ ...fx, theme: { ...theme, globals: { elements: { body: { css: { lineHeight: "1.4" } } } } } }], run, pageSize: 2 });
    expect(layerLines(all)).toEqual([]);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(2);
    expect(sizes.length).toBeGreaterThan(2);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(all.counts["probes"]);
    expect(bodies.filter((b) => b.includes("data-lc")).length).toBe(1);
    const one = await layersConformance({ adapter: css, fixtures: [fx], run: agree });
    // the same theme without the extra global: every check of the plain run is made at the small page size too
    const small = await layersConformance({ adapter: css, fixtures: [fx], run: agree, pageSize: 2 });
    expect(small.counts["checks"]).toBe(one.counts["checks"]);
    expect(small.counts["pages"]!).toBeGreaterThan(one.counts["pages"]!);
  });
});

describe("a reading the page marks as not comparable", () => {
  it("is counted under its reason and not compared; an empty part is skipped, not a failure", async () => {
    const t = { format: 2, components: { c: { parts: { root: { css: { width: "2px" } }, empty: {} } } } };
    const skipping: LayersRunner = async (page) => (await agree(page)).map((o) => ({ ...o, got: "9px", skip: "a size that follows the layout" }));
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "k", theme: t }], run: skipping });
    expect(layerLines(r)).toEqual([]);
    expect(r.counts["skipped:a size that follows the layout"]).toBeGreaterThan(0);
    expect(r.counts["skipped:an empty part (no rules in the model, nothing printed)"]).toBe(1);
  });
});

describe("cellsPerPart", () => {
  const big = {
    format: 2,
    modes: { tone: ["plain", "loud"], density: ["roomy", "tight"] },
    components: { c: { axes: { kind: ["solid", "soft"] }, parts: { root: { css: { paddingLeft: "1px" }, states: { hover: { css: { paddingLeft: "2px" } }, pressed: { css: { paddingLeft: "3px" } } } } } } },
  };
  it("reads the default context first, and every mode value, axis value, state and pair of states at least once, whatever the cap", async () => {
    const ctx: string[] = [];
    const run: LayersRunner = async (page) => { page.probes.forEach((p) => ctx.push(JSON.stringify(p.context))); return agree(page); };
    const all = await layersConformance({ adapter: css, fixtures: [{ name: "b", theme: big }], run: agree });
    const capped = await layersConformance({ adapter: css, fixtures: [{ name: "b", theme: big, cellsPerPart: 2 }], run });
    expect(layerLines(capped)).toEqual([]);
    expect(ctx[0]).toBe("{}");
    for (const want of ['"tone":"loud"', '"density":"tight"', '"kind":"soft"', '"hover"', '"pressed"', '"hover","pressed"']) expect(ctx.some((c) => c.includes(want)), want).toBe(true);
    expect(capped.counts["probes"]!).toBeLessThan(all.counts["probes"]!);
    expect(capped.counts["probes"]! + capped.counts["skipped:contexts not read (cellsPerPart 2)"]!).toBe(all.counts["probes"]);
  });
  it("a cap above the number of contexts reads them all", async () => {
    const all = await layersConformance({ adapter: css, fixtures: [{ name: "b", theme: big }], run: agree });
    const same = await layersConformance({ adapter: css, fixtures: [{ name: "b", theme: big, cellsPerPart: 100000 }], run: agree });
    expect(same.counts["probes"]).toBe(all.counts["probes"]);
  });
});

describe("a shorthand a longhand overrides", () => {
  it("keeps `border` when only borderRadius is set beside it, drops it when borderWidth overrides it", async () => {
    const t = { format: 2, components: { s: { axes: { boxed: [true] }, parts: { root: { css: { border: 0, borderRadius: "3px" }, when: [{ if: { axis: { boxed: true } }, css: { borderWidth: "2px" } }] } } } } };
    const seen: string[] = [];
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "b", theme: t }], run: async (page) => { page.probes.forEach((p) => seen.push(`${JSON.stringify(p.context)}:${Object.keys(p.props).includes("border")}`)); return agree(page); } });
    expect(layerLines(r)).toEqual([]);
    expect(seen).toContain("{}:true");
    expect(seen.filter((x) => x.includes("boxed"))).toEqual([expect.stringMatching(/:false$/)]);
  });
});
