// Q762: the exported model types fit the helpers: an adapter compiled against `dist` (build first) type-checks.
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import ts from "typescript";

describe("the model types from dist", () => {
  it("an adapter that walks token.value and reads rules, owners and conditions compiles with no error", () => {
    const file = fileURLToPath(new URL("./types/adapter-from-dist.ts", import.meta.url));
    const options: ts.CompilerOptions = { strict: true, noEmit: true, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, skipLibCheck: true, noUncheckedIndexedAccess: true };
    const program = ts.createProgram([file], options);
    const found = ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n").slice(0, 200));
    expect(found).toEqual([]);
  }, 60000);

  it("ctx.options is typed from the adapter's own schema through the package exports; an unknown key is a type error", () => {
    const file = fileURLToPath(new URL("./types/adapter-options-from-dist.ts", import.meta.url));
    const options: ts.CompilerOptions = { strict: true, noEmit: true, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, skipLibCheck: true, noUncheckedIndexedAccess: true };
    const program = ts.createProgram([file], options);
    const found = ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n").slice(0, 200));
    expect(found).toEqual([]);
  }, 60000);
});
