// Step 236a (M1.T7.S18a): grouped modifiers (Q1337) and the carrier of every axis the map defines (Q1338, ADR 0004 decision 1).
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { checkAxes, migrate, runMigrate } from "../src/index.ts";
import type { AxisMap } from "../src/index.ts";

type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const PKG = join(__dirname, "..");
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const errorsOf = async (raw: unknown): Promise<string[]> => {
  const r = await build(raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never);
  return r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`);
};
const css = (o: Record<string, unknown>): { css: Record<string, unknown> } => ({ css: o });
const th = (recipes: Record<string, unknown>): Record<string, unknown> => ({ components: { recipes } });

describe("1. a group of modifiers is one valued axis (Q1337)", () => {
  const theme = th({
    card: {
      root: css({ display: "block" }),
      label: css({ color: "black" }),
      "label-type-nav": css({ color: "blue" }),
      "label-type-footer": css({ color: "grey" }),
      "label-type-hero": css({ fontSize: "3rem" }),
    },
  });
  const axes = {
    card: {
      root: "root",
      modifiers: { "label-type-nav": { part: "label", axis: "type" }, "label-type-footer": { part: "label", axis: "type" }, "label-type-hero": { part: "label", axis: "type" } },
      defaults: { type: "plain" },
    },
  } as AxisMap;
  const r = migrate(theme, { axes });
  const card = (r.raw as Dict)["components"]["card"];

  it("is one axis whose carrier is the label, its content the label's own entries per value", async () => {
    expect(checkAxes(axes, theme)).toEqual([]);
    expect(card["axes"]["type"]).toEqual({ $default: "plain", $part: "label", plain: {}, nav: { css: { color: "blue" } }, footer: { css: { color: "grey" } }, hero: { css: { fontSize: "3rem" } } });
    expect(Object.keys(card["axes"])).toEqual(["type"]);
    expect(await errorsOf(r.raw)).toEqual([]);
  });

  it("is one axis for the group, not one on/off axis per recipe", () => {
    expect(Object.keys(card["axes"])).toEqual(["type"]);
    expect(JSON.stringify(card["axes"])).not.toContain("label-type");
    expect(card["parts"]["label"]).toBeDefined();
    expect(card["parts"]["label-type-nav"]).toBeUndefined();
  });

  it("migrate-classes.json maps each recipe's class to the attribute and value", async () => {
    const dir = mkdtempSync(join(tmpdir(), "refract-236a-"));
    made.push(dir);
    let out = "";
    const code = await runMigrate([join(PKG, "test/fixtures/app236/theme.json"), "--out", join(dir, "theme.json"), "--axes", join(PKG, "test/fixtures/app236/axes.json"), "--scan", "test/fixtures/app236/*.tsx", "--json"], { cwd: PKG, stdout: { write: (t) => (out += t) }, stderr: { write: () => undefined } });
    expect(code, out).toBe(0);
    const classes = JSON.parse(readFileSync(join(dir, "migrate-classes.json"), "utf8")) as { classes: Record<string, string | null> };
    expect(classes.classes["dt-components-card-label-type-nav"]).toMatch(/^data-[a-z]+-card-type="nav"$/);
    expect(classes.classes["dt-components-card-label-type-footer"]).toMatch(/^data-[a-z]+-card-type="footer"$/);
    expect(classes.classes["dt-components-card-label-type-hero"]).toMatch(/^data-[a-z]+-card-type="hero"$/);
    expect(out).toContain("on the element of the part label");
  });
});

describe("2. a group over several parts: one value styles several parts (a carrier list, content under parts)", () => {
  const recipes = { box: { root: css({ display: "block" }), title: css({ fontSize: "1rem" }), "root-style-centered": css({ textAlign: "center" }), "title-style-centered": css({ fontSize: "2rem" }), "root-style-editorial": css({ fontFamily: "serif" }) } };
  const theme = th(recipes);
  const axes = { box: { root: "root", modifiers: { "root-style-centered": { part: "root", axis: "look", value: "centered" }, "title-style-centered": { part: "title", axis: "look", value: "centered" }, "root-style-editorial": { part: "root", axis: "look", value: "editorial" } }, defaults: { look: "plain" } } } as AxisMap;
  it("is one axis look with the values editorial and centered, carried by root and title", async () => {
    expect(checkAxes(axes, theme)).toEqual([]);
    const r = migrate(theme, { axes });
    const box = (r.raw as Dict)["components"]["box"];
    expect(box["axes"]["look"]).toEqual({ $default: "plain", $part: ["root", "title"], plain: {}, centered: { parts: { root: { css: { textAlign: "center" } }, title: { css: { fontSize: "2rem" } } } }, editorial: { parts: { root: { css: { fontFamily: "serif" } } } } });
    expect(await errorsOf(r.raw)).toEqual([]);
    const built = await build(r.raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never);
    const manifest = JSON.parse(String(built.files?.["manifest.json"])) as Dict;
    expect(Object.keys(manifest["components"]["box"]["parts"]).sort()).toEqual(["root", "title"]);
    expect(JSON.stringify(manifest)).toContain("data-df-box-look");
  });
  it("the same value on the same part twice is a duplicate; the same value on two parts is not", () => {
    const twice = { box: { root: "root", modifiers: { "root-style-centered": { part: "root", axis: "look", value: "c" }, "root-style-editorial": { part: "root", axis: "look", value: "c" } }, defaults: { look: "plain" } } } as AxisMap;
    expect(checkAxes(twice, theme).map((m) => `${m.code} ${m.path}`)).toEqual(["migrate.axes-duplicate box.modifiers.root-style-editorial.axis"]);
  });
  it("the classes map sends each recipe of a value to the same attribute and value", async () => {
    const dir = mkdtempSync(join(tmpdir(), "refract-236a-"));
    made.push(dir);
    writeFileSync(join(dir, "theme.json"), JSON.stringify(theme));
    writeFileSync(join(dir, "axes.json"), JSON.stringify(axes));
    mkdirSync(join(dir, "app"));
    writeFileSync(join(dir, "app/p.tsx"), 'export const a = "dt-components-box-root-style-centered dt-components-box-title-style-centered dt-components-box-root-style-editorial";\n');
    let out = "";
    const code = await runMigrate(["theme.json", "--out", "out/theme.json", "--axes", "axes.json", "--scan", "app/*.tsx", "--json"], { cwd: dir, stdout: { write: (t) => (out += t) }, stderr: { write: () => undefined } });
    expect(code, out).toBe(0);
    const classes = (JSON.parse(readFileSync(join(dir, "out/migrate-classes.json"), "utf8")) as { classes: Record<string, string | null> }).classes;
    expect(classes["dt-components-box-root-style-centered"]).toMatch(/^data-[a-z]+-box-look="centered"$/);
    expect(classes["dt-components-box-title-style-centered"]).toMatch(/^data-[a-z]+-box-look="centered"$/);
    expect(classes["dt-components-box-root-style-editorial"]).toMatch(/^data-[a-z]+-box-look="editorial"$/);
  });
  it("one distinct value over several parts is an on/off axis: no default, a carrier list, each part reads its own attribute", async () => {
    const t = th({ box: { root: css({ display: "block" }), title: css({ fontSize: "1rem" }), "root-style-centered": css({ textAlign: "center" }), "title-style-centered": css({ fontSize: "2rem" }) } });
    const m = { box: { root: "root", modifiers: { "root-style-centered": { part: "root", axis: "look" }, "title-style-centered": { part: "title", axis: "look", value: "style-centered" } } } } as AxisMap;
    // (the implied value of root-style-centered is its full name: give both the same value)
    (m["box"]!.modifiers!["root-style-centered"] as Dict)["value"] = "style-centered";
    expect(checkAxes(m, t)).toEqual([]);
    const r = migrate(t, { axes: m });
    const box = (r.raw as Dict)["components"]["box"];
    expect(box["axes"]["look"]).toEqual({ values: [true], part: ["root", "title"] });
    expect(JSON.stringify(box["parts"])).toContain('"axis":{"look":true}');
    expect(await errorsOf(r.raw)).toEqual([]);
  });
});

describe("3. carriers without grouping", () => {
  const theme = th({
    grid: { root: css({ display: "grid" }), cell: { ...css({ padding: "1px" }), variants: { wide: css({ padding: "4px" }), tall: css({ padding: "8px" }) } }, item: css({ color: "red" }), "item-active": css({ color: "blue" }), day: css({ color: "black" }) },
  });
  const axes = {
    grid: { root: "root", axes: { size: ["wide", "tall"] }, defaults: { size: "plain" }, modifiers: { "item-active": { part: "item" } }, fromModes: {} },
  } as AxisMap;
  it("a variant axis on a part gets $part and the part's own content; a single modifier gets part; no read through root", async () => {
    const r = migrate(theme, { axes });
    const grid = (r.raw as Dict)["components"]["grid"];
    expect(grid["axes"]["size"]).toEqual({ $default: "plain", $part: "cell", plain: {}, wide: { css: { padding: "4px" } }, tall: { css: { padding: "8px" } } });
    expect(grid["axes"]["item-active"]).toEqual({ values: [true], part: "item" });
    expect(JSON.stringify(grid)).not.toContain('"within"');
    expect(await errorsOf(r.raw)).toEqual([]);
  });
  it("a fromModes axis on a part gets that part", async () => {
    const t = th({ cal: { root: css({ display: "grid" }), day: { ...css({ color: "black" }), states: [{ mode: "density.tight", css: { padding: "0" } }, { mode: "density.loose", css: { padding: "9px" } }] } } });
    const r = migrate(t, { axes: { cal: { root: "root", fromModes: { density: { part: "day" } } } } as AxisMap });
    const ax = (r.raw as Dict)["components"]["cal"]["axes"]["density"];
    expect(ax["$part"]).toBe("day");
    expect(JSON.stringify(r.raw)).not.toContain('"within"');
    expect(await errorsOf(r.raw)).toEqual([]);
  });
  it("an axis on the root writes no carrier", () => {
    const r = migrate(th({ b: { root: { ...css({ color: "red" }), variants: { sm: css({ color: "blue" }) } } } }), { axes: { b: { root: "root", axes: { size: ["sm"] } } } as AxisMap });
    expect(JSON.stringify((r.raw as Dict)["components"]["b"]["axes"])).not.toContain("part");
  });
});

describe("4. checkAxes: the new faults", () => {
  const theme = th({ card: { root: css({ display: "block" }), label: css({}), "label-type-a": css({}), "label-type-b": css({}), "label-x": css({}) } });
  const entry = (more: Dict): AxisMap => ({ card: { root: "root", ...more } }) as AxisMap;
  const codes = (map: AxisMap): string[] => checkAxes(map, theme).map((m) => `${m.code} ${m.path}`);
  const mods = (axisA = "type", axisB = "type", extra: Dict = {}): Dict => ({ modifiers: { "label-type-a": { part: "label", axis: axisA }, "label-type-b": { part: "label", axis: axisB } }, ...extra });

  it("axis-twice: the axis is also a key of axes, the rootAxis or fromModes", () => {
    expect(codes(entry(mods("type", "type", { axes: { type: ["x"] }, defaults: { type: "p" } })))).toContain("migrate.axes-axis-twice card.modifiers.label-type-a.axis");
    expect(codes(entry({ modifiers: { "label-type-a": { part: "label", axis: "look" } }, rootAxis: undefined, fromModes: { look: { part: "label" } } }))).toContain("migrate.axes-axis-twice card.modifiers.label-type-a.axis");
  });
  it("duplicate: two modifiers of one axis with the same final value", () => {
    const c = codes(entry({ modifiers: { "label-type-a": { part: "label", axis: "type", value: "s" }, "label-type-b": { part: "label", axis: "type", value: "s" } }, defaults: { type: "p" } }));
    expect(c).toContain("migrate.axes-duplicate card.modifiers.label-type-b.axis");
  });
  it("needs-default and default-in-axis for a grouped axis of two values", () => {
    expect(codes(entry(mods()))).toContain("migrate.axes-needs-default card.defaults.type");
    expect(codes(entry(mods("type", "type", { defaults: { type: "a" } })))).toContain("migrate.axes-default-in-axis card.defaults.type");
    expect(codes(entry(mods("type", "type", { defaults: { type: "plain" } })))).toEqual([]);
  });
  it("reserved: an axis name the markup cannot take", () => {
    const m = checkAxes(entry({ axes: {}, modifiers: { "label-type-a": { part: "label", axis: "style" }, "label-x": { part: "label" } }, defaults: {} }), theme);
    const r = m.find((x) => x.code === "migrate.axes-reserved")!;
    expect(r.path).toBe("card.modifiers.label-type-a.axis");
    expect(r.fix).toContain("style-variant");
    expect(r.problem).toContain("as, className, style, children, ref, key, theme, overrides, instance");
    const named = checkAxes({ card: { root: "root", modifiers: { label: { part: "root" } }, axes: { ref: ["x"] }, defaults: { ref: "p" } } } as AxisMap, theme).map((x) => `${x.code} ${x.path}`);
    expect(named).toContain("migrate.axes-reserved card.axes.ref");
  });
});

// ---- review round 1 fixes ----

const buildChild = async (child: unknown, parent: unknown): Promise<string[]> => {
  const b = await build({ ...(child as Dict), extends: "./parent.json" } as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [], file: "/x/child.json", load: async () => ({ theme: parent, format: "json" }) } as never);
  return b.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`);
};
const grid = th({ grid: { root: css({ display: "grid" }), cell: { ...css({ padding: "1px" }), variants: { wide: css({ padding: "4px" }), tall: css({ padding: "8px" }) } } } });
const gaxes = { grid: { root: "root", axes: { size: ["wide", "tall"] }, defaults: { size: "plain" } } } as AxisMap;
const card = th({ card: { root: { ...css({ color: "red" }), variants: { sm: css({ gap: "1px" }), lg: css({ gap: "3px" }) } }, title: { ...css({ fontSize: "1px" }), variants: { sm: css({ fontSize: "2px" }) } } } });
const caxes = { card: { root: "root", axes: { size: ["root.sm", "root.lg", "title.sm"] }, defaults: { size: "md" } } } as AxisMap;

