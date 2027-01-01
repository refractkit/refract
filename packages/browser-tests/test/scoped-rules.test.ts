// A scoped child's rule changes (ADR 0001 decision 9, ADR 0010 decision 8; step 213). Inside the scope every element has the styles of the child built as its own root, and outside it the theme's own: for an island and for a brand-mode child,
// at two widths, in every state and mode the themes use, in both orders of the two files.
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { describe, expect, it } from "vitest";
import { ENGINES, withPage } from "../src/index.ts";
import type { Page } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const parent: R = {
  format: 2,
  breakpoints: { md: 768 },
  modes: { tone: { values: ["a", "b"], default: "a" } },
  colors: { brand: "#101010", paper: "#fefefe" },
  components: {
    mixins: { raised: { css: { boxShadow: "0 0 0 1px rgb(1 1 1)" } } },
    button: {
      element: "button",
      use: ["components.mixins.raised"],
      css: { background: { ref: "colors.brand" }, color: "#000001", padding: 4, paddingLeft: 5, letterSpacing: 1, outline: "none" },
      states: { hover: { css: { background: "#040404" } }, disabled: { css: { background: "#050505", opacity: 0.5 } } },
      axes: { kind: { soft: { css: { background: "#020202" } }, loud: { css: { color: "#000002" } } } },
      when: [{ if: { at: "md" }, css: { paddingLeft: 7 } }, { if: { mode: { tone: "b" } }, css: { letterSpacing: 2 } }],
    },
    rail: { parts: { root: { css: { display: "block", padding: 1 } }, item: { instance: "button", css: { background: "#030303" } } } },
  },
  globals: { elements: { a: { css: { color: "#0a0a0a", textDecoration: "none" }, states: { hover: { css: { color: "#0b0b0b" } } } } } },
};
/** What each child changes, one kind of change at a time and then together. */
const CHILDREN: Record<string, R> = {
  "a base value": { components: { button: { css: { background: "#090909" } } } },
  "a longhand": { components: { button: { css: { paddingLeft: 21 } } } },
  "a shorthand": { components: { button: { css: { padding: 22 } } } },
  "an axis value": { components: { button: { axes: { kind: { soft: { css: { background: "#121212" } } } } } } },
  "a state": { components: { button: { states: { hover: { css: { background: "#141414" } } } } } },
  "an instance part": { components: { rail: { parts: { item: { css: { background: "#131313" } } } } } },
  "a mixin": { components: { mixins: { raised: { css: { boxShadow: "0 0 0 9px rgb(9 9 9)" } } } } },
  "a value that varies by a mode": { components: { button: { css: { letterSpacing: 3 } } } },
  "a global element": { globals: { elements: { a: { css: { color: "#1a1a1a" } } } } },
  "a token and a rule that reads it": { colors: { brand: "#212121" }, components: { rail: { parts: { root: { css: { background: { ref: "colors.brand" } } } } } } },
};
const child = (own: R): R => ({ format: 2, extends: parent, ...own });
const sheetOf = async (raw: R, themes?: R[]): Promise<Record<string, string>> => {
  const r = (await build(raw as never, { prefix: "df", adapters: [{ use: "css" }], ...(themes && { themes: [{ name: "main", theme: raw }, ...themes] }) } as never, { adapters: { css }, ...(themes && { theme: "main" }) } as never)) as R;
  expect(r["messages"].filter((m: R) => m["level"] === "error")).toEqual([]);
  return r["outputs"]["css"];
};
const KINDS = ["", ' data-df-button-kind="soft"', ' data-df-button-kind="loud"'];
const elements = KINDS.map((k, i) => `<button id="b${i}" class="df-button"${k}>x</button><button id="d${i}" class="df-button"${k} disabled>x</button><button id="r${i}" class="df-button df-rail-item"${k}>x</button>`).join("");
const inner = `<div id="rail" class="df-rail">${elements}<a id="a" href="#x">x</a></div>`;
const PROPERTIES = ["letterSpacing", "backgroundColor", "color", "paddingLeft", "paddingRight", "paddingTop", "boxShadow", "opacity", "outlineStyle", "textDecorationLine"];
const html = (sheets: readonly string[], scope: string): string => `<!doctype html><html><head><meta charset="utf-8">${sheets.map((s) => `<style>${s}</style>`).join("")}</head><body><div id="scope"${scope}>${inner}</div></body></html>`;

