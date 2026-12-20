// M1.T6.S4 (step 164): the forced-colors fix derived from the composed part rules (A0004.7, A0007.6; step 159 §4: E1-E13, D13, D14, D15, D19), restating 0.1's `forced-colors.test.ts`.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import postcss from "postcss";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { defineAdapter } from "@theme-registry/refract/adapter";
import type { Core, ThemeModel } from "@theme-registry/refract/adapter";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { forcedColorsFixes } from "../src/forced-colors.ts";
import { strategyResult } from "../src/strategy.ts";
import type { StrategyResult } from "../src/strategy.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ws = (s: string): string => s.replace(/\s+/g, " ").trim();
async function built(theme: R, prefix = "df", config: R = {}): Promise<{ model: ThemeModel; core: Core }> {
  let model: ThemeModel | undefined;
  let core: Core | undefined;
  const spy = defineAdapter({ ...css, print: (m, c, ctx) => ((model = m), (core = c), css.print(m, c, ctx)) });
  const r = await build({ format: 2, ...theme } as never, { prefix, adapters: ["css"], ...config } as never, { adapters: { css: spy } } as never);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return { model: model!, core: core! };
}
const result = (b: { model: ThemeModel; core: Core }, forcedColors: boolean | undefined, rootSize?: number, prefix = "df"): StrategyResult =>
  strategyResult(b.model, b.core, { prefix, ...(rootSize !== undefined && { rootSize }), options: forcedColors === undefined ? {} : { forcedColors } });
const text0 = (e: any): string => (e.value.kind === "length" ? `${e.value.value}${e.value.unit}` : String(e.value.value)); // eslint-disable-line @typescript-eslint/no-explicit-any
const text = (e: any): string => (e.value.kind === "length" ? `${e.value.value}${e.value.unit}` : String(e.value.value)); // eslint-disable-line @typescript-eslint/no-explicit-any
/** The derived rules as `selector { declarations }` in print order, one string for each selector list. */
const fixes = (res: StrategyResult): string[] =>
  res.rules.filter((r) => r.derived !== undefined).map((r) => `${r.selectors.map((s) => ws(s.selector)).join(", ")} { ${r.rule.declarations.map((d) => `${d.property}: ${text(d.value)}`).join("; ")} }`);
/** A one-part component with the given `css`, `states` and `when`. */
const part = (root: R, extra: R = {}): R => ({ ...extra, components: { b: { parts: { root: { element: "button", ...root } } } } });
const fixOf = async (theme: R, rootSize?: number): Promise<string[]> => fixes(result(await built(theme), true, rootSize));
const C = { ref: "colors.ink" };
const W = { ref: "colors.white" };
const ring = (extra: R = {}): R => ({ colors: { ink: "#1c7ed6", white: "#ffffff" }, effects: { shadow: { focus: { offsetX: 0, offsetY: 0, blur: 0, spread: 3, color: C }, thin: { offsetX: 0, offsetY: 0, blur: 0, spread: 2, color: C }, gap: [{ offsetX: 0, offsetY: 0, blur: 0, spread: 2, color: W }, { offsetX: 0, offsetY: 0, blur: 0, spread: 4, color: C }], flat: { offsetX: 0, offsetY: 2, blur: 4, spread: 0, color: C } } }, ...extra });
const REF = (name: string): R => ({ ref: `effects.shadow.${name}` });
const shadow = (name: string): R => ({ boxShadow: REF(name) });
const colors = { colors: { accent: "#703acb", ink: "#1c7ed6", clear: "rgb(0 0 0 / 0)" } };

