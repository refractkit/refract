// Step 193b (M1.T8.S2b): `refract check --fix`. Run in memory against temp projects under the OS temp dir; every temp folder is removed afterwards.
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";
import { CODES } from "../../src/core/messages/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const CSS_PKG = join(PKG, "..", "refract-css");
const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "check-fix");
const made: string[] = [];
/** A temp project. The core package resolves under its real name (`@refractkit/core`); `core: false` links neither (a theme that cannot import the core package). */
const project = (files: Record<string, string>, o: { core?: boolean; sub?: string } = {}): string => {
  const root = mkdtempSync(join(tmpdir(), "refract-fix-"));
  made.push(root);
  const dir = o.sub === undefined ? root : join(root, o.sub);
  mkdirSync(dir, { recursive: true });
  for (const [name, text] of Object.entries(files)) put(root, name, text);
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(CSS_PKG, join(dir, "node_modules", "@refractkit", "css"), "dir");
  if (o.core !== false) symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  return dir;
};
const put = (root: string, name: string, text: string): void => {
  mkdirSync(dirname(join(root, name)), { recursive: true });
  writeFileSync(join(root, name), text);
};
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const run = async (cwd: string, ...argv: string[]) => {
  let out = "";
  let err = "";
  const hooks = hookOf.get(cwd);
  const code = await main(argv, { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) }, ...(hooks && { fix: hooks }) });
  return { code, out, err };
};
const hookOf = new Map<string, NonNullable<Parameters<typeof main>[1]["fix"]>>();
const envelope = (out: string): Record<string, any> => JSON.parse(out); // eslint-disable-line @typescript-eslint/no-explicit-any
const read = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
const CONFIG = JSON.stringify({ adapters: [{ use: "css" }] });
const stat = (dir: string, f: string): number => statSync(join(dir, f)).mtimeMs;

const JSON_THEME = `{
  "colors": { "brand": { "500": "#336699", "900": "#112233" }, "on": "colors.brand.900" },
  "components": {
    "button": {
      "parts": {
        "root": { "css": { "background-color": "colors.brand.500", "outline": "2px solid {colors.brand.900}" } }
      }
    }
  }
}
`;
const JSON_FIXED = `{
  "format": 2,
  "colors": { "brand": { "500": "#336699", "900": "#112233" }, "on": { "ref": "colors.brand.900" } },
  "components": {
    "button": {
      "parts": {
        "root": { "css": { "backgroundColor": { "ref": "colors.brand.500" }, "outline": { "join": ["2px solid ", { "ref": "colors.brand.900" }] } } }
      }
    }
  }
}
`;

describe("0. the codes marked fixable", () => {
  it("are the ADR 0011 five: the messages that carry an edit", () => {
    expect(Object.entries(CODES).filter(([, c]) => "fixable" in c).map(([k]) => k).sort()).toEqual(["name.kebab-property", "ref.literal-braced", "ref.literal-path", "ref.literal-var", "shape.missing-key"]);
  });
});

