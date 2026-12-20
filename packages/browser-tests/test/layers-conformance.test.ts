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
    ["the hover rule reads another variable", golden, sub("background: var(--df-colors-tone-fill-hover);", "background: var(--df-colors-tone-fill-pressed);")],
    ["the focus-visible rule is dropped", golden, sub(/\.df-button:where\(:focus-visible\) \{[\s\S]*?\}/, "")],
    ["a disabled rule loses its disabled form", golden, sub('.df-button:where(:disabled, [disabled], [aria-disabled="true"]) {', '.df-button:where([aria-disabled="true"]) {')],
    ["the danger tone's hover value is wrong", golden, sub(/var\(--df-tone-danger, var\(--df-colors-danger-hover\)\)/g, "var(--df-tone-danger, var(--df-colors-danger))")],
    ["a disabled button still answers hover", golden, sub('.df-button:where(:disabled, [disabled], [aria-disabled="true"]) {', '.df-button:where(:disabled, [disabled], [aria-disabled="true"]):not(:hover) {')],
    ["a dark-only token is wrong", golden, (_p, t) => `${t}\n[data-df-theme="dark"]{--df-colors-text: red}`],
    ["the island prints nothing", golden, (p, t) => (/blue/.test(p) ? "" : t)],
    ["the island leaks into :root", golden, (p, t) => (/blue/.test(p) ? t.replace('[data-df-brand="blue"] {', ':root, [data-df-brand="blue"] {') : t)],
    ["the island's dark value is wrong", golden, (p, t) => (/blue/.test(p) ? t.replace("var(--df-theme-dark, var(--df-colors-blue-700))", "var(--df-theme-dark, red)") : t)],
    ["the OS-bound dark block is wrong", golden, sub(/(@media \(prefers-color-scheme: dark\) \{[\s\S]*?--df-colors-accent-subtle: )[^;]+;/, "$1red;")],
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
