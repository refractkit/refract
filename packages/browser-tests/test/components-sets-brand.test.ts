// M1.T5.S11 item 3 (ADR 0003 open point 15, questions 126, 127): a part with a conditioned `sets` (step 147) inside a brand section. `c.root` sets `tone: loud` when its axis `kind` is `soft`; it and its child read
// `layout.spacing.sm`, which varies by tone and by brand. The wrapper carries the brand and a tone attribute; the part's `sets` overrides the tone for its subtree, and a tone attribute on the same element or between the part and
// its child beats the `sets` (ADR 0007 decision 6: the attribute rule comes after the sets rule). The padding the part and its child compute in each engine equals the model's (`resolve` with the brand and tone in force; the
// sets reach the child through its root as ancestor). Two routes: the brand as a value-only `brands` key (Q277), and the brand as an island file (`route: "island"`, `refract.scopes.dN`) whose conditioned sets is
// the island's own copy `[data-df-brand="x"] :where(...)`. The island's oracle is the island as its own root theme (as `island-order.test.ts`).
import { describe, expect, it } from "vitest";
import { attempt, built } from "../src/fixture.ts";
import type { Sheet } from "../src/fixture.ts";
import { build } from "@theme-registry/refract/build";
import { css } from "@theme-registry/refract-css";
import { ENGINES, withPage } from "../src/index.ts";
import { partsSheet, readAll, wanted } from "../src/parts-sheet.ts";
import { pageOf } from "../src/worked.ts";

const spacing = (a: number, b: number) => ({ layout: { spacing: { sm: { base: a, modes: { tone: { loud: b } } } } } });
const parent = {
  format: 2,
  modes: { tone: ["plain", "loud"] },
  ...spacing(8, 16),
  components: {
    c: {
      axes: { kind: ["solid", "soft"] },
      parts: {
        root: { css: { paddingLeft: { ref: "layout.spacing.sm" } }, when: [{ if: { axis: { kind: "soft" } }, sets: { tone: "loud" } }] },
        child: { css: { paddingTop: { ref: "layout.spacing.sm" } } },
      },
    },
  },
};
const withBrands = { ...parent, brands: { x: spacing(10, 20) } };
const delta = { format: 2, extends: parent, ...spacing(10, 20) };
const PROPS = ["paddingLeft", "paddingTop"];

interface Cell {
  brand: string;
  tone: string;
  kind: string;
  /** A tone attribute on the part's own element / on an element between the part and its child. */
  own?: string;
  mid?: string;
}
const BASE_CELLS: Cell[] = ["default", "x"].flatMap((brand) => ["plain", "loud"].flatMap((tone) => ["solid", "soft"].map((kind) => ({ brand, tone, kind }))));
const ATTR_CELLS: Cell[] = ["default", "x"].flatMap((brand) => [
  { brand, tone: "plain", kind: "soft", own: "plain" }, // the attribute on the soft root beats its sets
  { brand, tone: "plain", kind: "soft", mid: "plain" }, // an attribute between root and child beats the root's sets for the child
  { brand, tone: "plain", kind: "solid", mid: "loud" },
  { brand, tone: "plain", kind: "soft", mid: "loud" },
  { brand, tone: "loud", kind: "soft", own: "plain", mid: "loud" },
]);
const CELLS = [...BASE_CELLS, ...ATTR_CELLS];
const idOf = (c: Cell, part: string): string => `${c.brand}-${c.tone}-${c.kind}-${c.own ?? "_"}-${c.mid ?? "_"}-${part}`;

