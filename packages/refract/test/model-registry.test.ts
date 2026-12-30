import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { CODES } from "../src/core/messages/codes";
import type { Message } from "../src/core/messages/index";
import { referencesOf, resolves, factsOf } from "../src/core/model/refs";
import { buildRegistry, impliedRegistry } from "../src/core/model/registry";
import type { ModeInfo } from "../src/core/model/types";
import { RawTheme } from "../src/subsystems/index";

// The reference examples import their helpers from the package's published name: here that is this package's source.
vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const implied = (raw: R) => impliedRegistry({ format: 2, ...raw } as never, { grammar: RawTheme });
const build = (raw: R) => buildRegistry({ format: 2, ...raw } as never, { grammar: RawTheme });
const errors = (r: { messages: Message[] }) => r.messages.filter((m) => m.level === "error");
const notes = (r: { messages: Message[] }) => r.messages.filter((m) => m.level === "note" && m.code === "build.implied");
const values = (m: ModeInfo | undefined) => {
  if (m?.kind !== "values") throw new Error("not a values mode");
  return m;
};
const spacing = (extra: R = {}) => ({ layout: { spacing: { base: 4, modes: { density: { compact: { base: 3 }, ...extra } } } } });

describe("modes implied by a token's table (acceptance 1)", () => {
  it("a table implies its mode: default, then the names, with one note naming the token and every use", () => {
    const r = implied(spacing());
    expect(r.implied.modes).toEqual({ density: ["default", "compact"] });
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0]).toMatchObject({ code: "build.implied", level: "note", path: "" });
    expect(r.messages[0]!.problem).toBe("implied: modes density (default, compact)");
    expect(r.messages[0]!.fix).toBe("declare them in modes to change it");
    expect(r.messages[0]!.sources).toEqual([{ path: "layout.spacing.modes.density.compact" }]);
    expect(r.implied.uses).toEqual({ modes: { density: ["layout.spacing.modes.density.compact"] } });
  });
  it("two tables union their values in first-seen order, and the mode is noted once", () => {
    const r = implied({ ...spacing(), layout: { spacing: { base: 4, modes: { density: { compact: { base: 3 } } } }, gutters: { base: 16, modes: { density: { cozy: 12, compact: 8 } } } } });
    expect(r.implied.modes).toEqual({ density: ["default", "compact", "cozy"] });
    expect(notes(r)).toHaveLength(1);
    expect(notes(r)[0]!.sources).toHaveLength(3);
    expect(notes(r)[0]!.problem).toContain("density (default, compact, cozy)");
  });
  it("a table keyed by true implies an on/off mode", () => {
    const r = implied({ layout: { gutters: { base: 16, modes: { dense: { true: 8 } } } } });
    expect(r.implied.modes).toEqual({ dense: [true] });
    const c = build({ layout: { gutters: { base: 16, modes: { dense: { true: 8 } } } } });
    expect(c.context.modes["dense"]).toMatchObject({ kind: "onOff" });
    expect(errors(c)).toEqual([]);
  });
  it("true beside value names in tables of one mode is an error", () => {
    const r = implied({ layout: { gutters: { base: 1, modes: { dense: { true: 8 } } }, spacing: { base: 1, modes: { dense: { tight: 8 } } } } });
    expect(r.messages.filter((m) => m.code === "build.mode-on-off-mixed")).toHaveLength(1);
  });
  it("a light/dark pair implies the theme mode with light and dark, and the build keeps its OS binding", () => {
    const r = implied({ colors: { surface: ["#fff", "#000"] } });
    expect(r.implied.modes).toEqual({ theme: ["light", "dark"] });
    expect(notes(r)[0]!.problem).toBe("implied: modes theme (light, dark)");
    expect(r.implied.uses!.modes["theme"]).toEqual(["colors.surface"]);
    const c = build({ colors: { surface: ["#fff", "#000"] } });
    const t = values(c.context.modes["theme"]);
    expect([t.values, t.default, t.bind, t.scheme]).toEqual([["light", "dark"], "light", { dark: { feature: "prefers-color-scheme", value: "dark" } }, { light: "light", dark: "dark" }]);
  });
  it("a theme table, or a theme condition or sets, implies the theme mode too; nothing else does", () => {
    expect(implied({ colors: { ink: { base: "#000", modes: { theme: { dark: "#fff" } } } } }).implied.modes).toEqual({ theme: ["light", "dark"] });
    expect(implied({ components: { footer: { sets: { theme: "dark" }, css: { color: "red" } } } }).implied.modes).toEqual({ theme: ["light", "dark"] });
    expect(implied({ colors: { ink: "#000" } }).implied).toEqual({});
  });
  it("a pair adds every scheme value the written theme entry names (Q594)", () => {
    const c = build({ modes: { theme: { scheme: { light: "light", dark: "dark", dim: "dark" } } }, colors: { surface: ["#fff", "#000"] } });
    expect(errors(c)).toEqual([]);
    expect(values(c.context.modes["theme"]).values).toEqual(["light", "dark", "dim"]);
  });
  it("a third theme value from a table without a scheme is the scheme error, noting the implication", () => {
    const c = build({ colors: { ink: { base: "#000", modes: { theme: { dark: "#fff", dim: "#eee" } } } } });
    expect(errors(c).map((m) => m.code)).toEqual(["build.mode-scheme-value"]);
  });
  it("a brand's table never adds a value", () => {
    const r = implied({ ...spacing(), brands: { roomy: { layout: { spacing: { modes: { density: { airy: { base: 5 } } } } } } } });
    expect(r.implied.modes).toEqual({ density: ["default", "compact"] });
    expect(errors(r).map((m) => [m.code, m.path])).toEqual([["build.mode-value-unknown", "brands.roomy.layout.spacing.modes.density.airy"]]);
  });
});