describe("T6.S4: the focus ring (E4-E7), 0.1's forced-colors.test.ts restated", () => {
  it("a ring drawn with a box-shadow gets an outline as wide as its spread (3px); its `outline: none` does not count", async () => {
    const out = await fixOf(part({ states: { focusVisible: { css: { ...shadow("focus"), outline: "none" } } } }, ring()));
    expect(out).toEqual([".df-b:where(:focus-visible) { outline: 3px solid transparent; outlineOffset: 0 }"]);
  });
  it("a spread that is not known (a text shadow) is 2px; the entry's own `focus` and `focusWithin` count too", async () => {
    expect(await fixOf(part({ states: { focus: { css: { boxShadow: "0 0 0 2px blue" } } } }))).toEqual([".df-b:where(:focus) { outline: 2px solid transparent; outlineOffset: 0 }"]);
    expect((await fixOf(part({ states: { focusWithin: { css: { boxShadow: "0 0 0 2px blue" } } } }))).length).toBe(1);
  });
  it("`has(focusVisible)` is a focus rule: 2px for the thin ring, and it keeps E4 before E8 (a `:has()` prints a pseudo-class)", async () => {
    const out = await fixOf(part({ when: [{ if: { has: { state: "focusVisible" } }, css: shadow("thin") }] }, ring()));
    expect(out).toEqual([expect.stringContaining("outline: 2px solid transparent; outlineOffset: 0")]);
    expect(out[0]).toContain(":has(");
  });
  it("the entry's own outline-offset is kept (2px)", async () => {
    const out = await fixOf(part({ states: { focusVisible: { css: { ...shadow("thin"), outlineOffset: "2px" } } } }, ring()));
    expect(out).toEqual([".df-b:where(:focus-visible) { outline: 2px solid transparent; outlineOffset: 2px }"]);
  });
  it("a ring with a gap: the widest layer (4px)", async () => {
    expect(await fixOf(part({ states: { focusVisible: { css: shadow("gap") } } }, ring()))).toEqual([".df-b:where(:focus-visible) { outline: 4px solid transparent; outlineOffset: 0 }"]);
  });
  it("D14: a rem spread prints as written and compares by the root size (0.25rem is 4px at 16, so it beats a 3px layer; at 8 it is 2px, so it does not); em counts 16", async () => {
    const b = await built(part({ states: { focusVisible: { css: { color: "red" } } } }));
    const layer = (spread: R): R => ({ offsetX: lit(0), offsetY: lit(0), blur: lit(0), spread: { kind: "literal", value: spread }, color: { kind: "literal", value: { kind: "string", value: "red" } } });
    const lit = (n: number): R => ({ kind: "literal", value: { kind: "length", value: n, unit: "px" } });
    const withShadow = (layers: R[]) => b.core.compose(b.model).map((r) => (r.condition.state?.all?.includes("focusVisible") ? { ...r, declarations: [{ property: "boxShadow", value: { kind: "struct", valueKind: "shadow", layers }, source: "x" }] } : r));
    const width = (layers: R[], rootSize?: number): string[] => forcedColorsFixes(b.model, b.core, withShadow(layers) as never, { prefix: "df", ...(rootSize !== undefined && { rootSize }) }).map((f) => text(f.rule.declarations[0]!.value));
    const rem = { kind: "length", value: 0.25, unit: "rem" };
    const three = { kind: "length", value: 3, unit: "px" };
    expect(width([layer(three), layer(rem)])).toEqual(["0.25rem solid transparent"]);
    expect(width([layer(three), layer(rem)], 8)).toEqual(["3px solid transparent"]);
    expect(width([layer({ kind: "length", value: 0.25, unit: "em" })])).toEqual(["0.25em solid transparent"]);
    expect(width([layer({ kind: "length", value: -2, unit: "px" }), layer({ kind: "length", value: 0, unit: "px" })])).toEqual(["2px solid transparent"]);
    expect(width([{ ...layer(three), inset: { kind: "literal", value: { kind: "string", value: "inset" } } }])).toEqual(["3px solid transparent"]);
  });
  it("nothing with `outlineStyle: solid`, or with no (painting) box-shadow", async () => {
    expect(await fixOf(part({ states: { focusVisible: { css: { ...shadow("focus"), outlineStyle: "solid" } } } }, ring()))).toEqual([]);
    expect(await fixOf(part({ states: { focusVisible: { css: { color: "red" } } } }))).toEqual([]);
    expect(await fixOf(part({ states: { focusVisible: { css: { boxShadow: "none" } } } }))).toEqual([]);
  });
});

