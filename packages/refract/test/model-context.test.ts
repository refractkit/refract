import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { CORE_BANDS, CORE_STATES } from "../src/core/grammar/conditions";
import { CODES } from "../src/core/messages/codes";
import { buildContext, CORE_STATE_BANDS, STANDARD_BREAKPOINTS } from "../src/core/model/context";
import type { ImpliedRegistry } from "../src/core/model/context";
import type { ModeInfo, StateInfo } from "../src/core/model/types";
import type { RawThemeInput } from "../src/index";

// The reference examples import their helpers from the package's published name: here that is this package's source.
vi.mock("@refractkit/core", async () => await import("../src/index"));

const build = (raw: object, implied?: ImpliedRegistry) => buildContext(raw as RawThemeInput, implied);
const errs = (raw: object, implied?: ImpliedRegistry) => build(raw, implied).messages.filter((m) => m.level === "error");
const px = (value: number) => ({ kind: "length", value, unit: "px" });
const values = (m: ModeInfo | undefined) => {
  if (m?.kind !== "values") throw new Error("not a values mode");
  return m;
};
const state = (raw: object, name: string): StateInfo => build(raw).context.vocabulary.states.find((s) => s.name === name)!;

describe("breakpoints and containers", () => {
  it("sorts breakpoints ascending whatever the written order, with the written length and the px", () => {
    const { context, messages } = build({ breakpoints: { lg: 1024, sm: 600, md: 768 } });
    expect(context.breakpoints.map((b) => b.name)).toEqual(["sm", "md", "lg"]);
    expect(context.breakpoints[0]!.min).toEqual(px(600));
    expect(messages).toEqual([]);
  });
  it("orders rem and em strings by their px (16 per unit) and keeps the unit as written", () => {
    const { context } = build({ breakpoints: { b: "48em", a: 500, c: "80rem" }, rootSize: 10 });
    expect(context.breakpoints.map((b) => [b.name, b.px])).toEqual([["a", 500], ["b", 768], ["c", 1280]]);
    expect(context.breakpoints[1]!.min).toEqual({ kind: "length", value: 48, unit: "em" });
  });
  it("true is the standard set; queryUnit is px unless written", () => {
    expect(build({ breakpoints: true }).context.breakpoints.map((b) => [b.name, b.min.value])).toEqual(Object.entries(STANDARD_BREAKPOINTS));
    expect(build({}).context.queryUnit).toBe("px");
    expect(build({ queryUnit: "em" }).context.queryUnit).toBe("em");
  });
  it("two names with one width is an error naming both (sources); a width of 0 warns", () => {
    const e = errs({ breakpoints: { a: "48rem", b: 768 } });
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ code: "name.clash", path: "breakpoints.b", sources: [{ path: "breakpoints.a" }] });
    expect(e[0]!.problem).toMatch(/"a" and "b"/);
    expect(build({ breakpoints: { xs: 0, sm: 640 } }).messages.map((m) => [m.code, m.level])).toEqual([["build.breakpoint-zero", "warning"]]);
  });
  it("containers carry their sizes (ascending, px; rem by rootSize), the shared $sizes, the type", () => {
    const { context } = build({ rootSize: 10, containers: { $sizes: { md: 448, sm: 384 }, card: { sizes: { lg: "30rem", sm: 280 } }, panel: {}, wide: { type: "size", sizes: { md: 500 } } } });
    const by = Object.fromEntries(context.containers.map((c) => [c.name, c]));
    expect(Object.entries(by.card!.sizes)).toEqual([["sm", px(280)], ["lg", px(300)]]);
    expect(Object.keys(by.panel!.sizes)).toEqual(["sm", "md"]);
    expect([by.card!.type, by.wide!.type]).toEqual(["inline-size", "size"]);
    expect(context.rootSize).toBe(10);
  });
  it("two container sizes of one width are an error like breakpoints", () => {
    const e = errs({ containers: { card: { sizes: { a: "20rem", b: 320 } } } });
    expect(e.map((m) => [m.code, m.path])).toEqual([["name.clash", "containers.card.sizes.b"]]);
    expect(e[0]!.sources).toEqual([{ path: "containers.card.sizes.a" }]);
  });
  it("an implied set sits under the written one: a written breakpoints replaces it whole, a written container its own name", () => {
    expect(build({}, { breakpoints: true }).context.breakpoints).toHaveLength(5);
    expect(build({ breakpoints: { md: 700 } }, { breakpoints: true }).context.breakpoints.map((b) => b.name)).toEqual(["md"]);
    const c = build({ containers: { card: { sizes: { md: 300 } } } }, { containers: { card: { sizes: { md: 1 } }, panel: { sizes: { md: 2 } } } }).context.containers;
    expect(c.map((x) => [x.name, x.sizes.md!.value])).toEqual([["card", 300], ["panel", 2]]);
  });
});