describe("a written entry over the implied one (acceptance 2)", () => {
  it("a long entry without values adjusts the implied mode: default, order, bind, pad", () => {
    const c = build({ modes: { density: { default: "compact", pad: false } }, ...spacing() });
    expect(errors(c)).toEqual([]);
    const d = values(c.context.modes["density"]);
    expect([d.values, d.default]).toEqual([["default", "compact"], "compact"]);
    expect(c.context.modes["density"]).toMatchObject({ pad: false });
    expect(notes(c)).toEqual([]); // declared: nothing is implied to note
  });
  it("the written theme entry without values keeps the OS binding and gets light and dark", () => {
    const c = build({ modes: { theme: { default: "dark" } }, colors: { surface: ["#fff", "#000"] } });
    expect(errors(c)).toEqual([]);
    const t = values(c.context.modes["theme"]);
    expect([t.values, t.default, t.bind]).toEqual([["light", "dark"], "dark", { light: { feature: "prefers-color-scheme", value: "light" } }]);
  });
  it("a written mode no table uses is fine", () => {
    const c = build({ modes: { tone: ["neutral", "danger"] } });
    expect(c.messages).toEqual([]);
    expect(values(c.context.modes["tone"]).values).toEqual(["neutral", "danger"]);
  });
  it("a written list replaces the values: a table value outside it is an error through the registry, naming the entry", () => {
    const r = build({ modes: { density: ["normal", "tight"] }, ...spacing() });
    expect(r.implied.modes).toBeUndefined();
    const e = errors(r);
    expect(e.map((m) => [m.code, m.path])).toEqual([["build.mode-value-unknown", "layout.spacing.modes.density.compact"]]);
    expect(e[0]!.problem).toContain("modes.density");
    expect(e[0]!.sources).toEqual([{ path: "modes.density" }]);
  });
  it("a long entry with no values and no use errors, and does not when a table implies the mode", () => {
    expect(build({ modes: { density: { default: "compact" } } }).messages.map((m) => m.code)).toEqual(["build.mode-values-missing"]);
    expect(errors(build({ modes: { density: { pad: false } }, ...spacing() }))).toEqual([]);
  });
});

