// Step 154 (M2.1.T4.S1): the real CSS adapter beside, and against, another member of the CSS family. The other member takes this adapter's class strings, as Sass and styled-components will.
import { describe, expect, it } from "vitest";
import { defineAdapter } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import css from "../src/index.js";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const THEME: R = {
  format: 2,
  colors: { ink: "#111111", paper: "#ffffff" },
  components: { button: { axes: { kind: ["solid", "soft"] }, parts: { root: { css: { color: { ref: "colors.ink" } } }, icon: { css: { color: { ref: "colors.paper" } } } } } },
};
const other = defineAdapter({ name: "other", capabilities: css.capabilities, markup: css.markup, print: (_m: unknown, _c: unknown, ctx: { first?: boolean }) => [{ path: "other.txt", contents: String(ctx.first) }] } as never);
const run = async (adapters: R[]): Promise<R> => {
  const r = (await build(THEME, { prefix: "df", adapters } as never)) as R;
  expect(r.messages.filter((m: R) => m.level === "error")).toEqual([]);
  return r;
};
const SHARED = ["_runtime.js", "_runtime.d.ts", "index.js", "index.d.ts", "components/button.js", "components/button.d.ts"];

describe("the CSS adapter and the family", () => {
  it("another member alone gets the helpers and the manifest's components byte for byte as a css build", async () => {
    const a = await run([{ use: css }]);
    const b = await run([{ use: other }]);
    for (const f of SHARED) {
      expect(a.outputs.css[f], f).toBeDefined();
      expect(b.outputs.other[f], f).toBe(a.outputs.css[f]);
    }
    const parts = (r: R): R => JSON.parse(r.files["manifest.json"]).components;
    expect(parts(b)).toEqual(parts(a));
  });
  it("css after another member prints its stylesheet and no shared file; css first prints them all", async () => {
    const second = await run([{ use: other, out: "o" }, { use: css, out: "c" }]);
    expect(second.outputs.css["theme.css"]).toBeDefined();
    for (const f of [...SHARED, "derivations.js"]) expect(f in second.outputs.css, f).toBe(false);
    expect(second.outputs.other["other.txt"]).toBe("true");
    const first = await run([{ use: css, out: "c" }, { use: other, out: "o" }]);
    for (const f of SHARED) expect([f in first.outputs.css, f in first.outputs.other], f).toEqual([true, false]);
    expect(first.outputs.other["other.txt"]).toBe("false");
  });
});
