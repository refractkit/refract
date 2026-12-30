import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { MARKS } from "../src/core/grammar/marks";
import { CODES } from "../src/core/messages/codes";
import { buildMerged, checkMerged, mergeTheme, resolveExtends } from "../src/core/model/merge";
import { factsOf, referencesOf, resolves } from "../src/core/model/refs";
import { checkShape } from "../src/core/schema/index";
import type { ExtendsTarget } from "../src/core/model/merge";
import { atomic, choice, num, obj, opt, rec, str } from "../src/core/schema/index";
import { RawTheme, RawThemeJson } from "../src/subsystems/index";

// The reference examples import their helpers from the package's published name: here that is this package's source.
vi.mock("@refractkit/core", async () => await import("../src/index"));

const grammar = RawTheme;
const merge = (parent: object, child: object) => mergeTheme(parent, child, { grammar });
const theme = (o: object) => ({ format: 2, ...o });
const errors = (r: { messages: { level: string }[] }) => r.messages.filter((m) => m.level === "error");
const codes = (r: { messages: { code: string }[] }) => r.messages.map((m) => m.code);

// ---- 88a: the merge

describe("merge: maps, values, shorthand", () => {
  it("maps merge by path: a changed token and a new one beside it, the rest kept", () => {
    const r = merge(theme({ colors: { ink: "#111111", white: "#ffffff" } }), theme({ colors: { ink: "#222222", sky: "#0ea5e9" } }));
    expect(r.theme["colors"]).toEqual({ ink: "#222222", white: "#ffffff", sky: "#0ea5e9" });
    expect(errors(r)).toEqual([]);
  });
  it("a value is atomic: a derivation replaces the parent's whole, a modifier is not merged field by field", () => {
    const parent = theme({ colors: { ink: "#111111", white: "#ffffff", veil: { ref: "colors.ink", modifiers: [{ alpha: 0.1 }] } } });
    const r = merge(parent, theme({ colors: { veil: { ref: "colors.white", modifiers: [{ alpha: 0.2 }] } } }));
    expect((r.theme["colors"] as Record<string, unknown>)["veil"]).toEqual({ ref: "colors.white", modifiers: [{ alpha: 0.2 }] });
  });
  it("a structured value is atomic: a shadow's layers are replaced whole, not appended", () => {
    const layer = (y: number) => ({ offsetY: y, blur: 4, color: "#000000" });
    const parent = theme({ effects: { shadow: { md: [layer(2), layer(4)] } } });
    const r = merge(parent, theme({ effects: { shadow: { md: [layer(6)] } } }));
    expect((r.theme["effects"] as { shadow: { md: unknown[] } }).shadow.md).toEqual([layer(6)]);
  });
  it("a shorthand sets base only: the parent's children stay", () => {
    const parent = theme({ colors: { danger: { base: "#dc2626", hover: "#b91c1c" } } });
    const r = merge(parent, theme({ colors: { danger: "#be123c" } }));
    expect((r.theme["colors"] as Record<string, unknown>)["danger"]).toEqual({ base: "#be123c", hover: "#b91c1c" });
  });
  it("a bare colour over a seed in `ladder` is the new seed, and the ladder's other keys stay", () => {
    const parent = theme({ colors: { brand: { ladder: "#6d28d9" } } });
    const r = merge(parent, theme({ colors: { brand: "#166534" } }));
    expect((r.theme["colors"] as Record<string, unknown>)["brand"]).toEqual({ base: "#166534", ladder: { anchor: 700, anchorFrom: "#6d28d9" } }); // the parent's seed is kept for the generator (step 93b, Q601)
    const withCurve = merge(theme({ colors: { brand: { base: "#6d28d9", ladder: { curve: "linear" } } } }), theme({ colors: { brand: { ladder: "#166534" } } }));
    expect((withCurve.theme["colors"] as Record<string, unknown>)["brand"]).toEqual({ base: "#166534", ladder: { curve: "linear", anchorFrom: "#6d28d9" } });
  });
  it("Q851: a re-seeded light/dark pair keeps the parent's anchor as a plain seed does (its first side)", () => {
    const parent = theme({ colors: { brand: { base: ["#6d28d9", "#a78bfa"], ladder: true } } });
    const r = merge(parent, theme({ colors: { brand: { base: ["#166534", "#4ade80"] } } }));
    const brand = (r.theme["colors"] as Record<string, Record<string, unknown>>)["brand"]!;
    expect(brand["base"]).toEqual(["#166534", "#4ade80"]);
    expect(brand["ladder"]).toMatchObject({ anchorFrom: "#6d28d9" });
    const plain = merge(theme({ colors: { brand: { base: "#6d28d9", ladder: true } } }), theme({ colors: { brand: { base: "#166534" } } }));
    expect((plain.theme["colors"] as Record<string, Record<string, unknown>>)["brand"]!["ladder"]).toEqual((brand["ladder"] as object));
  });
  it("a shorthand over a light/dark pair sets the light value and keeps the dark one", () => {
    const r = merge(theme({ colors: { surface: ["#ffffff", "#0e1117"] } }), theme({ colors: { surface: "#f8fafc" } }));
    expect((r.theme["colors"] as Record<string, unknown>)["surface"]).toEqual(["#f8fafc", "#0e1117"]);
  });
  it("a token form over a bare parent value keeps the parent's value as its base", () => {
    const r = merge(theme({ colors: { ink: "#111111" } }), theme({ colors: { ink: { hover: "#222222" } } }));
    expect((r.theme["colors"] as Record<string, unknown>)["ink"]).toEqual({ base: "#111111", hover: "#222222" });
  });
  it("the merged theme has format 2 and no extends, even when neither side wrote format", () => {
    const r = merge({ colors: { ink: "#111111" } }, { extends: {}, colors: { ink: "#222222" } });
    expect(r.theme["format"]).toBe(2);
    expect("extends" in r.theme).toBe(false);
  });
});

