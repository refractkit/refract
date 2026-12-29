// R50 (M2.1.T2.S1): adapters and importers declare their message codes, and the config's `messages` can set them. Through the command line: the build checks the `messages` map after the
// adapters load (with the codes they and the installed importers declare), `refract import` checks it with the importers' codes, and an importer that declares its codes reports only those.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const PACKAGES = join(PKG, "..");
const made: string[] = [];
const sayer = `import { defineAdapter } from "@refractkit/core/adapter";
export default defineAdapter({
  name: "say",
  codes: { "say.hello": { level: "note", doc: "#say.hello" }, "say.lossy": { level: "error", doc: "#say.lossy" } },
  capabilities: { kinds: ["color"], cascade: "tokens" },
  print: (model, core, ctx) => (ctx.report({ code: "say.hello", path: "", level: "note", problem: "hello from say" }), [{ path: "out.txt", contents: "x" }]),
});
`;
/** A stand-in importer package declaring its codes in package.json; its function returns a raw theme and the messages `messages` (a JSON literal). */
const importer = (dir: string, messages: unknown[]): void => {
  const p = join(dir, "node_modules", "@acme", "import-x");
  mkdirSync(p, { recursive: true });
  const codes = { "import.x-guessed": { level: "note", doc: "#import.x-guessed" }, "import.x-broken": { level: "error", doc: "#import.x-broken" } };
  writeFileSync(join(p, "package.json"), JSON.stringify({ name: "@acme/import-x", version: "1.0.0", main: "index.js", refract: { importers: [{ kind: "x", patterns: ["*.x.json"], codes }] } }));
  writeFileSync(join(p, "index.js"), `module.exports = { default: async () => ({ raw: { colors: { ink: "#111111" } }, messages: ${JSON.stringify(messages)} }) };`);
};
const project = (config: Record<string, unknown>, files: Record<string, string> = {}, deps: string[] = []): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-codes-"));
  made.push(dir);
  const all: Record<string, string> = { "package.json": JSON.stringify({ name: "@acme/app", dependencies: Object.fromEntries(deps.map((d) => [d, "*"])) }), "theme.json": JSON.stringify({ format: 2, colors: { ink: "#111111" } }), "refract.config.json": JSON.stringify(config), "say.mjs": sayer, ...files };
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  symlinkSync(join(PACKAGES, "refract-css"), join(dir, "node_modules", "@refractkit", "css"), "dir");
  return dir;
};
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const run = async (cwd: string, ...argv: string[]) => {
  let out = "";
  let err = "";
  const code = await main(argv, { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
  return { code, out, err, text: out + err };
};
const say = [{ use: "./say.mjs", name: "say" }];

describe("refract build: the messages map is checked after the adapters load", () => {
  it("an adapter's declared code can be set: off silences it, and nothing is said about the map", async () => {
    const plain = await run(project({ adapters: say }), "build");
    expect(plain.code, plain.text).toBe(0);
    expect(plain.text).toContain("note[say.hello]");
    const off = await run(project({ adapters: say, messages: { "say.hello": "off" } }), "build");
    expect(off.code, off.text).toBe(0);
    expect(off.text).not.toContain("say.hello");
    expect(off.text).not.toContain("config.message");
  });
  it("a declared error can't be lowered, and a misspelling gets the nearest declared code", async () => {
    const lowered = await run(project({ adapters: say, messages: { "say.lossy": "warning" } }), "build");
    expect(lowered.code).toBe(1);
    expect(lowered.text).toMatch(/error\[config\.message-level\][^\n]*say\.lossy is an error and can't be lowered to "warning"/);
    const typo = await run(project({ adapters: say, messages: { "say.helo": "off" } }), "build");
    expect(typo.text).toMatch(/^refract\.config\.json:\d+:\d+: warning\[config\.message-unknown\][^\n]*say\.helo is not a message code of say; did you mean "say\.hello"\?$/m); // at the config's line, as the config's own check says it
  });
  it("a code in css.* stays config.message-package while the installed css adapter declares no codes, naming the package", async () => {
    const r = await run(project({ adapters: ["css"], messages: { "css.brand-selector": "off" } }), "build");
    expect(r.code, r.text).toBe(0);
    expect(r.text).toMatch(/note\[config\.message-package\][^\n]*css\.brand-selector is a code of @refractkit\/css, which is not installed or declares no codes yet/);
  });
  it("an installed importer's declared codes can be set in a build's config; without the importer the import area's code is config.message-package", async () => {
    const dir = project({ adapters: say, messages: { "import.x-guessed": "off" } }, {}, ["@acme/import-x"]);
    importer(dir, []);
    const r = await run(dir, "build");
    expect(r.code, r.text).toBe(0);
    expect(r.text).not.toContain("config.message");
    const none = await run(project({ adapters: say, messages: { "import.x-guessed": "off" } }), "build");
    expect(none.text).toContain("config.message-package");
  });
});

describe("refract import: the importer's declared codes", () => {
  const files = { "a.x.json": "{}" };
  it("the config's messages can set them: off silences one, a misspelling gets the nearest, a declared error can't be lowered", async () => {
    const dir = project({ messages: { "import.x-guessed": "off" } }, files, ["@acme/import-x"]);
    importer(dir, [{ code: "import.x-guessed", level: "note", path: "", problem: "a value was guessed" }]);
    const off = await run(dir, "import", "a.x.json", "--out", "out.json");
    expect(off.code, off.text).toBe(0);
    expect(off.text).not.toContain("import.x-guessed");
    expect(off.text).not.toContain("config.message");
    const typo = project({ messages: { "import.x-guesed": "off" } }, files, ["@acme/import-x"]);
    importer(typo, []);
    expect((await run(typo, "import", "a.x.json", "--out", "out.json")).text).toMatch(/config\.message-unknown[^\n]*did you mean "import\.x-guessed"\?/);
    const lowered = project({ messages: { "import.x-broken": "warning" } }, files, ["@acme/import-x"]);
    importer(lowered, []);
    const l = await run(lowered, "import", "a.x.json", "--out", "out.json");
    expect(l.code).toBe(1);
    expect(l.text).toContain("config.message-level");
  });
  it("an undeclared code the importer reports is a thrown dev error under tests, naming the code and the package", async () => {
    const dir = project({}, files, ["@acme/import-x"]);
    importer(dir, [{ code: "import.x-other", level: "warning", path: "", problem: "something else" }]);
    const r = await run(dir, "import", "a.x.json", "--out", "out.json");
    expect(r.code).toBe(70);
    expect(r.err).toContain("@acme/import-x reported the code import.x-other, which it does not declare");
  });
  it("in production the undeclared code prints at the importer's level, and the import writes", async () => {
    const dir = project({}, files, ["@acme/import-x"]);
    importer(dir, [{ code: "import.x-other", level: "warning", path: "", problem: "something else" }]);
    const saved = { VITEST: process.env["VITEST"], NODE_ENV: process.env["NODE_ENV"] };
    delete process.env["VITEST"];
    process.env["NODE_ENV"] = "production";
    try {
      const r = await run(dir, "import", "a.x.json", "--out", "out.json");
      expect(r.code, r.text).toBe(0);
      expect(r.text).toMatch(/warning\[import\.x-other\][^\n]*something else/);
    } finally {
      for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
});