describe("breakpoints and containers (acceptance 3)", () => {
  const atMd = { layout: { gutters: { base: 16, at: { md: 24 } } } };
  it("a use with none written implies the standard set, with one note naming every use", () => {
    const r = implied({ layout: { gutters: { base: 16, at: { md: 24 } }, spacing: { base: 4, at: { lg: 6 } } } });
    expect(r.implied.breakpoints).toBe(true);
    expect(notes(r)).toHaveLength(1);
    expect(notes(r)[0]!.problem).toContain("breakpoints: standard set (sm 640");
    expect(notes(r)[0]!.fix).toBe("declare it in breakpoints to change it");
    expect(notes(r)[0]!.sources).toEqual([{ path: "layout.gutters.at.md" }, { path: "layout.spacing.at.lg" }]);
    expect(r.implied.uses!.breakpoints).toEqual(["layout.gutters.at.md", "layout.spacing.at.lg"]);
    const c = build(atMd);
    expect(c.context.breakpoints.map((b) => [b.name, b.min.value])).toEqual([["sm", 640], ["md", 768], ["lg", 1024], ["xl", 1280], ["2xl", 1536]]);
  });
  it("no use and none written implies nothing", () => {
    expect(implied({ colors: { ink: "#000" } })).toEqual({ implied: {}, messages: [] });
  });
  it("a name outside the standard set, with none written, is an error naming it with a did-you-mean", () => {
    const e = errors(implied({ layout: { gutters: { base: 16, at: { mdd: 24 } } } }));
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ code: "build.breakpoint-unknown", path: "layout.gutters.at.mdd" });
    expect(e[0]!.problem).toContain('"mdd"');
    expect(e[0]!.fix).toContain('did you mean "md"');
    const far = errors(implied({ layout: { gutters: { base: 16, at: { tablet: 24 } } } }))[0]!;
    expect(far.fix).toContain("breakpoints: {");
  });
  it("a range prefix in a utility family's at names the breakpoint to write, not a new one", () => {
    const fix = (utilities: unknown, more = {}): string => errors(implied({ layout: { spacing: { md: 16 } }, utilities, ...more } as never))[0]!.fix!;
    expect(fix({ spacing: { at: ["max-md"] } })).toBe('write "md": a utility class holds from a width up');
    expect(fix({ spacing: { at: ["only-tab"] } }, { breakpoints: { tab: 700 } })).toBe('write "tab": a utility class holds from a width up');
  });
  it("the breakpoints a message lists are by width, smallest first, not as written (step 284)", () => {
    const e = errors(implied({ breakpoints: { lg: "64em", sm: 640, md: "768px" }, layout: { gutters: { base: 16, at: { xl: 24 } } } }))[0]!;
    expect(e.problem).toContain("(sm, md, lg)");
    expect(e.fix).toContain("use a breakpoint (sm, md, lg)");
    expect(errors(implied({ breakpoints: { lg: 1024, sm: 640 }, layout: { gutters: { base: 16, at: { "700": 24 } } } }))[0]!.problem).toContain("(sm, lg)");
  });
  it("a written set rejects a used name outside it, and nothing is implied", () => {
    const r = implied({ breakpoints: { sm: 600, md: 900 }, layout: { gutters: { base: 16, at: { md: 24, lg: 32 } } } });
    expect(r.implied.breakpoints).toBeUndefined();
    expect(errors(r).map((m) => [m.code, m.path])).toEqual([["build.breakpoint-unknown", "layout.gutters.at.lg"]]);
    expect(notes(r)).toEqual([]);
    expect(errors(implied({ breakpoints: true, layout: { gutters: { base: 16, at: { md: 24, "3xl": 32 } } } })).map((m) => m.path)).toEqual(["layout.gutters.at.3xl"]);
  });
  const cards = (cond: object, container = true) => ({ components: { card: { parts: { root: { ...(container && { container: true }), when: [{ if: { container: cond }, css: { padding: "1rem" } }] } } } } });
  it("a container read is checked against the declared containers: never implied", () => {
    const ok = implied({ containers: { $sizes: { sm: 280, md: 440 }, card: {} }, ...cards({ card: "md" }) });
    expect(ok).toEqual({ implied: {}, messages: [] });
    // the component's own `container: true` declares the container named after it (ADR 0004 decision 2), on the shared sizes: the read of a size the theme has none of is the size's error
    expect(errors(implied(cards({ card: "md" })))[0]!.problem).toContain('has no size "md"');
    const e = errors(implied(cards({ card: "md" }, false)));
    expect(e.map((m) => [m.code, m.path])).toEqual([["build.container-unknown", "components.card.parts.root.when[0].if.container.card"]]);
    expect(e[0]!.problem).toContain("never implied");
  });
  it("an undeclared container gets a did-you-mean, and a size the container lacks is its own error", () => {
    const c = { containers: { $sizes: { sm: 280, md: 440 }, card: {}, gallery: { sizes: { sm: 200 } } } };
    expect(errors(implied({ ...c, ...cards({ cardd: "md" }) }))[0]!.fix).toContain('did you mean "card"');
    const e = errors(implied({ ...c, ...cards({ gallery: "md" }) }));
    expect(e).toHaveLength(1);
    expect(e[0]!.problem).toContain('no size "md"');
    expect(e[0]!.fix).toContain("containers.gallery.sizes");
    expect(errors(implied({ ...c, ...cards({ card: "mdd" }) }))[0]!.fix).toContain('did you mean "md"');
  });
});

