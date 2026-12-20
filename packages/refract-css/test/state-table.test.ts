// Step 154 (M1.T5.S12), rule 1: the core-state member table matches ADR 0004 decision 7's table ("What each core state matches", Q442, Q447) cell for cell, and prints through `printPartRule`: `hover` inside
// `@media (hover: hover)` for parts, globals and (when they print) utilities; `active` and `focusVisible` not wrapped (Q443).
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import type { Condition, Rule } from "@theme-registry/refract/adapter";
import { CORE_STATE_MEMBERS } from "@theme-registry/refract/adapter";
import { printGlobalRule, printPartRule } from "../src/selectors.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

/** The ADR's table, row for row (notes/adr-0.2/0004-components.md, decision 7): state to its members. A row naming several states with "the pseudo-class" lists each one's pseudo-class here. */
const ADR_TABLE: Record<string, string[]> = {
  link: [":any-link"],
  visited: [":visited"],
  target: [":target"],
  placeholderShown: [":placeholder-shown"],
  autofill: [":autofill"],
  focus: [":focus"],
  focusVisible: [":focus-visible"],
  focusWithin: [":focus-within"],
  active: [":active"],
  userInvalid: [":user-invalid"],
  first: [":first-child"],
  last: [":last-child"],
  only: [":only-child"],
  odd: [":nth-child(odd)"],
  even: [":nth-child(even)"],
  empty: [":empty"],
  required: [":required", '[aria-required="true"]'],
  optional: [":optional"],
  hover: [":hover"],
  current: ['[aria-current]:not([aria-current="false"])'],
  checked: [":checked", '[aria-checked="true"]'],
  indeterminate: [":indeterminate", '[aria-checked="mixed"]'],
  selected: ['[aria-selected="true"]', "option:checked"],
  expanded: ['[aria-expanded="true"]'],
  open: ["[open]", ":popover-open"],
  pressed: ['[aria-pressed="true"]'],
  invalid: [":invalid", '[aria-invalid]:not([aria-invalid="false"])'],
  readOnly: ["[readonly]", '[aria-readonly="true"]'],
  disabled: [":disabled", "[disabled]", '[aria-disabled="true"]'],
};

const theme = { format: 2, components: { b: { parts: { root: {} } } } };
const built = async () => {
  const r = await build(theme as never, { adapters: [] } as never);
  return r.model!;
};
const rule = (condition: Condition): Rule => ({ owner: { kind: "part", path: "components.b" }, part: "root", condition, band: "base", order: 0, tier: 0, declarations: [], source: "x" }) as unknown as Rule;

describe("rule 1: the member table", () => {
  it("is the ADR's table cell for cell: the same states, the same members in the same order", () => {
    expect(Object.keys(CORE_STATE_MEMBERS).sort()).toEqual(Object.keys(ADR_TABLE).sort());
    for (const [state, members] of Object.entries(ADR_TABLE)) expect([state, CORE_STATE_MEMBERS[state]]).toEqual([state, members]);
  });
  it("every core state of the model has a row (the grammar's states and this table agree)", async () => {
    const core = (await built()).context.vocabulary.states.filter((s) => s.core).map((s) => s.name);
    expect(core.sort()).toEqual(Object.keys(CORE_STATE_MEMBERS).sort());
  });
  it("each state prints its members in one :where(), through printPartRule", async () => {
    const model = await built();
    for (const [state, members] of Object.entries(ADR_TABLE)) {
      const p = printPartRule(rule({ state: { all: [state] } }), model.context, "df")!;
      expect(p).toHaveLength(1);
      expect(p[0]!.selector).toBe(`.df-b:where(${members.join(", ")})`);
    }
  });
  it("hover prints inside @media (hover: hover) on a part; active and focusVisible, and every other state, are not wrapped (Q443)", async () => {
    const model = await built();
    for (const state of Object.keys(ADR_TABLE)) {
      const p = printPartRule(rule({ state: { all: [state] } }), model.context, "df")!;
      expect(p[0]!.wrappers).toEqual(state === "hover" ? ["@media (hover: hover)"] : []);
    }
  });
  it("hover inside a has, a within subject and a global element prints inside the hover media too", async () => {
    const model = await built();
    expect(printPartRule(rule({ has: { state: { all: ["hover"] } } }), model.context, "df")![0]!.wrappers).toEqual(["@media (hover: hover)"]);
    expect(printPartRule(rule({ has: { state: { all: ["active"] } } }), model.context, "df")![0]!.wrappers).toEqual([]);
    const g = await build({ format: 2, globals: { elements: { a: { when: [{ if: { state: "hover" }, css: { color: "red" } }, { if: { state: "focusVisible" }, css: { color: "blue" } }, { if: { state: "active" }, css: { color: "green" } }] } } } } as never, { adapters: [] } as never);
    const rules = g.model!.rules.filter((x) => x.owner.kind === "global" && x.condition.state !== undefined);
    const wrapped = rules.map((x) => [x.condition.state!.all![0], printGlobalRule(x, g.model!.context, "df")!.map((s) => s.wrappers.join(">"))]);
    expect(wrapped).toEqual([["hover", ["@media (hover: hover)"]], ["focusVisible", [""]], ["active", [""]]]);
  });
});
