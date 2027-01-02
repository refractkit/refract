// The theme in Sass (ADR 0010 decision 4; step 173): `_theme.scss` compiles to the CSS adapter's rules, on the floor, the latest 1.x and the latest 2.x; the shared files and reports of the CSS family.
import { fileURLToPath, pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { fixtures } from "@refractkit/conformance";
import { css } from "@refractkit/css";
import scss from "../src/index.js";
import { byLayer, sheetOf } from "@theme-registry/theme-fixtures/rules-of";
import type { Sheet } from "@theme-registry/theme-fixtures/rules-of";
import { compileMany } from "./sass.js";
import type { Version } from "./sass.js";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ON: readonly Version[] = ["1.50.0", "1.x", "2.x"];

const load = async (path: string): Promise<R> => (await import(pathToFileURL(fileURLToPath(new URL(`../../${path}`, import.meta.url))).href)) as R;
const golden = async (path: string): Promise<R> => (await load(`theme-fixtures/golden/${path}`))["default"] as R;

interface Case {
  name: string;
  theme: R;
  config: R;
  more?: R;
  /** Options of both instances. */
  options?: R;
}

async function cases(): Promise<Case[]> {
  const worked = await golden("theme/theme.ts");
  const themes = [{ name: "diffract", theme: worked }, { name: "blue", theme: await golden("theme/brand-blue.ts"), route: "island" }];
  const out: Case[] = [
    { name: "worked", theme: worked, config: { prefix: "df", themes }, more: { theme: "diffract" }, options: { forcedColors: true, banner: "Acme #{1 + 1} */ theme" } },
    { name: "worked, no prefix", theme: worked, config: { prefix: "" } },
    { name: "worked, another prefix", theme: worked, config: { prefix: "zz2" } },
  ];
  for (const [name, prefix] of [["extras", "ex"], ["structures", "st"], ["harmony", "hm"], ["utilities", "df"]] as const) out.push({ name, theme: { format: 2, ...(await golden(`${name}/theme/${name}.ts`)) }, config: { prefix }, options: { forcedColors: true } });
  for (const f of await fixtures()) out.push({ name: f.name, theme: f.theme as R, config: { prefix: "cf", ...(f.themes && { themes: f.themes }) }, ...(f.themes && { more: { theme: (f.themes[0] as R)["name"] } }) });
  const starter = (await load("refract-starter/src/index.ts"))["starter"] as R;
  out.push({ name: "starter", theme: starter, config: { prefix: "st" } });
  for (const t of (await load("refract-starter/src/templates.ts"))["templates"] as string[]) {
    const template = (await load(`refract-starter/templates/components/${t}`))["default"] as R;
    out.push({ name: `starter + ${t}`, theme: { ...template, extends: starter }, config: { prefix: "st" } });
  }
  // the same themes under `atomic`: shared classes between the parts' rules
  for (const c of out.filter((x) => ["worked", "extras", "utilities", "starter"].includes(x.name))) out.push({ ...c, name: `${c.name}, atomic`, config: { ...c.config, strategy: "atomic" }, ...(c.name === "starter" && { options: { ...c.options, readable: true, forcedColors: true } }) });
  // the same in every other place CSS text goes: a token, a keyframe, an at-rule, a selector; `readable` comments too
  out.push({
    name: "awkward everywhere",
    config: { prefix: "aw", fontsBase: "/f" },
    more: { brandSelectors: { sun: '[title="#{1 + 1}"]' } },
    options: { readable: true },
    theme: {
      format: 2,
      breakpoints: { mid: 700.123456789012 },
      brands: { sun: { layout: { spacing: { base: 5 } } } },
      layout: { sizes: { hero: { base: 10, at: { mid: 20 } } }, spacing: { base: 4, host: { var: "--host-s", fallback: "1px /* note */" }, half: { ref: "layout.spacing", modifiers: [{ multiply: 0.5 }] } } },
      typography: { fontFamily: { base: '"A #{1 + 1}", serif' }, fontFaces: { "A #{1 + 1}": "/a#{2}.woff2" } },
      animation: { keyframes: { turn: { to: { width: "round(10.5px, 2px)", content: '"#{1 + 1}"' } } } },
      globals: { elements: { 'a[title="#{1 + 1}"]': { css: { width: "round(10.5px, 2px)" } } } },
      components: { math: { parts: { root: { css: { margin: { ref: "layout.spacing.half" } }, when: [{ if: { data: { x: "#{1 + 1}" }, at: "mid" }, css: { width: "calc(1px * 3)" } }] } } }, root: { parts: { root: { css: { color: "red" } } } } },
    },
  });
  // values Sass would fold, round or refuse unshielded, in a component's partial
  out.push({ name: "awkward values", theme: { format: 2, components: { box: { parts: { root: { css: { width: "calc(2px * 3)", lineHeight: "1.333333333333", height: "round(10.5px, 2px)", color: "rgb(from red r g b)" } } } } } }, config: { prefix: "aw" } });
  return out;
}

async function run(c: Case, adapters: R[]): Promise<R> {
  const r = (await build(c.theme as never, { ...c.config, adapters: adapters.map((a) => ({ ...c.options, ...a })) } as never, { adapters: { css, scss }, ...c.more } as never)) as R;
  expect(r.messages.filter((m: R) => m.level === "error"), c.name).toEqual([]);
  return r;
}
/** The CSS adapter's sheets with a file per component, joined in order: the layer statement each repeats once. */
function expected(files: Record<string, string>): Sheet {
  const sheets = ["theme.css", ...Object.keys(files).filter((f) => f.startsWith("components/") && f.endsWith(".css"))].map((f) => sheetOf(files[f]!));
  return { statements: sheets[0]!.statements, rules: byLayer(sheets.flatMap((s) => s.rules)) };
}
const read = (text: string): Sheet => {
  const s = sheetOf(text);
  return { statements: s.statements, rules: byLayer(s.rules) };
};

interface Printed {
  name: string;
  /** The `.scss` files. */
  files: Record<string, string>;
  want: Sheet;
  /** The CSS adapter's component files, under the partial's path. */
  components: Record<string, Sheet>;
  fonts: Sheet | undefined;
}

const printed: Printed[] = [];
beforeAll(async () => {
  for (const c of await cases()) {
    const r = await run(c, [{ use: "css", ...(c.config["strategy"] === undefined && { files: "components" }) }, { use: "scss", out: "s" }]);
    const fonts = r.outputs.css["fonts.css"] as string | undefined;
    printed.push({ name: c.name, files: r.outputs.scss as Record<string, string>, want: expected(r.outputs.css), components: Object.fromEntries(Object.entries(r.outputs.css as Record<string, string>).flatMap(([f, text]) => (/^components\/.*\.css$/.test(f) ? [[f.replace(/^components\/(.*)\.css$/, "scss/components/_$1.scss"), sheetOf(text)]] : []))), fonts: fonts === undefined ? undefined : sheetOf(fonts) });
  }
}, 60_000);

it("the themes compared reach every kind of partial", () => {
  const names = new Set(printed.flatMap((p) => Object.keys(p.files).map((f) => f.replace(/components\/.*/, "components/*"))));
  for (const n of ["_layers", "_root", "_keyframes", "_reset", "_globals", "_structures", "_utilities", "_fonts", "components/*"]) expect([...names], n).toContain(n === "components/*" ? "scss/components/*" : `scss/${n}.scss`);
});

it("under atomic one partial holds the parts and the shared classes; the members other stylesheets load are composed's", () => {
  const a = printed.find((p) => p.name === "worked, atomic")!.files, c = printed.find((p) => p.name === "worked")!.files;
  expect(a["scss/_components.scss"]).toMatch(/\.df_[^]*@layer refract/);
  expect(Object.keys(a).filter((f) => f.startsWith("scss/components/"))).toEqual([]);
  const rest = (files: Record<string, string>) => Object.fromEntries(Object.entries(files).filter(([f]) => !/^scss\/(components\/|_components|_theme)/.test(f) && f.endsWith(".scss")));
  expect(Object.keys(rest(a)).some((f) => f.startsWith("scss/mixins/"))).toBe(true);
  expect(rest(a)).toEqual(rest(c));
});

/** A component's partial or another the theme loads, and `_fonts.scss`: every file that reaches CSS. */
/** The files that print CSS: not the two entries, nor what `_api.scss` loads. */
const SILENT = ["theme", "api", "guard", "tokens", "maps", "functions", "media", "conditions", "errors", "mixins", "part"].map((n) => `scss/_${n}.scss`);
const partialsOf = (files: Record<string, string>): string[] => Object.keys(files).filter((f) => f.endsWith(".scss") && !f.startsWith("scss/mixins/") && !SILENT.includes(f));

describe.concurrent("the compiled Sass is the CSS adapter's CSS", () => {
  for (const version of ON)
    it(`theme, fonts and every partial alone, with no warning (Dart Sass ${version})`, async ({ expect }) => {
      const files: Record<string, string> = {};
      const entries: string[] = [];
      for (const [i, p] of printed.entries()) {
        for (const [path, text] of Object.entries(p.files)) files[`${i}/${path}`] = text;
        files[`${i}/twice.scss`] = '@use "scss/theme";\n@use "again";\n';
        files[`${i}/again.scss`] = '@use "scss/theme" as t;\n@use "scss/api";\n';
        entries.push(`${i}/scss/_theme.scss`, `${i}/twice.scss`, `${i}/scss/_api.scss`, ...partialsOf(p.files).map((f) => `${i}/${f}`));
      }
      const { results, stderr } = await compileMany(files, entries, version);
      expect(stderr).toBe("");
      expect(results.filter((r) => r.said !== "").map((r) => r.said)).toEqual([]);
      let next = 0;
      let rules = 0;
      for (const p of printed) {
        const [theme, twice, api] = [results[next++]!.css, results[next++]!.css, results[next++]!.css];
        const got = read(theme);
        expect(got.rules.length, p.name).toBe(p.want.rules.length);
        expect(got.rules.filter((r, i) => JSON.stringify(r) !== JSON.stringify(p.want.rules[i])).slice(0, 3), p.name).toEqual([]);
        expect(got.statements, p.name).toEqual(p.want.statements);
        expect(twice, p.name).toBe(theme);
        expect(sheetOf(api), p.name).toEqual({ statements: [], rules: [] });
        for (const f of partialsOf(p.files)) {
          const alone = sheetOf(results[next++]!.css);
          if (f === "scss/_fonts.scss") expect(alone, p.name).toEqual(p.fonts);
          else expect(alone.statements, `${p.name} ${f}`).toEqual(p.want.statements);
          if (f.startsWith("scss/components/")) expect(alone, `${p.name} ${f}`).toEqual(p.components[f]);
        }
        expect("scss/_fonts.scss" in p.files, p.name).toBe(p.fonts !== undefined);
        rules += got.rules.length;
      }
      expect(rules).toBeGreaterThan(2000);
    });
});

/** The files of an instance that the whole CSS family shares, by every instance of a build: not its own sheets, modules or editor data. */
const shared = (r: R): string[] => Object.values(r.outputs as Record<string, R>).flatMap((o) => Object.keys(o)).filter((f) => !/^(scss\/|theme\.css$|fonts\.css$|css-data\.json$|scopes\/.*\.css$|components\/.*\.css$)/.test(f)).sort();

describe("scss in the CSS family", () => {
  it("writes the css adapter's derivations module, byte for byte, and the same shared files whichever comes first", async () => {
    const [worked] = await cases();
    const alone = await run(worked!, [{ use: "css" }]);
    const own = await run(worked!, [{ use: "scss" }]);
    for (const f of ["derivations.js", "derivations.d.ts"]) {
      expect(alone.outputs.css[f]).toMatch(/Acme/);
      expect(own.outputs.scss[f], f).toBe(alone.outputs.css[f]);
    }
    const cssFirst = await run(worked!, [{ use: "css" }, { use: "scss", out: "s" }]);
    const scssFirst = await run(worked!, [{ use: "scss" }, { use: "css", out: "c" }]);
    expect("derivations.js" in cssFirst.outputs.scss).toBe(false);
    expect("derivations.js" in scssFirst.outputs.css).toBe(false);
    expect(shared(scssFirst)).toEqual(shared(cssFirst));
    expect(shared(scssFirst)).toContain("derivations.js");
    const off = await run(worked!, [{ use: "scss", derivations: false }]);
    expect(Object.keys(off.outputs.scss).filter((f) => f.startsWith("derivations"))).toEqual([]);
  });

  it("alone gives the css adapter's class strings and browser floor, and lists its entries", async () => {
    for (const c of await cases()) {
      const a = await run(c, [{ use: "css" }]);
      const b = await run(c, [{ use: "scss" }]);
      const [m, n] = [JSON.parse(a.files["manifest.json"]), JSON.parse(b.files["manifest.json"])];
      expect(n.components, c.name).toEqual(m.components);
      expect(b.summary.floor, c.name).toEqual(a.summary.floor);
      const has = (f: string): boolean => f in b.outputs.scss;
      expect(n.outputs.scss.subpaths, c.name).toEqual([
        "./scss/theme",
        "./scss/api",
        "./scss/layers",
        ...(has("scss/_fonts.scss") ? ["./scss/fonts"] : []),
        ...(Object.keys(b.outputs.scss).some((f) => f.startsWith("scss/scopes/")) ? ["./scss/scopes/*"] : []),
        ...(Object.keys(b.outputs.scss).some((f) => f.startsWith("scss/components/")) ? ["./scss/components/*"] : []),
      ]);
    }
  });

  it("says what it can't print and what the theme costs, with the scss file's name; second in the family it leaves the theme's reports to css", async () => {
    const theme: R = {
      format: 2,
      colors: { ink: "#111111" },
      typography: { fontFamily: { base: "Inter" }, fontFaces: { Inter: "/fonts/a.woff2" } },
      layout: { spacing: { base: 4 }, stacks: { bad: { direction: "row", gap: { external: "gap" } } } },
      brands: { sun: { colors: { ink: "#ffaa00" } } },
    };
    const c: Case = { name: "reports", theme, config: { prefix: "df", fontsBase: "/fonts" }, more: { brandSelectors: { sun: ".sun" } } };
    const said = (r: R): string[] => r.messages.filter((m: R) => /^(scss|css)\./.test(m.code)).map((m: R) => `${m.code} ${/(scss\/\w+\.scss|theme\.css)/.exec(m.problem)?.[1] ?? ""}`).sort();
    expect(said(await run(c, [{ use: "scss" }]))).toEqual(["scss.brand-selector scss/_root.scss", "scss.fonts-base-doubled scss/_fonts.scss", "scss.no-form scss/_structures.scss"]);
    expect(said(await run(c, [{ use: "css" }, { use: "scss", out: "s" }]))).toEqual(["css.brand-selector theme.css", "css.fonts-base-doubled ", "css.not-yet ", "scss.no-form scss/_structures.scss"]);
    expect(said(await run(c, [{ use: "scss" }, { use: "css", out: "c" }]))).toEqual(["css.not-yet ", "scss.brand-selector scss/_root.scss", "scss.fonts-base-doubled scss/_fonts.scss", "scss.no-form scss/_structures.scss"]);
  });
});
