// The structures as components (`<Col span={6} md={{ span: 4 }}>`, ADR 0005 decision 8): each gives the element the class helper's attributes and class for the same settings, the boxes are those of the CSS
// output in a browser, and the types.
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { css } from "@refractkit/css";
import { golden } from "@theme-registry/theme-fixtures";
import { build as esbuild } from "esbuild";
import { chromium } from "playwright-core";
import { errors, run } from "./built.js";
import type { R } from "./built.js";
import { appOf, PACKAGE, render } from "./render.js";
import type { App } from "./render.js";
import { typecheck } from "./tsc.js";

const BROWSER = existsSync(chromium.executablePath());
const LIST = [{ use: css }, { use: "styled-components" }];
const APP = [{ use: "css" }, { use: "styled-components" }];
const load = async (name: string): Promise<R> => ({ format: 2, ...((await import(pathToFileURL(golden(name, "theme", `${name}.ts`)).href)) as { default: R }).default });

const LAYOUT: R = {
  format: 2,
  breakpoints: { sm: 500, md: 800, lg: 1100 },
  layout: {
    spacing: { base: 4, scale: { md: 4 } },
    columns: { size: 6, gap: 12 },
    stacks: { column: {}, bar: { direction: "row", gap: 8, when: [{ if: { at: { max: "md" } }, direction: "column" }] } },
    grids: { cards: { templateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, when: [{ if: { at: "lg" }, templateColumns: "repeat(3, minmax(0, 1fr))" }] } },
    container: { base: "fixed", inset: 16, narrow: { base: "fluid", maxWidth: 400 } },
  },
};

const THEMES: [name: string, theme: R][] = [["columns, stacks, grids and a container", LAYOUT], ["golden structures", await load("structures")]];

/** `Row`, `Col`, `StackBar`, `GridCards`, `Container`: the component of a manifest's structure. */
const owners = (manifest: R): { component: string; path: string[]; owner: R }[] =>
  Object.entries(manifest["structures"]["layout"] as R).flatMap(([kind, v]: [string, R]) => {
    const up = (s: string): string => s.replace(/(^|-)(\w)/g, (_, _d, c: string) => c.toUpperCase());
    if (typeof v["anchor"] === "string") return [{ component: up(kind), path: [kind], owner: v }];
    return Object.entries(v as R).map(([name, owner]) => ({ component: kind === "columns" ? up(name) : `${up(kind.replace(/s$/, ""))}${up(name)}`, path: [kind, name], owner: owner as R }));
  });

/** Every value of every setting of a structure, at the base and from each breakpoint up, as the component's props and as the helper's. */
function settingsOf(owner: R): { given: R; form: R }[] {
  const out: { given: R; form: R }[] = [{ given: {}, form: {} }];
  for (const [setting, axis] of Object.entries(owner["axes"] as R)) {
    const points = Object.keys(axis["responsive"] ?? {});
    for (const value of axis["values"] as string[]) {
      out.push({ given: { [setting]: value }, form: { [setting]: value } });
      for (const point of points) {
        out.push({ given: { [point]: { [setting]: Number(value) } }, form: { [setting]: { [point]: value } } });
        out.push({ given: { [setting]: axis["values"][0], [point]: { [setting]: value } }, form: { [setting]: { base: axis["values"][0], [point]: value } } });
        // the helper's own form in the setting's prop, and a breakpoint's prop over it
        out.push({ given: { [setting]: { base: axis["values"][0], [points[0]!]: axis["values"][0] }, [point]: { [setting]: value } }, form: { [setting]: { base: axis["values"][0], [points[0]!]: axis["values"][0], [point]: value } } });
      }
    }
  }
  const all = Object.keys(owner["axes"] as R);
  if (all.length === 2) out.push({ given: { [all[0]!]: 2, md: { [all[0]!]: 3, [all[1]!]: 1 }, lg: { [all[1]!]: 2 } }, form: { [all[0]!]: { base: 2, md: 3 }, [all[1]!]: { md: 1, lg: 2 } } });
  return out;
}

