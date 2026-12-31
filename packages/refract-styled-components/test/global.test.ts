// `GlobalStyle` as an app gets it: with one of every component it gives a page theme.css's rules, rule by rule and in order inside each layer, and nothing else; the font faces, the floor and the reports.
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { fixtures } from "@refractkit/conformance";
import { css } from "@refractkit/css";
import { build as esbuild } from "esbuild";
import { rollup } from "rollup";
import { golden } from "@theme-registry/theme-fixtures";
import { RICH } from "@theme-registry/theme-fixtures/rich-components";
import { byLayer, sheetOf } from "@theme-registry/theme-fixtures/rules-of";
import type { Sheet } from "@theme-registry/theme-fixtures/rules-of";
import { componentsText, errors, run } from "./built.js";
import type { R } from "./built.js";
import { appOf, PACKAGE, render } from "./render.js";
import { safeSelector } from "../src/stylis.js";
import { declared, linesOf, MORE, onPart, plain, SHARED_FIX } from "./sheets.js";
import { typecheck } from "./tsc.js";

const ON = [{ use: css }, { use: "styled-components" }];
const APP = [{ use: "css" }, { use: "styled-components" }];

interface Case {
  name: string;
  theme: R;
  config?: R;
  /** The build's own options. */
  options?: R;
}

const load = async (...path: string[]): Promise<R> => ((await import(pathToFileURL(golden(...path)).href)) as { default: R }).default;
const worked = await load("theme", "theme.ts");

/** What stylis could read another way: selectors with `&`, lists and combinators, strings, addresses; instance parts of two components; font faces; a container by name. */
const AWKWARD: R = {
  format: 2,
  breakpoints: { md: "768px" },
  containers: { panel: { sizes: { sm: "280px" } } },
  typography: { fontFamily: { base: '"A // b", serif' }, fontFaces: { "A // b": "/a.woff2" } },
  animation: { keyframes: { turn: { from: { content: '"a  b {;}"' }, to: { width: "1px" } } } },
  globals: {
    elements: {
      "&:hover": { css: { order: 1 } },
      "& a": { css: { order: 2 } },
      "a &": { css: { order: 3 } },
      ".a\\& b": { css: { order: 4 } },
      'a[title="&  // }"]': { css: { order: 5 } },
      q: { css: { content: '"x"', width: "calc(1px + 2px)" }, pseudo: { before: { css: { content: '"c,   d"' } } } },
      "p > a, li + li": { css: { content: '"\\201C \\\\ /* c */ //x"', backgroundImage: "url(//cdn.example/x.png?a=1;b=2)", width: "calc(100% - (2px * 3)) !important", color: "revert-layer" } },
    },
  },
  components: {
    button: { parts: { root: { css: { display: "block" } } } },
    rail: { parts: { root: { css: { display: "block" } }, item: { instance: "button", when: [{ if: { data: { x: "&" } }, css: { order: 1 } }], css: { order: 2 } } } },
    bar: { parts: { root: { css: { display: "block" } }, item: { instance: "button", css: { order: 3 } } } },
  },
};

async function cases(): Promise<Case[]> {
  const out: Case[] = [
    { name: "every condition", theme: MORE },
    { name: "rich components", theme: RICH },
    { name: "the worked example without a prefix", theme: worked, config: { prefix: "" } },
    { name: "awkward", theme: AWKWARD, config: { fontsBase: "/f" } },
    { name: "the worked example with a brand island", theme: worked, config: { themes: [{ name: "diffract", theme: worked }, { name: "blue", theme: await load("theme", "brand-blue.ts"), route: "island" }] }, options: { theme: "diffract" } },
    { name: "a brand with a selector of its own", theme: { format: 2, colors: { ink: "#111111" }, brands: { sun: { colors: { ink: "#222222" } } } }, options: { brandSelectors: { sun: '[title="&"]' } } },
  ];
  for (const n of ["extras", "structures", "harmony", "utilities"]) out.push({ name: `golden ${n}`, theme: { format: 2, ...(await load(n, "theme", `${n}.ts`)) } });
  for (const f of await fixtures()) out.push({ name: f.name, theme: f.theme as R, ...(f.themes && { config: { themes: f.themes }, options: { theme: (f.themes[0] as R)["name"] } }) });
  return out;
}

