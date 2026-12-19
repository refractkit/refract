// M1.T5.S11 item 2 (ADR 0003 open point 9 "part-rule expressions"; the step-148 follow-up "a browser test of the Q890 form"): a part declaration that varies by a mode (`Rule.varying`, printed as a generated variable
// with a toggle expression). The part `b.root` has: a cell and a combination cell (paddingLeft), a carrier under a state whose cells leave a mode value unlisted, so it falls back to the base (Q891, paddingTop), an
// unlisted value with nothing below (`initial` + `var(--_x, revert-layer)`, Q890: paddingRight), and an unlisted value with a lower layer's winner, which `revert-layer` reaches (paddingBottom, an axis rule in the base layer
// under the carrier in the selected layer). Every mode combination, set by attributes on an ancestor, with the state and the axis in every combination, reads equal to `resolve(model, part, { modes, states, axes })` in each engine.
import { describe, expect, it } from "vitest";
import { built } from "../src/fixture.ts";
import { ENGINES, withPage } from "../src/index.ts";
import { partsSheet, readAll, wanted } from "../src/parts-sheet.ts";
import { pageOf } from "../src/worked.ts";

const theme = {
  format: 2,
  modes: { density: ["comfortable", "compact"], tone: ["plain", "loud"] },
  components: {
    b: {
      axes: { kind: ["solid", "soft"], size: ["md", "lg"] },
      parts: {
        root: {
          css: { paddingLeft: "1px", paddingTop: "1px" },
          when: [
            { if: { mode: { density: "compact" } }, css: { paddingLeft: "2px" } },
            { if: { mode: { density: "compact", tone: "loud" } }, css: { paddingLeft: "3px" } },
            // a carrier under a state: its cell for compact only; comfortable reads the base variable, which itself varies by tone (Q891)
            { if: { state: "checked", mode: { density: "compact" } }, css: { paddingTop: "6px" } },
            // no base: tone plain is unlisted, so the declaration reverts to the layer below (Q890)
            { if: { mode: { tone: "loud" } }, css: { paddingRight: "5px", paddingTop: "4px" } },
            // the same layer: axis size lg + tone loud carries paddingBottom, later than the soft rule in the order, so under soft + lg + plain its `revert-layer` drops the soft rule's 7px too (0px)
            { if: { axis: { size: "lg" }, mode: { tone: "loud" } }, css: { paddingBottom: "5px" } },
            // a lower layer's winner for the property (the base band), then the carrier in the selected band that leaves tone plain unlisted
            { if: { axis: { kind: "soft" } }, css: { paddingBottom: "7px" } },
            { if: { state: "checked", mode: { tone: "loud" } }, css: { paddingBottom: "5px" } },
          ],
        },
      },
    },
  },
};
const PROPS = ["paddingLeft", "paddingTop", "paddingRight", "paddingBottom"];
const DENSITY = ["comfortable", "compact"], TONE = ["plain", "loud"], KIND = ["solid", "soft"], SIZE = ["md", "lg"], STATE = [false, true];

