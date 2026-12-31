// Step 117b: the CSS-only spelling helpers that moved here from core's adapter-kit (Q724). The number rule itself (`printCssNumber`) is core's and stays tested there (kinds-structured.test.ts); here it is a stub.
import { describe, expect, it } from "vitest";
import { cssPropertyName } from "@refractkit/css-print";

describe("css-names", () => {
  it("a property as the theme wrote it (camelCase) becomes CSS's, vendor prefixes included", () => {
    expect(["backgroundColor", "WebkitMask", "msTransform", "opacity"].map(cssPropertyName)).toEqual(["background-color", "-webkit-mask", "-ms-transform", "opacity"]);
  });
});
