// Step 305 item 8 (M1.T9.S72): a brand holding only a refused key is told the refusal once, with no second `shape.empty`.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";

const NONE = { adapters: [] } as unknown as RefractConfig;
const codes = async (brands: object) => (await build({ format: 2, colors: { ink: "#111111" }, brands } as never, NONE)).messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`);

describe("a brand with only a refused key", () => {
  it("globals alone: the refusal, and no shape.empty", async () => {
    const c = await codes({ acme2: { globals: {} } });
    expect(c).toEqual(["shape.unknown-key brands.acme2.globals"]);
    expect(c.filter((x) => x.startsWith("shape.empty"))).toEqual([]);
  });
  it("an empty brand is still shape.empty", async () => {
    expect((await codes({ acme2: {} })).filter((x) => x.startsWith("shape.empty"))).toHaveLength(1);
  });
});