/** The attributes of the one element a server render gave. */
const attributesOf = (html: string): R => ({ tag: /^<(\w+)/.exec(html)![1], ...Object.fromEntries([...html.slice(0, html.indexOf(">")).matchAll(/ ([\w-]+)="([^"]*)"/g)].map((m) => [m[1]!, m[2]!])) });

/** Runs `body`, which fills `out`, over `styled`, `layout` (the class helpers), `h` and `renderToString`. */
function inNode(app: App, body: string): { out: unknown; stderr: string } {
  const r = app.node(
    "s.mjs",
    `import * as styled from "${PACKAGE}/styled";
import layout from "${PACKAGE}/structures/layout";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
let out;
${body}
process.stdout.write(JSON.stringify(out));
`,
  );
  expect(r.status, r.stderr).toBe(0);
  return { out: JSON.parse(r.stdout), stderr: r.stderr };
}

describe.each(THEMES)("%s", async (_name, theme) => {
  const r = await run(LIST, theme);
  const app = appOf(r, APP);
  afterAll(() => app.remove());
  const manifest = JSON.parse(r.files["manifest.json"]) as R;

  it("has a component for each structure, with the helper's attributes and class", () => {
    expect(errors(r)).toEqual([]);
    const all = owners(manifest);
    expect(all.length).toBeGreaterThan(0);
    const cases = all.flatMap((o) => settingsOf(o.owner).map((c) => ({ component: o.component, path: o.path, ...c })));
    const { out, stderr } = inNode(app, `out = ${JSON.stringify(cases)}.map((c) => [renderToString(h(styled[c.component], c.given)), renderToString(h("div", c.path.reduce((a, k) => a[k], layout)(c.form)))]);`);
    expect(stderr).toBe("");
    for (const [i, [got, want]] of (out as [string, string][]).entries()) expect(attributesOf(got), JSON.stringify(cases[i])).toEqual(attributesOf(want));
  });

  it("adds no styles: a page of the components alone has none", () => {
    const names = owners(manifest).map((o) => o.component);
    expect(render(app, `h("div", null, ${names.map((n) => `h(styled.${n}, { key: "${n}" })`).join(", ")})`).css.rules).toEqual([]);
  });
});

describe("a structure's element", async () => {
  const r = await run(LIST, LAYOUT);
  const app = appOf(r, APP);
  afterAll(() => app.remove());

  it("takes `as`, a className, attributes and children; no setting and no breakpoint reaches it", () => {
    const { out, stderr } = inNode(app, `out = renderToString(h(styled.Col, { as: "a", href: "/x", className: "mine", id: "c", span: 2, offset: 1, sm: { span: 3 }, md: {}, lg: { offset: 0 } }, "text"));`);
    expect(stderr).toBe("");
    expect(attributesOf(out as string)).toEqual({ tag: "a", href: "/x", id: "c", class: "df-col mine", "data-df-col-span": "2", "data-df-col-offset": "1", "data-df-col-span-sm": "3", "data-df-col-offset-lg": "0" });
    expect(out).toContain(">text</a>");
  });
  it("warns as the helper does for a value or a setting it has not", () => {
    const { stderr } = inNode(app, `out = renderToString(h(styled.Col, { span: 9, md: { size: 2 } }));`);
    expect(stderr).toContain('"9" is not a value of axis "span"');
    expect(stderr).toContain('unknown prop "size"');
  });
  it("is named", () => {
    expect(inNode(app, `out = [styled.Row, styled.Col, styled.StackBar, styled.GridCards, styled.Container].map((c) => c.displayName);`).out).toEqual(["Row", "Col", "StackBar", "GridCards", "Container"]);
  });
  it("is a module of its own with no directive, which the barrel and the index name", () => {
    const out = r.outputs.styled as R;
    expect(out["styled/structures.js"]).not.toContain("use client");
    expect(out["styled/components.js"]).toContain('export { Row, Col, GridCards, StackColumn, StackBar, Container } from "./structures.js";');
    expect(out["styled/structures.js"]).not.toMatch(/styled-components|_part/);
  });
  it("leaves unused ones out of a bundle", async () => {
    writeFileSync(join(app.root, "one.js"), `export { Row } from "${PACKAGE}/styled";\n`);
    const text = (await esbuild({ entryPoints: [join(app.root, "one.js")], bundle: true, write: false, format: "esm", external: ["styled-components", "react"], define: { "process.env.NODE_ENV": '"production"' } })).outputFiles[0]!.text;
    expect(text).toContain('"Row"');
    for (const other of ["Col", "Container", "StackBar", "GridCards"]) expect(text, other).not.toContain(`"${other}"`);
    expect(text).not.toContain("createGlobalStyle");
  });

  it.skipIf(!BROWSER)("gives in Chromium the boxes of the CSS output's markup, at three widths", async () => {
    const tree = (part: (name: string, path: string, given: string, form: string, children: string) => string): string => {
      const col = (given: string, form: string): string => part("Col", "columns.col", given, form, '"c"');
      return `h("div", { id: "root" },
        ${part("Container", "container", "{}", "{}", `
          ${part("Row", "columns.row", "{}", "{}", [
            col("{ span: 3 }", '{ span: "3" }'),
            col("{ span: 6, md: { span: 2 }, lg: { span: 1, offset: 2 } }", '{ span: { base: "6", md: "2", lg: "1" }, offset: { lg: "2" } }'),
            col("{ span: 2, offset: 1, sm: { offset: 3 }, md: { offset: 0 } }", '{ span: "2", offset: { base: "1", sm: "3", md: "0" } }'),
            col("{ sm: { span: 4 } }", '{ span: { sm: "4" } }'),
          ].join(", "))},
          ${part("StackBar", "stacks.bar", "{}", "{}", 'h("div", { key: 1 }, "one"), h("div", { key: 2 }, "two")')},
          ${part("StackColumn", "stacks.column", "{}", "{}", 'h("div", { key: 1 }, "one"), h("div", { key: 2 }, "two")')},
          ${part("GridCards", "grids.cards", "{}", "{}", '[1, 2, 3, 4].map((n) => h("div", { key: n }, n))')}`)},
        ${part("Container", "container", '{ variant: "narrow" }', '{ variant: "narrow" }', 'h("div", null, "narrow")')})`;
    };
    const styled = render(app, `h("div", null, h(styled.GlobalStyle), ${tree((name, _path, given, _form, children) => `h(styled.${name}, ${given}, ${children})`)})`);
    const sheet = app.node("tags.mjs", `import * as styled from "${PACKAGE}/styled";\nimport * as sc from "styled-components";\nimport { createElement as h } from "react";\nimport { renderToString } from "react-dom/server";\nconst sheet = new sc.ServerStyleSheet();\nrenderToString(sheet.collectStyles(h(styled.GlobalStyle)));\nprocess.stdout.write(sheet.getStyleTags());\n`).stdout;
    const plain = inNode(app, `out = renderToString(${tree((_name, path, _given, form, children) => `h("div", layout.${path}(${form}), ${children})`)});`).out as string;
    const browser = await chromium.launch();
    try {
      const boxes = async (head: string, body: string, width: number): Promise<number[][]> => {
        const page = await browser.newPage({ viewport: { width, height: 800 } });
        await page.setContent(`<!doctype html><html><head><style>body{margin:0}</style>${head}</head><body>${body}</body></html>`);
        const out = await page.evaluate(() => [...document.querySelectorAll("#root, #root div")].map((e) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }));
        await page.close();
        return out;
      };
      const seen: string[] = [];
      for (const width of [400, 900, 1300]) {
        const want = await boxes(`<style>${r.outputs.css["theme.css"] as string}</style>`, plain, width);
        const got = await boxes(sheet, styled.html, width);
        expect(want.length).toBeGreaterThan(14);
        expect(got, `${width}px`).toEqual(want);
        seen.push(JSON.stringify(want));
      }
      expect(new Set(seen).size).toBe(3);
    } finally {
      await browser.close();
    }
  });
});

describe("a breakpoint named like a setting or an attribute", async () => {
  const theme: R = { format: 2, breakpoints: { md: 700, title: 900, offset: 1000, style: 1100, "2xl": 1200 }, layout: { columns: { size: 4 } } };
  const r = await run(LIST, theme);
  const app = appOf(r, APP);
  afterAll(() => app.remove());

  it("a setting's name gets no prop of its own, and the build says so", () => {
    expect(errors(r)).toEqual([]);
    const said = (r.messages as R[]).filter((m) => m["code"] === "styled-components.breakpoint-prop");
    expect(said.map((m) => [m["level"], m["path"]])).toEqual([["note", "breakpoints.offset"], ["note", "breakpoints.style"]]);
    expect(said[0]!["fix"]).toContain("span={{ offset: … }}");
  });
  it("an attribute's name is the breakpoint with an object and the attribute with anything else", () => {
    const { out, stderr } = inNode(app, `out = [{ title: { span: 3 } }, { title: "a tip" }, { md: false, title: undefined }, { md: null }, { md: { span: undefined, className: "x" } }, { span: { base: 1, md: 4 }, md: { span: undefined } }].map((props) => renderToString(h(styled.Col, { span: 1, ...props })));`);
    expect(stderr).toBe("");
    const base = { tag: "div", class: "df-col", "data-df-col-span": "1" };
    expect((out as string[]).map(attributesOf)).toEqual([{ ...base, "data-df-col-span-title": "3" }, { ...base, title: "a tip" }, base, base, base, { ...base, "data-df-col-span-md": "4" }]);
  });
  it("the helper's attribute beats the caller's, and a ref reaches the element", () => {
    const { out } = inNode(app, `out = [renderToString(h(styled.Col, { span: 2, "data-df-col-span": "9" })), styled.Col.render({ span: 2 }, "the ref").props.ref];`);
    expect([attributesOf((out as string[])[0]!)["data-df-col-span"], (out as string[])[1]]).toEqual(["2", "the ref"]);
  });
  it("is written in the setting's prop, and the prop of that name stays what it was", () => {
    const { out, stderr } = inNode(app, `out = [renderToString(h(styled.Col, { span: { base: 1, title: 2, offset: 3 }, title: "a tip", md: { span: 4 }, ...{ "2xl": { offset: 1 } } })), renderToString(h(styled.Col, { span: 2 }))];`);
    expect(stderr).toBe("");
    const [all, plain] = out as [string, string];
    expect(attributesOf(all)).toEqual({ tag: "div", class: "df-col", title: "a tip", "data-df-col-span": "1", "data-df-col-span-title": "2", "data-df-col-span-offset": "3", "data-df-col-span-md": "4", "data-df-col-offset-2xl": "1" });
    expect(attributesOf(plain)).toEqual({ tag: "div", class: "df-col", "data-df-col-span": "2" });
  });
});

describe("names", () => {
  it("a component with a structure component's name is an error", async () => {
    const theme = { ...LAYOUT, components: { grid: { parts: { root: { css: { order: 1 } }, cards: { css: { order: 2 } } } }, scope: { css: { order: 3 } } } };
    const r = await run(LIST, theme);
    expect((r.messages as R[]).filter((m) => m["code"] === "name.clash").map((m) => m["problem"])).toEqual([
      "components.scope and the adapter's own Scope are both Scope in styled/index",
      "components.scope and the adapter's own ScopeProps are both ScopeProps in styled/index",
      "components.grid.parts.cards and layout.grids.cards are both GridCards in styled/index",
      "components.grid.parts.cards and layout.grids.cards are both GridCardsProps in styled/index",
    ]);
  });
  it("a theme with no structures has no module of them", async () => {
    const r = await run(LIST, { format: 2, colors: { ink: "#111111" } });
    expect(Object.keys(r.outputs.styled as R).filter((f) => f.includes("structures"))).toEqual([]);
    expect((r.outputs.styled as R)["styled/components.js"]).not.toContain("structures");
  });
});

describe("types", async () => {
  const LIST2 = [{ use: "styled-components" }, { use: "styled-components", name: "styled-ts", js: false }];
  const theme: R = { ...LAYOUT, breakpoints: { ...LAYOUT["breakpoints"], title: 1400 } };
  const app = appOf(await run([{ use: css }, ...LIST2], theme), [{ use: "css" }, ...LIST2]);
  afterAll(() => app.remove());
  const use = (from: string): string => `import { createElement as h, createRef } from "react";
import { Col, Container, GridCards, Row, StackBar } from "${from}";
import type { ColProps } from "${from}";
export const md: ColProps = { span: 6, md: { span: 4 } };
export const ok = [
  <Row />,
  <Col span={6} offset={1} md={{ span: 4 }} lg={{ offset: 2 }} sm={{}} />,
  <Col span="6" md={{ span: "4", offset: "0" }} />,
  <Col span={{ base: 1, title: 2 }} title="a tip" />,
  <Col title={{ span: 1 }} />,
  <Col as="a" href="/x" onClick={(e) => e.currentTarget.href} span={1} />,
  <Row as="section" id="r" className="x" ref={createRef<HTMLElement>()}>text</Row>,
  <Container variant="narrow" />,
  <StackBar as="ul" />,
  <GridCards style={{ order: 1 }} />,
  h(Col, { span: 1 }),
];
export const wrong = [
  // @ts-expect-error a span the theme has not
  <Col span={7} />,
  // @ts-expect-error a span at a breakpoint
  <Col md={{ span: 7 }} />,
  // @ts-expect-error a breakpoint the theme has not
  <Col xl={{ span: 1 }} />,
  // @ts-expect-error a setting the component has not
  <Col md={{ variant: "narrow" }} />,
  // @ts-expect-error a breakpoint's settings are single values
  <Col md={{ span: { base: 2 } }} />,
  // @ts-expect-error a variant the theme has not
  <Container variant="wide" />,
  // @ts-expect-error a row has no span
  <Row span={1} />,
  // @ts-expect-error a row has no breakpoint props
  <Row md={{}} />,
  // @ts-expect-error a div has no href
  <Col href="/x" />,
];
`;
  for (const [mode, options] of [
    ["NodeNext", { module: "NodeNext", moduleResolution: "NodeNext" }],
    ["Bundler", { module: "ESNext", moduleResolution: "Bundler" }],
  ] as const)
    it(`type-checks, declarations and js: false sources (${mode})`, () => {
      writeFileSync(join(app.root, "use.tsx"), use(`${PACKAGE}/styled`));
      writeFileSync(join(app.root, "use-ts.tsx"), use(`${PACKAGE}/styled-ts/styled`));
      expect(typecheck(app.root, ["use.tsx"], options)).toEqual([]);
      expect(typecheck(app.root, ["use-ts.tsx"], options)).toEqual([]);
    });
});

it("minified, the modules have no comments", async () => {
  const r = await run([{ use: css }, { use: "styled-components", minify: true }, { use: "styled-components", name: "src", js: false, minify: true }], LAYOUT);
  for (const dir of ["styled", "src"]) for (const [path, text] of Object.entries(r.outputs[dir] as R)) if (path.includes("structures") || path.includes("scope")) expect(text as string, path).not.toMatch(/\/\/|\/\*(?!#__PURE__)/);
});
