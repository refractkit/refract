// The fragments in an app's own styled component: with no axis given each is its component's CSS, with one fixed it is what the SCSS mixin of the same part prints for the same argument.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { fixtures } from "@refractkit/conformance";
import { css } from "@refractkit/css";
import { build as esbuild } from "esbuild";
import { rollup } from "rollup";
import { compileString } from "sass";
import { golden } from "@theme-registry/theme-fixtures";
import { byLayer, sheetOf } from "@theme-registry/theme-fixtures/rules-of";
import { errors, run } from "./built.js";
import type { R } from "./built.js";
import { appOf, PACKAGE, render } from "./render.js";
import type { App } from "./render.js";
import { linesOf, MORE } from "./sheets.js";
import { typecheck } from "./tsc.js";

const COPIES = ["styled-components", "styled-components-floor"];
const THEMES: { name: string; theme: unknown; themes?: unknown }[] = [
  { name: "every condition", theme: MORE },
  { name: "important", theme: { format: 2, components: { tip: { axes: { kind: { a: { css: { width: "10px !important" } }, b: { css: { order: 1 } } } }, css: { color: "red !important" } } } } },
  ...(await fixtures()),
];
const STYLED = [{ use: "styled-components" }];

interface Call {
  styles: string;
  part: string;
  axes: Record<string, string>;
}
/** Every part with no axis, each value of each axis, and each pair of values of two axes. */
function callsOf(module: string): Call[] {
  const out: Call[] = [];
  for (const m of module.matchAll(/part\("(\w+)\.(\w+)\(\)", (\{.*?\}), \[/g)) {
    const axes = Object.entries(JSON.parse(m[3]!) as Record<string, string[]>);
    const add = (given: Record<string, string>): void => void out.push({ styles: m[1]!, part: m[2]!, axes: given });
    add({});
    axes.forEach(([a, values], i) => {
      for (const v of values) {
        add({ [a]: v });
        for (const [b, others] of axes.slice(i + 1)) for (const w of others) add({ [a]: v, [b]: w });
      }
    });
  }
  return out;
}
const source = (c: Call, options = ""): string => `styled.${c.styles}[${JSON.stringify(c.part)}](${JSON.stringify(c.axes)}${options})`;
/** Each fragment in a styled component of its own, as lines on `&`. */
function linesPer(app: App, sources: readonly string[]): string[][] {
  const { css: sheet, html } = render(app, `h("div", null, ${sources.map((s, i) => `h(component.div\`\${${s}}\`, { key: ${i}, id: "f${i}" })`).join(", ")})`);
  const rules = byLayer(sheet.rules);
  const lines = linesOf({ ...sheet, rules });
  return sources.map((_, i) => {
    const hash = new RegExp(`id="f${i}" class="[\\w-]+ ([\\w-]+)"|class="[\\w-]+ ([\\w-]+)" id="f${i}"`).exec(html);
    const cls = `.${hash?.[1] ?? hash?.[2] ?? "none"}`;
    return lines.filter((x) => x.item.startsWith(cls) && !/^[\w-]/.test(x.item.slice(cls.length))).map((x) => x.line(`&${x.item.slice(cls.length)}`));
  });
}

describe("a fragment has the rules of the SCSS mixin with the same arguments", () => {
  for (const f of THEMES)
    it(f.name, async () => {
      const r = await run([{ use: "scss" }, { use: "styled-components" }], f.theme as R, f.themes === undefined ? {} : { themes: f.themes });
      expect(errors(r)).toEqual([]);
      const calls = callsOf(r.outputs.styled["styled/styles.js"]);
      const mixins = [...Object.entries(r.outputs.scss as Record<string, string>)].flatMap(([p, t]) => (/^scss\/mixins\/_(?!typography)/.test(p) ? [...t.matchAll(/^@mixin (.+?)\((.*)\) \{$/gm)].map((m) => ({ name: m[1]!, args: m[2]!.split(", ").length - 1 })) : []));
      // a part the theme names and no rule reaches has a fragment and no mixin
      const mixinOf = (c: Call): { name: string; args: number } | undefined => {
        const kebab = (s: string): string => s.replace(/^_/, "").replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
        const name = kebab(c.styles.replace(/Styles$/, "")) + (c.part === "root" ? "" : `-${kebab(c.part)}`);
        return mixins.find((m) => m.name.replace(/^\\3(\d) /, "$1") === name);
      };
      const theirs = calls.filter((c) => mixinOf(c) !== undefined);
      expect(new Set(theirs.map(mixinOf))).toEqual(new Set(mixins));
      // each part takes the axes its mixin takes
      for (const m of mixins) expect(new Set(theirs.filter((c) => mixinOf(c) === m).flatMap((c) => Object.keys(c.axes))).size, m.name).toBe(m.args);
      if (theirs.length === 0) return;
      const app = appOf(r, [{ use: "scss" }, ...STYLED]);
      const dir = mkdtempSync(join(tmpdir(), "refract-fragments-"));
      try {
        for (const [p, t] of Object.entries(r.outputs.scss as Record<string, string>)) {
          mkdirSync(dirname(join(dir, p)), { recursive: true });
          writeFileSync(join(dir, p), t);
        }
        const arg = ([a, v]: [string, string]): string => `$${a.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase().replace(/^\d/, (d) => `\\3${d} `)}: "${v}"`;
        const text = `@use "scss/api" as df;\n${theirs.map((c, i) => `.f${i} { @include df.${mixinOf(c)!.name}(${Object.entries(c.axes).map(arg).join(", ")}); }`).join("\n")}`;
        const sheet = sheetOf(compileString(text, { loadPaths: [dir], quietDeps: true }).css);
        const all = linesOf({ ...sheet, rules: byLayer(sheet.rules) });
        const got = linesPer(app, theirs.map((c) => source(c)));
        let compared = 0;
        theirs.forEach((c, i) => {
          const own = `.f${i}`;
          const want = all.filter((x) => x.item.startsWith(own) && !/^[\w-]/.test(x.item.slice(own.length))).map((x) => x.line(`&${x.item.slice(own.length)}`));
          expect(got[i], source(c)).toEqual(want);
          compared += want.length;
        });
        expect(compared).toBeGreaterThan(0);
      } finally {
        app.remove();
        rmSync(dir, { recursive: true, force: true });
      }
    });
});

const extras = ((await import(pathToFileURL(golden("extras", "theme", "extras.ts")).href)) as { default: R }).default;
describe.each(COPIES)("with %s", async (copy) => {
  const r = await run([{ use: css }, { use: "styled-components" }], { format: 2, ...MORE, typography: { mixins: { lead: { css: { fontWeight: 700, fontSize: 20 } } } } });
  const app = appOf(r, [{ use: "css" }, ...STYLED], copy);
  it("with no axis it is the component's CSS", () => {
    const names = [...(r.outputs.styled["styled/components.js"] as string).matchAll(/^export const (\w+) = \/\*#__PURE__\*\/ part\("\w+", "[\w-]+", \(\) => (\w+)Class\.(\w+)/gm)];
    const sources = names.map((m) => `styled.${m[2]}Styles.${m[3]}()`);
    const page = render(app, `h("div", null, ${names.map((m) => `h(styled.${m[1]}, { key: "${m[1]}" })`).join(", ")})`);
    const hashes = [...page.html.matchAll(/class="[\w-]+ ([\w-]+)"/g)].map((m) => `.${m[1]}`);
    const lines = linesOf({ ...page.css, rules: byLayer(page.css.rules) });
    expect(linesPer(app, sources)).toEqual(hashes.map((h) => lines.filter((x) => x.item.startsWith(h)).map((x) => x.line(`&${x.item.slice(h.length)}`))));
  });
  it("starts with the layer statement, stands between your own declarations, and leaves the layers when asked", () => {
    const own = render(app, 'h(component.a`color: teal; ${styled.buttonStyles.root({ kind: "2xl" })} margin: 0;`)');
    expect(own.text).toMatch(/@layer refract\.tokens,[^{}]*;/);
    expect(own.css.rules.filter((x) => x.layer === "").flatMap((x) => x.declarations.map((d) => d.join(":").replace(/\s/g, "")))).toEqual(["color:teal", "margin:0"]);
    expect(own.css.rules.some((x) => x.declarations.some(([p]) => p === "padding"))).toBe(true);
    const loose = render(app, "h(component.a`${styled.buttonStyles.root(null, { unlayered: true })}`)");
    expect(loose.text).not.toContain("@layer");
    expect(loose.css.rules.length).toBe(render(app, "h(component.a`${styled.buttonStyles.root()}`)").css.rules.length);
  });
  it("a typography preset is its declarations in the parts' base layer", () => {
    const { css: got } = render(app, 'h(component.h1`${styled.mixins.typography("lead")}`)');
    expect(got.rules.map((x) => [x.layer, x.declarations.map((d) => d.join(":").replace(/\s/g, "")).join(";")])).toEqual([["refract.base.parts", "font-weight:700;font-size:1.25rem"]]);
  });
  it("an unknown name says which there are, in development only", () => {
    const say = (expression: string, env: string): string => {
      const out = app.node("say.mjs", `process.env.NODE_ENV = "${env}";\nconst styled = await import("${PACKAGE}/styled/styles");\ntry { ${expression}; } catch (e) { process.stdout.write(e.message); }\n`);
      expect(out.stderr).toBe("");
      return out.stdout;
    };
    expect(say('styled.cardStyles.root({ size: "xl" })', "development")).toBe('cardStyles.root(): unknown value of "size" "xl": this theme has "s", "l"');
    expect(say('styled.cardStyles.root({ sise: "s" })', "development")).toBe('cardStyles.root(): unknown axis "sise": this theme has "size"');
    expect(say('styled.mixins.typography("leed")', "development")).toBe('mixins.typography(): unknown preset "leed": this theme has "lead"');
    expect(say('styled.cardStyles.root({ size: "xl" }); styled.mixins.typography("leed")', "production")).toBe("");
  });
  it("cleans up", () => app.remove());
  it("keeps what a processor could trip on", async () => {
    const e = await run([{ use: css }, { use: "styled-components" }], { format: 2, ...extras });
    expect(errors(e)).toEqual([]);
    const calls = callsOf(e.outputs.styled["styled/styles.js"]).filter((c) => Object.keys(c.axes).length === 0);
    const page = appOf(e, [{ use: "css" }, ...STYLED], copy);
    try {
      const got = linesPer(page, calls.map((c) => source(c))).flat().join("\n");
      const values = /revert-layer|oklch\(from|color-mix\(/g;
      const want = new Set(linesOf(sheetOf(e.outputs.css["theme.css"])).filter((x) => x.line("").includes(".parts |")).flatMap((x) => x.line("").match(values) ?? []));
      expect(new Set(got.match(values) ?? [])).toEqual(want);
    } finally {
      page.remove();
    }
  });
});

describe("the module", async () => {
  const theme: R = { format: 2, typography: { mixins: { lead: { css: { fontWeight: 700 } } } }, components: { button: { axes: { kind: { $default: "solid", solid: { css: { order: 1 } }, soft: { css: { order: 2 } } }, wide: { true: { css: { order: 3 } } } } }, card: { css: { order: 4 } } } };
  const r = await run(STYLED, theme);
  expect(errors(r)).toEqual([]);
  const app = appOf(r, STYLED);
  it("imports nothing of styled-components, and a bundle holds only the component whose styles it uses", async () => {
    expect(r.outputs.styled["styled/styles.js"].match(/^import .*$/gm)).toEqual(['import { LAYERS } from "./_layers.js";']);
    writeFileSync(join(app.root, "one.js"), `import { cardStyles } from "${PACKAGE}/styled";\nconsole.log(cardStyles.root());\n`);
    const esb = (await esbuild({ entryPoints: [join(app.root, "one.js")], bundle: true, write: false, format: "esm", external: ["styled-components"] })).outputFiles[0]!.text;
    const b = await rollup({ input: join(app.root, "one.js"), external: ["styled-components"], onwarn: () => {}, plugins: [{ name: "resolve", resolveId: (id, from) => (id.startsWith(PACKAGE) ? join(app.folder, "styled/index.js") : id.startsWith(".") ? join(dirname(from!), id) : null) }] });
    for (const code of [esb, (await b.generate({ format: "es" })).output[0].code]) {
      expect(code).toContain("order: 4");
      expect(code).not.toMatch(/order: [123]|font-weight/);
    }
  });
  const USE = `import styled, { css } from "styled-components";
import { buttonStyles, mixins } from "${PACKAGE}/styled";
export const Link = styled.a\`\${buttonStyles.root({ kind: "soft", wide: true })} \${mixins.typography("lead", { unlayered: true })}\`;
export const shared = css\`\${buttonStyles.root()}\`;
// @ts-expect-error an unknown value
buttonStyles.root({ kind: "sotf" });
// @ts-expect-error an unknown axis
buttonStyles.root({ kindd: "soft" });
// @ts-expect-error an unknown preset
mixins.typography("leed");
`;
  for (const js of [true, false])
    it(`types (${js ? "declarations" : "sources"})`, async () => {
      const list = [{ use: "styled-components", js }];
      const page = appOf(await run(list, theme), list);
      try {
        writeFileSync(join(page.root, "use.ts"), USE);
        for (const options of [{ module: "NodeNext", moduleResolution: "NodeNext" }, { module: "ESNext", moduleResolution: "Bundler" }]) expect(typecheck(page.root, ["use.ts"], options), options.module).toEqual([]);
      } finally {
        page.remove();
      }
    });
  it("cleans up", () => app.remove());
});

it("two styled outputs on one page say so once, and one that is loaded again doesn't", async () => {
  const list = [{ use: "styled-components" }, { use: "styled-components", name: "small", minify: true }];
  const app = appOf(await run(list), list);
  try {
    const said = (page: string, imports: string): string => {
      const out = app.node("two.mjs", `${page}${imports}`);
      expect(out.status, out.stderr).toBe(0);
      return out.stderr;
    };
    const both = `await import("${PACKAGE}/styled");\nawait import("${PACKAGE}/small/styled");\n`;
    expect(said("globalThis.document = {};\n", both).match(/refract: .*/g)).toEqual(["refract: this page loads two styled outputs with the class df-button, styled and small/styled: import the components from one of them"]);
    expect(said("", both)).toBe("");
    expect(said('process.env.NODE_ENV = "production";\nglobalThis.document = {};\n', both)).toBe("");
  } finally {
    app.remove();
  }
});