/** Every element's styles at each width and tone, at rest and with each of three elements hovered. */
async function read(page: Page): Promise<R> {
  const out: R = {};
  const all = (): Promise<R> => page.evaluate((ps) => Object.fromEntries([...document.querySelectorAll("#scope [id]")].map((e) => [e.id, ps.map((p) => getComputedStyle(e)[p as "color"]).join(" | ")])), PROPERTIES);
  for (const width of [500, 900])
    for (const tone of ["a", "b"]) {
      await page.setViewportSize({ width, height: 600 });
      await page.evaluate((t) => document.documentElement.setAttribute("data-df-tone", t), tone);
      await page.mouse.move(490, 590);
      out[`${width} ${tone}`] = await all();
      for (const id of ["b0", "b1", "r0", "a"]) {
        await page.hover(`#${id}`);
        out[`${width} ${tone} hover ${id}`] = (await all())[id];
      }
    }
  return out;
}

describe.each(ENGINES)("a scoped child's rules, %s", (engine) => {
  const cases = [...Object.entries(CHILDREN), ["all of them", structuredClone(merge(...Object.values(CHILDREN)))] as [string, R]];
  it.each(cases)("%s: inside the scope the child as its own root, outside it the theme", async (_what, own) => {
    const [plain, root] = [(await sheetOf(parent))["theme.css"]!, (await sheetOf(child(own)))["theme.css"]!];
    const island = await sheetOf(parent, [{ name: "kid", theme: child(own), route: "island" }]);
    const mode = await sheetOf(parent, [{ name: "kid", theme: child(own), route: "mode" }]);
    expect(island["theme.css"]).toBe(plain);
    const SCOPE = ' data-df-brand="kid"';
    const say = async (sheets: readonly string[], scope: string): Promise<R> => {
      let out: R = {};
      await withPage(engine, html(sheets, scope), async (page) => void (out = await read(page)));
      return out;
    };
    const [want, theme] = await Promise.all([say([root], ""), say([plain], "")]);
    expect(want).not.toEqual(theme);
    const files = [island["theme.css"]!, island["scopes/kid.css"]!];
    const [inIsland, reversed, inMode, outIsland, outMode] = await Promise.all([say(files, SCOPE), say([...files].reverse(), SCOPE), say([mode["theme.css"]!], SCOPE), say(files, ""), say([mode["theme.css"]!], "")]);
    expect(inIsland).toEqual(want);
    expect(reversed).toEqual(want);
    expect(inMode).toEqual(want);
    expect(outIsland).toEqual(theme);
    expect(outMode).toEqual(theme);
  });
  // one attribute names both kinds of brand, so an island can sit in a page that has one, and one island in another
  it("an island inside a brand, and inside the island it extends, is the child as its own root", async () => {
    const acme = child({ components: { button: { css: { background: "#0c0c0c", letterSpacing: 8, textDecoration: "underline" } }, rail: { parts: { item: { css: { background: "#0d0d0d" } } } } } });
    const outer = child({ components: { button: { css: { background: "#090909", paddingLeft: 21 }, axes: { kind: { soft: { css: { background: "#121212" } } } } } } });
    // back to the theme's own background, and a padding of its own
    const innerRaw = { format: 2, extends: outer, components: { button: { css: { background: "#101010", paddingLeft: 23 } } } };
    const made = await sheetOf(parent, [{ name: "acme", theme: acme, route: "mode" }, { name: "outer", theme: outer, route: "island" }, { name: "inner", theme: innerRaw, route: "island" }]);
    const files = [made["theme.css"]!, made["scopes/inner.css"]!, made["scopes/outer.css"]!];
    const nested = (around: string): string => html(files, ' data-df-brand="inner"').replace("<body>", `<body><section data-df-brand="${around}">`);
    const say = async (page_: string): Promise<R> => {
      let out: R = {};
      await withPage(engine, page_, async (page) => void (out = await read(page)));
      return out;
    };
    const root = (await sheetOf(innerRaw))["theme.css"]!;
    const [want, inOuter, inAcme, outerWant, outerInAcme] = await Promise.all([
      say(html([root], "")),
      say(nested("outer")),
      say(nested("acme")),
      say(html([(await sheetOf(outer))["theme.css"]!], "")),
      say(html(files, ' data-df-brand="outer"').replace("<body>", '<body><section data-df-brand="acme">')),
    ]);
    expect(inOuter).toEqual(want);
    expect(inAcme).toEqual(want);
    expect(outerInAcme).toEqual(outerWant);
  });
});

