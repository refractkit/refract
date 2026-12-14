import { describe, expect, it } from "vitest";
import { compareJson, expectCssEqual, golden } from "@theme-registry/theme-fixtures";
import { readFileSync } from "node:fs";

describe("golden: worked example", () => {
  it("wiring resolves", () => {
    const css = (variant: string) => readFileSync(golden("expected", variant, "theme.css"), "utf8");
    expectCssEqual(css("css-only"), css("full"));
    expect(compareJson({ a: 1 }, { a: 1 }).equal).toBe(true);
  });

  it.todo("M1.T4.S2 token-only CSS: the layer statement and :root block equal per parsed rule");
  it.todo("M1.T4.S4 the tokens layer (mode blocks) equal");
  it.todo("M1.T4.S5 the OS binding and padding equal");
  it.todo("M1.T6.S5 CSS-only theme.css and scopes/blue.css equal per parsed rule");
  it.todo("M1.T6.S8 manifest theme, modes, tokens, generated, outputs match the CSS-only golden");
  it.todo("M1.T6.S9 manifest components, elements, structures, scopes match the golden");
  it.todo("M1.T6.S10 the whole golden manifest.json equal");
  it.todo("M1.T6.S11 _runtime.js equal in behaviour");
  it.todo("M1.T6.S12 components/button.js and .d.ts equal");
  it.todo("M1.T6.S13 index.js and index.d.ts equal");
});
