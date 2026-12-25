// Step 265 item 2: ADR 0002's `typography.mixins.text.h1` (a group `text` of mixins) type-checks in the built declaration files (build first, as adapter-types.test.ts); the fixture has the
// unknown-key cases as `@ts-expect-error`, so a type that accepted them fails here too.
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import ts from "typescript";

describe("grouped mixins against dist", () => {
  it("a group of mixins, nested groups and a group beside a mixin compile; an unknown key in a mixin still fails", () => {
    const file = fileURLToPath(new URL("./types/mixin-groups-from-dist.ts", import.meta.url));
    const options: ts.CompilerOptions = { strict: true, noEmit: true, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, skipLibCheck: true };
    const found = ts.getPreEmitDiagnostics(ts.createProgram([file], options)).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n").slice(0, 200));
    expect(found).toEqual([]);
  }, 60000);
});
