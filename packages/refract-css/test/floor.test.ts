// M1.T8.S16 (step 200): the CSS adapter's browser floor (ADR 0010 decision 1, Q997, Q1010, Q1105): the table, the detection from what was printed, the build summary's `floor`, and every printed state and env media having a row or being base. The numbers against caniuse-lite and PREFIXED against Lightning CSS are in packages/browser-tests/test/floor-data.test.ts.
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { golden } from "@theme-registry/theme-fixtures";
import { CORE_STATE_MEMBERS } from "@theme-registry/refract/adapter";
import { css, FLOOR_BASE, FLOOR_FEATURES, floorOf } from "../src/index.ts";
import { ENV_MEDIA } from "../src/selectors.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const floorOfTheme = async (theme: R, config: R = {}) => {
  const r = await build({ format: 2, ...theme } as never, { prefix: "x", ...config } as never, { adapters: { css } } as never);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return r.summary?.floor;
};
const WORKED = { chrome: 111, safari: 16.4, firefox: 113, by: { chrome: "base", safari: "forced-colors", firefox: "base" } };
const BASE = { chrome: 111, safari: 15.4, firefox: 113, by: { chrome: "base", safari: "base", firefox: "base" }, features: [] };
const TOKENS: R = { colors: { brand: "#6d28d9" }, layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } } };
const CSS = { adapters: [{ use: "css" }] };
const rule = (cond: R): R => ({ ...TOKENS, containers: { $sizes: { sm: 320 }, card: {} }, breakpoints: { md: 768 }, components: { box: { parts: { root: { container: true, css: { color: "red" }, when: [{ if: cond, css: { color: "blue" } }] }, icon: {} } } } });

describe("the build summary's floor (acceptance 1 and 2)", () => {
  it("a theme with only tokens is the base: every browser names base", async () => {
    expect(await floorOfTheme(TOKENS, CSS)).toEqual(BASE);
  });
  it("breakpoints (an `at` rule) raise Safari to 16.4 by range media", async () => {
    const f = await floorOfTheme({ ...TOKENS, breakpoints: { md: 768 }, components: { box: { css: { color: "red" }, at: { md: { css: { color: "blue" } } } } } }, CSS);
    expect(f).toMatchObject({ chrome: 111, safari: 16.4, firefox: 113, by: { chrome: "base", safari: "range media", firefox: "base" } });
  });
  it("a has rule raises Firefox to 121 by :has()", async () => {
    const f = await floorOfTheme({ ...TOKENS, components: { box: { parts: { root: { css: { color: "red" }, when: [{ if: { has: { part: "icon", state: "checked" } }, css: { color: "blue" } }] }, icon: {} } } } }, CSS);
    expect(f).toMatchObject({ chrome: 111, safari: 15.4, firefox: 121, by: { chrome: "base", safari: "base", firefox: ":has()" } });
  });
  it("containers keep Chrome at 111 (105 is below it), set Safari 16 and Firefox stays 113 (110 is below it)", async () => {
    const f = await floorOfTheme(rule({ container: { card: "sm" } }), CSS);
    expect(f).toMatchObject({ chrome: 111, safari: 16, firefox: 113, by: { chrome: "base", safari: "containers", firefox: "base" } });
  });
  it("containers with range media printed too: Safari 16.4 stays by range media", async () => {
    const f = await floorOfTheme(rule({ container: { card: "sm" }, at: "md" }), CSS);
    expect(f).toMatchObject({ chrome: 111, safari: 16.4, firefox: 113, by: { chrome: "base", safari: "range media", firefox: "base" } });
  });
  it("a live tree (relative colour, with round() and pow() in its ladder) is 131 / 18 / 133, named by the relative colour", async () => {
    const f = await floorOfTheme({ colors: { brand: { ladder: "#6d28d9", live: true } } }, CSS);
    expect(f).toMatchObject({ chrome: 131, safari: 18, firefox: 133, by: { chrome: "relative colour", safari: "relative colour", firefox: "relative colour" } });
  });
  it("a live scale alone is round() and pow(): Chrome 125, Safari 15.4 (the base), Firefox 118", async () => {
    const f = await floorOfTheme({ layout: { sizes: { base: 240, scale: { curve: "modular", ratio: "perfect-fifth", steps: ["xs", "sm", "md"], anchor: "sm", precision: 0 }, live: true } } }, CSS);
    expect(f).toMatchObject({ chrome: 125, safari: 15.4, firefox: 118, by: { chrome: "round()", safari: "base", firefox: "round()" } });
    expect(f?.features.map((x) => x.name)).toEqual(["round()", "pow()"]);
  });
  it("forced-colors raises Safari to 16.4 by forced-colors", async () => {
    const f = await floorOfTheme({ ...TOKENS, components: { box: { css: { color: "red" }, when: [{ if: { env: ["forced-colors"] }, css: { color: "CanvasText" } }] } } }, CSS);
    expect(f?.safari).toBe(16.4);
    expect(f?.by.safari).toBe("forced-colors");
  });
  it("the worked example (forcedColors on, as the golden's config) is Safari 16.4 by forced-colors, the rest base", async () => {
    const worked = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
    const r = await build(worked as never, { prefix: "df", adapters: [{ use: "css", forcedColors: true }] } as never, { adapters: { css } } as never);
    expect(r.summary?.floor).toEqual(floorOf(r.outputs["css"] as never));
    expect(r.summary?.floor).toMatchObject(WORKED);
  });
  it("the JSON carries every detected feature, a tie shows in features while by names one", async () => {
    const f = await floorOfTheme({ ...TOKENS, components: { box: { css: { color: "red" }, when: [{ if: { env: ["forced-colors"] }, css: { color: "CanvasText" } }], at: { md: { css: { color: "blue" } } } } }, breakpoints: { md: 768 } }, CSS);
    expect(f?.by.safari).toBe("range media");
    expect(f?.features).toEqual([{ name: "range media", chrome: 104, safari: 16.4, firefox: 63 }, { name: "forced-colors", chrome: 89, safari: 16.4, firefox: 89 }]);
  });
  it("a build with no CSS-family instance has no floor", async () => {
    const r = await build({ format: 2, ...TOKENS } as never, { adapters: [] } as never);
    expect(r.summary?.floor).toBeUndefined();
  });
});

