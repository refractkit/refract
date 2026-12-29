// Step 110 (M2.1.T3.S2b): a responsive entry's value is the token's at that width. `follow` at md reads gap at md (24, not gap's base 16); `echo`, a plain reference to gap with no `at` of its own,
// prints gap's widths (core's `via` entries), naming the breakpoints.
import { expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { json } from "../src/index.ts";

it("prints follow at md as gap at md, and echo's widths from gap", async () => {
  const theme = {
    format: 2,
    breakpoints: { sm: 640, md: 768, lg: 1024 },
    layout: { spacing: { gap: { base: 16, at: { sm: 20, md: 24 } }, follow: { base: 4, at: { md: { ref: "layout.spacing.gap" } } }, echo: { ref: "layout.spacing.gap" }, plain: 8 } },
  };
  const r = await build(theme as never, { prefix: "df", adapters: ["json"] } as never, { adapters: { json } });
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const tokens = JSON.parse(r.outputs["json"]!["theme.json"] as string).tokens;
  expect(tokens["layout.spacing.follow"]).toEqual({ value: { value: 4, unit: "px" }, responsive: [{ condition: { at: { min: "md" } }, value: { value: 24, unit: "px" } }] });
  expect(tokens["layout.spacing.echo"]).toEqual({
    value: { value: 16, unit: "px" },
    responsive: [{ condition: { at: { min: "sm" } }, value: { value: 20, unit: "px" } }, { condition: { at: { min: "md" } }, value: { value: 24, unit: "px" } }],
  });
  expect(tokens["layout.spacing.plain"]).toEqual({ value: { value: 8, unit: "px" } });
});
