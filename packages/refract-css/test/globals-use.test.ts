// Step 265 item 3: an element's `use` (ADR 0002 decision 13, Q358) pulls in foundation mixins; its own declarations win, and it wins over the reset's mapping per property. A part's `use` already printed.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const globalsLayer = async (theme: R): Promise<string> => {
  const r = await build({ format: 2, ...theme } as never, { prefix: "acme", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  const text = ((r.outputs["css"] as Record<string, string>)["theme.css"])!;
  const at = text.indexOf("@layer refract.globals.rules {");
  return at < 0 ? "" : text.slice(at, text.indexOf("\n}\n", at) + 3);
};
const typography = { fontSize: { base: 16 }, mixins: { heading: { css: { fontWeight: 300, letterSpacing: "0.1em" } } } };

describe("globals.elements.<x>.use", () => {
  it("prints the mixin's declarations on the element", async () => {
    const layer = await globalsLayer({ typography, globals: { elements: { h1: { use: ["typography.mixins.heading"] } } } });
    expect(layer).toBe("@layer refract.globals.rules {\n  h1 {\n    font-weight: 300;\n    letter-spacing: 0.1em;\n  }\n}\n");
  });
  it("the element's own declaration wins over the mixin's, and a mixin in a group is found", async () => {
    const layer = await globalsLayer({
      typography: { fontSize: { base: 16 }, mixins: { text: { heading: { css: { fontWeight: 300, letterSpacing: "0.1em" } } } } },
      globals: { elements: { h1: { use: ["typography.mixins.text.heading"], css: { letterSpacing: "0.3em" } }, h2: { css: { letterSpacing: "0.2em" } } } },
    });
    expect(layer).toContain("h1 {\n    font-weight: 300;\n    letter-spacing: 0.3em;\n  }");
    expect(layer).toContain("h2 {\n    letter-spacing: 0.2em;\n  }");
  });
  it("a mixin's own `when` prints with the element", async () => {
    const layer = await globalsLayer({
      breakpoints: { md: 768 },
      typography: { fontSize: { base: 16 }, mixins: { lead: { css: { fontWeight: 300 }, when: [{ if: { at: "md" }, css: { fontWeight: 500 } }] } } },
      globals: { elements: { h1: { use: ["typography.mixins.lead"] } } },
    });
    expect(layer).toContain("h1 {\n    font-weight: 300;\n  }");
    expect(layer).toContain("@media (width >= 768px) {\n    h1 {\n      font-weight: 500;\n    }\n  }");
  });
  it("wins over the reset's mapping: the element rule is in a later layer than the reset's `:where()` rule", async () => {
    const r = await build({ format: 2, typography, globals: { reset: "reset", elements: { h1: { use: ["typography.mixins.heading"] } } } } as never, { prefix: "acme", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
    const text = (r.outputs["css"] as Record<string, string>)["theme.css"]!;
    expect(text.indexOf("@layer refract.reset {")).toBeLessThan(text.indexOf("@layer refract.globals.rules {"));
    expect(text).toMatch(/@layer refract\.globals\.rules \{\n {2}h1 \{\n {4}font-weight: 300;/);
  });
});
