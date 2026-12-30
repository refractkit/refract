// A path or a file the user writes that can't be read is a message of its own, never an internal error: a folder where a file belongs, and a token file nested too deeply.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";

const PACKAGES = fileURLToPath(new URL("../../..", import.meta.url));
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

const run = async (files: Record<string, string>, folders: string[], argv: string[]) => {
  const dir = mkdtempSync(join(tmpdir(), "refract-paths-"));
  made.push(dir);
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  for (const [name, folder] of [["core", "refract"], ["css", "refract-css"], ["dtcg-import", "refract-dtcg-import"]] as const) symlinkSync(join(PACKAGES, folder), join(dir, "node_modules", "@refractkit", name), "dir");
  const pkg = { name: "acme-web", devDependencies: { "@refractkit/dtcg-import": "*" } };
  for (const f of folders) mkdirSync(join(dir, f), { recursive: true });
  for (const [name, text] of Object.entries({ "package.json": JSON.stringify(pkg), ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  let out = "";
  const exit = await main([...argv, "--json"], { cwd: dir, stdout: { write: (t) => (out += t) }, stderr: { write: () => undefined } });
  const messages = (JSON.parse(out) as { messages: { code: string; problem: string; file?: string }[] }).messages.filter((m) => m.code !== "config.no-config");
  return { exit, messages };
};
const config = (theme: Record<string, unknown>): string => JSON.stringify({ adapters: [{ use: "css" }], themes: [{ name: "main", ...theme }] });
const resolver = JSON.stringify({ version: "2025.10", sets: { base: { sources: [{ $ref: "tokens.json" }] } }, resolutionOrder: [{ $ref: "#/sets/base" }] });
const nested = (levels: number): string => `${'{"g":'.repeat(levels)}{}${"}".repeat(levels)}`;

describe("a folder where a file belongs", () => {
  it("the config: it is not read as one", async () => {
    const r = await run({}, ["refract.config.json"], ["build"]);
    expect(r.exit).toBe(2);
    expect(r.messages).toMatchObject([{ code: "cli.usage", problem: expect.stringContaining("no theme found") }]);
  });
  it.each(["build", "check"])("a theme path with a .json name, %s", async (command) => {
    const r = await run({ "refract.config.json": config({ theme: "./t.json" }) }, ["t.json"], [command]);
    expect(r.exit).toBe(1);
    expect(r.messages).toMatchObject([{ code: "config.load-failed", problem: "t.json could not be loaded: it is a folder, not a file" }]);
  });
  it("the default theme.json", async () => {
    const r = await run({}, ["theme.json"], ["build"]);
    expect(r.messages).toMatchObject([{ code: "config.load-failed", problem: "theme.json could not be loaded: it is a folder, not a file" }]);
  });
  it("extends", async () => {
    const r = await run({ "theme.json": JSON.stringify({ format: 2, extends: "./base.json" }) }, ["base.json"], ["build"]);
    expect(r.exit).toBe(1);
    expect(r.messages.map((m) => m.code)).toContain("merge.extends-unresolved");
  });
  it("include", async () => {
    const r = await run({ "theme.json": '{"format":2}', "refract.config.json": config({ theme: "./theme.json", include: ["./part.json"] }) }, ["part.json"], ["build"]);
    expect(r.exit).toBe(1);
    expect(r.messages).toMatchObject([{ code: "config.load-failed", problem: "the include file part.json is a folder, not a file" }]);
  });
  it("the file import reads", async () => {
    const r = await run({}, ["tokens.json"], ["import", "tokens.json"]);
    expect(r.exit).toBe(2);
    expect(r.messages).toMatchObject([{ code: "cli.usage", problem: "tokens.json is not a file" }]);
  });
  it("a $ref of the resolver", async () => {
    const r = await run({ "resolver.json": resolver }, ["tokens.json"], ["import", "resolver.json"]);
    expect(r.exit).toBe(1);
    expect(r.messages).toMatchObject([{ code: "import.ref-refused", problem: expect.stringContaining("not a regular file") }]);
  });
});

describe("a token file nested too deeply", () => {
  it.each([
    ["the file imported", { "tokens.json": nested(5000) }, "tokens.json"],
    ["a file the resolver names", { "tokens.json": nested(5000), "resolver.json": resolver }, "resolver.json"],
  ])("%s", async (_, files, input) => {
    const r = await run(files, [], ["import", input]);
    expect(r.exit).toBe(1);
    expect(r.messages).toMatchObject([{ code: "shape.json-syntax", file: "tokens.json", problem: "tokens.json is nested deeper than 64 levels" }]);
  });
  it("64 levels are read: brackets inside a string do not count", async () => {
    const r = await run({ "tokens.json": `{"a":${JSON.stringify("[".repeat(100))},"g":${nested(62)}}` }, [], ["import", "tokens.json"]);
    expect(r.messages.map((m) => m.code)).not.toContain("shape.json-syntax");
  });
});
