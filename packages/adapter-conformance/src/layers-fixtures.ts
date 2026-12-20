// The layers form's own fixtures (M1.T6.S16): the worked example with its blue island, and the component themes (M1.T5.S11) the three-engine tests read one by one: a moded part rule, a conditioned `sets` part as a brand mode and as an island.
import { pathToFileURL } from "node:url";
import { golden } from "@theme-registry/theme-fixtures";
import type { LayersFixture } from "./layers.ts";

/** A part with a moded rule: cells, a combination cell, the Q891 fallback, Q890 unlisted forms (components-moded-parts.test.ts). */
export const modedPartsTheme = {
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

// A part with a conditioned `sets`, its child, and a brand: `withBrands` (the brand as a value-only mode), `parent` and `delta` (the brand as an island child; components-sets-brand.test.ts).
export const spacing = (a: number, b: number) => ({ layout: { spacing: { sm: { base: a, modes: { tone: { loud: b } } } } } });
export const parent = {
  format: 2,
  modes: { tone: ["plain", "loud"] },
  ...spacing(8, 16),
  components: {
    c: {
      axes: { kind: ["solid", "soft"] },
      parts: {
        root: { css: { paddingLeft: { ref: "layout.spacing.sm" } }, when: [{ if: { axis: { kind: "soft" } }, sets: { tone: "loud" } }] },
        child: { css: { paddingTop: { ref: "layout.spacing.sm" } } },
      },
    },
  },
};
export const withBrands = { ...parent, brands: { x: spacing(10, 20) } };
export const delta = { format: 2, extends: parent, ...spacing(10, 20) };

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (f: string): Promise<R> => ((await import(pathToFileURL(golden("theme", f)).href)) as R)["default"] as R;

/** The suite's own fixtures: the golden (with its island), the moded part rule, the conditioned `sets` as a brand mode and as an island. The island's `sets` is the parent's inside it (a known gap, ADR 0010: an island prints no component rules). */
export async function layersFixtures(): Promise<LayersFixture[]> {
  return [
    { name: "golden", theme: await load("theme.ts"), islands: [{ name: "blue", theme: await load("brand-blue.ts") }] },
    { name: "moded-parts", theme: modedPartsTheme },
    { name: "sets-brand-mode", theme: withBrands },
    { name: "sets-brand-island", theme: parent, islands: [{ name: "x", theme: delta }], known: [
      // the conditioned `sets` of the part is the parent's inside the island (it holds the parent's loud value, 16px, where the island says 20px); step 153 pins the missing copy, a tracked fix step follows
      ...[
        { part: "c.root", property: "paddingLeft", context: { axes: { kind: "soft" } } },
        { part: "c.root", property: "paddingLeft", context: { axes: { kind: "soft" }, modes: [{ tone: "loud" }] } },
        { part: "c.child", property: "paddingTop", context: { axes: { kind: "soft" } } },
        { part: "c.child", property: "paddingTop", context: { axes: { kind: "soft" }, modes: [{ tone: "loud" }] } },
        { part: "c.root", property: "paddingLeft", context: { axes: { kind: "soft" }, modes: [{ tone: "loud", onScope: true }] } },
        { part: "c.child", property: "paddingTop", context: { axes: { kind: "soft" }, modes: [{ tone: "loud", onScope: true }] } },
      ].map((k) => ({ scope: "x", ...k, got: "16px", why: "an island prints no component rules, so a conditioned sets stays the parent's inside it (the island's own copy is missing; components-sets-brand.test.ts pins it)" })),
    ] },
  ];
}
