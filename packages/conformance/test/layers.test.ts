// M1.T6.S16: the layers form without a browser: a stub runner stands in for the engine. It checks the suite's own plumbing (the probes made from the manifest, the oracle, the report, known divergences); the three-engine run is in browser-tests.
import { describe, expect, it } from "vitest";
import { css } from "@refractkit/css";
import { json } from "@refractkit/json";
import { build } from "@refractkit/core/build";
import { DEFAULT_WIDTH, layerLines, layersConformance } from "../src/index.ts";
import type { LayersFixture, LayersObservation, LayersRunner } from "../src/index.ts";
import { conditionsTheme, utilitiesTheme } from "../src/layers-fixtures.ts";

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
    expect(seen.filter((x) => x.part === "bp.root" && x.emulate["viewportWidth"] !== undefined && x.context["states"] === undefined && x.context["modes"] === undefined).map((x) => x.emulate["viewportWidth"])).toEqual([479, 480, 767, 768, 999, 1000, 1199, 1200]);
    // container: below and at each edge, on the root that establishes it (panel.body) and an anchor (tile.root)
    expect(seen.filter((x) => x.part === "panel.body" && x.context["containers"] !== undefined).map((x) => (x.context["containers"] as Record<string, number>)["panel"]!).sort((a, b) => a - b)).toEqual([319, 320, 479, 480]);
    expect(seen.filter((x) => x.part === "tile.root" && x.context["containers"] !== undefined).map((x) => (x.context["containers"] as Record<string, number>)["panel"]!).sort((a, b) => a - b)).toEqual([319, 320]);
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
      ["at", wrongWhere((c) => (c["emulate"] as { viewportWidth?: number } | undefined)?.viewportWidth === 767, "paddingTop"), /bp\.root .*"viewportWidth":767.*paddingTop/],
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