describe("5. a child never writes a carrier of its own (F1, F2)", () => {
  it("with the parent known, a part-carried axis: the child's value is the part's own entries and builds", async () => {
    const p = migrate(grid, { axes: gaxes });
    const c = migrate(th({ grid: { cell: { variants: { wide: css({ padding: "5px", margin: "1px" }) } } } }), { child: true, parent: p.raw as Dict, axes: gaxes });
    const size = (c.raw as Dict)["components"]["grid"]["axes"]["size"];
    expect(size["wide"]).toEqual({ css: { padding: "5px", margin: "1px" } });
    expect(size["$part"]).toBeUndefined();
    expect(await buildChild(c.raw, p.raw)).toEqual([]);
  });
  it("with the parent known, a carrier list: the child's value is under parts.<part>", async () => {
    const p = migrate(card, { axes: caxes });
    const c = migrate(th({ card: { root: { variants: { sm: css({ gap: "9px" }) } } } }), { child: true, parent: p.raw as Dict, axes: caxes });
    const sm = (c.raw as Dict)["components"]["card"]["axes"]["size"]["sm"];
    expect(sm).toEqual({ parts: { root: { css: { gap: "9px" } } } });
    expect(await buildChild(c.raw, p.raw)).toEqual([]);
  });
  it("with the parent known, a grouped modifier axis carried by the label", async () => {
    const lab = th({ card: { root: css({ display: "block" }), label: css({ color: "black" }), "label-type-nav": css({ color: "blue" }), "label-type-hero": css({ fontSize: "3rem" }) } });
    const ax = { card: { root: "root", modifiers: { "label-type-nav": { part: "label", axis: "type" }, "label-type-hero": { part: "label", axis: "type" } }, defaults: { type: "plain" } } } as AxisMap;
    const p = migrate(lab, { axes: ax });
    const c = migrate(th({ card: { "label-type-nav": css({ color: "green" }) } }), { child: true, parent: p.raw as Dict, axes: ax });
    expect((c.raw as Dict)["components"]["card"]["axes"]["type"]["nav"]).toEqual({ css: { color: "green" } });
    expect(await buildChild(c.raw, p.raw)).toEqual([]);
  });
  it("with no parent, root form is written, no carrier, and one check item says the carrier is the parent's", () => {
    const c = migrate(th({ card: { title: { variants: { sm: css({ fontSize: "5px" }) } } } }), { child: true, axes: { card: { root: "root", axes: { size: ["root.sm", "root.lg", "title.sm"] }, defaults: { size: "md" } } } as AxisMap });
    const size = (c.raw as Dict)["components"]["card"]["axes"]["size"];
    expect(size["$part"]).toBeUndefined();
    // the form before this step: the root's attribute, the title's content under parts
    expect(size["sm"]).toEqual({ parts: { title: { css: { fontSize: "5px" } } } });
    const items = c.items.filter((i) => i.kind === "check" && i.path === "components.card.axes.size");
    expect(items).toHaveLength(1);
    expect(items[0]!.fix).toContain("parent");
  });
  it("with no parent, a list parent's carrier is not replaced by the child's own part", () => {
    const t = th({ tbl: { cell: { variants: { tall: css({ padding: "5px" }) } } } });
    const c = migrate(t, { child: true, axes: { tbl: { root: "root", axes: { size: ["cell.wide", "header-cell.wide", "cell.tall"] }, defaults: { size: "plain" } } } as AxisMap });
    expect(JSON.stringify((c.raw as Dict)["components"]["tbl"]["axes"])).not.toContain("$part");
  });
});

