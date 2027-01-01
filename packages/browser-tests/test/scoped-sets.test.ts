// A part that fixes a mode for its subtree (`sets`, ADR 0003 decision 6) inside an island (decision 7; step 214): it is the child's own part, at every width, in every outer mode, and with an attribute of the same mode on it.
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { describe, expect, it } from "vitest";
import { ENGINES, withPage } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ref = (path: string): R => ({ ref: path });
const paint = { background: ref("colors.fill"), color: ref("colors.ink"), paddingLeft: ref("layout.spacing.gap"), marginLeft: ref("layout.spacing.both") };
const parent: R = {
  format: 2,
  breakpoints: { md: 768 },
  modes: { tone: { values: ["neutral", "danger", "calm"], default: "neutral" }, size: { values: ["small", "big"], default: "small" } },
  colors: { ink: ["#0e1117", "#f4f4f5"], accent: ["#111111", "#eeeeee"], fill: { base: "#475569", modes: { tone: { danger: "#dc2626", calm: "#26dc26" } } } },
  layout: {
    spacing: {
      gap: { base: 4, at: { md: 6 }, modes: { tone: { danger: { base: 8, at: { md: 9 } } } } },
      both: { base: 1, at: { md: 2 }, modes: { tone: { danger: { base: 3, modes: { size: { big: 7 } } } }, size: { big: 5 } } },
    },
  },
  components: {
    menu: { sets: { tone: "neutral" }, css: paint },
    danger: { sets: { tone: "danger" }, css: paint },
    footer: { sets: { theme: "dark" }, css: paint },
    alert: { sets: { tone: "calm" }, axes: { look: { plain: {}, urgent: { sets: { tone: "danger" } } } }, css: paint },
    box: { css: paint },
    // no colours of its own: the page's, which every carrier of the theme mode paints
    dim: { sets: { theme: "dark" }, css: { display: "block" } },
  },
  globals: { themeSurface: { color: ref("colors.ink"), background: ref("colors.accent") } },
};
const CHILDREN: Record<string, R> = {
  "a colour with a dark side": { colors: { ink: ["#330000", "#ffdddd"] } },
  "one value of a mode": { colors: { fill: { modes: { tone: { danger: "#aa00aa" } } } } },
  "a base value": { colors: { fill: { base: "#123456" } } },
  "a length with widths": { layout: { spacing: { gap: { base: 14, at: { md: 16 } } } } },
  "a width of one mode value": { layout: { spacing: { gap: { modes: { tone: { danger: { base: 8, at: { md: 19 } } } } } } } },
  "a length two modes change": { layout: { spacing: { both: { base: 11, modes: { size: { big: 15 } } } } } },
  "the page's colours": { globals: { themeSurface: { background: ref("colors.ink"), color: ref("colors.accent") } } },
  "a rule that varies by a mode": { components: { box: { css: { paddingLeft: 30 }, when: [{ if: { mode: { size: "big" } }, css: { paddingLeft: 33 } }] } } },
};
const sheetsOf = async (raw: R, themes?: R[]): Promise<Record<string, string>> => {
  const r = (await build(raw as never, { prefix: "df", adapters: [{ use: "css" }], ...(themes && { themes: [{ name: "main", theme: raw }, ...themes] }) } as never, { adapters: { css }, ...(themes && { theme: "main" }) } as never)) as R;
  expect(r["messages"].filter((m: R) => m["level"] === "error")).toEqual([]);
  return r["outputs"]["css"];
};
const TONES = ["", ' data-df-tone="neutral"', ' data-df-tone="danger"', ' data-df-tone="calm"', ' data-df-size="big"', ' data-df-theme="dark"', ' data-df-theme="light"'];
const PARTS = ["df-menu", "df-danger", "df-footer", "df-alert", 'df-alert" data-df-alert-look="urgent', "df-box", "df-dim", "plain"];
// each part with each attribute on it, holding each part
const inner = TONES.map((t, i) => PARTS.map((p, j) => `<div id="p${i}-${j}" class="${p}"${t}><i id="i${i}-${j}" class="df-box"></i><div id="n${i}-${j}" class="df-alert"><i id="m${i}-${j}" class="df-box"></i></div></div>`).join("")).join("");
const html = (sheets: readonly string[], scope: string): string => `<!doctype html><html><head><meta charset="utf-8">${sheets.map((s) => `<style>${s}</style>`).join("")}</head><body><div id="scope"${scope}>${inner}</div></body></html>`;

describe.each(ENGINES)("a part that fixes a mode, in an island, %s", (engine) => {
  const all = Object.values(CHILDREN).reduce((a, b) => merge(a, b), {});
  it.each([...Object.entries(CHILDREN), ["all of them", all] as [string, R]])("%s: inside the island the child as its own root, outside it the theme", async (_what, own) => {
    const child = { format: 2, extends: parent, ...own };
    const [plain, root, made] = await Promise.all([sheetsOf(parent), sheetsOf(child), sheetsOf(parent, [{ name: "acme", theme: child, route: "island" }])]);
    const files = [made["theme.css"]!, made["scopes/acme.css"]!];
    const read = async (sheets: readonly string[], scope: string): Promise<R> => {
      const out: R = {};
      await withPage(engine, html(sheets, scope), async (page) => {
        for (const width of [500, 900])
          for (const mode of ["", "theme=dark", "tone=danger", "size=big"]) {
            await page.setViewportSize({ width, height: 600 });
            out[`${width} ${mode}`] = await page.evaluate((m) => {
              const [name, value] = m.split("=");
              for (const a of ["theme", "tone", "size"]) document.documentElement.removeAttribute(`data-df-${a}`);
              if (name) document.documentElement.setAttribute(`data-df-${name}`, value!);
              return Object.fromEntries([...document.querySelectorAll("#scope [id]")].map((e) => { const s = getComputedStyle(e); return [e.id, [s.backgroundColor, s.color, s.paddingLeft, s.marginLeft].join(" | ")]; }));
            }, mode);
          }
      });
      return out;
    };
    const [want, inside, flipped, outside, theme] = await Promise.all([read([root["theme.css"]!], ""), read(files, ' data-df-brand="acme"'), read([...files].reverse(), ' data-df-brand="acme"'), read(files, ""), read([plain["theme.css"]!], "")]);
    expect(inside).toEqual(want);
    expect(flipped).toEqual(want);
    expect(outside).toEqual(theme);
    expect(want).not.toEqual(theme);
  });
});

function merge(a: R, b: R): R {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = v !== null && typeof v === "object" && !Array.isArray(v) && !("ref" in v) && out[k] !== undefined && typeof out[k] === "object" ? merge(out[k], v) : v;
  return out;
}
