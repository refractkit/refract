// Step 104 and its review fixes: a 0.1 component, part or axis named like a name the SCSS or styled-components output spells is renamed, with a report line, every reference follows, and the result builds.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { checkAxes, draftAxes, migrate, runMigrate } from "../src/index.ts";
import { renameReservedComponents } from "../src/output-names.ts";
import { isReservedAxis, RESERVED as AXIS_RESERVED } from "../src/axes.ts";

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
  it("a within read that names a renamed component or part follows (a 0.1 `within: components:<name>.<part>` survives the passes as a 0.2 within)", () => {
    const o = JSON.parse(JSON.stringify(old));
    o.components.recipes.hero.title.states = [{ state: "hover", within: "components:mode.root", css: { color: "blue" } }, { within: "components:media.up", css: { color: "green" } }];
    const t = migrate(o).raw as Dict;
    const text = JSON.stringify(t["components"].hero);
    expect(text).toContain('"part":"mode-ui.root"');
    expect(text).toContain('"part":"media.up-part"');
    expect(text).not.toContain('"mode.root"');
    expect(text).not.toContain('"media.up"');
  });
  it("a theme with no reserved name is untouched", () => {
    expect(migrate({ colors: { brand: "#0a5" } }).items.filter((i) => i.what.includes("is renamed"))).toEqual([]);
  });
});

describe("104b. the names the passes recorded follow the rename (the rename runs after them: the part names are theirs to make)", () => {
  const old = {
    colors: { brand: "#0a5" },
    components: {
      recipes: {
        mode: { root: { css: { display: "block" } }, "root-size-lg": { css: { gap: "4px" } } },
        media: { root: { css: { display: "block" } }, up: { css: { color: "red", display: "flex" } }, "up-tone-warn": { css: { color: "gold" } } },
      },
    },
  };
  const r = migrate(JSON.parse(JSON.stringify(old)));
  it("axisClasses carry the 0.2 component and part, and the 0.1 names the classes spell", () => {
    expect(r.axisClasses.map((g) => [g.component, g.was?.component ?? null, g.recipe, g.axis, g.part])).toEqual([
      ["mode-ui", "mode", "root-size-lg", "size", "root"],
      ["media", null, "up-tone-warn", "tone", "up-part"],
    ]);
  });
  it("winners name the 0.2 component and its parts", () => {
    const plans = r.winners.map((w) => [w.component, w.parts, w.rules.map((x) => x.part)] as const);
    expect(plans.some(([c]) => c === "mode")).toBe(false);
    expect(plans.find(([c]) => c === "mode-ui")).toBeDefined();
    const media = plans.find(([c]) => c === "media")!;
    expect(media[1]).toContain("up-part");
    expect(media[1]).not.toContain("up");
    expect(media[2]).not.toContain("up");
  });
  it("report item paths name the 0.2 component and part (no item path keeps an old name)", () => {
    const paths = r.items.map((i) => i.path);
    expect(paths.some((x) => /^components\.mode(\.|$)/.test(x))).toBe(false);
    expect(paths.some((x) => /^components\.media\.parts\.up(\.|$)/.test(x))).toBe(false);
    expect(paths).toContain("components.mode-ui");
  });
  it("the 0.1 line of an item under a renamed component is still found (sourceOf follows the new path)", () => {
    expect(r.sourceOf("components.mode-ui.axes.size")).toBe(r.sourceOf("components.mode.axes.size"));
    expect(r.sourceOf("components.mode-ui")).toMatch(/^components\./);
  });
  const made: string[] = [];
  afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));
  it("a call site's attribute spells the 0.2 component (the scan finds the 0.1 class by its 0.1 name)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "refract-104b-"));
    made.push(dir);
    writeFileSync(join(dir, "theme.json"), JSON.stringify(old));
    mkdirSync(join(dir, "app"));
    writeFileSync(join(dir, "app/p.tsx"), 'export const a = "dt-components-mode-root-size-lg dt-components-media-up-tone-warn";\n');
    let out = "";
    const code = await runMigrate(["theme.json", "--out", "out/theme.json", "--scan", "app/*.tsx", "--json"], { cwd: dir, stdout: { write: (t) => (out += t) }, stderr: { write: () => undefined } });
    expect(code, out).toBe(0);
    const classes = (JSON.parse(readFileSync(join(dir, "out/migrate-classes.json"), "utf8")) as { classes: Record<string, string | null> }).classes;
    expect(classes["dt-components-mode-root-size-lg"]).toMatch(/^data-[a-z]+-mode-ui-size$/);
    expect(classes["dt-components-media-up-tone-warn"]).toMatch(/^data-[a-z]+-media-tone$/);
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
    // compared in kebab form, as core does
    expect(isReservedAxis("forwarded-as")).toBe(true);
    expect(isReservedAxis("CSS")).toBe(true);
    expect(isReservedAxis("class-name")).toBe(true);
    expect(isReservedAxis("cssClass")).toBe(false);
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
  it("a bare part name under a part key, and a <component>.<part> string, outside components are listed too", () => {
    const t: Dict = {
      format: 2,
      components: { media: { parts: { root: {}, up: {} } } },
      elsewhere: { part: "up", other: "media.up", fine: "left" },
    };
    const items: import("../src/types.ts").ReportItem[] = [];
    renameReservedComponents(t, (i) => items.push(i));
    expect(items.find((i) => i.what.includes('the part "up"'))!.entries).toEqual(["elsewhere.part", "elsewhere.other"]);
  });
});
