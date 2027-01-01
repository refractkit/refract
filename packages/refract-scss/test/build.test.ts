// The adapter in a build: its files and subpaths, beside `css` and alone (the family's shared files, step 154), and the conformance fixtures.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { fixtures } from "@refractkit/conformance";
import { css } from "@refractkit/css";
import scss, { scss as named, scssAdapter } from "../src/index.js";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const THEME: R = {
  format: 2,
  colors: { ink: "#111111" },
  components: { button: { parts: { root: { css: { color: { ref: "colors.ink" } } }, icon: { css: { color: { ref: "colors.ink" } } } } } },
};
/** The files every theme gets; `THEME` adds its tokens' block and its component's partial and mixins. */
const EVERY = ["_api", "_conditions", "_errors", "_functions", "_guard", "_layers", "_maps", "_media", "_mixins", "_part", "_theme", "_tokens", "mixins/_typography"].map((n) => `scss/${n}.scss`);
const FILES = [...EVERY, "scss/_root.scss", "scss/components/_button.scss", "scss/mixins/_button.scss"].sort();
/** A build with the adapter supplied under its name, as the command line supplies an installed one. */
const run = async (adapters: R[], theme: R = THEME, more: R = {}): Promise<R> => (await build(theme as never, { prefix: "df", ...more, adapters } as never, { adapters: { scss } } as never)) as R;
const errors = (r: R): R[] => r.messages.filter((m: R) => m.level === "error");
const own = (files: R): string[] => Object.keys(files).filter((f) => f.startsWith("scss/")).sort();

describe("the adapter", () => {
  it("is one object under the default export and both names", () => {
    expect([scssAdapter, named]).toEqual([scss, scss]);
    expect(scss.api).toBe(2);
    expect(scss.capabilities).toMatchObject({ cascade: "layers", family: "css", rules: true, utilities: true, instanceParts: true, pseudoElements: true });
  });
  it("a supplied adapter wins over the not-yet row, by its name in the config", async () => {
    const r = await run([{ use: "scss" }]);
    expect(errors(r)).toEqual([]);
    expect(own(r.outputs.scss)).toEqual(FILES);
    expect(JSON.parse(r.files["manifest.json"]).outputs.scss).toMatchObject({ subpath: "./scss/theme", subpaths: ["./scss/theme", "./scss/api", "./scss/layers", "./scss/components/*"] });
  });
  it("a component has its partial where the css adapter has a file, so loading one never fails", async () => {
    const names = (files: R): string[] => Object.keys(files).flatMap((f) => /components\/_?([^/]+)\.s?css$/.exec(f)?.[1] ?? []).sort();
    for (const theme of [{ ...THEME, components: { ...THEME["components"], blank: { parts: { root: {} } }, boxed: { parts: { root: { container: true } } } } }, ...(await fixtures()).filter((f) => f.themes === undefined).map((f) => f.theme as R)]) {
      const r = await run([{ use: css, files: "components" }, { use: "scss", out: "s" }], theme);
      expect(errors(r)).toEqual([]);
      expect(names(r.outputs.scss)).toEqual(names(r.outputs.css));
    }
  });
  it("shows the namespace the theme's prefix suggests", async () => {
    const text = async (prefix: string): Promise<string> => Object.values((await build(THEME as never, { prefix, adapters: ["scss"] } as never, { adapters: { scss } } as never) as unknown as R).outputs.scss as R).join("\n");
    const acme = await text("acme");
    expect(acme).toContain('@use "<this folder>/api" as acme;');
    expect(acme).toContain("color: acme.$color-…; @include acme.<component>;");
    expect(acme).not.toMatch(/@include df\.|as df;|df\.\$/);
    expect(await text("")).toContain('@use "<this folder>/api" as theme;');
  });
  it("says of `values` what the css adapter says", async () => {
    for (const values of ["live", "baked", "no"]) {
      const said = async (use: string): Promise<string[]> => (await run([{ use, values }])).messages.map((m: R) => `${m.level} ${m.code} ${m.problem}`.replaceAll("scss", "css"));
      expect(await said("scss"), values).toEqual(await said("css"));
    }
  });
  it("takes only the css adapter's options", async () => {
    const r = await run([{ use: "scss", shadow: true }]);
    expect(errors(r).map((m) => [m.code, m.problem])).toEqual([["config.adapter-option", 'scss takes no option "shadow"']]);
  });
});

describe("the CSS family", () => {
  it("alone, the shared files are written, with the class strings a css build gives", async () => {
    const a = await run([{ use: css }]);
    const b = await run([{ use: "scss" }]);
    for (const f of ["_runtime.js", "_runtime.d.ts", "index.js", "index.d.ts", "components/button.js", "components/button.d.ts"]) {
      expect(a.outputs.css[f], f).toBeDefined();
      expect(b.outputs.scss[f], f).toBe(a.outputs.css[f]);
    }
    expect(JSON.parse(b.files["manifest.json"]).components).toEqual(JSON.parse(a.files["manifest.json"]).components);
  });
  it("beside css, the first of the family writes the shared files and the other its own files only", async () => {
    const second = await run([{ use: css }, { use: "scss", out: "s" }]);
    expect(errors(second)).toEqual([]);
    expect(Object.keys(second.outputs.scss).sort()).toEqual(FILES);
    expect("_runtime.js" in second.outputs.css).toBe(true);
    const first = await run([{ use: "scss" }, { use: css, out: "c" }]);
    expect(errors(first)).toEqual([]);
    expect(["_runtime.js" in first.outputs.scss, "_runtime.js" in first.outputs.css]).toEqual([true, false]);
    expect("theme.css" in first.outputs.css).toBe(true);
  });
});

describe("the conformance fixtures", async () => {
  for (const f of await fixtures())
    it(`${f.name} builds with no error`, async () => {
      const r = await run([{ use: "scss" }], f.theme, f.themes === undefined ? {} : { themes: f.themes });
      expect(errors(r)).toEqual([]);
      const files = Object.values(r.outputs as Record<string, R>).flatMap(own);
      expect(files).toEqual(expect.arrayContaining(EVERY));
    });
});
