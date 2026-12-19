// M1.T5.S11 item 1 (ADR 0004 open points, question 87): self-nesting `has` reads. A menu (`nests: true`) whose `item` is styled when it `has` a checked `check`. The DOM nests an inner menu in an outer item; only the inner
// item holds the checked part. The ADR predicts a leak: `.item:has(.check[checked])` matches the outer item through the inner instance. The model's `resolve` for the outer item (no `has` descendant of its own) is the
// no-leak answer, so the outer item must differ from it exactly on the `has` entry's property (paddingTop); every other element equals the model. The three engines must read alike. The sheet's part rules are printed by the
// test helper `parts-sheet.ts` (replaced by M1.T6.S5's printer); the oracle is the model.
import { describe, expect, it } from "vitest";
import { built } from "../src/fixture.ts";
import { ENGINES, withPage } from "../src/index.ts";
import { partsSheet, readAll, wanted } from "../src/parts-sheet.ts";
import { pageOf } from "../src/worked.ts";

const theme = {
  format: 2,
  components: {
    menu: {
      nests: true,
      parts: {
        root: {},
        item: { css: { paddingLeft: "2px" }, when: [{ if: { has: { part: "check", state: "checked" } }, css: { paddingTop: "9px" } }] },
        check: {},
      },
    },
  },
};
const PROPS = ["paddingLeft", "paddingTop"];
const item = (id: string, inner = ""): string => `<div class="df-menu-item" data-id="${id}">${inner}</div>`;
const check = (id: string, on: boolean): string => `<span class="df-menu-check" ${on ? 'aria-checked="true"' : ""} data-id="${id}"></span>`;
const menu = (id: string, inner: string): string => `<div class="df-menu" data-id="${id}">${inner}</div>`;
const BODY = [
  "<i data-id=baseline></i>",
  // nested: only the inner item holds a checked check
  menu("o-root", item("o-item", menu("i-root", item("i-item", check("i-check", true))))),
  // nested, nothing checked anywhere: no leak to predict
  menu("u-root", item("u-item", menu("ui-root", item("ui-item", check("ui-check", false))))),
  // the control, no nesting: one item holds an unchecked check, the next a checked one
  menu("c-root", item("c-plain", check("c-off", false)) + item("c-checked", check("c-on", true))),
].join("");
// what each element is, for the oracle: the part and what it `has`
const ELEMENTS: Record<string, { part: string; has: boolean }> = {
  "o-item": { part: "menu.item", has: false }, // the outer item: no checked descendant of its own instance
  "i-item": { part: "menu.item", has: true },
  "u-item": { part: "menu.item", has: false },
  "ui-item": { part: "menu.item", has: false },
  "c-plain": { part: "menu.item", has: false },
  "c-checked": { part: "menu.item", has: true },
};

describe("a has read in a nests: true component (question 87)", () => {
  it("the engines agree with each other, equal the model everywhere but the outer item, and the outer item leaks exactly paddingTop", async () => {
    const sheet = await built(theme, "df");
    expect(sheet.model.rules.some((r) => r.owner.kind === "part" && r.condition.has !== undefined)).toBe(true);
    const table: Record<string, Record<string, Record<string, string>>> = {};
    for (const engine of ENGINES)
      table[engine] = await withPage(engine, pageOf(sheet.css + partsSheet(sheet), BODY), async (page) => readAll(page, ["baseline", ...Object.keys(ELEMENTS)], PROPS));
    for (const engine of ENGINES.slice(1)) expect(table[engine], `${engine} reads as ${ENGINES[0]}`).toEqual(table[ENGINES[0]]);
    const got = table[ENGINES[0]]!;
    const baseline = got["baseline"]!;
    const lines: string[] = [];
    for (const [id, e] of Object.entries(ELEMENTS)) {
      const want = wanted(sheet, e.part, e.has ? { has: [{ part: "menu.check", states: ["checked"] }] } : {}, PROPS, baseline);
      const leaked = id === "o-item";
      lines.push(`${id}: model ${JSON.stringify(want)} engines ${JSON.stringify(got[id])}${leaked ? " LEAK" : ""}`);
      if (leaked) expect({ ...got[id], paddingTop: want["paddingTop"] }, `${id} differs only on the has property`).toEqual(want);
      else expect(got[id], id).toEqual(want);
    }
    // the leak itself: the model says no padding-top for the outer item, every engine computes 9px; the table is in the message
    const tableText = `has-nesting table (engines identical):\n${lines.join("\n")}`;
    expect(wanted(sheet, "menu.item", {}, PROPS, baseline)["paddingTop"]).toBe(baseline["paddingTop"]);
    for (const engine of ENGINES) expect(table[engine]!["o-item"]!["paddingTop"], `${engine}: the outer item leaks\n${tableText}`).toBe("9px");
    for (const engine of ENGINES) expect(table[engine]!["u-item"]!["paddingTop"], `${engine}: nothing checked, nothing leaks`).toBe(baseline["paddingTop"]);
  });
});
