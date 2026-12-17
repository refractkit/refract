// Type tests: checked by `pnpm typecheck` (tsconfig.test.json); the runtime part only keeps vitest happy.
import { describe, expect, expectTypeOf, it } from "vitest";
import { checkShape } from "../src/core/schema/index";
import { RawTheme as RawThemeNode } from "../src/subsystems/index";
import { defineTheme, ref, tokens } from "../src/index";
import type { RawTheme, RawThemePartial, TokenPath } from "../src/index";

describe("helper types (no augmentation)", () => {
  it("a theme without format passes", () => {
    const t = defineTheme({ colors: { brand: "#0af", ink: { base: ref("colors.brand") } } });
    expectTypeOf(t).toEqualTypeOf<RawTheme>();
  });
  it("format 3 is an error", () => {
    // @ts-expect-error format is 2
    defineTheme({ format: 3 });
    expect(true).toBe(true);
  });
  it("an alias string is a type error only where TS can say so: it is not (a string type cannot exclude a pattern); the check reports ref.alias-in-ts", () => {
    const t = defineTheme({ colors: { brand: "#0af", ink: "{colors.brand}" } });
    const codes = checkShape(RawThemeNode, t).map((m) => m.code);
    expect(codes).toContain("ref.alias-in-ts");
  });
  it("a derivation in a tokens join is an error", () => {
    const alphaLike = { ref: "colors.brand", modifiers: [{ alpha: 0.5 }] } as const;
    // @ts-expect-error a join part takes a reference alone
    const bad = tokens`a ${alphaLike}`;
    expect(bad).toBeDefined();
    expect(true).toBe(true);
  });
  it("a child theme with extends and a partial body passes", () => {
    const child = defineTheme({ extends: "./parent.json", colors: { brand: "#f00", old: null } });
    expectTypeOf(child).toEqualTypeOf<RawThemePartial>();
  });
  it("ref takes any path, and TokenPath is string", () => {
    expectTypeOf<TokenPath>().toEqualTypeOf<string>();
    expect(ref("any.path")).toEqual({ ref: "any.path" });
  });
  it("tokens builds a value a theme accepts", () => {
    defineTheme({ borders: { width: { thin: "1px", wide: tokens`calc(-1 * ${ref("borders.width.thin")})` } } });
    expect(true).toBe(true);
  });
});
