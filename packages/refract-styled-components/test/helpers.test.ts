// `styled/helpers` in an app's own styled component: each helper prints what SCSS's mixin prints for the same arguments, and interpolations work as in `css` with the at-rule written by hand.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { build as esbuild } from "esbuild";
import { chromium } from "playwright-core";
import { compileString } from "sass";
import { describe, expect, it } from "vitest";
import { fixtures } from "@refractkit/conformance";
import { css } from "@refractkit/css";
import { byLayer, sheetOf } from "@theme-registry/theme-fixtures/rules-of";
import { errors, run } from "./built.js";
import type { R } from "./built.js";
import { appOf, PACKAGE, render } from "./render.js";
import type { App } from "./render.js";
import { linesOf, MORE } from "./sheets.js";
import { typecheck } from "./tsc.js";

const COPIES = ["styled-components", "styled-components-floor"];
const BROWSER = existsSync(chromium.executablePath());

/** Names of every kind, a breakpoint and a size at 0, two containers of which one is camel-cased. */
const ODD: R = {
  format: 2,
  breakpoints: { up: 0, md: "768px", "2xl": 1536, valueOf: 1800 },
  containers: { "side-bar": { sizes: { none: 0, "2xl": "440px", toString: "600px" } }, card: { type: "size", sizes: { sm: "280px" } } },
  components: { tip: { css: { color: "red" } } },
};
const REM: R = { ...ODD, queryUnit: "rem" };
const THEMES: { name: string; theme: unknown; themes?: unknown }[] = [{ name: "every condition", theme: MORE }, { name: "odd names", theme: ODD }, { name: "rem", theme: REM }, { name: "rem, another root size", theme: { ...REM, rootSize: 10, breakpoints: { sm: "40rem", md: 768 }, containers: { card: { sizes: { sm: "20rem", md: 480 } } } } }, ...(await fixtures())];

const quoted = (s: string): string => JSON.stringify(s);
interface Call {
  /** The expression over `styled`, and the Sass that says the same. */
  js: string;
  sass: string;
  /** The query `.query` must be, when the manifest has it. */
  query?: string;
}
function callsOf(manifest: R): Call[] {
  const out: Call[] = [];
  const bps = Object.entries(manifest["breakpoints"] as R).sort(([, a], [, b]) => (a as R)["px"] - (b as R)["px"]) as [string, R][];
  const block = (include: string): string => `@include df.${include} { color: red; }`;
  bps.forEach(([name, b], i) => {
    for (const edge of ["up", "down", "only"]) out.push({ js: `styled.media.${edge}(${quoted(name)})`, sass: block(`media-${edge}(${quoted(name)})`), ...(edge === "up" && { query: b["query"] as string }) });
    for (const [to, t] of bps.slice(i + 1)) if ((t as R)["px"] > b["px"]) out.push({ js: `styled.media.between(${quoted(name)}, ${quoted(to)})`, sass: block(`media-between(${quoted(name)}, ${quoted(to)})`) });
  });
  for (const [name, c] of Object.entries((manifest["containers"] ?? {}) as R)) {
    const key = name.replace(/-(\w)/g, (_, x: string) => x.toUpperCase());
    for (const size of Object.keys((c as R)["sizes"] as R)) for (const edge of ["up", "down"]) out.push({ js: `styled.container[${quoted(key)}].${edge}(${quoted(size)})`, sass: block(`container-${edge}(${quoted(name)}, ${quoted(size)})`) });
  }
  return out;
}

