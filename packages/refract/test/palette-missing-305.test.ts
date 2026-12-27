// Step 305 item 1 (M1.T9.S72): a role naming a palette that does not exist is an error naming the role and the palettes there are.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const run = async (colors: R) => (await build({ format: 2, colors } as never, NONE)).messages;

describe("a role's palette that does not exist", () => {
  it("is an error that names the role, the palette and the nearest palette there is", async () => {
    const m = await run({ brand: { ladder: "#2563eb" }, bleu: { 500: "#00f" }, accent: { palette: "blue" } });
    const e = m.filter((x) => x.level === "error");
    expect(e).toHaveLength(1);
    expect(e[0]!.path).toContain("accent");
    expect(e[0]!.problem).toContain('"blue"');
    expect(e[0]!.fix).toContain("bleu");
    expect(e[0]!.fix).toContain("brand");
  });
  it("a palette that exists, written out or from a seed, is no error", async () => {
    const m = await run({ brand: { ladder: "#2563eb" }, sand: { 500: "#aa9" }, accent: { palette: "brand", base: 500 }, calm: { palette: "sand" } });
    expect(m.filter((x) => x.level === "error")).toEqual([]);
  });
  it("a missing palette with shade numbers with shade numbers (base, hover) is told once at the palette key, not once per step", async () => {
    const m = await run({ accent: { palette: "blue", base: 500, hover: 600 } });
    const e = m.filter((x) => x.level === "error");
    expect(e).toHaveLength(1);
    expect(e[0]!.path).toBe("colors.accent.palette");
    expect(e[0]!.problem).toBe('"colors.accent" names the palette "blue", and colors has no palette of that name');
  });
});

describe("a palette written as a reference", () => {
  it('"{colors.blue}" is told to write "blue"', async () => {
    const m = await run({ accent: { palette: "{colors.blue}", base: 500 } });
    expect(m.filter((x) => x.level === "error").some((x) => (x.fix ?? "").includes('write "blue"') && !(x.fix ?? "").includes("}"))).toBe(true);
  });
});
