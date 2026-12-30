// M1.T7.S16 (213): `scale.at` under `retheme`. A pinned step is fixed where it is pinned and follows the seed and the ratio everywhere else, in a plain and in a live scale; the pins travel in the derivation data: `scales[..].at` and `.cells` as written, and the printed text of each pinned step in `tokens[..].cells` (a colour's cell shape).
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "../src/index.ts";
import { loadModule } from "./load-module.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const MODES = { density: { values: ["roomy", "compact"], flip: false } };
/** retheme({ spacing base 8 }) of a spacing scale (base 4), as its blocks: the root's declarations and each mode's. */
async function rethemed(scale: R, live: boolean, extra: R = {}): Promise<{ blocks: Record<string, Record<string, string>>; data: R }> {
  const theme = { format: 2, modes: MODES, layout: { spacing: { base: 4, scale, ...(live && { live: true }), ...extra } } };
  const r = await build(theme as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const m = (await loadModule(r.outputs["css"] as Record<string, string>)) as R;
  const out = m["retheme"]({ layout: { spacing: { base: 8 } } }) as { css: string };
  const blocks: Record<string, Record<string, string>> = {};
  for (const [, sel, body] of out.css.matchAll(/^ {2}(:root[^{]*) \{\n([^}]*)\n {2}\}/gm)) {
    blocks[sel!.trim()] = Object.fromEntries([...body!.matchAll(/(--[\w-]+): ([^;]+);/g)].map((x) => [x[1]!, x[2]!]));
  }
  return { blocks, data: m["data"] as R };
}
const ROOT = ":root";
const COMPACT = ':root :where([data-df-density="compact"])';
const ROOMY = ':root :where([data-df-density="roomy"])';
const compactAt = { modes: { density: { compact: { scale: { at: { lg: 22 } } } } } };

describe("retheme keeps the pins of a scale", () => {
  for (const live of [false, true]) {
    const word = live ? "a live scale" : "a plain scale";
    it(`${word}: a base pin stays, the other steps follow the new seed`, async () => {
      const { blocks, data } = await rethemed({ ratio: 1.5, at: { lg: 20 } }, live);
      expect(blocks[ROOT]!["--df-spacing-lg"]).toBe("20px");
      if (!live) expect(blocks[ROOT]!["--df-spacing-xl"]).toBe("18px"); // 8 × 1.5², not the 4-px seed's 9
      else expect(blocks[ROOT]!["--df-spacing-xl"]).toContain("pow(var(--df-spacing-ratio), 2)");
      expect(data["scales"]["layout.spacing"].at).toEqual({ lg: 20 });
      expect(data["tokens"]["layout.spacing.lg"].cells).toEqual([{ v: "20px" }]); // the base cell, as the sheet prints the pin
      expect(data["tokens"]["layout.spacing.xl"].cells).toBeUndefined();
      expect(data["tokens"]["layout.spacing.lg"].scale).toBe("layout.spacing"); // the link stays: the runtime reads the pin from the scale
    });
    it(`${word}: a mode-only pin holds in that mode, and the other mode follows the new seed`, async () => {
      const { blocks, data } = await rethemed({ ratio: 1.5 }, live, compactAt);
      expect(blocks[COMPACT]!["--df-spacing-lg"]).toBe("22px");
      if (!live) {
        expect(blocks[ROOMY]!["--df-spacing-lg"]).toBe("12px"); // 8 × 1.5: the seed moved
        expect(blocks[ROOT]!["--df-spacing-lg"]).toBe("var(--df-density-roomy, 12px) var(--df-density-compact, 22px)");
      } else {
        expect(blocks[ROOMY]!["--df-spacing-lg"]).toContain("pow(var(--df-spacing-ratio), 1)");
      }
      expect(data["scales"]["layout.spacing"].cells).toEqual([{ modes: { density: "compact" }, steps: { lg: 1 }, at: { lg: 22 } }]);
      expect(data["tokens"]["layout.spacing.lg"].cells).toEqual([{ modes: { density: "compact" }, v: "22px" }, {}]); // roomy follows the seed
      expect(data["tokens"]["layout.spacing.xl"].cells).toBeUndefined();
    });
  }
  it("a base pin in a rem slot prints in rem, and a pin written in rem is printed as written", async () => {
    const a = await rethemed({ ratio: 1.5, at: { lg: 20 } }, false, { unit: "rem" });
    expect(a.blocks[ROOT]!["--df-spacing-lg"]).toBe("1.25rem");
    const b = await rethemed({ ratio: 1.5, at: { lg: "2rem" } }, false, { unit: "rem" });
    expect(b.blocks[ROOT]!["--df-spacing-lg"]).toBe("2rem");
  });
});
