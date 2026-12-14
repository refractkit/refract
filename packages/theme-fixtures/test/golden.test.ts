import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GOLDEN_VARIANTS, golden } from "../src/index.ts";

const [FULL, CSS_ONLY] = GOLDEN_VARIANTS;

function files(dir: string, base = ""): string[] {
  return readdirSync(join(dir, base)).flatMap((n) => {
    const rel = base ? `${base}/${n}` : n;
    return statSync(join(dir, rel)).isDirectory() ? files(dir, rel) : [rel];
  });
}

describe("css-only twins", () => {
  const cssOnly = files(golden("expected", CSS_ONLY));
  const twins = cssOnly.filter((f) => f !== "manifest.json" && f !== "package.json");

  it("has no scss/ or styled/", () => {
    expect(cssOnly.filter((f) => f.startsWith("scss/") || f.startsWith("styled/"))).toEqual([]);
  });
  it("has the expected twin files", () => {
    expect(twins.length).toBeGreaterThanOrEqual(9);
  });
  it.each(twins)("%s is byte-identical to its full/ twin", (f) => {
    expect(readFileSync(golden("expected", CSS_ONLY, f)).equals(readFileSync(golden("expected", FULL, f)))).toBe(true);
  });
});
