// M1.T6.S16: the layers form without a browser: a stub runner stands in for the engine. It checks the suite's own plumbing (the probes made from the manifest, the oracle, the report, known divergences); the three-engine run is in browser-tests.
import { describe, expect, it } from "vitest";
import { css } from "@theme-registry/refract-css";
import { json } from "@theme-registry/refract-json";
import { layerLines, layersConformance } from "../src/index.ts";
import type { LayersFixture, LayersObservation, LayersRunner } from "../src/index.ts";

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