describe("floorOf: detection from the printed text", () => {
  it("reads only `.css` files, and not a comment; no .css file is no floor", () => {
    expect(floorOf({ "derivations.js": "Math.pow(2, 3); round(1)", "theme.css": "/* @container x, :has(a), oklch(from red l c h) */ :root { --a: 1; }" })).toEqual(BASE);
    expect(floorOf({ "a.scss": "$a: 1;", "b.json": "{}" })).toBeUndefined();
  });
  it("a string or url() is not read: content text and a path holding function-like text are the base", () => {
    expect(floorOf({ "a.css": '.a::before { content: ":has(x) round(1) @container"; } .b { background: url("x:dir(rtl) round(1).png"); } .c { font-family: \'pow(2, 3)\'; }' })).toEqual(BASE);
  });
  it("the container shorthand and its longhands count as containers; a custom name or a property ending in `round(` does not", () => {
    expect(floorOf({ "a.css": ".a { container: x / inline-size; }" })!.by.safari).toBe("containers");
    expect(floorOf({ "a.css": ".a { container-type: inline-size; }" })!.by.safari).toBe("containers");
    expect(floorOf({ "a.css": ".a { --my-round: 1; width: around(1px); height: calc(1px * 2); background: var(--pow); }" })).toEqual(BASE);
    expect(floorOf({ "a.css": ".a { width: round(10.4px, 1px); }" })!.by.chrome).toBe("round()");
    expect(floorOf({ "a.css": ".a { width: x-round(1px); }" })).toEqual(BASE);
  });
  it("a plain feature query (`width: 10px`, `prefers-color-scheme`) is not a range", () => {
    expect(floorOf({ "a.css": "@media (prefers-color-scheme: dark) { :root { --a: 1; } } @media (hover: hover) { a { color: red; } }" })).toEqual(BASE);
  });
  it("relative colour in any colour space is detected", () => {
    expect(floorOf({ "a.css": ":root { --a: rgb(from var(--b) r g b / 50%); }" })!.by.chrome).toBe("relative colour");
  });
  it(":dir(), :user-invalid and :popover-open each raise the lines the printed selector needs", () => {
    expect(floorOf({ "a.css": ".a:where(:dir(rtl)) { color: red; }" })).toMatchObject({ chrome: 120, safari: 16.4, firefox: 113, by: { chrome: ":dir()", safari: ":dir()", firefox: "base" } });
    expect(floorOf({ "a.css": ".a:where(:user-invalid) { color: red; }" })).toMatchObject({ chrome: 119, safari: 16.5, firefox: 113 });
    expect(floorOf({ "a.css": ".a:where([open], :popover-open) { color: red; }" })).toMatchObject({ chrome: 114, safari: 17, firefox: 125, by: { firefox: ":popover-open" } });
  });
  it("a tie keeps the first feature in the table's order (range media before forced-colors) and both are in features", () => {
    const f = floorOf({ "a.css": "@media (forced-colors: active) { a { color: red; } } @media (width >= 10px) { a { color: red; } }" })!;
    expect(f.by.safari).toBe("range media");
    expect(f.features.map((x) => x.name)).toEqual(["range media", "forced-colors"]);
  });
  it("the table lists each feature once, and each row raises a line above the base or is a container query", () => {
    expect(new Set(FLOOR_FEATURES.map((f) => f.name)).size).toBe(FLOOR_FEATURES.length);
    for (const f of FLOOR_FEATURES) expect(f.needs.chrome > FLOOR_BASE.chrome || f.needs.safari > FLOOR_BASE.safari || f.needs.firefox > FLOOR_BASE.firefox, f.name).toBe(true);
  });
});

