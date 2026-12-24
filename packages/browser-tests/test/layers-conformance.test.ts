// M1.T6.S16 run 1: the "layers" form of the conformance suite (`layersConformance`, adapter-conformance) in three engines, with refract-css as the adapter under test and the suite's own fixtures (the golden with its blue island, a moded part rule, a conditioned
// sets part as a brand mode and as an island). Computed styles per element, state, mode and scope against `resolve()` of the model. The mutation tests below print the golden with one wrong declaration or one wrong layer order each: every one must fail.
import { describe, expect, it } from "vitest";
import { layerLines, layersConformance, layersFixtures } from "@theme-registry/adapter-conformance";
import type { LayersReport } from "@theme-registry/adapter-conformance";
import { defineAdapter } from "@theme-registry/refract/adapter";
import { css } from "@theme-registry/refract-css";
import { ENGINES, layersRunner } from "../src/index.ts";

describe.each(ENGINES)("layers conformance, %s", (engine) => {
  let report: LayersReport;
  it("refract-css computes what the model says, per element, state, mode and scope", async () => {
    report = await layersConformance({ adapter: css, run: layersRunner(engine) });
    expect(layerLines(report)).toEqual([]);
    expect(report.counts["checks"]).toBeGreaterThan(10000);
    expect(report.known.length).toBe(6); // the island-sets gap, pinned in the fixture
  });
});

describe.each(ENGINES)("layers conformance, a rule on the root element (html), %s", (engine) => {
  it("reads the html element's own rule (its bare sibling sits in the body)", async () => {
    const theme = { format: 2, globals: { elements: { html: { css: { lineHeight: "1.5", color: "rgb(10, 20, 30)" } } } } };
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "root-element", theme }], run: layersRunner(engine) });
    expect(layerLines(r)).toEqual([]);
    expect(r.counts["checks"]).toBeGreaterThan(0);
  });
});

/** The css adapter with one change in what it prints. `fn` gets the file's path and text and returns the new text; `hits` counts the files it changed. */
const mutated = (fn: (path: string, text: string) => string, hits: { n: number }) =>
  defineAdapter({
    ...css,
    print: async (model, core, ctx) => ((await css.print(model, core, ctx)) ?? []).map((f) => {
      if (typeof f.contents !== "string") return f;
      const out = fn(f.path, f.contents);
      if (out !== f.contents) hits.n++;
      return { ...f, contents: out };
    }),
  });
const sub = (from: string | RegExp, to: string) => (_p: string, t: string): string => t.replace(from, to);

