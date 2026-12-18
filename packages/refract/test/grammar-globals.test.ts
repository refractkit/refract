// M1.T1.S7 (part 2): globals, breakpoints, containers, structure settings, presets (A0002.13, A0012).
import { Ajv2020 } from "ajv/dist/2020.js";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { RawTheme, RawThemeJson } from "../src/subsystems/index";
import { checkShape, emitJsonSchema, emitTs } from "../src/core/schema/index";

const theme = (o: object) => ({ format: 2, ...o });
const ts = (d: unknown) => checkShape(RawTheme, d);
const json = (d: unknown) => checkShape(RawThemeJson, d);
const at = (ms: ReturnType<typeof ts>) => ms.map((m) => `${m.code} ${m.path}`);
const ref = (p: string) => ({ ref: p });

const JSON_GOLDENS = ["json/theme.json", "json/brand-blue.json", "extras/json/extras.json", "harmony/json/harmony.json", "harmony/json/clash.json", "structures/json/structures.json"];
const TS_GOLDENS = ["theme/theme.ts", "theme/brand-blue.ts", "extras/theme/extras.ts", "harmony/theme/harmony.ts", "harmony/theme/clash.ts", "structures/theme/structures.ts"];
const readJson = (f: string): unknown => JSON.parse(readFileSync(golden(...f.split("/")), "utf8"));

const validateTs = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawTheme));
const validateJson = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawThemeJson));
/** The runtime check and Ajv over the emitted schema agree on a theme (the check is the authority for what the schema cannot say). */
const agree = (d: unknown, source: "ts" | "json" = "ts") => {
  const run = source === "ts" ? ts : json;
  const validate = source === "ts" ? validateTs : validateJson;
  expect({ d, ajv: validate(d) }).toEqual({ d, ajv: !run(d).some((m) => m.level === "error") });
};


const msgs = (ms: ReturnType<typeof ts>) => ms.map((m) => `${m.problem} | ${m.fix}`).join("\n");
const g = (o: object) => theme({ globals: o });
const lay = (o: object) => theme({ layout: o });
const link = { name: "link", axes: { kind: ["default", "subtle"] }, when: [{ if: { axis: { kind: "subtle" } }, css: { color: "red" } }] };

describe("1. goldens", () => {
  it("every JSON golden passes the JSON grammar and every TS golden the TS grammar, and Ajv agrees", async () => {
    for (const f of JSON_GOLDENS) {
      expect({ f, m: json(readJson(f)) }).toEqual({ f, m: [] });
      expect({ f, ok: validateJson(readJson(f)) }).toEqual({ f, ok: true });
    }
    for (const f of TS_GOLDENS) {
      const mod = (await import(pathToFileURL(golden(...f.split("/"))).href)) as { default: unknown };
      expect({ f, m: ts(mod.default) }).toEqual({ f, m: [] });
      expect({ f, ok: validateTs(mod.default) }).toEqual({ f, ok: true });
    }
  });
  it("the emitted types name the new forms", () => {
    const d = emitTs([RawTheme, RawTheme.partial()]);
    for (const n of ["Globals", "GlobalElement", "WhenEntryGlobalElement", "Breakpoints", "Containers", "Stack", "Grid", "LayoutContainer", "ContainerEntry", "Columns", "Preset"])
      expect(d).toMatch(new RegExp(`export type ${n} = `));
  });
});

