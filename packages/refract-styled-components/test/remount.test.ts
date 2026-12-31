// `GlobalStyle` in a browser, on the lowest styled-components the adapter takes and on the current one: unmounted and mounted again, in StrictMode, twice, in two roots, it keeps every rule and its place before the
// components, so a part still wins its tie with a structure's class. (Before 6.4.0 one or the other failed, which is the adapter's floor.)
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build as esbuild } from "esbuild";
import { chromium } from "playwright-core";
import type { Browser } from "playwright-core";
import { golden } from "@theme-registry/theme-fixtures";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errors, run } from "./built.js";
import type { R } from "./built.js";
import { appOf, PACKAGE } from "./render.js";

const BROWSER = existsSync(chromium.executablePath());
let browser: Browser | undefined;
beforeAll(async () => {
  if (BROWSER) browser = await chromium.launch();
});
afterAll(async () => browser?.close());

const ENTRY = `import { createElement as h, Fragment, StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Button, GlobalStyle as G } from "${PACKAGE}/styled";
const Tie = () => h(Button, { className: "df-row" }, "tie");
const tick = () => new Promise((r) => setTimeout(r, 30));
const root = () => createRoot(document.body.appendChild(document.createElement("div")));
/** Shows the pages one after another. */
const steps = async (...pages) => {
  let set;
  const App = () => { const [n, s] = useState(0); set = s; return pages[n]; };
  root().render(h(App));
  await tick();
  for (let i = 1; i < pages.length; i++) { flushSync(() => set(i)); await tick(); }
};
const page = (tag) => h(tag, null, h(G), h(Tie));
const SCENARIOS = {
  once: () => steps(page("main")),
  strict: () => steps(h(StrictMode, null, page("main"))),
  route: () => steps(page("main"), page("section"), page("main")),
  layout: () => steps(h("div", null, h(Tie), h("main", null, h(G))), h("div", null, h(Tie), h("section", null, h(G)))),
  toggle: () => steps(h("div", null, h(G), h(Tie)), h("div", null, null, h(Tie)), h("div", null, h(G), h(Tie))),
  twice: () => steps(h(Fragment, null, h(G), h(Tie), h(G, { key: 2 }))),
  "one of two roots left": async () => { root().render(page("main")); await tick(); const second = root(); second.render(page("main")); await tick(); second.unmount(); },
};
window.run = async (name) => {
  await SCENARIOS[name]();
  await tick();
  const style = getComputedStyle(document.querySelector("button"));
  return { display: style.display, gap: style.columnGap, token: getComputedStyle(document.documentElement).getPropertyValue("--df-color-ink") !== "" };
};
`;

describe.skipIf(!BROWSER).each(["styled-components", "styled-components-floor"])("GlobalStyle in a browser, with %s", async (copy) => {
  const { default: structures } = (await import(pathToFileURL(golden("structures", "theme", "structures.ts")).href)) as { default: R };
  const r = await run([{ use: "styled-components" }], { format: 2, ...structures, colors: { ...(structures["colors"] as R), ink: "#111111" }, components: { button: { element: "button", css: { display: "inline-block", columnGap: "7px" } } } });
  const app = appOf(r, [{ use: "styled-components" }], copy);
  afterAll(() => app.remove());
  writeFileSync(join(app.root, "entry.js"), ENTRY);
  const bundle = async (mode: string): Promise<string> => (await esbuild({ entryPoints: [join(app.root, "entry.js")], bundle: true, write: false, format: "iife", define: { "process.env.NODE_ENV": `"${mode}"` } })).outputFiles[0]!.text;
  for (const mode of ["production", "development"])
    it(`keeps its rules and their place (${mode})`, async () => {
      expect(errors(r)).toEqual([]);
      const code = await bundle(mode);
      for (const name of ["once", "strict", "route", "layout", "toggle", "twice", "one of two roots left"]) {
        const page = await browser!.newPage();
        try {
          const said: string[] = [];
          page.on("console", (m) => void (["error", "warning"].includes(m.type()) && said.push(m.text())));
          page.on("pageerror", (e) => void said.push(e.message));
          await page.setContent("<!doctype html><html><head></head><body></body></html>");
          await page.addScriptTag({ content: code });
          const got = await page.evaluate((n) => (window as unknown as { run(n: string): Promise<object> }).run(n), name);
          expect(got, name).toEqual({ display: "inline-block", gap: "7px", token: true });
          expect(said, name).toEqual([]);
        } finally {
          await page.close();
        }
      }
    });
});
