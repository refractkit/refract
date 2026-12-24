// Step 240 (M1.T7.S19): one variant name across root alternatives (Q1357, Q1359). Diffract's `star`: `full` and `empty` both declare `md` and `lg`.
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { css as cssAdapter } from "@theme-registry/refract-css";
import { checkAxes, draftAxes, migrate } from "../src/index.ts";
import type { AxisMap } from "../src/index.ts";

type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const css = (o: Record<string, unknown>): { css: Record<string, unknown> } => ({ css: o });
const th = (recipes: Record<string, unknown>): Record<string, unknown> => ({ components: { recipes } });
const V = (md: string, lg: string): Dict => ({ md: css({ width: md }), lg: css({ width: lg }) });
const star = (fullV: Dict, emptyV: Dict, base: { full?: string; empty?: string } = {}): Record<string, unknown> =>
  th({
    star: {
      full: { css: { color: "gold", ...(base.full !== undefined && { width: base.full }) }, variants: fullV },
      empty: { css: { color: "grey", ...(base.empty !== undefined && { width: base.empty }) }, variants: emptyV },
    },
  });
const map = (axes: Record<string, string[]>, more: Record<string, unknown> = {}): AxisMap => ({ star: { rootAxis: { fill: ["full", "empty"] }, defaults: { fill: "full", size: "sm" }, axes, ...more } }) as AxisMap;
const SIZE = ["full.md", "empty.md", "full.lg", "empty.lg"];
const unmigrated = (r: { items: { kind: string }[] }): unknown[] => r.items.filter((i) => i.kind === "unmigrated");
/** The printed CSS of a migrated theme through the CSS adapter, and the build's errors. */
const printed = async (raw: unknown): Promise<{ css: string; errors: string[]; notes: string[] }> => {
  const b = await build(raw as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css: cssAdapter } } as never);
  return { css: String((b.outputs as Dict)["css"]?.["theme.css"] ?? ""), errors: b.messages.filter((m) => m.level === "error").map((m) => m.problem), notes: b.messages.map((m) => m.code) };
};
const rule = (text: string, selector: RegExp): string | undefined => text.split("}").find((r) => selector.test(r));