const sassSheet = (r: R, text: string): { want: (i: number) => string[]; wrappers: (i: number) => string[] } => {
  const dir = mkdtempSync(join(tmpdir(), "refract-helpers-"));
  try {
    for (const [p, t] of Object.entries(r["outputs"].scss as Record<string, string>)) {
      mkdirSync(dirname(join(dir, p)), { recursive: true });
      writeFileSync(join(dir, p), t);
    }
    const sheet = sheetOf(compileString(`@use "scss/api" as df;\n${text}`, { loadPaths: [dir], quietDeps: true }).css);
    const all = linesOf({ ...sheet, rules: byLayer(sheet.rules) });
    const of = (i: number): typeof all => all.filter((x) => x.item === `.f${i}`);
    return {
      want: (i) => of(i).map((x) => x.line("&")),
      wrappers: (i) => sheet.rules.filter((x) => x.selector === `.f${i}`).flatMap((x) => x.wrappers),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

/** Each source in a styled component of its own, as lines on `&`. */
function linesPer(app: App, sources: readonly string[]): string[][] {
  const { css: sheet, html } = render(app, `h("div", null, ${sources.map((s, i) => `h(component.div\`\${${s}}\`, { key: ${i}, id: "f${i}" })`).join(", ")})`);
  const lines = linesOf({ ...sheet, rules: byLayer(sheet.rules) });
  return sources.map((_, i) => {
    const hash = new RegExp(`id="f${i}" class="[\\w-]+ ([\\w-]+)"|class="[\\w-]+ ([\\w-]+)" id="f${i}"`).exec(html);
    const cls = `.${hash?.[1] ?? hash?.[2] ?? "none"}`;
    return lines.filter((x) => x.item === cls).map((x) => x.line("&"));
  });
}

describe("each helper prints the rule of SCSS's mixin with the same arguments", () => {
  for (const f of THEMES)
    it(f.name, async () => {
      const r = await run([{ use: css }, { use: "scss" }, { use: "styled-components" }], f.theme as R, f.themes === undefined ? {} : { themes: f.themes });
      expect(errors(r)).toEqual([]);
      const manifest = JSON.parse(r["files"]["manifest.json"]) as R;
      const calls = callsOf(manifest);
      const containers = Object.entries((manifest["containers"] ?? {}) as R);
      const app = appOf(r, [{ use: "css" }, { use: "scss" }, { use: "styled-components" }]);
      try {
        const probe = app.node(
          "queries.mjs",
          `import * as styled from "${PACKAGE}/styled/helpers";\nprocess.stdout.write(JSON.stringify({ queries: [${calls.map((c) => `${c.js}.query`).join(",")}], widths: styled.media.widths, containers: Object.entries(styled.container).map(([k, c]) => [k, c.anchor]), establish: Object.values(styled.container).map((c) => c.establish) }));\n`,
        );
        expect(probe.stderr).toBe("");
        const got = JSON.parse(probe.stdout) as R;
        expect(got["widths"]).toEqual(Object.fromEntries(Object.entries((manifest["breakpoints"] ?? {}) as R).map(([n, b]) => [n, (b as R)["px"]])));
        expect(got["containers"].map((x: string[]) => x[1])).toEqual(containers.map(([, c]) => (c as R)["anchor"]));
        if (calls.length === 0 && containers.length === 0) return;
        const sass = sassSheet(r, [...calls.map((c, i) => `.f${i} { ${c.sass} }`), ...containers.map(([n], i) => `.f${calls.length + i} { @include df.establish(${quoted(n)}); }`)].join("\n"));
        const lines = linesPer(app, [...calls.map((c) => `${c.js}\`color: red;\``), ...got["containers"].map(([k]: string[]) => `styled.container[${quoted(k!)}].establish`)]);
        lines.forEach((l, i) => {
          expect(sass.want(i).length, calls[i]?.js).toBeGreaterThan(0);
          expect(l, calls[i]?.js ?? "establish").toEqual(sass.want(i));
        });
        calls.forEach((c, i) => {
          if (c.query !== undefined) expect(got["queries"][i], c.js).toBe(c.query);
          const [at] = sass.wrappers(i);
          if (at !== undefined) expect(got["queries"][i], c.js).toBe(at.replace(/^@(media|container) /, ""));
          else expect(got["queries"][i], c.js).toMatch(/^([\w-]+ )?\(width >= 0(px|rem)\)$/);
        });
      } finally {
        app.remove();
      }
    });
});

// ---- interpolations, against `css` with the at-rule written by hand