// ---- what a brand removes, and what reaches a part through variables and mixins: by the page, each case its own small theme
const box = (own: R): R => ({ format: 2, breakpoints: { md: 768 }, modes: { tone: { values: ["a", "b"], default: "a" } }, components: { button: { element: "button", axes: { kind: { soft: {}, loud: {} } } }, rail: { parts: { root: {}, item: { instance: "button" } } } }, ...own });
const button = (own: R, item: R = {}, mixins?: R): R => box({ components: { ...(mixins && { mixins }), button: { element: "button", ...own }, rail: { parts: { root: {}, item: { instance: "button", ...item } } } } });
const hover = (v: unknown): R => ({ hover: { css: { background: v } } });
const kinds = (soft: R, loud: R = {}): R => ({ kind: { soft, loud } });
const MORE: Record<string, { parent: R; own: R; routes?: string[]; item?: string }> = {
  "a removed state value, over an instance part's own": { parent: button({ css: { background: "#000001" }, states: hover("#000003"), axes: kinds({ css: { background: "#000002" } }) }, { css: { background: "#000006" } }), own: { button: { states: hover(null) } }, routes: ["mode"] },
  "a removed axis value": { parent: button({ css: { background: "#000001" }, axes: kinds({ css: { background: "#000002" } }) }, { css: { background: "#000006" } }), own: { button: { axes: kinds({ css: { background: null } }) } }, routes: ["mode"] },
  "a removed state of an axis value, over the plain state": { parent: button({ css: { background: "#000001" }, states: hover("#000003"), axes: kinds({ states: hover("#000004") }) }), own: { button: { axes: kinds({ states: hover(null) }) } }, routes: ["mode"] },
  "a removed state value of an instance part, over the component's": { parent: button({ css: { background: "#000001" }, states: hover("#000003") }, { css: { background: "#000006" }, states: hover("#000007") }), own: { rail: { parts: { item: { states: hover(null) } } } }, routes: ["mode"] },
  "every value a part has, removed": { parent: button({ css: { background: "#000001" } }, { css: { background: "#000006" } }), own: { button: { css: { background: null } }, rail: { parts: { item: { css: { background: null } } } } }, routes: ["mode"] },
  "a removed state value of a component that is an instance": { parent: box({ components: { button: { element: "button", css: { background: "#000001" }, states: hover("#000003"), axes: kinds({}) }, rail: { instance: "button", css: { background: "#000006" }, states: hover("#000007") } } }), own: { rail: { states: hover(null) } }, routes: ["mode"], item: "df-rail" },
  "a removed base value": { parent: button({ css: { background: "#000001" }, axes: kinds({ css: { background: "#000002" } }) }), own: { button: { css: { background: null } } }, routes: ["mode"] },
  "a component variable": { parent: button({ vars: { pad: "4px" }, css: { paddingLeft: { local: "pad" } }, axes: kinds({ vars: { pad: "6px" } }), when: [{ if: { at: "md" }, vars: { pad: "8px" } }] }), own: { button: { vars: { pad: "14px" }, axes: kinds({ vars: { pad: "16px" } }) } } },
  "a mixin inside a mixin, with a state": {
    parent: button({ use: ["components.mixins.outer"], css: { color: "#000001" } }, { css: { background: "#000006" } }, { inner: { css: { background: "#000002", paddingLeft: 3 }, states: hover("#000003") }, outer: { use: ["components.mixins.inner"], css: { paddingRight: 5 } } }),
    own: { mixins: { inner: { css: { background: "#000012", paddingLeft: 13 }, states: hover("#000013") } } },
  },
};
/** The page's colours on a scope element. */
it.each(ENGINES)("themeSurface: a brand of the page changes it, and an island beside it keeps the theme's, its dark side too, %s", async (engine) => {
  const theme = { format: 2, colors: { ink: ["#111111", "#eeeeee"], paper: ["#fefefe", "#010101"], brand: "#123456" }, globals: { themeSurface: { color: { ref: "colors.ink" }, background: { ref: "colors.paper" } } }, components: { box: { css: { borderTopColor: { ref: "colors.brand" } } } } };
  const made = await sheetOf(theme, [{ name: "page", theme: { format: 2, extends: theme, globals: { themeSurface: { color: "#313131" } } }, route: "mode" }, { name: "isle", theme: { format: 2, extends: theme, colors: { brand: "#654321" } }, route: "island" }]);
  const out: R = {};
  await withPage(engine, `<!doctype html><style>${made["theme.css"]}</style><style>${made["scopes/isle.css"]}</style><section data-df-brand="page" id="p"><div data-df-brand="isle" id="i"></div></section>`, async (page) => {
    for (const mode of ["light", "dark"]) out[mode] = await page.evaluate((m) => { document.documentElement.setAttribute("data-df-theme", m); const [page, isle, theme] = [document.getElementById("p")!, document.getElementById("i")!, document.documentElement].map((e) => getComputedStyle(e).color); return { page, isle: isle === theme, theme }; }, mode);
  });
  expect([out["light"], out["dark"]]).toMatchObject([{ page: "rgb(49, 49, 49)", isle: true }, { page: "rgb(49, 49, 49)", isle: true }]);
  expect(out["light"].theme).not.toBe(out["dark"].theme);
});
/** The element a scope's attribute is on may be a part: it keeps its own colours, where a plain element shows the scope's page colours. */
it.each(ENGINES.flatMap((e) => ["island", "mode"].map((r) => [e, r] as const)))("themeSurface: a part that carries the scope's attribute keeps its own background, %s, %s", async (engine, route) => {
  const theme = { format: 2, colors: { ink: "#111111", paper: "#fefefe", brand: "#123456" }, globals: { themeSurface: { color: { ref: "colors.ink" }, background: { ref: "colors.paper" } } }, components: { button: { element: "button", css: { background: { ref: "colors.brand" }, color: "#ffffff" } } } };
  const made = await sheetOf(theme, [{ name: "acme", theme: { format: 2, extends: theme, colors: { brand: "#654321", paper: "#fff0f0" } }, route }]);
  const sheets = [made["theme.css"], made["scopes/acme.css"] ?? ""];
  await withPage(engine, `<!doctype html>${sheets.map((x) => `<style>${x}</style>`).join("")}<button class="df-button" data-df-brand="acme" id="on">x</button><div data-df-brand="acme" id="plain"><button class="df-button" id="in">x</button></div>`, async (page) => {
    const [on, inside, plain] = await page.evaluate(() => ["on", "in", "plain"].map((id) => { const c = getComputedStyle(document.getElementById(id)!); return `${c.color} ${c.backgroundColor}`; }));
    expect(on).toBe(inside);
    expect(plain).not.toBe(inside);
  });
});
describe.each(ENGINES)("what a scoped child removes or changes through a name, %s", (engine) => {
  it.each(Object.entries(MORE))("%s", async (_what, { parent: theme, own, routes = ["island", "mode"], item = "df-rail-item" }) => {
    const kid = { format: 2, extends: theme, components: own };
    const say = async (sheets: readonly string[], scope: string): Promise<R> => {
      let out: R = {};
      await withPage(engine, html(sheets, scope).replaceAll("df-rail-item", item), async (page) => void (out = await read(page)));
      return out;
    };
    const [want, plain] = await Promise.all([say([(await sheetOf(kid))["theme.css"]!], ""), say([(await sheetOf(theme))["theme.css"]!], "")]);
    expect(want).not.toEqual(plain);
    // a second brand of the other kind beside it changes nothing here
    const other = { name: "other", theme: { format: 2, extends: theme, components: { button: { css: { opacity: 0.25 } } } }, route: "mode" };
    for (const route of routes) {
      const made = await sheetOf(theme, [{ name: "kid", theme: kid, route }, other]);
      const files = Object.entries(made).filter(([f]) => f === "theme.css" || f === "scopes/kid.css").map(([, text]) => text);
      const [inside, outside] = await Promise.all([say(files, ' data-df-brand="kid"'), say(files, "")]);
      expect(inside, route).toEqual(want);
      expect(outside, route).toEqual(plain);
    }
  });
});

function merge(...all: R[]): R {
  const out: R = {};
  for (const o of all) for (const [k, v] of Object.entries(o)) out[k] = v !== null && typeof v === "object" && !Array.isArray(v) ? merge(out[k] ?? {}, v) : v;
  return out;
}
