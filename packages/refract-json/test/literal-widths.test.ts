// M1.T6.S28 (step 183b): a literal width is written as px in the model, so the JSON output carries `"700px"` for `"43.75rem"` (Q1029).
import { expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { json } from "../src/index.ts";

it("carries 700px for 43.75rem, in the rules", async () => {
  const theme = { format: 2, breakpoints: { md: 768 }, components: { b: { css: { padding: "1px" }, at: { "43.75rem": { css: { padding: "2px" } } } } } };
  const r = await build(theme as never, { prefix: "df", adapters: ["json"] } as never, { adapters: { json } });
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const all = JSON.stringify(r.outputs);
  // the condition is px; the written key stays in a source path, as written
  expect(all).toContain('\\"min\\": \\"700px\\"');
  expect(all).not.toContain('\\"min\\": \\"43.75rem');
});