describe("review fixes of step 105 (M2.1.T3.S3, 105b)", () => {
  type Seen = { part: string; context: Record<string, any>; props: Record<string, string>; id: string; emulate: Record<string, unknown>; sized?: readonly { id: string; name: string; width: number }[]; html: string }; // eslint-disable-line @typescript-eslint/no-explicit-any
  const run = async (theme: Record<string, unknown>, runner: LayersRunner = agree) => {
    const seen: Seen[] = [];
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "t", theme }], run: async (page) => { page.probes.forEach((p) => seen.push({ part: p.part, context: p.context, props: { ...p.props }, id: p.id, emulate: { ...page.emulate }, ...(p.sized && { sized: p.sized }), html: page.html })); return runner(page); } });
    return { r, seen };
  };
  const skippedText = (r: { skipped: string[] }): string => r.skipped.join("\n");

  it("1: the conditions fixture builds with no build.axis-not-carried warning, and a has on an axis the descendant does not carry is skipped with its reason", async () => {
    const built = await build(conditionsTheme as never, { prefix: "df", adapters: [{ use: css }] } as never);
    expect(built.messages.filter((m) => m.code === "build.axis-not-carried")).toEqual([]);
    const { seen } = await run(conditionsTheme);
    expect(seen.some((x) => x.part === "menu.item" && JSON.stringify(x.context["has"]) === '{"part":"menu.check","axes":{"tone":"loud"}}')).toBe(true);
    // the axis is carried by the root, the rule reads it on the check: the attribute is never there
    const notCarried = { format: 2, components: { m: { axes: { tone: ["plain", "loud"] }, parts: { root: {}, item: { css: { paddingTop: "1px" }, when: [{ if: { has: { part: "check", axis: { tone: "loud" } } }, css: { paddingTop: "2px" } }] }, check: {} } } } };
    const r = await run(notCarried);
    expect(r.seen.some((x) => x.context["has"] !== undefined && JSON.stringify(x.context["has"]).includes("tone"))).toBe(false);
    expect(skippedText(r.r)).toMatch(/a has on an axis the descendant does not carry \(m\.check tone\)/);
  });
  it("2: the edges of a conjunction are read where the rest of the rule holds (a mode, a state), so a wrong edge fails", async () => {
    const { seen } = await run(conditionsTheme);
    const at = (pred: (x: Seen) => boolean) => seen.filter((x) => x.part === "bp.root" && pred(x));
    const loud = at((x) => JSON.stringify(x.context["modes"]) === '[{"tone":"loud"}]' && x.emulate["viewportWidth"] !== undefined);
    expect(loud.map((x) => x.emulate["viewportWidth"]).sort()).toEqual([767, 768]);
    expect(loud.map((x) => x.props["marginTop"]).sort()).toEqual(["0px", "11px"]);
    const checked = at((x) => JSON.stringify(x.context["states"]) === '["checked"]' && x.emulate["viewportWidth"] !== undefined);
    expect(checked.map((x) => x.emulate["viewportWidth"]).sort()).toEqual([479, 480]);
    // a runner that reads the edge of the conjunction wrong (the loud mode at 767 with the md rule's value) fails on marginTop, naming the mode and the width
    const wrong: LayersRunner = async (page) => (await agree(page)).map((o) => { const p = page.probes.find((x) => x.id === o.id)!; return o.prop === "marginTop" && page.emulate?.viewportWidth === 767 && JSON.stringify(p.context["modes"]) === '[{"tone":"loud"}]' ? { ...o, got: "11px" } : o; });
    const r = await run(conditionsTheme, wrong);
    expect(layerLines(r.r).some((l) => /bp\.root .*"modes":\[\{"tone":"loud"\}\].*"viewportWidth":767.*marginTop/.test(l))).toBe(true);
  });
  it("2: a rule that also reads something no cell can set up is named in a skip row, not read where it cannot hold", async () => {
    const theme = { format: 2, breakpoints: { md: 768 }, components: { c: { parts: { root: { css: { paddingTop: "1px" }, when: [{ if: { aria: { label: "x" }, at: "md" }, css: { paddingTop: "2px" } }] } } } } };
    const { r, seen } = await run(theme);
    expect(seen.some((x) => x.emulate["viewportWidth"] !== undefined)).toBe(false);
    expect(skippedText(r)).toMatch(/a rule that also reads aria: the edges of such a rule are not read/);
  });
  it("3: DEFAULT_WIDTH is exported and is what a probe without viewportWidth is read at", async () => {
    expect(DEFAULT_WIDTH).toBe(1280);
    const { seen } = await run(conditionsTheme);
    expect(seen.filter((x) => x.emulate["viewportWidth"] === undefined).length).toBeGreaterThan(0);
  });
  it("4: a colour property read under forced colors is not a check (the engine forces it on both sides), the other properties are", async () => {
    const theme = { format: 2, components: { c: { parts: { root: { css: { color: "rgb(1, 2, 3)", outlineStyle: "solid", outlineWidth: "1px" }, when: [{ if: { env: ["forced-colors"] }, css: { color: "CanvasText", outlineWidth: "4px" } }] } } } } };
    const { r, seen } = await run(theme);
    const forced = seen.filter((x) => x.emulate["forcedColors"] === "active");
    expect(forced.length).toBe(1);
    expect(Object.keys(forced[0]!.props)).not.toContain("color");
    expect(forced[0]!.props["outlineWidth"]).toBe("4px");
    expect(Object.keys(r.counts).some((k) => /colour property read under forced colors/.test(k))).toBe(true);
    // the plain page still reads the colour
    expect(seen.find((x) => x.emulate["forcedColors"] === undefined && x.part === "c.root")!.props["color"]).toBeDefined();
  });
  it("5: a container is read at a size the page must hold: the probe names the elements and their width, one holder takes one width", async () => {
    const { seen } = await run(conditionsTheme);
    const body = seen.filter((x) => x.part === "panel.body" && x.context["containers"] !== undefined);
    expect(body.length).toBeGreaterThan(0);
    for (const x of body) {
      expect(x.sized).toEqual([{ id: `${x.id}/root`, name: "panel", width: x.context["containers"].panel }]);
      expect(x.html).toContain(`data-lc="${x.id}/root" `.replace(" ", "")); // the holder is in the page
      expect(x.html).toMatch(new RegExp(`style="width:${x.context["containers"].panel}px;box-sizing:content-box;"[^>]*data-lc="${x.id.replace(/[#.]/g, "\\$&")}/root"`));
    }
    // the anchor branch is content-box too, and is measured
    const tile = seen.filter((x) => x.part === "tile.root" && x.context["containers"] !== undefined);
    for (const x of tile) {
      expect(x.sized).toEqual([{ id: `${x.id}/anchor-panel`, name: "panel", width: x.context["containers"].panel }]);
      expect(x.html).toContain(`style="width:${x.context["containers"].panel}px;box-sizing:content-box" data-lc="${x.id}/anchor-panel"`);
    }
  });
  it("6: a fractional edge is probed at whole px on both sides (floor and ceil), not a width no viewport takes", async () => {
    const theme = { format: 2, components: { c: { parts: { root: { css: { paddingTop: "1px" }, when: [{ if: { at: "700.5px" }, css: { paddingTop: "2px" } }] } } } } };
    const { seen } = await run(theme);
    expect(seen.map((x) => x.emulate["viewportWidth"]).filter((w) => w !== undefined).sort()).toEqual([700, 701]);
    expect(seen.find((x) => x.emulate["viewportWidth"] === 700)!.props["paddingTop"]).toBe("1px");
    expect(seen.find((x) => x.emulate["viewportWidth"] === 701)!.props["paddingTop"]).toBe("2px");
  });
  it("6: a has on a pointer state is skipped with its reason; every member of state.any is probed", async () => {
    const pointer = { format: 2, components: { m: { parts: { root: {}, item: { css: { paddingTop: "1px" }, when: [{ if: { has: { part: "check", state: "hover" } }, css: { paddingTop: "2px" } }] }, check: {} } } } };
    const a = await run(pointer);
    expect(a.seen.some((x) => JSON.stringify(x.context["has"] ?? "").includes("hover"))).toBe(false);
    expect(skippedText(a.r)).toMatch(/a has on a pointer state/);
    const any = { format: 2, components: { m: { parts: { root: {}, item: { css: { paddingTop: "1px" }, when: [{ if: { has: { part: "check", state: { any: ["checked", "selected"] } } }, css: { paddingTop: "2px" } }] }, check: {} } } } };
    const b = await run(any);
    const states = b.seen.filter((x) => x.part === "m.item" && x.context["has"]?.states !== undefined).map((x) => JSON.stringify(x.context["has"].states)).sort();
    expect(states).toEqual(['["checked"]', '["selected"]']);
  });
  it("6: a part whose rules read a descendant (requires.has) is read with one in its base cell", async () => {
    const { seen } = await run(conditionsTheme);
    const base = seen.find((x) => x.part === "menu.item" && x.context["has"] === undefined)!;
    expect(base.html).toContain(`data-lc="${base.id}/has"`);
  });
  it("6: the two unconditional notes appear only for themes that have those, and the width is not repeated in a label", async () => {
    const plain = await run(conditionsTheme);
    expect(skippedText(plain.r)).not.toMatch(/token that varies by breakpoint|nests: true/);
    // step 110: a token that varies by breakpoint is no longer a gap of the oracle (it reads tokens at the probe's width), so no note
    const tokenAt = { format: 2, breakpoints: { md: 768 }, layout: { gutters: { base: 16, at: { md: 24 } } }, components: { c: { parts: { root: { css: { paddingLeft: { ref: "layout.gutters" } } } } } } };
    expect(skippedText((await run(tokenAt)).r)).not.toMatch(/token that varies by breakpoint/);
    const nests = { format: 2, components: { n: { nests: true, parts: { root: { css: { paddingTop: "1px" } } } } } };
    expect(skippedText((await run(nests)).r)).toMatch(/nests: true/);
    const labels = plain.r.failures.length === 0 ? (await run(conditionsTheme, async (page) => (await agree(page)).map((o) => ({ ...o, got: "77px" })))).r.failures.map((f) => f.probe).filter((l) => /viewportWidth/.test(l)) : [];
    expect(labels.length).toBeGreaterThan(0);
    for (const l of labels) expect(l).not.toContain('"width"');
  });
  it("step 110: a part reading a token that changes at a width is read below and at the token's edge and at the default width, at the token's value there (the step 105 false-fail is gone)", async () => {
    const tokenAt = { format: 2, breakpoints: { md: 768 }, layout: { gutters: { base: 16, at: { md: 24 } }, spacing: { echo: { ref: "layout.gutters" } } }, components: { c: { parts: { root: { css: { paddingLeft: { ref: "layout.gutters" }, paddingRight: { ref: "layout.spacing.echo" } } } } } } };
    // a stub engine that computes what the CSS gives: the token is 24px from 768px up, 16px below; it never looks at the oracle's want
    const engine: LayersRunner = async (page) => (await agree(page)).map((o) => ({ ...o, got: (page.emulate?.viewportWidth ?? DEFAULT_WIDTH) >= 768 ? "24px" : "16px" }));
    const { r, seen } = await run(tokenAt, engine);
    expect(layerLines(r)).toEqual([]);
    const at = (w: number) => seen.find((x) => x.part === "c.root" && (x.emulate["viewportWidth"] ?? DEFAULT_WIDTH) === w)?.props;
    expect(at(767)).toEqual({ paddingLeft: "16px", paddingRight: "16px" });
    expect(at(768)).toEqual({ paddingLeft: "24px", paddingRight: "24px" });
    expect(at(DEFAULT_WIDTH)).toEqual({ paddingLeft: "24px", paddingRight: "24px" });
    // the same engine with the token read at its base would have failed at 768 and 1280: a wrong reading there still fails
    const stale: LayersRunner = async (page) => (await agree(page)).map((o) => ({ ...o, got: "16px" }));
    expect(layerLines((await run(tokenAt, stale)).r).filter((l) => /c\.root/.test(l)).length).toBeGreaterThanOrEqual(4);
  });
  it("step 110b: a part var that reads a token that changes at a width gets the edge probes too", async () => {
    const tokenAt = { format: 2, breakpoints: { md: 768 }, layout: { gutters: { base: 16, at: { md: 24 } } }, components: { c: { parts: { root: { vars: { gap: { ref: "layout.gutters" } }, css: { display: "block" } }, item: { css: { paddingLeft: { local: "gap" } } } } } } };
    const engine: LayersRunner = async (page) => (await agree(page)).map((o) => (o.prop === "paddingLeft" ? { ...o, got: (page.emulate?.viewportWidth ?? DEFAULT_WIDTH) >= 768 ? "24px" : "16px" } : o));
    const { r, seen } = await run(tokenAt, engine);
    expect(layerLines(r)).toEqual([]);
    const widths = new Set(seen.filter((x) => x.part === "c.item").map((x) => x.emulate["viewportWidth"] ?? DEFAULT_WIDTH));
    expect(widths.has(767) && widths.has(768)).toBe(true);
    expect(seen.find((x) => x.part === "c.item" && x.emulate["viewportWidth"] === 767)?.props).toMatchObject({ paddingLeft: "16px" });
    expect(seen.find((x) => x.part === "c.item" && x.emulate["viewportWidth"] === 768)?.props).toMatchObject({ paddingLeft: "24px" });
  });
  it("7: a global rule under a condition, and a structural rule under at, are named as not read", async () => {
    const theme = { format: 2, breakpoints: { md: 768 }, globals: { elements: { a: { css: { color: "rgb(1, 2, 3)" }, at: { md: { css: { color: "rgb(4, 5, 6)" } } } } } }, components: { c: { parts: { root: { css: { paddingTop: "1px" } } } } } };
    expect(skippedText((await run(theme)).r)).toMatch(/a global element rule under a condition/);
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

describe("utility classes on a part", () => {
  const read = async (instance?: Record<string, unknown>) => {
    const seen: { context: Record<string, any>; props: Record<string, string> }[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
    const r = await layersConformance({ adapter: css, ...(instance && { instance }), fixtures: [{ name: "u", theme: utilitiesTheme }], run: async (page) => { seen.push(...page.probes.map((p) => ({ context: p.context, props: { ...p.props } }))); return agree(page); } });
    expect(layerLines(r)).toEqual([]);
    return { r, seen };
  };
  it("expects the class in its own band and lower, the part's value in a later band, and a setting's class above every band", async () => {
    const { seen } = await read();
    const of = (utility: string, states: string[] = [], env?: string): string | undefined => seen.find((x) => x.context["utility"] === utility && JSON.stringify(x.context["states"] ?? []) === JSON.stringify(states) && x.context["env"] === env)?.props["paddingLeft"];
    const right = (utility: string, states: string[] = [], env?: string): string | undefined => seen.find((x) => x.context["utility"] === utility && JSON.stringify(x.context["states"] ?? []) === JSON.stringify(states) && x.context["env"] === env)?.props["paddingRight"];
    expect(of("df-pl-u")).toBe("10px");
    expect(of("df-pl-u", ["hover"])).toBe("2px");
    expect(of("df-pl-u", ["disabled"])).toBe("4px");
    expect(of("df-pl-u", [], "reduced-motion")).toBe("5px");
    expect(of("df-hover:pl-u", ["hover"])).toBe("10px");
    expect(of("df-hover:pl-u", ["hover", "pressed"])).toBe("3px");
    expect(of("df-pressed:pl-u", ["pressed"])).toBe("10px");
    expect(of("df-pressed:pl-u", ["pressed", "disabled"])).toBe("4px");
    expect(of("df-disabled:pl-u", ["disabled"])).toBe("10px");
    expect(of("df-reduced-motion:pl-u", [], "reduced-motion")).toBe("10px");
    // the setting's class on a property no setting rule sets: it wins over the hover and disabled rules themselves
    expect(right("df-reduced-motion:pr-u", ["hover"], "reduced-motion")).toBe("10px");
    expect(right("df-reduced-motion:pr-u", ["disabled"], "reduced-motion")).toBe("10px");
  });
  const button = (part: Record<string, unknown>, utilities: unknown, spacing: Record<string, number> = { u: 10 }): Record<string, unknown> => ({ format: 2, layout: { spacing }, components: { b: { parts: { root: part } } }, utilities });
  const left = { spacing: { include: { properties: ["paddingLeft"] }, states: ["hover"] } };
  const run = async (theme: Record<string, unknown>, more: { runner?: LayersRunner; adapter?: typeof css; instance?: Record<string, unknown>; islands?: LayersFixture["islands"] } = {}) => {
    const seen: Record<string, any>[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
    const r = await layersConformance({ adapter: more.adapter ?? css, ...(more.instance && { instance: more.instance }), fixtures: [{ name: "t", theme, ...(more.islands && { islands: more.islands }) }], run: async (page) => { seen.push(...page.probes.map((p) => ({ ...p.context, scope: p.scope }))); return (more.runner ?? agree)(page); } });
    return { r, classes: seen.filter((x) => x["utility"] !== undefined) };
  };
  it("a wrong reading of a class says which rule wins, with the class's band and layer and the part's rule", async () => {
    const wrong: LayersRunner = async (page) => (await agree(page)).map((o) => ({ ...o, got: "77px" }));
    const { r } = await run(utilitiesTheme, { runner: wrong });
    const lines = layerLines(r);
    const of = (utility: string, states: string): string => lines.find((l) => l.includes(`${states}"utility":"${utility}"} paddingLeft`))!;
    expect(of("df-pl-u", '{"states":["hover"],')).toBe('t b.root {"states":["hover"],"utility":"df-pl-u"} paddingLeft: the engine computes 77px, expected 2px (computes 2px): class df-pl-u (base band, refract.base.utilities) must lose to components.b.parts.root.states.hover (interactive band); see "Utility classes" in the README of @refractkit/conformance');
    expect(of("df-hover:pl-u", '{"states":["hover"],')).toContain("class df-hover:pl-u (interactive band, refract.interactive.utilities) must beat components.b.parts.root.states.hover (interactive band)");
    expect(of("df-reduced-motion:pl-u", "")).toContain("class df-reduced-motion:pl-u (a visitor's setting, above every band, refract.env.utilities) must beat ");
    expect(lines.filter((l) => l.includes('"utility"') && l.includes("the model says"))).toEqual([]);
  });
  it("counts a part no class shares a property with", async () => {
    const { r, classes } = await run(button({ css: { paddingLeft: "1px" } }, { spacing: { include: { properties: ["padding"] } } }));
    expect(classes).toEqual([]);
    expect(r.skipped).toContain("1 x a part no utility class shares a property with: no class is read on it");
  });
  it("takes a class whose value the part does not set for that property, else counts why none is read", async () => {
    const part = { css: { paddingLeft: "1px" }, states: { hover: { css: { paddingLeft: "2px" } } } };
    const other = await run(button(part, left, { a: 2, b: 12 }));
    expect([...new Set(other.classes.map((x) => x["utility"]))].sort()).toEqual(["df-hover:pl-b", "df-pl-b"]);
    const none = await run(button(part, left, { a: 2 }));
    expect(none.classes).toEqual([]);
    expect(none.r.skipped).toContain("2 x a utility class whose every candidate value the part also sets for that property: it would read the same in any layer");
  });
  it("says once why no class is read where utilities are off", async () => {
    const two = [{ name: "t", theme: utilitiesTheme }, { name: "u", theme: utilitiesTheme }];
    const skipped = await layersConformance({ adapter: css, instance: { skip: ["utilities"] }, fixtures: two, run: agree });
    expect(skipped.skipped.filter((x) => /utility/.test(x))).toEqual(["utility classes are not read: the instance skips utilities"]);
    const off = await run(utilitiesTheme, { adapter: { ...css, capabilities: { ...css.capabilities, utilities: false } } as typeof css });
    expect(off.classes).toEqual([]);
    expect(off.r.skipped).toContain("utility classes are not read: the adapter states capabilities.utilities: false");
  });
  it("reads the root's classes inside an island, and says that a class only the island's theme has is not read", async () => {
    const theme = button({ css: { paddingLeft: "1px" } }, left, { u: 10 });
    const inherited = await run(theme, { islands: [{ name: "x", theme: { format: 2, extends: theme, layout: { spacing: { u: 11 } } } }] });
    expect(inherited.classes.some((x) => x["scope"] === "x")).toBe(true);
    // the island's theme lists another token: its class is in no sheet of the page
    const only = (token: string) => ({ spacing: { include: { properties: ["paddingLeft"], tokens: [`layout.spacing.${token}`] } } });
    const parent = button({ css: { paddingLeft: "1px" } }, only("u"), { u: 10, w: 30 });
    const own = await run(parent, { islands: [{ name: "x", theme: { format: 2, extends: parent, utilities: only("w") } }] });
    expect(layerLines(own.r)).toEqual([]);
    expect(own.r.skipped).toContain("a utility class only an island's theme has: not read (the island's file prints no utility classes)");
    expect(own.classes.every((x) => x["utility"].endsWith("pl-u"))).toBe(true);
  });
  it("reads no utility class where the instance skips them", async () => {
    const { seen } = await read({ skip: ["utilities"] });
    expect(seen.some((x) => x.context["utility"] !== undefined)).toBe(false);
  });
});