describe("T6.S4: the edge (E9) and what leaves a rule alone (E1, E2, E3, E8)", () => {
  const edge = [".df-b { outline: 1px solid transparent; outlineOffset: -1px }"];
  it("a background with no border or outline gets the edge", async () => {
    expect(await fixOf(part({ css: { background: "red" } }))).toEqual(edge);
  });
  it("an attribute state (`pressed`, `aria-pressed`) gets the edge", async () => {
    const out = await fixOf(part({ css: { color: "red" }, states: { pressed: { css: { backgroundColor: "red" } } } }));
    expect(out).toEqual([expect.stringMatching(/^\.df-b:where\(.*aria-pressed.*\) \{ outline: 1px solid transparent; outlineOffset: -1px \}$/)]);
  });
  it("`border: none` does not count as a border", async () => {
    expect(await fixOf(part({ css: { background: "red", border: "none" } }))).toEqual(edge);
  });
  it("nothing with `border: 1px solid transparent`, with `borderTopWidth`, for a transparent background (a word, a token of alpha 0), or under hover", async () => {
    expect(await fixOf(part({ css: { background: "red", border: "1px solid transparent" } }))).toEqual([]);
    expect(await fixOf(part({ css: { background: "red", borderTopWidth: "1px" } }))).toEqual([]);
    expect(await fixOf(part({ css: { background: "transparent" } }))).toEqual([]);
    expect(await fixOf(part({ css: { background: { ref: "colors.clear" } } }, colors))).toEqual([]);
    expect(await fixOf(part({ css: { background: { ref: "colors.accent" } } }, colors))).toEqual(edge);
    expect(await fixOf(part({ css: { color: "red" }, states: { hover: { css: { background: "red" } } } }))).toEqual([]);
  });
  it("a painting outline on the rule gets nothing (E3); a part under a media query, a container or `at` is left alone (E1)", async () => {
    expect(await fixOf(part({ css: { background: "red", outline: "2px solid" } }))).toEqual([]);
    expect(await fixOf(part({ css: { color: "red" }, when: [{ if: { at: "md" }, css: { background: "red" } }] }, { breakpoints: { md: 768 } }))).toEqual([]);
  });
  it("globals and structures are left alone (D15)", async () => {
    const b = await built({ colors: { x: "#ff0000" }, globals: { elements: { body: { css: { background: "red" } } } }, layout: { columns: { size: 2 } } });
    expect(fixes(result(b, true))).toEqual([]);
  });
});

describe("T6.S4: D19, the edge test reads the entries that apply together", () => {
  it("a part with no border whose `pressed` entry sets a background gets an edge on that entry; with `border` on its base, none", async () => {
    const withoutBorder = await fixOf(part({ css: { color: "red" }, states: { pressed: { css: { background: "red" } } } }));
    expect(withoutBorder.length).toBe(1);
    expect(await fixOf(part({ css: { border: "1px solid transparent" }, states: { pressed: { css: { background: "red" } } } }))).toEqual([]);
  });
  it("the golden button gets only its focus ring (expected/full/theme.css:540-556): its pressed and kind entries set a background, its base a border", async () => {
    const theme = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
    const res = result(await built(theme), true);
    const want = fixes(res);
    expect(want).toEqual([".df-button:where(:focus-visible) { outline: 3px solid transparent; outlineOffset: 0 }"]);
    const ruleKeys = res.rules.filter((r) => r.derived !== undefined).flatMap((r) => r.selectors.map((s) => `${r.layer}|${s.wrappers.join(" > ")}|${ws(s.selector)}`));
    const text = readFileSync(golden("expected", "css-components", "components", "button.css"), "utf8");
    const gold: string[] = [];
    postcss.parse(text).walkRules((rule) => {
      if ((rule.parent as postcss.AtRule | undefined)?.params === "(forced-colors: active)") gold.push(`refract.env.parts|@media (forced-colors: active)|${ws(rule.selector)}`);
    });
    expect(ruleKeys).toEqual(gold);
    const goldDecls: string[] = [];
    postcss.parse(text).walkRules((rule) => {
      if ((rule.parent as postcss.AtRule | undefined)?.params === "(forced-colors: active)") goldDecls.push(rule.nodes.map((n) => (n as postcss.Declaration).prop + ": " + (n as postcss.Declaration).value).join("; "));
    });
    expect(res.rules.filter((r) => r.derived !== undefined).map((r) => r.rule.declarations.map((d) => `${d.property.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}: ${text0(d.value)}`).join("; "))).toEqual(goldDecls);
  });
});

