// Type tests: checked by `pnpm typecheck` (tsconfig.test.json); the runtime part only keeps vitest happy.
import { describe, expect, expectTypeOf, it } from "vitest";
import { checkShape } from "../src/core/schema/index";
import { RawTheme as RawThemeNode } from "../src/subsystems/index";
import { ref, tokens } from "../src/index";
import type { RawThemeInclude, RawThemeInput, RawThemePartialInput, TokenPath } from "../src/index";

describe("helper types (no augmentation)", () => {
  it("a theme without format passes", () => {
    const t = ({ colors: { brand: "#0af", ink: { base: ref("colors.brand") } } } satisfies RawThemeInput);
    expect(Object.keys(t)).toEqual(["colors"]);
    // @ts-expect-error a wrong value does not compile
    ({ colors: { brand: { base: true } } } satisfies RawThemeInput);
  });
  it("format 3 is an error", () => {
    // @ts-expect-error format is 2
    ({ format: 3 } satisfies RawThemeInput);
    expect(true).toBe(true);
  });
  it("an alias string is a type error only where TS can say so: it is not (a string type cannot exclude a pattern); the check reports ref.alias-in-ts", () => {
    const t = ({ colors: { brand: "#0af", ink: "{colors.brand}" } } satisfies RawThemeInput);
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
    const child = ({ extends: "./parent.json", colors: { brand: "#f00", old: null } } satisfies RawThemePartialInput);
    expect(child.extends).toBe("./parent.json");
    // @ts-expect-error a null removes a parent token: a full theme has none to remove
    ({ colors: { old: null } } satisfies RawThemeInput);
  });
  it("a child names its parent: a partial without extends does not compile (ADR 0001 decision 9)", () => {
    // @ts-expect-error extends is required on a child theme
    ({ colors: { old: null } } satisfies RawThemePartialInput);
    expect(true).toBe(true);
  });
  it("a parent object written satisfies RawThemeInput (no format) is accepted by a child and by a full theme's extends", () => {
    const parent = { colors: { brand: "#0af" } } satisfies RawThemeInput;
    const child = { extends: parent, colors: { brand: "#f00" } } satisfies RawThemePartialInput;
    const full = { extends: parent, colors: { ink: "#111" } } satisfies RawThemeInput;
    expect([child.extends, full.extends]).toEqual([parent, parent]);
    // a parent with a wrong format is still an error
    // @ts-expect-error format is 2 or absent
    ({ extends: { format: 3 } } satisfies RawThemeInput);
  });
  it.todo("M1.T2 loader: a TS theme without format gets format: 2");
  it("ref takes any path, and TokenPath is string", () => {
    expectTypeOf<TokenPath>().toEqualTypeOf<string>();
    expect(ref("any.path")).toEqual({ ref: "any.path" });
  });
  it("tokens builds a value a theme accepts", () => {
    ({ borders: { width: { thin: "1px", wide: tokens`calc(-1 * ${ref("borders.width.thin")})` } } } satisfies RawThemeInput);
    expect(true).toBe(true);
  });
});

describe("RawThemeInclude (M1.T6.S30)", () => {
  it("components and domain mixins compile; a token or another key is a type error", () => {
    const ok = { components: { card: { parts: { root: { css: { padding: 8 } } } } } } satisfies RawThemeInclude;
    ({ format: 2, colors: { mixins: { ring: { css: { outlineStyle: "solid" } } } } }) satisfies RawThemeInclude;
    // @ts-expect-error a token is not an include file's business
    ({ colors: { brand: "#f00" } }) satisfies RawThemeInclude;
    // @ts-expect-error nor is a mode
    ({ modes: {} }) satisfies RawThemeInclude;
    expect(Object.keys(ok)).toEqual(["components"]);
  });
});
