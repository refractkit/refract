// The theme in a shadow root (ADR 0003 decision 7, step 216): a theme that is its own root on the host (`shadow: "isolated"`, `root: ":host"`) computes what the same theme computes on a page of its own, whatever the page around it
// says; the theme's own sheet for shadow roots (`shadow: "inherit"`) computes what the same markup computes without one. In every outer mode, system colour scheme and width.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { describe, expect, it } from "vitest";
import { ENGINES, withPage } from "../src/index.ts";

// the scss package is read from its build (`pnpm -r build` first), with its own Sass
const fromScss = createRequire(new URL("../../refract-scss/package.json", import.meta.url));
const { scss } = fromScss("./dist/index.cjs") as { scss: typeof css };
const sass = fromScss("sass") as { compile(file: string): { css: string } };

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ref = (path: string): R => ({ ref: path });
const paint = { background: ref("colors.fill"), color: ref("colors.ink"), paddingLeft: ref("layout.spacing.gap"), marginLeft: ref("layout.spacing.both") };
const theme: R = {
  format: 2,
  breakpoints: { md: 768 },
  modes: { tone: { values: ["neutral", "danger"], default: "neutral" }, size: { values: ["small", "big"], default: "small" } },
  colors: { ink: ["#0e1117", "#f4f4f5"], accent: ["#fafafa", "#050505"], fill: { base: "#475569", modes: { tone: { danger: "#dc2626" } } } },
  layout: {
    spacing: {
      gap: { base: 4, at: { md: 6 }, modes: { tone: { danger: { base: 8, at: { md: 9 } } } } },
      both: { base: 1, at: { md: 2 }, modes: { tone: { danger: { base: 3, modes: { size: { big: { base: 7, at: { md: 12 } } } } } }, size: { big: 5 } } },
    },
  },
  globals: { themeSurface: { color: ref("colors.ink"), background: ref("colors.accent") } },
  components: {
    box: { css: paint, when: [{ if: { mode: { theme: "dark" } }, css: { outlineWidth: 3 } }] },
    alert: { sets: { tone: "danger" }, css: paint },
    plain: { css: { display: "block" } },
  },
  utilities: { spacing: { include: { properties: ["paddingRight"] }, modes: ["dark"] } },
};
// the page around the shadow root: another theme, with the same prefix as the isolated one's theme and values that would show
const around: R = { ...theme, colors: { ink: ["#ff00ff", "#00ffff"], accent: ["#ffff00", "#00ff00"], fill: "#0000ff" }, layout: { spacing: { gap: 40, both: 50 } } };

const outputs = async (raw: R, config: R, adapters: R): Promise<R> => {
  const r = (await build(raw as never, { prefix: "df", content: [], ...config } as never, { adapters } as never)) as R;
  expect(r["messages"].filter((m: R) => m["level"] === "error")).toEqual([]);
  return Object.values(r["outputs"] as R)[0] as R;
};
const sheet = async (raw: R, options: R = {}, config: R = {}): Promise<string> => (await outputs(raw, { ...config, adapters: [{ use: "css", ...options }] }, { css }))["theme.css"];
/** The compiled Sass theme, and what a stylesheet of the app's writes with `mode()`. */
const compiled = async (config: R, app: string): Promise<{ theme: string; app: string }> => {
  const files = await outputs(theme, { ...config, adapters: [{ use: "scss" }] }, { scss });
  const dir = mkdtempSync(join(tmpdir(), "refract-shadow-"));
  try {
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), text as string);
    }
    writeFileSync(join(dir, "app.scss"), `@use "scss/api" as df;\n${app}`);
    return { theme: sass.compile(join(dir, "scss/_theme.scss")).css, app: sass.compile(join(dir, "app.scss")).css };
  } finally {
    rmSync(dir, { recursive: true });
  }
};

const attrs = (prefix: string, modes: R): string => Object.entries(modes).map(([m, v]) => ` data-${prefix}-${m}="${v}"`).join("");
const MODES: R[] = [{}, { theme: "dark" }, { theme: "light" }, { tone: "danger" }, { size: "big" }, { tone: "danger", size: "big", theme: "dark" }];
const PARTS = ["df-box", "df-alert", "df-plain", "df-dark:pr-gap", "app"];
/** Each part under each set of attributes, holding each part. */
const inner = (prefix: string): string => MODES.map((m, i) => `<div${attrs(prefix, m)}>${PARTS.map((p, j) => `<div id="p${i}-${j}" class="${p}">${PARTS.map((q, k) => `<i id="n${i}-${j}-${k}" class="${q}"></i>`).join("")}</div>`).join("")}</div>`).join("");