describe("merge: when entries match by canonical condition", () => {
  const parent = theme({
    components: {
      link: {
        css: { color: "red", textDecoration: "none" },
        when: [
          { if: { state: "hover", aria: { current: "page" } }, css: { fontWeight: 600, color: "blue" } },
          { if: { at: "md" }, css: { paddingInline: 8, fontSize: 18 } },
          { if: { env: "print" }, css: { color: "black" } },
        ],
      },
    },
  });
  const whens = (r: { theme: Record<string, unknown> }) => ((r.theme["components"] as { link: { when: { if: unknown; css: Record<string, unknown> }[] } }).link.when);

  it("overriding hover changes only the hover entry's properties", () => {
    const r = merge(parent, theme({ components: { link: { when: [{ if: { state: "hover", aria: { current: "page" } }, css: { textDecoration: "underline" } }] } } }));
    expect(whens(r)).toHaveLength(3);
    expect(whens(r)[0]!.css).toEqual({ fontWeight: 600, color: "blue", textDecoration: "underline" });
    expect(whens(r)[1]!.css).toEqual({ paddingInline: 8, fontSize: 18 });
  });
  it("an entry written in another key order still matches", () => {
    const r = merge(parent, theme({ components: { link: { when: [{ if: { aria: { current: "page" }, state: "hover" }, css: { fontWeight: 700 } }] } } }));
    expect(whens(r)).toHaveLength(3);
    expect(whens(r)[0]!.css["fontWeight"]).toBe(700);
  });
  it("an at entry changes one declaration and keeps the other", () => {
    const r = merge(parent, theme({ components: { link: { when: [{ if: { at: "md" }, css: { fontSize: 20 } }] } } }));
    expect(whens(r)[1]!.css).toEqual({ paddingInline: 8, fontSize: 20 });
  });
  it("a new condition appends", () => {
    const r = merge(parent, theme({ components: { link: { when: [{ if: { state: "focusVisible" }, css: { outlineOffset: 2 } }] } } }));
    expect(whens(r)).toHaveLength(4);
    expect(whens(r)[3]!.if).toEqual({ state: "focusVisible" });
  });
  it("{ if, remove: true } drops that entry and no other", () => {
    const r = merge(parent, theme({ components: { link: { when: [{ if: { env: "print" }, remove: true }] } } }));
    expect(whens(r).map((w) => w.if)).toEqual([{ state: "hover", aria: { current: "page" } }, { at: "md" }]);
    expect(codes(r)).toEqual([]);
  });
  it("remove: true on an entry the parent lacks warns", () => {
    const r = merge(parent, theme({ components: { link: { when: [{ if: { env: "forced-colors" }, remove: true }] } } }));
    expect(r.messages.map((m) => [m.code, m.level])).toEqual([["merge.remove-missing", "warning"]]);
    expect(whens(r)).toHaveLength(3);
  });
  it("a token's when entry is a value: it is replaced whole, not merged", () => {
    const p = theme({ layout: { gutters: { base: 16, when: [{ if: { at: "md" }, value: 24 }] } } });
    const r = merge(p, theme({ layout: { gutters: { when: [{ if: { at: "md" }, value: 20 }] } } }));
    expect((r.theme["layout"] as { gutters: Record<string, unknown> }).gutters).toEqual({ base: 16, when: [{ if: { at: "md" }, value: 20 }] });
  });
  it("state members match by their one key: new ones join, remove: true takes one out", () => {
    const p = theme({ states: { busy: [{ aria: "busy" }, { data: "loading" }] } });
    const r = merge(p, theme({ states: { busy: [{ data: "working" }, { data: "loading", remove: true }] } }));
    expect((r.theme["states"] as Record<string, unknown>)["busy"]).toEqual([{ aria: "busy" }, { data: "working" }]);
  });
  it("a declaration set to null drops that one declaration", () => {
    const r = merge(parent, theme({ components: { link: { css: { textDecoration: null } } } }));
    expect((r.theme["components"] as { link: { css: unknown } }).link.css).toEqual({ color: "red" });
  });
});

describe("merge: generators, lists without identity, null", () => {
  it("a scale merges per key: the ratio changes, the steps and the anchor stay", () => {
    const scale = { curve: "modular", ratio: 1.25, steps: ["sm", "md", "lg"], anchor: "md" };
    const r = merge(theme({ typography: { fontSize: { base: 16, scale } } }), theme({ typography: { fontSize: { scale: { ratio: 1.333 } } } }));
    expect((r.theme["typography"] as { fontSize: { base: number; scale: unknown } }).fontSize).toEqual({ base: 16, scale: { ...scale, ratio: 1.333 } });
  });
  it("a scale's steps list is replaced whole", () => {
    const scale = { curve: "modular", ratio: 1.25, steps: ["sm", "md", "lg"], anchor: "md" };
    const r = merge(theme({ typography: { fontSize: { base: 16, scale } } }), theme({ typography: { fontSize: { scale: { steps: ["sm", "md", "lg", "xl"] } } } }));
    expect((r.theme["typography"] as { fontSize: { scale: { steps: string[] } } }).fontSize.scale.steps).toEqual(["sm", "md", "lg", "xl"]);
  });
  it("a ladder merges per key (a pin is added beside the parent's curve)", () => {
    const p = theme({ colors: { brand: { base: "#6d28d9", ladder: { curve: "table", at: { 50: "#f5f3ff" } } } } });
    const r = merge(p, theme({ colors: { brand: { ladder: { at: { 950: "#1e1b4b" } } } } }));
    expect((r.theme["colors"] as { brand: { ladder: unknown } }).brand.ladder).toEqual({ curve: "table", at: { 50: "#f5f3ff", 950: "#1e1b4b" } });
  });
  it("a mode-first entry merges by path: the child re-values one cell and keeps the others", () => {
    const p = theme({ colors: { surface: { base: "#ffffff", modes: { theme: { dark: "#0e1117", dim: "#1c2230" } } } } });
    const r = merge(p, theme({ colors: { surface: { modes: { theme: { dark: "#000000" } } } } }));
    expect((r.theme["colors"] as { surface: unknown }).surface).toEqual({ base: "#ffffff", modes: { theme: { dark: "#000000", dim: "#1c2230" } } });
  });
  it("null removes a token; null on a key the parent lacks warns and writes nothing", () => {
    const r = merge(theme({ colors: { ink: "#111111", promo: "#f59e0b" } }), theme({ colors: { promo: null, legacy: null } }));
    expect(r.theme["colors"]).toEqual({ ink: "#111111" });
    expect(r.messages.map((m) => [m.code, m.level, m.path])).toEqual([["merge.null-missing", "warning", "colors.legacy"]]);
  });
  it("a null inside a node the parent lacks warns too", () => {
    const r = merge(theme({ colors: { ink: "#111111" } }), theme({ colors: { sky: { base: "#0ea5e9", hover: null } } }));
    expect(r.theme["colors"]).toEqual({ ink: "#111111", sky: { base: "#0ea5e9" } });
    expect(codes(r)).toEqual(["merge.null-missing", "merge.additions"]); // the new `sky` is an unmarked addition (step 93)
  });
  it("breakpoints merge by name and null removes one", () => {
    const r = merge(theme({ breakpoints: { sm: 640, md: 768, lg: 1024 } }), theme({ breakpoints: { sm: null, md: 800, xl: 1280 } }));
    expect(r.theme["breakpoints"]).toEqual({ md: 800, lg: 1024, xl: 1280 });
  });
  it("the markers pass through: stripped from the merged theme, listed for S11, never an error", () => {
    const r = merge(theme({ colors: { ink: "#111111" }, components: { tag: { css: { color: "red" } } } }), theme({ colors: { sky: { base: "#0ea5e9", $new: true } }, components: { tag: { $replace: true, css: { color: "blue" } } } }));
    expect(r.markers).toEqual([{ path: "colors.sky", mark: "$new", added: ["colors.sky.base"] }, { path: "components.tag", mark: "$replace" }]);
    expect(r.messages).toEqual([]); // `$replace` acts (step 93): no pending note
    expect(JSON.stringify(r.theme)).not.toMatch(/\$new|\$replace/);
    expect(MARKS).toEqual(["$new", "$replace"]);
    expect(errors(r)).toEqual([]);
  });
  it("the input themes are not changed", () => {
    const parent = theme({ colors: { ink: "#111111" } });
    const child = theme({ colors: { ink: "#222222", sky: "#0ea5e9" } });
    const before = JSON.stringify([parent, child]);
    merge(parent, child);
    expect(JSON.stringify([parent, child])).toBe(before);
  });
});

// ---- 88b: extends and the errors