describe("Q1357: root alternatives share a variant name", () => {
  it("equal md/lg: one size axis, no fill condition, nothing unmigrated, and the CSS sizes both alternatives", async () => {
    const theme = star(V("20px", "24px"), V("20px", "24px"));
    expect(checkAxes(map({ size: SIZE }), theme)).toEqual([]);
    const r = migrate(theme, { axes: map({ size: SIZE }) });
    const star0 = (r.raw as Dict)["components"]["star"];
    expect(star0["axes"]["size"]).toEqual({ $default: "sm", sm: {}, md: { css: { width: "20px" } }, lg: { css: { width: "24px" } } });
    expect(star0["when"]).toBeUndefined();
    expect(unmigrated(r)).toEqual([]);
    const p = await printed(r.raw);
    expect(p.errors).toEqual([]);
    expect(rule(p.css, /data-df-star-size="md"/)).toContain("width: 20px;");
    expect(rule(p.css, /data-df-star-size="md"/)).not.toContain("data-df-star-fill");
    expect(rule(p.css, /data-df-star-size="lg"/)).toContain("width: 24px;");
    expect(p.css).not.toContain("data-df-star-fill=\"empty\"][data-df-star-size");
  });

  it("different md css per alternative: one entry per fill value, each conditioned on its alternative; lg stays unconditioned", () => {
    const r = migrate(star(V("20px", "24px"), V("30px", "24px")), { axes: map({ size: SIZE }) });
    const star0 = (r.raw as Dict)["components"]["star"];
    expect(star0["axes"]["size"]["lg"]).toEqual({ css: { width: "24px" } });
    expect(star0["when"]).toEqual([
      { if: { axis: { fill: "full", size: "md" } }, css: { width: "20px" } },
      { if: { axis: { fill: "empty", size: "md" } }, css: { width: "30px" } },
    ]);
    expect(unmigrated(r)).toEqual([]);
  });

  it("Q1359: the alternatives' own bases set the property with other values: an md star of either fill is 20px as in 0.1", async () => {
    const theme = star({ md: css({ width: "20px" }) }, { md: css({ width: "20px" }) }, { full: "16px", empty: "18px" });
    const r = migrate(theme, { axes: map({ size: ["full.md", "empty.md"] }) });
    const star0 = (r.raw as Dict)["components"]["star"];
    // not hoisted into the md value: the entries stay conditioned on each fill
    expect(star0["axes"]["size"]["md"]).toEqual({});
    expect(star0["when"]).toEqual([
      { if: { axis: { fill: "full", size: "md" } }, css: { width: "20px" } },
      { if: { axis: { fill: "empty", size: "md" } }, css: { width: "20px" } },
    ]);
    const p = await printed(r.raw);
    expect(p.errors).toEqual([]);
    expect(p.notes).not.toContain("cascade.axis-tie");
    // the conditioned entries print after the alternatives' bases (0.2's order), so they win
    const at = (s: string): number => p.css.indexOf(s);
    expect(at('[data-df-star-fill="empty"][data-df-star-size="md"]')).toBeGreaterThan(at("width: 18px"));
    expect(at('[data-df-star-size="md"])')).toBeGreaterThan(at("width: 16px"));
    expect(r.items.filter((i) => i.kind === "changed-winner")).toEqual([]);
  });

  it("an alternative that lacks the variant: the pairs listed are the ones declared, nothing else is sized", () => {
    const theme = star(V("20px", "24px"), { md: css({ width: "20px" }) });
    const m = map({ size: ["full.md", "empty.md", "full.lg"] });
    expect(checkAxes(m, theme)).toEqual([]);
    const r = migrate(theme, { axes: m });
    const star0 = (r.raw as Dict)["components"]["star"];
    // md is in both alternatives: one value without a fill condition; lg only in full: its entry is conditioned on full
    expect(star0["axes"]["size"]).toEqual({ $default: "sm", sm: {}, md: { css: { width: "20px" } }, lg: {} });
    expect(star0["when"]).toEqual([{ if: { axis: { fill: "full", size: "lg" } }, css: { width: "24px" } }]);
    expect(unmigrated(r)).toEqual([]);
  });

  it("three alternatives: all three pairs are one value", () => {
    const t = th({ star: { full: { css: { color: "a" }, variants: V("20px", "24px") }, empty: { css: { color: "b" }, variants: V("20px", "24px") }, ghost: { css: { color: "c" }, variants: V("20px", "24px") } } });
    const m = { star: { rootAxis: { fill: ["full", "empty", "ghost"] }, defaults: { fill: "full", size: "sm" }, axes: { size: ["full.md", "empty.md", "ghost.md", "full.lg", "empty.lg", "ghost.lg"] } } } as AxisMap;
    expect(checkAxes(m, t)).toEqual([]);
    const star0 = (migrate(t, { axes: m }).raw as Dict)["components"]["star"];
    expect(star0["axes"]["size"]).toEqual({ $default: "sm", sm: {}, md: { css: { width: "20px" } }, lg: { css: { width: "24px" } } });
    expect(star0["when"]).toBeUndefined();
  });

  it("a rename of a pair applies to that pair: two pairs renamed alike are one value, renamed apart are two values", () => {
    const t = star(V("20px", "24px"), V("20px", "24px"));
    // rename by the bare name: every pair of md becomes m
    const bare = migrate(t, { axes: map({ size: SIZE }, { rename: { md: "m" } }) });
    expect(Object.keys((bare.raw as Dict)["components"]["star"]["axes"]["size"])).toEqual(["$default", "sm", "m", "lg"]);
    // one pair renamed: the two pairs are now two values
    const apart = map({ size: SIZE }, { rename: { "empty.md": "medium" } });
    expect(checkAxes(apart, t)).toEqual([]);
    const r = migrate(t, { axes: apart });
    expect(Object.keys((r.raw as Dict)["components"]["star"]["axes"]["size"])).toEqual(["$default", "sm", "md", "medium", "lg"]);
    // two pairs of one value renamed to a name another value has: the same recipe twice
    const clash = map({ size: ["full.md", "full.lg"] }, { rename: { "full.lg": "md" } });
    expect(JSON.stringify(checkAxes(clash, t))).toContain("migrate.axes-duplicate");
  });

  it("the same name twice from one alternative, from two non-root parts, or from a modifier on the root still errors", () => {
    const code = (m: AxisMap, t: unknown): string[] => checkAxes(m, t).map((f) => f.code);
    const one = th({ star: { full: { css: { color: "gold" }, variants: V("1px", "2px") }, empty: css({ color: "grey" }) } });
    expect(code({ star: { rootAxis: { fill: ["full", "empty"] }, defaults: { fill: "full", size: "sm" }, axes: { size: ["full.md", "full.lg"] }, rename: { "full.lg": "md" } } } as AxisMap, one)).toContain("migrate.axes-duplicate");
    const parts = th({ card: { root: css({ color: "a" }), head: { css: { color: "b" }, variants: { md: css({ width: "1px" }) } }, body: { css: { color: "c" }, variants: { md: css({ width: "2px" }) } } } });
    expect(code({ card: { root: "root", axes: { size: ["head.md", "body.md"] }, defaults: { size: "sm" } } } as AxisMap, parts)).toContain("migrate.axes-two-parts");
    const t = th({ star: { full: { css: { color: "gold" }, variants: { md: css({ width: "1px" }) } }, empty: css({ color: "grey" }), mod: { css: { color: "x" }, variants: { md: css({ width: "3px" }) } } } });
    const root = { rootAxis: { fill: ["full", "empty"] }, defaults: { fill: "full", size: "sm" } };
    // a modifier on the root's part is not a root alternative
    expect(code({ star: { ...root, modifiers: { mod: { part: "full" } }, axes: { size: ["full.md", "mod.md"] } } } as AxisMap, t)).toContain("migrate.axes-duplicate");
    // nor is a recipe that is a part of its own (two parts)
    expect(code({ star: { ...root, axes: { size: ["full.md", "mod.md"] } } } as AxisMap, t).length).toBeGreaterThan(0);
  });

  it("the on/off test counts the final names, rename applied", () => {
    const t = star({ md: css({ width: "20px" }) }, { md: css({ width: "20px" }) });
    const m = { star: { rootAxis: { fill: ["full", "empty"] }, defaults: { fill: "full" }, axes: { size: ["full.md", "empty.md"] } } } as AxisMap;
    expect((migrate(t, { axes: m }).raw as Dict)["components"]["star"]["axes"]["size"]).toEqual([true]);
    // renamed apart: two values, so the axis needs a default
    const apart = { star: { ...m["star"], rename: { "empty.md": "medium" } } } as AxisMap;
    expect(JSON.stringify(checkAxes(apart, t))).toContain("migrate.axes-needs-default");
  });
});

