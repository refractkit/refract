// Step 232 (M2.9) item 3: a step written over a live one in a rem slot is a bare px number in the model; the file holds it as a dimension (it was left out as an invalid dimension).
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { dtcg } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe("3. a rounded step over a live one", () => {
  for (const modifiers of [[{ round: 1 }], [{ multiply: 1.1 }, { round: 1 }]])
    it(`is written in a rem slot (${JSON.stringify(modifiers)}), none left out`, async () => {
      const theme = { format: 2, typography: { fontSize: { base: 16, scale: 1.25, live: true, big: { ref: "typography.fontSize.lg", modifiers } } } };
      const r = await build(theme as never, { prefix: "df", adapters: [{ use: "dtcg" }] } as never, { adapters: { dtcg } } as never);
      const tokens = JSON.parse((r.outputs["dtcg"] as R)["dtcg/base.tokens.json"]) as R;
      expect(tokens["typography"]["fontSize"]["big"]["$value"]).toEqual({ value: modifiers.length === 1 ? 1.25 : 1.375, unit: "rem" });
      expect(r.messages.filter((m) => m.code === "dtcg.left-out")).toEqual([]);
    });
});