describe("resolveExtends", () => {
  const root = { colors: { ink: "#111111", white: "#ffffff" } };
  const load = (files: Record<string, unknown>, seen: ExtendsTarget[] = []) => (t: ExtendsTarget) => {
    seen.push(t);
    const key = t.kind === "file" ? t.path : t.name;
    if (!(key in files)) throw new Error(`no such file: ${key}`);
    return files[key];
  };
  const resolve = (t: object, files: Record<string, unknown> = {}, o: { file?: string; seen?: ExtendsTarget[] } = {}) =>
    resolveExtends(t, { grammar, load: load(files, o.seen), ...(o.file !== undefined && { file: o.file }) });

  it("extends as the raw object", async () => {
    const r = await resolve({ extends: root, colors: { ink: "#222222" } });
    expect(r.theme["colors"]).toEqual({ ink: "#222222", white: "#ffffff" });
    expect(errors(r)).toEqual([]);
    expect(r.chain).toEqual(["(imported theme)", "(this theme)"]);
  });
  it("extends as a file path, resolved against the folder of the file that names it", async () => {
    const seen: ExtendsTarget[] = [];
    const r = await resolve({ extends: "../shared/base.json", colors: { ink: "#222222" } }, { "/app/shared/base.json": theme(root) }, { file: "/app/themes/main.json", seen });
    expect(seen).toEqual([{ kind: "file", path: "/app/shared/base.json", spec: "../shared/base.json" }]);
    expect(r.theme["colors"]).toEqual({ ink: "#222222", white: "#ffffff" });
    expect(errors(r)).toEqual([]);
  });
  it("extends as a package's raw theme goes through load by name", async () => {
    const seen: ExtendsTarget[] = [];
    const r = await resolve({ extends: "@acme/ds/raw", colors: { ink: "#222222" } }, { "@acme/ds/raw": root }, { seen });
    expect(seen).toEqual([{ kind: "package", name: "@acme/ds/raw" }]);
    expect(r.theme["colors"]).toEqual({ ink: "#222222", white: "#ffffff" });
  });
  it("a 3-deep chain merges root first, one layer at a time", async () => {
    const mid = { extends: "./root.json", colors: { ink: "#222222", sky: "#0ea5e9" } };
    const top = { extends: "./mid.json", colors: { ink: "#333333" } };
    const r = await resolve(top, { "/t/mid.json": mid, "/t/root.json": theme(root) }, { file: "/t/top.json" });
    expect(r.theme["colors"]).toEqual({ ink: "#333333", white: "#ffffff", sky: "#0ea5e9" });
    expect(r.chain).toEqual(["/t/root.json", "/t/mid.json", "/t/top.json"]);
    expect(errors(r)).toEqual([]);
  });
  it("a theme with no extends resolves to itself with format set", async () => {
    const r = await resolve({ colors: { ink: "#111111" } });
    expect(r.theme).toEqual({ format: 2, colors: { ink: "#111111" } });
  });
  it("a cycle is an error naming the chain", async () => {
    const r = await resolve({ extends: "./a.json" }, { "/t/a.json": { extends: "./b.json" }, "/t/b.json": { extends: "./a.json" } }, { file: "/t/top.json" });
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0]).toMatchObject({ code: "merge.extends-cycle", level: "error", path: "extends" });
    expect(r.messages[0]!.problem).toBe("extends loops: /t/top.json -> /t/a.json -> /t/b.json -> /t/a.json");
    expect(r.messages[0]!.fix).toMatch(/cannot extend itself/);
  });
  it("a theme that extends itself (an object cycle) is the same error", async () => {
    const self: Record<string, unknown> = { colors: { ink: "#111111" } };
    self["extends"] = self;
    const r = await resolve(self);
    expect(codes(r)).toEqual(["merge.extends-cycle"]);
  });
  it("a parent that cannot be read, or is not a raw theme, is an error with the fix", async () => {
    const missing = await resolve({ extends: "./nope.json" }, {}, { file: "/t/top.json" });
    expect(missing.messages[0]).toMatchObject({ code: "merge.extends-unresolved", level: "error" });
    expect(missing.messages[0]!.problem).toMatch(/no such file: \/t\/nope\.json/);
    const notObj = await resolve({ extends: "@acme/ds/raw" }, { "@acme/ds/raw": "hello" });
    expect(notObj.messages[0]!.problem).toMatch(/is not a raw theme/);
  });
});

