// R50 (M2.1.T2.S1): adapters and importers declare their message codes, and the config's `messages` can set them. Through the command line: the build checks the `messages` map after the
// adapters load (with the codes they and the installed importers declare), `refract import` checks it with the importers' codes, and nothing depends on the run being a test.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";
import { loadProject } from "../../src/node";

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
const importer = (dir: string, messages: unknown[], codes: unknown = { "import.x-guessed": { level: "note", doc: "#import.x-guessed" }, "import.x-broken": { level: "error" } }): void => {
  const p = join(dir, "node_modules", "@acme", "import-x");
  mkdirSync(p, { recursive: true });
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
  it("the installed css adapter's declared code is set; a package area with no adapter in the config is config.message-package, naming the package", async () => {
    const set = await run(project({ adapters: ["css"], messages: { "css.brand-selector": "off" } }), "build");
    expect(set.code, set.text).toBe(0);
    expect(set.text).not.toContain("config.message");
    const r = await run(project({ adapters: ["css"], messages: { "dtcg.left-out": "off" } }), "build");
    expect(r.code, r.text).toBe(0);
    expect(r.text).toMatch(/note\[config\.message-package\][^\n]*dtcg\.left-out is a code of @refractkit\/dtcg, which is not in use here or declares no codes yet/);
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
  it("an undeclared code the importer reports prints at the importer's level and the import writes, in a test run as in production: never exit 70", async () => {
    const saved = { VITEST: process.env["VITEST"], NODE_ENV: process.env["NODE_ENV"] };
    try {
      for (const env of ["test", "production"]) {
        if (env === "production") delete process.env["VITEST"];
        process.env["NODE_ENV"] = env;
        const dir = project({}, files, ["@acme/import-x"]);
        importer(dir, [{ code: "import.x-other", level: "warning", path: "", problem: "something else" }]);
        const r = await run(dir, "import", "a.x.json", "--out", "out.json");
        expect(r.code, r.text).toBe(0);
        expect(r.text).toMatch(/warning\[import\.x-other\][^\n]*something else/);
      }
    } finally {
      for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  it("an importer that throws, returns nonsense or can't be loaded is a message naming the package, never exit 70", async () => {
    const cases: [string, number][] = [['module.exports = { default: () => { throw new Error("boom"); } };', 1], ["module.exports = { default: () => 42 };", 1], ['module.exports = { default: () => ({ raw: {}, messages: [{ code: 1 }] }) };', 1], ['throw new Error("no load");', 2]];
    for (const [text, exit] of cases) {
      const dir = project({}, files, ["@acme/import-x"]);
      importer(dir, []);
      writeFileSync(join(dir, "node_modules", "@acme", "import-x", "index.js"), text);
      const r = await run(dir, "import", "a.x.json", "--out", "out.json");
      expect(r.code, text).toBe(exit);
      expect(r.text, text).toContain("@acme/import-x");
    }
  });
  it("the config's codes of other areas are left alone: an adapter's code, one no installed package has", async () => {
    const dir = project({ adapters: say, messages: { "say.hello": "off", "nope.thing": "off", "css.x": "off", "import.x-guessed": "off" } }, files, ["@acme/import-x"]);
    importer(dir, [{ code: "import.x-guessed", level: "note", path: "", problem: "a value was guessed" }]);
    const r = await run(dir, "import", "a.x.json", "--out", "out.json");
    expect(r.code, r.text).toBe(0);
    expect(r.text).not.toContain("config.message");
    expect(r.text).not.toContain("import.x-guessed");
    expect(r.text).toContain("wrote out.json");
  });
  it("a misspelt core code is core's, not the importer's", async () => {
    const dir = project({ messages: { "import.faild": "error" } }, files, ["@acme/import-x"]);
    importer(dir, []);
    expect((await run(dir, "import", "a.x.json", "--out", "out.json")).text).toMatch(/config\.message-unknown[^\n]*import\.faild is not a message code of this version; did you mean "import\.failed"\?/);
  });
  it("a malformed codes entry is one warning naming the package and the key, in an import and in a build; the good ones still count", async () => {
    const good = { "import.x-guessed": { level: "note" } };
    const cases: [unknown, string[]][] = [
      [{ ...good, "import.x-warn": { level: "warn" }, "other.x": { level: "note" }, "import.x-doc": { level: "note", doc: "" } }, ['["import.x-warn"]', '["other.x"]', '["import.x-doc"]']],
      [["import.x-guessed"], [""]],
      [{ "import.x-guessed": "note" }, ['["import.x-guessed"]']],
    ];
    for (const [codes, keys] of cases) {
      const dir = project({ adapters: say, ...(keys.length === 3 && { messages: { "import.x-guessed": "off" } }) }, files, ["@acme/import-x"]);
      importer(dir, [], codes);
      for (const args of [["import", "a.x.json", "--out", "out.json"], ["build"]]) {
        const r = await run(dir, ...args);
        expect(r.code, r.text).toBe(0);
        expect(r.text.match(/warning\[cli\.usage\]/g), r.text).toHaveLength(keys.length);
        for (const k of keys) expect(r.text).toContain(`the package.json of @acme/import-x declares refract.importers[0].codes${k} in a form that can't be read`);
        expect(r.text).not.toContain("config.message");
      }
    }
  });
});

describe("a model-only run (loadProject) loads no adapter: whose code it is", () => {
  const config = async (c: Record<string, unknown>) => {
    const p = await loadProject({ cwd: project(c) });
    return { themes: p.themes.length, messages: [...p.messages, ...p.themes.flatMap((t) => t.messages)].filter((m) => m.code.startsWith("config.message-")) };
  };
  it("an area no adapter of the config can own is config.message-code, an error at the config's line that stops the run, as in a build", async () => {
    for (const adapters of [["css"], [], undefined]) {
      const r = await config({ ...(adapters !== undefined && { adapters }), messages: { "nope.thing": "off" } });
      expect(r.messages).toMatchObject([{ code: "config.message-code", level: "error", file: "refract.config.json", line: 1, path: 'messages["nope.thing"]' }]);
      expect(r.themes).toBe(0);
    }
  });
  it("an area an adapter of the config may own is a note that the code was not checked", async () => {
    const r = await config({ adapters: [...say, "css"], messages: { "say.hello": "off", "css.x": "off" } });
    expect(r.themes).toBe(1);
    expect(r.messages.map((m) => [m.code, m.level, m.problem])).toEqual([
      ["config.message-package", "note", "say.hello was not checked: this run loads no adapter, and ./say.mjs may declare it"],
      ["config.message-package", "note", "css.x was not checked: this run loads no adapter, and css may declare it"],
    ]);
  });
  it("core's codes and import.* are checked as in a build, each once", async () => {
    const r = await config({ adapters: say, messages: { "shape.near-kye": "off", "import.faild": "off" }, themes: [{ name: "main", theme: "./theme.json", messages: { "dtcg.x": "off" } }] });
    expect(r.messages.map((m) => `${m.code} ${m.path}`).sort()).toEqual(['config.message-package themes[0].messages["dtcg.x"]', 'config.message-unknown messages["import.faild"]', 'config.message-unknown messages["shape.near-kye"]']);
  });
});