/** What the model says for a cell. An attribute nearer than the sets wins (ADR 0007 decision 6), which `resolve` does not model: the oracle asks for the part with the attribute's tone and no soft axis, so no sets applies. */
function oracle(sheet: Sheet, c: Cell, baseline: Record<string, string>, brand: string | undefined) {
  const modes = (tone: string) => ({ ...(brand !== undefined && { brand }), tone });
  const root = c.own !== undefined ? wanted(sheet, "c.root", { axes: { kind: "solid" }, modes: modes(c.own) }, PROPS, baseline) : wanted(sheet, "c.root", { axes: { kind: c.kind }, modes: modes(c.tone) }, PROPS, baseline);
  const explicit = c.mid ?? c.own;
  const child =
    explicit !== undefined
      ? wanted(sheet, "c.child", { modes: modes(explicit), ancestors: [{ part: "c.root", axes: { kind: "solid" } }] }, PROPS, baseline)
      : wanted(sheet, "c.child", { modes: modes(c.tone), ancestors: [{ part: "c.root", axes: { kind: c.kind } }] }, PROPS, baseline);
  return { root, child };
}

function markup(sheet: Sheet, brandName: string): string {
  const attr = (m: string): string => sheet.core.modeAttributeName(m, { prefix: sheet.prefix });
  return (
    "<i data-id=baseline></i>" +
    CELLS.map((c) => {
      const brand = c.brand === "default" ? "" : `${attr("brand")}="${brandName}"`;
      const own = c.own === undefined ? "" : `${attr("tone")}="${c.own}"`;
      const child = `<div class="df-c-child" data-id="${idOf(c, "child")}"></div>`;
      const mid = c.mid === undefined ? child : `<div ${attr("tone")}="${c.mid}">${child}</div>`;
      return `<div ${brand} ${attr("tone")}="${c.tone}"><div class="df-c" data-df-c-kind="${c.kind}" ${own} data-id="${idOf(c, "root")}">${mid}</div></div>`;
    }).join("")
  );
}

/** Reads every cell in `engine` and returns the lines where the engine differs from the oracle. */
async function mismatches(engine: (typeof ENGINES)[number], page: { html: string; head?: string }, sheet: Sheet, oracleSheet: (c: Cell) => Sheet, brandOf: (c: Cell) => string | undefined): Promise<{ bad: string[]; got: Record<string, Record<string, string>> }> {
  const ids = CELLS.flatMap((c) => [idOf(c, "root"), idOf(c, "child")]);
  const got = await withPage(engine, page.html, (p) => readAll(p, ["baseline", ...ids], PROPS));
  const baseline = got["baseline"]!;
  const bad: string[] = [];
  for (const c of CELLS) {
    const want = oracle(oracleSheet(c), c, baseline, brandOf(c));
    for (const part of ["root", "child"] as const)
      for (const p of PROPS) if (got[idOf(c, part)]![p] !== want[part][p]) bad.push(`${idOf(c, part)} ${p}: engine ${got[idOf(c, part)]![p]} vs model ${want[part][p]}`);
  }
  void sheet;
  return { bad, got };
}

describe("a conditioned sets part inside a brand section: the brands key", () => {
  it("the model: the sets fixes tone loud under soft, in the part and for its child, with the brand's values", async () => {
    const sheet = await built(withBrands, "df");
    expect(sheet.model.rules.some((r) => r.owner.kind === "part" && r.sets?.["tone"] === "loud")).toBe(true);
    const base = { paddingLeft: "0px", paddingTop: "0px" };
    const modes = { tone: "plain", brand: "x" };
    expect(wanted(sheet, "c.root", { axes: { kind: "soft" }, modes }, PROPS, base)["paddingLeft"]).toBe("20px");
    // the sets reach the child through its root as ancestor (`modesIn` is core-internal: `resolve` applies it)
    expect(wanted(sheet, "c.child", { modes, ancestors: [{ part: "c.root", axes: { kind: "soft" } }] }, PROPS, base)["paddingTop"]).toBe("20px");
    expect(wanted(sheet, "c.child", { modes, ancestors: [{ part: "c.root", axes: { kind: "solid" } }] }, PROPS, base)["paddingTop"]).toBe("10px");
  });
  describe.each(ENGINES)("%s", (engine) => {
    it("every brand x tone x kind, with a tone attribute on the part's element and between it and its child, equals the model", async () => {
      const sheet = await built(withBrands, "df");
      const { bad, got } = await mismatches(engine, { html: pageOf(sheet.css + partsSheet(sheet), markup(sheet, "x")) }, sheet, () => sheet, (c) => c.brand);
      expect(bad).toEqual([]);
      const px = (c: Cell, part = "child", p = "paddingTop"): string => got[idOf(c, part)]![p]!;
      expect(px({ brand: "default", tone: "plain", kind: "solid" })).toBe("8px");
      expect(px({ brand: "x", tone: "plain", kind: "solid" })).toBe("10px");
      expect(px({ brand: "x", tone: "plain", kind: "soft" })).toBe("20px"); // the sets: loud, with the brand's value
      expect(px({ brand: "default", tone: "plain", kind: "soft" })).toBe("16px");
      expect(px({ brand: "x", tone: "plain", kind: "soft", own: "plain" }, "root", "paddingLeft")).toBe("10px"); // the attribute on the same element beats the sets
      expect(px({ brand: "x", tone: "plain", kind: "soft", mid: "plain" })).toBe("10px");
      expect(px({ brand: "x", tone: "plain", kind: "solid", mid: "loud" })).toBe("20px");
    });
  });
});

