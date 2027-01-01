// M1.T6.S16 run 1: the "layers" form of the conformance suite (`layersConformance`, `@refractkit/conformance`) in three engines, with refract-css as the adapter under test and the suite's own fixtures (the golden with its blue island, a moded part rule, a conditioned
// sets part as a brand mode and as an island). Computed styles per element, state, mode and scope against `resolve()` of the model. The mutation tests below print the golden with one wrong declaration or one wrong layer order each: every one must fail.
import { describe, expect, it } from "vitest";
import { layerLines, layersConformance, layersFixtures } from "@refractkit/conformance";
import type { LayersReport } from "@refractkit/conformance";
import { defineAdapter } from "@refractkit/core/adapter";
import { css } from "@refractkit/css";
import { ENGINES, layersRunner } from "../src/index.ts";

describe.each(ENGINES)("layers conformance, %s", (engine) => {
  let report: LayersReport;
  it("refract-css computes what the model says, per element, state, mode and scope", async () => {
    report = await layersConformance({ adapter: css, run: layersRunner(engine) });
    expect(layerLines(report)).toEqual([]);
    expect(report.counts["checks"]).toBeGreaterThan(10000);
    expect(report.known).toEqual([]);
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

describe.each(ENGINES)("layers conformance, a part reading a token that changes at a width (step 110), %s", (engine) => {
  it("reads the token at the page's width: below and at its edge and at the default width, no failure", async () => {
    const theme = { format: 2, breakpoints: { md: 768 }, layout: { gutters: { base: 16, at: { md: 24 } }, spacing: { echo: { ref: "layout.gutters" } } }, components: { c: { parts: { root: { css: { paddingLeft: { ref: "layout.gutters" }, paddingRight: { ref: "layout.spacing.echo" } } } } } } };
    const widths: (number | undefined)[] = [];
    const run = layersRunner(engine);
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "token-at", theme }], run: (page) => { widths.push(page.emulate?.viewportWidth); return run(page); } });
    expect(layerLines(r)).toEqual([]);
    expect(widths.sort()).toEqual([767, 768, undefined]);
    expect(r.counts["checks"]).toBe(6);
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
  const fluid = async () => (await layersFixtures()).filter((f) => f.name === "fluid-parts");
  const utilities = async () => (await layersFixtures()).filter((f) => f.name === "utilities");
  const MUTATIONS: [string, () => Promise<Awaited<ReturnType<typeof golden>>>, (p: string, t: string) => string][] = [
    ["the base utilities below the parts (refract.reset)", utilities, sub("@layer refract.base.utilities {", "@layer refract.reset {")],
    ["the base utilities above every band (refract.env.utilities)", utilities, sub("@layer refract.base.utilities {", "@layer refract.env.utilities {")],
    ["the hover utilities below their own band (refract.base.utilities)", utilities, sub("@layer refract.interactive.utilities {", "@layer refract.base.utilities {")],
    ["the setting's utilities below the parts' env rules (refract.base.utilities)", utilities, sub("@layer refract.env.utilities {", "@layer refract.base.utilities {")],
    // the sub-layer's name goes too: naming it is what creates `refract.base.parts`, so moving the parent's name alone reorders nothing
    ["a layer order: base.parts after interactive.parts", golden, (_p, t) => t.replace("refract.base.parts.structures,", "").replace("refract.base.parts,", "XX,").replace("refract.interactive.parts,", "refract.base.parts,").replace("XX,", "refract.interactive.parts,")],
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
    ["a size that grows with the window has the wrong large end", fluid, sub(/, 72px\)/g, ", 50px)")],
    ["a size that grows with the window grows too little in a mode", fluid, sub(/3\.125vw/g, "3vw")],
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

// M2.1.T3.S3 (step 105): the four condition kinds the form used to leave unprobed: `at` (a viewport width at and below each edge), `container` (a size at and below each edge, on the element that establishes it or an anchor), `has` (a descendant with and without the facts the rule names) and forced colors.
describe.each(ENGINES)("layers conformance, breakpoints, containers, has and forced colors, %s", (engine) => {
  it("probes the four kinds against the model, with nothing of them left unprobed", async () => {
    const r = await layersConformance({ adapter: css, fixtures: (await layersFixtures()).filter((f) => f.name === "conditions"), run: layersRunner(engine) });
    expect(layerLines(r)).toEqual([]);
    expect(r.counts["checks"]).toBeGreaterThan(40);
    // the gaps the report names are not these four (an engine that cannot emulate forced colors would say so here, naming itself)
    expect(r.skipped.filter((x) => /\b(has|breakpoint|container|forced)/i.test(x) && !/token that varies|nested instance/.test(x))).toEqual([]);
  });
});

describe("the layers form catches a wrong adapter on breakpoints, containers, has and forced colors (engine-independent mutations of the printed CSS)", () => {
  const conditions = async () => (await layersFixtures()).filter((f) => f.name === "conditions");
  const CASES: [string, (p: string, t: string) => string, RegExp][] = [
    ["an at rule printed at the wrong width", sub("@media (width >= 768px)", "@media (width >= 700px)"), /bp\.root .*"viewportWidth":767.*paddingTop/],
    ["an at max rule printed at the wrong width", sub("(width < 480px)", "(width < 500px)"), /bp\.root .*"viewportWidth":480.*paddingRight/],
    ["a container rule printed at the wrong size", sub("@container df-panel (width >= 480px)", "@container df-panel (width >= 400px)"), /panel\.body .*"containers":\{"panel":479\}.*paddingTop/],
    ["a container rule read from an anchor, printed at the wrong size", sub("@container df-panel (width >= 320px)", "@container df-panel (width >= 300px)"), /tile\.root .*"containers":\{"panel":319\}.*paddingTop/],
    ["a has rule dropped", sub(/\.df-menu-item:where\(:has\(\.df-menu-check:is\(:checked, \[aria-checked="true"\]\)\)\) \{[\s\S]*?\}/, ""), /menu\.item .*"has":\{"part":"menu\.check","states":\["checked"\]\}.*paddingTop/],
    ["a has rule that matches any descendant", sub(/:has\(\.df-menu-check:is\(:checked, \[aria-checked="true"\]\)\)/, ":has(.df-menu-check)"), /menu\.item .*"has":\{"part":"menu\.check"\}.*paddingTop/],
    ["a state + at rule printed at the wrong width (an edge of a conjunction)", sub(/@media \(width >= 480px\) \{(\s*)\.df-bp:where\(:checked/, "@media (width >= 400px) {$1.df-bp:where(:checked"), /bp\.root .*"states":\["checked"\].*"viewportWidth":479.*marginLeft/],
    ["a mode + at rule printed at the wrong width (an edge of a conjunction)", sub(/@media \(width >= 768px\) \{(\s*)\.df-bp \{(\s*)padding-top: 3px;/, "@media (width >= 700px) {$1.df-bp {$2padding-top: 3px;"), /bp\.root .*"modes":\[\{"tone":"loud"\}\].*"viewportWidth":767.*marginTop/],
    ["a has + axis rule dropped", sub(/\.df-menu-item:where\(:has\(\.df-menu-check\[data-df-menu-tone="loud"\]\)\) \{[\s\S]*?\}/, ""), /menu\.item .*"has":\{"part":"menu\.check","axes":\{"tone":"loud"\}\}.*paddingLeft/],
    ["a has + axis rule that matches any descendant", sub(':has(.df-menu-check[data-df-menu-tone="loud"])', ":has(.df-menu-check)"), /menu\.item .*"has":\{"part":"menu\.check"\}.*paddingLeft/],
    ["a forced-colors rule with the wrong value", sub("outline-width: 4px", "outline-width: 5px"), /menu\.check .*"env":"forced-colors".*outlineWidth/],
  ];
  it.each(CASES)("%s", async (_n, fn, line) => {
    const hits = { n: 0 };
    const r = await layersConformance({ adapter: mutated(fn, hits), fixtures: await conditions(), run: layersRunner("chromium") });
    expect(hits.n, "the mutation changed nothing: its pattern is stale").toBeGreaterThan(0);
    expect(layerLines(r).some((l) => line.test(l)), layerLines(r).join("\n")).toBe(true);
  });
  it("a container that the page cannot size as asked is unreached, naming the size, not a failure of the adapter", async () => {
    const theme = { format: 2, containers: { $sizes: { sm: 320, md: 480 }, panel: {} }, components: { panel: { parts: { root: { container: true, css: { display: "block", maxWidth: "100px" } }, body: { css: { paddingTop: "1px" }, at: { "@panel/md": { css: { paddingTop: "9px" } } } } } } } };
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "sized", theme }], run: layersRunner("chromium") });
    expect(layerLines(r).length).toBeGreaterThan(0);
    for (const l of layerLines(r)) expect(l).toMatch(/the container panel is 100px wide in chromium, the probe asked for \d+px/);
  });
  it("a within read with has stays skipped, with its reason", async () => {
    const theme = { format: 2, components: { m: { parts: { root: {}, item: { css: { paddingTop: "1px" }, when: [{ if: { within: { part: "root", has: { part: "item", state: "checked" } } }, css: { paddingTop: "2px" } }] } } } } };
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "within-has", theme }], run: layersRunner("chromium") });
    expect(layerLines(r)).toEqual([]);
    expect(r.skipped.some((x) => /within read with has/.test(x))).toBe(true);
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
    expect(r.counts["note:infinite animations cancelled before the read (their properties read at the cascade value)"]).toBeGreaterThan(0);
  });
});

