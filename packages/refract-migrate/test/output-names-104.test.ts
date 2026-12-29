// Step 102: a 0.1 breakpoint or axis named like an output-reserved word is renamed, with a report line, and the result builds.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { checkAxes, draftAxes, migrate } from "../src/index.ts";
import { renameReservedComponents } from "../src/output-names.ts";
import { RESERVED as AXIS_RESERVED } from "../src/axes.ts";

type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const errors = async (raw: object): Promise<unknown[]> => (await build(raw, { prefix: "df", adapters: [] } as never, { json: true } as never)).messages.filter((m: { level: string }) => m.level === "error");

describe("104. components and parts named like an SCSS or styled-components name", () => {
  const old = {
    colors: { brand: "#0a5" },
    components: {
      recipes: {
        mode: { root: { css: { color: "red", display: "block", padding: "1px" } } },
        "global-style": { root: { css: { color: "blue", display: "block" } } },
        media: { root: { css: { color: "red", display: "block" } }, up: { css: { color: "blue", fontSize: "2rem", lineHeight: "2", fontWeight: "700" } } },
        card: { root: { css: { display: "block" } }, title: { css: { color: "red" } } },
        hero: { root: { css: { display: "block" } }, title: { css: { color: "red" }, state: "hover", within: "mode" } },
      },
    },
  };
  const r = migrate(JSON.parse(JSON.stringify(old)));
  const theme = r.raw as Dict;
  it("renames a reserved component <name>-ui and a reserved part <name>-part one report line each", () => {
    expect(Object.keys(theme["components"]).sort()).toEqual(["card", "global-style-ui", "hero", "media", "mode-ui"]);
    expect(Object.keys(theme["components"].media.parts).sort()).toEqual(["root", "up-part"]);
    const lines = r.items.filter((i) => i.what.includes("is renamed")).map((i) => i.path).sort();
    expect(lines).toEqual(["components.global-style-ui", "components.media.parts.up-part", "components.mode-ui"]);
  });
  it("the result builds", async () => {
    expect(await errors(theme)).toEqual([]);
  });
  it("without the rename the same theme would not build (the rule is core's)", async () => {
    expect(await errors({ format: 2, components: { mode: { css: { color: "red" } } } })).not.toEqual([]);
  });
  it("a within read that names a renamed component follows", () => {
    const text = JSON.stringify(theme["components"].hero);
    expect(text).not.toContain('"mode"');
  });
  it("a theme with no reserved name is untouched", () => {
    expect(migrate({ colors: { brand: "#0a5" } }).items.filter((i) => i.what.includes("is renamed"))).toEqual([]);
  });
});

describe("102 and 104. an axis named like a reserved word", () => {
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

describe("104. an axis named forwardedAs or css", () => {
  it("is reserved for a given axis map, and a drafted one is named with -variant", () => {
    expect(AXIS_RESERVED).toEqual(expect.arrayContaining(["forwardedAs", "css"]));
    const t = { colors: { brand: "#0a5" }, components: { recipes: { hero: { root: { css: { display: "flex", gap: "4px" } }, "root-css-on": { css: { gap: "0" } } } } } };
    const d = draftAxes(t);
    expect(d.map["hero"]!.modifiers).toEqual({ "root-css-on": { part: "root", axis: "css-variant", value: "on" } });
  });
});

describe("104. references follow a renamed component and part", () => {
  it("part:, $part and instance: strings, and a string left elsewhere is listed", () => {
    const t: Dict = {
      format: 2,
      note: "mode",
      components: {
        mode: { parts: { root: { css: { color: "red" } } } },
        media: { parts: { root: {}, up: { when: [{ if: { within: { part: "mode.root", state: "hover" } }, css: {} }] } }, axes: { size: { values: ["a"], part: "up" } } },
        rail: { parts: { item: { instance: "mode" } } },
      },
    };
    const items: import("../src/types.ts").ReportItem[] = [];
    renameReservedComponents(t, (i) => items.push(i));
    const c = t["components"] as Dict;
    expect(Object.keys(c)).toEqual(["mode-ui", "media", "rail"]);
    expect(JSON.stringify(c)).toContain('"part":"mode-ui.root"');
    expect(c["rail"].parts.item.instance).toBe("mode-ui");
    expect(c["media"].axes.size.part).toBe("up-part");
    expect(Object.keys(c["media"].parts)).toEqual(["root", "up-part"]);
    expect(items[0]!.entries).toEqual(["note"]);
  });
});