describe("T6.S4: 0.1's BLOCK fixture rebuilt: edges first, rings last", () => {
  const theme = {
    colors: { accent: "#703acb", ring: "#1c7ed6" },
    effects: { shadow: { focus: { offsetX: 0, offsetY: 0, blur: 0, spread: 3, color: { ref: "colors.ring" } } } },
    components: {
      button: { parts: { root: { element: "button", css: { background: { ref: "colors.accent" }, border: "1px solid transparent" }, states: { focusVisible: { css: { boxShadow: { ref: "effects.shadow.focus" }, outline: "none" } }, pressed: { css: { background: { ref: "colors.ring" } } } } } } },
      badge: { parts: { root: { element: "span", css: { background: { ref: "colors.accent" } } }, dot: { element: "span", css: { width: "6px" }, when: [{ if: { within: { part: "root", state: "hover" } }, css: { background: { ref: "colors.ring" } } }] } } },
      switch: { parts: { root: { element: "span", css: { display: "inline-flex" } }, track: { element: "span", css: { border: "1px solid" }, when: [{ if: { within: { part: "root", has: { state: "focusVisible" } } }, css: { boxShadow: { ref: "effects.shadow.focus" } } }] } } },
    },
  };
  it("the badge's edge first (not the pressed button: its base has a border, D19; not the dot under `within(root/hover)`, E8); then the button's ring and the switch track's (rings last, one cascade key each); each as a forced-colors rule of refract.env.parts", async () => {
    const res = result(await built(theme), true);
    const all = res.rules.filter((r) => r.derived !== undefined);
    expect(all.map((r) => r.layer)).toEqual(["refract.env.parts", "refract.env.parts", "refract.env.parts"]);
    expect(all.every((r) => r.selectors.every((s) => s.wrappers.join() === "@media (forced-colors: active)"))).toBe(true);
    const lines = fixes(res);
    expect(lines.length).toBe(3);
    expect(lines[0]).toBe(".df-badge { outline: 1px solid transparent; outlineOffset: -1px }");
    // one cascade key each (Q948): the button's ring and the switch track's do not share a list
    expect(lines[1]).toBe(".df-button:where(:focus-visible) { outline: 3px solid transparent; outlineOffset: 0 }");
    expect(lines[2]).toBe(":where(.df-switch:has(:focus-visible)) .df-switch-track { outline: 3px solid transparent; outlineOffset: 0 }");
  });
  it("a focused, pressed part keeps its ring: edge groups print before ring groups, whatever the part order", async () => {
    const res = result(await built({ ...theme, components: { a: (theme.components as R)["button"], ...theme.components } }), true);
    const kinds = res.rules.filter((r) => r.layer === "refract.env.parts").map((r) => r.derived);
    expect(kinds).toEqual([...kinds].sort((x, y) => (x === "edge" ? 0 : 1) - (y === "edge" ? 0 : 1)));
  });
  it("identical bodies share a selector list (the two edges of two parts)", async () => {
    const res = result(await built({ components: { a: { parts: { root: { element: "i", css: { background: "red" } } } }, c: { parts: { root: { element: "i", css: { background: "blue" } } } } } }), true);
    expect(fixes(res)).toEqual([".df-a, .df-c { outline: 1px solid transparent; outlineOffset: -1px }"]);
  });
});

describe("T6.S4: E11, E13", () => {
  it("off by default (no option, or false): the rules are the bytes of before, no fix", async () => {
    const b = await built(part({ css: { background: "red" } }));
    const without = strategyResult(b.model, b.core, { prefix: "df" }).rules;
    expect(result(b, undefined).rules).toEqual(without);
    expect(result(b, false).rules.some((r) => r.derived !== undefined)).toBe(false);
    expect(result(b, true).rules.length).toBe(without.length + 1);
    expect(fixes(result(b, false))).toEqual([]);
    expect(fixes(result(b, true)).length).toBe(1);
  });
  it("a part's own `forced-colors` entry replaces the derived declarations for the properties it sets: `outlineColor` keeps the derived width and offset, printed after them", async () => {
    const theme = part({ states: { focusVisible: { css: shadow("focus") } }, when: [{ if: { state: "focusVisible", env: "forced-colors" }, css: { outlineColor: "Highlight" } }] }, ring());
    const res = result(await built(theme), true);
    const rows = res.rules.filter((r) => (r.rule.condition.env ?? []).includes("forced-colors"));
    expect(rows.map((r) => (r.derived === undefined ? "own" : "derived"))).toEqual(["derived", "own"]);
    expect(rows[0]!.rule.declarations.map((d) => d.property)).toEqual(["outline", "outlineOffset"]);
    expect(rows[1]!.rule.declarations.map((d) => d.property)).toEqual(["outlineColor"]);
  });
  it("an own `outline` and `outlineOffset` replace both: nothing derived is printed", async () => {
    const theme = part({ states: { focusVisible: { css: shadow("focus") } }, when: [{ if: { state: "focusVisible", env: "forced-colors" }, css: { outline: "2px solid Highlight", outlineOffset: "1px" } }] }, ring());
    expect(fixes(result(await built(theme), true))).toEqual([]);
  });
});