describe.each(ENGINES)("layers conformance, a hover rule on a part with no height of its own, %s", (engine) => {
  const theme = { format: 2, components: { c: { parts: { root: { css: { paddingLeft: "1px", color: "rgb(1, 2, 3)" }, states: { hover: { css: { color: "rgb(9, 9, 9)" } } } } } } } };
  it("is read (the probe holds a text node, so it has a box)", async () => {
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "nobox", theme }], run: layersRunner(engine) });
    expect(layerLines(r)).toEqual([]);
    expect(Object.keys(r.counts).filter((k) => /pointer|no box/.test(k))).toEqual([]);
  });
  it("fails a wrong hover colour", async () => {
    const hits = { n: 0 };
    const r = await layersConformance({ adapter: mutated((_p, t) => `${t}\n.df-c:hover{color:rgb(7, 7, 7)}`, hits), fixtures: [{ name: "nobox", theme }], run: layersRunner(engine) });
    expect(layerLines(r).some((l) => /hover/.test(l) && /color/.test(l))).toBe(true);
  });
});

describe.each(ENGINES)("layers conformance, a focus-visible state on a div, %s", (engine) => {
  const theme = { format: 2, components: { c: { parts: { root: { css: { paddingLeft: "1px" }, states: { focusVisible: { css: { paddingLeft: "4px" } } } } } } } };
  it("is reached (the probe is made focusable) and read", async () => {
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "focus", theme }], run: layersRunner(engine) });
    expect(layerLines(r)).toEqual([]); // an unreached state fails the run
    expect(r.counts["checks"]).toBeGreaterThan(1);
  });
  it("fails a wrong focus-visible value", async () => {
    const hits = { n: 0 };
    const r = await layersConformance({ adapter: mutated((_p, t) => `${t}\n.df-c:focus-visible{padding-left:9px}`, hits), fixtures: [{ name: "focus", theme }], run: layersRunner(engine) });
    expect(layerLines(r).some((l) => /focusVisible/.test(l))).toBe(true);
  });
});