describe("1. a JSON theme", () => {
  it("fixes the bare ref, the braced literal, the kebab key and the missing format; the second --fix writes nothing", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.json": JSON_THEME, "package.json": '{"name":"app"}' });
    const first = await run(dir, "check", "--fix", "--json");
    const e = envelope(first.out);
    expect(e.messages.filter((m: any) => m.level === "error")).toEqual([]); // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(read(dir, "theme.json")).toBe(JSON_FIXED);
    expect(e.result.fixed.map((f: { code: string }) => f.code).sort()).toEqual(["name.kebab-property", "ref.literal-braced", "ref.literal-path", "ref.literal-path", "shape.missing-key"]);
    expect(e.result.left).toEqual([]);
    expect(first.code).toBe(0);
    const before = stat(dir, "theme.json");
    const again = await run(dir, "check", "--fix", "--json");
    expect(envelope(again.out).result.fixed).toEqual([]);
    expect(stat(dir, "theme.json")).toBe(before);
    expect(read(dir, "theme.json")).toBe(JSON_FIXED);
  });

  it("the var( literal becomes { var }; the text form prints one line per file", async () => {
    const theme = `{ "format": 2, "layout": { "spacing": { "base": 4, "scale": { "md": 4 } } }, "components": { "b": { "parts": { "root": { "css": { "color": "var(--ext-ink, red)" } } } } } }\n`;
    const dir = project({ "refract.config.json": CONFIG, "theme.json": theme, "package.json": '{"name":"app"}' });
    const r = await run(dir, "check", "--fix");
    expect(read(dir, "theme.json")).toContain('"color": { "var": "--ext-ink", "fallback": "red" }');
    expect(r.out).toContain("fixed 1 problem in theme.json");
  });

  it("fixes an include file, in its own file", async () => {
    const dir = project({
      "refract.config.json": JSON.stringify({ adapters: [{ use: "css" }], prefix: "x", themes: [{ theme: "./theme.json", include: ["./parts/*.json"], out: "./refract" }] }),
      "theme.json": '{ "format": 2, "colors": { "ink": "#111111" } }\n',
      "parts/card.json": '{ "components": { "card": { "parts": { "root": { "css": { "padding-top": "4px", "color": "colors.ink" } } } } } }\n',
      "package.json": '{"name":"app"}',
    });
    const r = await run(dir, "check", "--fix", "--json");
    expect(read(dir, "parts/card.json")).toBe('{ "components": { "card": { "parts": { "root": { "css": { "paddingTop": "4px", "color": { "ref": "colors.ink" } } } } } } }\n');
    expect(read(dir, "theme.json")).toBe('{ "format": 2, "colors": { "ink": "#111111" } }\n');
    expect(envelope(r.out).result.fixed.map((f: { file: string }) => f.file)).toEqual(["parts/card.json", "parts/card.json"]);
  });
});

const TS_THEME = `// the theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    brand: { 500: "#336699", 900: "#112233" }, // the palette
    on: "colors.brand.900",
  },
  components: {
    button: {
      parts: {
        root: {
          css: {
            /* kebab */
            "background-color": "colors.brand.500",
            outline: "2px solid {colors.brand.900}",
          },
        },
      },
    },
  },
} satisfies RawThemeInput;
`;
const TS_FIXED = `// the theme
import type { RawThemeInput } from "@refractkit/core";
import { ref } from "@refractkit/core";

export default {
  colors: {
    brand: { 500: "#336699", 900: "#112233" }, // the palette
    on: ref("colors.brand.900"),
  },
  components: {
    button: {
      parts: {
        root: {
          css: {
            /* kebab */
            backgroundColor: ref("colors.brand.500"),
            outline: { join: ["2px solid ", ref("colors.brand.900")] },
          },
        },
      },
    },
  },
} satisfies RawThemeInput;
`;

