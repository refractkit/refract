// The two layers of M2.4 in a browser: a layout structure sits under the parts (`refract.base.parts.structures`), and an instance part's accessibility rules over the component's own
// (`refract.env.instances`), whatever order the sheets, or styled-components' style blocks, are inserted in. The styled package is read from its build (`pnpm -r build` first).
import { createRequire } from "node:module";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { appOf, render } from "../../refract-styled-components/test/render.ts";
import { ENGINES, withPage } from "../src/index.ts";
import type { Engine, Page } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const fromStyled = createRequire(new URL("../../refract-styled-components/package.json", import.meta.url));
const { styledComponents } = fromStyled("./dist/index.cjs") as { styledComponents: typeof css };

const ENV = ["reduced-motion", "forced-colors"] as const;
type Env = (typeof ENV)[number];
const chip = { element: "div", css: { paddingLeft: "1px", paddingRight: "1px" }, when: [{ if: { env: "forced-colors" }, css: { paddingLeft: "2px" } }, { if: { env: "reduced-motion" }, css: { paddingRight: "3px" } }] };
const rail = { parts: { root: { css: { display: "block" } }, item: { instance: "chip", css: { paddingLeft: "4px", paddingRight: "4px" }, when: [{ if: { env: "forced-colors" }, css: { paddingLeft: "5px" } }, { if: { env: "reduced-motion" }, css: { paddingRight: "6px" } }] } } };
const theme = (components: R): R => ({
  format: 2,
  layout: { spacing: { u10: 10, u11: 11 }, stacks: { bar: { direction: "row", gap: { ref: "layout.spacing.u11" } } } },
  components: { box: { css: { display: "flex", gap: "1px" } }, ...components },
  utilities: { spacing: { include: { properties: ["gap", "paddingLeft", "paddingRight"] }, env: [...ENV] } },
});
/** The theme's components in both orders: the one written later would win a tie inside a layer. */
const ORDERS = [["the component first", theme({ chip, rail })], ["the instance's parent first", theme({ rail, chip })]] as const;

/** The layer statement of @refractkit 0.2.6, as a sheet of it on the same page writes it. */
const STATEMENT_0_2_6 = `@layer refract.tokens, refract.reset, refract.globals.rules, refract.globals.scopes, refract.globals.scopes.d1,
       refract.base.parts, refract.base.instances, refract.base.scopes, refract.base.scopes.d1, refract.base.utilities,
       refract.interactive.parts, refract.interactive.instances, refract.interactive.scopes,
       refract.interactive.scopes.d1, refract.interactive.utilities, refract.selected.parts, refract.selected.instances,
       refract.selected.scopes, refract.selected.scopes.d1, refract.selected.utilities, refract.invalid-disabled.parts,
       refract.invalid-disabled.instances, refract.invalid-disabled.scopes, refract.invalid-disabled.scopes.d1,
       refract.invalid-disabled.utilities, refract.scopes, refract.scopes.runtime, refract.scopes.d1, refract.env.floor,
       refract.env.globals, refract.env.parts, refract.env.utilities;`;

/** One element: its id, classes, and the styled component that renders it under styled-components. */
interface El { id: string; classes: string; of: "Box" | "Chip" }
const STRUCTURE: El[] = [
  { id: "structure", classes: "df-stack-bar", of: "Chip" },
  { id: "both", classes: "df-stack-bar", of: "Box" },
  { id: "utility", classes: "df-stack-bar df-gap-u10", of: "Box" },
];
/** The structure alone, the part over it, a utility over both. */
const STRUCTURE_WANT = { structure: "11px", both: "1px", utility: "10px" };
const INSTANCE: El[] = [
  { id: "own", classes: "", of: "Chip" },
  { id: "instance", classes: "df-rail-item", of: "Chip" },
  { id: "utility-reduced-motion", classes: "df-rail-item df-reduced-motion:pr-u10", of: "Chip" },
  { id: "utility-forced-colors", classes: "df-rail-item df-forced-colors:pl-u10", of: "Chip" },
];
/** `paddingLeft` is what forced colours set, `paddingRight` what reduced motion sets (one property under both would need a third entry). */
const PADDING: Record<Env, "paddingLeft" | "paddingRight"> = { "forced-colors": "paddingLeft", "reduced-motion": "paddingRight" };
const instanceWant = (env: Env): Record<string, string> => ({
  own: env === "reduced-motion" ? "3px" : "2px",
  instance: env === "reduced-motion" ? "6px" : "5px",
  "utility-reduced-motion": env === "reduced-motion" ? "10px" : "5px",
  "utility-forced-colors": env === "forced-colors" ? "10px" : "6px",
});

async function built(raw: R, adapters: R[]): Promise<R> {
  const r = (await build(raw as never, { prefix: "df", adapters } as never, { adapters: { css, "styled-components": styledComponents } } as never)) as R;
  expect(r["messages"].filter((m: R) => m["level"] === "error")).toEqual([]);
  return r;
}

interface Made { styles: string[]; body: string }
const ANCHOR = { Box: "df-box", Chip: "df-chip" } as const;

/** In order: the one `theme.css`, where the theme's component order orders the rules. Reversed: a file per component, inserted with `theme.css` last. */
async function sheets(raw: R, els: readonly El[], reversed: boolean): Promise<Made> {
  const out = (await built(raw, [{ use: "css", ...(reversed && { files: "components" }) }]))["outputs"]["css"] as Record<string, string>;
  const files = Object.keys(out).filter((f) => f.endsWith(".css")).sort((a, b) => Number(b === "theme.css") - Number(a === "theme.css") || a.localeCompare(b));
  expect(files).toEqual(reversed ? ["theme.css", "components/box.css", "components/chip.css", "components/rail.css"] : ["theme.css"]);
  // an element of the structure alone has no part's class
  const body = els.map((e) => `<div id="${e.id}" class="${e.id === "structure" ? e.classes : `${ANCHOR[e.of]} ${e.classes}`}">x</div>`).join("");
  return { styles: (reversed ? [...files].reverse() : files).map((f) => out[f]!), body };
}

