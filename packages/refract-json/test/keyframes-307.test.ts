// Step 307 (M1.T9.S74) item 1: a keyframes block with a CSS string travels as data in the JSON file, with no `adapter.unknowable`.
import { expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { json } from "../src/index.ts";

it("carries the transform string as { css }, with no unknowable warning, in JSON", async () => {
  const theme = { format: 2, colors: { ink: "#112233" }, animation: { keyframes: { spin: { from: { transform: "rotate(0deg)", opacity: 0 }, to: { transform: "rotate(45deg)", color: { ref: "colors.ink" } } } } } };
  const r = await build(theme as never, { prefix: "ft", adapters: ["json"] } as never, { adapters: { json } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  expect(r.messages.map((m) => m.code)).not.toContain("adapter.unknowable");
  const t = JSON.parse((r.outputs as Record<string, Record<string, string>>)["json"]!["theme.json"]!).tokens["animation.keyframes.spin"];
  expect(t.unknown).toBeUndefined();
  expect(t.value[0]).toEqual({ selector: "from", declarations: [{ transform: { css: "rotate(0deg)" }, opacity: 0 }] });
  expect(t.value[1].declarations[0]).toEqual({ transform: { css: "rotate(45deg)" }, color: expect.objectContaining({ hex: "#112233" }) });
});
