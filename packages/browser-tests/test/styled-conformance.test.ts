// The "layers" form of the conformance suite (`layers-conformance.test.ts`) on what styled-components puts in the page: the CSS `ServerStyleSheet` collects for `GlobalStyle`, the islands' components and, for each
// part, its component or a `styled.div` with its fragment (ADR 0010 decision 3). Computed styles per element, state, mode and scope against the model. The styled package is read from its build (`pnpm -r build` first).
// The join: styled-components' rules select the component's own class, so each element of the suite's page that has a part's anchor class gets that class too. No selector is rewritten, so no weight changes.
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { layerLines, layersConformance, layersFixtures } from "@refractkit/conformance";
import type { LayersFixture, LayersRunner } from "@refractkit/conformance";
import { defineAdapter } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { appOf, PACKAGE } from "../../refract-styled-components/test/render.ts";
import { ENGINES, layersRunner, withPage } from "../src/index.ts";
import type { Engine } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const fromStyled = createRequire(new URL("../../refract-styled-components/package.json", import.meta.url));
const { styledComponents } = fromStyled("./dist/index.cjs") as { styledComponents: typeof css };
const INSTANCES = [{ use: "css" }, { use: "styled-components" }];
/** How each part gets its styles on the page. */
type Way = "components" | "fragments";

const camel = (s: string): string => s.replace(/-([a-z0-9])/g, (_m, c: string) => c.toUpperCase());

async function built(fx: LayersFixture): Promise<R> {
  const themes = fx.islands === undefined ? undefined : [{ name: "root", theme: fx.theme }, ...fx.islands.map((i) => ({ name: i.name, theme: i.theme, route: "island" }))];
  const r = (await build(fx.theme as never, { prefix: fx.prefix ?? "df", adapters: INSTANCES, ...(themes && { themes }) } as never, { adapters: { css, "styled-components": styledComponents } } as never)) as R;
  expect(r["messages"].filter((m: R) => m["level"] === "error")).toEqual([]);
  return r;
}

interface Injected {
  /** What the server's sheet holds, as the page gets it. */
  css: string;
  /** A part's anchor class to the class its rules select. */
  hashes: Record<string, string>;
  /** The css adapter's stylesheets of the same build: theme.css, then the islands'. */
  sheets: string;
  /** The island modules rendered. */
  islands: string[];
}

