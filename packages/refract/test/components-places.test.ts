// M1.T5.S2 (step 141): band, position and the env layer of each composed entry (S0 §4.1, Q869), `not: ["disabled"]` and
// `negatesDisabled` (Q238, Q870), `condition.duplicate` (S0 §3), `before`/`after` content (A0004.2), the C13 short string.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { axesRegistry, composeEntries, lowerComponents } from "../src/core/model/components";
import { conditionKey, conditionText } from "../src/core/model/condition";
import { buildContext } from "../src/core/model/context";
import { findDuplicates, placeOf, placeParts, pseudoContent, textOptions } from "../src/core/model/places";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const key = (c: R) => conditionKey(c as never);
const ctxOf = (raw: R = {}) => {
  const { context } = buildContext({ format: 2, ...raw } as never);
  return { ...context, axes: axesRegistry({ format: 2, ...raw }) };
};
const run = (raw: R) => {
  const theme = { format: 2, ...raw };
  const lowered = lowerComponents(theme);
  const context = ctxOf(raw);
  const composed = composeEntries(lowered.entries, theme, context);
  return { lowered, composed, placed: placeParts(composed.composed, context), context };
};
const BANDS = { base: 0, interactive: 1, selected: 2, "invalid-disabled": 3 };

describe("band and position (S0 §4.1)", () => {
  const ctx = ctxOf({ states: { busy: [{ aria: "busy" }], opened: [{ data: { state: "open" } }], pressing: { as: "active", members: [{ data: "pressing" }] }, loud: [{ state: "hover" }, { state: "checked" }], selected: [{ aria: { foo: "x" } }] } });
  const place = (c: R) => placeOf(c as never, ctx);
  const pos = (s: string) => ctx.vocabulary.states.find((x) => x.name === s)!.position;
  it("the latest state anywhere; any takes its highest; not never counts", () => {
    expect(place({})).toEqual({ layer: 0, band: 0, position: -1 });
    expect(place({ state: { all: ["hover"] } })).toEqual({ layer: 0, band: BANDS.interactive, position: pos("hover") });
    expect(place({ state: { all: ["checked", "hover"] } })).toEqual({ layer: 0, band: BANDS.selected, position: pos("checked") });
    expect(place({ state: { any: ["checked", "hover"] } })).toEqual({ layer: 0, band: BANDS.selected, position: pos("checked") });
    expect(place({ state: { all: ["hover"], not: ["disabled"] } })).toEqual({ layer: 0, band: BANDS.interactive, position: pos("hover") });
    expect(place({ within: { part: "x.root", state: { all: ["invalid"] } } })).toEqual({ layer: 0, band: BANDS["invalid-disabled"], position: pos("invalid") });
    expect(place({ has: { state: { all: ["checked"] } }, state: { all: ["hover"] } })).toEqual({ layer: 0, band: BANDS.selected, position: pos("checked") });
  });
  it("an aria pair sits where its state does, a member a theme added included; data and other aria at the base band's last place", () => {
    expect(place({ aria: { current: "page" } })).toEqual({ layer: 0, band: BANDS.selected, position: pos("current") });
    expect(place({ aria: { current: "false" } })).toEqual({ layer: 0, band: 0, position: 7 });
    expect(place({ aria: { foo: "x" } })).toEqual({ layer: 0, band: BANDS.selected, position: pos("selected") });
    const last = Math.max(...ctx.vocabulary.states.filter((s) => s.core && s.band === "base").map((s) => s.position)) + 1;
    expect(place({ data: { open: "" } })).toEqual({ layer: 0, band: 0, position: last });
    expect(place({ aria: { busy: "true" } })).toEqual({ layer: 0, band: 0, position: last });
  });
  it("one selector, one place (Q876): an alias of an unowned member sits where its member's spelling does", () => {
    expect(place({ state: { all: ["opened"] } })).toEqual(place({ data: { state: "open" } }));
    expect(place({ state: { all: ["busy"] } })).toEqual(place({ aria: { busy: "true" } }));
    expect(pos("busy")).toBe(7); // the base band has 7 positions (ADR 0004 d7: comma-separated states share one; step 144)
  });
  it("an alias directly after as (Q1258), else at its latest member", () => {
    const p = place({ state: { all: ["pressing"] } });
    expect([p.band, p.position > pos("active"), p.position < pos("active") + 1]).toEqual([BANDS.interactive, true, true]);
    expect(place({ state: { all: ["loud"] } })).toEqual({ layer: 0, band: BANDS.selected, position: pos("checked") });
  });
  it("an accessibility env is layer 1, keeping the state's band and position (Q869); print is layer 0", () => {
    expect(place({ env: ["reduced-motion"], state: { all: ["pressed"] } })).toEqual({ layer: 1, band: BANDS.selected, position: pos("pressed") });
    expect(place({ env: ["print"] })).toEqual({ layer: 0, band: 0, position: -1 });
  });
});

