// Type tests, checked by `pnpm typecheck` (tsconfig.test.json); the `ts.createProgram` probe at the end reads diagnostic lines.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, expectTypeOf, it } from "vitest";
import { alpha, and, aria, at, axis, defineTheme, has, local, ref, state, tokens, within } from "../src/index";
import type { Component, RawTheme, RawThemePartial } from "../src/index";

const hover = state("hover");

describe("builder types", () => {
  it("a derivation in tokens or a join is a type error", () => {
    // @ts-expect-error a join part takes a reference alone
    const j = tokens`a ${alpha("colors.ink", 0.5)}`;
    // @ts-expect-error a join part takes a reference alone
    const t = defineTheme({ colors: { w: { join: [alpha("colors.ink", 0.5)] } } });
    expect([j, t]).toBeDefined();
  });
  it("an unknown function is a type error", () => {
    // @ts-expect-error fade is not a function
    const t = defineTheme({ colors: { x: { base: { ref: "a.b", modifiers: [{ fade: 1 }] } } } });
    expect(t).toBeDefined();
  });
  it("axis in a global element's or a foundation mixin's when is a type error", () => {
    // @ts-expect-error a global element has no axis
    const g = defineTheme({ globals: { elements: { a: { when: [{ if: axis({ kind: "x" }), css: { color: "red" } }] } } } });
    // @ts-expect-error a foundation mixin has no axis
    const m = defineTheme({ typography: { mixins: { body: { css: { color: "red" }, when: [{ if: axis({ kind: "x" }), css: { color: "red" } }] } } } });
    expect([g, m]).toBeDefined();
  });
  it("has takes state, aria, axis only", () => {
    // @ts-expect-error data is not read by has
    const h = has({ data: "x" });
    expect(h).toBeDefined();
  });
  it("valid placements pass", () => {
    const t = defineTheme({
      colors: { brand: "#06f" },
      layout: { spacing: { gutter: { base: 8, when: [{ if: at("md"), value: 12 }] } } },
      components: { button: { parts: { root: { css: { color: ref("colors.brand") }, when: [{ if: and(hover, aria({ current: "page" }), axis({ kind: "solid" })), css: { color: "red" } }, { if: within("root", hover), css: { color: "blue" } }, { if: has("icon"), css: { color: "blue" } }] } } } },
    });
    expect(t).toBeDefined();
  });
});

describe("tokens fits a token and a declaration", () => {
  it("references: in a part's css and in a token", () => {
    const t = defineTheme({
      layout: { spacing: { md: tokens`calc(-1 * ${ref("a.b")})` } },
      components: { c: { parts: { root: { css: { marginTop: tokens`calc(-1 * ${ref("a.b")})` } } } } },
    });
    expect(t).toBeDefined();
  });
  it("local(): in a part's css only", () => {
    const ok = defineTheme({ components: { c: { parts: { root: { css: { marginTop: tokens`${local("pad")}px` } } } } } });
    // @ts-expect-error a token place has no local (a child such as spacing.md is untyped: its index signature ends in unknown)
    const bad = defineTheme({ layout: { spacing: { base: tokens`${local("pad")}px` } } });
    expect([ok, bad]).toBeDefined();
  });
});

describe("what defineTheme returns and takes", () => {
  it("a child theme with extends and no null is a RawThemePartial; a full theme a RawTheme", () => {
    expectTypeOf(defineTheme({ extends: "./parent.json", colors: { brand: "#f00" } })).toEqualTypeOf<RawThemePartial>();
    expectTypeOf(defineTheme({ colors: { brand: "#f00" } })).toEqualTypeOf<RawTheme>();
  });
  it("a typed variable passes, and a component can live in its own file", () => {
    const card: Component = { parts: { root: { css: { padding: 12 } } } };
    const t = defineTheme({ components: { card } });
    const full: Parameters<typeof defineTheme>[0] = { colors: { brand: "#06f" } };
    expect([t, defineTheme(full)]).toBeDefined();
  });
});

describe("an error lands on the offending key", () => {
  it("padding: true deep in a part is reported on the line of padding", () => {
    const dir = mkdtempSync(join(tmpdir(), "line-"));
    try {
      const file = join(dir, "probe.ts");
      const entry = fileURLToPath(new URL("../src/index", import.meta.url));
      const lines = ['import { defineTheme } from ' + JSON.stringify(entry) + ";", "export const t = defineTheme({", "  components: {", "    card: {", "      parts: {", "        root: {", "          css: {", "            padding: true,", "          },", "        },", "      },", "    },", "  },", "});"];
      writeFileSync(file, lines.join("\n"));
      const program = ts.createProgram([file], { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, skipLibCheck: true, types: [] });
      const at = ts.getPreEmitDiagnostics(program).filter((d) => d.file?.fileName === file).map((d) => d.file!.getLineAndCharacterOfPosition(d.start!).line + 1);
      expect(at.length).toBeGreaterThan(0);
      expect(at).toEqual(at.map(() => lines.findIndex((l) => l.includes("padding")) + 1));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