describe("Q1357: the drafted map", () => {
  const alt = (c: string, v: Dict): Dict => ({ css: { color: c, background: "b", border: "1px" }, variants: v });
  const axesOf = (t: unknown): Record<string, string[]> => (draftAxes(t).map["star"] as Dict)["axes"];

  it("a bare name already covers every alternative that declares it: the draft leaves it bare", () => {
    const t = th({ star: { full: alt("gold", V("20px", "24px")), empty: alt("grey", V("20px", "24px")) } });
    const d = draftAxes(t);
    expect((d.map["star"] as Dict)["rootAxis"]).toEqual({ kind: ["full", "empty"] });
    expect(axesOf(t)).toEqual({ size: ["md", "lg"] });
    expect(checkAxes(d.map, t)).toEqual([]);
    expect(unmigrated(migrate(t, { axes: d.map }))).toEqual([]);
  });

  it("a name another part declares too is written dotted, for every alternative's pair, and a rename goes to every pair", () => {
    const half = { css: { display: "block", position: "relative", flexShrink: 0 }, variants: { base: css({ width: "3px" }) } };
    const t = th({ star: { full: alt("gold", { base: css({ width: "1px" }), alt: css({ width: "2px" }) }), empty: alt("grey", { base: css({ width: "1px" }), alt: css({ width: "2px" }) }), half } });
    const d = draftAxes(t);
    const m = d.map["star"] as Dict;
    expect(m["axes"]["variant"]).toEqual(["full.base", "empty.base", "alt"]);
    expect(m["rename"]).toEqual({ "full.base": "plain", "empty.base": "plain", "half.base": "plain" });
    expect(checkAxes(d.map, t)).toEqual([]);
    const r = migrate(t, { axes: d.map });
    expect(Object.keys((r.raw as Dict)["components"]["star"]["axes"]["variant"])).toEqual(["$default", "standard", "plain", "alt"]);
    expect(unmigrated(r)).toEqual([]);
  });

  it("three alternatives where one lacks a variant: one axis, no second failing axis", () => {
    const t = th({ star: { full: alt("gold", V("20px", "24px")), empty: alt("grey", V("20px", "24px")), ghost: alt("white", { md: css({ width: "20px" }) }) } });
    const d = draftAxes(t);
    expect(Object.keys((d.map["star"] as Dict)["axes"])).toEqual(["size"]);
    expect(checkAxes(d.map, t)).toEqual([]);
    expect(unmigrated(migrate(t, { axes: d.map }))).toEqual([]);
  });

  it("a variant name that holds a dot is kept whole (1.5 is not cut into a recipe)", () => {
    const t = th({ star: { full: alt("gold", { "1.5": css({ width: "1px" }), "2": css({ width: "2px" }) }), empty: alt("grey", { "1.5": css({ width: "1px" }), "2": css({ width: "2px" }) }) } });
    const list = Object.values(axesOf(t)).flat();
    expect(list).toContain("full.1.5");
    expect(list).toContain("empty.1.5");
    expect(checkAxes(draftAxes(t).map, t)).toEqual([]);
  });
});
