// Step 102: a 0.1 breakpoint or axis named like an output-reserved word is renamed, with a report line, and the result builds.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { BREAKPOINT_NAMES } from "@refractkit/core/query";
import { checkAxes, draftAxes, migrate } from "../src/index.ts";
import { keepName } from "../src/passes/utilities.ts";
import { RESERVED as AXIS_RESERVED } from "../src/axes.ts";

type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const old = {
  colors: { brand: "#0a5" },
  breakpoints: { xs: 0, up: 600, only: 900, "up-bp": 1200 },
  components: {
    recipes: {
      button: {
        root: { css: { color: "red", display: "block", padding: "1px" }, responsive: [{ breakpoint: "up", query: "min", css: { padding: "2px" } }, { breakpoint: "only", css: { padding: "3px" } }] },
      },
    },
  },
};
const errors = async (raw: object): Promise<unknown[]> => (await build(raw, { prefix: "df", adapters: [] } as never, { json: true } as never)).messages.filter((m: { level: string }) => m.level === "error");

describe("102. output-reserved names", () => {
  const r = migrate(JSON.parse(JSON.stringify(old)));
  const theme = r.raw as Dict;
  it("renames reserved breakpoints (a free name: -bp, then -bp2) and every breakpoint entry follows", () => {
    expect(Object.keys(theme["breakpoints"])).toEqual(["up-bp2", "only-bp", "up-bp"]);
    const when = (theme["components"].button.parts?.root ?? theme["components"].button).when;
    expect(when.map((w: Dict) => w.if)).toEqual([{ at: "up-bp2" }, { at: { only: "only-bp" } }]);
    expect(r.items.filter((i) => i.what.includes("styled-components")).map((i) => i.path).sort()).toEqual(["breakpoints.only-bp", "breakpoints.up-bp2"]);
  });
  it("the result builds", async () => {
    expect(await errors(theme)).toEqual([]);
  });
  it("the free name is picked by kebab form: Up with up-bp taken", () => {
    const t = migrate({ breakpoints: { xs: 0, Up: 600, "up-bp": 700 } }).raw as Dict;
    expect(Object.keys(t["breakpoints"])).toEqual(["Up-bp2", "up-bp"]);
  });
  it("a container maxWidth that names the breakpoint follows (container, variant, responsive), and the result builds", async () => {
    const r2 = migrate({
      breakpoints: { xs: 0, up: 600, lg: 992 },
      layout: { container: { base: "fixed", maxWidth: "up", variants: { wide: { base: "fixed", maxWidth: "up" } } } },
    });
    const c = JSON.stringify((r2.raw as Dict)["layout"]["container"]);
    expect(c).not.toContain('"up"');
    expect(c).toContain("up-bp");
    expect(await errors(r2.raw)).toEqual([]);
  });
  it("a name only referenced (no breakpoints key entry) gets wording with no path that does not exist", () => {
    const r3 = migrate({ components: { recipes: { b: { root: { css: { color: "red" }, responsive: [{ breakpoint: "up", query: "min", css: { color: "blue" } }] } } } } });
    const item = r3.items.find((i) => i.what.includes("without declaring"));
    expect(item?.path).toBe("breakpoints");
  });
  it("a --keep class that names the 0.1 breakpoint still resolves, to the renamed one", () => {
    const r4 = migrate({ breakpoints: { xs: 0, up: 600 }, colors: { ink: "#111" }, layout: { spacing: { base: "8px", sm: "4px" } }, utilities: { spacing: { breakpoints: true } } });
    expect(keepName("df-utilities-up-padding-sm", "df", r4.utilityNames, r4.raw)).toEqual({ to: "up-bp:p-sm" });
  });
  it("the reserved breakpoint names are core's list", () => {
    expect([...BREAKPOINT_NAMES]).toEqual(["up", "down", "between", "only", "widths"]);
  });
  it("a theme with no reserved name is untouched", () => {
    expect(migrate({ colors: { brand: "#0a5" }, breakpoints: { sm: 576 } }).items.filter((i) => i.what.includes("styled-components"))).toEqual([]);
  });
});

describe("102. an axis named unlayered", () => {
  const t = { colors: { brand: "#0a5" }, components: { recipes: { hero: { root: { css: { display: "flex", gap: "4px" } }, title: { css: { color: "black", fontSize: "2rem" } }, "root-unlayered-on": { css: { gap: "0" } }, "title-unlayered-on": { css: { color: "grey" } } } } } };
  it("is drafted as unlayered-variant, migrate writes it, and the result builds", async () => {
    const d = draftAxes(t);
    expect(d.map["hero"]!.modifiers).toEqual({ "root-unlayered-on": { part: "root", axis: "unlayered-variant", value: "on" }, "title-unlayered-on": { part: "title", axis: "unlayered-variant", value: "on" } });
    expect(checkAxes(d.map, t)).toEqual([]);
    const r = migrate(t);
    const axes = (r.raw as Dict)["components"].hero.axes;
    expect(Object.keys(axes)).toEqual(["unlayered-variant"]);
    expect(await errors(r.raw)).toEqual([]);
  });
  it("a given map that names it is migrate.axes-reserved", () => {
    expect(AXIS_RESERVED).toContain("unlayered");
    expect(checkAxes({ hero: { root: "root", modifiers: { "root-unlayered-on": { part: "root", axis: "unlayered" } } } }, t).map((e) => e.code)).toContain("migrate.axes-reserved");
  });
});
