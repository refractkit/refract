// Step 301 (S69): messages and checks found while writing the audit docs. Each test failed before its fix.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { ref, tokens } from "../src/index";
import { SUBSYSTEMS } from "../src/subsystems/index";
import { VALUE_DOCS } from "../src/core/schema/values-docs";

const NONE = { adapters: [] } as unknown as RefractConfig;
type M = { level: string; code: string; path: string; problem: string; fix?: string | undefined };
const errors = (r: { messages: M[] }) => r.messages.filter((m) => m.level === "error");
const run = (theme: Record<string, unknown>) => build({ format: 2, ...theme } as never, NONE);

describe("item 1: a global element's unknown-key message lists every key it allows", () => {
  it("names apply", async () => {
    const r = errors(await run({ globals: { elements: { a: { bogus: 1 } } } }));
    expect(r).toHaveLength(1);
    expect(r[0]!.problem).toContain("keys: name, css, apply, use, when, pseudo, states, at");
  });
});

describe("item 2: $description on a group of mixins", () => {
  const theme = { typography: { mixins: { heading: { $description: "x", h1: { css: { color: "red" } } } } } };
  it("is still refused, and the message names the group and says where a note goes", async () => {
    const r = errors(await run(theme));
    expect(r).toHaveLength(1);
    expect(r[0]!.path).toBe("typography.mixins.heading.h1");
    expect(r[0]!.problem).toContain("typography.mixins.heading");
    expect(r[0]!.problem).toContain("has a note ($description)");
    expect(r[0]!.fix).toContain("a note goes on a mixin that has settings, not on a group");
    expect(r[0]!.fix).not.toContain("allowed:");
  });
  it("a group with settings and no note says it holds settings keys, not a note", async () => {
    const r = errors(await run({ typography: { mixins: { heading: { css: { color: "red" }, h1: { css: { color: "red" } } } } } }));
    expect(r).toHaveLength(1);
    expect(r[0]!.problem).toContain("typography.mixins.heading has settings keys");
    expect(r[0]!.fix).toContain("move h1 out, or remove the settings from the group");
    expect(r[0]!.fix).not.toContain("note");
  });
  it("a typo of a mixin key on a real mixin keeps the near-key hint", async () => {
    const r = errors(await run({ typography: { mixins: { heading: { css: { color: "red" }, state: { hover: { css: { color: "blue" } } } } } } }));
    expect(r).toHaveLength(1);
    expect(r[0]!.fix).toContain('did you mean "states"?');
    expect(r[0]!.problem).not.toContain("is a mixin");
  });
  it("a $description on a mixin with settings still builds", async () => {
    expect(errors(await run({ typography: { mixins: { heading: { h1: { $description: "x", css: { color: "red" } } } } } }))).toEqual([]);
  });
});

describe("item 3: an instance of a component the theme does not have", () => {
  const parent = { components: { button: { css: { color: "red" } }, rail: { parts: { root: { css: { color: "blue" } }, action: { instance: "button", css: { marginBlockStart: "auto" } } } } } };
  it("a child that removes the component with null is an error naming both, and saying to remove the instance too", async () => {
    const r = errors(await run({ extends: parent, components: { button: null } }));
    expect(r.map((m) => [m.code, m.path])).toEqual([["build.part-unknown", "components.rail.parts.action.instance"]]);
    expect(r[0]!.problem).toContain("rail.action");
    expect(r[0]!.problem).toContain('"button"');
    expect(r[0]!.fix).toContain("remove the part");
    expect(r[0]!.fix).toContain("rail: { parts: { action: null } }");
  });
  it("a misspelt component is the same error, with the near name", async () => {
    const r = errors(await run({ components: { button: { css: { color: "red" } }, rail: { parts: { root: {}, action: { instance: "buton" } } } } }));
    expect(r.map((m) => m.code)).toEqual(["build.part-unknown"]);
    expect(r[0]!.fix).toContain('did you mean "button"?');
  });
  it("an instance of a component that is there builds", async () => {
    expect(errors(await run(parent))).toEqual([]);
  });
});

describe("item 4: the message rows say what the build says", () => {
  const rows = async () => ((await import(/* @vite-ignore */ pathToFileURL(resolve(__dirname, "../../../scripts/messages-text.mjs")).href)) as { TEXT: Record<string, string[]>; PAGES: Record<string, string> }).TEXT;
  it("cascade.container-height is about a size container with no height", async () => {
    const r = (await rows())["cascade.container-height"]!;
    expect(r[0]).toContain("size");
    expect(r[0]).toContain("no height");
    expect(r[0]).not.toContain("reads a height");
  });
  it("cascade.container-height: the row and a real build message say the same thing", async () => {
    const r = await run({ containers: { card: { type: "size", sizes: { sm: 320 } } }, components: { b: { parts: { root: { container: "card", css: { color: "red" } } } } } });
    const w = r.messages.filter((m) => m.code === "cascade.container-height");
    expect(w).toHaveLength(1);
    expect(w[0]!.problem).toContain("establishes the size container card");
    expect(w[0]!.problem).toContain("gives it no height");
    expect(w[0]!.fix).toContain("inline-size");
  });
  it("build.generator-invalid names a scale whose base is text", async () => {
    expect((await rows())["build.generator-invalid"]![0]).toContain("base");
  });
  it("build.token-mode-adds links a page that has the rule", async () => {
    expect((await rows())["build.token-mode-adds"]![2]).toBe("modeadds");
  });
});

