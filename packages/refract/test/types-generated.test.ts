// The generated theme types (A0002 decision 2): `raw-theme.generated.ts` is the emitted types of the one schema.
// Drift fails here; regenerate with `UPDATE_TYPES=1 pnpm --filter @theme-registry/refract test types-generated`.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { emitTs } from "../src/core/schema/index";
import { RawTheme } from "../src/subsystems/index";

const FILE = fileURLToPath(new URL("../src/core/types/raw-theme.generated.ts", import.meta.url));
const HEADER = `// Generated from the schema by test/types-generated.test.ts; do not edit.
// Regenerate with \`UPDATE_TYPES=1 pnpm --filter @theme-registry/refract test types-generated\`.
import type { TokenPath } from "./token-path.js";

`;
const generate = (): string => {
  const roots = [RawTheme, RawTheme.partial()];
  return HEADER + emitTs(roots, { input: roots, tokenPath: "TokenPath" });
};

describe("raw-theme.generated.ts", () => {
  if (process.env["UPDATE_TYPES"]) writeFileSync(FILE, generate());
  it("equals the regenerated text", () => expect(readFileSync(FILE, "utf8")).toBe(generate()));
  it("names the four root types", () => {
    const text = readFileSync(FILE, "utf8");
    for (const n of ["RawTheme", "RawThemeInput", "RawThemePartial", "RawThemePartialInput"]) expect(text).toContain(`export type ${n} = `);
  });
  it("compiles under tsc strict", () => {
    const program = ts.createProgram([FILE], { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, skipLibCheck: true, types: [] });
    expect(ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"))).toEqual([]);
  });
});
