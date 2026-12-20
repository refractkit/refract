// M1.T5.S1 part 1 (step 140a): components and mixins to entries, by the S0 spec §1 (docs/steps/139-m1-t5-s0-components-spec.md): the expansion
// order and source paths, the AND on a nested path (Q866), `use` placement (Q375, Q587), `depth` outside `nests: true` (Q553), `context.axes`.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { axesRegistry, lowerComponents } from "../src/core/model/components";
import type { Entry } from "../src/core/model/components";
import { conditionKey } from "../src/core/model/condition";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const lower = (components: R, extra: R = {}) => lowerComponents({ format: 2, ...extra, components });
/** An entry as `source → identity`, the order kept. */
const shown = (es: readonly Entry[]) => es.map((e) => [e.source, conditionKey(e.condition)]);
const key = (c: R) => conditionKey(c as never);

describe("the expansion order and sources (S0 §1.2)", () => {
  it("own entry, states, at (breakpoints and containers in written order), when, pseudo; the shorthand is root", () => {
    const r = lower({
      card: {
        css: { color: "red" },
        states: { hover: { css: { color: "blue" }, states: { focusVisible: { css: { outlineWidth: 2 } } } } },
        at: { "@card/md": { css: { padding: 4 } }, md: { css: { padding: 8 } } },
        when: [{ if: { mode: { theme: "dark" } }, css: { color: "white" }, when: [{ if: { state: "hover" }, css: { color: "gray" } }] }],
        pseudo: { before: { css: { content: '""' }, when: [{ if: { state: "hover" }, css: { opacity: 1 } }] } },
      },
    });
    expect(r.messages).toEqual([]);
    expect(shown(r.entries)).toEqual([
      ["components.card", key({})],
      ["components.card.states.hover", key({ state: { all: ["hover"] } })],
      ["components.card.states.hover.states.focusVisible", key({ state: { all: ["focusVisible", "hover"] } })],
      ['components.card.at["@card/md"]', key({ container: { card: { min: "md" } } })],
      ["components.card.at.md", key({ at: { min: "md" } })],
      ["components.card.when[0]", key({ mode: { theme: "dark" } })],
      ["components.card.when[0].when[0]", key({ mode: { theme: "dark" }, state: { all: ["hover"] } })],
      ["components.card.pseudo.before", key({ pseudo: "before" })],
      ["components.card.pseudo.before.when[0]", key({ pseudo: "before", state: { all: ["hover"] } })],
    ]);
    expect(r.entries.every((e) => e.owner.kind === "part" && e.owner.path === "components.card" && e.part === "root")).toBe(true);
  });
  it("axis-value content: the carrier's own axis, a non-carrier part's block as a within read of the carrier (Q398, Q571), after the part's own block", () => {
    const r = lower({
      button: {
        axes: { kind: { solid: { css: { background: "black" }, states: { hover: { css: { background: "gray" } } }, parts: { label: { css: { color: "white" } } } }, soft: {} } },
        parts: { root: { css: { padding: 4 } }, label: { css: { fontWeight: 600 } } },
      },
    });
    expect(r.messages).toEqual([]);
    expect(shown(r.entries)).toEqual([
      ["components.button.parts.root", key({})],
      ["components.button.axes.kind.solid", key({ axis: { kind: "solid" } })],
      ["components.button.axes.kind.solid.states.hover", key({ axis: { kind: "solid" }, state: { all: ["hover"] } })],
      ["components.button.parts.label", key({})],
      ["components.button.axes.kind.solid.parts.label", key({ within: { part: "button.root", axis: { kind: "solid" } } })],
    ]);
  });
  it("$part: one carrier takes the direct content and other parts read it; a list keys the content by carrier; on/off is \"true\"", () => {
    const one = lower({ table: { axes: { dense: { $part: "row", true: { css: { height: 24 } , parts: { cell: { css: { padding: 2 } } } } } }, parts: { row: {}, cell: {} } } });
    expect(shown(one.entries)).toEqual([
      ["components.table.axes.dense.true", key({ axis: { dense: "true" } })],
      ["components.table.axes.dense.true.parts.cell", key({ within: { part: "table.row", axis: { dense: "true" } } })],
    ]);
    expect(one.entries.map((e) => e.part)).toEqual(["row", "cell"]);
    const list = lower({ grid: { axes: { wide: { $part: ["head", "cell"], yes: { parts: { head: { css: { width: 2 } }, cell: { css: { width: 3 } } } }, no: {} } }, parts: { head: {}, cell: {} } } });
    expect(list.entries.map((e) => [e.part, e.source, conditionKey(e.condition)])).toEqual([
      ["head", "components.grid.axes.wide.yes.parts.head", key({ axis: { wide: "yes" } })],
      ["cell", "components.grid.axes.wide.yes.parts.cell", key({ axis: { wide: "yes" } })],
    ]);
  });
  it("the carrier's own block under a value's parts is the carrier's, with states and when inside a parts block", () => {
    const r = lower({
      b: {
        axes: { kind: { soft: { parts: { root: { css: { color: "red" }, states: { hover: { css: { color: "blue" } } } }, dot: { css: { width: 4 }, when: [{ if: { state: "hover" }, css: { width: 6 } }] } } }, solid: {} } },
        parts: { root: {}, dot: {} },
      },
    });
    expect(r.messages).toEqual([]);
    expect(r.entries.map((e) => [e.part, e.source, conditionKey(e.condition)])).toEqual([
      ["root", "components.b.axes.kind.soft.parts.root", key({ axis: { kind: "soft" } })],
      ["root", "components.b.axes.kind.soft.parts.root.states.hover", key({ axis: { kind: "soft" }, state: { all: ["hover"] } })],
      ["dot", "components.b.axes.kind.soft.parts.dot", key({ within: { part: "b.root", axis: { kind: "soft" } } })],
      ["dot", "components.b.axes.kind.soft.parts.dot.when[0]", key({ within: { part: "b.root", axis: { kind: "soft" } }, state: { all: ["hover"] } })],
    ]);
    const row = lower({ t: { axes: { dense: { $part: "row", true: { parts: { row: { css: { height: 24 } } } } } }, parts: { row: {}, cell: {} } } });
    expect(row.entries.map((e) => [e.part, e.source])).toEqual([["row", "components.t.axes.dense.true.parts.row"]]);
  });
  it("content or a carrier naming no part is build.part-unknown, with the near name", () => {
    const a = lower({ b: { axes: { kind: { solid: { parts: { lable: { css: { color: "red" } } } } } }, parts: { root: {}, label: {} } } });
    expect(a.messages.map((m) => [m.code, m.path, m.fix])).toEqual([["build.part-unknown", "components.b.axes.kind.solid.parts.lable", 'did you mean "label"?']]);
    const b = lower({ b: { axes: { kind: { $part: "nope", solid: { css: { color: "red" } } } }, parts: { root: {}, label: {} } } });
    expect(b.messages.map((m) => [m.code, m.path])).toEqual([["build.part-unknown", 'components.b.axes.kind["$part"]']]);
    expect(b.entries).toEqual([]);
  });
  it("a unitless number string is text; an unreadable value is a located message", () => {
    const r = lower({ b: { css: { opacity: "0", flexGrow: "1.5", color: { local: 1, step: 2 } } } });
    expect(r.entries[0]!.declarations.map((d) => d.value)).toEqual([
      { kind: "literal", value: { kind: "string", value: "0" } },
      { kind: "literal", value: { kind: "string", value: "1.5" } },
      { kind: "local", path: "components.b.1" },
    ]);
    const bad = lower({ b: { css: { color: { nope: 1 } } } });
    expect(bad.messages.map((m) => m.path)).toEqual(["components.b.css.color"]);
  });
  it("mixins: every domain's, then the component mixins, owner kind mixin, unqualified reads", () => {
    const r = lowerComponents({
      format: 2,
      colors: { mixins: { solid: { css: { color: "red" }, states: { hover: { css: { color: "blue" } } } } } },
      components: { mixins: { box: { group: { css: { padding: 1 }, when: [{ if: { axis: { tone: "danger" } }, vars: { line: "red" } }] } } } },
    });
    expect(r.entries.map((e) => [e.owner.kind, e.owner.path, e.source])).toEqual([
      ["mixin", "colors.mixins.solid", "colors.mixins.solid"],
      ["mixin", "colors.mixins.solid", "colors.mixins.solid.states.hover"],
      ["mixin", "components.mixins.box.group", "components.mixins.box.group"],
      ["mixin", "components.mixins.box.group", "components.mixins.box.group.when[0]"],
    ]);
    expect(r.entries[3]!.declarations.map((d) => [d.property, d.source])).toEqual([["--components.mixins.box.group.line", "components.mixins.box.group.when[0].vars.line"]]);
  });
  it("declarations: css then vars, each with its own source; use and sets as data", () => {
    const r = lower({ chip: { css: { color: { ref: "colors.brand" }, padding: 4 }, vars: { pad: "4px" }, use: ["borders.mixins.edge"], sets: { tone: "danger", dense: true } } });
    const e = r.entries[0]!;
    expect(e.declarations.map((d) => [d.property, d.value, d.source])).toEqual([
      ["color", { kind: "ref", path: "colors.brand" }, "components.chip.css.color"],
      ["padding", { kind: "literal", value: { kind: "number", value: 4 } }, "components.chip.css.padding"],
      ["--components.chip.pad", { kind: "literal", value: { kind: "length", value: 4, unit: "px", from: "string" } }, "components.chip.vars.pad"],
    ]);
    expect(e.use).toEqual(["borders.mixins.edge"]);
    expect(e.sets).toEqual({ tone: "danger", dense: true });
  });
  it("a { local } read is the variable's path: under the owner, or a used mixin's full path as written", () => {
    const r = lowerComponents({ format: 2, components: { mixins: { box: { css: { borderColor: { local: "line" } } } }, field: { css: { color: { local: "ink" }, outlineColor: { local: "components.mixins.box.line" } } } } });
    expect(r.entries.flatMap((e) => e.declarations.map((d) => d.value))).toEqual([
      { kind: "local", path: "components.mixins.box.line" },
      { kind: "local", path: "components.field.ink" },
      { kind: "local", path: "components.mixins.box.line" },
    ]);
  });
});

