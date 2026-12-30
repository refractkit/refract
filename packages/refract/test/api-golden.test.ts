// Step 158 (M2.1.T1.S2, part B): the public API of `./adapter` and `./options` against its golden, `test/api/*.txt` (docs/output-interface-0.2.md, "The freeze at M2.1"). It reads the built package.
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DIST, ENTRIES, apiLines, compare, format, parse } from "./api-golden";

const REWRITE = "pnpm --filter @refractkit/core api:write";
const golden = (entry: string): URL => new URL(`api/${entry}.txt`, import.meta.url);
const header = (entry: string): string => `# The public API of @refractkit/core/${entry}. Written by \`${REWRITE}\`; do not edit.\n`;

describe("the public API golden", () => {
  it.each(ENTRIES)("./%s is what the golden says", (entry) => {
    const built = apiLines(entry);
    if (process.env["API_GOLDEN"] === "write") writeFileSync(golden(entry), header(entry) + built.map((l) => `${format(l)}\n`).join(""));
    const { breaking, allowed } = compare(parse(readFileSync(golden(entry), "utf8")), built);
    expect(breaking, `STABLE lines of ./${entry} were removed or changed. That is breaking (a minor 0.x release with a migration note): undo it, unless the freeze table allows it`).toEqual([]);
    expect(allowed, `./${entry} changed in a way that is allowed (an added line, or an experimental one; an added REQUIRED member of a type adapters write is still breaking): rewrite the golden with \`${REWRITE}\``).toEqual([]);
  });

  // the freeze table's experimental rows: everything else is stable
  it("marks experimental exactly the rows that stay experimental", () => {
    const lines = ENTRIES.flatMap((e) => parse(readFileSync(golden(e), "utf8")));
    const whole = new Set(lines.filter((l) => l.experimental && !l.key.includes(".")).map((l) => l.key));
    const marked = lines.filter((l) => l.experimental && !whole.has(l.key.split(".")[0]!)).map((l) => l.key);
    expect([...whole, ...marked].sort()).toEqual([
      // the part queries, until the React Native adapter
      "PartContext", "PartEntry", "Resolved", "Core.entries", "Core.resolve", "Core.contexts", "Core.mergeEntries",
      // after the freeze
      "AdapterFloor", "AdapterSpec.floor", "ColourCheck", "TokenInfo", "SurfaceSubjects", "PrintContext.raw", "PrintContext.layers", "Core.checks", "Core.tokenInfo", "Core.uncovered", "Core.twinsOf",
      "ThemeModel.derivations", "DerivationCell", "DerivationFunction", "DerivationLadder", "DerivationResolved", "DerivationScale", "DerivationSeed", "DerivationToken", "Derivations",
    ].sort());
  });

  it("names the line when an export or a stable member is removed or a stable type changes", () => {
    const file = `${DIST}core/output/adapter.d.ts`;
    const entry = `${DIST}adapter.d.ts`;
    const held = parse(readFileSync(golden("adapter"), "utf8"));
    const broken = (path: string, from: string, to: string): string => {
      const text = readFileSync(path, "utf8");
      expect(text).toContain(from);
      return compare(held, apiLines("adapter", new Map([[path, text.replace(from, to)]]))).breaking.join("\n");
    };
    expect(broken(entry, "isColor, ", "")).toContain("removed: stable isColor |");
    expect(broken(file, "    fix?: string;\n", "")).toContain("removed: stable ReportInput.fix |");
    expect(broken(file, "    prefix: string;", "    prefix: number;")).toContain("changed: stable PrintContext.prefix | prefix: string;");
  });
});