describe("every printed state member and env media has a row or is the base", () => {
  /** Members whose selector every base browser reads (Chrome 111, Safari 15.4, Firefox 113): `:focus-visible` Chrome 86, Safari 15.4, Firefox 85; `:where()` is the base; `:autofill` is Chrome 110, Safari 15, Firefox 86; the rest are older still. */
  const BASE_SELECTORS = new Set([
    ":first-child", ":last-child", ":only-child", ":nth-child(odd)", ":nth-child(even)", ":empty", ":any-link", ":visited", ":target", ":placeholder-shown", ":required", '[aria-required="true"]', ":optional", ":autofill", ":hover", ":focus",
    ":focus-visible", ":focus-within", ":active", '[aria-current]:not([aria-current="false"])', ":checked", '[aria-checked="true"]', ":indeterminate", '[aria-checked="mixed"]', '[aria-selected="true"]', "option:checked",
    '[aria-expanded="true"]', "[open]", '[aria-pressed="true"]', ":invalid", '[aria-invalid]:not([aria-invalid="false"])', "[readonly]", '[aria-readonly="true"]', ":disabled", "[disabled]", '[aria-disabled="true"]',
  ]);
  const BASE_MEDIA = new Set(["@media (prefers-reduced-motion: reduce)", "@media (prefers-reduced-motion: no-preference)", "@media (prefers-contrast: more)", "@media print"]);
  const found = (text: string): string[] => FLOOR_FEATURES.filter((f) => f.test.test(text)).map((f) => f.name);
  it("every core state member's selector is a row of the table or listed as base", () => {
    const members = Object.values(CORE_STATE_MEMBERS).flat();
    expect(members.length).toBeGreaterThan(30);
    const missing = members.filter((m) => found(`.a:where(${m}) { color: red; }`).length === 0 && !BASE_SELECTORS.has(m));
    expect(missing).toEqual([]);
  });
  it("every env media is a row or listed as base; the table rows the members use exist", () => {
    const missing = Object.values(ENV_MEDIA).filter((m) => found(`${m} { a { color: red; } }`).length === 0 && !BASE_MEDIA.has(m));
    expect(missing).toEqual([]);
    expect(found(".a:where(:user-invalid)")).toEqual([":user-invalid"]);
    expect(found(".a:where([open], :popover-open)")).toEqual([":popover-open"]);
    expect(found(".a:where(:dir(rtl))")).toEqual([":dir()"]);
  });
  it("the lists are tight: no base entry is something a row detects", () => {
    for (const m of BASE_SELECTORS) expect(found(`.a:where(${m})`), m).toEqual([]);
    for (const m of BASE_MEDIA) expect(found(`${m} { a { color: red; } }`), m).toEqual([]);
  });
});
