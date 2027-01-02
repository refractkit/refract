// Step 232 (M2.9): a step written over a live one in a rem slot is a length in rem in theme.json (it was a number with no unit).
import { expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { json } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

it("a rounded step over a live rem step keeps its unit", async () => {
  const theme = { format: 2, typography: { fontSize: { base: 16, scale: 1.25, live: true, big: { ref: "typography.fontSize.lg", modifiers: [{ multiply: 1.1 }, { round: 1 }] } } } };
  const r = await build(theme as never, { prefix: "df", adapters: [{ use: "json" }] } as never, { adapters: { json } } as never);
  const out = JSON.parse(Object.values(r.outputs["json"] as Record<string, string>)[0]!) as R;
  expect(out["tokens"]["typography.fontSize.big"]["value"]).toEqual({ value: 1.375, unit: "rem" });
});
