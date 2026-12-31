// Brand islands and `files: "components"` in Sass (ADR 0010 decisions 4 and 8; step 176): `scss/scopes/_<name>.scss` compiles to `scopes/<name>.css`, on the floor, the latest 1.x and the latest 2.x.
import { fileURLToPath, pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { defineAdapter } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { fixtures } from "@refractkit/conformance";
import { css } from "@refractkit/css";
import scss from "../src/index.js";
import { byLayer, sheetOf } from "@theme-registry/theme-fixtures/rules-of";
import type { Sheet } from "@theme-registry/theme-fixtures/rules-of";
import { compileMany } from "./sass.js";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const golden = async (name: string): Promise<R> => ((await import(pathToFileURL(fileURLToPath(new URL(`../../theme-fixtures/golden/theme/${name}.ts`, import.meta.url))).href)) as R)["default"] as R;

/** Two nested islands: modes they change, a breakpoint value, the page colour, a font family they add, and values Sass would fold or refuse. */
function nested(): R {
  const theme = {
    format: 2,
    breakpoints: { mid: 700 },
    colors: { text: ["#111827", "#f3f4f6"], surface: ["#ffffff", "#0b1020"] },
    layout: { spacing: { base: 16 }, sizes: { hero: { base: 10, at: { mid: 20 } }, host: { var: "--host-s", fallback: "1px" } } },
    typography: { fontFamily: { base: "Inter" } },
    globals: { themeSurface: { color: { ref: "colors.text" }, background: { ref: "colors.surface" } } },
    components: { box: { parts: { root: { css: { width: "calc(2px * 3)" } } } }, blank: { parts: { root: {} } } },
  };
  const isle = { format: 2, extends: theme, colors: { text: ["#012345", "#abcdef"] }, layout: { spacing: { base: 5 }, sizes: { hero: { base: 12, at: { mid: 24.123456789012 } } } }, typography: { fontFamily: { base: '"A #{1 + 1}", serif' } } };
  const inner = { format: 2, extends: isle, colors: { surface: ["#eeeeee", "#222222"] }, layout: { sizes: { host: { var: "--host-t", fallback: "round(10.5px, 2px) /* note */" } } } };
  return { theme, themes: [{ name: "main", theme }, { name: "isle", theme: isle, route: "island" }, { name: "innerOne", theme: inner, route: "island" }] };
}

/** Tokens the theme's mode blocks leave out and the island's changes reach: only the island's file says them. */
function leftOut(): { theme: R; themes: R[] } {
  const contrast = { ref: "colors.edge", modifiers: [{ contrast: [{ ref: "colors.white" }, { ref: "colors.black" }] }] };
  const theme = {
    format: 2,
    modes: { palette: ["standard", "pastel"] },
    colors: { white: "#ffffff", black: "#000000", edge: { base: "#336699", modes: { palette: { pastel: "#2a5580" } } }, on: contrast, label: { ref: "colors.on" }, tint: { base: "#101010", modes: { palette: { pastel: "#101010" } } }, tintAlias: { ref: "colors.tint" } },
  };
  const child = { format: 2, extends: theme, colors: { tint: { modes: { palette: { pastel: "#fefefe" } } } } };
  return { theme, themes: [{ name: "main", theme }, { name: "blue", theme: child, route: "island" }] };
}

interface Case {
  name: string;
  theme: R;
  themes: R[];
}

async function cases(): Promise<Case[]> {
  const worked = await golden("theme");
  const islands = (await fixtures()).find((f) => f.name === "islands")!;
  return [
    { name: "islands", theme: islands.theme as R, themes: islands.themes as R[] },
    { name: "worked", theme: worked, themes: [{ name: "diffract", theme: worked }, { name: "blue", theme: await golden("brand-blue"), route: "island" }] },
    { name: "left out", ...leftOut() },
    { name: "nested", ...(nested() as { theme: R; themes: R[] }) },
  ];
}

async function run(c: Case, adapters: unknown[]): Promise<R> {
  const r = (await build(c.theme as never, { prefix: "df", themes: c.themes, adapters } as never, { adapters: { css, scss }, theme: c.themes[0]!["name"] } as never)) as R;
  expect(r.messages.filter((m: R) => m.level === "error"), c.name).toEqual([]);
  return r;
}

/** The `readable` comments, which `sheetOf` skips. */
const notes = (text: string): string[] => text.match(/\/\* [=≈] [\s\S]*?\*\//g) ?? [];
const manifest = (r: R): R => JSON.parse(r.files["manifest.json"]) as R;
const under = (files: R, folder: string): string[] => Object.keys(files).filter((f) => f.startsWith(folder));
/** The island files of an scss output, by the island's printed name. */
const islandsOf = (files: R): string[] => under(files, "scss/scopes/").map((f) => f.replace(/^scss\/scopes\/_(.*)\.scss$/, "$1")).sort();
const read = (text: string): Sheet => {
  const s = sheetOf(text);
  return { statements: s.statements, rules: byLayer(s.rules) };
};
const together = (sheets: string[]): Sheet => {
  const all = sheets.map(sheetOf);
  return { statements: all[0]!.statements, rules: byLayer(all.flatMap((s) => s.rules)) };
};

const builds: { name: string; readable: boolean; r: R }[] = [];
beforeAll(async () => {
  for (const c of await cases())
    for (const readable of [false, true]) builds.push({ name: `${c.name}${readable ? ", readable" : ""}`, readable, r: await run(c, [{ use: "css", files: "components", readable }, { use: "scss", out: "s", files: "components", readable }]) });
}, 30_000);

describe.concurrent("an island's partial", () => {
  for (const version of ["1.50.0", "1.x", "2.x"] as const)
    it(`compiles to scopes/<name>.css rule for rule, and the theme and component partials to theme.css and the component files, with no warning (Dart Sass ${version})`, async ({ expect }) => {
      const files: Record<string, string> = {};
      const entries: string[] = [];
      for (const [i, { r }] of builds.entries()) {
        const out = r.outputs.scss as Record<string, string>;
        for (const [path, text] of Object.entries(out)) files[`${i}/${path}`] = text;
        const components = under(out, "scss/components/").map((f) => f.replace("/_", "/").replace(/\.scss$/, ""));
        files[`${i}/all.scss`] = ["scss/theme", ...components].map((f) => `@use "${f}" as *;\n`).join("");
        entries.push(`${i}/all.scss`, `${i}/scss/_theme.scss`, ...islandsOf(out).map((n) => `${i}/scss/scopes/_${n}.scss`));
      }
      const { results, stderr } = await compileMany(files, entries, version);
      expect(stderr).toBe("");
      expect(results.filter((x) => x.said !== "").map((x) => x.said)).toEqual([]);
      let next = 0;
      let compared = 0;
      for (const { name, readable, r } of builds) {
        const want = r.outputs.css as Record<string, string>;
        const [all, theme] = [results[next++]!.css, results[next++]!.css];
        expect(read(all), name).toEqual(together([want["theme.css"]!, ...under(want, "components/").filter((f) => f.endsWith(".css")).map((f) => want[f]!)]));
        expect(read(theme), name).toEqual(read(want["theme.css"]!));
        const names = islandsOf(r.outputs.scss as R);
        expect(names, name).toEqual(under(want, "scopes/").map((f) => f.slice(7, -4)).sort());
        for (const n of names) {
          const got = sheetOf(results[next++]!.css);
          expect(got.rules.length, `${name} ${n}`).toBeGreaterThan(0);
          expect(got, `${name} ${n}`).toEqual(sheetOf(want[`scopes/${n}.css`]!));
          expect(notes(results[next - 1]!.css), `${name} ${n}`).toEqual(notes(want[`scopes/${n}.css`]!));
          if (readable && name.startsWith("nested") && n === "isle") expect(notes(want[`scopes/${n}.css`]!).length).toBeGreaterThan(0);
          compared += got.rules.length;
        }
      }
      expect(compared).toBeGreaterThan(20);
    });
});

describe("islands and files", () => {
  it("the theme's entry says where the islands are and does not load them", () => {
    const nestedRun = builds.find((b) => b.name === "nested")!.r;
    const entry = nestedRun.outputs.scss["scss/_theme.scss"] as string;
    expect(entry).toContain('//   @use "<this folder>/components/box" as *;\n');
    expect(entry).toContain('//   @use "<this folder>/scopes/inner-one" as *;\n');
    expect(entry).not.toMatch(/^@use "scopes\//m);
    expect(entry).not.toMatch(/^@use "components\//m);
    expect(islandsOf(nestedRun.outputs.scss)).toEqual(["inner-one", "isle"]);
    // the file, its selector and the manifest agree on a name with capitals
    const { innerOne } = manifest(nestedRun).scopes;
    expect(innerOne.attributes).toEqual({ "data-df-brand": "inner-one" });
    expect(nestedRun.outputs.scss["scss/scopes/_inner-one.scss"]).toContain('[data-df-brand="inner-one"] {');
  });

  it('"single" is the default: the theme loads the components, and a theme with no island says nothing of islands', async () => {
    const [c] = await cases();
    const r = await run({ name: "plain", theme: { format: 2, components: { box: { parts: { root: { css: { color: "red" } } } } } }, themes: [{ name: c!.themes[0]!["name"], theme: { format: 2 } }] }, ["scss"]);
    expect(r.outputs.scss["scss/_theme.scss"]).toContain('@use "components/box" as *;');
    expect(r.outputs.scss["scss/_theme.scss"]).not.toContain("island");
    expect(manifest(r).outputs.scss.options.files).toBe("single");
    expect(manifest(r).outputs.scss.subpaths).not.toContain("./scss/scopes/*");
  });

  it("an island that changes nothing prints no file", async () => {
    const theme = { format: 2, colors: { ink: "#111111" } };
    const r = await run({ name: "same", theme, themes: [{ name: "main", theme }, { name: "same", theme: { format: 2, extends: theme }, route: "island" }] }, ["scss"]);
    expect(islandsOf(r.outputs.scss)).toEqual([]);
    expect(manifest(r).scopes.same.file).toBeUndefined();
    expect(manifest(r).outputs.scss.subpaths).not.toContain("./scss/scopes/*");
    expect(r.outputs.scss["scss/_theme.scss"]).not.toContain("island");
  });

  it("the manifest names the file of the first family member, and each writes its own", async () => {
    const [c] = await cases();
    const alone = manifest(await run(c!, ["scss"]));
    expect([alone.scopes.isle.file, alone.scopes.isle2.file]).toEqual(["./scss/scopes/isle", "./scss/scopes/isle2"]);
    expect(alone.outputs.scss.subpaths).toContain("./scss/scopes/*");
    expect(manifest(await run({ name: "nested", ...(nested() as { theme: R; themes: R[] }) }, ["scss"])).scopes.innerOne.file).toBe("./scss/scopes/inner-one");
    for (const [first, second, file] of [["scss", "css", "./scss/scopes/isle"], ["css", "scss", "./scopes/isle.css"]] as const) {
      const r = await run(c!, [first, { use: second, out: "o" }]);
      expect(manifest(r).scopes.isle.file, first).toBe(file);
      expect(Object.keys(r.outputs.scss), first).toContain("scss/scopes/_isle.scss");
      expect(Object.keys(r.outputs.css), first).toContain("scopes/isle.css");
      expect(manifest(r).outputs.scss.subpaths.some((s: string) => s.endsWith("/scss/scopes/*")), first).toBe(true);
    }
  });

  it("an island's token that can't be written is reported with the island's file", async () => {
    // one token of the island's model made unwritable: a derivation with no CSS form
    const wrapped = defineAdapter({
      ...scss,
      print(model, core, ctx) {
        const entryAt: typeof core.entryAt = (m, p, c) => (m.scope !== undefined && p === "colors.ink" ? { ...core.entryAt(m, p, c)!, print: "expression", derivation: { kind: "derive", fn: "contrast", args: [] } as never } : core.entryAt(m, p, c));
        return scss.print(model, { ...core, entryAt }, ctx);
      },
    });
    const theme = { format: 2, modes: { tone: ["calm", "loud"] }, colors: { ink: { base: "#111111", modes: { tone: { loud: "#eeeeee" } } }, other: "#222222" } };
    const sea = { format: 2, extends: theme, colors: { ink: { base: "#333333", modes: { tone: { loud: "#dddddd" } } }, other: "#444444" } };
    const r = (await build(theme as never, { prefix: "df", themes: [{ name: "main", theme }, { name: "sea", theme: sea, route: "island" }], adapters: ["scss"] } as never, { adapters: { scss: wrapped }, theme: "main" } as never)) as R;
    expect(r.messages.filter((m: R) => m.level === "error")).toEqual([]);
    const said = r.messages.filter((m: R) => m.code === "scss.no-form").map((m: R) => m.problem as string);
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("colors.ink");
    expect(said[0]).toContain("left out of scss/scopes/_sea.scss");
    expect(r.outputs.scss["scss/scopes/_sea.scss"]).toContain("--df-color-other");
  });

  it("files takes what the css adapter's does", async () => {
    const r = (await build({ format: 2 } as never, { adapters: [{ use: "scss", files: "split" }] } as never, { adapters: { scss } } as never)) as R;
    expect(r.messages.filter((m: R) => m.level === "error").map((m: R) => m.problem)).toContain('files takes "components"');
  });
});
