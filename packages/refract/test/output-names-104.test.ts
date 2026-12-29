// Step 104 (M2.1.T1.S5b): every other name the SCSS and styled-components outputs spell is reserved in core, in every build.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { RESERVED } from "../src/core/grammar/names";
import { SC_EXPORT_NAMES, SCSS_FUNCTION_NAMES, SCSS_MIXIN_NAMES, SCSS_VARIABLE_NAMES } from "../src/core/grammar/reserved-names";
import { createBuild, defineSubsystem, token } from "../src/core/index";
import type { Subsystem } from "../src/core/index";
import { checkTokenVariableNames } from "../src/core/model/output-names";
import { reservedComponentName, SC_EXPORT_MET, scExports } from "../src/core/model/reserved-component-names";
import * as adapter from "../src/adapter";
import * as query from "../src/query";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const base: R = { format: 2, colors: { ink: "#111111" } };
const errs = async (extra: R, config: RefractConfig = NONE): Promise<string[]> =>
  (await build({ ...base, ...extra }, config)).messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`);
const first = async (extra: R) => (await build({ ...base, ...extra }, NONE)).messages.find((m) => m.level === "error");
const comp = (name: string, parts?: R): R => ({ components: { [name]: parts ? { parts } : { css: { color: "red" } } } });

describe("104. the closed SCSS member list", () => {
  it("is the ADR's list", () => {
    expect([...SCSS_VARIABLE_NAMES]).toEqual(["tokens", "tokens-static", "scopes-static", "breakpoints", "queries", "containers", "modes", "states", "keyframes", "typography"]);
    expect([...SCSS_FUNCTION_NAMES]).toEqual(["token", "value", "alpha", "mix", "keyframe"]);
    expect([...SCSS_MIXIN_NAMES]).toEqual(["media-up", "media-down", "media-between", "media-only", "container-up", "container-down", "establish", "mode", "state", "typography"]);
    expect([...SC_EXPORT_NAMES]).toEqual(["GlobalStyle", "globalStyles", "theme", "vars", "scope", "portalProps", "media", "container", "mode", "state", "alpha", "mix", "mixins", "LAYERS", "overridesClass", "instanceClass", "Theme", "Vars", "providerTheme"]);
  });
  it("the exports a component's name can meet are the closed list's capitalised names and the fragment `globalStyles` (the query entry ships only these)", () => {
    expect([...SC_EXPORT_MET].sort()).toEqual(SC_EXPORT_NAMES.filter((n) => /^[A-Z]/.test(n) || n === "globalStyles").sort());
  });
  it("every row has a why", () => {
    for (const k of ["scssVariable", "scssMember", "scExport"] as const) expect(RESERVED[k].why).not.toBe("");
  });
});

describe("104. a token variable named like an SCSS variable", () => {
  it("is name.reserved at the token, with the why (every member; Sass reads _ as -)", () => {
    for (const n of SCSS_VARIABLE_NAMES) {
      const ms = checkTokenVariableNames([{ name: `--df-${n.replace(/-/g, "_")}`, source: `x.${n}` }, { name: `--df-${n}-x`, source: "x.near" }], "df");
      expect(ms.map((m) => `${m.code} ${m.path}`)).toEqual([`name.reserved x.${n}`]);
      expect(ms[0]!.problem).toContain("the SCSS module's own variable");
      expect(ms[0]!.fix).toContain("this holds in every build, so adding an adapter later never breaks the theme");
    }
  });
  it("without a prefix the same", () => {
    expect(checkTokenVariableNames([{ name: "--modes", source: "m" }], "").map((m) => m.path)).toEqual(["m"]);
    expect(checkTokenVariableNames([{ name: "--df-modes", source: "m" }], "")).toEqual([]);
  });
  it("a build of a theme whose tokens print near-miss names passes", async () => {
    expect(await errs({ colors: { ink: "#111111", tokenset: "#000", typographyx: "#222" } })).toEqual([]);
  });
  it("the build wires the rule: a custom subsystem with no namespace whose token prints --queries is name.reserved (deleting the call in the tokens stage fails this)", async () => {
    const tk = { path: "queries", kind: "number", value: { kind: "literal", value: { kind: "number", value: 1 } }, overrides: [], rawPath: "queries" };
    const sub = defineSubsystem({ key: "queries", schema: { a: token("number") }, tokens: () => [tk] } as never) as Subsystem;
    const near = defineSubsystem({ key: "queriesx", schema: { a: token("number") }, tokens: () => [{ ...tk, path: "queriesx", rawPath: "queriesx" }] } as never) as Subsystem;
    const ms = (await createBuild([sub])({ format: 2, queries: { a: 1 } }, NONE)).messages.filter((m) => m.code === "name.reserved");
    expect(ms.map((m) => `${m.level} ${m.path}`)).toEqual(["error queries"]);
    expect(ms[0]!.problem).toContain("the SCSS module's own variable");
    expect((await createBuild([near])({ format: 2, queriesx: { a: 1 } }, NONE)).messages.filter((m) => m.level === "error")).toEqual([]);
  });
});

describe("104. a component or part named like an SCSS mixin or function", () => {
  it("a component named mode, state, establish or typography is name.reserved at the component, with an example fix", async () => {
    for (const n of ["mode", "state", "establish", "typography"]) {
      expect(await errs(comp(n))).toEqual([`name.reserved components.${n}`]);
    }
    const m = await first(comp("mode"));
    expect(m!.problem).toContain("the SCSS module's own mixin");
    expect(m!.fix).toContain('e.g. "mode-ui"');
    expect(m!.fix).toContain("adding an adapter later never breaks the theme");
  });
  it("a component named like an SCSS function (token, value, alpha, mix, keyframe) is free: Sass keeps functions and mixins apart", async () => {
    for (const n of SCSS_FUNCTION_NAMES) if (!(SCSS_MIXIN_NAMES as readonly string[]).includes(n)) expect(await errs(comp(n))).toEqual([]);
    expect(reservedComponentName("token")).toEqual([]);
  });
  it("a component media with a part up (media-up) is name.reserved at the part; part down, between, only too", async () => {
    for (const p of ["up", "down", "between", "only"]) expect(await errs(comp("media", { root: { css: { color: "red" } }, [p]: { css: { color: "blue" } } }))).toEqual([`name.reserved components.media.parts.${p}`]);
    expect(await errs(comp("container", { root: { css: { color: "red" } }, up: { css: { color: "blue" } } }))).toEqual(["name.reserved components.container.parts.up"]);
  });
  it("kebab, camel and snake spellings are the same name (media-up, mediaUp, media_up as a component)", async () => {
    for (const n of ["media-up", "mediaUp", "media_up"]) expect(await errs(comp(n))).toEqual([`name.reserved components.${n}`]);
    expect(await errs(comp("media", { root: { css: { color: "red" } }, "Up": { css: { color: "blue" } } }))).toEqual(["name.reserved components.media.parts.Up"]);
    expect(await errs(comp("tokens-x"))).toEqual([]);
  });
  it("near misses pass (modes, mode-x, media with part left, mediaquery)", async () => {
    expect(await errs(comp("modal"))).toEqual([]);
    expect(await errs(comp("mode-switch"))).toEqual([]);
    expect(await errs(comp("media", { root: { css: { color: "red" } }, left: { css: { color: "blue" } } }))).toEqual([]);
    expect(await errs(comp("mediaquery"))).toEqual([]);
  });
});

describe("104. a component named so its styled-components exports collide", () => {
  it("the export rule: <Name> / <Name><Part> and <name>Styles, in the export's own case", () => {
    expect(scExports("button")).toEqual({ component: "Button", fragment: "buttonStyles" });
    expect(scExports("button", "icon")).toEqual({ component: "ButtonIcon", fragment: "buttonStyles" });
    expect(scExports("icon-button", "root")).toEqual({ component: "IconButton", fragment: "iconButtonStyles" });
    expect(scExports("global-style").component).toBe("GlobalStyle");
    expect(scExports("global").fragment).toBe("globalStyles");
  });
  it("global-style (GlobalStyle) is name.reserved at the component", async () => {
    expect(await errs(comp("global-style"))).toEqual(["name.reserved components.global-style"]);
    expect(await errs(comp("globalStyle"))).toEqual(["name.reserved components.globalStyle"]);
    const m = await first(comp("global-style"));
    expect(m!.problem).toContain("GlobalStyle");
    expect(m!.problem).toContain("an export of the styled-components module");
  });
  it("global (globalStyles) is name.reserved", async () => {
    expect(await errs(comp("global"))).toEqual(["name.reserved components.global"]);
  });
  it("component global with part style (GlobalStyle) is name.reserved at the part", async () => {
    expect(await errs(comp("global", { root: { css: { color: "red" } }, style: { css: { color: "blue" } } }))).toEqual(["name.reserved components.global", "name.reserved components.global.parts.style"]);
  });
  it("the exports' own case: a component named LAYERS collides, layers and Theme do not", async () => {
    expect(await errs(comp("LAYERS"))).toEqual(["name.reserved components.LAYERS"]);
    expect(await errs(comp("layers"))).toEqual([]);
    expect(await errs(comp("provider-theme"))).toEqual([]);
    expect(await errs(comp("global-styles"))).toEqual([]);
  });
});

describe("104. a component named theme or vars (the type exports Theme and Vars)", () => {
  it("is name.reserved: its export would be the const beside `export type Theme`", async () => {
    expect(await errs(comp("theme"))).toEqual(["name.reserved components.theme"]);
    expect(await errs(comp("vars"))).toEqual(["name.reserved components.vars"]);
    expect(scExports("theme").component).toBe("Theme");
    expect(await errs(comp("themes"))).toEqual([]);
  });
  it("reservedComponentName is read from ./query (the adapter entry has no room for it under its size budget)", () => {
    expect(query.reservedComponentName("mode")).toEqual([["scss", "mode"]]);
    expect(adapter).not.toHaveProperty("reservedComponentName");
  });
});

describe("104. an axis named forwardedAs or css", () => {
  it("is name.reserved with the why", async () => {
    for (const a of ["forwardedAs", "css"]) {
      const r = { components: { button: { css: { color: "red" }, axes: { [a]: { a: { css: { color: "blue" } } } } } } };
      expect(await errs(r)).toEqual([`name.reserved components.button.axes.${a}`]);
      const m = await first(r);
      expect(m!.problem).toContain("styled-components prop");
      expect(m!.fix).toContain("adding an adapter later never breaks the theme");
    }
    expect(RESERVED.axis.why).toContain("styled-components");
    expect(await errs({ components: { button: { css: { color: "red" }, axes: { cssClass: { a: { css: { color: "blue" } } } } } } })).toEqual([]);
  });
});

describe("104. the breakpoint reservation of step 102 is gone", () => {
  it("up, down, between and widths are ordinary breakpoint names", async () => {
    expect(await errs({ breakpoints: { up: 600 } })).toEqual([]);
    expect(await errs({ breakpoints: { down: 500, between: 600, widths: 800 } })).toEqual([]);
    // `only` is no longer reserved by step 102's row; it is still the state-prefix namespace (`only-`), a clash that predates step 102
    expect((await first({ breakpoints: { only: 700 } }))!.code).toBe("name.clash");
    expect(RESERVED).not.toHaveProperty("breakpoint");
    expect(query).not.toHaveProperty("BREAKPOINT_NAMES");
    expect(query).toHaveProperty("AXIS_OUTPUT_NAMES");
  });
});

describe("104. the Sass - / _ clash is a name.clash in every build", () => {
  it("a.b_c beside a.b-c clashes with no adapter listed", async () => {
    const r = { colors: { ink: "#111111", a: { b_c: "#000", "b-c": "#fff" } } };
    const ms = (await build({ ...base, ...r }, NONE)).messages.filter((m) => m.code === "name.clash");
    expect(ms).toHaveLength(1);
    expect(ms[0]!.level).toBe("error");
  });
  it("the message gives the Sass reason, not the camel-case text", async () => {
    const m = (await build({ ...base, colors: { ink: "#111111", a: { b_c: "#000", "b-c": "#fff" } } }, NONE)).messages.find((x) => x.code === "name.clash");
    expect(m!.fix).toContain("Sass treats `-` and `_` in a name as the same");
    expect(m!.fix).not.toContain("brandDark");
  });
  it("a.b_c beside a.bc does not", async () => {
    expect(await errs({ colors: { ink: "#111111", a: { b_c: "#000", bc: "#fff" } } })).toEqual([]);
  });
});
