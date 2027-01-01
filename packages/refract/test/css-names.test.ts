// A misspelled CSS property fails the build (M2.6.T1.S6): the generated list, the rule, every place a theme writes a property name, and the config's way out.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import { cssNameProblem, cssNames } from "../src/core/model/css-names";
// @ts-expect-error a build script, no types
import { names, source } from "../scripts/gen-css-names.mjs";

type R = Record<string, unknown>;
const found = async (theme: R, config: R = {}): Promise<string[]> => {
  const r = await build({ format: 2, ...theme } as never, { adapters: [], ...config } as never);
  return r.messages.filter((m) => /-property$/.test(m.code) || m.level === "error").map((m) => `${m.level} ${m.code} ${m.path}`);
};
const box = (css: R): R => ({ components: { box: { css } } });

describe("the list", () => {
  it("is csstype's, and not stale (node scripts/gen-css-names.mjs writes it)", () => {
    expect(readFileSync(new URL("../src/core/model/css-names.generated.ts", import.meta.url), "utf8")).toBe(source());
    expect([...cssNames()].sort()).toEqual(names());
    for (const n of ["border", "borderBlock", "borderBlockColor", "d", "x", "cx", "all", "zIndex"]) expect(cssNames().has(n), n).toBe(true);
  });
  it("ships no dependency", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { dependencies?: R };
    expect(pkg.dependencies ?? {}).toEqual({});
  });
});

describe("the rule", () => {
  it("a near name is an error with the name it means; the way out is in the message", () => {
    expect(cssNameProblem("colr")).toEqual({
      code: "name.misspelled-property",
      problem: '"colr" is not a CSS property',
      fix: 'did you mean "color"? Or if it is new, add it to the config: cssProperties: ["colr"]',
    });
    for (const [typo, real] of [["backgroud", "background"], ["paddingLef", "paddingLeft"], ["zindex", "zIndex"], ["boderRadius", "borderRadius"], ["dislpay", "display"]]) expect(cssNameProblem(typo!)?.fix, typo).toContain(`did you mean "${real}"?`);
  });
  it("a name near none is a warning", () => {
    expect(cssNameProblem("quantumSpin")).toEqual({
      code: "name.unknown-property",
      problem: '"quantumSpin" is not a CSS property Refract knows',
      fix: 'check it, or if it is new, add it to the config: cssProperties: ["quantumSpin"]',
    });
  });
  it("new properties csstype has not got yet, and native ones, are warnings and not typos", () => {
    for (const n of ["itemFlow", "lineFitEdge", "textGrow", "paddingHorizontal", "elevation", "tintColor"]) expect(cssNameProblem(n)?.code, n).toBe("name.unknown-property");
  });
  it("known, prefixed and listed names pass; a listed name is a name a typo can be near", () => {
    for (const n of ["color", "WebkitFontSmoothing", "WebkitMadeUp", "MozOsxFontSmoothing", "OTransition", "msOverflowStyle", "gridGap"]) expect(cssNameProblem(n), n).toBeUndefined();
    expect(cssNameProblem("colr", ["colr"])).toBeUndefined();
    expect(cssNameProblem("quantumSpni", ["quantumSpin"])?.fix).toBe('did you mean "quantumSpin"?');
    for (const n of ["speak", "appRegion", "viewTransitionGroup"]) expect(cssNameProblem(n), n).toBeUndefined();
  });
  it("properties of one browser that csstype does not list are known, and close to another name or not", () => {
    for (const n of ["corner", "cornerTop", "cornerInlineEnd", "maskPositionX", "perspectiveOriginY", "transformOriginZ", "ruleColor", "rowRuleWidth", "cornerTopLeft", "borderTopRadius"]) expect(cssNameProblem(n), n).toBeUndefined();
  });
  it("a name of @page is an error that says so", () => {
    expect(cssNameProblem("size")).toEqual({ code: "name.misspelled-property", problem: '"size" is for @page only', fix: "remove it" });
    for (const n of ["pageOrientation", "marks"]) expect(cssNameProblem(n)?.problem, n).toContain("is for @page");
  });
  it("a known name with an axis is a warning: that is how new properties are named", () => {
    for (const n of ["backgroundSizeX", "objectPositionY", "translateZ", "scaleX", "borderRadiusBlock", "maskSizeInline"]) expect(cssNameProblem(n)?.code, n).toBe("name.unknown-property");
    for (const n of ["backgroundRepeatX", "maskRepeatY"]) expect(cssNameProblem(n), n).toBeUndefined();
    expect(cssNameProblem("maskPositionZx")?.code).toBe("name.misspelled-property");
  });
  it("paddingX and its three sisters are habits from elsewhere: an error with the property that does it", () => {
    for (const [n, real] of [["paddingX", "paddingInline"], ["paddingY", "paddingBlock"], ["marginX", "marginInline"], ["marginY", "marginBlock"]]) expect(cssNameProblem(n!), n).toMatchObject({ code: "name.misspelled-property", fix: expect.stringContaining(`did you mean "${real}"?`) });
  });
  it("a CSS-wide keyword as a transition's property is a warning: a browser drops the transition", () => {
    for (const n of ["unset", "inherit", "initial", "revert", "revertLayer"]) expect(cssNameProblem(n, [], true), n).toEqual({ code: "name.unknown-property", problem: `"${n}" is not a property: a browser drops the whole transition`, fix: 'write "none" or "all"' });
  });
  it("the keyword's message is a transition's alone", async () => {
    const t = (property: unknown) => ({ animation: { transitions: { quick: { property, duration: 200 } } } });
    expect(await found(t("unset"))).toEqual(["warning name.unknown-property animation.transitions.quick.property"]);
    expect(await found(t(["opacity", "inherit"]))).toEqual(["warning name.unknown-property animation.transitions.quick.property[1]"]);
    expect(await found(t("none"))).toEqual([]);
    expect(cssNameProblem("initial")?.problem).not.toContain("transition");
  });
  it("one or two letters are near everything, so they are a warning; a lower-case prefix is the prefix", () => {
    expect(["z", "b", "ct"].map((n) => cssNameProblem(n)?.code)).toEqual(Array(3).fill("name.unknown-property"));
    expect([cssNameProblem("webkitLineClamp")?.fix, cssNameProblem("mozAppearance")?.fix]).toEqual(['did you mean "WebkitLineClamp"?', 'did you mean "MozAppearance"?']);
  });
});

