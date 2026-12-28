// The `./options` types, from the built `dist` (build first): a schema file imports only that entry and still compiles with `declaration: true`, and the builders take no hook of core's own.
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import ts from "typescript";

const diagnose = (name: string): string[] => {
  const file = fileURLToPath(new URL(`./types/${name}`, import.meta.url));
  const options: ts.CompilerOptions = { strict: true, declaration: true, emitDeclarationOnly: true, outDir: "/tmp/refract-options-types", module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, skipLibCheck: true, noUncheckedIndexedAccess: true };
  const program = ts.createProgram([file], options);
  const own = (d: ts.Diagnostic): boolean => d.file === undefined || d.file.fileName === file;
  return [...ts.getPreEmitDiagnostics(program), ...program.emit(undefined, () => undefined, undefined, true).diagnostics].filter(own).map((d) => `${d.code} ${ts.flattenDiagnosticMessageText(d.messageText, "\n").slice(0, 200)}`);
};
describe("@refractkit/core/options types from dist", () => {
  it("a schema file that imports only ./options compiles with declaration output, and Infer gives the options' type", () => {
    expect(diagnose("options-from-dist.ts")).toEqual([]);
  }, 60000);
  it("the builders take node arguments and plain limits only: core's own hooks are type errors", () => {
    expect(diagnose("options-narrow.ts")).toEqual([]);
  }, 60000);
});
