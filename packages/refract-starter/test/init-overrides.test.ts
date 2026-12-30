// `refract init --starter` in a new folder: the first build, then `tsc` over overrides of the starter's button that the theme has and does not have.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import ts from "typescript";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const need = createRequire(resolve(__dirname, "x.js"));
const folder = (name: string): string => dirname(need.resolve(`${name}/package.json`));
const made: string[] = [];
afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** A new project with the packages linked and listed, so that init installs nothing. */
const project = (args: string[]): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-starter-init-"));
  made.push(dir);
  const links: Record<string, string> = { core: folder("@refractkit/core"), css: folder("@refractkit/css"), starter: resolve(__dirname, "..") };
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  for (const [n, target] of Object.entries(links)) symlinkSync(target, join(dir, "node_modules", "@refractkit", n), "dir");
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "acme-web", private: true, devDependencies: Object.fromEntries(Object.keys(links).map((n) => [`@refractkit/${n}`, "^0.2.0"])) }));
  execFileSync(process.execPath, [join(links["core"]!, "dist", "cli", "bin.cjs"), "init", ...args], { cwd: dir, stdio: "pipe" });
  return dir;
};

const RIGHT = `button({}, { padding: "lg", margin: "-md", gap: "sm" });
button.root({ kind: "soft" }, { padding: "xs", color: "text", backgroundColor: "surface", borderColor: "border" });
button.root(null, { color: { base: "muted", hover: "accent", "focus-visible": "brand-600" } });
`;
const WRONG = [
  `{ padding: "huge" }`, // no such step
  `{ margin: "lgg" }`,
  `{ color: "nope" }`,
  `{ width: "md" }`, // a family the starter does not list
  `{ borderRadius: "md" }`,
  `{ color: { lg: "accent" } }`, // a condition the colours do not list
  `{ color: { active: "accent" } }`,
  `{ padding: { hover: "md" } }`, // spacing lists no condition
];

let dir = "";
beforeAll(() => {
  dir = project(["--starter"]);
}, 60_000);

/** The diagnostics of one file of the project, as `line: message`. */
const check = (name: string, body: string): string[] => {
  const file = join(dir, name);
  writeFileSync(file, `import button from "./refract/components/button.js";\n${body}`);
  const program = ts.createProgram([file], { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, types: [], skipLibCheck: true });
  return ts.getPreEmitDiagnostics(program).map((d) => `${d.file!.getLineAndCharacterOfPosition(d.start!).line + 1}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`);
};

describe("overrides in a new project", () => {
  it("padding, margin, gap and colour with the starter's tokens and conditions type-check", () => {
    expect(check("right.ts", RIGHT)).toEqual([]);
  });

  it("each value or condition outside what the families list is a type error", () => {
    const errors = check("wrong.ts", WRONG.map((o) => `button({}, ${o});\n`).join(""));
    expect([...new Set(errors.map((e) => Number(e.split(":")[0])))], errors.join("\n")).toEqual(WRONG.map((_, i) => i + 2));
  });
});

describe("init without --starter", () => {
  it("writes a theme with no utility classes", () => {
    const plain = project([]);
    expect(readFileSync(join(plain, "theme.ts"), "utf8")).not.toContain("utilities");
    expect(readFileSync(join(plain, "refract", "theme.css"), "utf8")).not.toMatch(/\.acme-(?:p|bg|text)-/);
  }, 60_000);
});
