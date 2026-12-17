// The `RefractTokens` augmentation, as `refract build` writes it, in its own `tsc` program (an augmentation would leak into the other type tests).
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("../src/index.ts", import.meta.url));
const TOKENS = fileURLToPath(new URL("../src/core/types/token-path.ts", import.meta.url)).replace(/\.ts$/, "");

/** With `spans`, each diagnostic is the message plus the source text it underlines (the offending path shows there: TS widens the literal in the message). */
const run = (body: string, spans = false): string[] => {
  const dir = mkdtempSync(join(tmpdir(), "strict-"));
  try {
    const file = join(dir, "probe.ts");
    writeFileSync(file, `import { ref } from ${JSON.stringify(SRC.replace(/\.ts$/, ""))};\nimport type { RawThemeInput } from ${JSON.stringify(SRC.replace(/\.ts$/, ""))};\n${body}\nexport { ref };\n`);
    const program = ts.createProgram([file], { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, skipLibCheck: true, types: [] });
    return ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n") + (spans ? `\n${d.file?.text.slice(d.start, d.start! + d.length!)}` : ""));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
const augment = (options = "", module = TOKENS) => `declare module ${JSON.stringify(module)} {
  interface RefractTokens { "colors.brand": true; "colors.ink": true }
  ${options}
}`;

describe("with a tokens augmentation (strictTokens on)", () => {
  it("a known path passes", () => expect(run(`${augment()}\nref("colors.brand");\n({ colors: { x: { base: { ref: "colors.ink" } } } } satisfies RawThemeInput);`)).toEqual([]));
  it("an unknown path in ref() is an error", () => expect(run(`${augment()}\nref("colors.nope");`).join("\n")).toContain("not assignable"));
  it("an unknown path in a value object is an error naming the path", () => {
    const diagnostics = run(`${augment()}\n({ colors: { x: { base: { ref: "colors.nope" as const } } } } satisfies RawThemeInput);`, true).join("\n");
    expect(diagnostics).toContain("colors.nope");
  });
});

describe("with an augmentation through the package entry (what tokens.d.ts writes)", () => {
  const entry = SRC.replace(/\.ts$/, "");
  it("a known path passes, an unknown one is an error", () => {
    expect(run(`${augment("", entry)}\nref("colors.brand");`)).toEqual([]);
    expect(run(`${augment("", entry)}\nref("colors.nope");`).join("\n")).toContain("not assignable");
  });
});

describe("with strictTokens: false", () => {
  const options = "interface RefractTypeOptions { strictTokens: false }";
  it("an unknown path passes", () => expect(run(`${augment(options)}\nref("colors.nope");\n({ colors: { x: { base: { ref: "colors.nope" } } } } satisfies RawThemeInput);`)).toEqual([]));
});
