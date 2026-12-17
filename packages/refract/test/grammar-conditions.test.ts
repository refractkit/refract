// M1.T1.S6: conditions, `when` lists, the modes and states registries (A0004.4, A0004.5, A0002.10, A0003.1–A0003.3).
import { Ajv2020 } from "ajv/dist/2020.js";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { CODES } from "../src/core/messages/index";
import { CONTENT, CORE_STATES, parseBind, STATE_ARIA, whenList } from "../src/core/grammar/index";
import { RawTheme, RawThemeJson } from "../src/subsystems/index";
import type { ConditionPlace, Source } from "../src/core/grammar/index";
import { checkShape, def, emitJsonSchema, emitTs, obj, opt } from "../src/core/schema/index";

const theme = (o: object) => ({ format: 2, ...o });
const ts = (d: unknown) => checkShape(RawTheme, d);
const json = (d: unknown) => checkShape(RawThemeJson, d);
const at = (ms: ReturnType<typeof ts>) => ms.map((m) => `${m.code} ${m.path}`);

const PART: ConditionPlace = { component: true };
const MIXIN: ConditionPlace = { component: false };
const holder = (place: ConditionPlace, source: Source = "ts") =>
  def(`Holder${place.component}${source}`, () => obj({ when: opt(whenList(place, place.component ? CONTENT.part(source) : CONTENT.foundationMixin(source), place.component ? "Part" : "FoundationMixin")) }));
const part = (when: unknown[], place = PART) => checkShape(holder(place), { when });
const child = (when: unknown[], place = PART) => checkShape(holder(place).partial(), { when });
const cond = (c: unknown, place = PART) => part([{ if: c, css: {} }], place);
const one = (c: unknown, place = PART) => {
  const ms = cond(c, place);
  expect(ms).toHaveLength(1);
  return ms[0]!;
};

const JSON_GOLDENS = ["json/theme.json", "json/brand-blue.json", "extras/json/extras.json", "harmony/json/harmony.json", "harmony/json/clash.json", "structures/json/structures.json"];
const readJson = (f: string): Record<string, unknown> => JSON.parse(readFileSync(golden(...f.split("/")), "utf8")) as Record<string, unknown>;

