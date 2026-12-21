// M1.T6.S30: `mergeIncludes` (ADR 0006 decision 2, ADR 0013 decision 6): include files add components and domain mixins to the theme; a name written twice is an error naming both files.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { mergeIncludes } from "../src/build";
import { MIXIN_KEYS } from "../src/core/config/include";
import { SUBSYSTEMS } from "../src/subsystems/index";

const theme = { format: 2, colors: { ink: "#111" }, components: { button: { css: { color: "red" } } } };
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe("mergeIncludes", () => {
  it("adds components and mixins in order, never changes the theme, and says which file wrote each", () => {
    const before = structuredClone(theme);
    const r = mergeIncludes(theme, [
      { file: "src/card/Card.theme.ts", raw: { components: { card: { css: { padding: 8 } } } } },
      { file: "src/menu/Menu.theme.ts", raw: { components: { menu: { css: { margin: 0 } } }, colors: { mixins: { "focus-ring": { css: { outline: "1px solid" } } } } } },
    ]);
    expect(r.messages).toEqual([]);
    expect(Object.keys((r.theme as R)["components"])).toEqual(["button", "card", "menu"]);
    expect((r.theme as R)["colors"]).toMatchObject({ ink: "#111", mixins: { "focus-ring": { css: { outline: "1px solid" } } } });
    expect(r.origins).toEqual({ "components.card": "src/card/Card.theme.ts", "components.menu": "src/menu/Menu.theme.ts", "colors.mixins.focus-ring": "src/menu/Menu.theme.ts" });
    expect(theme).toEqual(before);
  });
  it("a component in two include files, or in an include file and the theme, is config.include-duplicate naming both", () => {
    const r = mergeIncludes(theme, [
      { file: "a.ts", raw: { components: { card: { css: { padding: 1 } } } } },
      { file: "b.ts", raw: { components: { card: { css: { padding: 2 } }, button: { css: { color: "blue" } } } } },
    ], { file: "theme.ts" });
    expect(r.messages).toMatchObject([
      { code: "config.include-duplicate", level: "error", path: "components.card", file: "b.ts", sources: [{ path: "components.card", theme: "a.ts" }] },
      { code: "config.include-duplicate", path: "components.button", file: "b.ts", sources: [{ path: "components.button", theme: "theme.ts" }] },
    ]);
    expect(r.messages[0]!.problem).toContain("a.ts");
    expect(r.messages[0]!.problem).toContain("b.ts");
    expect(((r.theme as R)["components"] as R)["card"]).toEqual({ css: { padding: 1 } }); // the later one is skipped
    expect(((r.theme as R)["components"] as R)["button"]).toEqual({ css: { color: "red" } });
  });
  it("mixins merge by full path: groups join, the same mixin twice is an error", () => {
    const t = { format: 2, colors: { mixins: { ring: { a: { css: { color: "red" } } } } } };
    const r = mergeIncludes(t, [
      { file: "a.ts", raw: { colors: { mixins: { ring: { b: { css: { color: "blue" } } }, other: { css: { color: "x" } } } } } },
      { file: "b.ts", raw: { colors: { mixins: { ring: { a: { css: { color: "green" } } } } } } },
    ], { file: "t.ts" });
    expect(r.messages).toMatchObject([{ code: "config.include-duplicate", path: "colors.mixins.ring.a", file: "b.ts", sources: [{ path: "colors.mixins.ring.a", theme: "t.ts" }] }]);
    expect((r.theme as R)["colors"]["mixins"]["ring"]).toEqual({ a: { css: { color: "red" } }, b: { css: { color: "blue" } } });
  });
  it("components.mixins merge the same way", () => {
    const r = mergeIncludes({ format: 2 }, [{ file: "a.ts", raw: { components: { mixins: { box: { css: { padding: 1 } } } } } }, { file: "b.ts", raw: { components: { mixins: { box: { css: { padding: 2 } } } } } }]);
    expect(r.messages).toMatchObject([{ code: "config.include-duplicate", path: "components.mixins.box" }]);
    expect(r.origins).toEqual({ "components.mixins.box": "a.ts" });
  });
  it("anything but components and domain mixins is config.include-shape naming the key and the file", () => {
    const r = mergeIncludes(theme, [{ file: "x.ts", raw: { colors: { brand: "#f00" }, modes: {}, components: { card: { css: {} } } } }, { file: "y.ts", raw: 3 }]);
    expect(r.messages).toMatchObject([
      { code: "config.include-shape", path: "colors.brand", file: "x.ts", fix: "an include file holds components and mixins; put tokens in the theme" },
      { code: "config.include-shape", path: "modes", file: "x.ts" },
      { code: "config.include-shape", path: "", file: "y.ts" },
    ]);
    expect(r.messages[0]!.problem).toContain("colors.brand");
    expect(((r.theme as R)["components"] as R)["card"]).toBeDefined();
  });
  it("format, when written, is 2; $schema is allowed", () => {
    expect(mergeIncludes(theme, [{ file: "a.ts", raw: { $schema: "x", format: 2 } }]).messages).toEqual([]);
    expect(mergeIncludes(theme, [{ file: "a.ts", raw: { format: 3 } }]).messages).toMatchObject([{ code: "config.include-shape", path: "format" }]);
  });
  it("no includes: the theme is returned as it is", () => {
    expect(mergeIncludes(theme, []).theme).toBe(theme);
  });
});