describe("6. a child that nulls a part (F3)", () => {
  const t = th({ list: { root: css({ display: "block" }), item: css({ color: "black" }), "item-active": css({ color: "blue" }) } });
  const ax = { list: { root: "root", modifiers: { "item-active": { part: "item" } } } } as AxisMap;
  it("a modifier axis the part carried is listed, not nulled and not done", () => {
    const p = migrate(t, { axes: ax });
    const c = migrate(th({ list: { item: null } }), { child: true, parent: p.raw as Dict, axes: ax });
    expect((c.raw as Dict)["components"]["list"]["axes"]).toBeUndefined();
    expect(c.items.filter((i) => i.kind === "done" && i.what.includes("goes with it"))).toEqual([]);
    expect(c.items.filter((i) => i.kind === "unmigrated" && i.what.includes("item-active"))).toHaveLength(1);
  });
  it("a variant axis the part alone carried goes with it, one done item", () => {
    const g = migrate(grid, { axes: gaxes });
    const c = migrate(th({ grid: { cell: null } }), { child: true, parent: g.raw as Dict, axes: gaxes });
    expect((c.raw as Dict)["components"]["grid"]["axes"]["size"]).toBeNull();
    expect(c.items.filter((i) => i.kind === "done" && i.what.includes("goes with it"))).toHaveLength(1);
  });
});