describe("the AND on a nested path (S0 §1.3, Q866)", () => {
  const one = (inner: R, outer: R = { axis: { kind: "soft" } }) => lower({ b: { axes: { kind: ["soft", "solid"], size: ["sm", "md"] }, when: [{ if: outer, css: { color: "red" }, when: [{ if: inner, css: { color: "blue" } }] }] } }).messages;
  it.each([
    ["the same state again", { state: "hover" }, { state: "hover" }, "condition.repeated", "if.state"],
    ["a second any", { state: { any: ["focus", "active"] } }, { state: { any: ["hover", "checked"] } }, "condition.repeated", "if.state"],
    ["one axis, one value", { axis: { kind: "soft" } }, undefined, "condition.repeated", "if.axis.kind"],
    ["one axis, two values", { axis: { kind: "solid" } }, undefined, "condition.contradicts", "if.axis.kind"],
    ["a bare data name beside a valued one", { data: "state" }, { data: { state: "open" } }, "condition.repeated", "if.data.state"],
    ["two data values", { data: { state: "closed" } }, { data: { state: "open" } }, "condition.contradicts", "if.data.state"],
    ["a second at, even a narrower one", { at: { max: "lg" } }, { at: "md" }, "condition.repeated", "if.at"],
    ["one container twice", { container: { card: "lg" } }, { container: { card: "md" } }, "condition.repeated", "if.container.card"],
    ["rtl inside ltr", { env: { dir: "rtl" } }, { env: { dir: "ltr" } }, "condition.contradicts", "if.env"],
    ["motion-safe inside reduced-motion", { env: "motion-safe" }, { env: "reduced-motion" }, "condition.contradicts", "if.env"],
    ["a second has", { has: { part: "root" } }, { has: { state: "checked" } }, "condition.repeated", "if.has"],
    ["a second within", { within: { part: "root", state: "hover" } }, { within: { part: "root", state: "focus" } }, "condition.repeated", "if.within"],
  ])("%s", (_t, inner, outer, code, tail) => {
    const m = one(inner, outer);
    expect(m.map((x) => [x.code, x.path])).toEqual([[code, `components.b.when[0].when[0].${tail}`]]);
  });
  it("what ANDs: two states, two containers, two axes, two env names", () => {
    expect(one({ state: "focus" }, { state: "hover" })).toEqual([]);
    expect(one({ container: { side: "sm" } }, { container: { card: "md" } })).toEqual([]);
    expect(one({ axis: { size: "sm" } })).toEqual([]);
    expect(one({ env: "print" }, { env: "reduced-motion" })).toEqual([]);
  });
  it("a state key inside the same state is a repeat at the key; the subtree is skipped", () => {
    const r = lower({ b: { states: { hover: { css: { color: "red" }, states: { hover: { css: { color: "blue" } } } } } } });
    expect(r.messages.map((m) => [m.code, m.path])).toEqual([["condition.repeated", "components.b.states.hover.states.hover"]]);
    expect(r.entries.map((e) => e.source)).toEqual(["components.b.states.hover"]);
  });
  it("the message names where the outer key was written, not the enclosing block", () => {
    const r = lower({ b: { when: [{ if: { at: "md" }, states: { hover: { at: { lg: { css: { color: "red" } } } } } }] } });
    expect(r.messages.map((m) => [m.code, m.path, m.problem])).toEqual([["condition.repeated", "components.b.when[0].states.hover.at.lg", "a breakpoint range is already set on this path (at components.b.when[0].if.at)"]]);
  });
  it("a within inside a per-part axis block: the carrier read is implicit, so the fix moves the entry", () => {
    const r = lower({ b: { axes: { kind: { solid: { parts: { label: { when: [{ if: { within: { part: "root", state: "hover" } }, css: { color: "red" } }] } } }, soft: {} } }, parts: { root: {}, label: {} } } });
    expect(r.messages.map((m) => [m.code, m.path])).toEqual([["condition.repeated", "components.b.axes.kind.solid.parts.label.when[0].if.within"]]);
    expect(r.messages[0]!.problem).toContain("already reads the carrier");
    expect(r.messages[0]!.fix).toContain("within: { part, axis, state }");
  });
});

