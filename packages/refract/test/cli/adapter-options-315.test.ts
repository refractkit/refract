// A package adapter that gives an options schema is checked through the command line too: no `config.adapter-unchecked`, a typo is `config.adapter-option` with a position in the config.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const made: string[] = [];
const schemaAdapter = `import { defineAdapter } from "@refractkit/core/adapter";
import { obj, oneOf, opt, str, rec, req, bool } from "@refractkit/core/options";
export default defineAdapter({
  name: "mine",
  capabilities: { kinds: ["color"], cascade: "tokens" },
  options: obj({ header: opt(str()), names: opt(oneOf(["path", "identifier"])), "head.er": opt(str()), modes: opt(str()), shadow: opt(oneOf(["soft", "hard"])), files: opt(str()), nested: opt(obj({ depth: opt(str()) })) }),
  print: (model, core, ctx) => [{ path: "out.json", contents: JSON.stringify(ctx.options) }],
});
`;
const plainAdapter = `import { defineAdapter } from "@refractkit/core/adapter";
export default defineAdapter({ name: "plain", capabilities: { kinds: ["color"], cascade: "tokens" }, print: () => [] });
`;
const project = (adapters: unknown[], files: Record<string, string> = {}): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-opts-"));
  made.push(dir);
  const all: Record<string, string> = { "theme.json": JSON.stringify({ format: 2, colors: { ink: "#111111" } }), "refract.config.json": JSON.stringify({ adapters }), "mine.mjs": schemaAdapter, "plain.mjs": plainAdapter, ...files };
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  return dir;
};
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const run = async (cwd: string, ...args: string[]) => {
  let out = "";
  let err = "";
  const code = await main(["build", ...args], { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
  return { code, text: out + err };
};

describe("a package adapter's options schema through the command line", () => {
  it("prints no unchecked note for an adapter that gave a schema, and still prints it for one that did not", async () => {
    const withSchema = await run(project([{ use: "./mine.mjs", name: "mine", header: "x" }]));
    expect(withSchema.text).not.toContain("adapter-unchecked");
    expect(withSchema.code).toBe(0);
    const noSchema = await run(project([{ use: "./plain.mjs", name: "plain", header: "x" }]));
    expect(noSchema.text.match(/config\.adapter-unchecked/g)).toHaveLength(2); // the config's note, and the adapter's own
  });
  it("a typo is config.adapter-option with the nearest name, at the config line", async () => {
    const r = await run(project([{ use: "./mine.mjs", name: "mine", hedaer: "x" }]));
    expect(r.text).toMatch(/refract\.config\.json[^\n]*error\[config\.adapter-option\][^\n]*mine takes no option "hedaer"[^\n]*did you mean "header"/);
    expect(r.text).not.toContain("adapter-unchecked");
    expect(r.code).not.toBe(0);
  });
  it("--only <instance> checks that instance's options as a full build does", async () => {
    const dir = project([{ use: "./mine.mjs", name: "mine", hedaer: "x" }, { use: "./plain.mjs", name: "plain" }]);
    const r = await run(dir, "--only", "mine");
    expect(r.text).toMatch(/refract\.config\.json[^\n]*error\[config\.adapter-option\][^\n]*mine takes no option "hedaer"[^\n]*did you mean "header"/);
    expect(r.code).not.toBe(0);
    const checked = await run(dir, "--check", "--only", "mine");
    expect(checked.text).toContain("config.adapter-option");
    expect(checked.code).not.toBe(0);
  });
  it("--only <other>: an instance it leaves out has its options checked before its hooks run, and a bad one is config.adapter-option, not adapter.failed", async () => {
    const dir = project([{ use: "./mine.mjs", name: "mine", hedaer: "x" }, { use: "./plain.mjs", name: "plain" }]);
    const r = await run(dir, "--only", "plain");
    expect(r.text).toMatch(/refract\.config\.json[^\n]*error\[config\.adapter-option\][^\n]*mine takes no option "hedaer"[^\n]*did you mean "header"/);
    expect(r.text).not.toContain("adapter.failed");
    expect(r.code).not.toBe(0);
  });
  it("--only <other>: an unrun instance with good options is not reported", async () => {
    const dir = project([{ use: "./mine.mjs", name: "mine", header: "x" }, { use: "./plain.mjs", name: "plain" }]);
    const r = await run(dir, "--only", "plain");
    expect(r.text).not.toContain("config.adapter-option");
    expect(r.code).toBe(0);
  });
  it("the no-schema note names the config line, never theme.json", async () => {
    const r = await run(project([{ use: "./plain.mjs", name: "plain", header: "x" }]));
    const lines = r.text.split("\n").filter((l) => l.includes("config.adapter-unchecked") && l.includes("gave no options schema"));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("refract.config.json");
    expect(lines[0]).not.toContain("theme.json");
  });
});