describe("7. checkAxes: renamed single modifier, value without axis (F4, F8)", () => {
  const theme = th({ card: { root: css({ display: "block" }), label: css({}), "label-type-a": css({}), "label-type-b": css({}), "label-x": css({}) } });
  it("axis-twice compares the renamed name of a single modifier", () => {
    const map = { card: { root: "root", modifiers: { "label-type-a": { part: "label", axis: "type" }, "label-type-b": { part: "label", axis: "type" }, "label-x": { part: "label" } }, defaults: { type: "plain" }, rename: { "label-x": "type" } } } as AxisMap;
    expect(checkAxes(map, theme).map((m) => `${m.code} ${m.path}`)).toContain("migrate.axes-axis-twice card.modifiers.label-type-a.axis");
  });
  it("a value without an axis is a shape error", () => {
    const map = { card: { root: "root", modifiers: { "label-x": { part: "label", value: "x" } } } } as AxisMap;
    expect(checkAxes(map, theme).map((m) => `${m.code} ${m.path}`)).toEqual(["migrate.axes-shape card.modifiers.label-x.value"]);
  });
  it("rename on a grouped value renames the value", () => {
    const map = { card: { root: "root", modifiers: { "label-type-a": { part: "label", axis: "type" }, "label-type-b": { part: "label", axis: "type" } }, defaults: { type: "plain" }, rename: { "label-type-b": "end" } } } as AxisMap;
    expect(checkAxes(map, theme)).toEqual([]);
    const r = migrate(theme, { axes: map });
    expect(Object.keys((r.raw as Dict)["components"]["card"]["axes"]["type"]).sort()).toEqual(["$default", "$part", "a", "end", "plain"].sort());
  });
});