describe("an undeclared value in a condition (acceptance 4)", () => {
  const button = (mode: object) => ({ components: { button: { css: { padding: "1rem" }, when: [{ if: { mode }, css: { padding: "2rem" } }] } } });
  it("a condition value no table declares is an error naming the table that declares the mode, with did-you-mean", () => {
    const e = errors(implied({ ...spacing(), ...button({ density: "compat" }) }));
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ code: "build.mode-value-unknown", path: "components.button.when[0].if.mode.density" });
    expect(e[0]!.problem).toContain("the table on layout.spacing");
    expect(e[0]!.fix).toContain('did you mean "compact"');
    expect(e[0]!.sources).toEqual([{ path: "layout.spacing.modes.density.compact" }]);
    expect(errors(implied({ ...spacing(), ...button({ density: "compact" }) }))).toEqual([]);
  });
  it("a value of a written mode names its registry entry", () => {
    const e = errors(implied({ modes: { tone: ["neutral", "danger"] }, ...button({ tone: "warning" }) }));
    expect(e).toHaveLength(1);
    expect(e[0]!.problem).toContain("modes.tone");
    expect(e[0]!.sources).toEqual([{ path: "modes.tone" }]);
  });
  it("a mode nothing declares is an error; a condition does not declare a mode", () => {
    const e = errors(implied(button({ density: "compact" })));
    expect(e.map((m) => m.code)).toEqual(["build.mode-unknown"]);
    expect(implied(button({ density: "compact" })).implied).toEqual({});
  });
  it("the theme mode: a condition implies it, and only light and dark exist unless a table or entry says more", () => {
    const ok = implied(button({ theme: "dark" }));
    expect(ok.implied.modes).toEqual({ theme: ["light", "dark"] });
    expect(errors(ok)).toEqual([]);
    const e = errors(implied(button({ theme: "dim" })));
    expect(e).toHaveLength(1);
    expect(e[0]!.problem).toContain('"dim"');
    expect(errors(implied({ ...button({ theme: "dim" }), colors: { ink: { base: "#000", modes: { theme: { dim: "#222" } } } } }))).toEqual([]);
  });
  it("sets and a utility's modes are checked the same way", () => {
    const sets = errors(implied({ ...spacing(), components: { menu: { sets: { density: "tiny" }, css: { padding: "1rem" } } } }));
    expect(sets.map((m) => m.path)).toEqual(["components.menu.sets.density"]);
    const u = errors(implied({ ...spacing(), utilities: { spacing: { modes: ["compact", "tiny"] } } }));
    expect(u.map((m) => [m.code, m.path])).toEqual([["build.mode-value-unknown", "utilities.spacing.modes[1]"]]);
  });
  it("an on/off mode is used with true; a named value on it, or true on a named mode, is an error", () => {
    const dense = { layout: { gutters: { base: 16, modes: { dense: { true: 8 } } } } };
    expect(errors(implied({ ...dense, ...button({ dense: true }) }))).toEqual([]);
    expect(errors(implied({ ...dense, ...button({ dense: "yes" }) }))).toHaveLength(1);
    expect(errors(implied({ ...spacing(), ...button({ density: true }) }))).toHaveLength(1);
  });
  it("buildRegistry gives the notes, the errors and the context in one list", () => {
    const c = build({ ...spacing(), colors: { surface: ["#fff", "#000"] }, ...button({ density: "compat" }) });
    expect(c.messages.map((m) => m.code)).toEqual(["build.mode-value-unknown", "build.implied"]);
    expect(Object.keys(c.context.modes)).toEqual(["density", "theme"]);
  });
  it("the new codes are registered", () => {
    for (const code of ["build.implied", "build.breakpoint-unknown", "build.container-unknown"]) expect(CODES).toHaveProperty([code]);
  });
  it("a pair is read by the walk and is never dangling", () => {
    const raw = { format: 2, colors: { surface: ["#fff", "#000"] } } as never;
    const refs = referencesOf(raw, RawTheme);
    expect(refs.map((r) => r.kind)).toEqual(["pair"]);
    expect(resolves(factsOf(raw as never, RawTheme), refs[0]!)).toBe(true);
  });
});

