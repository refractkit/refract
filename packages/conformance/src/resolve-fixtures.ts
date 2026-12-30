// The resolve form's default fixtures: the layers form's component themes, and one for what those have no case of.
import type { Fixture } from "./fixtures.js";
import { layersFixtures } from "./layers-fixtures.js";
import type { ResolveFixture } from "./resolve.js";

/** `data`, `aria`, a direction and a pseudo-element; a token that changes at a width, read with no `at` rule on the part; and what a label inherits: its root's colour per state, axis and aria value, and a mode the root sets. */
export const factsTheme: Fixture = {
  name: "facts",
  theme: {
    format: 2,
    modes: { tone: ["plain", "loud"] },
    breakpoints: { md: 768, lg: 1024 },
    colors: { ink: "#111111", soft: "#222222", over: "#333333", sorted: "#444444" },
    layout: { spacing: { gap: { base: 4, at: { md: 8 } }, pad: { base: 2, modes: { tone: { loud: 6 } } } } },
    typography: { fontSize: { base: 16, body: { base: 14, at: { lg: 18 } } } },
    components: {
      row: {
        axes: { kind: ["solid", "soft"] },
        parts: {
          root: {
            css: { color: { ref: "colors.ink" }, fontSize: { ref: "typography.fontSize.body" }, paddingTop: { ref: "layout.spacing.gap" }, paddingBottom: "1px", marginTop: "1px", marginBottom: "1px" },
            states: { hover: { css: { color: { ref: "colors.over" } } } },
            pseudo: { before: { css: { content: '""', opacity: 0.5 } } },
            when: [
              { if: { axis: { kind: "soft" } }, css: { color: { ref: "colors.soft" } }, sets: { tone: "loud" } },
              { if: { data: { open: "yes" } }, css: { paddingBottom: "2px" } },
              { if: { aria: { sort: "ascending" } }, css: { marginTop: "3px", color: { ref: "colors.sorted" } } },
              { if: { env: [{ dir: "rtl" }] }, css: { marginBottom: "4px" } },
            ],
          },
          label: { css: { paddingLeft: { ref: "layout.spacing.pad" } } },
        },
      },
    },
  },
};

/** @experimental */
export async function resolveFixtures(): Promise<ResolveFixture[]> {
  return [...(await layersFixtures()), factsTheme];
}