describe("item 5: the values page lists layout.aspectRatio", () => {
  it("has an entry for the key, with no named values", () => {
    const e = VALUE_DOCS.find((x) => x.keys.includes("layout.aspectRatio.<name>"));
    expect(e).toBeDefined();
    expect(e!.free).toContain("number above 0");
  });
});

describe("item 8: a word a slot refuses, through tokens, a reference or a component's css", () => {
  const THIN = '"thin" is a keyword this value cannot be';
  const WRITE = "write a length";
  const one = (r: { messages: M[] }, path: string) => {
    const e = errors(r);
    expect(e.map((m) => [m.code, m.path])).toEqual([["shape.out-of-range", path]]);
    expect(e[0]!.problem).toBe(THIN);
    expect(e[0]!.fix).toContain(WRITE);
  };
  it("tokens`thin` on a radius", async () => one(await run({ borders: { radius: { k: tokens`thin` } } }), "borders.radius.k"));
  it("a reference to a token whose value is thin, on a radius and an offset", async () => {
    const r = await run({ borders: { width: { w: "thin" }, radius: { k: ref("borders.width.w") } } });
    one(r, "borders.radius.k");
    one(await run({ borders: { width: { w: "thin" }, offset: { o: ref("borders.width.w") } } }), "borders.offset.o");
  });
  it("a component's css borderRadius and outlineOffset, literal and by reference", async () => {
    const r = errors(await run({ components: { b: { css: { borderRadius: "thin", outlineOffset: "thin" } } } }));
    expect(r.map((m) => m.path).sort()).toEqual(["components.b.css.borderRadius", "components.b.css.outlineOffset"]);
    expect(r.every((m) => m.problem === THIN)).toBe(true);
    one(await run({ borders: { width: { w: "thin" } }, components: { b: { css: { borderRadius: ref("borders.width.w") } } } }), "components.b.css.borderRadius");
  });
  it("a border width keeps thin, and a radius of a length builds", async () => {
    expect(errors(await run({ borders: { width: { w: "thin" }, radius: { k: 4 } }, components: { b: { css: { borderWidth: ref("borders.width.w"), borderRadius: ref("borders.radius.k") } } } }))).toEqual([]);
  });
});

describe("item 9: core names no unit of a time", () => {
  it("the time kind carries its units, and the evaluator reads them from the kind table", () => {
    const anim = SUBSYSTEMS.find((s) => s.key === "animation")!;
    expect(anim.kinds!["time"]!.units).toEqual({ base: "ms", factors: { ms: 1, s: 1000 }, bare: "refused" });
    const text = readFileSync(resolve(__dirname, "../src/core/functions/evaluate.ts"), "utf8");
    expect(text).not.toMatch(/"time"|\(ms\|s\)/);
  });
  it("a time argument still reads: add 50ms to a duration, and a bare number is refused", async () => {
    const good = errors(await run({ animation: { duration: { a: 200, b: { ref: "animation.duration.a", modifiers: [{ add: "0.1s" }] } } } }));
    expect(good).toEqual([]);
    const bad = errors(await run({ animation: { duration: { a: 200, b: { ref: "animation.duration.a", modifiers: [{ add: 50 }] } } } }));
    expect(bad[0]!.problem).toContain("a time");
    expect(bad[0]!.problem).toContain("no unit");
  });
});

describe("item 12: the generator-invalid row lists the build's cases", () => {
  it("names ladder and base both, a key in a mode entry and a label with no pin", async () => {
    const row = (await import(/* @vite-ignore */ pathToFileURL(resolve(__dirname, "../../../scripts/messages-text.mjs")).href)).TEXT["build.generator-invalid"] as string[];
    expect(row[0]).toMatch(/both give the value/);
    expect(row[0]).toMatch(/mode entry/);
    expect(row[0]).toMatch(/no pin/);
  });
});

describe("item 13: a component cannot hold itself", () => {
  it("rail.parts.x with instance rail is an error", async () => {
    const r = errors(await run({ components: { rail: { parts: { root: {}, x: { instance: "rail" } } } } }));
    expect(r.map((m) => [m.code, m.path])).toEqual([["build.part-unknown", "components.rail.parts.x.instance"]]);
    expect(r[0]!.problem).toContain("a component cannot hold itself");
  });
});
