// R70 (first hour, 2026-12-27): a key written one level too high (`typography.scale`) names the one place it fits.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const errors = async (raw: R) => (await build({ format: 2, colors: { brand: "#3b5bdb" }, ...raw } as never, NONE)).messages.filter((m) => m.level === "error");

describe("a key that belongs one level down", () => {
  it("typography.scale points at fontSize.scale with the value written", async () => {
    const e = await errors({ typography: { fontSize: 16, scale: "major-third" } });
    expect(e).toHaveLength(1);
    expect(e[0]!.fix).toBe('did you mean "fontSize.scale"? write fontSize: { scale: "major-third" }');
    expect(e[0]!.fix).not.toContain("allowed:");
  });
  it("a misspelt child key is matched too", async () => {
    const e = await errors({ typography: { sclae: 1.2 } });
    expect(e[0]!.fix).toContain('"fontSize.scale"');
  });
  it("a key several children accept names each of them", async () => {
    const e = await errors({ layout: { scale: 1.5 } });
    expect(e[0]!.fix).toContain('"spacing.scale"');
    expect(e[0]!.fix).toContain('"sizes.scale"');
  });
  it("a key nothing accepts lists no keys a second time", async () => {
    const e = await errors({ typography: { zzz: 1 } });
    expect(e[0]!.problem).toContain("(keys: ");
    expect(e[0]!.fix).toBe("remove it, or rename it to one of the keys listed");
  });
  it("a near key of the object itself still wins", async () => {
    const e = await errors({ typography: { fontSzie: 16 } });
    expect(e[0]!.fix).toBe('did you mean "fontSize"?');
  });
});