describe("not: [disabled] (Q238, Q870)", () => {
  const entries = (raw: R, part = "root") => run(raw).placed.find((p) => p.part === part)!;
  it("a part with a disabled entry: hover and active (own or contributed) gain not; hover with disabled, has/within reads don't", () => {
    const p = entries({
      colors: { mixins: { press: { states: { active: { css: { color: "navy" } } } } } },
      components: {
        b: {
          use: ["colors.mixins.press"],
          states: { hover: { css: { color: "blue" } }, disabled: { css: { opacity: 0.5 }, states: { hover: { css: { color: "gray" } } } } },
          when: [{ if: { within: { part: "root", state: "hover" } }, css: { outlineWidth: 1 } }],
        },
      },
    });
    expect(p.entries.map((e) => conditionKey(e.condition))).toEqual([
      key({ state: { all: ["active"], not: ["disabled"] } }),
      key({ state: { all: ["hover"], not: ["disabled"] } }),
      key({ state: { all: ["disabled"] } }),
      key({ state: { all: ["disabled", "hover"] } }),
      key({ within: { part: "b.root", state: { all: ["hover"] } } }),
    ]);
    expect(p.negatesDisabled).toBeUndefined();
  });
  it("an any or an alias holding hover gets no not; the part says negatesDisabled", () => {
    const p = entries({ states: { poke: [{ state: "hover" }, { state: "focus" }] }, components: { b: { states: { disabled: { css: { opacity: 0.5 } }, poke: { css: { color: "red" } } }, when: [{ if: { state: { any: ["hover", "focus"] } }, css: { color: "blue" } }] } } });
    expect(p.entries.every((e) => !e.condition.state?.not)).toBe(true);
    expect(p.negatesDisabled).toBe(true);
  });
  it("a has read and a pointer state on another box keep theirs; a disabled hover-alias entry doesn't set the flag (Q878)", () => {
    const p = entries({
      states: { poke: [{ state: "hover" }] },
      components: { b: { pseudo: { before: { css: { content: '""' }, states: { disabled: { css: { opacity: 0.5 } }, hover: { css: { opacity: 1 } } } } }, states: { hover: { css: { color: "blue" } } }, when: [{ if: { has: { state: "hover" } }, css: { color: "navy" } }] } },
    });
    expect(p.entries.map((e) => conditionKey(e.condition))).toEqual([
      key({ state: { all: ["hover"] } }),
      key({ has: { state: { all: ["hover"] } } }),
      key({ pseudo: "before" }),
      key({ pseudo: "before", state: { all: ["disabled"] } }),
      key({ pseudo: "before", state: { all: ["hover"], not: ["disabled"] } }),
    ]);
    // identity stays the authored one
    expect(p.entries[4]!.identity).toBe(key({ pseudo: "before", state: { all: ["hover"] } }));
    const q = entries({ states: { poke: [{ state: "hover" }] }, components: { b: { states: { disabled: { css: { opacity: 0.5 }, states: { poke: { css: { color: "gray" } } } } } } } });
    expect(q.negatesDisabled).toBeUndefined();
  });
  it("no disabled entry: no change", () => {
    const p = entries({ components: { b: { states: { hover: { css: { color: "blue" } } } } } });
    expect(p.entries[0]!.condition).toEqual({ state: { all: ["hover"] } });
  });
});

describe("duplicates and pseudo content", () => {
  it("a states key and the same when entry are one entry: condition.duplicate at the later, naming the earlier", () => {
    const r = run({ components: { x: { states: { hover: { css: { color: "red" } } }, when: [{ if: { state: "hover" }, css: { color: "blue" } }] } } });
    expect(findDuplicates(r.lowered.entries, r.context).map((m) => [m.code, m.path, m.problem, m.sources])).toEqual([["condition.duplicate", "components.x.when[0]", "this entry (hover) is the same entry as components.x.states.hover: one condition, written twice", [{ path: "components.x.states.hover" }]]]);
  });
  it("states print in state order in a message; depth alone is named", () => {
    const r = run({ components: { x: { when: [{ if: { state: ["checked", "hover"] }, css: { color: "red" } }, { if: { state: ["hover", "checked"] }, css: { color: "blue" } }] } } });
    expect(findDuplicates(r.lowered.entries, r.context)[0]!.problem).toContain("(hover:checked)");
    const d = run({ components: { m: { nests: true, parts: { item: { when: [{ if: { within: { part: "item", state: "expanded" } }, css: { color: "red" } }, { if: { within: { part: "item", state: "expanded", depth: 2 } }, css: { color: "blue" } }] } } } } });
    expect(findDuplicates(d.lowered.entries, d.context)[0]!.problem).toContain("differ only in within.depth");
  });
  it("a contribution of the same identity is no duplicate", () => {
    const r = run({ colors: { mixins: { a: { states: { hover: { css: { color: "red" } } } } } }, components: { x: { use: ["colors.mixins.a"], states: { hover: { css: { color: "blue" } } } } } });
    expect(findDuplicates(r.lowered.entries, r.context)).toEqual([]);
  });
  it("before/after with no content once composed is build.pseudo-content; content from a mixin counts; a conditioned entry needs none", () => {
    const bad = run({ components: { x: { pseudo: { before: { css: { color: "red" } }, placeholder: { css: { color: "gray" } } } } } });
    expect(pseudoContent(bad.composed.composed).map((m) => [m.code, m.path])).toEqual([["build.pseudo-content", "components.x.pseudo.before"]]);
    const mixin = run({ colors: { mixins: { box: { pseudo: { after: { css: { content: '""' } } } } } }, components: { x: { use: ["colors.mixins.box"], pseudo: { after: { css: { color: "red" }, when: [{ if: { state: "hover" }, css: { color: "blue" } }] } } } } });
    expect(pseudoContent(mixin.composed.composed)).toEqual([]);
  });
});