// KNOWN GAP (step 147, "islands copying `sets` rules", found, not fixed): the island file holds the brand's token blocks and its mode-attribute copies, but no copy of a part's conditioned `sets`
// (`[data-df-brand="x"] :where(.df-c:where([data-df-c-kind="soft"]))`). The brand's `--df-layout-spacing-sm` is resolved on the brand element, so a `sets` below it moves no token: inside the island a soft part
// reads the PARENT's loud value (16px), not the island model's (20px). This test pins both halves: every cell the sets does not decide equals the island's model; the cells it decides differ exactly there. The day
// the island prints the copy, the second half fails: flip it to the same equality as the `brands` route.
describe("the same, with the brand as an island file (known gap: no sets copy in the island)", () => {
  it("the island file holds no copy of the conditioned sets yet", async () => {
    const r = await islandBuild();
    expect(r.island).toContain('[data-df-brand="x"] :where([data-df-tone=');
    expect(r.island).not.toContain(".df-c");
  });
  describe.each(ENGINES)("%s", (engine) => {
    it("the cells the sets does not decide equal the island as its own root theme; the cells it decides read the parent's loud value", async () => {
      const r = await islandBuild();
      const html = pageOf(r.parent.css + partsSheet(r.parent), markup(r.parent, "x"), `<style>${r.island}</style>`);
      // inside the island the island's model is the oracle; a default-brand cell is outside it (the parent's)
      const { bad, got } = await mismatches(engine, { html }, r.parent, (c) => (c.brand === "x" ? r.child : r.parent), () => undefined);
      const undecided = bad.filter((l) => !/^x-[a-z]+-soft-/.test(l));
      expect(undecided, "only brand x cells with a soft part may differ").toEqual([]);
      expect(bad.length, "the gap is still there").toBeGreaterThan(0);
      expect(got[idOf({ brand: "x", tone: "plain", kind: "soft" }, "child")]!["paddingTop"]).toBe("16px"); // the model says 20px
      expect(got[idOf({ brand: "x", tone: "plain", kind: "solid" }, "child")]!["paddingTop"]).toBe("10px");
      expect(got[idOf({ brand: "default", tone: "plain", kind: "soft" }, "child")]!["paddingTop"]).toBe("16px");
    });
  });
});

async function islandBuild(): Promise<{ island: string; parent: Sheet; child: Sheet }> {
  const rv = await build(parent as never, { prefix: "df", themes: [{ name: "base", theme: parent }, { name: "x", theme: delta, route: "island" }], adapters: ["css"] } as never, { adapters: { css }, theme: "base" } as never);
  expect(rv.messages.filter((m) => m.level === "error")).toEqual([]);
  const f = rv.outputs["css"] as Record<string, string>;
  const a = await attempt(delta, "df");
  expect(a.errors).toEqual([]);
  return { island: f["scopes/x.css"]!, parent: await built(parent, "df"), child: a.sheet! };
}