describe("the modes registry", () => {
  it("short form: first value is the default; order is the written order; no bind", () => {
    const { context, messages } = build({ modes: { tone: ["neutral", "danger"], size: { values: ["sm", "md", "lg"], default: "md" } } });
    expect(context.modes.tone).toEqual({ kind: "values", values: ["neutral", "danger"], default: "neutral", order: 0 });
    expect(context.modes.size).toMatchObject({ kind: "values", default: "md", order: 1 });
    expect(messages).toEqual([]);
  });
  it("on/off modes are kept, as their own kind: [true] alone", () => {
    expect(build({ modes: { dense: [true] } }).context.modes.dense).toEqual({ kind: "onOff", order: 0 });
    expect(errs({ modes: { dense: [true, "tight"] } }).map((m) => m.code)).toEqual(["build.mode-on-off-mixed"]);
  });
  it("default or scheme on an on/off mode is an error (the grammar does not catch them)", () => {
    for (const key of ["default", "scheme"]) {
      const e = errs({ modes: { dense: { values: [true], [key]: key === "default" ? "on" : { on: "dark" } } } });
      expect(e.map((m) => [m.code, m.path]), key).toEqual([["build.mode-on-off-key", `modes.dense.${key}`]]);
    }
  });
  it("bind on an on/off mode is allowed (Q858): { true: query } is on while the query holds and no attribute is set; another key or a query that is no feature is an error", () => {
    const ok = build({ modes: { dense: { values: [true], bind: { true: "(prefers-contrast: more)" } } } }).context.modes;
    expect(ok.dense).toEqual({ kind: "onOff", order: 0, bind: { feature: "prefers-contrast", value: "more" } });
    expect(errs({ modes: { dense: { values: [true], bind: { on: "(prefers-contrast: more)" } } } }).map((m) => [m.code, m.path])).toEqual([["build.mode-value-unknown", "modes.dense.bind.on"]]);
    expect(errs({ modes: { dense: { values: [true], bind: { true: "(nope: more)" } } } }).map((m) => [m.code, m.path])).toEqual([["build.mode-bind-query", "modes.dense.bind.true"]]);
  });
  it("an on/off mode never becomes the theme mode", () => {
    const e = errs({ modes: { theme: { values: [true], scheme: { on: "dark" } } } });
    expect(e.map((m) => m.code).sort()).toEqual(["build.mode-on-off-key", "name.reserved"]);
    const ok = build({ modes: { dense: [true], theme: ["light", "dark"] } }).context.modes;
    expect(ok.dense).toEqual({ kind: "onOff", order: 0 });
    expect(values(ok.theme).scheme).toEqual({ light: "light", dark: "dark" });
  });
  it("bind is stored as the neutral descriptor, never CSS text", () => {
    const { context, messages } = build({ modes: { contrast: { values: ["normal", "more"], bind: { more: "(prefers-contrast: more)" } } } });
    expect(values(context.modes.contrast).bind).toEqual({ more: { feature: "prefers-contrast", value: "more" } });
    expect(JSON.stringify(context)).not.toMatch(/@media|\(prefers-contrast/);
    expect(messages).toEqual([]);
  });
  it("binding the default value is an error; an unknown query and an unknown value are errors", () => {
    expect(errs({ modes: { contrast: { values: ["normal", "more"], bind: { normal: "(prefers-contrast: less)" } } } }).map((m) => m.code)).toEqual(["build.mode-bind-default"]);
    const q = errs({ modes: { contrast: { values: ["normal", "more"], bind: { more: "(width > 3px)" } } } });
    expect(q.map((m) => m.code)).toEqual(["build.mode-bind-query"]);
    expect(q[0]!.fix).toMatch(/prefers-color-scheme/);
    expect(errs({ modes: { contrast: { values: ["normal", "more"], bind: { most: "(prefers-contrast: more)" } } } }).map((m) => m.code)).toEqual(["build.mode-value-unknown"]);
  });
  it("two bound values matching one query: the later wins, a note naming the query and the fix", () => {
    const { context, messages } = build({ modes: { m: { values: ["a", "b", "c"], bind: { b: "(prefers-contrast: more)", c: "(prefers-contrast: more)" } } } });
    expect(messages.map((m) => [m.code, m.level])).toEqual([["build.mode-bind-overlap", "note"]]);
    expect(messages[0]!.problem).toMatch(/prefers-contrast: more.*"c", the later in values, wins/);
    expect(messages[0]!.fix).toBeTruthy();
    expect(messages[0]!.sources).toEqual([{ path: "modes.m.bind.b" }]);
    expect(Object.keys(values(context.modes.m).bind!)).toEqual(["b", "c"]);
  });
  it("values named default, bind or scheme are errors; values one name in kebab are an error (sources)", () => {
    for (const v of ["default", "bind", "scheme"]) expect(errs({ modes: { m: ["a", v] } }).map((m) => m.code)).toContain("name.reserved");
    const e = errs({ modes: { m: ["darkMode", "dark-mode"] } });
    expect(e.map((m) => m.code)).toEqual(["name.clash"]);
    expect(e[0]!.sources).toEqual([{ path: "modes.m.values[0]" }]);
    expect(errs({ modes: { m: ["a", "b"] } })).toEqual([]);
  });
  it("a default that is not a value is an error", () => {
    expect(errs({ modes: { m: { values: ["a", "b"], default: "c" } } }).map((m) => m.code)).toEqual(["build.mode-default-unknown"]);
  });
  it("theme mode defaults: scheme for light and dark, the OS binding on the non-default", () => {
    const m = values(build({ modes: { theme: ["light", "dark"] } }).context.modes.theme);
    expect(m.scheme).toEqual({ light: "light", dark: "dark" });
    expect(m.bind).toEqual({ dark: { feature: "prefers-color-scheme", value: "dark" } });
    expect(values(build({ modes: { theme: { values: ["light", "dark"], default: "dark" } } }).context.modes.theme).bind).toEqual({ light: { feature: "prefers-color-scheme", value: "light" } });
    expect(values(build({ modes: { theme: { values: ["light", "dark"], bind: false } } }).context.modes.theme).bind).toBeUndefined();
  });
  it("a written bind on the theme mode adds to the kept OS binding and wins a clash on the same value", () => {
    const m = values(build({ modes: { theme: { values: ["light", "dark", "dim"], scheme: { dim: "dark" }, bind: { dim: "(prefers-contrast: more)" } } } }).context.modes.theme);
    expect(m.bind).toEqual({ dark: { feature: "prefers-color-scheme", value: "dark" }, dim: { feature: "prefers-contrast", value: "more" } });
    const clash = values(build({ modes: { theme: { values: ["light", "dark"], bind: { dark: "(forced-colors: active)" } } } }).context.modes.theme);
    expect(clash.bind).toEqual({ dark: { feature: "forced-colors", value: "active" } });
  });
  it("one mode with scheme; theme is reserved for the theme mode", () => {
    const ok = build({ modes: { theme: { values: ["light", "dark", "dim"], scheme: { light: "light", dark: "dark", dim: "dark" } } } });
    expect(ok.messages).toEqual([]);
    expect(values(ok.context.modes.theme).bind).toEqual({ dark: { feature: "prefers-color-scheme", value: "dark" } });
    const twice = errs({ modes: { a: { values: ["day", "night"], scheme: { day: "light", night: "dark" } }, b: { values: ["x", "y"], scheme: { x: "light", y: "dark" } } } });
    expect(twice.map((m) => [m.code, m.path])).toEqual([["build.mode-scheme-twice", "modes.b.scheme"]]);
    const reserved = errs({ modes: { theme: ["a", "b"], appearance: { values: ["day", "night"], scheme: { day: "light", night: "dark" } } } });
    expect(reserved.map((m) => [m.code, m.path])).toContainEqual(["name.reserved", "modes.theme"]);
    expect(errs({ modes: { appearance: { values: ["day", "night"], scheme: { day: "light", nite: "dark" } } } }).map((m) => m.code)).toContain("build.mode-value-unknown");
  });
  it("a theme mode with values that have no scheme is one error naming them", () => {
    for (const modes of [{ theme: ["light", "dark", "dim"] }, { theme: ["day", "night"] }]) {
      const e = errs({ modes });
      expect(e.map((m) => m.code)).toEqual(["build.mode-scheme-value"]);
      expect(e[0]!.problem).toMatch(/the theme mode needs scheme/);
      expect(e[0]!.fix).toMatch(/scheme: \{/);
    }
  });
  it("a long form without values and no implied mode is an error; order has no gaps", () => {
    const { context, messages } = build({ modes: { a: ["x", "y"], broken: { default: "x" }, c: ["p", "q"] } });
    expect(messages.map((m) => [m.code, m.path])).toEqual([["build.mode-values-missing", "modes.broken"]]);
    expect(Object.entries(context.modes).map(([n, m]) => [n, m.order])).toEqual([["a", 0], ["c", 1]]);
  });
});

describe("the implied registry sits under the written one", () => {
  it("accepts ADR 0003's implied shape, with `default` as the base value, and blames nobody", () => {
    const { context, messages } = build({}, { modes: { density: ["default", "compact"], dense: [true] } });
    expect(messages).toEqual([]);
    expect(values(context.modes.density)).toMatchObject({ values: ["default", "compact"], default: "default" });
    expect(context.modes.dense).toEqual({ kind: "onOff", order: 1 });
  });
  it("derives the theme defaults from implied values and runs written-form rules on written entries only", () => {
    const m = build({}, { modes: { theme: ["light", "dark"] } });
    expect(m.messages).toEqual([]);
    expect(values(m.context.modes.theme)).toMatchObject({ scheme: { light: "light", dark: "dark" }, bind: { dark: { feature: "prefers-color-scheme", value: "dark" } } });
    // F6: a written default adjusts the implied values; the kept binding follows the written default; no message lands on a bind nobody wrote
    const d = build({ modes: { theme: { default: "dark" } } }, { modes: { theme: ["light", "dark"] } });
    expect(d.messages).toEqual([]);
    expect(values(d.context.modes.theme)).toMatchObject({ default: "dark", bind: { light: { feature: "prefers-color-scheme", value: "light" } } });
  });
  it("a written entry overrides key by key: its values replace, a long form without values adjusts; implied-only modes follow, no gaps", () => {
    const implied: ImpliedRegistry = { modes: { density: ["default", "compact"], tone: ["neutral", "danger"] } };
    const { context } = build({ modes: { tone: { default: "danger" } } }, implied);
    expect(Object.keys(context.modes)).toEqual(["tone", "density"]);
    expect(values(context.modes.tone)).toMatchObject({ values: ["neutral", "danger"], default: "danger", order: 0 });
    expect(context.modes.density!.order).toBe(1);
    expect(values(build({ modes: { tone: ["a", "b"] } }, implied).context.modes.tone).values).toEqual(["a", "b"]);
  });
  it("an implied theme with a value that has no scheme says it is implied by a token table", () => {
    const e = errs({}, { modes: { theme: ["light", "dark", "dim"] } });
    expect(e.map((m) => m.code)).toEqual(["build.mode-scheme-value"]);
    expect(e[0]!.problem).toMatch(/implied by a token table/);
  });
  it("states are never implied: the type has no states key", () => {
    // @ts-expect-error states are not part of the implied registry (S10 implies modes, breakpoints and containers)
    const implied: ImpliedRegistry = { states: { busy: [{ aria: "busy" }] } };
    expect(build({}, implied).context.vocabulary.states).toHaveLength(CORE_STATES.length);
  });
  it("a mode and an axis may share a name: nothing in the context reads axes, so nothing clashes", () => {
    const { context, messages } = build({ modes: { size: ["sm", "md"] }, components: { badge: { axes: { size: ["sm", "lg"] } } } });
    expect(context.axes).toEqual({});
    expect(messages).toEqual([]);
  });
});

describe("the states vocabulary", () => {
  it("core states are present in the grammar's order, with bands and positions from one table, disabled among them and no core off", () => {
    const { states } = build({}).context.vocabulary;
    expect(states.map((s) => s.name)).toEqual([...CORE_STATES]);
    expect(states.every((s) => s.core)).toBe(true);
    expect(states.find((s) => s.name === "disabled")).toMatchObject({ band: "invalid-disabled", position: 2 });
    expect(states.find((s) => s.name === "off")).toBeUndefined();
    expect(Object.keys(CORE_STATE_BANDS)).toEqual([...CORE_STATES]);
    expect(Object.values(CORE_BANDS).flat()).toEqual([...CORE_STATES]);
    expect(state({}, "hover")).toMatchObject({ band: "interactive", position: 0 });
    expect(state({}, "checked")).toMatchObject({ band: "selected", position: 1 });
    expect(state({}, "first")).toMatchObject({ band: "base", position: 0 });
  });
  it("aliases are added; as sets the band and a place directly after it (Q1258); without as the latest member in band order decides", () => {
    const raw = { states: { busy: [{ aria: "busy" }], highlighted: { as: "focusVisible", members: [{ data: "highlighted" }] }, picked: { members: [{ state: "selected" }] } } };
    expect(state(raw, "busy")).toMatchObject({ core: false, band: "base", position: 7, members: [{ aria: "busy" }] });
    expect(state(raw, "highlighted")).toMatchObject({ band: "interactive", position: 2.5, as: "focusVisible" });
    expect(state(raw, "picked")).toMatchObject({ band: "selected", position: 3 });
    expect(build(raw).context.vocabulary.states.slice(-3).map((s) => s.name)).toEqual(["busy", "highlighted", "picked"]);
  });
  it("the latest member in band order decides, not the last written", () => {
    const raw = { states: { both: [{ state: "disabled" }, { state: "hover" }], mixed: [{ state: "checked" }, { state: "selected" }, { class: "x" }] } };
    expect(state(raw, "both")).toMatchObject({ band: "invalid-disabled", position: 2 });
    expect(state(raw, "mixed")).toMatchObject({ band: "selected", position: 3 });
  });
  it("every core state's position is the table's (ADR 0004 d7: commas share a position; step 144)", () => {
    const table = Object.fromEntries(build({}).context.vocabulary.states.map((s) => [s.name, `${s.band}:${s.position}`]));
    expect(table).toEqual({
      first: "base:0", last: "base:0", only: "base:0", odd: "base:0", even: "base:0", empty: "base:0", link: "base:1", visited: "base:2", target: "base:3",
      placeholderShown: "base:4", required: "base:5", optional: "base:5", autofill: "base:6",
      hover: "interactive:0", focus: "interactive:1", focusVisible: "interactive:2", focusWithin: "interactive:3", active: "interactive:4",
      current: "selected:0", checked: "selected:1", indeterminate: "selected:2", selected: "selected:3", expanded: "selected:4", open: "selected:5", pressed: "selected:6",
      invalid: "invalid-disabled:0", userInvalid: "invalid-disabled:0", readOnly: "invalid-disabled:1", disabled: "invalid-disabled:2",
    });
  });
  it("an alias of a base core state sits at that state, not at the unowned place (step 144)", () => {
    expect(state({ states: { lead: [{ state: "first" }] } }, "lead")).toMatchObject({ band: "base", position: 0 });
    expect(state({ states: { req: [{ state: "required" }, { state: "optional" }] } }, "req")).toMatchObject({ band: "base", position: 5 });
    expect(state({ states: { mixed: [{ state: "first" }, { data: "x" }] } }, "mixed")).toMatchObject({ band: "base", position: 7 });
  });
  it("an aria member sits where its state does; another attribute is base, at the unowned place", () => {
    expect(state({ states: { a: [{ aria: "current" }] } }, "a")).toMatchObject({ band: "selected", position: 0 });
    expect(state({ states: { a: [{ aria: { checked: "mixed" } }] } }, "a")).toMatchObject({ band: "selected", position: 2 });
    expect(state({ states: { a: [{ aria: "disabled" }] } }, "a")).toMatchObject({ band: "invalid-disabled", position: 2 });
    expect(state({ states: { a: [{ aria: "busy" }] } }, "a")).toMatchObject({ band: "base", position: 7 });
  });
  it("a data member a core state's members cover sits at that state", () => {
    const raw = { states: { open: [{ data: { state: "open" } }], a: [{ data: { state: "open" } }], b: [{ data: "other" }] } };
    expect(state(raw, "a")).toMatchObject({ band: "selected", position: 5 });
    expect(state(raw, "b")).toMatchObject({ band: "base", position: 7 });
  });
  it("an alias member resolves to that alias's band; a cycle and an unknown state are errors", () => {
    const raw = { states: { low: [{ state: "hover" }], high: [{ state: "low" }, { state: "disabled" }], chain: [{ state: "low" }] } };
    expect(state(raw, "chain")).toMatchObject({ band: "interactive", position: 0 });
    expect(state(raw, "high").band).toBe("invalid-disabled");
    expect(errs({ states: { a: [{ state: "b" }], b: [{ state: "a" }] } }).map((m) => m.code)).toEqual(["build.state-cycle"]);
    const e = errs({ states: { a: [{ state: "nope" }] } });
    expect(e.map((m) => [m.code, m.path])).toEqual([["build.state-member", "states.a[0].state"]]);
  });
  it("a core state extended keeps its band and position and gains members (additive only)", () => {
    const { states } = build({ states: { open: [{ data: { state: "open" } }] } }).context.vocabulary;
    expect(states.find((s) => s.name === "open")).toMatchObject({ core: true, band: "selected", position: 5, members: [{ data: { state: "open" } }] });
    expect(states).toHaveLength(CORE_STATES.length);
  });
  it("an alias that redefines a core state is an error; as on a core state, or as naming a non-core state, is an error", () => {
    expect(errs({ states: { Hover: [{ data: "h" }] } }).map((m) => m.code)).toEqual(["build.state-core"]);
    expect(errs({ states: { "focus-visible": [{ data: "h" }] } }).map((m) => m.code)).toEqual(["build.state-core"]);
    const onCore = errs({ states: { hover: { as: "active", members: [{ data: "h" }] } } });
    expect(onCore.map((m) => m.code)).toEqual(["build.state-as"]);
    expect(onCore[0]!.problem).toMatch(/core state and keeps its own band/);
    expect(errs({ states: { busy: { as: "busy2", members: [{ data: "h" }] } } }).map((m) => m.code)).toEqual(["build.state-as"]);
  });
  it("pseudo-elements come from the grammar", () => {
    expect(build({}).context.vocabulary.pseudoElements).toContain("placeholder");
  });
});

describe("codes", () => {
  it("every emitted code is registered, with its registered level", () => {
    const raw = { breakpoints: { a: 0, b: 0 }, modes: { dense: [true, "x"], broken: { default: "x" }, m: { values: ["a", "bind"], default: "z", bind: { a: "(x)" } } }, states: { Hover: [{ data: "x" }], c: [{ state: "nope" }] } };
    const ms = build(raw).messages;
    expect(ms.length).toBeGreaterThan(5);
    for (const m of ms) {
      expect(Object.keys(CODES), m.code).toContain(m.code);
      expect(m.level).toBe(CODES[m.code as keyof typeof CODES].level);
      if (m.level !== "note") expect(m.fix, m.code).toBeTruthy();
    }
  });
});

// ---- the reference examples, imported read-only (the helpers resolve to this package's source above); each is checked for the context
// it builds. Like the other corpus tests (model-condition.test.ts) the folder is a fixed path outside the repo and the block is skipped
// where it does not exist.

const EXAMPLES = process.env["REFRACT_EXAMPLES_DIR"] ?? fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url));
type Facts = { bp?: string; containers?: string; modes?: string; states?: string; implied?: ImpliedRegistry };
const fmtModes = (c: ReturnType<typeof build>["context"]) => Object.entries(c.modes).map(([n, m]) => (m.kind === "onOff" ? `${n}:onOff` : `${n}:${m.default}/${m.values.join("|")}${m.bind ? "+bind" : ""}${m.scheme ? "+scheme" : ""}`)).join(" ");
const fmtStates = (c: ReturnType<typeof build>["context"]) => c.vocabulary.states.filter((s) => !s.core || s.members).map((s) => `${s.name}:${s.band}:${s.position}`).join(" ");
const THEME: ImpliedRegistry["modes"] = { theme: ["light", "dark"] };
// One expected fact per example. An example whose registry is only implied by token tables (modes/01, 04, 05, 11) builds an empty
// registry from the written theme (the implied one is M1.T2.S10's), so it is also run with the implied registry S10 will pass.
const FACTS: Record<string, Facts> = {
  "breakpoints/01-the-starter-set.ts": { bp: "sm:640 md:768 lg:1024 xl:1280 2xl:1536" },
  "breakpoints/04-declaring-your-own.ts": { bp: "sm:600 md:768 lg:1024" },
  "breakpoints/05-length-strings-and-query-units.ts": { bp: "sm:576 md:768 lg:1024 wide:1920" },
  "breakpoints/06-the-other-forms.ts": { bp: "sm:640 md:768 lg:1024" },
  "breakpoints/12-brands.ts": { bp: "md:768 lg:1024" },
  "breakpoints/13-child-themes.ts": { bp: "sm:640 md:768 lg:1024" },
  "containers/01-one-container.ts": { containers: "card" },
  "containers/02-a-named-container.ts": { containers: "card gallery" },
  "containers/05-the-other-forms.ts": { containers: "card" },
  "containers/09-units.ts": { bp: "wide:1024", containers: "card" },
  "containers/10-islands-and-child-themes.ts": { containers: "card tile" },
  "modes/01-a-dark-value.ts": { modes: "", implied: { modes: THEME } },
  "modes/02-a-third-theme-value.ts": { modes: "theme:light/light|dark|dim+bind+scheme" },
  "modes/03-a-second-mode.ts": { modes: "tone:neutral/neutral|danger|warning" },
  "modes/04-combinations.ts": { modes: "", implied: { modes: { tone: ["default", "danger", "warning"], theme: ["light", "dark"] } } },
  "modes/05-on-and-off-modes.ts": { modes: "", implied: { modes: { dense: [true] } } },
  // the typo (a table value the entry does not list) is in a token table: M1.T2.S4/S10 report it; the registry itself builds clean here
  "modes/06-typos.ts": { modes: "tone:neutral/neutral|danger|warning" },
  "modes/07-binding-to-the-os.ts": { modes: "contrast:normal/normal|more+bind" },
  "modes/11-the-toggle-and-first-paint.ts": { modes: "", implied: { modes: { theme: ["light", "dark"], density: ["default", "compact"] } } },
  "modes/12-beast-mode.ts": { bp: "md:768", modes: "theme:light/light|dark|dim+bind+scheme tone:neutral/neutral|danger|warning contrast:normal/normal|more+bind" },
  "states/01-core-states.ts": { states: "" },
  "states/02-extending-a-core-state.ts": { states: "open:selected:5" },
  "states/03-an-alias.ts": { states: "busy:base:7" },
  "states/04-an-alias-with-as.ts": { states: "highlighted:interactive:2.5 picked:selected:3.5" },
  "states/06-form-field-states.ts": { states: "" },
  "states/08-aliases-in-conditions.ts": { bp: "md:768", states: "busy:base:7 highlighted:interactive:2.5" },
  "states/10-brands-and-child-themes.ts": { states: "open:selected:5 busy:base:7 highlighted:interactive:2.5 picked:selected:3.5" },
};
const FOLDERS = { breakpoints: [1, 4, 5, 6, 12, 13], containers: [1, 2, 5, 9, 10], modes: [1, 2, 3, 4, 5, 6, 7, 11, 12], states: [1, 2, 3, 4, 6, 8, 10] } as const;
const found = existsSync(EXAMPLES)
  ? Object.entries(FOLDERS).flatMap(([folder, nums]) => readdirSync(path.join(EXAMPLES, folder)).filter((f) => (nums as readonly number[]).includes(parseInt(f, 10))).map((f) => `${folder}/${f}`))
  : [];

describe.skipIf(!existsSync(EXAMPLES))("the reference examples build the context they describe", () => {
  it("finds every listed example and has a fact for each", () => {
    expect(found).toHaveLength(27);
    expect(found.sort()).toEqual(Object.keys(FACTS).sort());
  });
  for (const file of found) {
    it(file, async () => {
      const facts = FACTS[file]!;
      const raw = (await import(/* @vite-ignore */ path.join(EXAMPLES, file))).default as object;
      const { context, messages } = build(raw);
      expect(messages, JSON.stringify(messages)).toEqual([]);
      expect(context.breakpoints.map((b) => `${b.name}:${b.px}`).join(" ")).toBe(facts.bp ?? "");
      expect(context.containers.map((c) => c.name).join(" ")).toBe(facts.containers ?? "");
      expect(fmtModes(context)).toBe(facts.modes ?? "");
      expect(fmtStates(context)).toBe(facts.states ?? "");
      if (facts.implied) {
        const withImplied = build(raw, facts.implied);
        expect(withImplied.messages, JSON.stringify(withImplied.messages)).toEqual([]);
        expect(Object.keys(withImplied.context.modes).length).toBeGreaterThan(0);
      }
    });
  }
});