async function injected(fx: LayersFixture, way: Way, scopes = true): Promise<Injected> {
  const r = await built(fx);
  const manifest = JSON.parse(r["files"]["manifest.json"]) as R;
  const parts = Object.entries((manifest["components"] ?? {}) as Record<string, { parts: Record<string, R> }>).flatMap(([c, x]) =>
    Object.entries(x.parts).flatMap(([p, part]) => (typeof part["instance"] === "string" ? [] : [{ styles: `${camel(c)}Styles`, part: camel(p), anchor: String(part["className"]).split(" ")[0]! }])),
  );
  const islands = Object.keys(r["outputs"]["styled"]).flatMap((f) => /^styled\/scopes\/(.+)\.js$/.exec(f)?.[1] ?? []);
  const app = appOf(r, INSTANCES);
  try {
    const run = app.node(
      "page.mjs",
      `import * as styled from "${PACKAGE}/styled";
${islands.map((n, i) => `import * as island${i} from "${PACKAGE}/styled/scopes/${n}";`).join("\n")}
import * as sc from "styled-components";
import { createElement as h, Fragment } from "react";
import { renderToString } from "react-dom/server";
const component = sc.default.default ?? sc.default;
const PARTS = ${JSON.stringify(parts)};
const elements = ${
        way === "components"
          ? 'Object.values(styled).filter((v) => typeof v?.styledComponentId === "string")'
          : `PARTS.map((p, i) => {
  const fragment = styled[p.styles]?.[p.part];
  if (fragment === undefined) throw new Error("no fragment " + p.styles + "." + p.part);
  return component.div.withConfig({ componentId: "frag-" + i })\`\${fragment()}\`;
})`
      };
const islands = [${scopes ? islands.map((_, i) => `...Object.values(island${i})`).join(", ") : ""}];
const sheet = new sc.ServerStyleSheet();
const html = renderToString(sheet.collectStyles(h(Fragment, null, [styled.GlobalStyle, ...islands].map((c, i) => h(c, { key: "g" + i })), elements.map((c, i) => h(c, { key: i })))));
process.stdout.write(JSON.stringify({ html, tags: sheet.getStyleTags() }));
`,
    );
    if (run.status !== 0 || run.stderr !== "") throw new Error(run.stderr);
    const { html, tags } = JSON.parse(run.stdout) as { html: string; tags: string };
    const classes = [...html.matchAll(/class="([^"]+)"/g)].map((m) => m[1]!.split(" "));
    const hashes = Object.fromEntries(
      way === "components" ? classes.map((c) => [c[0]!, c[1]!]) : classes.map((c) => [parts[Number(c[0]!.slice("frag-".length))]!.anchor, c[1]!]),
    );
    expect(Object.keys(hashes).sort(), `${fx.name}: a class for every part`).toEqual(parts.map((p) => p.anchor).sort());
    const out = r["outputs"]["css"] as Record<string, string>;
    const sheets = Object.keys(out).filter((k) => k.endsWith(".css")).sort((a, b) => Number(b === "theme.css") - Number(a === "theme.css") || a.localeCompare(b)).map((k) => out[k]).join("\n");
    return { css: tags.replace(/<\/?style[^>]*>/g, ""), hashes, sheets, islands };
  } finally {
    app.remove();
  }
}

/** The suite's runner, with each part's styled class put beside its anchor on the page's elements. */
const joined = (run: LayersRunner, hashes: Record<string, string>): LayersRunner => (page) => {
  const at = page.html.indexOf("</style>");
  const body = page.html.slice(at).replace(/class="([^"]*)"/g, (_m, list: string) => `class="${list.split(" ").flatMap((c) => (hashes[c] === undefined ? [c] : [c, hashes[c]])).join(" ")}"`);
  return run({ ...page, html: page.html.slice(0, at) + body });
};

/** What the page's style element holds: the injected rules alone, or with theme.css before or after them. */
type Page = "styled" | "theme first" | "theme last" | ((of: Injected) => string);
const styleOf = (page: Page, of: Injected): string => (typeof page === "function" ? page(of) : page === "styled" ? of.css : page === "theme first" ? `${of.sheets}\n${of.css}` : `${of.css}\n${of.sheets}`);

interface Total {
  lines: string[];
  checks: number;
  /** The checks of each fixture, by its name. */
  each: Record<string, number>;
  fixtures: number;
  islands: number;
}
/** The suite over its own fixtures, each with an adapter that prints what the page got for it. */
async function suite(engine: Engine, way: Way, page: Page = "styled", only?: string, scopes = true): Promise<Total> {
  const total: Total = { lines: [], checks: 0, each: {}, fixtures: 0, islands: 0 };
  for (const fx of (await layersFixtures()).filter((f) => only === undefined || f.name === only)) {
    const got = await injected(fx, way, scopes);
    const contents = styleOf(page, got);
    const adapter = defineAdapter({ ...css, print: (_model, _core, ctx) => (ctx.brand === undefined ? [{ path: "theme.css", contents }] : []) });
    const report = await layersConformance({ adapter, fixtures: [fx], run: joined(layersRunner(engine), got.hashes) });
    total.lines.push(...layerLines(report));
    total.checks += report.counts["checks"]!;
    total.each[fx.name] = report.counts["checks"]!;
    total.fixtures++;
    total.islands += got.islands.length;
  }
  return total;
}

const counted = new Map<Engine, Promise<Record<string, number>>>();
/** What the suite checks of the CSS adapter's own output, per fixture. */
const cssChecks = (engine: Engine): Promise<Record<string, number>> => {
  const known = counted.get(engine) ?? (async () => {
    const each: Record<string, number> = {};
    for (const fx of await layersFixtures()) each[fx.name] = (await layersConformance({ adapter: css, fixtures: [fx], run: layersRunner(engine) })).counts["checks"]!;
    return each;
  })();
  counted.set(engine, known);
  return known;
};

describe.each(ENGINES)("styled-components' CSS, %s", (engine) => {
  it.each([
    ["every part by its component", "components", "styled"],
    ["every part by its fragment", "fragments", "styled"],
    ["theme.css, then the components", "components", "theme first"],
    ["the components, then theme.css", "components", "theme last"],
  ] as const)("%s computes what the model says, per element, state, mode and scope", async (_, way, page) => {
    const total = await suite(engine, way, page);
    expect(total.lines).toEqual([]);
    expect(total.each).toEqual(await cssChecks(engine)); // as many as theme.css gets, fixture by fixture
    expect(total.checks).toBeGreaterThan(10000);
    expect(total.fixtures).toBeGreaterThan(5);
    expect(total.islands).toBeGreaterThan(1);
  });
});

describe("the suite sees a fault in styled-components' CSS (chromium)", () => {
  it("an island whose component is not rendered", async () => {
    const total = await suite("chromium", "components", "styled", "golden", false);
    expect(total.lines.some((l) => l.includes("[blue]"))).toBe(true);
  });
  it("a fragment without a state's rules", async () => {
    const HOVER = ':hover:not(:disabled, [disabled], [aria-disabled="true"]))';
    const without = (of: Injected): string => {
      expect(of.css).toContain(HOVER);
      return of.css.replaceAll(HOVER, ":hover:not(*))");
    };
    const total = await suite("chromium", "fragments", without, "golden");
    expect(total.lines.some((l) => l.includes("hover"))).toBe(true);
  });
});

// ---- an app's own styled components on the mixed page

/** The values the app's components compute: `plain` is an extension with plain declarations, `own` one with the module's mode and state helpers, `frag` an app element with a fragment and the app's declarations after it. */
const APP = `
const Plain = component(styled.Button)\`background-color: rgb(1, 2, 3); color: rgb(4, 5, 6); opacity: 0.9; cursor: wait;\`;
const Own = component(styled.Button)\`
  \${styled.state.hover\`color: rgb(10, 0, 0);\`}
  color: rgb(20, 0, 0);
  \${styled.mode.theme.dark\`background-color: rgb(30, 0, 0);\`}
  background-color: rgb(40, 0, 0);
  outline-color: rgb(50, 0, 0);
  \${styled.mode.theme.dark\`outline-color: rgb(60, 0, 0);\`}
\`;
`;
const BUTTONS = `h(Plain, { id: "plain", kind: "soft" }, "a"), h(Plain, { id: "off", disabled: true }, "b"), h(Plain, { id: "on", "aria-pressed": "true", kind: "outline" }, "c"), h(Own, { id: "own" }, "d"), h(Own, { id: "own-off", disabled: true }, "e"), h("div", { "data-df-theme": "dark" }, h(Own, { id: "own-dark" }, "f")), h(styled.Button, { id: "theme-off", disabled: true }, "g")`;

async function mixed(order: "theme first" | "theme last"): Promise<string> {
  const fx = (await layersFixtures()).find((f) => f.name === "golden")!;
  const r = await built(fx);
  const app = appOf(r, INSTANCES);
  try {
    const run = app.node(
      "app.mjs",
      `import * as styled from "${PACKAGE}/styled";
import * as sc from "styled-components";
import { createElement as h, Fragment } from "react";
import { renderToString } from "react-dom/server";
const component = sc.default.default ?? sc.default;
${APP}
const sheet = new sc.ServerStyleSheet();
const html = renderToString(sheet.collectStyles(h(Fragment, null, h(styled.GlobalStyle), ${BUTTONS})));
process.stdout.write(JSON.stringify({ html, tags: sheet.getStyleTags() }));
`,
    );
    if (run.status !== 0 || run.stderr !== "") throw new Error(run.stderr);
    const { html, tags } = JSON.parse(run.stdout) as { html: string; tags: string };
    const theme = `<style>${(r["outputs"]["css"] as Record<string, string>)["theme.css"]}</style>`;
    return `<!doctype html><html><head><meta charset="utf-8">${order === "theme first" ? theme + tags : tags + theme}<style>button { transition: none !important }</style></head><body>${html}</body></html>`;
  } finally {
    app.remove();
  }
}

const read = (ids: readonly string[]): string => `Object.fromEntries(${JSON.stringify(ids)}.map((id) => { const s = getComputedStyle(document.getElementById(id)); return [id, [s.backgroundColor, s.color, s.opacity, s.cursor, s.outlineColor]]; }))`;
const rgb = (r: number, g = 0, b = 0): string => `rgb(${r}, ${g}, ${b})`;

describe.each(ENGINES)("an app's styled(Button) beside theme.css, %s", (engine) => {
  it.each(["theme first", "theme last"] as const)("beats every theme layer, and its mode and state helpers weigh what the module says (%s)", async (order) => {
    await withPage(engine, await mixed(order), async (page) => {
      const of = async (id: string): Promise<string[]> => ((await page.evaluate(read([id]))) as Record<string, string[]>)[id]!;
      const app = [rgb(1, 2, 3), rgb(4, 5, 6), "0.9", "wait"];
      // the theme's own disabled rules are there to be beaten
      expect((await of("theme-off")).slice(2, 4)).toEqual(["0.45", "not-allowed"]);
      for (const id of ["plain", "off", "on"]) {
        expect((await of(id)).slice(0, 4), id).toEqual(app);
        await page.locator(`#${id}`).hover({ force: true });
        expect((await of(id)).slice(0, 4), `${id} hovered`).toEqual(app);
      }
      await page.mouse.move(0, 0);
      // a mode block weighs nothing more, but stylis puts an extension's plain declarations in one rule before its nested blocks: the block wins over them wherever each is written
      const own = async (id: string): Promise<string[]> => {
        const [background, color, , , outline] = await of(id);
        return [background!, color!, outline!];
      };
      expect(await own("own")).toEqual([rgb(40), rgb(20), rgb(50)]);
      expect(await own("own-dark")).toEqual([rgb(30), rgb(20), rgb(60)]);
      // a state weighs as its pseudo-class: it beats the plain declaration after it, and not on a disabled element
      await page.locator("#own").hover();
      expect(await own("own")).toEqual([rgb(40), rgb(10), rgb(50)]);
      await page.locator("#own-off").hover({ force: true });
      expect(await own("own-off")).toEqual([rgb(40), rgb(20), rgb(50)]);
    });
  });
});