describe("a moded part rule reads the model's value in every mode combination", () => {
  it("builds the varying forms the fixture means to test", async () => {
    const sheet = await built(theme, "df");
    const css = partsSheet(sheet);
    expect(css).toContain("var(--_df-b-root-padding-left)");
    expect(css).toMatch(/--_df-b-root-padding-top-checked: var\(--df-density-comfortable, var\(--_df-b-root-padding-top\)\)/); // the Q891 fallback
    expect(css).toContain("padding-right: var(--_df-b-root-padding-right, revert-layer);"); // Q890
    expect(css).toContain("padding-bottom: var(--_df-b-root-padding-bottom-checked, revert-layer);");
    expect(sheet.model.rules.filter((r) => r.varying !== undefined).length).toBeGreaterThan(0);
  });
  describe.each(ENGINES)("%s", (engine) => {
    it("every density x tone x state x axis, set by attributes on an ancestor (and the defaults with none), equals resolve()", async () => {
      const sheet = await built(theme, "df");
      const attr = (m: string): string => sheet.core.modeAttributeName(m, { prefix: sheet.prefix });
      const cells = DENSITY.flatMap((density) => TONE.flatMap((tone) => KIND.flatMap((kind) => SIZE.flatMap((size) => STATE.map((checked) => ({ density, tone, kind, size, checked }))))));
      const id = (c: (typeof cells)[number]): string => `${c.density}-${c.tone}-${c.kind}-${c.size}-${c.checked ? "on" : "off"}`;
      const body =
        "<i data-id=baseline></i>" +
        cells.map((c) => `<div ${attr("density")}="${c.density}" ${attr("tone")}="${c.tone}"><div class="df-b" data-df-b-kind="${c.kind}" data-df-b-size="${c.size}" ${c.checked ? 'aria-checked="true"' : ""} data-id="${id(c)}"></div></div>`).join("") +
        // no attribute at all: the defaults hold (comfortable, plain)
        '<div class="df-b" data-id="defaults"></div>';
      const got = await withPage(engine, pageOf(sheet.css + partsSheet(sheet), body), (page) => readAll(page, ["baseline", "defaults", ...cells.map(id)], PROPS));
      const baseline = got["baseline"]!;
      const bad: string[] = [];
      const check = (name: string, ctx: Parameters<typeof wanted>[2]): void => {
        const want = wanted(sheet, "b.root", ctx, PROPS, baseline);
        for (const p of PROPS) if (got[name]![p] !== want[p]) bad.push(`${name} ${p}: engine ${got[name]![p]} vs model ${want[p]}`);
      };
      for (const c of cells) check(id(c), { modes: { density: c.density, tone: c.tone }, axes: { kind: c.kind, size: c.size }, states: c.checked ? ["checked"] : [] });
      check("defaults", {});
      expect(bad).toEqual([]);
      // the fixture reads every form: the values differ across the cells, and an unlisted combination really is the initial value or the lower layer's winner
      expect(new Set(cells.map((c) => got[id(c)]!["paddingLeft"]))).toEqual(new Set(["1px", "2px", "3px"]));
      expect(got[id({ density: "comfortable", tone: "plain", kind: "solid", size: "md", checked: true })]!["paddingTop"]).toBe("1px"); // Q891
      expect(got[id({ density: "comfortable", tone: "loud", kind: "solid", size: "md", checked: true })]!["paddingTop"]).toBe("4px"); // the base variable's own cell
      expect(got[id({ density: "compact", tone: "plain", kind: "solid", size: "md", checked: true })]!["paddingTop"]).toBe("6px");
      expect(got[id({ density: "compact", tone: "plain", kind: "solid", size: "md", checked: false })]!["paddingRight"]).toBe(baseline["paddingRight"]); // Q890: initial
      expect(got[id({ density: "compact", tone: "plain", kind: "soft", size: "md", checked: true })]!["paddingBottom"]).toBe("7px"); // the lower layer's winner
      expect(got[id({ density: "compact", tone: "plain", kind: "solid", size: "md", checked: true })]!["paddingBottom"]).toBe(baseline["paddingBottom"]);
      expect(got[id({ density: "compact", tone: "loud", kind: "soft", size: "md", checked: true })]!["paddingBottom"]).toBe("5px");
      // the same layer: soft + lg + plain, the later carrier is unlisted and takes the soft rule's 7px with it
      expect(got[id({ density: "compact", tone: "plain", kind: "soft", size: "lg", checked: false })]!["paddingBottom"]).toBe(baseline["paddingBottom"]);
      expect(got[id({ density: "compact", tone: "plain", kind: "soft", size: "md", checked: false })]!["paddingBottom"]).toBe("7px");
      expect(got[id({ density: "compact", tone: "loud", kind: "soft", size: "lg", checked: false })]!["paddingBottom"]).toBe("5px");
    });
  });
});