describe("use placement and depth (S0 §1.4, Q553, Q873)", () => {
  it("use under a nested axis inside a mode is the grammar's (shape.wrong-form, Q873): no second message from the lowering", async () => {
    const r = await build({ format: 2, modes: { theme: ["light", "dark"] }, colors: { mixins: { a: { css: { color: "red" } } } }, components: { b: { axes: { kind: ["soft", "solid"] }, when: [{ if: { mode: { theme: "dark" } }, css: { color: "white" }, when: [{ if: { axis: { kind: "solid" } }, use: ["colors.mixins.a"] }] }] } } } as never, NONE);
    expect(r.messages.filter((m) => m.level === "error").map((m) => [m.code, m.path])).toEqual([["shape.wrong-form", "components.b.when[0].when[0].use"]]);
  });
  it("depth outside nests: true reaches the build as condition.nests-only", async () => {
    const r = await build({ format: 2, components: { menu: { parts: { item: {}, sub: { when: [{ if: { within: { part: "item", state: "expanded", depth: 3 } }, css: { display: "block" } }] } } } } } as never, NONE);
    expect(r.messages.map((m) => [m.code, m.path])).toEqual([["condition.nests-only", "components.menu.parts.sub.when[0].if.within.depth"]]);
  });
  it("$responsive is supported since M1.T5.S13 (no not-yet note; test/responsive-axes.test.ts)", async () => {
    const r = await build({ format: 2, breakpoints: { md: 768 }, components: { b: { axes: { size: { $responsive: true, sm: {}, md: {} } } } } } as never, NONE);
    expect(r.messages.filter((m) => m.code === "build.not-yet")).toEqual([]);
  });
  it("depth outside nests: true is condition.nests-only; with nests: true it is kept beside the condition, not in the identity", () => {
    const when = [{ if: { within: { part: "item", state: "expanded", depth: 3 } }, css: { display: "block" } }];
    const bad = lower({ menu: { parts: { item: {}, sub: { when } } } });
    expect(bad.messages.map((m) => [m.code, m.path])).toEqual([["condition.nests-only", "components.menu.parts.sub.when[0].if.within.depth"]]);
    const ok = lower({ menu: { nests: true, parts: { item: {}, sub: { when } } } });
    expect(ok.messages).toEqual([]);
    expect(ok.entries[0]!.condition.within?.depth).toBe(3);
    expect(conditionKey(ok.entries[0]!.condition)).toBe(key({ within: { part: "menu.item", state: { all: ["expanded"] } } }));
  });
});

