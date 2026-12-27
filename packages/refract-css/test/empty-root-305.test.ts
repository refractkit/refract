// Step 305 item 5 (M1.T9.S72): a theme with no tokens prints no empty `:root { }` (nor an empty layer around it).
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "../src/index.ts";

const sheet = async (t: object, opts: object = {}): Promise<string> => {
  const r = await build(t as never, { prefix: "acme", adapters: [{ use: "css", ...opts }] } as never, { adapters: { css } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return (r.outputs["css"] as Record<string, string>)["theme.css"] ?? "";
};

describe("no empty :root rule (step 305)", () => {
  it("a theme with no tokens prints no empty rule, in either form", async () => {
    for (const minify of [false, true]) {
      const text = await sheet({ format: 2 }, { minify });
      expect(text).not.toMatch(/\{\s*\}/);
      expect(text).not.toMatch(/:root\s*\{\s*\}/);
    }
  });
});
