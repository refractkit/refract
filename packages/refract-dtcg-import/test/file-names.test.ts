// Step 234 (M2.9): the standard's file names (`*.tokens.json`, `*.resolver.json`) and the root profile on `sets.base`. A file set of 0.2.9 and before (`fixtures/0.2.9/`, its golden with the
// old names and the profile at the resolver's root) imports as it did.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { dtcg } from "@refractkit/dtcg";
import { golden } from "@theme-registry/theme-fixtures";
import { fromDTCG } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const folder = (dir: string): Record<string, string> => Object.fromEntries(readdirSync(dir).map((f) => [f, readFileSync(join(dir, f), "utf8")]));
const now = (): Record<string, string> => folder(golden("expected", "dtcg-profile"));
const before = (): Record<string, string> => folder(fileURLToPath(new URL("fixtures/0.2.9", import.meta.url)));

describe("the file names and the root profile", () => {
  it("the new resolver has nothing at its root but what the schema lists: the profile is on `sets.base`", () => {
    const resolver = JSON.parse(now()["theme.resolver.json"]!) as R;
    expect(Object.keys(resolver)).toEqual(["version", "sets", "modifiers", "resolutionOrder"]);
    expect(resolver["sets"]["base"]["$extensions"]["com.refractkit.profile"]["version"]).toBe(2);
  });

  it("a 0.2.9 file set (old names, the profile at the root) imports to the same raw theme as the new one, as files and as `resolver` with files", async () => {
    const a = await fromDTCG({ files: now() });
    const b = await fromDTCG({ files: before() });
    expect(a.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(b.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(Object.keys(a.raw)).toContain("colors");
    expect(JSON.stringify(b.raw)).toBe(JSON.stringify(a.raw));
    expect(b.themes).toEqual(a.themes);
    const { "resolver.json": resolver, ...files } = before();
    expect(JSON.stringify((await fromDTCG({ resolver, files })).raw)).toBe(JSON.stringify(a.raw));
  });

  it("the round trip is byte-identical: the export of the import is the golden, and the export of a 0.2.9 import too", async () => {
    for (const files of [now(), before()]) {
      const { raw } = await fromDTCG({ files });
      const r = await build(raw, { prefix: "df", adapters: [{ use: "dtcg", profile: true }] } as never, { adapters: { dtcg } } as never);
      const out = Object.fromEntries(Object.entries(r.outputs["dtcg"] as Record<string, string>).map(([f, c]) => [f.replace(/^dtcg\//, ""), c]));
      expect(out).toEqual(now());
    }
  });

  it("one token file alone: `base.tokens.json` is taken before the others, as `tokens.json` was", async () => {
    const other = { x: { $type: "number", $value: 1 } };
    const base = { colors: { ink: { $type: "color", $value: { colorSpace: "srgb", components: [0, 0, 0] } } } };
    for (const name of ["base.tokens.json", "tokens.json"]) {
      const r = await fromDTCG({ files: { "other.tokens.json": other, [name]: base } });
      expect(Object.keys(r.raw["colors"] as R), name).toEqual(["ink"]);
      expect(JSON.stringify(r.raw), name).not.toContain("\"x\"");
    }
  });
});
