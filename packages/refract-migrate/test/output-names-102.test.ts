// Step 102: a 0.1 breakpoint or axis named like an output-reserved word is renamed, with a report line, and the result builds.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { checkAxes, draftAxes, migrate } from "../src/index.ts";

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

describe("102. output-reserved names", () => {
  const r = migrate(JSON.parse(JSON.stringify(old)));
  const theme = r.raw as { breakpoints?: Record<string, number> };
  it("renames reserved breakpoints (a free name: -bp, then -bp2) and every breakpoint entry follows", () => {
    expect(Object.keys(theme.breakpoints ?? {})).toEqual(expect.arrayContaining(["up-bp2", "only-bp", "up-bp"]));
    expect(Object.keys(theme.breakpoints ?? {})).not.toContain("up");
    expect(Object.keys(theme.breakpoints ?? {})).not.toContain("only");
    const j = JSON.stringify(theme);
    expect(j).toContain('"at":"up-bp2"');
    expect(j).toContain('"only":"only-bp"');
    expect(r.items.filter((i) => i.what.includes("media helpers")).map((i) => i.path).sort()).toEqual(["breakpoints.only-bp", "breakpoints.up-bp2"]);
  });
  it("an axis named unlayered is drafted as unlayered-variant (value written), and a given map that names it is an axes-reserved error", () => {
    const t = { components: { recipes: { hero: { root: { css: { display: "flex", gap: "4px" } }, title: { css: { color: "black", fontSize: "2rem" } }, "root-unlayered-on": { css: { gap: "0" } }, "title-unlayered-on": { css: { color: "grey" } } } } } };
    const d = draftAxes(t);
    expect(d.map["hero"]!.modifiers).toEqual({ "root-unlayered-on": { part: "root", axis: "unlayered-variant", value: "on" }, "title-unlayered-on": { part: "title", axis: "unlayered-variant", value: "on" } });
    expect(checkAxes(d.map, t)).toEqual([]);
    expect(checkAxes({ hero: { root: "root", modifiers: { "root-unlayered-on": { part: "root", axis: "unlayered" } } } }, t).map((e) => e.code).join(" ")).toContain("reserved");
  });
  it("the result builds", async () => {
    const out = await build(theme, { prefix: "df", adapters: [] } as never, { json: true } as never);
    expect(out.messages.filter((m: { level: string }) => m.level === "error")).toEqual([]);
  });
  it("a theme with no reserved name is untouched", () => {
    const plain = { colors: { brand: "#0a5" }, breakpoints: { sm: 576 } };
    expect(migrate(plain).items.filter((i) => i.what.includes("media helpers"))).toEqual([]);
  });
});