describe("review fixes (Q595, Q596)", () => {
  const ok = (r: { messages: Message[] }) => expect(errors(r), JSON.stringify(r.messages)).toEqual([]);
  const button = (mode: object) => ({ components: { button: { css: { padding: "1rem" }, when: [{ if: { mode }, css: { padding: "2rem" } }] } } });

  it("brands: a pair with no theme mode in the base errors; a brand's at is checked and implies nothing", () => {
    const pair = { brands: { r: { colors: { a: ["#111", "#222"] } } } };
    expect(errors(implied({ colors: { a: "#fff" }, ...pair })).map((m) => [m.code, m.path])).toEqual([["build.mode-unknown", "brands.r.colors.a"]]);
    ok(implied({ colors: { a: ["#fff", "#000"] }, ...pair }));
    const at = { colors: { a: "#fff" }, brands: { r: { colors: { a: { base: "#111", at: { md: "#222" } } } } } };
    const r = implied(at);
    expect(r.implied.breakpoints).toBeUndefined();
    expect(errors(r).map((m) => [m.code, m.path])).toEqual([["build.breakpoint-unknown", "brands.r.colors.a.at.md"]]);
    expect(errors(r)[0]!.fix).toContain("breakpoints");
    ok(implied({ ...at, layout: { gutters: { base: 16, at: { md: 24 } } } }));
    expect(errors(implied({ ...at, breakpoints: { sm: 600 } })).map((m) => m.code)).toEqual(["build.breakpoint-unknown"]);
  });

  it("a partial scheme keeps light and dark (Q435, Q594)", () => {
    for (const modes of [{ theme: { scheme: { dim: "dark" } } }, {}]) {
      const c = build({ modes, colors: { surface: ["#fff", "#000"] } });
      ok(c);
      expect(values(c.context.modes["theme"]).values).toEqual(modes.theme ? ["light", "dark", "dim"] : ["light", "dark"]);
    }
  });

  it("the fix texts pass when written", () => {
    // mode-unknown: the table form, then the written list (no "default": it is reserved)
    const e = errors(implied(button({ density: "compact" })))[0]!;
    expect(e.fix).toContain("modes: { density: { compact: … } }");
    expect(e.fix).toContain('modes: { density: ["normal", "compact"] }');
    ok(build({ ...button({ density: "compact" }), ...spacing() }));
    ok(build({ ...button({ density: "compact" }), modes: { density: ["normal", "compact"] } }));
    // an on/off mode
    expect(errors(implied(button({ dense: true })))[0]!.fix).toContain("modes: { dense: [true] }");
    ok(build({ ...button({ dense: true }), modes: { dense: [true] } }));
    // the theme mode's third value: the suggested entry
    const t = errors(implied(button({ theme: "dim" })))[0]!;
    expect(t.fix).toContain('modes: { theme: { values: ["light", "dark", "dim"], scheme: { dim: "dark" } } }');
    ok(build({ ...button({ theme: "dim" }), modes: { theme: { values: ["light", "dark", "dim"], scheme: { dim: "dark" } } } }));
    // an implied density: the list form lists every value
    const d = errors(implied({ ...spacing(), ...button({ density: "tiny" }) }))[0]!;
    expect(d.fix).toContain('modes: { density: ["normal", "compact", "tiny"] }');
    ok(build({ ...spacing(), ...button({ density: "tiny" }), modes: { density: ["normal", "compact", "tiny"] } }));
    expect(build({ ...spacing({ tiny: { base: 2 } }), ...button({ density: "tiny" }) }).messages.filter((m) => m.level === "error")).toEqual([]);
  });

  it("every breakpoint counts as a use (Q596): utilities at: true, a fixed container, a responsive axis", () => {
    const forms: R[] = [
      { utilities: { colors: { at: true } } },
      { layout: { container: { base: "fixed", maxWidth: 1200 } } },
      { components: { actions: { axes: { direction: { $responsive: true, column: { css: { flexDirection: "column" } }, row: { css: { flexDirection: "row" } } } }, css: { display: "flex" } } } },
    ];
    for (const f of forms) {
      const r = implied(f);
      expect(r.implied.breakpoints, JSON.stringify(f)).toBe(true);
      expect(notes(r)[0]!.problem).toContain("breakpoints: standard set");
      expect(errors(r)).toEqual([]);
    }
    expect(implied({ breakpoints: { md: 768 }, ...forms[0]! }).implied.breakpoints).toBeUndefined();
    // a responsive list names breakpoints: each is read
    const list = { components: { actions: { axes: { direction: { $responsive: ["xxl"], column: {}, row: {} } }, css: { display: "flex" } } } };
    expect(errors(implied(list)).map((m) => m.code)).toEqual(["build.breakpoint-unknown"]);
  });

  it("a part's container name is read, and checked", () => {
    const part = (name: string) => ({ components: { card: { parts: { root: { container: name, css: { padding: "1rem" } } } } } });
    expect(errors(implied(part("card"))).map((m) => m.code)).toEqual(["build.container-unknown"]);
    ok(implied({ containers: { $sizes: { sm: 280 }, card: {} }, ...part("card") }));
  });

  it("a bare utility value names one mode, or errors naming the modes (Q417)", () => {
    const both = { modes: { size: ["sm", "lg"], tone: ["sm", "danger"] } };
    const u = (modes: string[]) => ({ ...both, utilities: { spacing: { modes } } });
    const e = errors(implied(u(["sm"])));
    expect(e).toHaveLength(1);
    expect(e[0]!.problem).toContain("size, tone");
    expect(e[0]!.fix).toContain('"size=sm"');
    ok(implied(u(["size=sm", "danger"])));
  });

  it("a utility's theme=dark implies the theme mode like a condition", () => {
    const r = implied({ utilities: { colors: { modes: ["theme=dark"] } } });
    expect(r.implied.modes).toEqual({ theme: ["light", "dark"] });
    ok(r);
  });

  it("implied modes come in first-use order; written modes first", () => {
    const pairFirst = implied({ colors: { a: ["#fff", "#000"] }, ...spacing() });
    expect(Object.keys(pairFirst.implied.modes!)).toEqual(["theme", "density"]);
    const tableFirst = implied({ ...spacing(), colors: { a: ["#fff", "#000"] } });
    expect(Object.keys(tableFirst.implied.modes!)).toEqual(["density", "theme"]);
    const c = build({ ...spacing(), colors: { a: ["#fff", "#000"] }, modes: { tone: ["a", "b"] } });
    expect(Object.keys(c.context.modes)).toEqual(["tone", "density", "theme"]);
  });

  it("the note names a table's token, with a table nested in a cell, and a mixed on/off mode prints the error only", () => {
    const nested = { colors: { fill: { base: "#000", modes: { theme: { dark: { base: "#111", modes: { tone: { danger: "#f00" } } } } } } } };
    const e = errors(implied({ ...nested, ...button({ tone: "warn" }) }));
    expect(e[0]!.problem).toContain("the table on colors.fill");
    expect(e[0]!.problem).not.toContain("modes.theme");
    const m = build({ layout: { gutters: { base: 1, modes: { dense: { true: 8 } } }, spacing: { base: 1, modes: { dense: { tight: 8 } } } } });
    expect(m.messages.map((x) => x.code)).toEqual(["build.mode-on-off-mixed"]);
  });

  it("a table key named default is reserved", () => {
    const e = errors(implied(spacing({ default: { base: 1 } })));
    expect(e.map((m) => [m.code, m.path])).toEqual([["name.reserved", "layout.spacing.modes.density.default"]]);
  });

  it("a written theme entry with no values implies light and dark, used or not", () => {
    const c = build({ modes: { theme: { default: "dark" } } });
    ok(c);
    expect(values(c.context.modes["theme"]).values).toEqual(["light", "dark"]);
    expect(values(c.context.modes["theme"]).default).toBe("dark");
  });

  it("the note caps its sources at three per entry and keeps every use on implied.uses", () => {
    const many = Object.fromEntries(["a", "b", "c", "d", "e"].map((k) => [k, { base: 1, modes: { density: { compact: 2 } } }]));
    const r = implied({ layout: { spacing: many } });
    expect(notes(r)[0]!.sources).toHaveLength(3);
    expect(notes(r)[0]!.problem).toContain("and 2 more uses");
    expect(r.implied.uses!.modes["density"]).toHaveLength(5);
  });
});

