// `<Scope value>`: a brand or mode for a subtree, the styled form of the `scope()` spread (ADR 0010 decision 8). Equal to spreading it, in a server component too, and typed by the theme.
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { css } from "@refractkit/css";
import { build as esbuild } from "esbuild";
import { chromium } from "playwright-core";
import { errors, run } from "./built.js";
import type { R } from "./built.js";
import { appOf, PACKAGE } from "./render.js";
import { typecheck } from "./tsc.js";

const LIST = [{ use: css }, { use: "styled-components" }, { use: "styled-components", name: "styled-ts", js: false }];
const APP = [{ use: "css" }, { use: "styled-components" }, { use: "styled-components", name: "styled-ts", js: false }];

// an island (`blue`), a brand in the main sheet (`acme`, `sun` with a class of its own) and two modes
const theme = { format: 2, modes: { tone: ["neutral", "danger"] }, colors: { ink: ["#111111", "#eeeeee"] }, brands: { acme: { colors: { ink: "#222222" } }, sun: { colors: { ink: "#333333" } } } };
const blue = { format: 2, extends: theme, colors: { ink: "#000099" } };
const r: R = await run(LIST, theme, { themes: [{ name: "main", theme }, { name: "blue", theme: blue, route: "island" }] }, {}, { theme: "main", brandSelectors: { sun: ".sunny" } });
const app = appOf(r, APP);
afterAll(() => app.remove());

const VALUES: unknown[] = ["blue", "acme", "sun", { brand: "blue" }, { brand: "acme" }, { theme: "dark" }, { tone: "danger" }, { brand: "blue", theme: "dark" }, { brand: "sun", theme: "light", tone: "neutral" }, {}];

const attributesOf = (html: string): R => ({ tag: /^<(\w+)/.exec(html)![1], ...Object.fromEntries([...html.slice(0, html.indexOf(">")).matchAll(/ ([\w-]+)="([^"]*)"/g)].map((m) => [m[1]!, m[2]!])) });
const node = (body: string, flags: readonly string[] = []): unknown => {
  const out = app.node("s.mjs", `import { Scope, scope } from "${PACKAGE}/styled";\nimport { createElement as h } from "react";\nlet out;\n${body}\nprocess.stdout.write(JSON.stringify(out));\n`);
  expect(out.status, `${flags.join()} ${out.stderr}`).toBe(0);
  expect(out.stderr).toBe("");
  return JSON.parse(out.stdout);
};

describe("<Scope>", () => {
  it("is the same as spreading scope()", () => {
    expect(errors(r)).toEqual([]);
    const out = node(`const { renderToString } = await import("react-dom/server");\nout = ${JSON.stringify(VALUES)}.map((v) => [renderToString(h(Scope, { value: v })), renderToString(h("div", scope(v)))]);`) as [string, string][];
    for (const [i, [got, want]] of out.entries()) expect(attributesOf(got), JSON.stringify(VALUES[i])).toEqual(attributesOf(want));
    expect(attributesOf(out[0]![0])).toEqual({ tag: "div", "data-df-brand": "blue" });
    expect(attributesOf(out[2]![0])).toEqual({ tag: "div", "data-df-brand": "sun", class: "sunny" });
    expect(attributesOf(out[7]![0])).toEqual({ tag: "div", "data-df-brand": "blue", "data-df-theme": "dark" });
  });
  it("takes `as`, a className beside the scope's own, attributes and children, and nests", () => {
    const out = node(`const { renderToString } = await import("react-dom/server");\nout = renderToString(h(Scope, { value: "sun", as: "a", href: "/x", className: "mine" }, h(Scope, { value: { theme: "dark" }, id: "in" }, "text")));`);
    expect(out).toMatch(/^<a [^>]*><div [^>]*>text<\/div><\/a>$/);
    expect(attributesOf(out as string)).toEqual({ tag: "a", href: "/x", "data-df-brand": "sun", class: "sunny mine" });
    expect(out).toContain('id="in" data-df-theme="dark"');
  });
  it("renders in a server component: the index loads under react-server, and the module has no directive", () => {
    for (const dir of ["styled", "styled-ts"]) for (const [path, text] of Object.entries(r.outputs[dir] as R)) if (/\/scope\.(js|ts)$/.test(path)) expect(text as string).not.toContain("use client");
    writeFileSync(
      join(app.root, "server.mjs"),
      `import { Scope, scope } from "${PACKAGE}/styled";\nimport * as react from "react";\nif (react.useState !== undefined) throw new Error("not the server build");\nconst el = Scope.render({ value: "blue", className: "x" }, null);\nprocess.stdout.write(JSON.stringify([el.type, el.props, scope("blue")]));\n`,
    );
    writeFileSync(join(app.root, "run.mjs"), `import { spawnSync } from "node:child_process";\nconst r = spawnSync(process.execPath, ["--conditions=react-server", "server.mjs"], { encoding: "utf8" });\nprocess.stdout.write(r.stdout);\nprocess.stderr.write(r.stderr);\n`);
    const out = app.node("again.mjs", `await import("./run.mjs");\n`);
    expect(out.stderr).toBe("");
    const [tag, props, spread] = JSON.parse(out.stdout) as [string, R, R];
    expect(tag).toBe("div");
    expect(props).toEqual({ ...spread, className: "x", ref: null });
  });

  it.skipIf(!existsSync(chromium.executablePath()))("in Chromium the portal helpers read it, and a ref reaches the element", async () => {
    writeFileSync(
      join(app.root, "entry.js"),
      `import { createElement as h, createRef } from "react"; import { createRoot } from "react-dom/client"; import { flushSync } from "react-dom";
import { Scope, portalProps, scope } from "${PACKAGE}/styled";
window.run = () => {
  const ref = createRef();
  flushSync(() => createRoot(document.body).render(h(Scope, { value: { brand: "blue", tone: "danger" }, ref }, h(Scope, { value: { theme: "dark" } }, h("button", null, "open")))));
  return [ref.current === document.body.firstChild, portalProps(document.querySelector("button")), scope({ brand: "blue", theme: "dark", tone: "danger" })];
};`,
    );
    const code = (await esbuild({ entryPoints: [join(app.root, "entry.js")], bundle: true, write: false, format: "iife", define: { "process.env.NODE_ENV": '"production"' } })).outputFiles[0]!.text;
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      await page.setContent("<!doctype html><body></body>");
      await page.addScriptTag({ content: code });
      const [same, portal, want] = await page.evaluate(() => (window as unknown as { run(): [boolean, R, R] }).run());
      expect(same).toBe(true);
      expect(portal).toEqual(want);
    } finally {
      await browser.close();
    }
  });

  const use = (from: string): string => `import { createRef } from "react";
import { Scope } from "${from}";
import type { ScopeProps } from "${from}";
export const props: ScopeProps = { value: "blue" };
export const ok = [
  <Scope value="blue" />,
  <Scope value={{ brand: "acme", theme: "dark", tone: "danger" }} className="x" ref={createRef<HTMLDivElement>()}>text</Scope>,
  <Scope value={{}} as="section" />,
  <Scope value="sun" as="a" href="/x" />,
];
export const wrong = [
  // @ts-expect-error a brand the theme has not
  <Scope value="green" />,
  // @ts-expect-error a mode value the theme has not
  <Scope value={{ theme: "dim" }} />,
  // @ts-expect-error a mode the theme has not
  <Scope value={{ density: "compact" }} />,
  // @ts-expect-error nothing to scope
  <Scope />,
  // @ts-expect-error a div has no href
  <Scope value="blue" href="/x" />,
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