describe("context.axes (A0004.1)", () => {
  it("a list, [true], the long form, a value map with $default, the on/off map", () => {
    expect(axesRegistry({ components: { b: { axes: { kind: ["solid", "soft"], elevated: [true], size: { values: ["sm", "md"], default: "md" }, tone: { $default: "calm", loud: {}, calm: {} }, open: { true: {} } } } } })).toEqual({
      "components.b": {
        kind: { values: ["solid", "soft"], default: "solid", order: 0 },
        elevated: { values: [true], order: 1 },
        size: { values: ["sm", "md"], default: "md", order: 2 },
        tone: { values: ["loud", "calm"], default: "calm", order: 3 },
        open: { values: [true], order: 4 },
      },
    });
  });
});

// ---- the reference examples (components 01–20, states 01–11): lowered in a real build, no new error
describe("140a: the examples lower with no error", () => {
  const dir = [process.env["REFRACT_EXAMPLES_DIR"], fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url))].find((c) => c !== undefined && existsSync(join(c, "components")));
  const required = Boolean(process.env["CI"] ?? process.env["REFRACT_EXAMPLES_DIR"]);
  if (!dir && required) it("the examples corpus is found", () => expect.fail("the examples corpus is missing: set REFRACT_EXAMPLES_DIR"));
  const suite = dir ? describe : describe.skip;
  const files = dir ? ["components", "states"].flatMap((d) => readdirSync(join(dir, d)).filter((f) => /^\d\d-.*\.ts$/.test(f)).map((f) => `${d}/${f}`)) : [];
  // entries per example, checked by hand against the files (S0 §1.2): a dropped block changes a count
  const COUNTS: Record<string, number> = {
    "components/01-one-part.ts": 1,
    "components/02-state-keys.ts": 4,
    "components/03-parts.ts": 3,
    "components/04-an-axis.ts": 4,
    "components/05-two-axes.ts": 8,
    "components/06-axis-read-by-parts.ts": 10,
    "components/07-responsive-axis.ts": 3,
    "components/08-use-mixins.ts": 10,
    "components/09-vars-and-sets.ts": 5,
    "components/10-component-mixins.ts": 4,
    "components/11-state-aliases.ts": 5,
    "components/12-extending-and-attributes.ts": 5,
    "components/13-modes-and-env.ts": 8,
    "components/14-responsive-and-container.ts": 9,
    "components/15-relations.ts": 10,
    "components/16-pseudo-elements.ts": 7,
    "components/17-instance-parts.ts": 5,
    "components/18-builder-form.ts": 7,
    // the raw lowering, before the build expands `apply`: only chip's css and hover block and tag's pseudo block (the expansion is apply.test.ts's)
    "components/19-apply.ts": 5,
    "components/20-brands-and-child-themes.ts": 7,
    "components/21-beast-mode.ts": 59,
    "states/01-core-states.ts": 10,
    "states/02-extending-a-core-state.ts": 2,
    "states/03-an-alias.ts": 3,
    "states/04-an-alias-with-as.ts": 4,
    "states/05-data-aria-and-class-forms.ts": 9,
    "states/06-form-field-states.ts": 12,
    "states/07-structural-states.ts": 8,
    "states/08-aliases-in-conditions.ts": 15,
    "states/09-utilities-and-globals.ts": 0,
    "states/10-brands-and-child-themes.ts": 7,
    "states/11-beast-mode.ts": 47,
  };
  const OURS = ["build.part-unknown", "condition.repeated", "condition.contradicts", "condition.nests-only"];
  suite("built for real", () => {
    it.each(files)("%s", async (rel) => {
      const theme = ((await import(/* @vite-ignore */ pathToFileURL(join(dir!, rel)).href)) as R)["default"];
      const r = await build(structuredClone(theme), NONE);
      expect(r.messages.filter((m) => OURS.includes(m.code))).toEqual([]);
      const lowered = lowerComponents(theme.raw ?? theme);
      expect(lowered.messages).toEqual([]);
      if (rel === "components/05-two-axes.ts") {
        expect(r.model!.context.axes["components.button"]).toEqual({ kind: { values: ["solid", "soft"], default: "solid", order: 0 }, size: { values: ["sm", "md"], default: "md", order: 1 } });
      }
      expect([rel, lowered.entries.length]).toEqual([rel, COUNTS[rel]]);
    });
  });
});