const build = async (c: Case, adapters: R[] = ON): Promise<R> => {
  const r = await run(adapters, c.theme, c.config ?? {}, {}, c.options ?? {});
  expect(errors(r), c.name).toEqual([]);
  return r;
};

const componentsOf = (r: R): string[] => [...componentsText(r.outputs.styled).matchAll(/^export const (\w+) = \/\*#__PURE__\*\/ part\(/gm)].map((m) => m[1]!);
const all = (names: readonly string[]): string => names.map((n) => `h(styled.${n}, { key: "${n}" })`).join(", ");
const everything = (r: R): string => `h("div", null, h(styled.GlobalStyle), ${all(componentsOf(r))})`;

interface Line {
  layer: string;
  line: string;
}
/** A page's sheet against theme.css: each part's rules on its own class, everything else as written there. */
function compare(r: R, got: Sheet, html: string): void {
  const written = sheetOf(r.outputs.css["theme.css"]);
  // the one thing written another way on purpose: the theme's own `&`
  const theme = { ...written, rules: written.rules.map((x) => ({ ...x, selector: safeSelector(x.selector) })) };
  expect([...new Set(got.statements)].map(plain)).toEqual(theme.statements.map(plain));
  const classes = [...html.matchAll(/class="([\w-]+) ([\w-]+)"/g)].map((m) => [m[1]!, m[2]!] as const);
  expect(classes).toHaveLength(componentsOf(r).length);
  const ofPart = (item: string): boolean => classes.some(([, hash]) => item.startsWith(`.${hash}`));
  const layerOf = (l: string): string => l.slice(0, l.indexOf(" |"));
  const sorted = (lines: Line[]): string[] => [...lines].sort((a, b) => (a.layer < b.layer ? -1 : a.layer > b.layer ? 1 : 0)).map((l) => l.line);
  const items = (sheet: Sheet): { item: string; line: (s: string) => string; layer: string }[] => linesOf(sheet).map((x) => ({ ...x, layer: layerOf(x.line("")) }));

  const mine = items({ ...got, rules: byLayer(got.rules) });
  const theirs = items({ ...theme, rules: byLayer(theme.rules) });
  const claimed = new Set<number>();
  for (const [anchor, hash] of classes) {
    const expected: string[] = [];
    theirs.forEach((x, i) => {
      // an instance part's rule is GlobalStyle's, whatever class it names
      const s = x.layer.endsWith(".parts") ? onPart(x.item, anchor) : undefined;
      if (s !== undefined) {
        expected.push(x.line(s));
        claimed.add(i);
      }
    });
    expect(mine.filter((x) => x.item.startsWith(`.${hash}`)).map((x) => x.line(`&${x.item.slice(hash.length + 1)}`)), anchor).toEqual(expected);
  }
  const global = mine.filter((x) => !ofPart(x.item)).map((x) => ({ layer: x.layer, line: x.line(x.item) }));
  expect(sorted(global)).toEqual(sorted(theirs.flatMap((x, i) => (claimed.has(i) ? [] : [{ layer: x.layer, line: x.line(x.item) }]))));
  // inside a layer the global rules stand before the components', as in theme.css: a part wins a tie with a structure or a container's anchor. Not so in the one env layer, where theme.css has an instance
  // part's rules among the parts', by the parts' order, and `GlobalStyle` has them first
  const instanced = Object.values((JSON.parse(r.files["manifest.json"]) as R)["components"] as R).some((c) => Object.values((c as R)["parts"] as R).some((p) => (p as R)["instance"] !== undefined));
  const env = instanced ? "refract.env.parts" : "";
  for (const list of [mine.map((x) => ({ ...x, part: ofPart(x.item) })), theirs.map((x, i) => ({ ...x, part: claimed.has(i) }))])
    for (const layer of new Set(list.map((x) => x.layer).filter((l) => l !== env))) {
      const parts = list.filter((x) => x.layer === layer).map((x) => x.part);
      expect(parts, layer).toEqual([...parts].sort((a, b) => Number(a) - Number(b)));
    }
}

const CASES = await cases();
const named = (name: string): Case => CASES.find((c) => c.name === name)!;

describe("GlobalStyle and every component give a page theme.css", () => {
  for (const c of CASES)
    it(c.name, async () => {
      const r = await build(c);
      const app = appOf(r, APP);
      try {
        const page = render(app, everything(r));
        // development mode: neither React nor styled-components says anything
        expect(page.stderr).toBe("");
        compare(r, page.css, page.html);
        // alone it starts with the layer statement
        expect(render(app, "h(styled.GlobalStyle)").text.trimStart()).toMatch(/^(?:\/\*!sc\*\/\s*)?@layer refract\.tokens,/);
      } finally {
        app.remove();
      }
    });
});

const FORCED = [{ use: css, forcedColors: true }, { use: "styled-components", forcedColors: true }];
const FORCED_APP = [{ use: "css" }, { use: "styled-components" }];
const fixes = (r: R): number => (r.outputs.css["theme.css"] as string).split("solid transparent").length - 1;
function forced(r: R): void {
  const app = appOf(r, FORCED_APP);
  try {
    const page = render(app, everything(r));
    expect(page.stderr).toBe("");
    compare(r, page.css, page.html);
  } finally {
    app.remove();
  }
}

describe("with forcedColors", () => {
  let fixed = 0;
  for (const c of [...CASES, { name: "shared fixes", theme: SHARED_FIX }])
    it(`gives a page theme.css's fixes: ${c.name}`, async () => {
      const r = await build(c, FORCED);
      fixed += fixes(r);
      forced(r);
    });
  it("had fixes to compare", () => expect(fixed).toBeGreaterThan(8));
  it("has a selector list that an instance part and a component share, in both orders", async () => {
    const sheet = (await build({ name: "shared fixes", theme: SHARED_FIX }, FORCED)).outputs.css["theme.css"] as string;
    expect(sheet).toMatch(/\.df-abbey-item:where\(:focus-visible\),\n\s*\.df-zed:where\(:focus-visible\),\n\s*\.df-zed-item:where/);
    expect(sheet).toMatch(/\.df-quay:where\(:focus-visible\),\n\s*\.df-rail-item:where/);
  });
  it("is off unless asked: without it no file has a fix, and asked for as false the files are the same bytes", async () => {
    const off = await build({ name: "shared fixes", theme: SHARED_FIX }, [{ use: "styled-components" }]);
    const no = await build({ name: "shared fixes", theme: SHARED_FIX }, [{ use: "styled-components", forcedColors: false }]);
    expect(Object.values(off.outputs.styled).join("")).not.toContain("forced-colors: active");
    expect(no.outputs.styled).toEqual(off.outputs.styled);
  });
});

const EXAMPLES = [process.env["REFRACT_EXAMPLES_DIR"], join(import.meta.dirname, "../../../../../notes/scratch/subsystem-examples")].find((c) => c !== undefined && existsSync(join(c, "components")));
describe.skipIf(EXAMPLES === undefined)("with forcedColors, every example theme", () => {
  const files = EXAMPLES === undefined ? [] : readdirSync(EXAMPLES, { withFileTypes: true }).filter((x) => x.isDirectory()).flatMap((x) => readdirSync(join(EXAMPLES, x.name)).filter((f) => /^\d\d.*\.ts$/.test(f)).map((f) => join(EXAMPLES, x.name, f)));
  let compared = 0;
  let fixed = 0;
  const left: string[] = [];
  it.each(files)("%s", async (file) => {
    const theme = ((await import(/* @vite-ignore */ pathToFileURL(file).href)) as R)["default"] as R | undefined;
    if (theme === undefined || typeof theme !== "object") return;
    const r = await run(FORCED, structuredClone(theme));
    // a theme one of the two stops on, or whose library this package doesn't have, renders no page
    if (errors(r).length > 0 || r.outputs.styled === undefined || r.outputs.css === undefined) return void left.push(file);
    if (/^import \{[^}]*\} from "(?!react|styled-components|\.)/m.test(componentsText(r.outputs.styled))) return void left.push(file);
    forced(r);
    compared++;
    fixed += fixes(r);
  });
  it("compared most of them, and fixes among them", () => {
    expect(compared, left.join("\n")).toBeGreaterThan(files.length / 2);
    expect(fixed).toBeGreaterThan(0);
    console.log(`examples compared with forcedColors: ${compared} of ${files.length}, ${fixed} ring fixes; left out: ${left.map((f) => f.slice(EXAMPLES!.length + 1)).join(", ")}`);
  });
});

describe.each(["styled-components", "styled-components-floor"])("the order on a page, with %s", async (copy) => {
  const r = await build(named("every condition"));
  const app = appOf(r, APP, copy);
  /** The rules with only the last of each kept: a repeated block changes no winner when those keep their order. */
  const last = (page: string): string[] => {
    const lines = linesOf(render(app, page).css).map((x) => x.line(x.item));
    return lines.filter((l, i) => lines.lastIndexOf(l) === i);
  };
  const names = all(componentsOf(r));
  const once = last(`h("div", null, h(styled.GlobalStyle), ${names})`);
  it("is the same with GlobalStyle twice, or after the components", () => {
    expect(once.length).toBeGreaterThan(20);
    expect(last(`h("div", null, ${names}, h(styled.GlobalStyle))`)).toEqual(once);
    expect(last(`h("div", null, h(styled.GlobalStyle, { key: 1 }), ${names}, h(styled.GlobalStyle, { key: 2 }))`)).toEqual(once);
  });
  it("names it in devtools", () => {
    const out = app.node("name.mjs", `import { GlobalStyle } from "${PACKAGE}/styled";\nprocess.stdout.write(String(GlobalStyle.displayName));\n`);
    expect([out.stderr, out.stdout]).toEqual(["", "GlobalStyle"]);
  });
  it("cleans up", () => app.remove());
});

it("keeps the theme's own `&` as written in meaning, in strings and alone", async () => {
  const r = await build(named("awkward"));
  const app = appOf(r, APP);
  try {
    const { text } = render(app, everything(r));
    for (const s of ["{:where(:scope):hover{", "}:where(:scope) a{", "a :where(:scope){", ".a\\26  b{", 'a[title="\\26   // }"]{', '[data-x="\\26 "]']) expect(text, s).toContain(s);
    expect(text).toContain('"a  b {;}"');
  } finally {
    app.remove();
  }
});

it("leaves out a declaration styled-components would cut at its `//`, says so, and keeps everything else", async () => {
  const slashes: R = {
    format: 2,
    colors: { ink: "#111111" },
    components: { button: { parts: { root: { css: { display: "block" } } } }, card: { css: { gridArea: "1//2", order: 4 } }, rail: { parts: { root: { css: { display: "block" } }, item: { instance: "button", vars: { src: "https://example.com/b" }, css: { order: 2 } } } } },
  };
  for (const minify of [false, true]) {
    const r = await build({ name: "slashes", theme: slashes }, [{ use: "styled-components", minify }]);
    expect(r.messages.filter((m: R) => m.code === "styled-components.no-form").map((m: R) => m.path).sort()).toEqual(["components.card", "components.rail.parts.item"]);
    const app = appOf(r, [{ use: "styled-components", minify }]);
    try {
      const { css: got, text } = render(app, everything(r));
      expect(text).not.toMatch(/https|grid-area/);
      expect(text).toContain("--df-color-ink");
      for (const order of ["2", "4"]) expect(got.rules.some((x) => x.declarations.some((d) => d.join(":").replace(/\s/g, "") === `order:${order}`)), order).toBe(true);
    } finally {
      app.remove();
    }
  }
});

it("minified gives the rules of the plain one", async () => {
  for (const c of ["every condition", "awkward", "the worked example with a brand island"].map(named)) {
    const sheet = async (minify: boolean): Promise<string[]> => {
      const r = await build(c, [{ use: css }, { use: "styled-components", minify }]);
      const app = appOf(r, APP);
      try {
        const got = render(app, everything(r)).css;
        // a hash class differs with the block's text, so only its place is compared
        const hashes = [...render(app, everything(r)).html.matchAll(/class="[\w-]+ (\w+)"/g)].map((m) => m[1]!);
        const unhashed = (l: string): string => hashes.reduce((t, h) => t.split(`.${h}`).join("&"), l);
        return byLayer(got.rules).map((x) => declared(plain(unhashed(`${x.layer}|${x.wrappers.join(" ")}|${x.selector}|${x.declarations.map((d) => d.join(":")).join(";")}`))));
      } finally {
        app.remove();
      }
    };
    const pretty = await sheet(false);
    const small = await sheet(true);
    expect(small.map((l) => l.replace(/\s*\(\s*/g, "(")), c.name).toEqual(pretty.map((l) => l.replace(/\s*\(\s*/g, "(")));
  }
});

describe("a bundle", async () => {
  const app = appOf(await build(named("every condition")), APP);
  writeFileSync(join(app.root, "one.js"), `import { MenuItem } from "${PACKAGE}/styled";\nconsole.log(MenuItem);\n`);
  writeFileSync(join(app.root, "global.js"), `import { GlobalStyle } from "${PACKAGE}/styled";\nconsole.log(GlobalStyle);\n`);
  const esb = async (entry: string): Promise<string> => (await esbuild({ entryPoints: [join(app.root, entry)], bundle: true, write: false, format: "esm", external: ["styled-components"], define: { "process.env.NODE_ENV": '"production"' } })).outputFiles[0]!.text;
  const roll = async (entry: string): Promise<string> => {
    const b = await rollup({ input: join(app.root, entry), external: ["styled-components"], plugins: [{ name: "resolve", resolveId: (id, from) => (id.startsWith(PACKAGE) ? join(app.folder, "styled/index.js") : id.startsWith(".") ? join(dirname(from!), id) : null) }] });
    return (await b.generate({ format: "es" })).output[0].code;
  };
  const kept = (code: string): R => ({ global: code.includes(":root"), components: /componentId|df-menu-item/.test(code) });
  for (const [name, bundle] of [["esbuild", esb], ["Rollup", roll]] as const)
    it(`${name} drops an unused GlobalStyle, and GlobalStyle alone brings no component`, async () => {
      expect(kept(await bundle("one.js"))).toEqual({ global: false, components: true });
      expect(kept(await bundle("global.js"))).toEqual({ global: true, components: false });
    });
  it("cleans up", () => app.remove());
});

it("has the css adapter's browser floor on every case", async () => {
  for (const c of CASES) {
    const a = await build(c, [{ use: css }]);
    const b = await build(c, [{ use: "styled-components" }]);
    expect(b.summary.floor, c.name).toEqual(a.summary.floor);
    expect(b.summary.floor, c.name).toBeDefined();
    const js = await build(c, [{ use: "styled-components", js: false, minify: true }]);
    expect(js.summary.floor, c.name).toEqual(a.summary.floor);
  }
});

it("prints the font faces as fonts.css does, in a file the package exports beside the modules, and none for a theme without", async () => {
  const c = named("awkward");
  const r = await build(c, [{ use: css }, { use: "styled-components" }, { use: "styled-components", name: "styled-ts", js: false }]);
  expect(r.outputs.styled["styled/fonts.css"]).toBe(r.outputs.css["fonts.css"]);
  expect(r.outputs["styled-ts"]["styled/fonts.css"]).toBe(r.outputs.css["fonts.css"]);
  expect(componentsText(r.outputs.styled) + r.outputs.styled["styled/_part.js"]).not.toContain("@font-face");
  expect(r.layout.exports.styled).toEqual({ "./styled": "styled/index.js", "./styled/fonts.css": "styled/fonts.css", "./styled/*": "styled/*.js" });
  const app = appOf(r, [{ use: "css" }, { use: "styled-components" }, { use: "styled-components", name: "styled-ts" }]);
  try {
    const out = app.node("where.mjs", `process.stdout.write([import.meta.resolve("${PACKAGE}/styled/fonts.css"), import.meta.resolve("${PACKAGE}/styled/components")].join("\\n"));\n`);
    expect(out.stderr).toBe("");
    expect(out.stdout.split("\n").map((u) => u.slice(u.indexOf(PACKAGE)))).toEqual([`${PACKAGE}/styled/fonts.css`, `${PACKAGE}/styled/components.js`]);
    const bundled = await esbuild({ stdin: { contents: `import "${PACKAGE}/styled/fonts.css";`, resolveDir: app.root }, bundle: true, write: false, external: ["/f/*"], outdir: join(app.root, "out") });
    expect(bundled.outputFiles.map((f) => f.text).join()).toContain("@font-face");
  } finally {
    app.remove();
  }
  const none = await build(named("every condition"));
  expect(none.outputs.styled["styled/fonts.css"]).toBeUndefined();
  expect(Object.keys(none.layout.exports.styled)).not.toContain("./styled/fonts.css");
});

describe("a theme with no component", async () => {
  const both = [{ use: "styled-components" }, { use: "styled-components", name: "styled-ts", js: false }];
  const r = await build({ name: "no components", theme: { format: 2, colors: { ink: "#111111" } } }, [{ use: css }, ...both]);
  it("has GlobalStyle alone, typed, on the declarations and the TypeScript sources", async () => {
    const app = appOf(r, [{ use: "css" }, ...both]);
    try {
      expect(render(app, "h(styled.GlobalStyle)").text).toContain("--df-color-ink");
      writeFileSync(join(app.root, "use.tsx"), `import { GlobalStyle } from "${PACKAGE}/styled";\nimport { GlobalStyle as Other } from "${PACKAGE}/styled-ts/styled";\nexport const page = (\n  <>\n    <GlobalStyle />\n    <Other />\n  </>\n);\n`);
      for (const options of [{ module: "NodeNext", moduleResolution: "NodeNext" }, { module: "ESNext", moduleResolution: "Bundler" }]) expect(typecheck(app.root, ["use.tsx"], options)).toEqual([]);
    } finally {
      app.remove();
    }
  });
});

it("is a name core already refuses a component", async () => {
  const r = await run([{ use: "styled-components" }], { format: 2, components: { "global-style": { css: { color: "red" } } } });
  expect(errors(r).map((m) => [m.code, m.path])).toContainEqual(["name.reserved", "components.global-style"]);
});

describe("what the adapter reports", () => {
  it("names a token and a global rule it can't print", async () => {
    const r = await run([{ use: "styled-components" }], { format: 2, globals: { elements: { a: { css: { color: "red" }, states: { hover: { css: { gap: { external: "gap" } } } } } } } });
    const mine = r.messages.filter((m: R) => m.code === "styled-components.no-form");
    expect(mine.map((m: R) => [m.level, m.problem.includes("styled/components")])).toEqual([["warning", true]]);
    expect(r.outputs.styled["styled/_part.js"]).toContain("color: red;");
  });
  it("says the theme's own once, as the family's first member", async () => {
    const theme = { format: 2, colors: { ink: "#111111" }, brands: { sun: { colors: { ink: "#222222" } } }, typography: { fontFaces: { A: "/fonts/a.woff2" } } };
    const codes = async (adapters: R[]): Promise<string[]> => {
      const r = await run(adapters, theme, { fontsBase: "/fonts" }, {}, { brandSelectors: { sun: ".sun" } });
      expect(errors(r)).toEqual([]);
      return r.messages.map((m: R) => m.code as string).filter((c: string) => /brand-selector|fonts-base-doubled/.test(c)).sort();
    };
    expect(await codes([{ use: "styled-components" }])).toEqual(["styled-components.brand-selector", "styled-components.fonts-base-doubled"]);
    expect(await codes([{ use: css }, { use: "styled-components" }])).toEqual(["css.brand-selector", "css.fonts-base-doubled"]);
    expect(await codes([{ use: "styled-components" }, { use: css }])).toEqual(["styled-components.brand-selector", "styled-components.fonts-base-doubled"]);
  });
});
