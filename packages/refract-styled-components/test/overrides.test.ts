// The `overrides` and `instance` props: the class names are the class helper's for the same arguments; in a browser they win and lose as in theme.css; the types.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build as esbuild } from "esbuild";
import { chromium } from "playwright-core";
import { afterAll, describe, expect, it } from "vitest";
import { errors, run } from "./built.js";
import type { R } from "./built.js";
import { appOf, PACKAGE, render } from "./render.js";
import { typecheck } from "./tsc.js";

const THEME: R = {
  format: 2,
  breakpoints: { md: 768 },
  colors: { ink: "#111111", paper: "#eeeeee" },
  layout: { spacing: { md: 16, lg: 24 } },
  components: {
    button: {
      axes: { kind: { $default: "solid", solid: { css: { order: 1 } }, soft: { css: { order: 2 } } } },
      parts: { root: { element: "button", css: { padding: 4, backgroundColor: { ref: "colors.paper" }, zIndex: 1 }, states: { disabled: { css: { backgroundColor: { ref: "colors.ink" }, zIndex: 5 } } } }, icon: { css: { padding: 1 } } },
    },
    rail: { parts: { root: { css: { display: "flex" } }, item: { instance: "button", css: { order: 7, zIndex: 3 } }, itemFilled: { instance: "button", css: { order: 8 } } } },
  },
  utilities: { colors: { include: { properties: ["backgroundColor"] }, states: ["hover"] }, spacing: { include: { properties: ["padding", "paddingInline"] }, at: ["md"] } },
};
const plain = (theme: R): R => Object.fromEntries(Object.entries(theme).filter(([k]) => k !== "utilities"));
const attribute = (html: string, name: string): string[] => [...html.matchAll(new RegExp(` ${name}="([^"]*)"`, "g"))].map((m) => m[1]!);
/** The classes of an element without styled-components' own hash. */
const classes = (html: string): string[][] => attribute(html, "class").map((c) => c.split(" ").filter((x) => /^df-/.test(x) || x === "mine"));

describe("the classes", async () => {
    const list = [{ use: "css" }, { use: "styled-components" }];
    const r = await run(list, THEME);
    const app = appOf(r, list);
    afterAll(() => app.remove());
    const page = (source: string): ReturnType<typeof render> => render(app, source);
    it("the classes are the class helper's, after the part's own", () => {
      expect(errors(r)).toEqual([]);
      const given = ['{ padding: "lg" }', '{ paddingInline: "md", backgroundColor: { base: "ink", hover: "paper" } }', '{ padding: { base: "md", md: "lg" } }', "undefined", "{}"];
      for (const g of given) {
        const out = app.node("helper.mjs", `import button from "${PACKAGE}/components/button";\nprocess.stdout.write(JSON.stringify([button.root({}, ${g}).className, button.icon({}, ${g}).className, button.root().className, button.icon().className]));\n`);
        expect(out.stderr).toBe("");
        const [root, icon, bare, bareIcon] = JSON.parse(out.stdout) as string[];
        const got = classes(page(`h(styled.Button, { overrides: ${g} }, h(styled.ButtonIcon, { overrides: ${g} }))`).html);
        expect(got, g).toEqual([["df-button", ...root!.slice(bare!.length).split(" ").filter(Boolean)], ["df-button-icon", ...icon!.slice(bareIcon!.length).split(" ").filter(Boolean)]]);
        if (g.length > 9) expect(got[0]!.length, g).toBeGreaterThan(1);
      }
    });
    it("an instance part's class is added, beside overrides, an app's class and an extension; neither prop reaches the element", () => {
      const { html, stderr } = page('h("div", null, h(styled.Button, { instance: "rail.itemFilled", overrides: { padding: "lg" }, className: "mine", kind: "soft" }), h(component(styled.Button)`color: red;`, { instance: "rail.item", overrides: { padding: "md" } }), h(styled.Button, { as: "a", instance: "rail.item" }))');
      expect(stderr).toBe("");
      const [first, second, third] = classes(html);
      expect(new Set(first)).toEqual(new Set(["df-button", "mine", "df-p-lg", "df-rail-item-filled"]));
      expect(new Set(second)).toEqual(new Set(["df-button", "df-p-md", "df-rail-item"]));
      expect(third).toEqual(["df-button", "df-rail-item"]);
      expect(html).not.toMatch(/ (?:overrides|instance|kind)=/);
      expect(html).toContain('data-df-button-kind="soft"');
    });
    it("an unknown instance adds nothing and is said in development", () => {
      const { html, stderr } = page('h("div", null, h(styled.Button, { instance: "rail.nope" }), h(styled.Button, { instance: "toString" }), h(styled.ButtonIcon, { instance: "rail.item" }))');
      expect(classes(html)).toEqual([["df-button"], ["df-button"], ["df-button-icon"]]);
      expect(stderr).toContain('[refract] ButtonIcon: unknown instance "rail.item" (known: none)');
      expect(stderr).toContain('[refract] Button: unknown instance "rail.nope" (known: rail.item, rail.itemFilled)');
      expect(stderr).toContain('unknown instance "toString"');
    });
    it("says an unknown instance once, however often it renders", () => {
      const { stderr } = page('h("div", null, ...[1, 2, 3].map((key) => h(styled.Button, { key, instance: "rail.nope" })), h(styled.Button, { instance: "rail.gone" }))');
      expect(stderr.match(/unknown instance "rail\.nope"/g)).toHaveLength(1);
      expect(stderr.match(/unknown instance "rail\.gone"/g)).toHaveLength(1);
    });
    it("sees both props from a wrapper, not from an extension's attrs", () => {
      const preset = '{ overrides: { padding: "lg" }, instance: "rail.item" }';
      expect(classes(page(`h((props) => h(styled.Button, { ...${preset}, ...props }))`).html)[0]).toEqual(expect.arrayContaining(["df-p-lg", "df-rail-item"]));
      expect(classes(page(`h(component(styled.Button).attrs(${preset})\`\`)`).html)).toEqual([["df-button"]]);
    });
    it("leaves out the helper's own classes, also several (atomic)", () => {
      const file = join(app.folder, "components/button.js");
      const source = readFileSync(file, "utf8");
      const atomic = source.replace('className: "df-button"', 'className: "df-button _a1 _b2", anchor: "df-button"');
      expect(atomic).not.toBe(source);
      try {
        writeFileSync(file, atomic);
        const { html } = page('h(styled.Button, { overrides: { padding: "lg" }, instance: "rail.item" })');
        expect(html).not.toMatch(/_a1|_b2/);
        expect(new Set(classes(html)[0])).toEqual(new Set(["df-button", "df-p-lg", "df-rail-item"]));
      } finally {
        writeFileSync(file, source);
      }
    });
  });