describe.each(ENGINES)("layers conformance, borders: keywords, per-side styles, px widths beside a style of none, an overridden shorthand, %s", (engine) => {
  it("reads `medium` beside a style of none as the engine does, and not an overridden shorthand", async () => {
    const theme = { format: 2, components: { f: { axes: { boxed: [true] }, parts: { root: { css: { border: 0, borderWidth: "medium", display: "block" }, when: [{ if: { axis: { boxed: true } }, css: { borderWidth: "1px", borderStyle: "solid", borderColor: "rgb(1, 2, 3)" } }] } } } } };
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "border", theme }], run: layersRunner(engine) });
    expect(layerLines(r)).toEqual([]);
    expect(r.counts["note:a shorthand winner overridden by a longhand: not compared as itself, its other longhands read"]).toBeGreaterThan(0);
  });
  it("does not fail a correct sheet with a style on one side only, or a px width beside a style of none", async () => {
    const theme = { format: 2, components: { f: { parts: { root: { css: { display: "block", borderStyle: "none none none solid", borderWidth: "medium" } }, other: { css: { display: "block", border: 0, borderTopWidth: "1px" } } } } } };
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "sides", theme }], run: layersRunner(engine) });
    expect(layerLines(r)).toEqual([]);
  });
});

describe.each(ENGINES)("layers conformance, a shorthand beside a name-alike property, %s", (engine) => {
  const theme = { format: 2, components: { s: { parts: { root: { css: { flex: "1 1 0", flexDirection: "column", transform: "rotate(5deg)", transformOrigin: "left top" } } } } } };
  it("a correct sheet passes", async () => {
    expect(layerLines(await layersConformance({ adapter: css, fixtures: [{ name: "short", theme }], run: layersRunner(engine) }))).toEqual([]);
  });
  it("a wrong flex beside flexDirection, and a wrong transform beside transformOrigin, fail", async () => {
    const hits = { n: 0 };
    const r = await layersConformance({ adapter: mutated((_p, t) => `${t}\n.df-s{flex:2 1 0;transform:rotate(9deg)}`, hits), fixtures: [{ name: "short", theme }], run: layersRunner(engine) });
    const lines = layerLines(r);
    expect(lines.some((l) => /flex/.test(l))).toBe(true);
    expect(lines.some((l) => /transform/.test(l))).toBe(true);
  });
  it("a shorthand that a longhand overrides still has its other longhands read", async () => {
    const t = { format: 2, components: { s: { parts: { root: { css: { font: "12px serif", fontWeight: "700" } } } } } };
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "font", theme: t }], run: layersRunner(engine) });
    expect(layerLines(r)).toEqual([]);
    const hits = { n: 0 };
    const bad = await layersConformance({ adapter: mutated((_p, x) => `${x}\n.df-s{font-size:20px}`, hits), fixtures: [{ name: "font", theme: t }], run: layersRunner(engine) });
    expect(layerLines(bad).some((l) => /fontSize/.test(l))).toBe(true);
  });
});