describe("merge errors", () => {
  it("a changed format is an error with the fix", () => {
    const r = merge({ format: 2 }, { format: 3 });
    expect(r.messages).toEqual([{ code: "merge.format-changed", level: "error", path: "format", problem: 'the child\'s format 3 differs from its parent\'s 2', fix: "a child has its parent's format: write format: 2 or leave it out" }]);
  });
  it("a changed external is an error; the same external, or adding one when the parent has none, is fine", () => {
    const changed = merge(theme({ external: { prefix: "ds" } }), theme({ external: { prefix: "other" } }));
    expect(changed.messages).toMatchObject([{ code: "merge.external-changed", level: "error", path: "external" }]);
    expect(changed.messages[0]!.fix).toMatch(/keeps the parent's/);
    expect(errors(merge(theme({ external: { prefix: "ds" } }), theme({ external: { prefix: "ds" } })))).toEqual([]);
    const added = merge(theme({ colors: { ink: "#111111" } }), theme({ external: { prefix: "mat" } }));
    expect(errors(added)).toEqual([]);
    expect(added.theme["external"]).toEqual({ prefix: "mat" });
  });
  it("removing a token that a declaration reads is an error naming the reader and the fix", () => {
    const parent = theme({ colors: { neutral: { ladder: "#64748b" }, ink: "#111111" }, components: { button: { css: { borderColor: { ref: "colors.neutral.300" } } } } });
    const r = merge(parent, theme({ colors: { neutral: null } }));
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0]).toMatchObject({ code: "merge.removed-read", level: "error", path: "colors.neutral", sources: [{ path: "components.button.css.borderColor.ref" }] });
    expect(r.messages[0]!.problem).toBe("the token colors.neutral is removed, but components.button.css.borderColor.ref (reads colors.neutral.300) still reads it, so it would have nothing to print");
    expect(r.messages[0]!.fix).toBe("keep colors.neutral, or change or remove the reader in the child");
  });
  it("removing the token and the declaration together is fine; a token nothing reads goes quietly", () => {
    const parent = theme({ colors: { neutral: { ladder: "#64748b" }, promo: "#f59e0b" }, components: { button: { css: { borderColor: { ref: "colors.neutral.300" } } } } });
    expect(codes(merge(parent, theme({ colors: { neutral: null }, components: { button: { css: { borderColor: null } } } })))).toEqual([]);
    expect(codes(merge(parent, theme({ colors: { promo: null } })))).toEqual([]);
  });
  it("a reader inside a derivation's modifier counts (contrast candidates)", () => {
    const parent = theme({ colors: { white: "#ffffff", ink: "#111111", brand: "#6d28d9", on: { ref: "colors.brand", modifiers: [{ contrast: [{ ref: "colors.white" }, { ref: "colors.ink" }] }] } } });
    const r = merge(parent, theme({ colors: { white: null } }));
    expect(r.messages[0]).toMatchObject({ code: "merge.removed-read", path: "colors.white" });
    expect(r.messages[0]!.sources).toEqual([{ path: "colors.on.modifiers[0].contrast[0].ref" }]);
  });
  it("a removed breakpoint that an entry still reads is an error; one nothing reads is fine", () => {
    const parent = theme({ breakpoints: { sm: 640, md: 768 }, layout: { gutters: { base: 16, at: { md: 24 } } } });
    const bad = merge(parent, theme({ breakpoints: { md: null } }));
    expect(bad.messages[0]).toMatchObject({ code: "merge.removed-read", level: "error", path: "breakpoints.md", sources: [{ path: "layout.gutters.at.md" }] });
    expect(bad.messages[0]!.problem).toMatch(/^the breakpoint "md" is removed, but layout\.gutters\.at\.md \(at md\) still reads it/);
    expect(codes(merge(parent, theme({ breakpoints: { sm: null } })))).toEqual([]);
  });
  it("a removed container size read by an at key is an error", () => {
    const parent = theme({ containers: { $sizes: { sm: 280, md: 440 }, card: {} }, components: { card: { parts: { body: { at: { "@card/md": { css: { gap: 8 } } } } } } } });
    const r = merge(parent, theme({ containers: { $sizes: { md: null } } }));
    expect(r.messages[0]).toMatchObject({ code: "merge.removed-read", path: "containers.card" });
    expect(r.messages[0]!.problem).toMatch(/^the container size @card\/md is removed, but components\.card\.parts\.body\.at\["@card\/md"\] \(reads @card\/md\)/);
    expect(codes(merge(parent, theme({ containers: { $sizes: { sm: null } } })))).toEqual([]);
  });
  it("a removed mode value that a condition or a table reads is an error", () => {
    const parent = theme({ modes: { tone: ["neutral", "danger"] }, colors: { ink: { base: "#111111", modes: { tone: { danger: "#990000" } } } } });
    const r = merge(parent, theme({ modes: { tone: { values: ["neutral"] } } }));
    expect(r.messages[0]).toMatchObject({ code: "merge.removed-read", path: "modes.tone" });
    expect(r.messages[0]!.problem).toMatch(/^the mode value tone: danger is removed, but colors\.ink\.modes\.tone\.danger/);
  });
  it("a removed axis value drops the entries of that component that read it, each with a note (ADR 0002 d11)", () => {
    const parent = theme({
      components: {
        button: {
          css: { color: "red" },
          axes: { size: { $default: "md", sm: { css: { fontSize: "0.875rem" } }, md: {}, lg: { css: { fontSize: "1.25rem" } } }, block: [true] },
          when: [
            { if: { axis: { size: "sm" } }, css: { paddingInline: "4px" } },
            { if: { axis: { size: "sm" }, state: "hover" }, css: { opacity: 0.9 } },
            { if: { axis: { size: "lg" } }, css: { paddingInline: "12px" } },
            { if: { axis: { block: true } }, css: { display: "block" } },
            { if: { within: { part: "root", axis: { size: "sm" } } }, css: { gap: "2px" } },
          ],
        },
      },
    });
    const r = merge(parent, theme({ components: { button: { axes: { size: { sm: null }, block: null } } } }));
    expect(r.messages.map((m) => [m.code, m.level, m.path])).toEqual([
      ["merge.removed-condition", "note", "components.button.when[0]"],
      ["merge.removed-condition", "note", "components.button.when[1]"],
      ["merge.removed-condition", "note", "components.button.when[3]"],
      ["merge.removed-condition", "note", "components.button.when[4]"],
    ]);
    expect(r.messages[0]!.problem).toBe("this entry read the axis value size: sm, which the child removes, so it is dropped");
    expect(r.messages[0]!.fix).toBe("keep the axis value in the child, or write the entry again for another axis value");
    expect(r.messages[2]!.problem).toBe("this entry read the axis block, which the child removes, so it is dropped");
    const button = (r.theme["components"] as { button: Record<string, unknown> }).button;
    expect(button["when"]).toEqual([{ if: { axis: { size: "lg" } }, css: { paddingInline: "12px" } }]);
    expect(Object.keys(button["axes"] as object)).toEqual(["size"]);
    expect(checkMerged(parent, grammar).filter((m) => m.level === "error")).toEqual([]);
    expect(checkMerged(r.theme, grammar).filter((m) => m.level === "error")).toEqual([]);
  });

  it("a removed state alias drops the entries that read it, each with a note, and the theme stays valid", () => {
    const parent = theme({
      states: { busy: [{ aria: "busy" }], open: [{ data: { state: "open" } }] },
      components: { button: { css: { color: "red" }, states: { busy: { css: { cursor: "progress" } } }, when: [{ if: { state: "busy" }, css: { opacity: 0.5 } }, { if: { env: "print" }, css: { color: "black" } }] } },
    });
    const r = merge(parent, theme({ states: { busy: null } }));
    expect(r.messages.map((m) => [m.code, m.level, m.path])).toEqual([
      ["merge.removed-condition", "note", "components.button.states.busy"],
      ["merge.removed-condition", "note", "components.button.when[0]"],
    ]);
    expect(r.messages[0]!.problem).toBe('this state block read the state "busy", which the child removes, so it is dropped');
    const button = (r.theme["components"] as { button: Record<string, unknown> }).button;
    expect(button["states"]).toBeUndefined();
    expect(button["when"]).toEqual([{ if: { env: "print" }, css: { color: "black" } }]);
    expect(checkMerged(r.theme, grammar).filter((m) => m.level === "error")).toEqual([]);
  });
  it("every merge code is registered with its level", () => {
    for (const c of ["merge.format-changed", "merge.external-changed", "merge.extends-cycle", "merge.extends-unresolved", "merge.removed-read"] as const) expect(CODES[c].level).toBe("error");
    expect(CODES["merge.removed-condition"].level).toBe("note");
    expect(CODES["merge.null-missing"].level).toBe("warning");
    expect(CODES["merge.remove-missing"].level).toBe("warning");
  });
});

// ---- 88c: the full re-check and the examples

describe("the merged theme is shape-checked with the full grammar", () => {
  const partial = RawTheme.partial();
  it("a ladder rule a partial skips is caught after the merge (anchor under the linear curve)", () => {
    const parent = theme({ colors: { brand: { base: "#6d28d9", ladder: { curve: "linear" } } } });
    const child = theme({ colors: { brand: { ladder: { anchor: 500 } } } });
    expect(checkShape(partial, child)).toEqual([]);
    const r = merge(parent, child);
    expect(errors(r)).toEqual([]);
    const m = checkMerged(r.theme, grammar);
    expect(m.map((x) => [x.code, x.level, x.path])).toEqual([["shape.wrong-form", "error", "colors.brand.ladder.anchor"]]);
    expect(m[0]!.problem).toBe("the linear curve has no anchor (the seed stays the unnumbered token)");
  });
  it("a scale's curve conflict is caught after the merge (a ratio on the multiples curve)", () => {
    const parent = theme({ layout: { spacing: { base: 4, scale: { curve: "multiples", factors: { sm: 1 } } } } });
    const child = theme({ layout: { spacing: { scale: { ratio: 1.25 } } } });
    expect(checkShape(partial, child)).toEqual([]);
    expect(checkMerged(merge(parent, child).theme, grammar).map((x) => x.path)).toEqual(["layout.spacing.scale.ratio"]);
  });
  it("buildMerged runs the same re-check; resolveExtends alone does not (it is documented as unchecked)", async () => {
    const parent = theme({ colors: { brand: { base: "#6d28d9", ladder: { curve: "linear" } } } });
    const child = { extends: parent, colors: { brand: { ladder: { anchor: 500 } } } };
    expect((await resolveExtends(child, { grammar, load: () => ({}) })).messages).toEqual([]);
    const r = await buildMerged(child, { grammar, load: () => ({}) });
    expect(r.messages.map((m) => [m.code, m.theme])).toEqual([["shape.wrong-form", "(this theme)"]]);
    expect(r.messages[0]!.problem).toBe("the linear curve has no anchor (the seed stays the unnumbered token) (found after merging (this theme) over (imported theme))");
  });
  it("a child that is not a theme is refused at the merge, not passed on (a bad form is a shape error after it)", () => {
    const r = merge(theme({ colors: { ink: "#111111" } }), theme({ colors: { ink: { nope: 1 } } }));
    expect(checkMerged(r.theme, grammar).some((m) => m.level === "error")).toBe(true);
  });
  it("every message a merge or a re-check gives has its code registered and the level of the registry", async () => {
    const parent = theme({ colors: { neutral: "#64748b" }, components: { b: { css: { color: { ref: "colors.neutral" } } } } });
    const r = merge(parent, theme({ colors: { neutral: null, legacy: null } }));
    for (const m of r.messages) {
      expect(Object.keys(CODES)).toContain(m.code);
      expect(m.level).toBe(CODES[m.code as keyof typeof CODES].level);
      if (m.level !== "note") expect(m.fix, m.code).toBeTruthy();
    }
    expect(r.messages).toHaveLength(2);
  });
  it("removing the last entry of a map leaves no empty map behind (the grammar has none)", () => {
    const r = merge(theme({ colors: { ink: "#111111" }, presets: { radix: { ref: "x" } } }), theme({ presets: { radix: null } }));
    expect(r.theme["presets"]).toBeUndefined();
    expect(checkMerged(r.theme, grammar).filter((m) => m.path === "presets")).toEqual([]);
  });
});

