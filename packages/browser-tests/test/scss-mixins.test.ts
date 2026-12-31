// The SCSS part mixins against the class they stand for, in a page: an element styled by `@include df.button` on the app's own selector looks as `.df-button` does, for every axis value given as an attribute or as an
// argument, in each state markup can hold and at each width; and a child part under a parent that carries its class, however deep. The scss package is read from its build (`pnpm -r build` first).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { withPage } from "../src/index.ts";
import { pageOf } from "../src/worked.ts";

const fromScss = createRequire(new URL("../../refract-scss/package.json", import.meta.url));
const THEME = {
  format: 2,
  breakpoints: { md: "700px" },
  colors: { ink: "#112233" },
  components: {
    item: {
      axes: {
        kind: { plain: { css: { color: { ref: "colors.ink" } } }, soft: { css: { color: "rgb(1, 2, 3)" }, states: { disabled: { css: { color: "rgb(9, 9, 9)" } } } }, $default: "plain" },
        open: { true: { css: { paddingTop: 7 } } },
      },
      parts: {
        root: {
          css: { display: "block", marginTop: 1, opacity: 0.9 },
          states: { disabled: { css: { opacity: 0.4 } }, selected: { css: { marginTop: 5 } } },
          at: { md: { css: { marginLeft: 11 } } },
          when: [{ if: { axis: { kind: "soft", open: "true" } }, css: { paddingLeft: 3 } }],
        },
        icon: {
          css: { width: 10 },
          when: [
            { if: { within: { part: "root", state: "disabled" } }, css: { width: 20 } },
            { if: { within: { part: "root", axis: { kind: "soft" } } }, css: { height: 30 } },
          ],
        },
      },
    },
  },
};
const KINDS = [undefined, "plain", "soft"] as const;
const OPENS = [undefined, "false", "true"] as const;
const STATES = ["", 'aria-disabled="true"', 'aria-selected="true"'];
const COMBOS = KINDS.flatMap((kind) => OPENS.flatMap((open) => STATES.map((state) => ({ kind, open, state }))));

let sheet = "";
let dir = "";
beforeAll(async () => {
  const { scss } = fromScss("./dist/index.cjs");
  const r = await build(THEME as never, { prefix: "df", adapters: [{ use: "css" }, { use: "scss" }] } as never, { adapters: { css, scss } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  dir = mkdtempSync(join(tmpdir(), "refract-scss-mixins-"));
  const app = [
    '@use "api" as df;',
    ".open { @include df.item; }",
    ...KINDS.flatMap((k) => OPENS.map((o) => `.fixed-${k}-${o} { @include df.item($kind: ${k ?? "plain"}, $open: ${o ?? "false"}); }`)),
    ".wrap i.icon, .other { @include df.item-icon; }",
  ].join("\n");
  for (const [path, contents] of Object.entries({ ...(r.outputs["scss"] as Record<string, string>), "scss/app.scss": app })) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), contents);
  }
  sheet = `${r.outputs["css"]!["theme.css"] as string}\n${fromScss("sass").compile(join(dir, "scss/app.scss")).css as string}`;
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe.each(["chromium", "webkit"] as const)("the part mixins and the class, %s", (engine) => {
  it("give the same look for every axis value, state and width", async () => {
    const attrs = (c: (typeof COMBOS)[number]): string => `${c.kind === undefined ? "" : ` data-df-item-kind="${c.kind}"`}${c.open === undefined ? "" : ` data-df-item-open="${c.open}"`}`;
    const body = COMBOS.map((c, i) => `<p id="a${i}" class="df-item"${attrs(c)} ${c.state}></p><p id="b${i}" class="open"${attrs(c)} ${c.state}></p><p id="c${i}" class="fixed-${c.kind}-${c.open}" ${c.state}></p>`).join("");
    // a parent with its class, a wrapper between, and an item inside an item of another value
    const icons = COMBOS.map((c, i) => `<div class="df-item"${attrs(c)} ${c.state}><span class="wrap"><i id="d${i}" class="df-item-icon"></i><i id="e${i}" class="icon"></i></span><div class="df-item"><i id="f${i}" class="df-item-icon"></i><i id="g${i}" class="other"></i></div></div>`).join("");
    await withPage(engine, pageOf(sheet, body + icons), async (page) => {
      const seen = new Set<string>();
      for (const width of [500, 900]) {
        await page.setViewportSize({ width, height: 600 });
        const got = await page.evaluate((n) => {
          const read = (id: string): string => {
            const s = getComputedStyle(document.getElementById(id)!);
            return ["color", "display", "marginTop", "marginLeft", "paddingTop", "paddingLeft", "opacity", "width", "height"].map((k) => s[k as never]).join(" ");
          };
          return Array.from({ length: n }, (_, i) => ["a", "b", "c", "d", "e", "f", "g"].map((k) => read(`${k}${i}`)));
        }, COMBOS.length);
        got.forEach(([a, b, c, d, e, f, g], i) => {
          const at = `${JSON.stringify(COMBOS[i])} at ${width}`;
          expect(b, `attributes ${at}`).toBe(a);
          expect(c, `arguments ${at}`).toBe(a);
          expect(e, `child ${at}`).toBe(d);
          expect(g, `nested child ${at}`).toBe(f);
          seen.add(a!).add(d!);
        });
      }
      // the looks compared do differ
      expect(seen.size).toBeGreaterThan(20);
    });
  });
});