describe("2. globals", () => {
  it("an element with name and axes, its axis when, and its pseudo block pass", () => {
    const t = g({ elements: { a: { ...link, pseudo: { "after": { css: { content: "x" }, when: [{ if: { axis: { kind: "subtle" } }, css: { color: "red" } }] } } } } });
    expect(ts(t)).toEqual([]);
    agree(t);
  });
  it("the same when without name and axes is condition.place; so is an axis in an element's pseudo block", () => {
    const t = g({ elements: { a: { when: link.when } } });
    expect(at(ts(t))).toEqual(["condition.place globals.elements.a.when[0].if.axis"]);
    agree(t);
    const p = g({ elements: { a: { pseudo: { "after": { when: link.when } } } } });
    expect(at(ts(p)).map((x) => x.split(" ")[0])).toEqual(["condition.place"]);
  });
  it("axes without name is an error naming name", () => {
    const t = g({ elements: { a: { axes: link.axes } } });
    expect(msgs(ts(t))).toMatch(/name/);
    agree(t);
  });
  it("within is the no-part error, at the top and nested and in a pseudo block; has and other conditions pass", () => {
    for (const w of [
      { when: [{ if: { within: { part: "root", state: "hover" } }, css: { color: "red" } }] },
      { when: [{ if: { state: "hover" }, when: [{ if: { within: { part: "root" } }, css: { color: "red" } }] }] },
      { pseudo: { "after": { when: [{ if: { within: { part: "root" } }, css: { color: "red" } }] } } },
    ]) {
      const t = g({ elements: { a: w } });
      const ms = ts(t);
      expect(ms.map((m) => m.code)).toEqual(["condition.place"]);
      expect(msgs(ms)).toMatch(/has no part/);
      agree(t);
    }
    const ok = g({ elements: { a: { when: [{ if: { has: { state: "checked" }, mode: { theme: "dark" }, at: "md", env: "print", aria: { current: "page" }, data: { x: "y" }, container: { card: "md" }, state: "hover" }, css: { color: "red" } }] } } });
    expect(ts(ok)).toEqual([]);
  });
  it("vars and sets on an element are unknown keys; reset: tailwind lists the names", () => {
    for (const k of ["vars", "sets"]) {
      const t = g({ elements: { a: { [k]: {} } } });
      expect(at(ts(t))).toEqual([`shape.unknown-key globals.elements.a.${k}`]);
      agree(t);
    }
    const r = g({ reset: "tailwind" });
    const m = msgs(ts(r));
    for (const n of ["reset", "normalize", "preflight", "true", "false"]) expect(m).toContain(n);
    agree(r);
    for (const ok of [true, false, "reset", "normalize", "preflight"]) expect(ts(g({ reset: ok }))).toEqual([]);
  });
  it("themeSurface needs both; reducedMotion takes true, scoped, false; an empty selector fails; the JSON alias reads", () => {
    expect(ts(g({ themeSurface: { color: ref("colors.text"), background: ref("colors.surface") } }))).toEqual([]);
    expect(ts(g({ themeSurface: { color: ref("colors.text") } })).length).toBe(1);
    for (const ok of [true, false, "scoped"]) expect(ts(g({ reducedMotion: ok }))).toEqual([]);
    expect(ts(g({ reducedMotion: "always" })).length).toBe(1);
    expect(ts(g({ elements: { "": { css: {} } } })).length).toBe(1);
    expect(json(g({ themeSurface: { color: "{colors.text}", background: "{colors.surface}" } }))).toEqual([]);
    expect(ts(g({ themeSurface: { color: "{colors.text}", background: "red" } })).map((m) => m.code)).toEqual(["ref.alias-in-ts"]);
  });
});

describe("3. context", () => {
  it("breakpoints: a length string and a number pass; negative and empty fail", () => {
    for (const ok of [{ md: "48em" }, { md: 768 }, { xs: 0, md: "30rem" }]) {
      expect(ts(theme({ breakpoints: ok }))).toEqual([]);
      agree(theme({ breakpoints: ok }));
    }
    for (const bad of [{ md: -1 }, {}, { md: "wide" }]) {
      expect(ts(theme({ breakpoints: bad })).length).toBeGreaterThan(0);
      agree(theme({ breakpoints: bad }));
    }
  });
  it("containers: sizes in px or rem pass, em fails with its reason, a type outside the two fails", () => {
    const ok = theme({ containers: { $sizes: { md: 448 }, card: { type: "size", sizes: { md: "30rem", sm: 280 } }, other: {} } });
    expect(ts(ok)).toEqual([]);
    agree(ok);
    const em = theme({ containers: { card: { sizes: { md: "30em" } } } });
    expect(msgs(ts(em))).toMatch(/em/);
    expect(msgs(ts(em))).toMatch(/font size/);
    agree(em);
    const em2 = theme({ containers: { $sizes: { md: "30em" } } });
    expect(ts(em2).length).toBe(1);
    const type = theme({ containers: { card: { type: "block-size" } } });
    expect(msgs(ts(type))).toMatch(/inline-size/);
    agree(type);
  });
});