// ---- the reference examples. Each file's facts are written from the example's own comment (quoted in `says`), not from the output.

const EXAMPLES = process.env["REFRACT_EXAMPLES_DIR"] ?? fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url));
const FOLDERS = ["modes", "breakpoints", "containers"];
const DENSITY = ["default", "compact"];
const THEME = ["light", "dark"];
/**
 * The implied registry each example's comment states, and the line(s) of the file that state it (`says`, each checked to be in the file).
 * A row with no `says` is a file whose comments do not state the implied set: its facts are what the file's own tables and pairs make
 * (said so in `note`).
 */
const SAYS: Record<string, { modes?: Record<string, (string | true)[]>; breakpoints?: true; says?: string[]; note?: string }> = {
  "colors/03-light-dark.ts": { modes: { theme: THEME }, says: ["A pair implies the `theme` mode, bound to the OS"] },
  "colors/09-mode-tables.ts": { modes: { theme: THEME, tone: ["default", "neutral", "danger", "success"] }, says: ["a table on another mode declares that mode by itself", "A pair is shorthand for a `theme` table"] },
  "modes/01-a-dark-value.ts": { modes: { theme: THEME }, says: ["it declares the theme mode by itself", "The build notes it once"] },
  "modes/02-a-third-theme-value.ts": { says: ["a written entry lists its values and replaces the implied one"] },
  "modes/03-a-second-mode.ts": { modes: { density: DENSITY }, says: ["this table declares it. Its values are `default`"] },
  "modes/04-combinations.ts": { modes: { tone: ["default", "danger", "warning"], theme: THEME }, says: ["`tone` is the implied mode with the values default, danger and warning, and `theme` the implied one with light and dark"] },
  "modes/05-on-and-off-modes.ts": { modes: { dense: [true] }, says: ["A table keyed only by `true` implies an on/off mode"] },
  "modes/06-typos.ts": { modes: { density: DENSITY }, says: ["`density` is implied by this table"] },
  "modes/07-binding-to-the-os.ts": { modes: { theme: THEME }, note: "no comment states the implied theme mode; the pair on surface and ink makes it" },
  "modes/08-a-mode-on-a-part.ts": { modes: { density: DENSITY }, says: ["`density` is declared by this table"] },
  "modes/09-sets.ts": { modes: { theme: THEME }, says: ['`theme: "dark"` here is a use of the theme mode, so it is implied, as a pair would imply it'] },
  "modes/10-mode-utilities.ts": { modes: { density: DENSITY, theme: THEME }, says: ["`dark` is a value of the implied theme mode"] },
  "modes/11-the-toggle-and-first-paint.ts": { modes: { density: DENSITY, theme: THEME }, note: "no comment states the implied modes; the pairs and the density table make them" },
  "modes/12-beast-mode.ts": { modes: { density: DENSITY, dense: [true] }, says: ["`density` and `dense` are not written: the tables on `layout.spacing` and `layout.gutters` declare them"] },
  "breakpoints/02-a-token-at-md.ts": { breakpoints: true, says: ["so the theme has the standard set"] },
  "breakpoints/07-a-token-with-steps-and-cells.ts": { modes: { density: DENSITY }, says: ["which the table implies"] },
  "breakpoints/14-beast-mode.ts": { modes: { density: DENSITY }, note: "no comment states it; the written breakpoints stay and the density table makes the mode" },
};
const found = existsSync(EXAMPLES) ? FOLDERS.flatMap((d) => readdirSync(path.join(EXAMPLES, d)).filter((f) => f.endsWith(".ts")).sort().map((f) => `${d}/${f}`)) : [];