it("the browser floor counts a component with instance parts", async () => {
  const theme = { format: 2, components: { ...THEME["components"], button: { css: { color: "hsl(from red h s l / 0.5)" } } } };
  for (const js of [true, false]) {
    const [mine, theirs] = [await run([{ use: "styled-components", js }], theme), await run([{ use: "css" }], theme)];
    expect(errors(mine)).toEqual([]);
    expect(mine.summary.floor.by.chrome).toBe("relative colour");
    expect(mine.summary.floor).toEqual(theirs.summary.floor);
  }
});

it.skipIf(!existsSync(chromium.executablePath()))("in a browser an override and an instance beat the part and lose to its disabled state", async () => {
  const list = [{ use: "styled-components" }];
  const app = appOf(await run(list, THEME), list);
  const browser = await chromium.launch();
  try {
    writeFileSync(
      join(app.root, "entry.js"),
      `import { createElement as h } from "react"; import { createRoot } from "react-dom/client"; import { flushSync } from "react-dom";
import { Button, GlobalStyle } from "${PACKAGE}/styled";
window.run = () => {
  const over = { overrides: { padding: "lg", backgroundColor: "ink" }, instance: "rail.item" };
  flushSync(() => createRoot(document.body).render([h(GlobalStyle, { key: 0 }), h(Button, { key: 1 }), h(Button, { key: 2, ...over }), h(Button, { key: 3, overrides: { backgroundColor: "paper" }, instance: "rail.item", disabled: true })]));
  return [...document.querySelectorAll("button")].map((e) => { const s = getComputedStyle(e); return [s.paddingTop, s.backgroundColor, s.order, s.zIndex].join(" "); });
};`,
    );
    const code = (await esbuild({ entryPoints: [join(app.root, "entry.js")], bundle: true, write: false, format: "iife", define: { "process.env.NODE_ENV": '"production"' } })).outputFiles[0]!.text;
    const page = await browser.newPage();
    await page.setContent("<!doctype html><html><head></head><body></body></html>");
    await page.addScriptTag({ content: code });
    expect(await page.evaluate(() => (window as unknown as { run(): string[] }).run())).toEqual(["4px oklch(0.9491 0 0) 1 1", "24px oklch(0.1776 0 0) 7 3", "4px oklch(0.1776 0 0) 7 5"]);
  } finally {
    await browser.close();
    app.remove();
  }
});

const USE = `import button from "${PACKAGE}/components/button";
import rail from "${PACKAGE}/components/rail";
import { Button, ButtonIcon, Rail } from "${PACKAGE}/styled";
export const helper = button.root({}, { instance: rail.item() });
export const ok = [
  <Button overrides={{ padding: "lg", backgroundColor: { base: "ink", hover: "paper" } }} instance="rail.itemFilled" kind="soft" disabled onClick={(e) => e.currentTarget.form} />,
  <ButtonIcon overrides={{ paddingInline: { md: "lg" } }} />,
];
export const wrong = [
  // @ts-expect-error a value the family lacks
  <Button overrides={{ padding: "xl" }} />,
  // @ts-expect-error a property no family has
  <Button overrides={{ margin: "lg" }} />,
  // @ts-expect-error an instance part the theme lacks
  <Button instance="rail.nope" />,
  // @ts-expect-error no instance part sits on the rail
  <Rail instance="rail.item" />,
  // @ts-expect-error the instance is a prop of its own
  <Button overrides={{ instance: rail.item() }} />,
  // @ts-expect-error only a root takes one
  <ButtonIcon instance="rail.item" />,
];
`;
const NONE = `import { Button } from "${PACKAGE}/styled";
// @ts-expect-error this theme lists no utilities
export const wrong = <Button overrides={{ padding: "lg" }} />;
export const ok = <Button overrides={{}} kind="soft" />;
`;
for (const js of [true, false])
  it(`types (${js ? "declarations" : "sources"})`, async () => {
    const list = [{ use: "styled-components", js }];
    for (const [theme, use] of [[THEME, USE], [plain(THEME), NONE]] as const) {
      const app = appOf(await run(list, theme), list);
      try {
        writeFileSync(join(app.root, "use.tsx"), use);
        for (const options of [{ module: "NodeNext", moduleResolution: "NodeNext" }, { module: "ESNext", moduleResolution: "Bundler" }]) expect(typecheck(app.root, ["use.tsx"], options), options.module).toEqual([]);
      } finally {
        app.remove();
      }
    }
  });