/** A case: its source over `H` (`up`, `down`, `card`), rendered once with the helpers and once with `css`. */
const CASES: Record<string, string> = {
  plain: 'H.up`color: red;`',
  noSemicolon: "css`${H.up`color: red`} margin: 0;`",
  everywhereNoSemicolon: "css`${H.zero`color: red`} margin: 0;`",
  lineComment: "css`${H.zero`color: red; // why`} margin: 0;`",
  wrappedComment: "css`${H.up`color: red // why`} margin: 0;`",
  fnProp: "H.up`width: ${(p) => p.w}px;`",
  nestedCss: "H.up`${big}`",
  fnReturningCss: "H.up`${(p) => p.w && css`height: ${p.w}px;`}`",
  helperInHelper: "H.up`${H.card`color: ${(p) => p.c};`}`",
  helperInCss: "css`margin: 0; ${H.up`color: red;`} padding: 0;`",
  helperFromFn: "(p) => H.up`gap: ${p.w}px;`",
  falsy: 'H.up`z-index: ${0}; ${false}${null}${undefined}${""} color: red;`',
  keyframes: "H.up`animation: ${fade} 1s;`",
  objectStyle: 'H.up`${{ color: "red", paddingTop: 3 }}`',
  selector: "H.up`${Other}:hover & { color: blue; }`",
  arrayVal: 'H.down`${["color: red;", ["margin: 0;"]]}`',
  establishThenMore: "css`${H.establish} margin: 0;`",
  nestedSelector: "H.down`&:hover { color: ${(p) => p.c}; }`",
};
/** The page's module: the two sets of helpers and each case under both. */
const shared = `const { css, keyframes, createGlobalStyle } = sc;
const styled = sc.styled;
const fade = keyframes\`from { opacity: 0 } to { opacity: 1 }\`;
const Other = styled.i\`color: red;\`;
const big = css\`border: \${(p) => p.w}px solid;\`;
const HELPERS = { up: media.up("md"), down: media.down("md"), zero: media.up("zero"), card: container.card.up("sm"), establish: container.card.establish };
const by = (before, after) => (s, ...v) => css\`\${before}\${css(s, ...v)}\${after}\`;
const HAND = { up: by("@media (width >= 768px) {", "\\n;}"), down: by("@media (width < 768px) {", "\\n;}"), zero: by("", "\\n;"), card: by("@container df-card (width >= 280px) {", "\\n;}"), establish: "container: df-card / inline-size;" };
const cases = (H) => ({ ${Object.entries(CASES).map(([n, s]) => `${n}: ${s}`).join(",\n")} });
const theirs = cases(HELPERS);
const mine = cases(HAND);
`;
const FLOW: R = { format: 2, breakpoints: { zero: 0, md: 768 }, containers: { card: { sizes: { sm: "280px" } } }, components: { tip: { css: { color: "red" } } } };

