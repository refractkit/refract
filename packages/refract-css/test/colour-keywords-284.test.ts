// Step 284 item 6 (M1.T9.S52): the colour keywords of a shadow or a gradient stop. `transparent` and `currentColor` are valid CSS there and print as written; `inherit` is not, and the schema refuses it.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "../src/index.ts";

const run = async (effects: object) => build({ format: 2, colors: { w: "#ffffff" }, effects } as never, { prefix: "acme", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
const sheet = (r: Awaited<ReturnType<typeof run>>): string => (r.outputs["css"] as Record<string, string>)["theme.css"]!;
const errors = (r: Awaited<ReturnType<typeof run>>): string[] => r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}: ${m.problem}`);
const shadow = (color: string) => ({ shadow: { a: { offsetY: 1, blur: 2, color } } });
const stop = (color: string) => ({ gradient: { g: { type: "radial", stops: [{ color }, { color: { ref: "colors.w" } }] } } });

describe("colour keywords in a structured value (step 284)", () => {
  for (const k of ["currentColor", "transparent"]) {
    it(`${k} prints as written in a shadow layer and a gradient stop`, async () => {
      const s = await run(shadow(k));
      expect(errors(s)).toEqual([]);
      expect(sheet(s)).toContain(`--acme-shadow-a: 0 1px 2px ${k};`);
      const g = await run(stop(k));
      expect(errors(g)).toEqual([]);
      expect(sheet(g)).toContain(`radial-gradient(${k}, var(--acme-color-w))`);
    });
  }
  it("a keyword layer beside a referenced one prints both", async () => {
    const r = await run({ shadow: { a: [{ offsetY: 1, blur: 2, color: "currentColor" }, { offsetY: 4, blur: 8, color: { ref: "colors.w" } }] } });
    expect(errors(r)).toEqual([]);
    expect(sheet(r)).toContain("0 1px 2px currentColor, 0 4px 8px var(--acme-color-w)");
  });
  it("inherit is refused by the schema in both, with the wording of a colour token's", async () => {
    for (const effects of [shadow("inherit"), stop("inherit")]) {
      const r = await run(effects);
      const e = r.messages.filter((m) => m.level === "error");
      expect(e).toHaveLength(1);
      expect(e[0]!.code).toBe("shape.wrong-form");
      expect(e[0]!.problem).toBe('"inherit" is a CSS-wide keyword, not a colour');
      expect(e[0]!.fix).toBe("write a colour, or currentColor to take the text colour");
    }
  });
});
