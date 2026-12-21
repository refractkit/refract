// M1.T6.S24 (step 186): the CSS adapter prints the units core gave a bare number in `css` (the rule, vars, join, rounding and keyword checks are core's: packages/refract/test/css-number-units.test.ts;
// the exhaustive table over the catalogue and UNITLESS, and the worked example's model, are packages/adapter-conformance/test/css-number-units.test.ts: they need the catalogue, which an adapter package may not import).
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { css } from "../src/index.ts";
import { cssPropertyName } from "../src/css-names.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const sheet = async (theme: R) => {
  const r = await build({ format: 2, ...theme } as never, { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
  return { messages: r.messages, text: ((r.outputs["css"] ?? {}) as Record<string, string>)["theme.css"] ?? "" };
};
const one = (css: R, extra: R = {}) => ({ components: { b: { css, ...extra } } });
/** The value a printed declaration of `property` has in the sheet, or undefined. */
const printed = (text: string, property: string): string | undefined => new RegExp(`(?:^|[\\s;{])${cssPropertyName(property)}: ([^;}]+);`).exec(text)?.[1];

describe("numbers in css print with their unit", () => {
  it("a part, a breakpoint band and a state", async () => {
    const { messages, text } = await sheet({
      breakpoints: { md: 768 },
      ...one({ maxWidth: 1200, outlineOffset: 2, zIndex: 3, opacity: 0.5, lineHeight: 1.4, transitionDuration: 150, padding: 12, margin: 0 }, { at: { md: { css: { maxWidth: 900 } } }, states: { hover: { css: { outlineOffset: 3 } } } }),
    });
    expect(messages.filter((m) => m.level === "error")).toEqual([]);
    for (const d of ["max-width: 1200px", "outline-offset: 2px", "z-index: 3", "opacity: 0.5", "line-height: 1.4", "transition-duration: 150ms", "padding: 12px", "margin: 0", "max-width: 900px", "outline-offset: 3px"])
      expect(text, d).toMatch(new RegExp(`${d.replace(/[.]/g, "\\.")};`));
  });
});

describe("the slot's unit reaches the sheet", () => {
  it("a rem spacing slot prints rem, converted by rootSize; fontSize is rem and a time ms", async () => {
    const { text } = await sheet({ rootSize: 10, layout: { spacing: { unit: "rem", base: 4 } }, ...one({ padding: 12, fontSize: 15, transitionDuration: 150 }) });
    expect([printed(text, "padding"), printed(text, "fontSize"), printed(text, "transitionDuration")]).toEqual(["1.2rem", "1.5rem", "150ms"]);
  });
});

describe("a vendor prefix prints with its leading dash", () => {
  it("WebkitLineClamp is -webkit-line-clamp, MozTabSize -moz-tab-size, msFlexGrow -ms-flex-grow", async () => {
    const { text } = await sheet(one({ WebkitLineClamp: 3, MozTabSize: 4, msFlexGrow: 1 }));
    for (const d of ["-webkit-line-clamp: 3;", "-moz-tab-size: 4;", "-ms-flex-grow: 1;"]) expect(text).toContain(d);
    expect(["WebkitLineClamp", "MozTabSize", "msFlexGrow"].map(cssPropertyName)).toEqual(["-webkit-line-clamp", "-moz-tab-size", "-ms-flex-grow"]);
  });
});
