// The layers form's own fixtures (M1.T6.S16): the worked example with its blue island, and the component themes (M1.T5.S11) the three-engine tests read one by one: a moded part rule, a conditioned `sets` part as a brand mode and as an island.
import { goldenBlue, goldenTheme } from "./fixtures-data.js";
import type { LayersFixture } from "./layers.js";

/** A part with a moded rule: cells, a combination cell, the fallback for an unlisted form (components-moded-parts.test.ts). */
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

/** The four condition kinds the form drives beyond states and modes: breakpoints (`at`, a name, a `max`, a literal px edge), containers (the root of `panel` establishes one, `tile` is read inside an anchor), `has` (a descendant's state and axis) and forced colors (an own `forced-colors` entry on a property the engine does not force: a colour is forced on both sides, so it would not discriminate). */
export const conditionsTheme = {
  format: 2,
  breakpoints: { sm: 480, md: 768 },
  modes: { tone: ["plain", "loud"] },
  containers: { $sizes: { sm: 320, md: 480 }, panel: {} },
  components: {
    bp: {
      parts: {
        root: {
          css: { paddingTop: "1px", paddingLeft: "1px", paddingRight: "0px", paddingBottom: "0px", marginTop: "0px", marginLeft: "0px" },
          at: { sm: { css: { paddingTop: "2px" } }, md: { css: { paddingTop: "3px", paddingLeft: "4px" } } },
          when: [
            { if: { at: { max: "sm" } }, css: { paddingRight: "5px" } },
            { if: { at: { min: "1000px", max: "1200px" } }, css: { paddingBottom: "6px" } },
            // conjunctions: an edge is read where the rest of the rule holds (a mode, a state)
            { if: { mode: { tone: "loud" }, at: "md" }, css: { marginTop: "11px" } },
            { if: { state: "checked", at: "sm" }, css: { marginLeft: "12px" } },
          ],
        },
      },
    },
    panel: {
      parts: {
        root: { container: true, css: { display: "block" } },
        body: { css: { paddingTop: "1px" }, at: { "@panel/md": { css: { paddingTop: "9px" } } }, when: [{ if: { container: { panel: { max: "sm" } } }, css: { paddingLeft: "7px" } }] },
      },
    },
    tile: { parts: { root: { css: { paddingTop: "1px" }, at: { "@panel/sm": { css: { paddingTop: "8px" } } } } } },
    menu: {
      axes: { tone: { values: ["plain", "loud"], part: "check" } },
      parts: {
        root: {},
        item: {
          css: { paddingTop: "1px", paddingLeft: "0px" },
          when: [{ if: { has: { part: "check", state: "checked" } }, css: { paddingTop: "9px" } }, { if: { has: { part: "check", axis: { tone: "loud" } } }, css: { paddingLeft: "3px" } }],
        },
        check: {
          css: { paddingTop: "1px", outlineStyle: "solid", outlineWidth: "1px" },
          when: [{ if: { env: ["forced-colors"] }, css: { outlineWidth: "4px" } }],
        },
      },
    },
  },
};

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The suite's own fixtures: the golden (with its island), the moded part rule, the conditioned `sets` as a brand mode and as an island. The island's `sets` is the parent's inside it (a known gap: an island prints no component rules). */
/** A part with a value in every band and under a visitor's setting, and a utility class for each: the class wins in its own band and loses to the part's later ones. The mixin's class has a rule in three layers. */
export const utilitiesTheme = {
  format: 2,
  layout: { spacing: { u: 10 } },
  components: {
    // values near the classes' own: one that shrinks the button much on hover takes it from under the pointer
    mixins: { box: { css: { paddingLeft: "11px", paddingRight: "11px" }, states: { hover: { css: { paddingLeft: "12px" } } }, when: [{ if: { env: ["reduced-motion"] }, css: { paddingLeft: "15px" } }] } },
    b: {
      parts: {
        root: {
          element: "button",
          css: { paddingLeft: "1px", paddingRight: "1px" },
          // the right side has no rule under the setting: a setting's class on it is read against the states alone
          states: { hover: { css: { paddingLeft: "2px", paddingRight: "2px" } }, pressed: { css: { paddingLeft: "3px" } }, disabled: { css: { paddingLeft: "4px", paddingRight: "4px" } } },
          when: [{ if: { env: ["reduced-motion"] }, css: { paddingLeft: "5px" } }],
        },
      },
    },
  },
  utilities: { spacing: { include: { properties: ["paddingLeft", "paddingRight"] }, states: ["hover", "pressed", "disabled"], env: ["reduced-motion"] }, mixins: ["components.mixins.box"] },
};

export async function layersFixtures(): Promise<LayersFixture[]> {
  return [
    { name: "golden", theme: goldenTheme as R, islands: [{ name: "blue", theme: goldenBlue as R }] },
    { name: "moded-parts", theme: modedPartsTheme },
    { name: "conditions", theme: conditionsTheme },
    { name: "utilities", theme: utilitiesTheme },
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
