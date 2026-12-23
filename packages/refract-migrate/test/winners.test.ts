// Step 223a (Q1234, Q1279): what core's check of the written theme says about the cascade becomes report items, not bare check lines.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { resolve } from "@theme-registry/refract/query";
import { compareWinners, generalLines, migrate } from "../src/index.ts";
import type { ReportItem } from "../src/types.ts";
import { computed, parseCss } from "./helpers/cascade.ts";
import type { WinnerItem } from "../src/index.ts";
import type { El } from "./helpers/cascade.ts";

const PKG = join(__dirname, "..");
const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
const migrateJson = (theme: unknown, axes?: unknown): { status: number | null; items: ReportItem[] } => {
  const dir = mkdtempSync(join(tmpdir(), "mig-223a-"));
  dirs.push(dir);
  writeFileSync(join(dir, "t.json"), JSON.stringify(theme));
  if (axes !== undefined) writeFileSync(join(dir, "axes.json"), JSON.stringify(axes));
  const r = spawnSync(process.execPath, [join(PKG, "dist/bin.js"), "migrate", "--json", "t.json", "--out", "t.ts", ...(axes === undefined ? [] : ["--axes", "axes.json"])], { cwd: dir, encoding: "utf8" });
  return { status: r.status, items: (JSON.parse(r.stdout) as { result: { items: ReportItem[] } }).result.items };
};

