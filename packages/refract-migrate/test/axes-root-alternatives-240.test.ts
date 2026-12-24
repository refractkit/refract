// Step 240 (M1.T7.S19): one variant name across root alternatives (Q1357). Diffract's `star`: `full` and `empty` both declare `md` and `lg`.
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { checkAxes, draftAxes, migrate } from "../src/index.ts";
import type { AxisMap } from "../src/index.ts";

type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const css = (o: Record<string, unknown>): { css: Record<string, unknown> } => ({ css: o });
const th = (recipes: Record<string, unknown>): Record<string, unknown> => ({ components: { recipes } });
const star = (emptyMd: string, emptyLg: string): Record<string, unknown> =>
  th({
    star: {
      full: { css: { color: "gold" }, variants: { md: css({ width: "20px" }), lg: css({ width: "24px" }) } },
      empty: { css: { color: "grey" }, variants: { md: css({ width: emptyMd }), lg: css({ width: emptyLg }) } },
    },
  });
const map = (axes: Record<string, string[]>): AxisMap => ({ star: { rootAxis: { fill: ["full", "empty"] }, defaults: { fill: "full", size: "sm" }, axes } }) as AxisMap;
const SIZE = ["full.md", "empty.md", "full.lg", "empty.lg"];

describe("Q1357: root alternatives share a variant name", () => {
  it("equal md/lg: one size axis, entries without a fill condition, nothing unmigrated", async () => {
    const theme = star("20px", "24px");
    expect(checkAxes(map({ size: SIZE }), theme)).toEqual([]);
    const r = migrate(theme, { axes: map({ size: SIZE }) });
    const star0 = (r.raw as Dict)["components"]["star"];
    expect(Object.keys(star0["axes"]["size"])).toEqual(["$default", "sm", "md", "lg"]);
    // md and lg carry no fill condition: the content sits in the axis values themselves
    expect(star0["axes"]["size"]).toEqual({ $default: "sm", sm: {}, md: { css: { width: "20px" } }, lg: { css: { width: "24px" } } });
    expect(star0["when"]).toBeUndefined();
    expect(r.items.filter((i) => i.kind === "unmigrated")).toEqual([]);
    const b = await build(r.raw as never, { prefix: "df", adapters: [] } as never, { json: true, adapters: [] } as never);
    expect(b.messages.filter((m) => m.level === "error")).toEqual([]);
  });

  it("different md css per alternative: one entry per fill value, each conditioned on its alternative", () => {
    const r = migrate(star("30px", "24px"), { axes: map({ size: SIZE }) });
    const star0 = (r.raw as Dict)["components"]["star"];
    // md differs: two entries, each conditioned on its fill; lg is equal: it stays in the axis value, without a fill condition
    expect(star0["axes"]["size"]["lg"]).toEqual({ css: { width: "24px" } });
    expect(star0["when"]).toEqual([
      { if: { axis: { fill: "full", size: "md" } }, css: { width: "20px" } },
      { if: { axis: { fill: "empty", size: "md" } }, css: { width: "30px" } },
    ]);
    expect(r.items.filter((i) => i.kind === "unmigrated")).toEqual([]);
  });

  it("one name from every alternative and no default is one on/off axis", () => {
    const t = th({ star: { full: { css: { color: "gold" }, variants: { md: css({ width: "20px" }) } }, empty: { css: { color: "grey" }, variants: { md: css({ width: "20px" }) } } } });
    const m = { star: { rootAxis: { fill: ["full", "empty"] }, defaults: { fill: "full" }, axes: { md: ["full.md", "empty.md"] } } } as AxisMap;
    expect(checkAxes(m, t)).toEqual([]);
    const star0 = (migrate(t, { axes: m }).raw as Dict)["components"]["star"];
    expect(star0["axes"]["md"]).toEqual([true]);
    expect(star0["when"]).toEqual([{ if: { axis: { md: true } }, css: { width: "20px" } }]);
  });

  it("the same name twice from one alternative, or from two non-root parts, still errors", () => {
    const one = th({ star: { full: { css: { color: "gold" }, variants: { md: css({ width: "1px" }), lg: css({ width: "2px" }) } }, empty: css({ color: "grey" }) } });
    const m1 = { star: { rootAxis: { fill: ["full", "empty"] }, defaults: { fill: "full", size: "sm" }, axes: { size: ["full.md", "full.lg"] }, rename: { "full.lg": "md" } } } as AxisMap;
    expect(JSON.stringify(checkAxes(m1, one))).toMatch(/duplicate|two values of the axis size are named "md"/);
    const parts = th({ card: { root: css({ color: "a" }), head: { css: { color: "b" }, variants: { md: css({ width: "1px" }) } }, body: { css: { color: "c" }, variants: { md: css({ width: "2px" }) } } } });
    const m2 = { card: { root: "root", axes: { size: ["head.md", "body.md"] }, defaults: { size: "sm" } } } as AxisMap;
    expect(JSON.stringify(checkAxes(m2, parts))).toMatch(/two parts|two values/);
  });

  it("a name from a non-root recipe plus a root alternative is still a duplicate", () => {
    const t = th({ star: { full: { css: { color: "gold" }, variants: { md: css({ width: "1px" }) } }, empty: css({ color: "grey" }), extra: { css: { color: "x" }, variants: { md: css({ width: "3px" }) } } } });
    const m = { star: { rootAxis: { fill: ["full", "empty"] }, defaults: { fill: "full", size: "sm" }, axes: { size: ["full.md", "extra.md"] } } } as AxisMap;
    expect(checkAxes(m, t).length).toBeGreaterThan(0);
  });

  it("--draft-axes: shared variants of root alternatives are one axis naming every alternative's pair", () => {
    const alt = (c: string): Record<string, unknown> => ({ css: { color: c, background: "b", border: "1px" }, variants: { md: css({ width: "20px" }), lg: css({ width: "24px" }) } });
    const t = th({ star: { full: alt("gold"), empty: alt("grey") } });
    const d = draftAxes(t);
    expect((d.map["star"] as Dict)["rootAxis"]).toEqual({ kind: ["full", "empty"] });
    expect(((d.map["star"] as Dict)["axes"] as Dict)["size"]).toEqual(["full.md", "empty.md", "full.lg", "empty.lg"]);
    const axes = (d.map["star"] as Dict)["axes"] as Record<string, string[]>;
    const listed = Object.values(axes).flat();
    for (const p of ["full.md", "empty.md", "full.lg", "empty.lg"]) expect(listed).toContain(p);
    expect(checkAxes(d.map, t)).toEqual([]);
  });
});
