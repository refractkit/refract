// `forcedColors` seen: under emulated forced colors a focused and a selected part of the components' page compute as on the page of theme.css, and without the option they don't.
import { existsSync } from "node:fs";
import { chromium } from "playwright-core";
import { describe, expect, it } from "vitest";
import { css } from "@refractkit/css";
import { errors, run } from "./built.js";
import type { R } from "./built.js";
import { appOf, render } from "./render.js";

const THEME: R = {
  format: 2,
  components: {
    tab: { element: "button", css: { border: "none", padding: 4 }, states: { focusVisible: { css: { outline: "none", boxShadow: "0 0 0 3px #00f" } }, selected: { css: { background: "#ffee00" } } } },
  },
};

const PROPERTIES = ["outline-style", "outline-width", "outline-offset", "outline-color", "background-color", "box-shadow"];

describe.skipIf(!existsSync(chromium.executablePath()))("forced colors, in a browser", () => {
  it("a focused and a selected part look as on the CSS output's page", async () => {
    const browser = await chromium.launch();
    try {
      const look = async (forcedColors: boolean): Promise<{ css: string[][]; styled: string[][] }> => {
        const r = await run([{ use: css, forcedColors }, { use: "styled-components", forcedColors }], THEME);
        expect(errors(r)).toEqual([]);
        const app = appOf(r, [{ use: "css" }, { use: "styled-components" }]);
        try {
          const made = render(app, `h("div", null, h(styled.GlobalStyle), h(styled.Tab, { id: "focused" }, "a"), h(styled.Tab, { id: "selected", "aria-selected": true }, "b"))`);
          const computed = async (document: string): Promise<string[][]> => {
            const page = await browser.newPage();
            try {
              await page.emulateMedia({ forcedColors: "active" });
              await page.setContent(document);
              await page.keyboard.press("Tab");
              return await page.evaluate((names) => ["focused", "selected"].map((id) => names.map((n) => getComputedStyle(globalThis.document.getElementById(id)!).getPropertyValue(n))), PROPERTIES);
            } finally {
              await page.close();
            }
          };
          const plain = `<button id="focused" class="df-tab">a</button><button id="selected" class="df-tab" aria-selected="true">b</button>`;
          return { css: await computed(`<!doctype html><style>${r["outputs"].css["theme.css"] as string}</style>${plain}`), styled: await computed(`<!doctype html><style>${made.text}</style>${made.html}`) };
        } finally {
          app.remove();
        }
      };
      const on = await look(true);
      expect(on.styled).toEqual(on.css);
      // the ring is an outline, and the selected part has an edge
      expect(on.styled[0]!.slice(0, 2)).toEqual(["solid", "2px"]);
      expect(on.styled[1]!.slice(0, 2)).toEqual(["solid", "1px"]);
      const off = await look(false);
      expect(off.styled.map((x) => x[0])).toEqual(["none", "none"]);
    } finally {
      await browser.close();
    }
  });
});