describe("8. a one-value group with a default is a valued axis (F7, Q1348)", () => {
  const t = th({ box: { root: css({ display: "block" }), tick: css({ width: "1px" }), dash: css({ width: "2px" }), "box-size-small": css({ padding: "1px" }), "box-tick-size-small": css({ width: "3px" }), "box-dash-size-small": css({ width: "4px" }) } });
  const m = (withDefault: boolean): AxisMap => ({ box: { root: "root", modifiers: { "box-size-small": { part: "root", axis: "size", value: "small" }, "box-tick-size-small": { part: "tick", axis: "size", value: "small" }, "box-dash-size-small": { part: "dash", axis: "size", value: "small" } }, ...(withDefault && { defaults: { size: "medium" } }) } }) as AxisMap;
  it("with a default: values medium and small, carried by root, tick and dash", async () => {
    expect(checkAxes(m(true), t)).toEqual([]);
    const r = migrate(t, { axes: m(true) });
    const size = (r.raw as Dict)["components"]["box"]["axes"]["size"];
    expect(size["$default"]).toBe("medium");
    expect(Object.keys(size)).toContain("small");
    expect(size["$part"]).toEqual(["root", "tick", "dash"]);
    expect(size["small"]["parts"]["tick"]).toEqual({ css: { width: "3px" } });
    expect(await errorsOf(r.raw)).toEqual([]);
  });
  it("without a default it stays on/off, and its classes map to the bare attribute", () => {
    const r = migrate(t, { axes: m(false) });
    expect((r.raw as Dict)["components"]["box"]["axes"]["size"]).toEqual({ values: [true], part: ["root", "tick", "dash"] });
    expect(r.axisClasses.map((x) => [x.recipe, x.value, x.part])).toEqual([["box-size-small", true, "root"], ["box-tick-size-small", true, "tick"], ["box-dash-size-small", true, "dash"]]);
  });
});