/** What styled-components injects for `GlobalStyle` and the components; `reversed` inserts its layer blocks the other way round, each after the statement. */
async function styled(raw: R, els: readonly El[], reversed: boolean): Promise<Made> {
  const instances = [{ use: "css" }, { use: "styled-components" }];
  const app = appOf(await built(raw, instances), instances);
  try {
    const page = els.map((e) => (e.id === "structure" ? `h("div", { key: "${e.id}", id: "${e.id}", className: "${e.classes}" }, "x")` : `h(styled.${e.of}, { key: "${e.id}", id: "${e.id}", className: "${e.classes}" }, "x")`));
    const got = render(app, `h("div", null, h(styled.GlobalStyle), ${page.join(", ")})`);
    if (!reversed) return { styles: [got.text], body: got.html };
    const nodes = postcss.parse(got.text).nodes;
    const statement = nodes.find((n) => n.type === "atrule" && n.name === "layer" && n.nodes === undefined)!;
    const blocks = nodes.filter((n) => n.type === "atrule" && n.nodes !== undefined);
    expect(blocks.length).toBeGreaterThan(3);
    return { styles: [`${statement.toString()};`, ...blocks.reverse().map((n) => n.toString())], body: got.html };
  } finally {
    app.remove();
  }
}

async function read(page: Page, els: readonly El[], property: "columnGap" | "paddingLeft" | "paddingRight"): Promise<Record<string, string>> {
  return page.evaluate(([ids, p]) => Object.fromEntries((ids as string[]).map((id) => [id, getComputedStyle(document.getElementById(id)!)[p as "columnGap"]])), [els.map((e) => e.id), property] as const);
}
const html = ({ styles, body }: Made, first = ""): string => `<!doctype html><html><head><meta charset="utf-8">${first && `<style>${first}</style>`}${styles.map((s) => `<style>${s}</style>`).join("")}</head><body>${body}</body></html>`;

async function structure(engine: Engine, made: Made, first?: string): Promise<void> {
  await withPage(engine, html(made, first), async (page) => {
    expect(await read(page, STRUCTURE, "columnGap")).toEqual(STRUCTURE_WANT);
  });
}
async function instance(engine: Engine, made: Made): Promise<void> {
  await withPage(engine, html(made), async (page) => {
    for (const env of ENV) {
      await page.emulateMedia({ reducedMotion: env === "reduced-motion" ? "reduce" : "no-preference", forcedColors: env === "forced-colors" ? "active" : "none" });
      expect(await page.evaluate((q) => matchMedia(q).matches, env === "reduced-motion" ? "(prefers-reduced-motion: reduce)" : "(forced-colors: active)")).toBe(true);
      expect(await read(page, INSTANCE, PADDING[env]), env).toEqual(instanceWant(env));
    }
  });
}

/** `chip` has a focus ring drawn as a shadow, which forced colours remove; `rail.item` only paints a background. Each gets a derived fix: the ring must win while the chip has the focus. */
const FOCUS: R = theme({
  chip: { element: "button", css: { background: "red", outline: "none" }, states: { focusVisible: { css: { boxShadow: "0 0 0 4px blue" } } } },
  rail: { parts: { root: { css: { display: "block" } }, item: { instance: "chip", css: { background: "blue" } } } },
});

const OUTPUTS = [["the css files", sheets], ["styled-components", styled]] as const;
const INSERTED = [["in order", false], ["in reverse order", true]] as const;

describe.each(ENGINES)("structures and instance parts, %s", (engine) => {
  describe.each(OUTPUTS)("%s", (_output, make) => {
    it.each(INSERTED)("a part beats a structure on one element, and a utility beats both (%s)", async (_order, reversed) => {
      await structure(engine, await make(ORDERS[0][1], STRUCTURE, reversed));
    });
    it.each(INSERTED)("an instance part beats its component under forced colours and reduced motion, and a setting's utility beats it (%s)", async (_order, reversed) => {
      for (const [, raw] of ORDERS) await instance(engine, await make(raw, INSTANCE, reversed));
    });
    it("a part beats a structure on a page whose first sheet has the layer statement of 0.2.6", async () => {
      await structure(engine, await make(ORDERS[0][1], STRUCTURE, true), STATEMENT_0_2_6);
    });
  });
  // WebKit takes no keyboard focus in this harness: the cascade is the same there, the state can't be reached
  it.skipIf(engine === "webkit")("forced colours: an instance part's derived edge leaves the component its focus ring", async () => {
    const sheet = (await built(FOCUS, [{ use: "css", forcedColors: true }]))["outputs"]["css"]["theme.css"] as string;
    await withPage(engine, html({ styles: [sheet], body: `<button id="own" class="df-chip">x</button><button id="instance" class="df-chip df-rail-item">x</button>` }), async (page) => {
      await page.emulateMedia({ forcedColors: "active" });
      const outline = (id: string): Promise<string> => page.evaluate((i) => { const s = getComputedStyle(document.getElementById(i)!); return `${s.outlineWidth} ${s.outlineOffset} ${document.getElementById(i)!.matches(":focus-visible")}`; }, id);
      const rest = await outline("instance");
      await page.keyboard.press("Tab");
      const ring = await outline("own");
      await page.keyboard.press("Tab");
      expect(ring).toMatch(/true$/);
      expect(await outline("instance")).toBe(ring);
      expect(rest).not.toBe(ring.replace("true", "false"));
    });
  });
});