describe.each(COPIES)("interpolations work as in css, on %s", async (copy) => {
  const r = await run([{ use: "styled-components" }], FLOW);

  it("server, in a component and in a global style", () => {
    expect(errors(r)).toEqual([]);
    const app = appOf(r, [{ use: "styled-components" }], copy);
    try {
      const out = app.node(
        "equiv.mjs",
        `import * as all from "styled-components";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { media, container } from "${PACKAGE}/styled/helpers";
const sc = all.default.css ? all.default : all;
${shared}
const render = (styles, global) => {
  const sheet = new sc.ServerStyleSheet();
  const C = global ? createGlobalStyle\`:root { \${styles} }\` : styled.div.withConfig({ componentId: "probe" })\`\${styles}\`;
  const html = renderToString(sheet.collectStyles(h("div", null, h(C, { w: 7, c: "green" }), h(Other))));
  const tags = sheet.getStyleTags().replace(/<\\/?style[^>]*>/g, "");
  sheet.seal();
  const own = /class="probe ([\\w-]+)"/.exec(html)?.[1];
  return own === undefined ? tags : tags.split("." + own).join(".H");
};
const result = [];
for (const global of [false, true]) for (const name of Object.keys(theirs)) result.push([name, global, render(theirs[name], global), render(mine[name], global)]);
process.stdout.write(JSON.stringify(result));
`,
      );
      expect(out.stderr).toBe("");
      const result = JSON.parse(out.stdout) as [string, boolean, string, string][];
      expect(result.length).toBe(Object.keys(CASES).length * 2);
      for (const [name, global, got, want] of result) {
        const rules = (text: string): unknown => sheetOf(text).rules.filter((x) => !x.selector.startsWith("data-styled"));
        expect(rules(got), `${name} ${global}`).toEqual(rules(want));
        expect(got, `${name} ${global}`).not.toContain("undefined");
        expect((rules(got) as unknown[]).length, `${name} ${global}`).toBeGreaterThan(1);
      }
      // what came after a block with no `;` is still there
      for (const [name, , got] of result) if (/Semicolon|Comment/.test(name)) expect(got.replace(/\s/g, ""), name).toContain("margin:0");
    } finally {
      app.remove();
    }
  });

  it.skipIf(!BROWSER)("in Chromium", async () => {
    const app = appOf(r, [{ use: "styled-components" }], copy);
    const browser = await chromium.launch();
    try {
      writeFileSync(
        join(app.root, "entry.js"),
        `import * as sc from "styled-components";
import { createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { media, container } from "${PACKAGE}/styled/helpers";
${shared}
const read = (styles) => {
  const target = document.body.appendChild(document.createElement("div"));
  const mount = document.body.appendChild(document.createElement("div"));
  const C = styled.div.withConfig({ componentId: "probe" })\`\${styles}\`;
  const root = createRoot(mount);
  flushSync(() => root.render(h(sc.StyleSheetManager, { target }, h(C, { w: 7, c: "green" }), h(Other))));
  const own = mount.firstChild.className.split(" ")[1];
  const text = [...target.querySelectorAll("style")].flatMap((s) => [...s.sheet.cssRules].map((x) => x.cssText)).join("\\n");
  root.unmount();
  target.remove();
  mount.remove();
  return text.split("." + own).join(".H");
};
window.result = Object.keys(theirs).map((name) => [name, read(theirs[name]), read(mine[name])]);
`,
      );
      const script = (await esbuild({ entryPoints: [join(app.root, "entry.js")], bundle: true, write: false, format: "iife", define: { "process.env.NODE_ENV": '"production"' } })).outputFiles[0]!.text;
      const page = await browser.newPage();
      const failed: string[] = [];
      page.on("pageerror", (e) => failed.push(e.message));
      await page.setContent("<!doctype html><body></body>");
      await page.addScriptTag({ content: script });
      expect(failed).toEqual([]);
      const result = (await page.evaluate("window.result")) as [string, string, string][];
      expect(result.length).toBe(Object.keys(CASES).length);
      for (const [name, got, want] of result) {
        expect(got, name).toBe(want);
        expect(got.length, name).toBeGreaterThan(0);
        expect(got, name).not.toContain("undefined");
      }
    } finally {
      await browser.close();
      app.remove();
    }
  });
});

// ---- unknown names

it("an unknown name says which there are, in development only, and prints nothing in production", async () => {
  const r = await run([{ use: "styled-components" }], ODD);
  const bare = await run([{ use: "styled-components" }], { format: 2, components: { tip: { css: { color: "red" } } } });
  const app = appOf(r, [{ use: "styled-components" }]);
  const none = appOf(bare, [{ use: "styled-components" }]);
  const say = (to: App, expression: string, env: string): string => {
    const out = to.node("say.mjs", `process.env.NODE_ENV = "${env}";\nconst { media, container } = await import("${PACKAGE}/styled/helpers");\ntry { const x = ${expression}; process.stdout.write(JSON.stringify(x) ?? ""); } catch (e) { process.stdout.write(e.message); }\n`);
    expect(out.stderr).toBe("");
    return out.stdout;
  };
  try {
    const known = '"up", "md", "2xl", "valueOf"';
    const rows: [string, string][] = [
      ['media.up("lg")', `media.up(): unknown breakpoint "lg": this theme has ${known}`],
      ['media.down("constructor")', `media.down(): unknown breakpoint "constructor": this theme has ${known}`],
      ['media.only("__proto__")', `media.only(): unknown breakpoint "__proto__": this theme has ${known}`],
      ['media.between("md", "lg")', `media.between(): unknown breakpoint "lg": this theme has ${known}`],
      ['media.between("2xl", "md")', 'media.between(): "2xl" (1536px) is not below "md" (768px); write the lower breakpoint first'],
      ['media.between("md", "md")', 'media.between(): "md" (768px) is not below "md" (768px); write the lower breakpoint first'],
      ['container.card.up("md")', 'container.card.up(): unknown size "md": "card" has "sm"'],
      ['container.sideBar.down("sm")', 'container.sideBar.down(): unknown size "sm": "sideBar" has "none", "2xl", "toString"'],
      ['container.nope.up("sm")', 'container.nope.up(): unknown container "nope": this theme has "sideBar", "card"'],
      ['container.nope.down("sm")', 'container.nope.down(): unknown container "nope": this theme has "sideBar", "card"'],
      ["container.other.establish", 'container.other.establish: unknown container "other": this theme has "sideBar", "card"'],
      ["container.nope.anchor", 'container.nope.anchor: unknown container "nope": this theme has "sideBar", "card"'],
      ['container.card.up("toString")', 'container.card.up(): unknown size "toString": "card" has "sm"'],
      ["media.up()", `media.up(): unknown breakpoint "undefined": this theme has ${known}`],
      ['media.between("md")', `media.between(): unknown breakpoint "undefined": this theme has ${known}`],
    ];
    expect(say(app, 'media.up("up")({ color: "red" })', "development")).toBe('the helper for (width >= 0px) takes its block in backticks: ${media.up("md")`color: red;`}');
    expect(say(app, 'media.up("2xl", "md").query', "development")).toBe('"(width >= 1536px)"');
    for (const [expression, message] of rows) {
      expect(say(app, expression, "development"), expression).toBe(message);
      const quiet = say(app, /establish|anchor/.test(expression) ? expression : `[${expression}\`color: red;\`, ${expression}.query]`, "production");
      expect(quiet, expression).toBe(/establish|anchor/.test(expression) ? '""' : '[[],"not all"]');
    }
    // an object is still an object
    expect(say(app, "[String(container), Object.keys(container)]", "development")).toBe('["[object Object]",["sideBar","card"]]');
    expect(say(none, "[container, Object.keys(media.widths)]", "development")).toBe("[{},[]]");
    expect(say(none, 'media.up("md")', "development")).toBe('media.up(): unknown breakpoint "md": this theme has none here');
  } finally {
    app.remove();
    none.remove();
  }
});