describe("2. a TS theme", () => {
  it("is fixed in place: comments and formatting kept, the ref import added", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": TS_THEME, "package.json": '{"name":"app"}' });
    const r = await run(dir, "check", "--fix", "--json");
    expect(envelope(r.out).messages.filter((m: any) => m.level === "error")).toEqual([]); // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(read(dir, "theme.ts")).toBe(TS_FIXED);
    const before = stat(dir, "theme.ts");
    await run(dir, "check", "--fix");
    expect(stat(dir, "theme.ts")).toBe(before);
  });

  it("adds ref to a value import of the core package, and follows const theme = {…}; export default theme", async () => {
    const theme = `import { local } from "@refractkit/core";\nconst theme = {\n  colors: { a: "#111111", b: "colors.a" },\n};\nexport default theme;\n`;
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": theme, "package.json": '{"name":"app"}' });
    await run(dir, "check", "--fix");
    expect(read(dir, "theme.ts")).toBe(`import { local, ref } from "@refractkit/core";\nconst theme = {\n  colors: { a: "#111111", b: ref("colors.a") },\n};\nexport default theme;\n`);
  });

  it("an import from 0.1's package name is not the core import: ref is added from the 0.2 package, the 0.1 import is left as written", async () => {
    const theme = `import { local } from "@theme-registry/refract";\nconst theme = {\n  colors: { a: "#111111", b: "colors.a" },\n};\nexport default theme;\n`;
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": theme, "package.json": '{"name":"app"}' });
    await run(dir, "check", "--fix");
    const text = read(dir, "theme.ts");
    expect(text).toContain('import { local } from "@theme-registry/refract";');
    expect(text).toContain('import { ref } from "@refractkit/core";');
    expect(text).not.toMatch(/import \{[^}]*\bref\b[^}]*\} from "@theme-registry\/refract"/);
  });

  // two corpus files (copied to fixtures/check-fix), broken in a temp copy, come back byte for byte
  const corpus: { file: string; broke: [string, string][] }[] = [
    { file: "components-03-parts.txt", broke: [['ref("colors.white")', '"colors.white"'], ['ref("borders.radius.md")', '"borders.radius.md"'], ["paddingBlock:", '"padding-block":'], ['ref("colors.neutral.200")', '"colors.neutral.200"']] },
    { file: "colors-04-roles.txt", broke: [['ref("colors.white")', '"colors.white"'], ['ref("colors.violet")', '"colors.violet"']] },
  ];
  for (const c of corpus)
    it(`round-trips ${c.file}`, async () => {
      const original = readFileSync(join(FIXTURES, c.file), "utf8");
      let broken = original;
      for (const [from, to] of c.broke) {
        expect(broken).toContain(from);
        broken = broken.split(from).join(to);
      }
      expect(broken).not.toBe(original);
      // the file the fix writes has the import line the broken copy lacks only when the original had none
      const dir = project({ "refract.config.json": CONFIG, "theme.ts": broken, "package.json": '{"name":"app"}' });
      const r = await run(dir, "check", "--fix", "--json");
      expect(envelope(r.out).result.left).toEqual([]);
      expect(read(dir, "theme.ts")).toBe(original);
    });
});

const left = (e: Record<string, any>): { path: string; change: string; reason: string; code: string }[] => e["result"].left; // eslint-disable-line @typescript-eslint/no-explicit-any
const notFound = (): Promise<never> => Promise.reject(Object.assign(new Error("Cannot find module 'typescript'"), { code: "MODULE_NOT_FOUND" }));
const files = (dir: string): string[] => readdirSync(dir).sort();