// ---- 88d: the review fixes

describe("removal readers: every place the grammar holds a name", () => {
  const removed = (parent: object, child: object, g = grammar) => mergeTheme(parent, child, { grammar: g }).messages.filter((m) => m.code === "merge.removed-read");
  const button = (css: object) => ({ components: { button: { css } } });
  it("removing a whole domain that something reads is an error naming the domain", () => {
    const m = removed(theme({ colors: { ink: "#111111" }, ...button({ color: { ref: "colors.ink" } }) }), theme({ colors: null }));
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ path: "colors", sources: [{ path: "components.button.css.color.ref" }] });
    expect(m[0]!.problem).toMatch(/^the token colors is removed, but components\.button\.css\.color\.ref \(reads colors\.ink\) still reads it/);
  });
  it("a token left with no value (`{ base: null }`) is read as removed; a read of a generated step goes with its token", () => {
    const p = theme({ colors: { danger: { base: "#dc2626", hover: "#b91c1c" } }, layout: { spacing: { base: 4, scale: { sm: 1, md: 2 } } }, ...button({ color: { ref: "colors.danger" }, padding: { ref: "layout.spacing.md" } }) });
    const m = removed(p, theme({ colors: { danger: { base: null } }, layout: { spacing: null } }));
    expect(m.map((x) => [x.path, x.sources?.[0]?.path])).toEqual([["colors.danger", "components.button.css.color.ref"], ["layout.spacing", "components.button.css.padding.ref"]]);
  });
  it("a path under a generator resolves in both themes, so nothing is reported for it", () => {
    const p = theme({ layout: { spacing: { base: 4, scale: { sm: 1, md: 2 } } }, ...button({ padding: { ref: "layout.spacing.md" } }) });
    expect(removed(p, theme({ layout: { spacing: { base: 5 } } }))).toEqual([]);
  });
  it("a JSON alias string is a reader", () => {
    const p = theme({ colors: { ink: "#111111", text: "{colors.ink}" } });
    const m = removed(p, theme({ colors: { ink: null } }), RawThemeJson);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ path: "colors.ink", sources: [{ path: "colors.text" }] });
  });
  it("a brand that writes a removed token is a dangling write", () => {
    const p = theme({ colors: { ink: "#111111", promo: "#f59e0b" }, brands: { ocean: { colors: { promo: "#0369a1" } } } });
    const m = removed(p, theme({ colors: { promo: null } }));
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ path: "colors.promo", sources: [{ path: "brands.ocean.colors.promo" }] });
  });
  it("utilities read breakpoints, container sizes, mode values and tokens", () => {
    const p = theme({
      breakpoints: { sm: 640, md: 768 },
      containers: { $sizes: { sm: 280, md: 440 }, card: {} },
      modes: { theme: ["light", "dark"] },
      colors: { ink: "#111111" },
      utilities: { colors: { at: ["md"], containers: ["card/md"], modes: ["dark"], include: ["colors.ink"] } },
    });
    const m = removed(p, theme({ breakpoints: { md: null }, containers: { $sizes: { md: null } }, modes: { theme: { values: ["light"] } }, colors: { ink: null } }));
    expect(m.map((x) => [x.path, x.sources?.[0]?.path]).sort()).toEqual([
      ["breakpoints.md", "utilities.colors.at[0]"],
      ["colors.ink", "utilities.colors.include[0]"],
      ["containers.card", "utilities.colors.containers[0]"],
      ["modes.theme", "utilities.colors.modes[0]"],
    ]);
  });
  it("a removed mixin that a part uses is an error", () => {
    const p = theme({ colors: { mixins: { solid: { css: { color: "red" } } } }, components: { button: { use: ["colors.mixins.solid"] } } });
    const m = removed(p, theme({ colors: { mixins: null } }));
    expect(m[0]).toMatchObject({ code: "merge.removed-read", path: "colors.mixins" });
  });
  it("a removed preset drops the state blocks and entries that read the alias it gave, with notes that carry a fix", () => {
    const preset = { name: "p", version: "1.0.0", library: { x: "^1" }, states: { highlighted: { as: "focusVisible", members: [{ data: "highlighted" }] } } };
    const p = theme({ presets: { p: preset }, components: { option: { css: { color: "red" }, states: { highlighted: { css: { color: "blue" } } }, when: [{ if: { state: "highlighted" }, css: { opacity: 1 } }] } } });
    const r = merge(p, theme({ presets: { p: null } }));
    expect(r.messages.map((m) => [m.code, m.level, m.path])).toEqual([["merge.removed-condition", "note", "components.option.states.highlighted"], ["merge.removed-condition", "note", "components.option.when[0]"]]);
    expect(r.messages.every((m) => m.fix)).toBe(true);
    expect(r.theme["presets"]).toBeUndefined();
    expect(r.theme["components"]).toEqual({ option: { css: { color: "red" } } });
  });
  it("the walk is the one S5 reuses: references come out by kind, from the grammar's marks", () => {
    const t = theme({ breakpoints: { md: 768 }, colors: { ink: "#111111", fg: { ref: "colors.ink" } }, components: { b: { css: { color: { ref: "colors.fg" } }, at: { md: { css: { gap: 1 } } }, states: { busy: { css: { cursor: "wait" } } } } } });
    const refs = referencesOf(t, grammar).map((r) => `${r.kind}:${r.target}${r.key ? "(key)" : ""}`);
    expect(refs).toEqual(["token:colors.ink", "token:colors.fg", "breakpoint:md(key)", "state:busy(key)"]);
    const f = factsOf(t, grammar);
    expect(referencesOf(t, grammar).map((r) => resolves(f, r))).toEqual([true, true, true, false]);
  });
});