// ---- what a bundle ships, and the types

it("an app that reads only media.widths ships no styled-components and at most 0.6 KB", async () => {
  // five breakpoints: a theme of the usual size
  const r = await run([{ use: "styled-components" }], { format: 2, breakpoints: { sm: 640, md: 768, lg: 1024, xl: 1280, "2xl": 1536 }, containers: { card: { sizes: { sm: "280px" } } }, components: { tip: { css: { color: "red" } } } });
  const app = appOf(r, [{ use: "styled-components" }]);
  try {
    for (const from of [`${PACKAGE}/styled/helpers`, `${PACKAGE}/styled`]) {
      const out = await esbuild({ stdin: { contents: `import { media } from "${from}";\nglobalThis.x = media.widths;`, resolveDir: app.root }, bundle: true, minify: true, write: false, format: "esm", metafile: true, define: { "process.env.NODE_ENV": '"production"' } });
      const shipped = Object.values(out.metafile.outputs).flatMap((o) => Object.entries(o.inputs)).filter(([p, i]) => p !== "<stdin>" && i.bytesInOutput > 0).map(([p]) => p);
      expect(shipped.filter((p) => !p.endsWith("styled/helpers.js")), from).toEqual([]);
      expect(out.outputFiles[0]!.contents.byteLength, from).toBeLessThanOrEqual(600);
    }
  } finally {
    app.remove();
  }
});

