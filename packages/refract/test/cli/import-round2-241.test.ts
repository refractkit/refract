// Step 241 (M2.9): the second review's findings in `refract import`.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const PACKAGES = join(PKG, "..");
const made: string[] = [];
const project = (files: Record<string, string>): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-241-"));
  made.push(dir);
  for (const [name, text] of Object.entries({ "package.json": JSON.stringify({ name: "@acme/app", type: "module", dependencies: { "@refractkit/dtcg-import": "*" } }), ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  for (const [name, to] of Object.entries({ core: PKG, css: join(PACKAGES, "refract-css"), dtcg: join(PACKAGES, "refract-dtcg"), "dtcg-import": join(PACKAGES, "refract-dtcg-import") }))
    symlinkSync(to, join(dir, "node_modules", "@refractkit", name), "dir");
  return dir;
};
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const run = async (cwd: string, ...argv: string[]) => {
  let out = "";
  let err = "";
  const code = await main(argv, { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
  return { code, out, err, all: out + err };
};
const read = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const parsed = (dir: string, f: string): any => JSON.parse(read(dir, f));
const write = (dir: string, f: string, v: unknown): void => writeFileSync(join(dir, f), JSON.stringify(v));
const json = (v: unknown): string => JSON.stringify(v);

const DTCG = { use: "dtcg", profile: true };
const config = (themes?: unknown[]): string => json({ adapters: ["css", DTCG], ...(themes && { themes }) });
const RESOLVER = "refract/dtcg/theme.resolver.json";
const BASE = "refract/dtcg/base.tokens.json";
/** A project built (so exported), ready to import. */
const exported = async (files: Record<string, string>): Promise<string> => {
  const dir = project(files);
  const r = await run(dir, "build");
  expect(r.code, r.all).toBe(0);
  return dir;
};
const colour = (components: number[], colorSpace = "srgb") => ({ colorSpace, components });

describe("1. a JSON theme with an alias round-trips", () => {
  const theme = { format: 2, colors: { ink: "#112233", link: "{colors.ink}" } };
  const files = { "refract.config.json": config(), "theme.json": json(theme) };

  it("to .json, as written", async () => {
    const dir = await exported(files);
    const r = await run(dir, "import", RESOLVER, "--out", "out/theme.json");
    expect(r.code, r.all).toBe(0);
    expect(parsed(dir, "out/theme.json")).toEqual(theme);
  });

  it("to .ts, as ref() with its import", async () => {
    const dir = await exported(files);
    const r = await run(dir, "import", RESOLVER, "--out", "out/theme.ts");
    expect(r.code, r.all).toBe(0);
    const text = read(dir, "out/theme.ts");
    expect(text).toContain('import { ref } from "@refractkit/core";\n');
    expect(text).toContain('link: ref("colors.ink"),');
  });

  it("with an edit to pin, which is checked as JSON too", async () => {
    const dir = await exported({ "refract.config.json": config(), "theme.json": json({ format: 2, colors: { ink: "#112233", link: "{colors.ink}", brand: { ladder: "#336699" } } }) });
    const doc = parsed(dir, BASE);
    doc.colors.brand["200"].$value = colour([1, 0, 0]);
    write(dir, BASE, doc);
    const r = await run(dir, "import", RESOLVER, "--out", "out/theme.json");
    expect(r.code, r.all).toBe(0);
    expect(r.all).not.toContain("edit-unapplied");
    expect(parsed(dir, "out/theme.json").colors.brand.ladder.at["200"]).toBe("#ff0000");
  });

  it("a child theme too, its own alias kept", async () => {
    const dir = await exported({
      "refract.config.json": config([{ name: "main", theme: "./base.json" }, { name: "isl", theme: "./isl.json", route: "island" }]),
      "base.json": json({ format: 2, colors: { ...theme.colors, spare: "#222222" } }),
      "isl.json": json({ format: 2, extends: "./base.json", colors: { ink: "{colors.spare}", spare: "#000000" } }),
    });
    for (const ext of ["json", "ts"]) {
      const r = await run(dir, "import", RESOLVER, "--out", `${ext}/t.${ext}`);
      expect(r.code, r.all).toBe(0);
    }
    expect(parsed(dir, "json/t.isl.json").colors.ink).toBe("{colors.spare}");
    expect(read(dir, "ts/t.isl.ts")).toContain('ink: ref("colors.spare"),');
  });
});

describe("1. a theme with no alias is checked as before", () => {
  it("a TS theme with a preset object is still written to .json", async () => {
    const dir = await exported({ "refract.config.json": config(), "theme.ts": `export default { presets: { lib: { name: "lib", version: "1.0.0", library: { lib: "^1.0.0" }, states: { open: [{ data: { state: "open" } }] } } }, colors: { ink: "#111111" } };\n` });
    const r = await run(dir, "import", RESOLVER, "--out", "out/t.json");
    expect(r.code, r.all).toBe(0);
  });
});

describe("2. a token file alone may name a token as a prototype's key", () => {
  it("imports with a trailing _", async () => {
    const c = JSON.stringify({ $value: colour([0, 0, 0]) });
    const dir = project({ "names.tokens.json": `{"color":{"$type":"color","constructor":${c},"prototype":${c},"__proto__":${c}}}` });
    const r = await run(dir, "import", "names.tokens.json");
    expect(r.code, r.all).toBe(0);
    expect(Object.keys(parsed(dir, "theme.json").colors)).toEqual(["constructor_", "prototype_", "proto__"]);
  });
});

describe("3. a child of an imported object extends the file the import writes", () => {
  const parent = `import { ref } from "@refractkit/core";
export default { colors: { brand: { ladder: "#6d28d9" }, ink: "#111111" }, components: { button: { css: { background: ref("colors.brand.600"), color: ref("colors.ink") } } } };
`;
  const child = (from: string, body: string): string => `import theme from "./${from}";\nexport default { extends: theme, ${body} };\n`;
  const files = {
    "refract.config.json": config([
      { name: "brandx", theme: "./theme.ts" },
      { name: "blue", theme: "./blue.ts", route: "island" },
      { name: "deep", theme: "./deep.ts", route: "island" },
      { name: "dark", theme: "./dark.ts", route: "mode" },
    ]),
    "theme.ts": parent,
    "blue.ts": child("theme.ts", 'colors: { brand: "#2563eb" }'),
    "deep.ts": child("blue.ts", 'colors: { ink: "#222222" }'),
    "dark.ts": child("theme.ts", 'colors: { ink: "#333333" }'),
  };

  it.each(["json", "ts"])("islands, a nested one and a brand, as %s; the css is the same", async (ext) => {
    const dir = await exported(files);
    const before = read(dir, "refract/theme.css");
    const r = await run(dir, "import", RESOLVER, "--out", `out/t.${ext}`);
    expect(r.code, r.all).toBe(0);
    expect(r.all).not.toContain("extends-imported");
    const ext_ = (name: string): string | undefined => /"?extends"?: "([^"]+)"/.exec(read(dir, `out/t.${name}.${ext}`))?.[1];
    expect([ext_("blue"), ext_("deep"), ext_("dark")]).toEqual([`./t.${ext}`, `./t.blue.${ext}`, `./t.${ext}`]);
    write(dir, "refract.config.json", JSON.parse(files["refract.config.json"].replace(/\.\/(theme|blue|deep|dark)\.ts/g, (_m, n) => `./out/t${n === "theme" ? "" : `.${n}`}.${ext}`)));
    const again = await run(dir, "build");
    expect(again.code, again.all).toBe(0);
    expect(read(dir, "refract/theme.css")).toBe(before);
  });

  it("a theme whose own parent is an object keeps the warning and is written when it builds", async () => {
    const dir = await exported({
      "refract.config.json": config(),
      "theme.ts": `const parent = { colors: { brand: "#6d28d9", white: "#ffffff" } };\nexport default { extends: parent, colors: { brand: "#166534" } };\n`,
    });
    const r = await run(dir, "import", RESOLVER, "--out", "out/t.json");
    expect(r.code, r.all).toBe(0);
    expect(r.all).toContain("import.extends-imported");
    expect(parsed(dir, "out/t.json")).toEqual({ format: 2, colors: { brand: "#166534" } });
  });
});

describe("7. the last brand value takes the brands key with it", () => {
  it("deleting the only token a brand changes", async () => {
    const dir = await exported({ "refract.config.json": config(), "theme.json": json({ format: 2, colors: { ink: "#111111", bg: "#ffffff" }, brands: { ocean: { colors: { ink: "#0369a1" } } } }) });
    const doc = parsed(dir, BASE);
    delete doc.colors.ink;
    write(dir, BASE, doc);
    const r = await run(dir, "import", RESOLVER, "--out", "out/t.json");
    expect(r.code, r.all).toBe(0);
    expect(r.all).toContain("import.deleted");
    expect(parsed(dir, "out/t.json")).toEqual({ format: 2, colors: { bg: "#ffffff" } });
  });
});

describe("8. a $value that cannot be read", () => {
  const theme = { format: 2, colors: { ink: "#111111", soft: "{colors.ink}", spare: "#222222" } };
  const files = { "refract.config.json": config(), "theme.json": json(theme) };

  it("keeps the value the profile recorded", async () => {
    const dir = await exported(files);
    const doc = parsed(dir, BASE);
    // a file written before 0.2.9 recorded `written` on a plain token too
    doc.colors.ink.$extensions = { "com.refractkit.profile": { written: { default: doc.colors.ink.$value } } };
    doc.colors.ink.$value = "banana";
    write(dir, BASE, doc);
    const r = await run(dir, "import", RESOLVER, "--out", "out/t.json");
    expect(r.code, r.all).toBe(0);
    expect(r.all).toContain('the `color` value of `colors.ink` could not be read (the file has "banana")');
    expect(r.all).toContain("the value the profile recorded is kept");
    expect(parsed(dir, "out/t.json").colors.ink).toBe("#111111");
  });

  it("with none recorded, says so and names what was written", async () => {
    const dir = await exported(files);
    const doc = parsed(dir, BASE);
    doc.colors.spare.$value = "banana";
    write(dir, BASE, doc);
    const r = await run(dir, "import", RESOLVER, "--out", "out/t.json");
    expect(r.code, r.all).toBe(0);
    expect(r.all).toContain('`colors.spare` could not be read (the file has "banana")');
    expect(r.all).toContain("the profile records no value for a token written as a literal");
  });
});

describe("minors", () => {
  it("format stays first in a child theme", async () => {
    const dir = await exported({
      "refract.config.json": config([{ name: "main", theme: "./themes/brand.json" }]),
      "themes/base.json": json({ format: 2, colors: { brand: "#4c6ef5" } }),
      "themes/brand.json": json({ format: 2, extends: "./base.json", colors: { brand: "#2b8a3e" } }),
    });
    const r = await run(dir, "import", RESOLVER, "--out", "themes/out.json");
    expect(r.code, r.all).toBe(0);
    expect(Object.keys(parsed(dir, "themes/out.json"))).toEqual(["format", "extends", "colors"]);
  });

  it("the next: line names the config's theme", async () => {
    const dir = await exported({ "refract.config.json": config([{ name: "brandx", theme: "./base.json" }]), "base.json": json({ format: 2, colors: { brand: "#4c6ef5" } }) });
    const r = await run(dir, "import", RESOLVER, "--out", "out/t.json");
    expect(r.all).toContain('next: add it to refract.config.json: "themes": [{ "name": "brandx", "theme": "./out/t.json" }]');
  });

  it("an edit to a colour outside sRGB says the pin cannot hold it", async () => {
    const dir = await exported({ "refract.config.json": config(), "theme.json": json({ format: 2, colors: { brand: { ladder: "#336699" } } }) });
    const doc = parsed(dir, BASE);
    doc.colors.brand["200"].$value = colour([0, 1, 0], "display-p3");
    write(dir, BASE, doc);
    const r = await run(dir, "import", RESOLVER, "--out", "out/t.json");
    expect(r.code, r.all).toBe(0);
    expect(r.all).toContain("outside sRGB, which a pin cannot hold");
    expect(r.all).toContain("write one inside sRGB at `colors.brand.ladder.at.200`");
  });
});