describe("223a: the cascade in the report", () => {
  it("a disabled look another state paints through is one decision with 0.1's behaviour and core's fix, not a bare warning line", () => {
    const r = migrateJson({ components: { recipes: { box: { root: { css: { color: "#111111" }, states: [{ state: "selected", css: { background: "red" } }, { state: "disabled", css: { color: "#999999" } }] } } } } });
    expect(r.status).toBe(0);
    const paint = r.items.filter((i) => i.what.includes("disabled sets color"));
    expect(paint).toHaveLength(1);
    expect(paint[0]!.what).toContain("0.1 showed it the same way");
    expect(paint[0]!.what).not.toMatch(/^warning:/);
    expect(paint[0]!.fix).toBe("add background to disabled, or the entry selected:disabled setting background, if a disabled control should not show it");
  });
  it("entries with equal values give no overlap or changed-winner item", () => {
    const r = migrateJson({ components: { recipes: { box: { root: { css: { color: "#111111" }, states: [{ state: "hover", css: { color: "#222222" } }, { state: "focus", css: { color: "#222222" } }] } } } } });
    // (the general line about hover on a disabled part is not about these entries)
    expect(r.items.filter((i) => (i.kind === "overlap" || i.kind === "changed-winner") && i.path !== "components")).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------- round 2 (Q1280–Q1282)
type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const one = (name: string, theme: Dict, axes?: Dict): { items: ReportItem[]; kinds: string[] } => {
  const r = migrate(theme, axes === undefined ? {} : { axes: axes as never });
  const items = r.items;
  return { items, kinds: items.map((i) => i.kind) };
};
/** The migrated theme built by core, with the items the CLI adds from the comparison. */
async function report(theme: Dict, axes?: Dict): Promise<{ items: ReportItem[]; raw: Dict; model: unknown; errors: string[]; winners: WinnerItem[] }> {
  const r = migrate(theme, axes === undefined ? {} : { axes: axes as never });
  const b = await build(r.raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never);
  const winners = b.model === undefined ? [] : [...compareWinners(r.winners, r.raw, b.model), ...generalLines(r.raw)];
  const found = winners.map((w) => ({ kind: w.kind, path: w.path, source: {}, what: w.what, fix: w.fix, entries: w.entries }) as ReportItem);
  return { items: [...r.items, ...found], winners, raw: r.raw, model: b.model, errors: b.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`) };
}
const decisions = (items: ReportItem[], kind: string, under = "components"): ReportItem[] => items.filter((i) => i.kind === kind && i.path.startsWith(under) && i.path !== "components");

describe("223a round 2: acceptance 1, two entries in one band", () => {
  it("hover and a data state placed in the same band, on one part: the combination entry is written, with 0.1's winner's value, and it is one entry", async () => {
    const t = { components: { recipes: { box: { root: { css: { background: "#ffffff" }, states: [{ state: "hover", css: { background: "#eeeeee" } }, { state: "disabled", css: { background: "#aaaaaa" } }, { state: "aria-pressed", css: { background: "#0000ff" } }] } } } } };
    const r = await report(t, { box: { root: "root" } });
    expect(r.errors).toEqual([]);
    const done = r.items.filter((i) => i.kind === "done" && i.what.includes("keeps 0.1's winner"));
    expect(done).toHaveLength(1);
    expect(done[0]!.what).toContain("pressed");
    expect(done[0]!.entries).toEqual(['background: "#0000ff"']);
    expect(decisions(r.items, "changed-winner")).toEqual([]);
  });
  it("two entries that read different ancestors in one band tie: one overlap item, both entries, both values and the value 0.1's rule order kept", async () => {
    const t = { components: { recipes: { card: { root: { css: { color: "#111111" } }, label: { css: { color: "#222222" } }, icon: { css: { color: "#333333" }, states: [{ state: "hover", within: "root", css: { color: "#444444" } }, { state: "hover", within: "label", css: { color: "#555555" } }] } } } } };
    const out = migrate(t, { axes: { card: { root: "root" } } as never });
    const b = await build(out.raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never);
    expect(b.messages.filter((m) => m.code === "cascade.overlap")).toHaveLength(1);
    // the CLI turns that message into the item: run it through the bin
    const r = migrateJson(t, { card: { root: "root" } });
    const o = r.items.filter((i) => i.kind === "overlap");
    expect(r.status).toBe(1);
    expect(o).toHaveLength(1);
    expect(o[0]!.entries).toHaveLength(2);
    expect(o[0]!.what).toContain("#444444");
    expect(o[0]!.what).toContain("#555555");
    expect(o[0]!.what).toContain("0.1 showed #555555");
    expect(o[0]!.fix).toContain("with #555555 to keep 0.1's look");
  });
});

describe("223a round 2: acceptance 2, a changed winner is listed with both entries", () => {
  // a variant's pressed entry against the part's disabled: 0.1's variant class printed pressed after disabled, 0.2's disabled band comes last; a combination entry cannot sit on an axis value, so it is listed
  const t = { components: { recipes: { btn: { root: { css: { color: "#111111" }, states: [{ state: "disabled", css: { color: "#999999" } }], variants: { primary: { states: [{ state: "aria-pressed", css: { color: "#00dd00" } }] } } } } } } };
  const axes = { btn: { root: "root", axes: { look: ["primary"] }, defaults: { look: "plain" } } };
  it("variant pressed against the part's disabled: one changed-winner item with both entries and both values", async () => {
    const r = await report(t, axes);
    expect(r.errors).toEqual([]);
    const c = decisions(r.items, "changed-winner");
    expect(c).toHaveLength(1);
    expect(c[0]!.what).toMatch(/^color when look=primary \+ disabled \+ pressed/);
    expect(c[0]!.what).toContain("0.1 showed #00dd00");
    expect(c[0]!.what).toContain("0.2 shows #999999");
    expect(c[0]!.entries).toHaveLength(2);
    expect(c[0]!.entries[0]).toContain("#00dd00");
    expect(c[0]!.entries[1]).toContain("components.btn.states.disabled");
    expect(c[0]!.fix).toContain("combination entry");
  });
  it("a modifier's hover against a variant's pressed, and a variant's disabled against the part's pressed, are listed the same way", async () => {
    const t2 = { components: { recipes: { btn: { root: { css: { color: "#111111" }, states: [{ state: "aria-pressed", css: { background: "#0000ff" } }], variants: { ghost: { states: [{ state: "disabled", css: { background: "#f0f0f0" } }] } } }, square: { css: { aspectRatio: "1" }, states: [{ state: "hover", css: { color: "#abcdef" } }] } } } } };
    const r = await report(t2, { btn: { root: "root", axes: { look: ["ghost"] }, defaults: { look: "plain" }, modifiers: { square: { part: "root" } } } });
    expect(r.errors).toEqual([]);
    const c = decisions(r.items, "changed-winner");
    expect(c.map((i) => i.what.split(" when ")[0])).toContain("backgroundColor");
  });
  it("a shorthand against a longhand: 0.2's disabled background resets what pressed set as backgroundColor, so it is listed with both entries", async () => {
    const t3 = { components: { recipes: { box: { root: { css: { color: "#111111" }, states: [{ state: "disabled", css: { background: "#999999" } }, { state: "aria-pressed", css: { backgroundColor: "#0000ff" } }] } } } } };
    const r = await report(t3, { box: { root: "root" } });
    expect(r.errors).toEqual([]);
    const c = decisions(r.items, "changed-winner");
    expect(c).toHaveLength(1);
    expect(c[0]!.what).toContain("0.1 showed #0000ff");
    expect(c[0]!.what).toContain("0.2 shows #999999");
    expect(c[0]!.entries[0]).toContain("backgroundColor: #0000ff");
    expect(c[0]!.entries[1]).toContain("background: #999999");
  });
});

describe("223a round 2: acceptance 3, equal values and two values of one axis give no item", () => {
  it("entries with equal values: no overlap and no changed winner", async () => {
    const t = { components: { recipes: { btn: { root: { css: { color: "#111111" }, states: [{ state: "disabled", css: { color: "#999999" } }], variants: { primary: { states: [{ state: "aria-pressed", css: { color: "#999999" } }] } } } } } } };
    const r = await report(t, { btn: { root: "root", axes: { look: ["primary"] }, defaults: { look: "plain" } } });
    expect(r.errors).toEqual([]);
    expect(r.items.filter((i) => ["overlap", "changed-winner"].includes(i.kind) && i.path !== "components")).toEqual([]);
  });
  it("two values of one axis never hold together: a primary pressed and a ghost disabled setting different colours give no item", async () => {
    const t = { components: { recipes: { btn: { root: { css: { color: "#111111" }, variants: { primary: { states: [{ state: "aria-pressed", css: { color: "#00dd00" } }] }, ghost: { states: [{ state: "disabled", css: { color: "#999999" } }] } } } } } } };
    const r = await report(t, { btn: { root: "root", axes: { look: ["primary", "ghost"] }, defaults: { look: "plain" } } });
    expect(r.errors).toEqual([]);
    expect(r.items.filter((i) => ["overlap", "changed-winner"].includes(i.kind) && i.path !== "components")).toEqual([]);
  });
});

describe("223a round 2: acceptance 4, a disabled-paint warning is an item", () => {
  it("is a check item of the entry, with 0.1's behaviour computed (the same way here), not a bare warning line", () => {
    const r = migrateJson({ components: { recipes: { box: { root: { css: { color: "#111111" }, states: [{ state: "selected", css: { background: "red" } }, { state: "disabled", css: { color: "#999999" } }] } } } } });
    const paint = r.items.filter((i) => i.what.includes("disabled sets color"));
    expect(paint).toHaveLength(1);
    expect(paint[0]!.kind).toBe("check");
    expect(paint[0]!.what).toContain("0.1 showed it the same way");
    expect(paint[0]!.what).not.toMatch(/^warning:/);
  });
});

describe("223a round 2: one flip is one entry, twins are listed, the general lines", () => {
  it("a six-state button with disabled and pressed flipped writes one combination entry, not sixteen", async () => {
    const states = ["hover", "focus", "active", "checked", "disabled", "aria-pressed"].map((s, i) => ({ state: s, css: { background: `#00000${i}` } }));
    const r = await report({ components: { recipes: { box: { root: { css: { background: "#ffffff" }, states } } } } }, { box: { root: "root" } });
    expect(r.errors).toEqual([]);
    expect(r.items.filter((i) => i.kind === "done" && i.what.includes("keeps 0.1's winner"))).toHaveLength(1);
  });
  it("disabled and aria-disabled with different properties are one 0.2 entry: the difference is listed, not merged silently", () => {
    const { items } = one("twins", { components: { recipes: { box: { root: { css: { color: "#111111" }, states: [{ state: "disabled", css: { background: "#999999" } }, { state: "aria-disabled", css: { outlineColor: "#999992" } }] } } } } }, { box: { root: "root" } });
    const c = items.filter((i) => i.kind === "changed-winner" && /one 0\.2 condition/.test(i.what));
    expect(c).toHaveLength(1);
    expect(c[0]!.what).toContain("disabled: background");
    expect(c[0]!.what).toContain("aria-disabled: outlineColor");
    expect(c[0]!.entries).toHaveLength(2);
  });
  it("disabled and aria-disabled with the same properties are one entry with nothing to list", () => {
    const { items } = one("twins-same", { components: { recipes: { box: { root: { css: { color: "#111111" }, states: [{ state: "disabled", css: { background: "#999999" } }, { state: "aria-disabled", css: { background: "#999999" } }] } } } } }, { box: { root: "root" } });
    expect(items.filter((i) => i.kind === "changed-winner")).toEqual([]);
  });
  it("the three general lines come once each, for the states the theme reads, and not otherwise", () => {
    const lines = (raw: Dict): string[] => generalLines(raw).map((l) => l.what.split(" ")[0]!);
    const used = migrate({ components: { recipes: { box: { root: { css: { color: "red" }, states: [{ state: "hover", css: { color: "blue" } }, { state: "disabled", css: { color: "gray" } }, { state: "checked", css: { color: "green" } }] } } } } }).raw;
    expect(generalLines(used)).toHaveLength(3);
    expect(generalLines(used).map((l) => l.kind)).toEqual(["changed-winner", "check", "check"]);
    expect(lines(used)).toEqual(["hover", "disabled", "hover"]);
    const plain = migrate({ components: { recipes: { box: { root: { css: { color: "red" }, states: [{ state: "aria-selected", css: { color: "blue" } }] } } } } }).raw;
    expect(generalLines(plain)).toEqual([]);
  });
  // a part of 10 data states (176 state sets up to 3 atoms) and, for the axis cut, two axes of three values
  const manyStates = (n: number, axes = false): { theme: Dict; axes?: Dict } => {
    const states = Array.from({ length: n }, (_, i) => ({ state: `data-s${i}`, css: { width: `${i + 1}px` } }));
    const variants = axes ? { a1: { css: { opacity: "0.5" } }, a2: { css: { opacity: "0.6" } }, b1: { css: { opacity: "0.7" } }, b2: { css: { opacity: "0.8" } } } : {};
    return {
      theme: { components: { recipes: { box: { root: { css: { width: "0px" }, states, ...(axes && { variants }) } } } } },
      ...(axes && { axes: { box: { root: "root", axes: { a: ["a1", "a2"], b: ["b1", "b2"] }, defaults: { a: "a0", b: "b0" } } } }),
    };
  };
  const cutLines = async (t: { theme: Dict; axes?: Dict }, lim: { cap?: number; axisFull?: number }): Promise<string[]> => {
    const r = migrate(t.theme, t.axes === undefined ? {} : { axes: t.axes as never });
    const b = await build(r.raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never);
    return compareWinners(r.winners, r.raw, b.model, new Set(), lim).filter((i) => i.kind === "check" && /evaluations \(state sets x axis combinations\)/.test(i.what)).map((i) => i.what);
  };
  it("nothing cut: no line about evaluations", async () => {
    expect(await cutLines(manyStates(10), {})).toEqual([]);
  });
  it("sets of 3 cut to pairs: the line gives the true total and how many state sets were compared", async () => {
    // 10 atoms: 1 + 10 + 45 + 120 = 176 sets of up to 3, 56 of up to 2
    const lines = await cutLines(manyStates(10), { cap: 100 });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^box: 56 of 176 evaluations/);
    expect(lines[0]).toContain("only sets of up to 2 atoms");
    expect(lines[0]).toContain("56 of 176 state sets");
  });
  it("axis combinations cut to the defaults and each value alone: the line gives the true number of combinations", async () => {
    const lines = await cutLines(manyStates(2, true), { axisFull: 2 });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/\d+ of 9 axis combinations were compared/);
    // the total is every state set x all 9 combinations, not x the ones that were run
    expect(lines[0]).toMatch(/of 36 evaluations/);
  });
  it("the hard cap: the first evaluations are run, and the line says how many were left out", async () => {
    const lines = await cutLines(manyStates(10), { cap: 20 });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^box: 20 of 176 evaluations/);
    expect(lines[0]).toContain("the first 20 of 56 evaluations were run (the cap is 20");
  });
  it("two variant classes of one recipe are counted, not compared", async () => {
    const r = await report({ components: { recipes: { btn: { root: { css: { color: "#111111" }, states: [{ state: "hover", css: { color: "#222222" } }], variants: { primary: { css: { color: "#333333" } }, sm: { css: { background: "#555555" } } } } } } } }, { btn: { root: "root", axes: { look: ["primary"], size: ["sm"] }, defaults: {} } });
    const line = r.items.filter((i) => i.kind === "check" && i.what.includes("two variant classes of one recipe both apply are not compared"));
    expect(line).toHaveLength(1);
    expect(line[0]!.what).toMatch(/^btn: \d+ configurations? where/);
  });
  it("a mixin with states: one line per part naming the mixin and its states", async () => {
    const t = { colors: { primary: { base: "#4dabf7", variants: { dark: "#1c7ed6" } }, recipes: { solid: { primary: { background: "primary", states: [{ state: "hover", background: "primary.dark" }] } } } }, components: { recipes: { btn: { root: { colors: "solid.primary", css: { cursor: "pointer" } } } } } };
    const r = await report(t, { btn: { root: "root" } });
    const line = r.items.filter((i) => i.kind === "check" && i.what.includes("conditioned entries of a mixin it uses are not compared (colors.mixins.solid.primary: hover)"));
    expect(line).toHaveLength(1);
  });
  it("a component variable is one property in both versions: 0.1's --ink and 0.2's --components.box.ink give no item", async () => {
    const r = await report({ components: { recipes: { box: { root: { css: { color: "#111111" }, vars: { ink: "#121212" }, states: [{ state: "hover", css: { color: "#333333" }, vars: { ink: "#131313" } }] } } } } }, { box: { root: "root" } });
    expect(r.items.filter((i) => i.kind === "changed-winner" && i.what.includes("--ink"))).toEqual([]);
    expect(r.items.filter((i) => i.kind === "check" && i.what.includes("--components.box.ink"))).toEqual([]);
  });
  it("0.1 won on specificity: the item says so, not 'sorted last'", async () => {
    // pressed + has focus has more specificity than disabled, though disabled is written after it
    const r = await report({ components: { recipes: { box: { root: { css: { color: "#111111" }, states: [{ state: "aria-pressed", has: "focus", css: { color: "#666666" } }, { state: "disabled", css: { color: "#777777" } }] } } } } }, { box: { root: "root" } });
    const w = r.winners.filter((i) => i.kind === "changed-winner" && i.path.startsWith("components.box"));
    expect(w.length).toBeGreaterThan(0);
    expect(w.some((i) => i.what.includes("which won on specificity there"))).toBe(true);
  });
  it("state sets that share a 0.1 rule are one item, and the item names them", async () => {
    const mods = ["square", "round", "wide", "tall"];
    const extra = Object.fromEntries(mods.slice(1).map((m, i) => [m, { css: { opacity: `0.${i + 1}` } }]));
    const t = { components: { recipes: { btn: { root: { css: { color: "#111111" }, variants: { primary: { states: [{ state: "aria-pressed", css: { color: "#00dd00" } }] }, ghost: { css: { background: "#010101" } } } }, square: { css: { aspectRatio: "1" }, states: [{ state: "hover", css: { color: "#abcdef" } }] }, ...extra } } } };
    const r = await report(t, { btn: { root: "root", axes: { look: ["primary", "ghost"] }, defaults: { look: "plain" }, modifiers: Object.fromEntries(mods.map((m) => [m, { part: "root" }])) } });
    const w = r.winners.filter((i) => i.kind === "changed-winner" && (i.sets ?? []).length > 3);
    expect(w.length).toBeGreaterThan(0);
    // the first three of the other sets are named, the rest counted
    expect(w[0]!.what).toMatch(/\(also when [^;]+; [^;]+; [^;)]+(; and \d+ more state sets?)?\)/);
  });
  it("an overlap in one component does not hide another component's changed winner", () => {
    const card = { root: { css: { color: "#111111" } }, label: { css: { color: "#222222" } }, icon: { css: { color: "#333333" }, states: [{ state: "hover", within: "root", css: { color: "#444444" } }, { state: "hover", within: "label", css: { color: "#555555" } }] } };
    const btn = { root: { css: { color: "#111111" }, states: [{ state: "disabled", css: { color: "#999999" } }], variants: { primary: { states: [{ state: "aria-pressed", css: { color: "#00dd00" } }] } } } };
    const r = migrateJson({ components: { recipes: { btn, card } } }, { btn: { root: "root", axes: { look: ["primary"] }, defaults: { look: "plain" } }, card: { root: "root" } });
    expect(r.items.filter((i) => i.kind === "overlap" && i.path.startsWith("components.card"))).toHaveLength(1);
    expect(r.items.filter((i) => i.kind === "changed-winner" && i.path.startsWith("components.btn") && i.what.includes("#00dd00") && i.what.includes("#999999"))).toHaveLength(1);
  });
  it("a disabled-paint warning where 0.1 painted the other state over the disabled look is a changed-winner with both values", () => {
    // disabled sets backgroundColor, pressed (after it in 0.1) sets the background shorthand: 0.1 showed pressed's, 0.2's disabled band comes last
    const r = migrateJson({ components: { recipes: { box: { root: { css: { color: "#111111" }, states: [{ state: "disabled", css: { backgroundColor: "#999999" } }, { state: "aria-pressed", css: { background: "#0000ff" } }] } } } } }, { box: { root: "root" } });
    const p = r.items.filter((i) => i.what.includes("disabled sets backgroundColor"));
    expect(p).toHaveLength(1);
    expect(p[0]!.kind).toBe("changed-winner");
    expect(p[0]!.what).toContain("0.1 showed #0000ff there, 0.2 shows #999999");
  });
  it("what the comparison skips is one check item per part, counted by kind; a theme that skips nothing has none", async () => {
    const skipped = (items: ReportItem[]): ReportItem[] => items.filter((i) => i.kind === "check" && i.what.includes("not compared"));
    const plain = await report({ components: { recipes: { box: { root: { css: { color: "#111111" }, states: [{ state: "hover", css: { color: "#222222" } }] } } } } }, { box: { root: "root" } });
    expect(skipped(plain.items)).toEqual([]);
    const t = { breakpoints: { md: 768 }, components: { recipes: { box: { root: { css: { color: "#111111" }, states: [{ state: "hover", css: { color: "#222222" } }], responsive: [{ breakpoint: "md", query: "min", css: { color: "#333333" } }], pseudo: { before: { css: { content: "''" } } } } } } } };
    const r = await report(t, { box: { root: "root" } });
    const s = skipped(r.items);
    expect(s).toHaveLength(1);
    expect(s[0]!.what).toMatch(/^box: 2 entries not compared \(1 at, 1 ::pseudo-element\)/);
  });
  it("a child is not compared: a check item says so", async () => {
    const r = migrate({ components: { recipes: { box: { root: { css: { color: "red" } } } } } }, { child: true });
    const b = await build(r.raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never);
    expect(b.model).toBeDefined();
    const found = compareWinners(r.winners, r.raw, b.model);
    expect(found).toHaveLength(1);
    expect(found[0]!.kind).toBe("check");
    expect(found[0]!.path).toBe("components.box");
    expect(found[0]!.what).toContain("the winners of box were not compared with 0.1's: it is a child");
    expect(r.winners.every((w) => w.skipped !== undefined)).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------------------- the equivalence test (item 5)
interface Case { name: string; theme: Dict; axes?: Dict; els: { n: string; cls01: string[]; parent01?: string[]; part02: string; axes02: Dict; parentPart02?: string; covered?: string }[]; atoms: string[] }
const CASES = (JSON.parse(readFileSync(join(__dirname, "fixtures/0.1/winners-cases.json"), "utf8")) as { cases: Case[] }).cases;
const GOLDEN = JSON.parse(readFileSync(join(__dirname, "fixtures/0.1/winners-0.1.json"), "utf8")) as Record<string, string>;
const STATE_OF: Record<string, string> = { ":hover": "hover", ":focus": "focus", ":focus-visible": "focusVisible", ":active": "active", ":checked": "checked", ":indeterminate": "indeterminate", "aria-required=true": "required", "aria-current=true": "current", disabled: "disabled", "aria-disabled=true": "disabled", "aria-checked=true": "checked", "aria-pressed=true": "pressed", "aria-selected=true": "selected", "aria-expanded=true": "expanded", "aria-invalid=true": "invalid" };
/** The alias the migrated theme wrote for an attribute no core state holds (`aria-pressed=mixed`, `data-loading`). */
function aliasOf(raw: Dict, atom: string): string | undefined {
  for (const [name, a] of Object.entries((raw["states"] ?? {}) as Dict)) {
    for (const m of (a.members ?? []) as Dict[]) {
      if (atom.startsWith("data-") && (m["data"] === atom.slice(5) || JSON.stringify(m["data"]) === JSON.stringify(Object.fromEntries([atom.slice(5).split("=")])))) return name;
      if (atom.startsWith("aria-") && JSON.stringify(m["aria"]) === JSON.stringify(Object.fromEntries([atom.slice(5).split("=")]))) return name;
    }
  }
  return undefined;
}
const bare = (a: string): string => a.replace(/^[\^>]/, "");
/** Where a state of the case sits: the element, its parent, or a descendant. */
const target = (a: string): "self" | "parent" | "child" => (a.startsWith("^") ? "parent" : a.startsWith(">") ? "child" : "self");
/** The tokens of a state set as the report names them (`has focus`, `root: hover`, `look=primary`), so the report's text and a case's atoms compare. */
const reportTokens = (set: string): string[] =>
  (set === "nothing holds" ? [] : set.split(" + ")).map((t) => {
    let k = "";
    if (t.startsWith("has ")) {
      k = "h:";
      t = t.slice(4);
    } else if (/^[\w.]+: /.test(t)) {
      k = "p:";
      t = t.replace(/^[\w.]+: /, "");
    }
    return k + t.replace(/^aria-/, "").replace(/=true$/, "");
  }).sort();
/** A listed state set holds for an element's set when the element's axes are exactly the item's, and the item's states are among the element's (the part is the same one at the larger set: extra states change nothing it reads). */
const covers = (item: string[], el: string[], axes: string[]): boolean => axes.every((a) => item.includes(a)) && item.every((t) => el.includes(t));
const show = (v: { kind: string; value?: unknown; unit?: string }): string => (v.kind === "length" ? `${String(v.value)}${v.unit ?? ""}` : String((v as { value?: unknown }).value ?? JSON.stringify(v)));
/** A state set 0.2 treats on purpose another way (the general lines, 223a Q1282): a pointer state with disabled, and the aria twins of disabled and checked. */
const generalCase = (atoms: string[]): boolean => {
  const by = (t: string): string[] => atoms.filter((a) => target(a) === t).map((a) => STATE_OF[bare(a)] ?? bare(a));
  return ["self", "parent"].some((t) => by(t).includes("disabled") && (by(t).includes("hover") || by(t).includes("active"))) || atoms.some((a) => a === "aria-disabled=true" || a === "aria-checked=true");
};

describe("223a round 2: item 5, 0.1's golden winners against core's resolve on the migrated theme", () => {
  let listed = 0;
  let different = 0;
  for (const c of CASES) {
    it(`${c.name}: every state set where the winner differs is a changed-winner item (none silent)`, async () => {
      const r = await report(c.theme, c.axes);
      expect(r.errors).toEqual([]);
      const rules = parseCss(GOLDEN[c.name]!);
      const silent: string[] = [];
      for (const e of c.els) {
        for (let m = 0; m < 1 << c.atoms.length; m++) {
          const pick = c.atoms.filter((_, i) => m & (1 << i));
          // two values of one attribute never hold together
          if (new Set(pick.map((a) => `${target(a)}${bare(a).split("=")[0]}`)).size < pick.length) continue;
          const mk = (classes: string[]): El => ({ classes, attrs: {}, pseudo: [] });
          const el = mk(e.cls01);
          if (e.parent01 !== undefined) el.parent = mk(e.parent01);
          const facts = { self: { states: [] as string[], aria: {} as Dict }, parent: { states: [] as string[], aria: {} as Dict }, child: { states: [] as string[], aria: {} as Dict } };
          for (const a of pick) {
            const t = target(a);
            const host = t === "parent" ? el.parent! : t === "child" ? (el.kids ??= [mk([])])[0]! : el;
            const b = bare(a);
            if (b.startsWith(":")) host.pseudo.push(b.slice(1));
            else {
              const [k, v] = b.split("=");
              host.attrs[k!] = v ?? "";
            }
            // the element holds the state the name stands for, and the aria attribute itself: an entry reads one or the other
            const s = STATE_OF[b] ?? aliasOf(r.raw, b);
            if (s !== undefined) facts[t].states.push(s);
            if (b.startsWith("aria-")) {
              const [n, v] = b.slice(5).split("=");
              facts[t].aria[n!] = v ?? "true";
            }
          }
          const root = `${e.part02.split(".")[0]}.root`;
          const ctx: Dict = {
            axes: e.axes02,
            ...facts.self,
            ...(e.parentPart02 !== undefined && { ancestors: [{ part: root, ...facts.parent }] }),
            ...(pick.some((a) => target(a) === "child") && { has: [{ part: root, ...facts.child }] }),
          };
          const w1 = computed(rules, el);
          const w2 = new Map(resolve(r.model as never, e.part02, ctx as never).filter((x) => x.inherited !== true).map((x) => [x.property, show(x.value as never)] as const));
          const want = new Map(Object.entries(w1).map(([p, x]) => [p, x.v] as const));
          for (const [p, v1] of want) {
            const v2 = w2.get(p);
            if (v2 === v1) continue;
            different++;
            const exempt = generalCase(pick);
            const comp = `components.${e.part02.split(".")[0]}`;
            const names = pick.map((a) => `${{ self: "", parent: "p:", child: "h:" }[target(a)]}${STATE_OF[bare(a)] ?? aliasOf(r.raw, bare(a)) ?? bare(a).replace(/^:/, "").replace(/^aria-/, "").replace(/=true$/, "")}`);
            const axisTokens = Object.entries(e.axes02).filter(([, v]) => v !== false && v !== undefined).map(([a, v]) => (v === true ? a : `${a}=${String(v)}`));
            // the element, the state set and both values: an item of another set or other values does not count
            const hit =
              r.winners.some((w) => w.kind === "changed-winner" && w.path.startsWith(comp) && (w.longhands ?? []).includes(p) && (w.sets ?? []).some((s) => covers(reportTokens(s), [...names, ...axisTokens], axisTokens)) && w.what.includes(v1) && (v2 === undefined || w.what.includes(v2))) ||
              r.items.some((i) => i.kind === "changed-winner" && i.path.startsWith(comp) && i.what.includes("one 0.2 condition") && i.what.includes(p) && pick.some((a) => /^(disabled|aria-disabled=true|:checked|aria-checked=true)$/.test(a)));
            const covered = e.covered !== undefined && r.items.some((i) => i.kind === "check" && i.path.startsWith(comp) && new RegExp(e.covered!).test(i.what));
            if (hit || exempt || covered) {
              if (hit) listed++;
              continue;
            }
            silent.push(`${e.n} [${pick.join(" + ") || "nothing"}] ${p}: 0.1 ${v1}, 0.2 ${String(v2)}`);
          }
        }
      }
      expect(silent).toEqual([]);
    });
  }
  it("the cases hold real differences, and the comparison lists them (the test is not vacuous)", () => {
    expect(different).toBeGreaterThan(20);
    expect(listed).toBeGreaterThan(5);
  });
});
