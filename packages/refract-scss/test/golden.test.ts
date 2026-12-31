// The worked example's SCSS golden, `theme-fixtures/golden/expected/full/scss/`: what the adapter prints for `golden/refract.config.ts`, byte for byte, and what Sass makes of it, which is the golden CSS
// (ADR 0010 decision 4). After a change of the printer, write the folder again and read the diff: `REFRACT_GOLDEN=write pnpm --filter @refractkit/scss exec vitest run golden.test`.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { golden } from "@theme-registry/theme-fixtures";
import scss from "../src/index.js";
import { byLayer, sheetOf } from "@theme-registry/theme-fixtures/rules-of";
import type { Rule, Sheet } from "@theme-registry/theme-fixtures/rules-of";
import { compileMany } from "./sass.js";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ON = ["1.50.0", "1.x", "2.x"] as const;
const FOLDER = golden("expected", "full", "scss");

const load = async (...path: string[]): Promise<R> => ((await import(pathToFileURL(golden(...path)).href)) as { default: R }).default;
/** The `.scss` files under a folder, by their path in it. */
const filesIn = (folder: string): Record<string, string> =>
  Object.fromEntries(
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => join(e.parentPath, e.name))
      .map((f) => [relative(folder, f), readFileSync(f, "utf8")]),
  );
const read = (text: string): Sheet => {
  const s = sheetOf(text);
  return { statements: s.statements, rules: byLayer(s.rules) };
};

let config: R;
let themes: R[];
/** The golden config's build, its css and scss adapters. */
async function run(list: R[]): Promise<R> {
  const adapters = (config["adapters"] as R[]).filter((a) => a["use"] === "css" || a["use"] === "scss");
  const r = (await build(list[0]!["theme"] as never, { ...config, themes: list, adapters } as never, { adapters: { css, scss }, theme: list[0]!["name"] } as never)) as R;
  expect(r.messages.filter((m: R) => m.level === "error")).toEqual([]);
  return r;
}
const printedScss = (r: R): Record<string, string> => Object.fromEntries(Object.entries(r.outputs.scss as Record<string, string>).map(([path, text]) => [relative("scss", path), text]));

let printed: Record<string, string>;
beforeAll(async () => {
  config = await load("refract.config.ts");
  themes = await Promise.all((config["themes"] as R[]).map(async (t) => ({ ...t, theme: await load(t["theme"] as string) })));
  printed = printedScss(await run(themes));
  if (process.env["REFRACT_GOLDEN"] === "write") {
    rmSync(FOLDER, { recursive: true, force: true });
    for (const [path, text] of Object.entries(printed)) {
      mkdirSync(dirname(join(FOLDER, path)), { recursive: true });
      writeFileSync(join(FOLDER, path), text);
    }
  }
});

describe("the worked example's scss golden", () => {
  it("is what the adapter prints: the same files, byte for byte", () => {
    const kept = filesIn(FOLDER);
    expect(Object.keys(printed).sort()).toEqual(Object.keys(kept).sort());
    for (const [path, text] of Object.entries(printed)) expect(text, path).toBe(kept[path]);
  });

  it("has the manifest's entry, options and subpaths included", async () => {
    const manifest = (text: string): R => (JSON.parse(text) as R)["outputs"]["scss"] as R;
    expect(manifest((await run(themes)).files["manifest.json"] as string)).toEqual(manifest(readFileSync(golden("expected", "full", "manifest.json"), "utf8")));
  });

  // The button's rules of theme.css, as its mixin writes them on the part's own class: a rule that looks at another element asks from behind that class.
  const partRules = (sheet: string, own: string): Rule[] =>
    byLayer(
      sheetOf(sheet)
        .rules.filter((r) => r.layer.endsWith(".parts") && new RegExp(`(^| )\\${own}(:where\\(.*\\))?$`).test(r.selector))
        .map((r) => {
          const at = r.selector.lastIndexOf(` ${own}`);
          return at < 0 ? r : { ...r, selector: `${own}:where(${r.selector.slice(0, at)} *)${r.selector.slice(at + own.length + 1)}` };
        }),
    );

  it.each(ON)("compiles to the golden theme.css and scopes/blue.css, and the button's mixins to the part's rules (Dart Sass %s)", async (version) => {
    const app = '@use "api" as df;\n.df-button { @include df.button; }\n.df-button-icon { @include df.button-icon; }\n';
    const { results, stderr } = await compileMany({ ...filesIn(FOLDER), "app.scss": app }, ["_theme.scss", "scopes/_blue.scss", "app.scss"], version);
    expect([stderr, ...results.map((r) => r.said)].join("")).toBe("");
    const [theme, blue, mine] = results.map((r) => r.css);
    const sheet = readFileSync(golden("expected", "full", "theme.css"), "utf8");
    expect(read(theme!)).toEqual(read(sheet));
    expect(sheetOf(blue!)).toEqual(sheetOf(readFileSync(golden("expected", "full", "scopes", "blue.css"), "utf8")));
    const want = byLayer([...partRules(sheet, ".df-button"), ...partRules(sheet, ".df-button-icon")]);
    expect(want.filter((r) => r.selector.startsWith(".df-button-icon:where(")).length).toBe(1);
    const got = byLayer(sheetOf(mine!).rules);
    for (const own of [".df-button", ".df-button-icon"]) {
      const of = (rules: Rule[]): Rule[] => rules.filter((r) => r.selector === own || r.selector.startsWith(`${own}:`));
      expect(of(got), own).toEqual(of(want));
    }
    expect(got.length).toBe(want.length);
  });

  it('globals.reducedMotion: "scoped" compiles to the css adapter\'s rules, on the theme and on an island', async () => {
    const [root, blue] = themes as [R, R];
    const theme = { ...root["theme"], globals: { ...root["theme"].globals, reducedMotion: "scoped" } };
    const r = await run([{ ...root, theme }, { ...blue, theme: { ...blue["theme"], extends: theme } }]);
    const want = r.outputs.css as Record<string, string>;
    expect(want["theme.css"]).toContain(':where(:root, [data-df-brand="blue"]) *');
    const files = printedScss(r);
    for (const version of ON) {
      const { results, stderr } = await compileMany(files, ["_theme.scss", "scopes/_blue.scss"], version);
      expect([stderr, ...results.map((x) => x.said)].join(""), version).toBe("");
      expect(read(results[0]!.css), version).toEqual(read(want["theme.css"]!));
      expect(sheetOf(results[1]!.css), version).toEqual(sheetOf(want["scopes/blue.css"]!));
    }
  });
});