interface Shown {
  sheets: readonly string[];
  html: string;
  body: string;
  /** The shadow root on `#host`. */
  shadow?: { sheets: readonly string[]; body: string };
}
/** What every part shows at two widths and in both system schemes, and the element that is the theme's root. */
async function show(engine: (typeof ENGINES)[number], x: Shown, root: string): Promise<R> {
  const out: R = {};
  await withPage(engine, `<!doctype html><html${x.html}><head>${x.sheets.map((s) => `<style>${s}</style>`).join("")}</head><body>${x.body}</body></html>`, async (page) => {
    await page.evaluate((s) => {
      if (s !== undefined) document.getElementById("host")!.attachShadow({ mode: "open" }).innerHTML = s;
    }, x.shadow === undefined ? undefined : x.shadow.sheets.map((s) => `<style>${s}</style>`).join("") + x.shadow.body);
    for (const width of [500, 900])
      for (const scheme of ["light", "dark"] as const) {
        await page.setViewportSize({ width, height: 600 });
        await page.emulateMedia({ colorScheme: scheme });
        out[`${width} ${scheme}`] = await page.evaluate((r) => {
          const tree = document.getElementById("host")?.shadowRoot ?? document;
          const of = (e: Element, all = true): string => { const c = getComputedStyle(e); return [c.color, c.backgroundColor, c.colorScheme, ...(all ? [c.paddingLeft, c.marginLeft, c.paddingRight, c.outlineWidth, c.borderTopWidth] : [])].join(" "); };
          return { root: r === "" ? "" : of(document.querySelector(r)!, false), ...Object.fromEntries([...tree.querySelectorAll("[id]")].map((e) => [e.id, of(e)])) };
        }, root);
      }
  });
  return out;
}

describe.each(ENGINES)("the theme in a shadow root, %s", (engine) => {
  it.each(MODES.map((m) => [JSON.stringify(m), m] as const))("isolated, %s on the host: the theme on a page of its own", async (_name, modes) => {
    const [own, isolated, other] = await Promise.all([sheet(theme, { prefix: "card" }), sheet(theme, { prefix: "card", shadow: "isolated" }), sheet(around)]);
    const want = await show(engine, { sheets: [own], html: attrs("card", modes), body: inner("card") }, "html");
    const got = await show(engine, { sheets: [other], html: attrs("df", { theme: "dark", tone: "danger" }), body: `<section${attrs("df", { theme: "light" })}><div id="host"${attrs("card", modes)}${attrs("df", { size: "big", tone: "danger" })}></div></section>`, shadow: { sheets: [isolated], body: inner("card") } }, "#host");
    expect(got).toEqual(want);
    // the widths and the system scheme change what the parts show, so the comparison is not of one look
    expect(new Set(Object.values(got).map((x) => (x as R)["p0-0"])).size).toBeGreaterThan(1);
  });

  it.each(MODES.map((m) => [JSON.stringify(m), m] as const))("inherit, %s around the host: the same markup with no shadow root", async (_name, modes) => {
    const [page, inherit] = await Promise.all([sheet(theme), sheet(theme, { shadow: "inherit" })]);
    // a `dark:` class reads the attribute, which the tree can't see outside itself (`css.shadow-outside`): it is left out of the comparison
    const body = inner("df").replaceAll("df-dark:pr-gap", "df-plain");
    const want = await show(engine, { sheets: [page], html: attrs("df", modes), body: `<div${attrs("df", { size: "big" })}>${body}</div>` }, "");
    const got = await show(engine, { sheets: [page], html: attrs("df", modes), body: `<div${attrs("df", { size: "big" })}><div id="host"></div></div>`, shadow: { sheets: [inherit], body } }, "");
    expect(got).toEqual(want);
  });

  it.each(MODES.map((m) => [JSON.stringify(m), m] as const))('SCSS with root: ":host", %s on the host: the theme and mode() as on a page', async (_name, modes) => {
    const app = ".app { @include df.mode(theme, dark) { border-top: 4px solid; } @include df.mode(theme, light) { border-top: 2px solid; } @include df.mode(tone, danger) { padding-right: 21px; } @include df.mode(tone, neutral) { padding-right: 22px; } }";
    const [page, host] = await Promise.all([compiled({}, app), compiled({ root: ":host" }, app)]);
    const want = await show(engine, { sheets: [page.theme, page.app], html: attrs("df", modes), body: inner("df") }, "html");
    const got = await show(engine, { sheets: [], html: "", body: `<div id="host"${attrs("df", modes)}></div>`, shadow: { sheets: [host.theme, host.app], body: inner("df") } }, "#host");
    expect(got).toEqual(want);
  });

  it.each(["isolated", "inherit"] as const)("%s: an island inside the shadow root, its own file beside the sheet, is the island on a page", async (shadow) => {
    const ocean = { format: 2, extends: theme, colors: { accent: ["#e0f0ff", "#001020"], fill: "#0369a1" }, components: { box: { css: { paddingLeft: 21 } } } };
    const of = async (options: R): Promise<string[]> => {
      const files = await outputs(theme, { themes: [{ name: "base", theme }, { name: "ocean", theme: ocean, route: "island" }], adapters: [{ use: "css", ...options }] }, { css });
      return [files["theme.css"], files["scopes/ocean.css"]];
    };
    const prefix = shadow === "isolated" ? "card" : "df";
    const [page, own] = await Promise.all([of({ prefix }), of({ prefix, shadow })]);
    const body = `<div id="i" data-${prefix}-brand="ocean">${inner(prefix).replaceAll("df-dark:pr-gap", "df-plain")}</div><p id="o" class="df-box"></p>`;
    const want = await show(engine, { sheets: page, html: "", body }, "");
    const got = await show(engine, { sheets: shadow === "inherit" ? page : [], html: "", body: `<div id="host"></div>`, shadow: { sheets: own, body } }, "");
    expect(got).toEqual(want);
    expect((got["500 light"] as R)["p0-0"]).not.toBe((got["500 light"] as R)["o"]);
  });
});