describe("goldens", () => {
  it("every part's and pseudo block's when list in the goldens reads under its component's place", () => {
    let n = 0;
    for (const f of JSON_GOLDENS) {
      const comps = (readJson(f)["components"] ?? {}) as Record<string, { nests?: boolean; parts?: Record<string, unknown> }>;
      for (const [c, comp] of Object.entries(comps)) {
        const walk = (v: unknown, path: string): void => {
          if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${path}[${i}]`));
          if (!v || typeof v !== "object") return;
          for (const [k, x] of Object.entries(v)) {
            if (k === "when" && Array.isArray(x)) {
              n++;
              expect({
                at: `${f} ${path}`,
                m: checkShape(holder({ component: true }, "json"), { when: x }),
              }).toEqual({ at: `${f} ${path}`, m: [] });
            } else walk(x, `${path}.${k}`);
          }
        };
        walk(comp, `components.${c}`);
      }
    }
    expect(n).toBeGreaterThanOrEqual(5);
  });
});

describe("1. the condition keys and their forms", () => {
  it("every key's forms pass", () => {
    const ok = [
      { state: "hover" },
      { state: ["checked", "disabled"] },
      { state: { any: ["hover", "focusWithin"] } },
      { aria: "haspopup" },
      { aria: ["haspopup", "busy"] },
      { aria: { current: "page", sort: "ascending", expanded: "false" } },
      { axis: { kind: "solid", size: "md" } },
      { axis: { cols: 3, elevated: true } },
      { mode: { theme: "dark", tone: "danger" } },
      { mode: { dense: true } },
      { at: "md" },
      { at: { max: "sm" } },
      { at: { only: "md" } },
      { at: { min: "sm", max: "lg" } },
      { container: { card: "md", panel: { max: "sm" } } },
      { data: "active" },
      { data: { state: "open" } },
      { env: "reduced-motion" },
      { env: { dir: "rtl" } },
      { env: ["print", { dir: "ltr" }] },
      { has: { part: "input", state: "checked" } },
      { within: { part: "root", state: "hover" } },
      {
        within: {
          part: "card.root",
          axis: { kind: "inset" },
          has: { state: "checked" },
          disabled: true,
        },
      },
      { at: "md", state: "hover", mode: { tone: "danger" } },
    ];
    for (const c of ok) expect({ c, m: cond(c) }).toEqual({ c, m: [] });
  });
  it("the key set is closed; an empty condition is an error", () => {
    expect(one({ media: "md" })).toMatchObject({
      code: "shape.unknown-key",
      path: "when[0].if.media",
    });
    expect(one({ stat: "hover" })).toMatchObject({
      code: "shape.unknown-key",
      fix: 'did you mean "state"?',
    });
    expect(one({})).toMatchObject({ code: "shape.empty", path: "when[0].if" });
    expect(at(part([{ css: {} }]))).toEqual(["shape.missing-key when[0].if"]);
  });
  it("ranges: { min } alone is the name; { only } takes nothing else", () => {
    expect(one({ at: { min: "md" } })).toMatchObject({
      code: "condition.one-spelling",
      path: "when[0].if.at",
      fix: 'write "md"',
    });
    expect(one({ container: { card: { min: "md" } } })).toMatchObject({
      code: "condition.one-spelling",
    });
    expect(one({ at: { only: "md", max: "lg" } })).toMatchObject({
      code: "shape.unknown-key",
      path: "when[0].if.at.max",
    });
    expect(one({ at: {} })).toMatchObject({ code: "shape.empty", path: "when[0].if.at" });
  });
  it("state: camelCase names, never attribute or direction spellings (Q281)", () => {
    expect(one({ state: "focus-visible" })).toMatchObject({
      code: "condition.one-spelling",
      fix: 'write "focusVisible"',
    });
    expect(one({ state: "aria-pressed" })).toMatchObject({
      code: "condition.one-spelling",
      fix: 'write aria: "pressed" (or the core state that holds it)',
    });
    expect(one({ state: "data-loading" })).toMatchObject({
      code: "condition.one-spelling",
      fix: 'write data: "loading"',
    });
    expect(one({ state: ":hover" })).toMatchObject({
      code: "condition.one-spelling",
      fix: 'write "hover"',
    });
    expect(one({ state: "rtl" })).toMatchObject({
      code: "condition.one-spelling",
      fix: 'write env: { dir: "rtl" }',
    });
    expect(one({ state: [] })).toMatchObject({ code: "shape.empty" });
    expect(one({ state: { any: [] } })).toMatchObject({ code: "shape.empty" });
    expect(at(cond({ state: { all: ["hover"] } }))).toEqual(["shape.missing-key when[0].if.state.any", "shape.unknown-key when[0].if.state.all"]);
  });
  it("aria: a form a core state holds is an error naming the state (Q233, Q442)", () => {
    expect(one({ aria: "pressed" })).toMatchObject({
      code: "condition.one-spelling",
      fix: 'write state: "pressed"',
    });
    expect(one({ aria: "readonly" })).toMatchObject({
      code: "condition.one-spelling",
      fix: 'write state: "readOnly"',
    });
    expect(one({ aria: ["busy", "disabled"] })).toMatchObject({
      path: "when[0].if.aria[1]",
      fix: 'write state: "disabled"',
    });
    expect(one({ aria: { pressed: "true" } })).toMatchObject({
      code: "condition.one-spelling",
      fix: 'write state: "pressed"',
    });
    expect(one({ aria: { checked: "mixed" } })).toMatchObject({
      code: "condition.one-spelling",
      fix: 'write state: "indeterminate"',
    });
    expect(one({ aria: { haspopup: "true" } })).toMatchObject({
      code: "condition.one-spelling",
      fix: 'write the name alone (aria: "haspopup")',
    });
    expect(one({ aria: "aria-haspopup" })).toMatchObject({
      code: "condition.one-spelling",
      fix: 'write "haspopup"',
    });
    expect(one({ aria: "hasPopup" })).toMatchObject({
      code: "shape.pattern",
      fix: 'write "haspopup"',
    });
    expect(one({ aria: {} })).toMatchObject({ code: "shape.empty" });
    // Every core state holding an aria form is named by the check.
    for (const [form, state] of Object.entries(STATE_ARIA)) {
      const [a, v] = form.split("=") as [string, string];
      expect(one({ aria: { [a]: v } }).fix).toBe(`write state: "${state}"`);
      expect(CORE_STATES).toContain(state);
    }
  });
  it("aria forms that are not a state's member stay aria conditions (C21)", () => {
    for (const c of [{ aria: "current" }, { aria: "invalid" }, { aria: { pressed: "mixed" } }, { aria: { invalid: "grammar" } }]) expect({ c, m: cond(c) }).toEqual({ c, m: [] });
  });
  it("a wrong form names the right one", () => {
    const fix = (c: unknown) => cond(c).map((m) => m.fix);
    expect(fix({ mode: "tone.danger" })).toEqual(['write mode: { tone: "danger" }']);
    expect(fix({ mode: { "position.first": true } })).toEqual(['write { position: "first" }']);
    expect(fix({ has: "checked" })).toEqual(['has is always an object: write has: { state: "checked" }']);
    expect(fix({ aria: { expanded: false } })).toEqual(['quote it: "false"']);
    expect(fix({ aria: { level: 2 } })).toEqual(['quote it: "2"']);
    expect(fix({ data: { open: true } })).toEqual(['an attribute that is only present is written by name (data: "open")']);
    expect(fix({ container: "md" })).toEqual(['name the container: container: { card: "md" }']);
    expect(fix({ at: 768 })[0]).toMatch(/^write a breakpoint name \("md"\)/);
    expect(fix({ axis: { kind: ["solid", "soft"] } })[0]).toMatch(/^one value per condition/);
    expect(at(cond({ not: { state: "disabled" } }))).toEqual(["condition.one-spelling when[0].if.not"]);
    expect(at(cond({ state: { not: "disabled" } }))).toEqual(["shape.missing-key when[0].if.state.any", "condition.one-spelling when[0].if.state.not"]);
    expect(at(cond({ has: { data: "open" }, within: { part: "root", data: "open" } }))).toEqual(["condition.place when[0].if.has.data", "condition.place when[0].if.within.data"]);
    expect(at(part([{ if: "hover", css: {} }]))).toEqual(["shape.wrong-form when[0].if"]);
    expect(at(cond({ aria: { label: "" }, data: { state: "" } }))).toEqual(["shape.empty when[0].if.aria.label", "shape.empty when[0].if.data.state"]);
  });
  it("data, env, axis, mode", () => {
    expect(one({ data: "data-loading" })).toMatchObject({
      code: "condition.one-spelling",
      fix: 'write "loading"',
    });
    expect(one({ env: "motion-reduce" })).toMatchObject({
      code: "condition.one-spelling",
      fix: 'write "reduced-motion"',
    });
    expect(one({ env: "rtl" })).toMatchObject({
      code: "condition.one-spelling",
      fix: 'write { dir: "rtl" }',
    });
    expect(one({ env: "dark" })).toMatchObject({
      code: "condition.one-spelling",
      fix: 'write mode: { theme: "dark" }',
    });
    expect(one({ env: { dir: "up" } })).toMatchObject({
      code: "shape.wrong-form",
    });
    expect(one({ mode: { dense: false } })).toMatchObject({
      code: "shape.wrong-form",
      fix: "the off state is the part's own declaration: write it without the condition",
    });
    expect(one({ mode: {} })).toMatchObject({ code: "shape.empty" });
    expect(one({ axis: { cols: 1.5 } })).toMatchObject({
      code: "shape.out-of-range",
    });
    expect(one({ mode: "dark" })).toMatchObject({
      code: "shape.wrong-form",
      fix: 'write mode: { <mode>: "dark" } (mode: { theme: "dark" })',
    });
  });
  it("has and within", () => {
    expect(one({ has: {} })).toMatchObject({ code: "shape.empty" });
    expect(one({ has: "checked" })).toMatchObject({ code: "shape.wrong-form" });
    expect(one({ within: { state: "hover" } })).toMatchObject({
      code: "shape.missing-key",
      path: "when[0].if.within.part",
    });
    expect(one({ within: { part: "a.b.c" } })).toMatchObject({
      code: "shape.pattern",
    });
    expect(one({ within: { part: "root", disabled: false } })).toMatchObject({
      code: "shape.wrong-form",
    });
  });
  it("within.depth: an integer ≥ 1 by shape; outside nests: true it is the validation pass's (Q553)", () => {
    expect(cond({ within: { part: "root", state: "open", depth: 3 } })).toEqual([]);
    expect(one({ within: { part: "root", depth: 0 } })).toMatchObject({ code: "shape.out-of-range" });
    expect(one({ within: { part: "root", depth: 1.5 } })).toMatchObject({ code: "shape.out-of-range" });
  });
  it("a foundation mixin or a global element has no component: axis is an error there (Q403)", () => {
    expect(one({ axis: { kind: "solid" } }, MIXIN)).toMatchObject({
      code: "condition.place",
      path: "when[0].if.axis",
    });
    expect(cond({ within: { part: "root", axis: { kind: "solid" } } }, MIXIN)).toEqual([]);
  });
});

describe("2. when lists", () => {
  it("nested when to any depth (Q237); errors carry the full path", () => {
    const deep = [
      {
        if: { axis: { kind: "soft" } },
        css: {},
        when: [{ if: { state: "hover" }, when: [{ if: { at: "md" }, css: {} }] }],
      },
    ];
    expect(part(deep)).toEqual([]);
    expect(
      at(
        part([
          {
            if: { axis: { kind: "soft" } },
            when: [{ if: { state: "hover" }, when: [{ if: {}, css: {} }] }],
          },
        ]),
      ),
    ).toEqual(["shape.empty when[0].when[0].when[0].if"]);
  });
  it("content keys are closed (css, vars, use, sets; S7 types them, so an empty use list or sets is shape.empty)", () => {
    expect(part([{ if: { state: "hover" }, css: {}, vars: {}, use: ["typography.mixins.control"], sets: { theme: "dark" } }])).toEqual([]);
    expect(at(part([{ if: { state: "hover" }, style: {} }]))).toEqual(["shape.unknown-key when[0].style"]);
  });
  it("remove: true is a child theme's (A0004.6, A0002.10)", () => {
    expect(part([{ if: { state: "hover" }, remove: true }])).toMatchObject([{ code: "condition.place", path: "when[0].remove" }]);
    expect(child([{ if: { state: "hover" }, remove: true }])).toEqual([]);
    expect(at(child([{ if: { state: "hover" }, remove: true, css: {} }]))).toEqual(["shape.unknown-key when[0].css"]);
    expect(at(child([{ if: { state: "hover" }, remove: false }]))).toEqual(["shape.wrong-form when[0].remove"]);
    // A child's entry is partial (merged per property by its condition), but keeps its condition.
    expect(child([{ if: { state: "hover" }, css: {} }])).toEqual([]);
    expect(at(child([{ css: {} }]))).toEqual(["shape.missing-key when[0].if"]);
  });
});

describe("3. a token's when: breakpoints only (Q366)", () => {
  const colors = (c: object) => theme({ colors: c });
  it("at passes, at a token, a child and under a mode", () => {
    expect(
      ts(
        colors({
          a: {
            palette: "p",
            base: 1,
            when: [
              { if: { at: "md" }, value: 2 },
              { if: { at: { max: "sm" } }, value: 3 },
            ],
            b: { base: 1, when: [{ if: { at: "lg" }, value: 2 }] },
            modes: {
              theme: {
                dark: { base: 4, when: [{ if: { at: "md" }, value: 5 }] },
              },
            },
          },
        }),
      ),
    ).toEqual([]);
  });
  it("a mode, a container or a part condition is condition.place with its route", () => {
    const ms = ts(
      colors({
        a: {
          base: 1,
          when: [
            { if: { mode: { theme: "dark" } }, value: 2 },
            { if: { container: { card: "md" } }, value: 3 },
            { if: { state: "hover" }, value: 4 },
          ],
        },
      }),
    );
    expect(at(ms)).toEqual(["condition.place colors.a.when[0].if.mode", "condition.place colors.a.when[1].if.container", "condition.place colors.a.when[2].if.state"]);
    expect(ms[0]!.fix).toMatch(/^write the value in the token's modes table/);
    expect(at(ts(colors({ a: { base: 1, when: [{ if: {}, value: 2 }] } })))).toEqual(["shape.empty colors.a.when[0].if"]);
  });
  it("remove: true only in a child theme", () => {
    expect(
      at(
        ts(
          colors({
            a: { palette: "p", base: 1, when: [{ if: { at: "md" }, remove: true }] },
          }),
        ),
      ),
    ).toEqual(["shape.missing-key colors.a.when[0].value", "condition.place colors.a.when[0].remove"]);
    expect(
      checkShape(RawTheme.partial(), {
        format: 2,
        colors: { a: { when: [{ if: { at: "md" }, remove: true }] } },
      }),
    ).toEqual([]);
  });
});

describe("4. the modes registry (A0003.1)", () => {
  it("short and long forms", () => {
    const modes = {
      tone: ["neutral", "danger"],
      dense: [true],
      theme: {
        values: ["light", "dark"],
        default: "dark",
        bind: { light: "(prefers-color-scheme: light)" },
        scheme: { light: "light", dark: "dark" },
      },
      contrast: {
        values: ["standard", "more"],
        bind: { more: "( prefers-contrast : more )" },
        pad: false,
        flip: false,
      },
      night: { values: ["day", "night"], bind: false },
    };
    expect(ts(theme({ modes }))).toEqual([]);
  });
  it("errors", () => {
    const ms = ts(
      theme({
        modes: {
          brand: ["a"],
          a: [],
          b: { default: "x" },
          f: { values: [true], default: "true" },
          g: { bind: {} },
          h: {},
          c: {
            values: ["x", "default"],
            bind: { x: "(min-width: 40em)" },
            flip: true,
            nesting: [],
          },
          d: { values: [false] },
          e: { values: ["x"], scheme: { x: "dim" }, bind: true },
        },
      }),
    );
    expect(at(ms)).toEqual([
      "name.reserved modes.brand",
      "shape.empty modes.a",
      "name.reserved modes.f.default",
      "shape.empty modes.g.bind",
      "shape.empty modes.h",
      "name.reserved modes.c.values[1]",
      "shape.pattern modes.c.bind.x",
      "shape.wrong-form modes.c.flip",
      "shape.unknown-key modes.c.nesting",
      "shape.wrong-form modes.d.values[0]",
      "shape.wrong-form modes.e.scheme.x",
      "shape.wrong-form modes.e.bind",
    ]);
    expect(ms.find((m) => m.path === "modes.c.bind.x")?.fix).toMatch(/^write one feature in parentheses: \(prefers-color-scheme: light \| dark\)/);
  });
  it("a long entry may leave out values: it adjusts the implied mode (Q555); an on/off mode binds its on value", () => {
    expect(ts(theme({ modes: { theme: { default: "dark" }, dense: { values: [true], bind: { true: "(prefers-contrast: more)" } } } }))).toEqual([]);
    expect(at(ts(theme({ modes: { dense: { values: [true], default: true } } })))).toEqual(["shape.wrong-form modes.dense.default"]);
  });
  it("0.1's nesting and an empty registry", () => {
    expect(ts(theme({ modes: { nesting: ["theme", "tone"], tone: ["a"] } }))).toMatchObject([{ code: "shape.old-spelling", path: "modes.nesting" }]);
    expect(at(ts(theme({ modes: {}, states: {} })))).toEqual(["shape.empty modes", "shape.empty states"]);
    expect(checkShape(RawTheme.partial(), { format: 2, modes: {}, states: {} })).toEqual([]);
  });
  it("parseBind gives the neutral descriptor M1.T2.S2 stores", () => {
    expect(parseBind("(prefers-color-scheme: dark)")).toEqual({
      feature: "prefers-color-scheme",
      value: "dark",
    });
    expect(parseBind("( forced-colors:active )")).toEqual({
      feature: "forced-colors",
      value: "active",
    });
    expect(parseBind("(prefers-color-scheme: dark) and (min-width: 1px)")).toBeUndefined();
  });
});

describe("5. the states registry (A0004.5, ADR 0012 decision 1)", () => {
  it("aliases and extended core states, both forms", () => {
    const states = {
      busy: [{ aria: "busy" }, { data: "loading" }],
      highlighted: { as: "focusVisible", members: [{ data: "highlighted" }] },
      open: { members: [{ data: { state: "open" } }] },
      hover: {
        guard: { data: "rac" },
        native: "outside",
        members: [{ data: "hovered" }],
      },
      focusVisible: [{ class: "cdk-keyboard-focused" }],
      delayedOpen: {
        as: "open",
        guard: { data: "scope" },
        members: [{ data: { state: "delayed-open" } }, { state: "open" }],
      },
    };
    expect(ts(theme({ states }))).toEqual([]);
  });
  it("errors", () => {
    const ms = ts(
      theme({
        states: {
          hover: { as: "active", members: [{ data: "h" }] },
          focus: { native: "outside", members: [{ data: "f" }] },
          busy: { native: "outside", members: ["[data-loading]"] },
          "is-open": [{ data: "x" }],
          dataLoading: [{ data: "x" }],
          checked2: { as: "check", members: [{}] },
          toggled: [{ aria: "pressed" }],
          empty: [],
          bad: [{ class: ".x" }],
          readonly: [{ data: "ro" }],
          hovr: [{ data: "h" }],
          pair: [{ data: "a", aria: "busy" }],
          disabled: { native: "keep", guard: { data: "g" }, members: [{ data: "d" }] },
        },
      }),
    );
    expect(at(ms)).toEqual([
      "condition.place states.hover.as",
      "shape.missing-key states.focus.guard",
      "condition.place states.busy.native",
      "shape.no-branch states.busy.members[0]",
      "condition.one-spelling states.is-open",
      "name.reserved states.dataLoading",
      "shape.near-key states.checked2",
      "shape.wrong-form states.checked2.as",
      "shape.empty states.checked2.members[0]",
      "condition.one-spelling states.toggled[0].aria",
      "shape.empty states.empty",
      "shape.pattern states.bad[0].class",
      "condition.one-spelling states.readonly",
      "shape.near-key states.hovr",
      "condition.one-spelling states.pair[0].data",
      "shape.wrong-form states.disabled.native",
    ]);
    expect(ms.find((m) => m.path === "states.readonly")?.fix).toBe("write readOnly (a key naming a core state extends it)");
    expect(ms.find((m) => m.path === "states.hovr")).toMatchObject({ level: "warning", problem: "an alias named like a core state" });
    expect(ms.find((m) => m.path === "states.disabled.native")?.problem).toBe('native: "keep" is the default');
    expect(ms.find((m) => m.path === "states.busy.members[0]")?.fix).toMatch(/^members are structured/);
    expect(ms.find((m) => m.path === "states.is-open")?.fix).toBe('write "isOpen"');
  });
  it("in a child theme: null drops a core state's added members or an alias; a member may be removed (Q444)", () => {
    expect(
      checkShape(RawTheme.partial(), {
        format: 2,
        states: {
          hover: null,
          busy: null,
          open: [{ data: "loading", remove: true }],
        },
      }),
    ).toEqual([]);
  });
});

describe("6. emitters and agreement", () => {
  const inputs: unknown[] = [
    theme({
      modes: {
        tone: ["a", "b"],
        theme: {
          values: ["light", "dark"],
          bind: { dark: "(prefers-color-scheme: dark)" },
        },
      },
    }),
    theme({
      modes: { c: { values: ["x"], bind: { x: "(min-width: 40em)" } } },
    }),
    theme({ modes: { brand: ["a"] } }),
    theme({ modes: { a: [] } }),
    theme({
      states: {
        busy: [{ aria: "busy" }],
        hover: {
          guard: { data: "rac" },
          native: "outside",
          members: [{ data: "hovered" }],
        },
      },
    }),
    theme({ states: { hover: { as: "active", members: [{ data: "h" }] } } }),
    theme({
      states: { busy: { native: "outside", members: [{ data: "x" }] } },
    }),
    theme({ states: { dataLoading: [{ data: "x" }] } }),
    theme({ states: { focus: { native: "keep", members: [{ data: "f" }] } } }),
    theme({
      colors: {
        a: {
          palette: "p",
          base: 1,
          when: [{ if: { at: { min: "sm", max: "lg" } }, value: 2 }],
        },
      },
    }),
    theme({
      colors: {
        a: { palette: "p", base: 1, when: [{ if: { at: { min: "sm" } }, value: 2 }] },
      },
    }),
    theme({
      colors: {
        a: { base: 1, when: [{ if: { mode: { theme: "dark" } }, value: 2 }] },
      },
    }),
    theme({ colors: { a: { base: 1, when: [{ if: {}, value: 2 }] } } }),
    ...JSON_GOLDENS.map(readJson),
  ];
  it("the TS grammar emits; the JSON Schema compiles strict and agrees with checkShape", () => {
    const d = emitTs([RawTheme, RawTheme.partial()]);
    expect(d).toContain("TokenCondition");
    expect(d).toMatch(/remove: true;/);
    const validate = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawThemeJson));
    for (const x of inputs)
      expect({ x, ajv: validate(x) }).toEqual({
        x,
        ajv: !json(x).some((m) => m.level === "error"),
      });
  });
  it("a part's when list emits (S7 wires it): depth only under nests, the removal form in the partial", () => {
    const d = emitTs([holder(PART), holder(MIXIN), holder(PART).partial()]);
    expect(d).toMatch(/depth\?: number;/);
    expect(d).toContain('"hover" | "focus" | "focusVisible"');
    expect(d).toContain("readonly axis?: never;");
    expect(d).toMatch(/remove: true;/);
    const validate = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(holder(PART)));
    for (const w of [[{ if: { state: "hover" }, css: {} }], [{ if: { within: { part: "root", depth: 2 } } }], [{ if: {} }], [{ if: { at: { min: "md" } } }]])
      expect({ w, ajv: validate({ when: w }) }).toEqual({
        w,
        ajv: !part(w).some((m) => m.level === "error"),
      });
  });
  it("every code this step emits is registered", () => {
    for (const code of ["condition.one-spelling", "condition.place"]) expect(CODES).toHaveProperty([code]);
  });
});
