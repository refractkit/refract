// M1.T8.S16 (step 200): the CSS adapter's floor table against the three engines (ADR 0010 decision 1, Q1010). For the base and for each feature of the table (`FLOOR_FEATURES` of refract-css) a page holds that feature's CSS and the
// feature must APPLY in Chromium, Firefox and WebKit: a computed-style probe (`color` turns green, a length resolves), or `CSS.supports()` for a state a page cannot enter. The engines are the pinned Playwright builds, the newest the
// gate has, so this proves the CSS works at all and that the detection finds it; it does not check the minimum version. The minimums come from caniuse-lite (`floor-data.test.ts`). Each probe is also read by the detection: it must
// find its own feature, so a probe cannot drift from what the printer is taken to print.
import { describe, expect, it } from "vitest";
import { FLOOR_FEATURES, floorOf } from "@theme-registry/refract-css";
import { computed, ENGINES, withPage } from "../src/index.ts";

const GREEN = "rgb(0, 128, 0)";
interface Probe {
  /** The page body. */
  html: string;
  /** The stylesheet. */
  css: string;
  /** Property read on `#t` (or `:root` for a custom property) and the value it holds when the feature applies. */
  reads: [prop: string, want: string | RegExp][];
  /** `CSS.supports()` queries that must answer true where a state cannot be reached from a page without a user (`selector(:user-invalid)`). */
  supports?: string[];
}
const PROBES: Record<string, Probe> = {
  base: {
    // custom properties, @layer, :where(), oklch(): the later layer wins over the `:where()` rule of the earlier one
    html: `<p id="t">x</p>`,
    css: `@layer a, b; :root { --g: oklch(0.5 0.1 200); } @layer a { :where(#t) { color: red; } } @layer b { :where(#t) { color: var(--g); } }`,
    reads: [["color", /^oklch\(0\.5 0\.1 200\)$/]],
  },
  "range media": {
    html: `<p id="t">x</p>`,
    css: `#t { color: red; } @media (width >= 100px) { #t { color: green; } } @media (100px <= width < 100000px) { #t { background-color: green; } }`,
    reads: [["color", GREEN], ["background-color", GREEN]],
  },
  // `(forced-colors: none)` is the feature's own query, true when no forced palette is in use: an engine that does not know the feature drops the rule
  "forced-colors": { html: `<p id="t">x</p>`, css: `#t { color: red; } @media (forced-colors: none) { #t { color: green; } }`, reads: [["color", GREEN]] },
  ":has()": { html: `<div id="t"><b>x</b></div>`, css: `#t { color: red; } #t:where(:has(> b)) { color: green; }`, reads: [["color", GREEN]] },
  containers: {
    html: `<div id="c"><p id="t">x</p></div>`,
    css: `#c { container: box / inline-size; width: 200px; } #t { color: red; } @container box (width >= 100px) { #t { color: green; } }`,
    reads: [["color", GREEN]],
  },
  ":dir()": { html: `<p id="t" dir="rtl">x</p>`, css: `#t { color: red; } #t:where(:dir(rtl)) { color: green; }`, reads: [["color", GREEN]] },
  // a state a page cannot enter without a user: the selector is parsed (an unknown one inside `:where()` is dropped silently, so the query is the check)
  ":user-invalid": { html: `<input id="t">`, css: `#t:where(:user-invalid) { color: green; }`, reads: [], supports: ["selector(:user-invalid)"] },
  ":popover-open": { html: `<div id="t" popover>x</div>`, css: `#t:where([open], :popover-open) { color: green; }`, reads: [["color", GREEN]], supports: ["selector(:popover-open)"] },
  "round()": { html: `<p id="t">x</p>`, css: `#t { width: round(10.4px, 1px); }`, reads: [["width", "10px"]] },
  "pow()": { html: `<p id="t">x</p>`, css: `#t { height: calc(1px * pow(2, 3)); }`, reads: [["height", "8px"]] },
  "relative colour": {
    html: `<p id="t">x</p>`,
    css: `:root { --seed: oklch(0.5 0.1 200); } #t { color: oklch(from var(--seed) l c h); }`,
    reads: [["color", /^oklch\(0\.5 0\.1 200\)$/]],
  },
};

describe("the floor table", () => {
  it("has a probe for the base and for every feature, and no other", () => {
    expect(Object.keys(PROBES).sort()).toEqual(["base", ...FLOOR_FEATURES.map((f) => f.name)].sort());
  });
  it.each(FLOOR_FEATURES.map((f) => f.name))("%s: the detection finds its probe's CSS (and the base probe is the base)", (name) => {
    const f = floorOf({ "p.css": PROBES[name]!.css })!;
    expect(f.features.map((x) => x.name)).toContain(name);
    expect(floorOf({ "p.css": PROBES["base"]!.css })!.by).toEqual({ chrome: "base", safari: "base", firefox: "base" });
  });
});

describe.each(ENGINES)("each feature's CSS applies, %s", (engine) => {
  it.each(Object.keys(PROBES))("%s", async (name) => {
    const p = PROBES[name]!;
    const html = `<!doctype html><html><head><style>${p.css}</style></head><body>${p.html}</body></html>`;
    await withPage(engine, html, async (page) => {
      // a popover shows when asked: `:popover-open` is then true
      if (name === ":popover-open") await page.evaluate(() => (document.getElementById("t") as HTMLElement & { showPopover(): void }).showPopover());
      for (const q of p.supports ?? []) expect(await page.evaluate((s) => CSS.supports(s), q), `${engine} ${name} ${q}`).toBe(true);
      for (const [prop, want] of p.reads) {
        const got = await computed(page, prop.startsWith("--") ? ":root" : "#t", prop);
        const text = got.replace(/\s+/g, " ").trim();
        if (typeof want === "string") expect(text, `${engine} ${name} ${prop}`).toBe(want);
        else expect(text, `${engine} ${name} ${prop}`).toMatch(want);
      }
    });
  });
});
