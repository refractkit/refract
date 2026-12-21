// M1.T6.S24 (step 186): the printed theme.css against the whole catalogue (every length property, every UNITLESS name) and the worked example's model. This package may read the catalogue
// from the core source (an adapter package may not: import-direction); the rule itself is core's (packages/refract/test/css-number-units.test.ts).
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { golden } from "@theme-registry/theme-fixtures";
import { css, cssPropertyName } from "@theme-registry/refract-css";
import { catalogueOf, UNITLESS } from "../../refract/src/core/index.ts";
import { SUBSYSTEMS } from "../../refract/src/subsystems/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const sheet = async (theme: R) => {
  const r = await build({ format: 2, ...theme } as never, { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
  return { messages: r.messages, text: ((r.outputs["css"] ?? {}) as Record<string, string>)["theme.css"] ?? "" };
};
const one = (css: R, extra: R = {}) => ({ components: { b: { css, ...extra } } });
/** The value a printed declaration of `property` has in the sheet, or undefined. */
const printed = (text: string, property: string): string | undefined => new RegExp(`(?:^|[\\s;{])${cssPropertyName(property)}: ([^;}]+);`).exec(text)?.[1];

describe("the table: every property the catalogue types as a length, and every unitless name", () => {
  const cat = catalogueOf(SUBSYSTEMS);
  // fontSize and letterSpacing print in their slot's unit (rem, em), not px: asserted by name in the model test
  const lengths = Object.values(cat.entries).filter((x) => x.kind === "length" && !UNITLESS.has(x.property) && !["fontSize", "letterSpacing"].includes(x.property)).map((x) => x.property);

  it("{ [prop]: 7 } prints 7px for each length, with no bare length number anywhere in the sheet", async () => {
    expect(lengths.length).toBeGreaterThan(50);
    const { messages, text } = await sheet(one(Object.fromEntries(lengths.map((p) => [p, 7]))));
    expect(messages.filter((m) => m.level === "error")).toEqual([]);
    for (const p of lengths) expect([p, printed(text, p)]).toEqual([p, "7px"]);
    expect(text).not.toMatch(new RegExp(`(?:^|[\\s;{])(?:${lengths.map(cssPropertyName).join("|")}): -?[0-9.]+;`));
  });
  it("{ [prop]: 7 } prints a bare 7 for every UNITLESS name, prefixed ones and those the catalogue does not list included", async () => {
    const names = [...UNITLESS];
    expect(names.length).toBeGreaterThan(200);
    expect(names).toEqual(expect.arrayContaining(["WebkitFlex", "WebkitBoxFlex", "MozTabSize", "WebkitLineClamp", "msFlexGrow"]));
    const { messages, text } = await sheet(one(Object.fromEntries(names.map((p) => [p, 7]))));
    expect(messages.filter((m) => m.level === "error")).toEqual([]);
    for (const p of names) expect([p, printed(text, p)]).toEqual([p, "7"]);
    expect(printed(text, "WebkitLineClamp")).toBe("7");
    expect(text).toContain("-webkit-line-clamp: 7;");
  });
});


describe("conformance: the worked example's model holds no bare length number", () => {
  it("no rule declaration has a number literal on a property that is not unitless and not a custom property (a zero length is the one bare number)", async () => {
    const theme = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
    const r = await build(theme as never, { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const bare: string[] = [];
    for (const rule of r.model!.rules)
      for (const d of rule.declarations) {
        const v = d.value as { kind: string; value?: { kind: string; value: unknown } };
        if (v.kind === "literal" && v.value?.kind === "number" && v.value.value !== 0 && !UNITLESS.has(d.property) && !d.property.startsWith("--")) bare.push(`${d.source}: ${d.property}`);
      }
    expect(bare).toEqual([]);
  });
});