describe.each(ENGINES)("layers conformance, values the layout decides, %s", (engine) => {
  const theme = { format: 2, components: { fl: { parts: { root: { css: { display: "flex" } }, item: { css: { minWidth: "5px", maxHeight: "30px", width: "20px", bottom: "auto" } } } }, lay: { parts: { root: { css: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", position: "absolute", left: "10px", bottom: "auto", transform: "translateX(-50%)", width: "20px", height: "7px" } } } } } };
  it("a correct sheet passes; only a percentage transform is not compared", async () => {
    const r = await layersConformance({ adapter: css, fixtures: [{ name: "layout", theme }], run: layersRunner(engine) });
    expect(layerLines(r)).toEqual([]);
    expect(Object.keys(r.counts).filter((k) => k.startsWith("skipped:") && r.counts[k]! > 0)).toEqual([expect.stringMatching(/^skipped:a % transform/)]);
  });
  it.each([["min-width on a flex item", ".df-fl-item{min-width:50px}", /minWidth/], ["max-height on a flex item", ".df-fl-item{max-height:3px}", /maxHeight/], ["width on a flex item", ".df-fl-item{width:200px}", /width/], ["grid tracks", ".df-lay{grid-template-columns:1fr 3fr}", /gridTemplateColumns/], ["an auto inset", ".df-lay{bottom:10px}", /bottom/]])("a wrong %s fails", async (_n, rule, re) => {
    const hits = { n: 0 };
    const r = await layersConformance({ adapter: mutated((_p, t) => `${t}\n${rule}`, hits), fixtures: [{ name: "layout", theme }], run: layersRunner(engine) });
    expect(layerLines(r).some((l) => re.test(l))).toBe(true);
  });
});