describe("T6.S4 fix round: M1 string spreads, P1 the token printer", () => {
  const shadows = { colors: { ink: "#1c7ed6" }, effects: { shadow: { r: [{ offsetX: 0, offsetY: 0, blur: 0, spread: 3, color: C }, { offsetX: 0, offsetY: 0, blur: 0, spread: "0.25rem", color: C }] } } };
  it("M1: a string spread of a real shadow token is read: 0.25rem beats 3px at rootSize 16 (printed as written), loses at 8", async () => {
    const theme = part({ states: { focusVisible: { css: shadow("r") } } }, shadows);
    expect(await fixOf(theme)).toEqual([".df-b:where(:focus-visible) { outline: 0.25rem solid transparent; outlineOffset: 0 }"]);
    expect(await fixOf(theme, 8)).toEqual([".df-b:where(:focus-visible) { outline: 3px solid transparent; outlineOffset: 0 }"]);
  });
  it("P1: a shadow field written as a length string prints as a length in theme.css (it crashed with n.toFixed)", async () => {
    const r = await build({ format: 2, ...shadows } as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
    expect(r.messages.filter((m) => m.level === "error").map((m) => m.problem)).toEqual([]);
    expect(String((r.outputs["css"] as Record<string, string>)["theme.css"])).toMatch(/0 0 0 0\.25rem/);
  });
});

describe("T6.S4 fix round: M2 every cell of a varying declaration (Q945)", () => {
  const modes = { modes: { theme: ["light", "dark"] } };
  const dark = (css: R): R => ({ if: { mode: { theme: "dark" } }, css });
  const edge = [".df-b { outline: 1px solid transparent; outlineOffset: -1px }"];
  it("a background that paints in dark only (alpha 0 in light) gets the edge", async () => {
    const theme = part({ css: { background: { ref: "colors.fill" } } }, { ...modes, colors: { fill: { base: "rgb(0 0 0 / 0)", modes: { theme: { dark: "#ff0000" } } } } });
    expect(await fixOf(theme)).toEqual(edge);
    expect(await fixOf(part({ css: { background: "transparent" }, when: [dark({ background: "red" })] }, modes))).toEqual(edge);
  });
  it("a border counts only if it paints at the defaults: one set in dark only leaves the light edge", async () => {
    expect(await fixOf(part({ css: { background: "red" }, when: [dark({ border: "1px solid" })] }, modes))).toEqual(edge);
    expect(await fixOf(part({ css: { background: "red", border: "1px solid" }, when: [dark({ border: "none" })] }, modes))).toEqual([]);
  });
  it("the ring width is the maximum over the cells", async () => {
    const theme = part({ states: { focusVisible: { css: shadow("thin") } }, when: [{ if: { state: "focusVisible", mode: { theme: "dark" } }, css: shadow("focus") }] }, { ...modes, ...ring() });
    expect(await fixOf(theme)).toEqual([expect.stringContaining("outline: 3px solid transparent")]);
  });
});

describe("T6.S4 fix round: M3 offset expression, M4 folding, M5 grouping, L4 own entries", () => {
  it("M3: the entry's own outline-offset is reused as an expression: 2 prints 2px, a token stays a reference", async () => {
    const theme = part({ states: { focusVisible: { css: { ...shadow("thin"), outlineOffset: 2 } } } }, ring());
    expect(await fixOf(theme)).toEqual([".df-b:where(:focus-visible) { outline: 2px solid transparent; outlineOffset: 2px }"]);
    const b = await built(part({ states: { focusVisible: { css: { ...shadow("thin"), outlineOffset: { ref: "layout.spacing" } } } } }, { ...ring(), layout: { spacing: 3 } }));
    const rows = result(b, true).rules.filter((r) => r.derived === "ring");
    expect(rows[0]!.rule.declarations[1]!.value).toMatchObject({ kind: "ref", path: "layout.spacing" });
  });
  it("M4: a later non-painting value clears an earlier border: base `border` plus `pressed: { background, border: none }` gets the edge", async () => {
    expect(await fixOf(part({ css: { border: "1px solid" }, states: { pressed: { css: { background: "red", border: "none" } } } }))).toEqual([expect.stringMatching(/aria-pressed.*outline: 1px solid transparent/)]);
    expect(await fixOf(part({ css: { border: "1px solid" }, states: { pressed: { css: { background: "red" } } } }))).toEqual([]);
  });
  it("M5: identical bodies share a list only at one cascade key: a ring does not move across keys", async () => {
    const two = {
      ...ring(),
      components: {
        a: { parts: { root: { element: "i", states: { focusVisible: { css: shadow("focus") } } } } },
        x: { parts: { root: { element: "i", states: { focusWithin: { css: shadow("focus") } }, when: [{ if: { state: "focusVisible" }, css: { outline: "4px solid Highlight" } }] } } },
      },
    };
    const lines = await fixOf(two);
    expect(lines.filter((l) => l.includes("outline: 3px solid transparent")).length).toBe(2);
    expect(lines.every((l) => l.split(", ").length === 1 || !(l.includes(".df-a") && l.includes(".df-x")))).toBe(true);
    const same = await fixOf({ ...ring(), components: { a: { parts: { root: { element: "i", states: { focusVisible: { css: shadow("focus") } } } } }, x: { parts: { root: { element: "i", states: { focusVisible: { css: shadow("focus") } } } } } } });
    expect(same).toEqual([".df-a:where(:focus-visible), .df-x:where(:focus-visible) { outline: 3px solid transparent; outlineOffset: 0 }"]);
  });
  it("L4: an own forced-colors `outline` takes the derived outline and offset; an own `outlineWidth` or `outlineColor` takes neither (the cascade puts it after the derived width); an own border takes an edge whole", async () => {
    const focus = (own: R): R => part({ states: { focusVisible: { css: shadow("focus") } }, when: [{ if: { state: "focusVisible", env: "forced-colors" }, css: own }] }, ring());
    const decls = async (own: R): Promise<string[][]> => result(await built(focus(own)), true).rules.filter((r) => r.derived !== undefined).map((r) => r.rule.declarations.map((d) => d.property));
    expect(await decls({ outline: "2px solid Highlight" })).toEqual([]);
    expect(await decls({ outlineWidth: "4px" })).toEqual([["outline", "outlineOffset"]]);
    expect(await decls({ outlineOffset: "1px" })).toEqual([["outline"]]);
    expect(await decls({ outlineColor: "Highlight" })).toEqual([["outline", "outlineOffset"]]);
    const edge = (own: R): R => part({ css: { background: "red" }, when: [{ if: { env: "forced-colors" }, css: own }] });
    expect(fixes(result(await built(edge({ border: "1px solid CanvasText" })), true))).toEqual([]);
    expect(fixes(result(await built(edge({ borderWidth: "1px", borderStyle: "solid" })), true))).toEqual([]);
    // the components/13 card shape: a width and a colour with no style anywhere at the defaults draw nothing, so the edge stays and the own declarations print after it
    const card = result(await built(edge({ borderWidth: "1px", borderColor: "CanvasText" })), true);
    expect(card.rules.filter((r) => (r.rule.condition.env ?? []).includes("forced-colors")).map((r) => `${r.derived ?? "own"}:${r.rule.declarations.map((d) => d.property).join(",")}`)).toEqual(["edge:outline,outlineOffset", "own:borderWidth,borderColor"]);
    expect(fixes(result(await built(edge({ outline: "2px solid CanvasText" })), true))).toEqual([]);
    expect(fixes(result(await built(edge({ color: "CanvasText" })), true)).length).toBe(1);
  });
  it("L8: an alias with an aria member (`busy`) is an attribute state: it keeps its edge; one with a hover member does not; the plain `selected` state keeps its edge", async () => {
    const aliased = (alias: R, state: string): R => ({ states: alias, ...part({ css: { color: "red" }, states: { [state]: { css: { background: "red" } } } }) });
    expect(await fixOf(aliased({ busy: [{ aria: "busy" }] }, "busy"))).toEqual([expect.stringContaining('aria-busy="true"')]);
    expect(await fixOf(aliased({ hot: [{ state: "hover" }] }, "hot"))).toEqual([]);
    expect(await fixOf(part({ css: { color: "red" }, states: { selected: { css: { background: "red" } } } }))).toEqual([expect.stringContaining("aria-selected")]);
  });
});

describe("T6.S4: the examples build with the fix on", () => {
  const dir = [process.env["REFRACT_EXAMPLES_DIR"], join(__dirname, "../../../../../notes/scratch/subsystem-examples")].find((c) => c !== undefined && existsSync(join(c, "components")));
  const required = Boolean(process.env["CI"] ?? process.env["REFRACT_EXAMPLES_DIR"]);
  if (!dir && required) it("the examples corpus is found", () => expect.fail("the examples corpus is missing: set REFRACT_EXAMPLES_DIR"));
  const examples = dir ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) => readdirSync(join(dir, d.name)).filter((f) => /^\d\d.*\.ts$/.test(f)).map((f) => join(dir, d.name, f))) : [];
  const goldens = [golden("theme", "theme.ts"), golden("extras", "theme", "extras.ts"), golden("structures", "theme", "structures.ts")];
  const all = new Map<string, string[]>();
  it.each([...goldens, ...examples])("%s", async (file) => {
    const t = ((await import(/* @vite-ignore */ pathToFileURL(file).href)) as R)["default"];
    if (t === undefined || typeof t !== "object") return;
    let model: ThemeModel | undefined;
    let core: Core | undefined;
    const spy = defineAdapter({ ...css, print: (m, c, ctx) => ((model = m), (core = c), css.print(m, c, ctx)) });
    await build(structuredClone(t), { prefix: "df", adapters: [{ use: "css", forcedColors: true, skip: ["keyframes", "animation", "transition", "gradient"] }] } as never, { adapters: { css: spy } } as never);
    if (model === undefined || core === undefined) return;
    // a preset's states the vocabulary lacks stop the plain strategy too (layers-route.test.ts): the same failure, not the fix's
    const plain = ((): unknown => { try { return strategyResult(model!, core!, { prefix: "df" }); } catch (e) { return e; } })();
    if (plain instanceof Error) return void expect(() => strategyResult(model!, core!, { prefix: "df", options: { forcedColors: true } })).toThrow(/is not in the context.s vocabulary/);
    const res = strategyResult(model, core, { prefix: "df", options: { forcedColors: true } });
    expect(res.rules.filter((r) => r.derived !== undefined).every((r) => r.layer === "refract.env.parts" && r.selectors.every((s) => s.wrappers.at(-1) === "@media (forced-colors: active)"))).toBe(true);
    all.set(file.replace(/^.*(subsystem-examples|golden)\//, ""), res.rules.filter((r) => (r.rule.condition.env ?? []).includes("forced-colors")).map((r) => `${r.derived ?? "own"}: ${r.selectors.map((s) => ws(s.selector)).join(", ")} { ${r.rule.declarations.map((d) => d.property).join(", ")} }`));
  });
  it("the examples the spec names build with the fix on: components/13 (the card's own forced-colors border stays), components/20 (the field root's own colour), build-config/02 (the instance option) and 13; borders/12 and 16 (their mixin's outline needs no fix)", () => {
    if (all.size === 0) return;
    const e = (k: string): string[] => all.get(k) ?? [];
    expect(e("components/13-modes-and-env.ts")).toContain("own: .df-card { borderWidth, borderColor }");
    expect(e("components/13-modes-and-env.ts").some((l) => l.startsWith("edge: ") && l.includes(".df-card"))).toBe(true);
    expect(e("components/20-beast-mode.ts")).toContain("own: .df-field { borderColor }");
    expect(e("build-config/02-prefix-and-an-adapter-option.ts").some((l) => l.startsWith("edge: .df-button"))).toBe(true);
    expect([...all.keys()]).toEqual(expect.arrayContaining(["borders/12-outlines-and-focus.ts", "borders/16-beast-mode.ts", "build-config/13-accessibility-and-output.ts"]));
  });
  it("build-config/13 with no option prints no fix (off by default)", async () => {
    if (!dir) return;
    const t = ((await import(/* @vite-ignore */ pathToFileURL(join(dir, "build-config", "13-accessibility-and-output.ts")).href)) as R)["default"];
    expect(fixes(result(await built(structuredClone(t)), undefined))).toEqual([]);
  });
});