describe("one condition, three spellings", () => {
  const link = (extra: object) => theme({ components: { link: { css: { color: "red" }, ...extra } } });
  const linkOf = (r: { theme: Record<string, unknown> }) => (r.theme["components"] as { link: Record<string, unknown> }).link;
  it("a states group meets its when twin: the parent's form stays, the properties merge", () => {
    const parent = link({ when: [{ if: { state: "hover" }, css: { color: "green", fontWeight: 600 } }] });
    const r = merge(parent, link({ states: { hover: { css: { color: "blue" } } } }));
    expect(linkOf(r)["states"]).toBeUndefined();
    expect(linkOf(r)["when"]).toEqual([{ if: { state: "hover" }, css: { color: "blue", fontWeight: 600 } }]);
    expect(checkMerged(r.theme, grammar)).toEqual([]);
  });
  it("a when entry meets a states group twin the other way round", () => {
    const parent = link({ states: { hover: { css: { color: "green", fontWeight: 600 } } } });
    const r = merge(parent, link({ when: [{ if: { state: "hover" }, css: { color: "blue" } }] }));
    expect(linkOf(r)["when"]).toBeUndefined();
    expect(linkOf(r)["states"]).toEqual({ hover: { css: { color: "blue", fontWeight: 600 } } });
  });
  it("`at: md` and an `at` group are one identity, a container query too", () => {
    const parent = link({ when: [{ if: { at: "md" }, css: { padding: 8, gap: 4 } }] });
    const r = merge(parent, link({ at: { md: { css: { padding: 12 } } } }));
    expect(linkOf(r)["at"]).toBeUndefined();
    expect(linkOf(r)["when"]).toEqual([{ if: { at: "md" }, css: { padding: 12, gap: 4 } }]);
    const c = merge(link({ at: { "@card/md": { css: { gap: 4, padding: 8 } } } }), link({ when: [{ if: { container: { card: "md" } }, css: { gap: 6 } }] }));
    expect(linkOf(c)["at"]).toEqual({ "@card/md": { css: { gap: 6, padding: 8 } } });
  });
  it("a nested when entry meets the flat one with the joined condition", () => {
    const parent = link({ when: [{ if: { state: "hover" }, when: [{ if: { aria: { current: "page" } }, css: { color: "green", fontWeight: 600 } }] }] });
    const r = merge(parent, link({ when: [{ if: { aria: { current: "page" }, state: "hover" }, css: { color: "blue" } }] }));
    expect(linkOf(r)["when"]).toEqual([{ if: { state: "hover" }, when: [{ if: { aria: { current: "page" } }, css: { color: "blue", fontWeight: 600 } }] }]);
    expect(checkMerged(r.theme, grammar)).toEqual([]);
  });
  it("a different condition is not a twin: it is added in the child's own form", () => {
    const r = merge(link({ when: [{ if: { state: "hover" }, css: { color: "green" } }] }), link({ states: { focus: { css: { color: "blue" } } } }));
    expect(linkOf(r)["states"]).toEqual({ focus: { css: { color: "blue" } } });
    expect((linkOf(r)["when"] as unknown[]).length).toBe(1);
  });
});