describe("each file is read in its own format (Q1046)", () => {
  const t = { format: 2, colors: { ink: "#111" } };
  it("a JSON include's alias becomes a ref in a code theme", () => {
    const r = mergeIncludes(t, [{ file: "a.json", json: true, raw: { components: { card: { css: { color: "{colors.ink}", padding: "1rem" } } } } }]);
    expect(r.messages).toEqual([]);
    expect((r.theme as R)["components"]["card"]["css"]).toEqual({ color: { ref: "colors.ink" }, padding: "1rem" });
  });
  it("a code include keeps ref() and a plain string in a JSON theme; its alias-looking string is the code format's own error", () => {
    const ok = mergeIncludes(t, [{ file: "a.ts", raw: { components: { card: { css: { color: { ref: "colors.ink" }, padding: "1rem" } } } } }], { json: true });
    expect(ok.messages).toEqual([]);
    const bad = mergeIncludes(t, [{ file: "a.ts", raw: { components: { card: { css: { color: "{colors.ink}" } } } } }], { json: true });
    expect(bad.messages).toMatchObject([{ code: "ref.alias-in-ts", path: "components.card.css.color", file: "a.ts", fix: 'write ref("colors.ink")' }]);
  });
});

describe("shape fixes and unsafe names", () => {
  it("a token gets the tokens fix; modes and extends get their own", () => {
    const r = mergeIncludes({ format: 2 }, [{ file: "x.ts", raw: { colors: { brand: "#f00" }, modes: {}, extends: "./a" } }]);
    expect(r.messages.map((m) => m.fix)).toEqual(["an include file holds components and mixins; put tokens in the theme", "an include file can't set modes: put it in the theme", "an include file can't set extends: put it in the theme"]);
  });
  it("__proto__, constructor and prototype are never names", () => {
    const raw = JSON.parse('{"components":{"__proto__":{"css":{}},"constructor":{"css":{}},"ok":{"css":{}}},"colors":{"mixins":{"prototype":{"css":{}},"fine":{"css":{}}}},"__proto__":{"x":1}}');
    const r = mergeIncludes({ format: 2 }, [{ file: "x.json", json: true, raw }]);
    expect(r.messages.map((m) => m.path)).toEqual(["components.__proto__", "components.constructor", "colors.mixins.prototype", "__proto__"]);
    expect(Object.keys((r.theme as R)["components"])).toEqual(["ok"]);
    expect(Object.keys((r.theme as R)["colors"]["mixins"])).toEqual(["fine"]);
    expect(({} as R)["x"]).toBeUndefined();
  });
});

describe("the lists agree with the grammar", () => {
  const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), "utf8");
  it("MIXIN_KEYS is the model's list", () => {
    const m = /const MIXIN_KEYS = \[([^\]]*)\]/.exec(read("../src/core/model/components.ts"));
    expect(m).not.toBeNull();
    expect(JSON.parse(`[${m![1]}]`)).toEqual([...MIXIN_KEYS]);
  });
  it("MixinDomain names every subsystem (each slice has `mixins`, core owns it) and nothing else", () => {
    const m = /type MixinDomain = ([^;]+);/.exec(read("../src/core/types/include.ts"));
    expect(m).not.toBeNull();
    expect([...m![1]!.matchAll(/"([a-z]+)"/g)].map((x) => x[1]).sort()).toEqual(SUBSYSTEMS.map((s) => s.key).sort());
  });
});