describe.skipIf(!existsSync(EXAMPLES))("the reference examples build a full registry with no error", () => {
  it("finds the 37 files of the three folders", () => {
    expect(found.length).toBe(37);
  });
  for (const file of [...found, "colors/03-light-dark.ts", "colors/09-mode-tables.ts"]) {
    it(file, async () => {
      const raw = (await import(/* @vite-ignore */ path.join(EXAMPLES, file))).default as R;
      const r = impliedRegistry(raw as never, { grammar: RawTheme });
      const want = SAYS[file];
      const src = readFileSync(path.join(EXAMPLES, file), "utf8");
      for (const q of want?.says ?? []) expect(src.includes(q), `${file} says: ${q}`).toBe(true);
      expect(r.messages.filter((m) => m.level !== "note"), JSON.stringify(r.messages)).toEqual([]);
      expect(r.implied.modes ?? {}, want?.says?.join(" / ") ?? want?.note ?? "the comment states nothing implied").toEqual(want?.modes ?? {});
      expect(r.implied.breakpoints).toBe(want?.breakpoints);
      expect(r.implied.containers).toBeUndefined();
      const built = buildRegistry(raw as never, { grammar: RawTheme });
      expect(built.messages.filter((m) => m.level === "error"), JSON.stringify(built.messages)).toEqual([]);
      // one note, naming every implied entry
      const noted = built.messages.filter((m) => m.code === "build.implied");
      expect(noted).toHaveLength(want?.modes || want?.breakpoints ? 1 : 0);
      for (const n of Object.keys(want?.modes ?? {})) expect(noted[0]!.problem).toContain(`${n} (`);
      if (want?.breakpoints) expect(noted[0]!.problem).toContain("breakpoints: standard set");
      // the declared registry holds every implied mode
      for (const n of Object.keys(want?.modes ?? {})) expect(built.context.modes[n], n).toBeDefined();
    });
  }
  it("modes/08: a condition value the table does not declare errors naming the table", async () => {
    const raw = structuredClone((await import(/* @vite-ignore */ path.join(EXAMPLES, "modes/08-a-mode-on-a-part.ts"))).default) as R;
    raw["components"]["button"]["when"][0]["if"]["mode"]["density"] = "compat";
    const e = errors(impliedRegistry(raw as never, { grammar: RawTheme }));
    expect(e).toHaveLength(1);
    expect(e[0]!.problem).toContain("layout.spacing");
  });
  it("containers/01: a container that is not declared errors, naming it", async () => {
    const raw = structuredClone((await import(/* @vite-ignore */ path.join(EXAMPLES, "containers/01-one-container.ts"))).default) as R;
    delete raw["containers"]["card"];
    // the part's `container: true` still declares it (ADR 0004 decision 2): the read is undeclared only once the part stops establishing one
    expect(errors(impliedRegistry(structuredClone(raw) as never, { grammar: RawTheme }))).toEqual([]);
    delete raw["components"]["card"]["parts"]["root"]["container"];
    const e = errors(impliedRegistry(raw as never, { grammar: RawTheme }));
    expect(e.length).toBeGreaterThan(0);
    expect(e.every((m) => m.code === "build.container-unknown" && m.problem.includes('"card"'))).toBe(true);
  });
});
