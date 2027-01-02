// Step 242: Figma reads `.` in a name as `/` and takes only the first of two names that come out alike. Two such tokens cannot reach the Figma files:
// the grammar refuses the names first. (This holds the comment in `figma.ts` to that.)
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { dtcg } from "../src/index.ts";

type R = Record<string, unknown>;
const refused = async (colors: R) => {
  const r = await build({ format: 2, colors } as never, { prefix: "df", adapters: [{ use: "dtcg", for: "figma" }] } as never, { adapters: { dtcg } } as never);
  expect(Object.keys((r.outputs["figma"] ?? {}) as R)).toEqual([]);
  return r.messages.filter((m) => m.level === "error").map((m) => m.code);
};

describe("two names Figma would read alike are refused by the grammar", () => {
  it("names that differ in case only", async () => {
    expect(await refused({ Brand: "#111111", brand: "#222222" })).not.toEqual([]);
    expect(await refused({ accent: { base: "#000000", Hover: "#111111", hover: "#222222" } })).not.toEqual([]);
  });
  it("names that print alike", async () => {
    expect(await refused({ aB: "#111111", "a-b": "#222222" })).not.toEqual([]);
  });
  it("a name with `.` or `/`, which would read as a group", async () => {
    expect(await refused({ a: { base: "#000000", b: "#111111" }, "a.b": "#222222" })).not.toEqual([]);
    expect(await refused({ "a/b": "#222222" })).not.toEqual([]);
  });
});