it("minified has no comment, and no module names styled-components but for its types", async () => {
  for (const js of [true, false]) {
    const r = await run([{ use: "styled-components", minify: true, js }], ODD);
    const files = Object.entries(r["outputs"].styled as Record<string, string>).filter(([p]) => p.startsWith("styled/helpers"));
    expect(files.length).toBe(js ? 2 : 1);
    for (const [path, text] of files) {
      expect(text, path).not.toMatch(/\/\*(?!#__PURE__)|(^|\s)\/\//);
      expect(text, path).not.toContain('"use client"');
      expect([...text.matchAll(/^import (?!type )[^\n]*styled-components/gm)], path).toEqual([]);
    }
  }
});

const APP = (from: string): string => `import { styled, css, createGlobalStyle, keyframes } from "styled-components";
import { container, media } from "${from}";
import "${from.replace(/\/styled.*$/, "")}/styled/default-theme";

const fade = keyframes\`from { opacity: 0 }\`;
const Other = styled.i\`color: red;\`;
export const A = styled.a<{ w: number; on?: boolean }>\`
  \${media.up("md")\`color: \${(p) => p.theme.vars.colors.ink};\`}
  \${media.down("md")<{ w: number }>\`width: \${(p) => {
    const w: number = p.w;
    // @ts-expect-error the props are typed, not any
    const s: string = p.w;
    return \`\${w}\${s}\`;
  }}px;\`}
  \${media.only("md")\`\${css\`margin: 0;\`} \${Other}:hover & { color: blue; } \${{ color: "red" }} animation: \${fade} 1s; \${[0, false, null, undefined, "a"]}\`}
  \${media.between("md", "2xl")\`\${media.up("md")\`\${container.sideBar.up("2xl")\`color: red;\`}\`}\`}
  \${(p) => (p.on ? container.card.down("sm")\`color: red;\` : false)}
  \${container.card.establish}
\`;
export const b = css\`\${media.up("md")\`color: red;\`}\`;
export const c = createGlobalStyle\`\${media.up("md")\`body { color: red; }\`}\`;
export const d = styled.div.attrs({ className: container.card.anchor })\`\${[media.up("md")\`color: red;\`]}\`;
export const q: string = media.up("md").query + container.card.up("sm").query + media.widths.md.toFixed();
export const all = <A w={1} />;
export const e = styled.a<{ w: number }>\`\${media.up("md")\`color: \${(p) => {
  // @ts-expect-error a token the theme lacks, in a helper with no props given
  return p.theme.vars.colors.nope;
}};\`}\`;
// @ts-expect-error no such breakpoint
media.up("lg");
// @ts-expect-error no such breakpoint
media.between("md", "lg");
// @ts-expect-error no such width
media.widths.lg;
// @ts-expect-error no such container
container.nope;
// @ts-expect-error no such size
container.card.up("md");
// @ts-expect-error no such size
container.card.down("2xl");
// @ts-expect-error the query is read only
media.up("md").query = "";
`;

it("is typed under NodeNext and Bundler, from declarations and from sources", async () => {
  const theme = { ...ODD, colors: { ink: "#111111" } };
  const r = await run([{ use: "styled-components" }, { use: "styled-components", name: "ts", js: false }], theme);
  expect(errors(r)).toEqual([]);
  const app = appOf(r, [{ use: "styled-components" }, { use: "styled-components", name: "ts" }]);
  const bare = await run([{ use: "styled-components" }], { format: 2 });
  const none = appOf(bare, [{ use: "styled-components" }]);
  try {
    for (const from of [`${PACKAGE}/styled`, `${PACKAGE}/ts/styled`]) {
      writeFileSync(join(app.root, "use.tsx"), APP(from));
      for (const [module, moduleResolution] of [["ESNext", "Bundler"], ["NodeNext", "NodeNext"]])
        expect(typecheck(app.root, ["use.tsx"], { module, moduleResolution }), `${from} ${moduleResolution}`).toEqual([]);
    }
    writeFileSync(join(none.root, "use.ts"), `import { container, media } from "${PACKAGE}/styled";\n// @ts-expect-error no breakpoints here\nmedia.up("md");\n// @ts-expect-error no containers here\ncontainer.card;\n`);
    expect(typecheck(none.root, ["use.ts"], { module: "ESNext", moduleResolution: "Bundler" })).toEqual([]);
  } finally {
    app.remove();
    none.remove();
  }
});

it("the README's example is typed and runs", async () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const [, example] = /## Media and container queries\n[\s\S]*?```tsx\n([\s\S]*?)```/.exec(readme) ?? [];
  expect(example).toBeDefined();
  const r = await run([{ use: "styled-components" }], { format: 2, breakpoints: { md: 768 }, containers: { card: { sizes: { md: "440px" } } }, colors: { ink: "#111111" }, layout: { spacing: { lg: "1.5rem" } }, components: { tip: { css: { color: "red" } } } });
  expect(errors(r)).toEqual([]);
  const app = appOf(r, [{ use: "styled-components" }]);
  try {
    writeFileSync(join(app.root, "card.tsx"), example!.replace(/"\.\/refract\/styled"/g, `"${PACKAGE}/styled"`));
    expect(typecheck(app.root, ["card.tsx"], { module: "ESNext", moduleResolution: "Bundler" })).toEqual([]);
  } finally {
    app.remove();
  }
});