describe("the C13 short string (Q232)", () => {
  const t = (c: R, component?: string) => conditionText(c as never, component !== undefined ? { component } : {});
  it("through build(): condition.duplicate and build.pseudo-content are emitted", async () => {
    const r = await build({ format: 2, components: { x: { states: { hover: { css: { color: "red" } } }, when: [{ if: { state: "hover" }, css: { color: "blue" } }], pseudo: { after: { css: { color: "red" } } } } } } as never, NONE);
    expect(r.messages.filter((m) => m.level === "error").map((m) => [m.code, m.path])).toEqual([
      ["condition.duplicate", "components.x.when[0]"],
      ["build.pseudo-content", "components.x.pseudo.after"],
    ]);
  });
  it.each<[R, string, string?]>([
    [{}, "base"],
    [{ axis: { kind: "soft" }, state: { all: ["hover"] } }, "kind=soft:hover"],
    [{ axis: { elevated: "true" } }, "elevated=true"],
    [{ within: { part: "b.root", state: { all: ["hover"] } } }, "within(root/hover)", "b"],
    [{ within: { part: "sidebar.root", axis: { collapsed: "true" } } }, "within(sidebar.root/collapsed=true)", "b"],
    [{ within: { part: "b.root", state: { all: ["hover"] }, disabled: true } }, "within(root/hover:with-disabled)", "b"],
    [{ has: { part: "b.input", state: { all: ["checked"] } } }, "has(input/checked)", "b"],

    [{ state: { all: ["hover"] }, pseudo: "before" }, "hover::before"],
    [{ pseudo: "before" }, "::before"],
    [{ container: { card: { min: "sm", max: "md" } } }, "@card/sm-to-md"],
    [{ at: { max: "sm" } }, "max-sm"],
    [{ at: { only: "md" } }, "only-md"],
    [{ at: { min: "md" } }, "md"],
    [{ mode: { tone: "danger" } }, "mode.tone=danger"],
    [{ data: { state: "open" }, aria: { current: "page" } }, "data-state=open:aria-current=page"],
    [{ env: ["reduced-motion"], state: { all: ["focusVisible"] } }, "focus-visible:reduced-motion"],
  ])("%j → %s", (c, s, comp) => expect(t(c, comp)).toBe(s));
  it("with the context: states in state order (the corpus's any(hover,focus-within)), on/off axes by name", () => {
    const ctx = ctxOf({ components: { card: { axes: { elevated: { true: {} }, kind: ["a", "b"] } } } });
    const o = textOptions(ctx, "card");
    expect(conditionText({ state: { all: ["checked", "hover"] } }, o)).toBe("hover:checked");
    expect(conditionText({ state: { any: ["focusWithin", "hover"] } }, o)).toBe("any(hover,focus-within)");
    expect(conditionText({ axis: { elevated: "true", kind: "a" } }, o)).toBe("elevated:kind=a");
  });
});

// ---- the reference examples: no new error
describe("141: the examples place with no error", () => {
  const dir = [process.env["REFRACT_EXAMPLES_DIR"], fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url))].find((c) => c !== undefined && existsSync(join(c, "components")));
  const required = Boolean(process.env["CI"] ?? process.env["REFRACT_EXAMPLES_DIR"]);
  if (!dir && required) it("the examples corpus is found", () => expect.fail("the examples corpus is missing: set REFRACT_EXAMPLES_DIR"));
  const suite = dir ? describe : describe.skip;
  const files = dir ? ["components", "states"].flatMap((d) => readdirSync(join(dir, d)).filter((f) => /^\d\d-.*\.ts$/.test(f)).map((f) => `${d}/${f}`)) : [];
  suite("built for real", () => {
    it.each(files)("%s", async (rel) => {
      const theme = ((await import(/* @vite-ignore */ pathToFileURL(join(dir!, rel)).href)) as R)["default"];
      const r = await build(structuredClone(theme), NONE);
      expect(r.messages.filter((m) => ["condition.duplicate", "build.pseudo-content"].includes(m.code))).toEqual([]);
    });
  });
});