describe("9. the classes map: exact attribute, value and part; the component first (F5, F6, F8)", () => {
  it("each recipe of the group maps to its value on its part", () => {
    const theme = th({ card: { root: css({ display: "block" }), label: css({ color: "black" }), "label-type-nav": css({ color: "blue" }), "label-type-footer": css({ color: "grey" }), "label-type-hero": css({ fontSize: "3rem" }) } });
    const axes = { card: { root: "root", modifiers: { "label-type-nav": { part: "label", axis: "type" }, "label-type-footer": { part: "label", axis: "type" }, "label-type-hero": { part: "label", axis: "type" } }, defaults: { type: "plain" } } } as AxisMap;
    const r = migrate(theme, { axes });
    expect(r.axisClasses).toEqual([
      { component: "card", recipe: "label-type-nav", axis: "type", value: "nav", part: "label" },
      { component: "card", recipe: "label-type-footer", axis: "type", value: "footer", part: "label" },
      { component: "card", recipe: "label-type-hero", axis: "type", value: "hero", part: "label" },
    ]);
  });
  it("two components whose class names flatten alike are not mixed up", async () => {
    const dir = mkdtempSync(join(tmpdir(), "refract-236a-"));
    made.push(dir);
    const theme = th({ navBar: { root: css({ display: "block" }), label: css({}), "label-textAlign-left": css({ textAlign: "left" }), "label-textAlign-right": css({ textAlign: "right" }) }, nav: { root: css({ display: "block" }), "bar-label": css({}), "bar-label-textAlign-left": css({ textAlign: "left" }) } });
    writeFileSync(join(dir, "theme.json"), JSON.stringify(theme));
    writeFileSync(join(dir, "axes.json"), JSON.stringify({ navBar: { root: "root", modifiers: { "label-textAlign-left": { part: "label", axis: "textAlign" }, "label-textAlign-right": { part: "label", axis: "textAlign" } }, defaults: { textAlign: "start" } }, nav: { root: "root", modifiers: { "bar-label-textAlign-left": { part: "bar-label" } } } }));
    mkdirSync(join(dir, "app"));
    writeFileSync(join(dir, "app/p.tsx"), 'export const a = "dt-components-navBar-label-textAlign-left dt-components-nav-bar-label-textAlign-left";\n');
    let out = "";
    const code = await runMigrate(["theme.json", "--out", "out/theme.json", "--axes", "axes.json", "--scan", "app/*.tsx", "--json"], { cwd: dir, stdout: { write: (t) => (out += t) }, stderr: { write: () => undefined } });
    expect(code, out).toBe(0);
    const classes = (JSON.parse(readFileSync(join(dir, "out/migrate-classes.json"), "utf8")) as { classes: Record<string, string | null> }).classes;
    expect(classes["dt-components-navBar-label-textAlign-left"]).toMatch(/^data-[a-z]+-nav-bar-text-align="left"$/);
    expect(classes["dt-components-nav-bar-label-textAlign-left"]).toBeNull();
  });
});