describe("3. what is never applied or cannot be", () => {
  it("a did-you-mean is never applied, even with one candidate", async () => {
    const theme = `{ "format": 2, "colors": { "neutral": { "100": "#eeeeee", "900": "#111111" }, "ink": { "ref": "colors.neutral.90" } } }\n`;
    const dir = project({ "refract.config.json": CONFIG, "theme.json": theme, "package.json": '{"name":"app"}' });
    const r = await run(dir, "check", "--fix", "--json");
    expect(read(dir, "theme.json")).toBe(theme);
    const e = envelope(r.out);
    const unknown = e.messages.find((m: { code: string }) => m.code === "ref.unknown-token");
    expect(unknown.fix).toBe('did you mean "colors.neutral.900"?');
    expect(unknown.fix.match(/"colors\./g)).toHaveLength(1); // one candidate
    expect(unknown.edit).toBeUndefined();
    expect(e.result.fixed).toEqual([]);
    expect(r.code).toBe(1);
  });

  it("an edit under a spread or a computed key is left and printed as a change", async () => {
    const theme = `const extra = { b: "colors.a" };\nconst key = "c";\nexport default {\n  colors: { a: "#111111", ...extra, [key]: "colors.a", d: "colors.a" },\n};\n`;
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": theme, "package.json": '{"name":"app"}' });
    const r = await run(dir, "check", "--fix", "--json");
    const e = envelope(r.out);
    expect(read(dir, "theme.ts")).toContain('d: ref("colors.a")');
    expect(left(e).map((l) => l.path).sort()).toEqual(["colors.b", "colors.c"]);
    expect(left(e)[0]!.change).toContain('"colors.a" → ref("colors.a")');
    const text = await run(dir, "check", "--fix");
    expect(text.out).toContain("2 left: see above");
  });

  it("without typescript the TS edits are printed (the reason once) and the JSON edits still apply", async () => {
    const dir = project({
      "refract.config.json": JSON.stringify({ adapters: [{ use: "css" }], prefix: "x", themes: [{ theme: "./theme.ts", include: ["./parts/*.json"], out: "./refract" }] }),
      "theme.ts": 'export default { colors: { a: "#111111", b: "colors.a", c: "colors.a" } };\n',
      "parts/card.json": '{ "components": { "card": { "parts": { "root": { "css": { "padding-top": "4px" } } } } } }\n',
      "package.json": '{"name":"app"}',
    });
    hookOf.set(dir, { loadTypescript: notFound });
    const r = await run(dir, "check", "--fix", "--json");
    const e = envelope(r.out);
    expect(read(dir, "theme.ts")).toBe('export default { colors: { a: "#111111", b: "colors.a", c: "colors.a" } };\n');
    expect(read(dir, "parts/card.json")).toContain('"paddingTop"');
    expect(left(e)).toHaveLength(2);
    expect(left(e)[0]!.change).toBe('theme.ts: colors.b: "colors.a" → ref("colors.a")');
    expect(left(e)[0]!.reason).toContain("typescript is not installed");
    const text = await run(dir, "check", "--fix");
    expect(text.out.split("typescript is not installed").length - 1).toBe(1);
    expect(text.out.split("left: see above").length - 1).toBe(1);
  });

  it("a load error of typescript that is not 'not found' is reported as such", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": 'export default { colors: { a: "#111111", b: "colors.a" } };\n', "package.json": '{"name":"app"}' });
    hookOf.set(dir, { loadTypescript: () => Promise.reject(new Error("boom")) });
    const e = envelope((await run(dir, "check", "--fix", "--json")).out);
    expect(left(e)[0]!.reason).toBe("typescript could not be loaded: boom");
  });

  it("a missing typescript with TS edits in an include file leaves them, and the theme's JSON edits apply", async () => {
    const dir = project({
      "refract.config.json": JSON.stringify({ adapters: [{ use: "css" }], prefix: "x", themes: [{ theme: "./theme.json", include: ["./parts/*.ts"], out: "./refract" }] }),
      "theme.json": '{ "colors": { "ink": "#111111" } }\n',
      "parts/card.ts": 'export default { components: { card: { parts: { root: { css: { color: "colors.ink" } } } } } };\n',
      "package.json": '{"name":"app"}',
    });
    hookOf.set(dir, { loadTypescript: notFound });
    const e = envelope((await run(dir, "check", "--fix", "--json")).out);
    expect(read(dir, "theme.json")).toContain('"format": 2');
    expect(read(dir, "parts/card.ts")).toContain('color: "colors.ink"');
    expect(left(e).map((l) => l.path)).toEqual(["components.card.parts.root.css.color"]);
  });

  it("a file outside the project folder is never edited", async () => {
    const dir = project(
      {
        "app/refract.config.json": JSON.stringify({ adapters: [{ use: "css" }], prefix: "x", themes: [{ theme: "./theme.json", include: ["../shared/*.json"], out: "./refract" }] }),
        "app/theme.json": '{ "format": 2, "colors": { "ink": "#111111" } }\n',
        "app/package.json": '{"name":"app"}',
        "shared/card.json": '{ "components": { "card": { "parts": { "root": { "css": { "padding-top": "4px" } } } } } }\n',
      },
      { sub: "app" },
    );
    const e = envelope((await run(dir, "check", "--fix", "--json")).out);
    expect(read(join(dir, ".."), "shared/card.json")).toContain('"padding-top"');
    expect(left(e)[0]!.reason).toBe("the file is outside the project");
  });
});

describe("3b. the leaf and the ref binding", () => {
  const setup = (theme: string, extra: Record<string, string> = {}): string => project({ "refract.config.json": CONFIG, "theme.ts": theme, "package.json": '{"name":"app"}', ...extra });

  it("only a plain string leaf is replaced: a conditional, a const, an import, a call and a template with substitutions are left", async () => {
    const theme = `import { named } from "./named.ts";
const bound = "colors.a";
const flag = true;
export default {
  colors: {
    a: "#111111",
    cond: flag ? "colors.a" : "colors.a",
    id: bound,
    imp: named,
    call: String("colors.a"),
    tpl: \`colors.\${"a"}\`,
    plain: \`colors.a\`,
    typed: "colors.a" as string,
  },
};
`;
    const dir = setup(theme, { "named.ts": 'export const named = "colors.a";\n' });
    const e = envelope((await run(dir, "check", "--fix", "--json")).out);
    const text = read(dir, "theme.ts");
    expect(left(e).map((l) => l.path).sort()).toEqual(["colors.call", "colors.cond", "colors.id", "colors.imp", "colors.tpl"]);
    for (const l of left(e)) expect(l.reason).toBe("the value is computed; change it by hand");
    expect(text).toContain('cond: flag ? "colors.a" : "colors.a",');
    expect(text).toContain("id: bound,");
    expect(text).toContain("imp: named,");
    expect(text).toContain('call: String("colors.a"),');
    expect(text).toContain("tpl: `colors.${\"a\"}`,");
    expect(text).toContain('plain: ref("colors.a"),');
    expect(text).toContain('typed: ref("colors.a"),');
  });

  it("a name `ref` of another module: ref is imported under a free name", async () => {
    const dir = setup('import { ref } from "./other.ts";\nexport default { colors: { a: "#111111", b: "colors.a", n: ref(0) } };\n', { "other.ts": "export const ref = (n: number): string => `#${n}00000`;\n" });
    const e = envelope((await run(dir, "check", "--fix", "--json")).out);
    expect(read(dir, "theme.ts")).toBe('import { ref } from "./other.ts";\nimport { ref as tokenRef } from "@refractkit/core";\nexport default { colors: { a: "#111111", b: tokenRef("colors.a"), n: ref(0) } };\n');
    expect(left(e)).toEqual([]);
  });

  it("a const named ref, and a taken tokenRef too", async () => {
    const dir = setup('const ref = "#222222";\nfunction tokenRef() {}\nexport default { colors: { a: ref, b: "colors.a" } };\nvoid tokenRef;\n');
    await run(dir, "check", "--fix");
    expect(read(dir, "theme.ts")).toBe('import { ref as tokenRef2 } from "@refractkit/core";\n\nconst ref = "#222222";\nfunction tokenRef() {}\nexport default { colors: { a: ref, b: tokenRef2("colors.a") } };\nvoid tokenRef;\n');
  });

  it("the core package's ref under another name is used as it is", async () => {
    const dir = setup('import { ref as r } from "@refractkit/core";\nexport default { colors: { a: "#111111", b: "colors.a" } };\n');
    await run(dir, "check", "--fix");
    expect(read(dir, "theme.ts")).toBe('import { ref as r } from "@refractkit/core";\nexport default { colors: { a: "#111111", b: r("colors.a") } };\n');
  });

  it("when the core package does not resolve from the file, the object form is written", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": 'export default { colors: { a: "#111111", b: "colors.a" } };\n', "package.json": '{"name":"app"}' }, { core: false });
    await run(dir, "check", "--fix");
    expect(read(dir, "theme.ts")).toBe('export default { colors: { a: "#111111", b: { ref: "colors.a" } } };\n');
  });

  it("the import goes after the directive and the header, before the comment attached to the first statement", async () => {
    const dir = setup('"use client";\n\n/** the theme */\nexport default { colors: { a: "#111111", b: "colors.a" } };\n');
    await run(dir, "check", "--fix");
    expect(read(dir, "theme.ts")).toBe('"use client";\n\nimport { ref } from "@refractkit/core";\n\n/** the theme */\nexport default { colors: { a: "#111111", b: ref("colors.a") } };\n');
    const dir2 = setup('// header\n\n/** the theme */\nexport default { colors: { a: "#111111", b: "colors.a" } };\n');
    await run(dir2, "check", "--fix");
    expect(read(dir2, "theme.ts")).toBe('// header\n\nimport { ref } from "@refractkit/core";\n\n/** the theme */\nexport default { colors: { a: "#111111", b: ref("colors.a") } };\n');
  });
});