describe("the layers form catches a wrong adapter (chromium; engine-independent mutations of the printed CSS)", () => {
  const golden = async () => (await layersFixtures()).filter((f) => f.name === "golden");
  const moded = async () => (await layersFixtures()).filter((f) => f.name === "moded-parts");
  const MUTATIONS: [string, () => Promise<Awaited<ReturnType<typeof golden>>>, (p: string, t: string) => string][] = [
    ["a layer order: base.parts after interactive.parts", golden, (_p, t) => t.replace("refract.base.parts,", "XX,").replace("refract.interactive.parts,", "refract.base.parts,").replace("XX,", "refract.interactive.parts,")],
    ["a layer order: interactive.parts after selected.parts", golden, (_p, t) => t.replace("refract.interactive.parts,", "XX,").replace("refract.selected.parts,", "refract.interactive.parts,").replace("XX,", "refract.selected.parts,")],
    ["the hover rule reads another variable", golden, sub("background: var(--df-color-tone-fill-hover);", "background: var(--df-color-tone-fill-pressed);")],
    ["the focus-visible rule is dropped", golden, sub(/\.df-button:where\(:focus-visible\) \{[\s\S]*?\}/, "")],
    ["a disabled rule loses its disabled form", golden, sub('.df-button:where(:disabled, [disabled], [aria-disabled="true"]) {', '.df-button:where([aria-disabled="true"]) {')],
    ["the danger tone's hover value is wrong", golden, sub(/var\(--df-tone-danger, var\(--df-color-danger-hover\)\)/g, "var(--df-tone-danger, var(--df-color-danger))")],
    ["a disabled button still answers hover", golden, sub('.df-button:where(:disabled, [disabled], [aria-disabled="true"]) {', '.df-button:where(:disabled, [disabled], [aria-disabled="true"]):not(:hover) {')],
    ["a dark-only token is wrong", golden, (_p, t) => `${t}\n[data-df-theme="dark"]{--df-color-text: red}`],
    ["the island prints nothing", golden, (p, t) => (/blue/.test(p) ? "" : t)],
    ["the island leaks into :root", golden, (p, t) => (/blue/.test(p) ? t.replace('[data-df-brand="blue"] {', ':root, [data-df-brand="blue"] {') : t)],
    ["the island's dark value is wrong", golden, (p, t) => (/blue/.test(p) ? t.replace("var(--df-theme-dark, var(--df-color-blue-700))", "var(--df-theme-dark, red)") : t)],
    ["the OS-bound dark block is wrong", golden, sub(/(@media \(prefers-color-scheme: dark\) \{[\s\S]*?--df-color-accent-subtle: )[^;]+;/, "$1red;")],
    ["the reduced-motion rules are dropped", golden, sub(/@layer refract\.env\.parts \{[\s\S]*?\n\}\n/, "")],
    ["the body rule is wrong", golden, (_p, t) => `${t}\n@layer refract.globals.rules{body{font-family:serif;line-height:9}}`],
    ["a rule outside the model: the icon colour", golden, (_p, t) => `${t}\n.df-button-icon{color:red}`],
    ["a size mode value on a part is wrong", golden, (_p, t) => `${t}\n[data-df-size="lg"] .df-button{height:99px}`],
    ["a mode nested in another mode is wrong", golden, (_p, t) => `${t}\n[data-df-tone] [data-df-theme] .df-button{height:99px}`],
    ["a combination cell is wrong", moded, sub(/3px/g, "33px")],
    ["a state x mode carrier is wrong", moded, sub(/6px/g, "66px")],
    ["an axis x axis revert-layer is wrong", moded, sub(/7px/g, "77px")],
  ];
  it.each(MUTATIONS)("%s", async (_name, fixtures, fn) => {
    const hits = { n: 0 };
    const r = await layersConformance({ adapter: mutated(fn, hits), fixtures: await fixtures(), run: layersRunner("chromium") });
    expect(hits.n, "the mutation changed nothing: its pattern is stale").toBeGreaterThan(0);
    expect(layerLines(r).length, "a wrong adapter passed").toBeGreaterThan(0);
  });
  it.each(ENGINES)("deleting the :focus-visible rule fails in %s", async (engine) => {
    const hits = { n: 0 };
    const r = await layersConformance({ adapter: mutated(sub(/\.df-button:where\(:focus-visible\) \{[\s\S]*?\}/, ""), hits), fixtures: await golden(), run: layersRunner(engine) });
    expect(hits.n).toBeGreaterThan(0);
    expect(layerLines(r).some((l) => /focusVisible/.test(l) && /boxShadow|outline|zIndex/.test(l))).toBe(true);
  });
});

describe.each(ENGINES)("layers conformance, an infinite animation on a part, %s", (engine) => {
  it("reads the part; an animation that cannot finish does not stop the run", async () => {
    const theme = { format: 2, components: { c: { parts: { root: { css: { paddingLeft: "3px", backgroundColor: "rgb(200, 200, 200)" } } } } } };
    const hits = { n: 0 };
    // one animation on a property that is read (a shimmer): the computed value must be the cascade's, not the frame the clock is at
    const spinning = mutated((_p, t) => `${t}\n@keyframes lc-spin{from{rotate:0deg;background-color:rgb(250,250,250)}to{rotate:360deg;background-color:rgb(0,0,0)}}\n.df-c{animation:lc-spin 1s linear infinite}`, hits);
    const r = await layersConformance({ adapter: spinning, fixtures: [{ name: "spin", theme }], run: layersRunner(engine) });
    expect(hits.n).toBeGreaterThan(0);
    expect(layerLines(r)).toEqual([]);
    expect(r.counts["checks"]).toBeGreaterThan(0);
  });
});

describe.each(ENGINES)("layers conformance, a hover state on an element with no box, %s", (engine) => {
  it("is counted as skipped, not a timeout", async () => {
    const theme = { format: 2, components: { c: { parts: { root: { css: { paddingLeft: "1px" }, states: { hover: { css: { paddingLeft: "2px" } } } } } } } };
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "nobox", theme }], run: layersRunner(engine) });
    expect(layerLines(r)).toEqual([]);
    expect(r.counts["skipped:a pointer state (hover, active) on an element with no box: nothing to point at"]).toBeGreaterThan(0);
  });
});

describe.each(ENGINES)("layers conformance, border width keywords and a shorthand a longhand overrides, %s", (engine) => {
  it("reads `medium` beside a border style of none as the engine does, and not an overridden shorthand", async () => {
    const theme = { format: 2, components: { f: { axes: { boxed: [true] }, parts: { root: { css: { border: 0, borderWidth: "medium", display: "block" }, when: [{ if: { axis: { boxed: true } }, css: { borderWidth: "1px", borderStyle: "solid", borderColor: "rgb(1, 2, 3)" } }] } } } } };
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "border", theme }], run: layersRunner(engine) });
    expect(layerLines(r)).toEqual([]);
    expect(Object.keys(r.counts).some((k) => k.startsWith("skipped:a shorthand winner a longhand of the same part overrides"))).toBe(true);
  });
});

describe.each(ENGINES)("layers conformance, values the layout decides, %s", (engine) => {
  it("does not compare a percentage transform, an auto inset or grid tracks with a bare sibling", async () => {
    const theme = { format: 2, components: { lay: { parts: { root: { css: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", position: "absolute", left: "10px", bottom: "auto", transform: "translateX(-50%)", width: "20px", height: "7px" } } } } } };
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "layout", theme }], run: layersRunner(engine) });
    expect(layerLines(r)).toEqual([]);
    expect(r.counts["skipped:a value that follows the layout (a size or offset the layout decides, a percentage of the own box, grid tracks): not comparable with a bare sibling"]).toBeGreaterThanOrEqual(3);
    expect(r.counts["checks"]).toBeGreaterThan(0);
  });
});