describe("where a theme writes a property name", () => {
  const places: [string, R, string][] = [
    ["a component", box({ colr: "red" }), "components.box.css.colr"],
    ["a part", { components: { box: { parts: { root: { css: { colr: "red" } } } } } }, "components.box.parts.root.css.colr"],
    ["a state", { components: { box: { states: { hover: { css: { colr: "red" } } } } } }, "components.box.states.hover.css.colr"],
    ["a breakpoint", { breakpoints: { md: 700 }, components: { box: { at: { md: { css: { colr: "red" } } } } } }, "components.box.at.md.css.colr"],
    ["a when entry", { components: { box: { when: [{ if: { state: "hover" }, css: { colr: "red" } }] } } }, "components.box.when[0].css.colr"],
    ["a pseudo-element", { components: { box: { parts: { root: { pseudo: { before: { css: { content: '""', colr: "red" } } } } } } } }, "components.box.parts.root.pseudo.before.css.colr"],
    ["a mixin", { components: { mixins: { flat: { css: { colr: "red" } } } } }, "components.mixins.flat.css.colr"],
    ["a global element", { globals: { elements: { a: { css: { colr: "red" } } } } }, "globals.elements.a.css.colr"],
    ["a keyframe step", { animation: { keyframes: { fade: { from: { opacty: 0 }, to: { opacity: 1 } } } } }, "animation.keyframes.fade.from.opacty"],
    ["a transition", { animation: { transitions: { quick: { property: "colr", duration: 200 } } } }, "animation.transitions.quick.property"],
    ["a transition's list", { animation: { transitions: { quick: { property: ["opacity", "colr"], duration: 200 } } } }, "animation.transitions.quick.property[1]"],
    ["a brand", { animation: { transitions: { quick: { property: "color", duration: 200 } } }, brands: { acme: { animation: { transitions: { quick: { property: "colr", duration: 200 } } } } } }, "brands.acme.animation.transitions.quick.property"],
    ["a child theme", { extends: { format: 2, components: { box: { css: { color: "red" } } } }, components: { box: { css: { colr: "red" } } } }, "components.box.css.colr"],
  ];
  for (const [what, theme, path] of places) it(what, async () => expect(await found(theme)).toEqual([`error name.misspelled-property ${path}`]));

  it("an at-rule in globals.elements has descriptors of its own, which are not read as properties", async () => {
    const elements = {
      "@page": { css: { size: "A4 landscape", margin: "1cm", marks: "crop" } },
      "@page :first": { css: { size: "A4", pageOrientation: "upright" } },
      "@font-face": { css: { src: "url(x.woff2)", fontDisplay: "swap" } },
      "@property --x": { css: { syntax: "'<length>'", inherits: "false", initialValue: "0px" } },
      "@view-transition": { css: { navigation: "auto" } },
    };
    expect(await found({ globals: { elements } })).toEqual([]);
    expect(await found({ globals: { elements: { ...elements, a: { css: { size: "A4" } } } } })).toEqual(["error name.misspelled-property globals.elements.a.css.size"]);
    // a container query is no at-rule of the theme's: its css is an element's
    expect(await found({ containers: { page: { sizes: { md: 400 } } }, components: { page: { container: true, css: {} }, box: { at: { "@page/md": { css: { size: "1px" } } } } } })).toContain('error name.misspelled-property components.box.at["@page/md"].css.size');
  });
  it("a utility family's properties are its own names, which the family checks", async () => {
    const r = await build({ format: 2, layout: { spacing: { base: 4, scale: { sm: 2 } } }, utilities: { spacing: { include: { properties: ["p", "px", "paddin"] } } } } as never, { adapters: [] } as never);
    expect(r.messages.filter((m) => /-property$/.test(m.code))).toEqual([]);
  });
  it("all, a custom property and a vendor prefix stay as they were", async () => {
    expect(await found({ animation: { transitions: { a: { property: "all", duration: 200 }, b: { property: "--spin", duration: 200 }, c: { property: ["--spin", "opacity"], duration: 200 } } } })).toEqual([]);
    expect(await found({ components: { box: { vars: { gap: "8px" }, css: { WebkitLineClamp: 2, gap: { local: "gap" } } } } })).toEqual([]);
    expect(await found(box({ "--gap": "8px" }))).toEqual(["error name.custom-property components.box.css.--gap"]);
  });
});

describe("the config's cssProperties", () => {
  it("lets a new name through, near a known one or not, in a brand too", async () => {
    const quick = (property: string) => ({ animation: { transitions: { quick: { property, duration: 200 } } } });
    const theme = { ...box({ colr: "red", itemFlow: "red" }), ...quick("color"), brands: { acme: quick("colr") } };
    expect(await found(theme)).toEqual(["error name.misspelled-property components.box.css.colr", "warning name.unknown-property components.box.css.itemFlow", "error name.misspelled-property brands.acme.animation.transitions.quick.property"]);
    expect(await found(theme, { cssProperties: ["colr", "itemFlow"] })).toEqual([]);
  });
  it("messages can silence the warning, and not the error", async () => {
    expect(await found(box({ quantumSpin: 1 }), { messages: { "name.unknown-property": "off" } })).toEqual([]);
    expect((await found(box({ colr: "red" }), { messages: { "name.misspelled-property": "off" } }))).toEqual(['error config.message-level messages["name.misspelled-property"]']);
  });
  it("takes camelCase names only", async () => {
    expect((await found(box({ color: "red" }), { cssProperties: ["rule-color"] }))).toEqual(["error shape.pattern cssProperties[0]"]);
  });
});