describe("3c. line endings and a BOM", () => {
  it("a CRLF TS file keeps CRLF, the import line too", async () => {
    const text = 'import type { RawThemeInput } from "@refractkit/core";\r\n\r\nexport default {\r\n  colors: {\r\n    a: "#111111",\r\n    b: "colors.a",\r\n  },\r\n} satisfies RawThemeInput;\r\n';
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": text, "package.json": '{"name":"app"}' });
    await run(dir, "check", "--fix");
    const out = read(dir, "theme.ts");
    expect(out).toBe(text.replace('"@refractkit/core";\r\n', '"@refractkit/core";\r\nimport { ref } from "@refractkit/core";\r\n').replace('"colors.a"', 'ref("colors.a")'));
    expect(out.replace(/\r\n/g, "")).not.toContain("\n");
  });

  it("a CRLF JSON file with a BOM is fixed in place", async () => {
    const text = '﻿{\r\n  "colors": {\r\n    "a": "#111111",\r\n    "b": "colors.a"\r\n  }\r\n}\r\n';
    const dir = project({ "refract.config.json": CONFIG, "theme.json": text, "package.json": '{"name":"app"}' });
    await run(dir, "check", "--fix");
    expect(read(dir, "theme.json")).toBe('﻿{\r\n  "format": 2,\r\n  "colors": {\r\n    "a": "#111111",\r\n    "b": { "ref": "colors.a" }\r\n  }\r\n}\r\n');
  });

  it("a TS file with a BOM", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": '﻿export default { colors: { a: "#111111", b: "colors.a" } };\n', "package.json": '{"name":"app"}' });
    await run(dir, "check", "--fix");
    expect(read(dir, "theme.ts")).toBe('﻿import { ref } from "@refractkit/core";\n\nexport default { colors: { a: "#111111", b: ref("colors.a") } };\n');
  });
});