describe("review fixes: $replace, pairs, breakpoints, emptied maps", () => {
  it("$replace replaces the node whole (step 93): the parent's other children are gone", () => {
    const r = merge(theme({ colors: { danger: { base: "#dc2626", hover: "#b91c1c" } } }), theme({ colors: { danger: { $replace: true, base: "#be123c" } } }));
    expect(r.messages).toEqual([]);
    expect((r.theme["colors"] as Record<string, unknown>)["danger"]).toEqual({ base: "#be123c" });
  });
  it("a bare value over `{ base: [light, dark] }` keeps the dark value", () => {
    const r = merge(theme({ colors: { surface: { base: ["#ffffff", "#0e1117"], hover: "#eeeeee" } } }), theme({ colors: { surface: "#f8fafc" } }));
    expect((r.theme["colors"] as Record<string, unknown>)["surface"]).toEqual({ base: ["#f8fafc", "#0e1117"], hover: "#eeeeee" });
  });
  it("a bare value over a two-layer shadow list is not a pair: the list is replaced", () => {
    const layer = { offsetY: 2, blur: 4, color: "#000000" };
    const r = merge(theme({ effects: { shadow: { md: { base: [layer, layer] } } } }), theme({ effects: { shadow: { md: "none" } } }));
    expect((r.theme["effects"] as { shadow: { md: unknown } }).shadow.md).toEqual({ base: "none" });
  });
  it("`breakpoints: true` is the standard set: a child map changes only what it writes, and a null removes without a false warning", () => {
    const r = merge(theme({ breakpoints: true }), theme({ breakpoints: { sm: null, md: 800 } }));
    expect(r.theme["breakpoints"]).toEqual({ md: 800, lg: 1024, xl: 1280, "2xl": 1536 });
    expect(r.messages).toEqual([]);
    expect(merge(theme({ breakpoints: true }), theme({ colors: { ink: "#111111" } })).theme["breakpoints"]).toBe(true);
  });
  it("a map the child's nulls empty is deleted where the grammar has no empty form (a map with minProps: states, presets, brands) and kept where it has (css)", () => {
    const p = theme({ components: { a: { element: "div", css: { color: "red" }, states: { busy: { css: { cursor: "wait" } } } } }, brands: { ocean: { colors: { ink: "#111111" } } } });
    const r = merge(p, theme({ components: { a: { css: { color: null }, states: { busy: null } } }, brands: { ocean: null } }));
    expect(r.theme["components"]).toEqual({ a: { element: "div", css: {} } });
    expect(r.theme["brands"]).toBeUndefined();
    expect(checkMerged(r.theme, grammar)).toEqual([]);
  });
  it("it never deletes past the key the child wrote: the component stays as `{}` when its only key was emptied", () => {
    const r = merge(theme({ components: { a: { states: { busy: { css: { cursor: "wait" } } } } } }), theme({ components: { a: { states: { busy: null } } } }));
    expect(r.theme["components"]).toEqual({ a: {} });
  });
  it("a map whose absence means something else (breakpoints, modes, containers) stays `{}`, and the check names the child's nulls", async () => {
    const r = await buildMerged({ extends: theme({ breakpoints: { sm: 640, md: 768 } }), breakpoints: { sm: null, md: null } }, { grammar, load: () => ({}) });
    expect(r.theme["breakpoints"]).toEqual({});
    const empty = r.messages.filter((m) => m.code === "shape.empty");
    expect(empty).toHaveLength(1);
    expect(empty[0]!.sources).toEqual([{ path: "breakpoints.sm" }, { path: "breakpoints.md" }]);
    expect(empty[0]!.problem).toMatch(/the child's nulls removed every entry/);
  });
  it("a when entry the child's removals leave with only its condition is dropped", () => {
    const p = theme({ components: { a: { when: [{ if: { env: "print" }, css: { color: "black" } }, { if: { at: "md" }, css: { gap: 1 } }] } } });
    const r = merge(p, theme({ components: { a: { when: [{ if: { env: "print" }, css: null }] } } }));
    expect((r.theme["components"] as { a: { when: unknown[] } }).a.when).toEqual([{ if: { at: "md" }, css: { gap: 1 } }]);
  });
});

describe("review fixes: extends paths, seeds, markers", () => {
  const files = (m: Record<string, unknown>, seen: ExtendsTarget[] = []) => (t: ExtendsTarget) => {
    seen.push(t);
    const key = t.kind === "file" ? t.path : t.name;
    if (!(key in m)) throw new Error(`no such file: ${key}`);
    return m[key];
  };
  it("a relative path with no file is an error with the fix; an absolute one needs none", async () => {
    const r = await resolveExtends({ extends: "./base.json" }, { grammar, load: files({}) });
    expect(r.messages).toMatchObject([{ code: "merge.extends-unresolved", level: "error", path: "extends" }]);
    expect(r.messages[0]!.fix).toMatch(/pass the theme's file/);
    const abs = await resolveExtends({ extends: "/t/base.json" }, { grammar, load: files({ "/t/base.json": { colors: { ink: "#111111" } } }) });
    expect(abs.messages).toEqual([]);
  });
  it("a spec that does not start with ./, ../ or / is a package, even with an extension", async () => {
    const seen: ExtendsTarget[] = [];
    await resolveExtends({ extends: "@acme/ds/theme.json" }, { grammar, load: files({ "@acme/ds/theme.json": {} }, seen), file: "/t/main.json" });
    expect(seen).toEqual([{ kind: "package", name: "@acme/ds/theme.json" }]);
    const seen2: ExtendsTarget[] = [];
    await resolveExtends({ extends: "base.json" }, { grammar, load: files({ "base.json": {} }, seen2), file: "/t/main.json" });
    expect(seen2).toEqual([{ kind: "package", name: "base.json" }]);
  });
  it("a Windows path is written with / when load gets it", async () => {
    const seen: ExtendsTarget[] = [];
    await resolveExtends({ extends: ".\\shared\\base.json" }, { grammar, load: files({ "/p/shared/base.json": {} }, seen), file: "\\p\\main.json" });
    expect(seen).toEqual([{ kind: "file", path: "/p/shared/base.json", spec: ".\\shared\\base.json" }]);
  });
  it("load may return a module: its default export is the parent", async () => {
    const r = await resolveExtends({ extends: "@acme/ds/raw", colors: { ink: "#222222" } }, { grammar, load: () => ({ default: { colors: { ink: "#111111", white: "#ffffff" } }, other: 1 }) });
    expect(r.theme["colors"]).toEqual({ ink: "#222222", white: "#ffffff" });
  });
  it("a seed is a mark on the token node, not a name in core: the same data re-seeds under one grammar and sets base under another", () => {
    const g = (seed?: string) => {
      const value = atomic(str());
      const token = obj({ base: opt(value), swatch: opt(value) }, { ...(seed !== undefined && { seed }) });
      return obj({ format: opt(num()), colors: opt(rec(str(), choice([[{ type: "string" }, value], [{ type: "object" }, token]]))) });
    };
    const parent = { colors: { brand: { swatch: "#111111", keep: undefined } } };
    const child = { colors: { brand: "#222222" } };
    expect(mergeTheme(parent, child, { grammar: g("swatch") }).theme["colors"]).toEqual({ brand: { swatch: "#222222" } });
    expect(mergeTheme(parent, child, { grammar: g() }).theme["colors"]).toEqual({ brand: { swatch: "#111111", base: "#222222" } });
    expect(JSON.stringify(RawTheme)).not.toBe("");
  });
  it("markers: a path after a removal is the path in the merged list, each carries its layer, $new lists what it adds", async () => {
    const parent = theme({ components: { x: { when: [{ if: { env: "print" }, css: { color: "black" } }, { if: { at: "md" }, css: { gap: 1 } }] } } });
    const child = { extends: parent, colors: { sky: { base: "#0ea5e9", hover: "#0284c7", $new: true } }, components: { x: { when: [{ if: { env: "print" }, remove: true }, { if: { env: "forced-colors" }, $new: true, css: { color: "red" } }] } } };
    const r = await resolveExtends(child, { grammar, load: () => ({}), file: "/t/child.json" });
    expect(r.markers).toEqual([
      { path: "colors.sky", mark: "$new", layer: "/t/child.json", added: ["colors.sky.base", "colors.sky.hover"] },
      { path: "components.x.when[1]", mark: "$new", layer: "/t/child.json", added: ["components.x.when[1].if", "components.x.when[1].css"] },
    ]);
    expect(((r.theme["components"] as { x: { when: { if: unknown }[] } }).x.when)[1]!.if).toEqual({ env: "forced-colors" });
  });
  it("a state member is the same member in any key order", () => {
    const p = theme({ states: { open: [{ data: { state: "open", side: "top" } }] } });
    const r = merge(p, theme({ states: { open: [{ data: { side: "top", state: "open" } }] } }));
    expect((r.theme["states"] as { open: unknown[] }).open).toHaveLength(1);
  });
});

describe("review fixes: tests the review asked for", () => {
  it("a real mode-first cell: the child re-values one child inside a mode entry and keeps the others", () => {
    const accent = { base: "#111111", hover: "#222222", modes: { theme: { dark: { base: "#eeeeee", hover: "#dddddd" } } } };
    const r = merge(theme({ colors: { accent } }), theme({ colors: { accent: { modes: { theme: { dark: { hover: "#cccccc" } } } } } }));
    expect((r.theme["colors"] as { accent: unknown }).accent).toEqual({ ...accent, modes: { theme: { dark: { base: "#eeeeee", hover: "#cccccc" } } } });
    expect(checkMerged(r.theme, grammar)).toEqual([]);
  });
  it("replaced whole: a token's when entry is replaced as one value, the parent's other entry stays", () => {
    const p = theme({ layout: { gutters: { base: 16, when: [{ if: { at: "sm" }, value: 20 }, { if: { at: "md" }, value: 24 }] } } });
    const r = merge(p, theme({ layout: { gutters: { when: [{ if: { at: "md" }, value: { ref: "layout.spacing.lg" } }] } } }));
    expect((r.theme["layout"] as { gutters: { when: unknown[] } }).gutters.when).toEqual([{ if: { at: "sm" }, value: 20 }, { if: { at: "md" }, value: { ref: "layout.spacing.lg" } }]);
  });
  it("gradient stops and shadow layers: the child's list replaces the parent's two entries", () => {
    const layer = (y: number) => ({ offsetY: y, blur: 4, color: "#000000" });
    const r = merge(theme({ effects: { shadow: { md: [layer(1), layer(2)], lg: [layer(3), layer(4)] } } }), theme({ effects: { shadow: { md: [layer(9)] } } }));
    expect((r.theme["effects"] as { shadow: Record<string, unknown[]> }).shadow).toEqual({ md: [layer(9)], lg: [layer(3), layer(4)] });
  });
});

// The reference examples, imported read-only like model-context.test.ts does (the folder is a fixed path outside the repo; the block
// is skipped where it does not exist). Each child export (an object with `extends`) is merged over its parent with `resolveExtends`
// and re-validated with the full grammar; one merged fact per file. None of the examples shows a merge error on purpose: the limits
// of a scoped child are M1.T4's; the messages of the child and brand rules (step 93) are listed per file, and asserted in model-child-rules.test.ts.
const EXAMPLES = process.env["REFRACT_EXAMPLES_DIR"] ?? fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url));
const FILES = [
  ...readdirOf("child-themes").filter((f) => /^\d\d-/.test(f)).map((f) => `child-themes/${f}`),
  "brands/09-a-child-theme-over-brands.ts",
  "breakpoints/13-child-themes.ts",
  "containers/10-islands-and-child-themes.ts",
  "states/10-brands-and-child-themes.ts",
];
function readdirOf(dir: string): string[] {
  return existsSync(EXAMPLES) ? readdirSync(path.join(EXAMPLES, dir)).sort() : [];
}
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** One merged fact per file: a function over the merged themes by export name, the messages and the markers. */
const FACTS: Record<string, { children: string[]; fact: (t: Record<string, R>) => unknown; expected: unknown; markers?: number; messages?: string[] }> = {
  "child-themes/01-one-changed-seed.ts": { children: ["child"], fact: (t) => t["child"]!.colors.brand, expected: { base: "#166534", ladder: { anchor: 700, anchorFrom: "#6d28d9" }, on: { ref: "colors.brand.700", modifiers: [{ contrast: [{ ref: "colors.white" }, { ref: "colors.ink" }] }] } } },
  "child-themes/02-an-app-over-a-published-system.ts": { children: ["default", "withBadge"], fact: (t) => [t["default"]!.components.button.css.borderRadius, t["default"]!.components.button.css.background], expected: [{ ref: "borders.radius.pill" }, { ref: "colors.brand.700" }], markers: 1 },
  "child-themes/03-removing-things.ts": { children: ["child", "stale"], fact: (t) => [Object.keys(t["child"]!.colors), Object.keys(t["child"]!.components.button.css), t["child"]!.components.button.when, t["child"]!.states.busy], expected: [["brand", "neutral", "white"], ["background", "color", "borderColor"], undefined, [{ aria: "busy" }]], messages: ["merge.null-missing"] },
  "child-themes/04-lists-and-identity.ts": { children: ["child"], fact: (t) => [t["child"]!.components.link.when.map((w: R) => w.css), t["child"]!.effects.shadow.md.length, t["child"]!.typography.fontSize.scale.steps.length, t["child"]!.states.busy], expected: [[{ fontWeight: 600, color: { ref: "colors.brand.800" }, textDecoration: "underline" }, { paddingInline: { ref: "layout.spacing.lg" }, fontSize: { ref: "typography.fontSize.lg" } }, { outlineOffset: 2 }], 1, 6, [{ aria: "busy" }, { data: "working" }]] },
  "child-themes/05-merge-traps.ts": { children: ["trap", "fixed"], fact: (t) => [t["trap"]!.colors.surface, t["trap"]!.colors.danger, t["trap"]!.layout.gutters, t["trap"]!.colors.veil.ref], expected: [["#f8fafc", "#0e1117"], { base: "#be123c", hover: "#b91c1c" }, { base: 12, at: { md: 24 } }, "colors.white"], messages: ["merge.hidden-base", "merge.hidden-base", "merge.hidden-base"] /* the three traps the file's comments name (step 93) */ },
  "child-themes/06-replacing-a-component-whole.ts": { children: ["replaced"], fact: (t) => t["replaced"]!.components.button.parts.root.css.borderRadius, expected: 999, markers: 2 },
  "child-themes/07-scoped-and-unscoped.ts": { children: ["quiet", "acme", "rebuilt"], fact: (t) => [t["quiet"]!.components.card.parts.root.css, t["rebuilt"]!.presets, t["rebuilt"]!.brands, t["rebuilt"]!.breakpoints], expected: [{ background: { ref: "colors.surface" }, borderWidth: 1 }, undefined, undefined, { md: 800 }], markers: 3 },
  "child-themes/08-external-tokens.ts": { children: ["child", "host"], fact: (t) => [t["child"]!.external, t["child"]!.layout.spacing.base, t["host"]!.external], expected: [{ prefix: "ds" }, 5, { prefix: "mat" }] },
  "child-themes/09-chains.ts": { children: ["app", "store", "sale", "clearance"], fact: (t) => [Object.keys(t["clearance"]!.presets), t["clearance"]!.layout.spacing.base, t["clearance"]!.colors.brand.base], expected: [["radix"], 5, "#0369a1"] },
  "child-themes/10-several-themes.ts": { children: ["admin", "kit", "docs", "blue"], fact: (t) => [Object.keys(t["admin"]!.brands), t["blue"]!.colors.ink, t["kit"]!.colors.brand.base], expected: [["ocean"], "#0b1d4a", "#0369a1"] },
  "child-themes/11-beast-mode.ts": { children: ["default", "store", "sale", "clearance", "wide"], fact: (t) => [Object.keys(t["clearance"]!.brands), t["clearance"]!.colors.brand.base, t["wide"]!.containers.$sizes.md, t["default"]!.typography.fontSize.scale], expected: [["ocean", "forest"], "#0369a1", 480, "perfect-fourth"], markers: 10 /* the app's two, once for each of the five chains */ },
  "brands/09-a-child-theme-over-brands.ts": { children: ["child"], fact: (t) => [Object.keys(t["child"]!.brands), t["child"]!.layout.spacing.base], expected: [["ocean", "forest", "lake"], 5] },
  "breakpoints/13-child-themes.ts": { children: ["child"], fact: (t) => t["child"]!.breakpoints, expected: { md: 800, lg: 1024, xl: 1280 } },
  "containers/10-islands-and-child-themes.ts": { children: ["roomy", "snug", "child"], fact: (t) => [t["roomy"]!.containers.$sizes, t["roomy"]!.containers.tile.sizes, t["child"]!.containers.$sizes], expected: [{ sm: 280, md: 480, lg: 640 }, { sm: 200, md: 400 }, { md: 480, lg: 640, xl: 800 }] },
  "states/10-brands-and-child-themes.ts": { children: ["child"], fact: (t) => [Object.keys(t["child"]!.states), t["child"]!.states.picked.as, t["child"]!.components.option.states, t["child"]!.components.option.css.color], expected: [["busy", "picked", "needsReview"], "checked", { picked: { css: { background: { ref: "colors.brand.600" }, color: { ref: "colors.white" } } }, needsReview: { css: { background: { ref: "colors.neutral.100" } } } }, { ref: "colors.neutral.900" }], messages: ["merge.removed-condition", "merge.additions"] },
};