describe("4. structures and presets", () => {
  it("a well-formed layout passes in TS and JSON", () => {
    const t = lay({
      columns: { size: 12, gap: ref("layout.gutters.md") },
      stacks: { row: { direction: "row", gap: ref("layout.spacing.sm"), align: "center", wrap: "wrap", inline: true, when: [{ if: { at: "md" }, direction: "column" }] } },
      grids: { cards: { templateColumns: "repeat(3, 1fr)", gap: ref("layout.gutters.md"), when: [{ if: { at: "md" }, templateColumns: "1fr" }] } },
      container: { base: "fixed", inset: ref("layout.gutters.md"), maxWidth: "none", narrow: { base: "fluid", maxWidth: "40rem" }, when: [{ if: { at: "md" }, inset: ref("layout.gutters.lg") }] },
    });
    expect(ts(t)).toEqual([]);
    agree(t);
    for (const c of [{ columns: 12 }, { columns: { size: 12, gap: { x: ref("layout.gutters.sm"), y: ref("layout.gutters.md") } } }]) {
      expect(ts(lay(c))).toEqual([]);
      agree(lay(c));
    }
    const j = lay({ stacks: { row: { gap: "{layout.spacing.sm}" } } });
    expect(json(j)).toEqual([]);
    agree(j, "json");
  });
  it("a bare name names ref(); base outside fixed|fluid lists both; a stack when with mode is condition.place", () => {
    const bare = lay({ stacks: { row: { gap: "sm" } } });
    expect(msgs(ts(bare))).toMatch(/ref\(/);
    expect(at(ts(bare))).toHaveLength(1);
    agree(bare);
    expect(msgs(ts(lay({ columns: { size: 12, gap: "md" } })))).toMatch(/ref\(/);
    // An alias string in a setting: TS names ref(), JSON reads it as a reference; "1rem" and "0" stay lengths.
    const alias = lay({ stacks: { row: { gap: "{layout.gutters.md}" } } });
    expect(at(ts(alias))).toEqual(["ref.alias-in-ts layout.stacks.row.gap"]);
    expect(json(alias)).toEqual([]);
    agree(alias);
    agree(alias, "json");
    expect(ts(lay({ stacks: { row: { gap: "1rem" } }, container: { base: "fluid", inset: "0" } }))).toEqual([]);
    const base = lay({ container: { base: "auto" } });
    const m = msgs(ts(base));
    expect(m).toMatch(/fixed/);
    expect(m).toMatch(/fluid/);
    agree(base);
    const mode = lay({ stacks: { row: { when: [{ if: { mode: { theme: "dark" } }, direction: "row" }] } } });
    expect(ts(mode).map((x) => x.code)).toEqual(["condition.place"]);
    agree(mode);
    expect(ts(lay({ stacks: { row: { direction: "diagonal" } } })).length).toBe(1);
    // Q697 (step 110b): the container's base is required
    expect(ts(lay({ container: { base: "fluid", inset: ref("layout.gutters.md") } }))).toEqual([]);
    expect(ts(lay({ container: { inset: ref("layout.gutters.md") } })).map((x) => x.code)).toEqual(["shape.missing-key"]);
  });
  it("presets: JSON takes a package name, TS a Preset object", () => {
    const j = theme({ presets: { radix: "@refractkit/preset-radix" } });
    expect(json(j)).toEqual([]);
    agree(j, "json");
    expect(json(theme({ presets: { radix: { name: "radix" } } })).length).toBeGreaterThan(0);
    const preset = { name: "radix", version: "1.0.0", library: { "@radix-ui/react-dialog": "^1.1.0" }, states: { open: { members: [{ data: { state: "open" } }] } }, attributes: { "data-state": ["open", "closed"] } };
    const t = theme({ presets: { radix: preset, "react-aria": { ...preset, name: "react-aria" } } });
    expect(ts(t)).toEqual([]);
    agree(t);
    const { version: _v, ...noVersion } = preset;
    const bad = theme({ presets: { radix: noVersion } });
    expect(msgs(ts(bad))).toMatch(/version/);
    agree(bad);
    expect(ts(theme({ presets: { radix: "@refractkit/preset-radix" } })).length).toBeGreaterThan(0);
  });
  it("a child theme may remove a preset and a structure when entry", () => {
    const rm = checkShape(RawTheme.partial(), { format: 2, presets: { radix: null }, layout: { stacks: { row: { when: [{ if: { at: "md" }, remove: true }] } } } });
    expect(rm).toEqual([]);
  });
});