describe("4. safety", () => {
  // `width: "colors.a"` is a token path where a length goes: the fix (a ref) reads a colour there, so it gives value.kind-mismatch
  it("a bad edit never blocks the others: it is left with the new message as the reason", async () => {
    const theme = `{ "format": 2, "colors": { "a": "#336699" }, "components": { "c": { "parts": { "root": { "css": { "color": "colors.a", "width": "colors.a", "background": "colors.a" } } } } } }\n`;
    const dir = project({ "refract.config.json": CONFIG, "theme.json": theme, "package.json": '{"name":"app"}' });
    const e = envelope((await run(dir, "check", "--fix", "--json")).out);
    const text = read(dir, "theme.json");
    expect(text).toContain('"color": { "ref": "colors.a" }');
    expect(text).toContain('"background": { "ref": "colors.a" }');
    expect(text).toContain('"width": "colors.a"');
    expect(e.result.fixed).toHaveLength(2);
    expect(left(e)).toHaveLength(1);
    expect(left(e)[0]!.reason).toContain("value.kind-mismatch");
    expect(e.messages.some((m: { code: string }) => m.code === "cli.fix-diverged")).toBe(false);
  });

  it("the same in a TS file, checked from the edited text", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": 'export default { colors: { a: "#336699" }, components: { c: { parts: { root: { css: { color: "colors.a", width: "colors.a", background: "colors.a" } } } } } };\n', "package.json": '{"name":"app"}' });
    const e = envelope((await run(dir, "check", "--fix", "--json")).out);
    expect(read(dir, "theme.ts")).toBe('import { ref } from "@refractkit/core";\n\nexport default { colors: { a: "#336699" }, components: { c: { parts: { root: { css: { color: ref("colors.a"), width: "colors.a", background: ref("colors.a") } } } } } };\n');
    expect(left(e).map((l) => l.path)).toEqual(["components.c.parts.root.css.width"]);
    expect(files(dir).filter((f) => f.includes(".fix-"))).toEqual([]);
  });

  it("when no edit can be kept: nothing is written, cli.fix-diverged (TS, no hook)", async () => {
    const text = 'export default { colors: { a: "#336699" }, components: { c: { parts: { root: { css: { width: "colors.a" } } } } } };\n';
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": text, "package.json": '{"name":"app"}' });
    const mtime = stat(dir, "theme.ts");
    const r = await run(dir, "check", "--fix", "--json");
    expect(read(dir, "theme.ts")).toBe(text);
    expect(stat(dir, "theme.ts")).toBe(mtime);
    expect(envelope(r.out).messages.some((m: { code: string }) => m.code === "cli.fix-diverged")).toBe(true);
    expect(r.code).toBe(1);
    expect(files(dir).filter((f) => f.includes(".fix-"))).toEqual([]);
  });

  it("a hook that makes the only edit bad: nothing written, cli.fix-diverged", async () => {
    const theme = '{ "format": 2, "colors": { "a": "#111111", "on": "colors.a" } }\n';
    const dir = project({ "refract.config.json": CONFIG, "theme.json": theme, "package.json": '{"name":"app"}' });
    hookOf.set(dir, { transform: (edits) => edits.map((p) => ({ ...p, edit: { ...p.edit, value: { ref: "colors.nowhere" } } })) });
    const r = await run(dir, "check", "--fix", "--json");
    expect(read(dir, "theme.json")).toBe(theme);
    expect(envelope(r.out).messages.some((m: { code: string }) => m.code === "cli.fix-diverged")).toBe(true);
    expect(r.code).toBe(1);
  });

  it("the round cap: a fix that needs more rounds than allowed writes nothing", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.json": JSON_THEME, "package.json": '{"name":"app"}' });
    hookOf.set(dir, { maxRounds: 1 });
    const r = await run(dir, "check", "--fix", "--json");
    expect(read(dir, "theme.json")).toBe(JSON_THEME);
    expect(envelope(r.out).messages.find((m: { code: string }) => m.code === "cli.fix-diverged").problem).toContain("after 1 round");
  });

  it("--dry-run prints the changes and writes nothing; it needs --fix", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.json": JSON_THEME, "package.json": '{"name":"app"}' });
    const r = await run(dir, "check", "--fix", "--dry-run");
    expect(read(dir, "theme.json")).toBe(JSON_THEME);
    expect(r.out).toContain('theme.json: colors.on: "colors.brand.900" → { "ref": "colors.brand.900" }');
    expect(r.out).toContain("would fix 5 problems in theme.json (nothing written)");
    expect((await run(dir, "check", "--dry-run")).code).toBe(2);
    expect((await run(dir, "build", "--dry-run")).code).toBe(2);
  });

  it("two files are written all or none: a temp that cannot be written leaves both as they were", async () => {
    if (process.getuid?.() === 0) return;
    const dir = project({
      "refract.config.json": JSON.stringify({ adapters: [{ use: "css" }], prefix: "x", themes: [{ theme: "./theme.json", include: ["./parts/*.json"], out: "./refract" }] }),
      "theme.json": '{ "format": 2, "colors": { "a": "#111111", "b": "colors.a" } }\n',
      "parts/card.json": '{ "components": { "card": { "parts": { "root": { "css": { "padding-top": "4px" } } } } } }\n',
      "package.json": '{"name":"app"}',
    });
    chmodSync(join(dir, "parts"), 0o555);
    try {
      const r = await run(dir, "check", "--fix", "--json");
      expect(read(dir, "theme.json")).toBe('{ "format": 2, "colors": { "a": "#111111", "b": "colors.a" } }\n');
      expect(read(dir, "parts/card.json")).toContain('"padding-top"');
      expect(envelope(r.out).messages.some((m: { code: string }) => m.code === "cli.write-failed")).toBe(true);
      expect(files(dir).filter((f) => f.includes(".fix-"))).toEqual([]);
    } finally {
      chmodSync(join(dir, "parts"), 0o755);
    }
  });

  it("--fix with --watch or --check is usage (exit 2); build and dev take no --fix", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.json": JSON_THEME, "package.json": '{"name":"app"}' });
    expect((await run(dir, "check", "--fix", "--watch")).code).toBe(2);
    expect((await run(dir, "check", "--fix", "--check")).code).toBe(2);
    expect((await run(dir, "build", "--fix")).code).toBe(2);
    expect(read(dir, "theme.json")).toBe(JSON_THEME);
  });

  it("a clean project is untouched and prints nothing about fixes", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.json": '{ "format": 2, "colors": { "ink": "#111111" } }\n', "package.json": '{"name":"app"}' });
    const r = await run(dir, "check", "--fix");
    expect(r.out).not.toContain("fixed");
    expect(r.code).toBe(0);
    expect(files(dir)).toEqual(["node_modules", "package.json", "refract.config.json", "theme.json"]);
  });
});