describe.skipIf(!existsSync(EXAMPLES))("the child-theme examples merge over their parents and pass the full grammar", () => {
  it("finds 15 files (11 child-theme steps and four from the subsystem folders) with a fact each", () => {
    expect(FILES).toHaveLength(15);
    expect([...FILES].sort()).toEqual(Object.keys(FACTS).sort());
  });
  for (const file of FILES) {
    it(file, async () => {
      const facts = FACTS[file]!;
      const mod = (await import(/* @vite-ignore */ path.join(EXAMPLES, file))) as R;
      const merged: Record<string, R> = {};
      const all: { code: string; level: string }[] = [];
      let markers = 0;
      for (const name of facts.children) {
        const child = mod[name] as object;
        expect((child as R).extends, `${file} ${name} has extends`).toBeTruthy();
        const r = await buildMerged(child, { grammar, load: () => { throw new Error("these examples extend by object"); } });
        expect(errors(r), `${file} ${name}: ${JSON.stringify(errors(r))}`).toEqual([]);
        expect(JSON.stringify(r.theme)).not.toMatch(/\$new|\$replace/);
        merged[name] = r.theme;
        all.push(...r.messages);
        markers += r.markers.length;
      }
      expect(facts.fact(merged)).toEqual(facts.expected);
      expect(all.map((m) => m.code)).toEqual(facts.messages ?? []);
      expect(markers).toBe(facts.markers ?? 0);
    });
  }
  it("a child export count is the one the files show: every export with extends is listed", async () => {
    for (const file of FILES) {
      const mod = (await import(/* @vite-ignore */ path.join(EXAMPLES, file))) as R;
      const withExtends = Object.entries(mod).filter(([, v]) => v !== null && typeof v === "object" && !Array.isArray(v) && "extends" in (v as object)).map(([k]) => k);
      expect(withExtends.sort(), file).toEqual([...FACTS[file]!.children].sort());
    }
  });
});
